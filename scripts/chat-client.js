#!/usr/bin/env node
'use strict';

/**
 * One chat client per terminal.
 *
 * Start one role in each of two terminals. Whichever starts first creates a
 * shared session (two throwaway users plus a conversation); the other joins
 * that same session. Each terminal then has its own WebSocket connection and
 * its own prompt.
 *
 *   Terminal 1:  node scripts/chat-client.js alice
 *   Terminal 2:  node scripts/chat-client.js bob
 *
 * Type a message and press Enter to send as that terminal's client. Lines
 * starting with "/" are commands:
 *   /read            mark the conversation read for this client
 *   /list            show this client's unread count and last message
 *   /history [n]     show the last n messages (default 20)
 *   /status          show ids, role, and socket state
 *   /help            show this command list
 *   /quit            disconnect (the host also cleans up)
 *
 * The host deletes both test users and the conversation when it quits and
 * removes the shared session file; the other terminal then exits.
 *
 * Environment:
 *   BASE_URL         gateway URL              (default https://localhost:4430)
 *   SESSION_FILE     shared session path      (default <tmp>/booking-chat-clients-session.json)
 *   HOST_WAIT_MS     how long to wait for the host session (default 20000)
 *   DB_CONTAINER     postgres container name  (default postgres_container)
 *   DB_USER          database user            (default booking_user)
 *   DB_NAME          database name            (default booking)
 *   NO_COLOR=1       disable colored output
 *
 * Options:
 *   --session <path> use a specific shared session file (pass it in both terminals)
 *   --fresh          discard any existing session and create a new one (host only)
 *   --help
 *
 * Requires the docker compose stack, Node >= 18, and the `ws` package.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const readline = require('node:readline');
const { execFileSync } = require('node:child_process');

const DEFAULT_SESSION_FILE = path.join(os.tmpdir(), 'booking-chat-clients-session.json');
const BASE_URL = (process.env.BASE_URL || 'https://localhost:4430').replace(/\/+$/, '');
const LOOPBACK = /^https?:\/\/(localhost|127\.0\.0\.1)([:/]|$)/.test(BASE_URL);
const HOST_WAIT_MS = Number(process.env.HOST_WAIT_MS || 20000);
const CHAT_CONTAINER = process.env.CHAT_CONTAINER || 'chat_container';
const DB_CONTAINER = process.env.DB_CONTAINER || 'postgres_container';
const DB_USER = process.env.DB_USER || 'booking_user';
const DB_NAME = process.env.DB_NAME || 'booking';

// The local compose gateway uses a self-signed certificate.
if (LOOPBACK && !process.env.NODE_TLS_REJECT_UNAUTHORIZED) {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
}

function loadWebSocket() {
  const candidates = [
    process.env.WS_MODULE,
    path.join(process.cwd(), 'node_modules', 'ws'),
    '/usr/share/nodejs/ws',
  ].filter(Boolean);
  try {
    return require('ws');
  } catch {
    // Try the explicit fallbacks below.
  }
  for (const candidate of candidates) {
    try {
      return require(candidate);
    } catch {
      // Keep looking.
    }
  }
  console.error('Cannot find the `ws` module. Run `npm install ws` or set WS_MODULE=/path/to/ws.');
  process.exit(2);
}

const WebSocket = loadWebSocket();
const WS_URL = BASE_URL.replace(/^http/, 'ws');

const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const cyan = text => (useColor ? `\x1b[36m${text}\x1b[0m` : text);
const dim = text => (useColor ? `\x1b[2m${text}\x1b[0m` : text);
const red = text => (useColor ? `\x1b[31m${text}\x1b[0m` : text);

function print(line = '') {
  if (rl && process.stdin.isTTY) {
    readline.clearLine(process.stdout, 0);
    readline.cursorTo(process.stdout, 0);
  }
  console.log(line);
  if (rl && process.stdin.isTTY) rl.prompt(true);
}

function usage(exitCode) {
  console.log('Usage: node scripts/chat-client.js <alice|bob> [--fresh] [--session <path>]');
  console.log('');
  console.log('Run one role in each of two terminals. The first one creates the session;');
  console.log('the second joins it. The host cleans up when it quits.');
  console.log('');
  console.log('Examples:');
  console.log('  node scripts/chat-client.js alice');
  console.log('  node scripts/chat-client.js bob');
  console.log('');
  console.log('Options:');
  console.log('  --session <path>  shared session file (pass the same path in both terminals)');
  console.log('  --fresh           replace an existing session (do not use while one is active)');
  process.exit(exitCode);
}

let role = null;
let fresh = false;
let sessionPath = process.env.SESSION_FILE || DEFAULT_SESSION_FILE;

const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === '--help' || arg === '-h') usage(0);
  else if (arg === '--fresh') fresh = true;
  else if (arg === '--session') {
    sessionPath = args[++i];
    if (!sessionPath) usage(1);
  } else if (!role) role = arg.toLowerCase();
  else {
    console.error(`Unknown argument: ${arg}`);
    usage(1);
  }
}
if (role !== 'alice' && role !== 'bob') usage(1);

let rl = null;
let socket = null;
let session = null;
let client = null;
let isHost = false;
let shuttingDown = false;
let sessionWatcher = null;
let messageCounter = 0;
let commandQueue = Promise.resolve();
const createdUserIds = [];

async function api(pathname, options = {}) {
  const { method = 'GET', token, body } = options;
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const response = await fetch(`${BASE_URL}${pathname}`, { method, headers, body: payload });
  const text = await response.text();
  let parsed = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }
  return { status: response.status, body: parsed, text };
}

const suffix = `${Date.now().toString(36)}${crypto.randomBytes(2).toString('hex')}`;

async function register(label) {
  const email = `terminal.${label.toLowerCase()}.${suffix}@example.com`;
  const displayName = `Chat${label}${suffix}`;
  const password = `Chat-${crypto.randomBytes(9).toString('base64url')}!9`;
  const response = await api('/api/v1/auth/register', {
    method: 'POST',
    body: { email, password, displayName, role: 'CLIENT' },
  });
  if (response.status !== 201 || !response.body?.accessToken) {
    throw new Error(`could not register ${label}: HTTP ${response.status} ${response.text.slice(0, 200)}`);
  }
  createdUserIds.push(response.body.user.id);
  return {
    id: response.body.user.id,
    displayName,
    token: response.body.accessToken,
  };
}

function readSession() {
  try {
    const parsed = JSON.parse(fs.readFileSync(sessionPath, 'utf8'));
    if (!parsed?.ready || !parsed.conversationId || !parsed.users?.alice || !parsed.users?.bob) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function unlinkSession() {
  try {
    fs.unlinkSync(sessionPath);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

function cleanupSql(userIds) {
  const ids = userIds.map(id => `'${id}'`).join(',');
  return `DELETE FROM chat_conversations WHERE participant_one IN (${ids}) OR participant_two IN (${ids}); `
    + `DELETE FROM users WHERE id IN (${ids});`;
}

function cleanupUsers(userIds, removeFile) {
  if (userIds.length > 0) {
    const sql = cleanupSql(userIds);
    try {
      execFileSync(
        'docker',
        ['exec', DB_CONTAINER, 'psql', '-U', DB_USER, '-d', DB_NAME, '-v', 'ON_ERROR_STOP=1', '-c', sql],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15000 },
      );
      print(dim('cleanup: removed the test users and conversation.'));
    } catch {
      print(red('cleanup failed; run this manually:'));
      print(sql);
      if (removeFile) unlinkSession();
      return false;
    }
  }
  if (removeFile) unlinkSession();
  return true;
}

async function waitForSession() {
  print(dim('Waiting for the other terminal to create the session...'));
  const deadline = Date.now() + HOST_WAIT_MS;
  while (Date.now() < deadline) {
    const found = readSession();
    if (found) return found;
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  return null;
}

async function createSession(hostRole) {
  try {
    const alice = await register('Alice');
    const bob = await register('Bob');

    const create = await api('/api/conversations', {
      method: 'POST',
      token: alice.token,
      body: { displayName: bob.displayName },
    });
    if (create.status !== 200 || !create.body?.id) {
      throw new Error(`could not create the conversation: HTTP ${create.status} ${create.text.slice(0, 200)}`);
    }

    return {
      version: 1,
      ready: true,
      baseUrl: BASE_URL,
      hostRole,
      hostPid: process.pid,
      conversationId: create.body.id,
      users: { alice, bob },
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    cleanupUsers([...createdUserIds], false);
    createdUserIds.length = 0;
    throw error;
  }
}

async function acquireSession() {
  const existing = readSession();

  if (fresh) {
    const oldIds = existing
      ? Object.values(existing.users).map(user => user.id)
      : [];
    if (oldIds.length > 0) {
      const cleaned = cleanupUsers(oldIds, false);
      if (!cleaned) throw new Error('could not remove the previous session data; clean it up and try again');
    }
    unlinkSession();
  } else if (existing) {
    session = existing;
    isHost = false;
    return;
  }

  let fd;
  try {
    // Atomic reservation: only one terminal can create the session.
    fd = fs.openSync(sessionPath, 'wx', 0o600);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const joined = await waitForSession();
    if (joined) {
      session = joined;
      isHost = false;
      return;
    }
    throw new Error(
      `session file ${sessionPath} exists but is not ready; remove it or restart with --fresh`,
    );
  }

  isHost = true;
  try {
    session = await createSession(role);
    fs.writeFileSync(fd, JSON.stringify(session, null, 2));
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    createdUserIds.length = 0; // The session owns the cleanup now.
  } catch (error) {
    try {
      fs.closeSync(fd);
    } catch {
      // Already closed.
    }
    unlinkSession();
    throw error;
  }
}

function attach(socketInstance, currentClient) {
  socketInstance.on('message', raw => {
    let frame;
    try {
      frame = JSON.parse(raw.toString());
    } catch {
      print(`[${currentClient.name}] non-JSON frame: ${raw}`);
      return;
    }
    if (frame.type === 'message' && frame.message) {
      print(`[${currentClient.name}] <- ${senderLabel(frame.message.senderId)}: ${frame.message.body}`);
    } else if (frame.type === 'ack') {
      print(dim(`[${currentClient.name}] ack ${frame.clientMessageId}`));
    } else if (frame.type === 'error') {
      print(red(`[${currentClient.name}] error ${frame.code}: ${frame.message}`));
    } else {
      print(`[${currentClient.name}] ${JSON.stringify(frame)}`);
    }
  });

  socketInstance.on('close', (code, reason) => {
    if (shuttingDown) return;
    print(dim(`[${currentClient.name}] socket closed (${code}${reason?.length ? `: ${reason}` : ''})`));
    shutdown(0);
  });

  socketInstance.on('error', error => {
    if (shuttingDown) return;
    print(red(`[${currentClient.name}] socket error: ${error.message}`));
  });
}

function connect(ticket) {
  const url = `${WS_URL}/api/v1/ws/chat?ticket=${encodeURIComponent(ticket)}`;
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, { rejectUnauthorized: !LOOPBACK });
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      ws.terminate();
      reject(new Error('timed out opening the WebSocket'));
    }, 5000);

    ws.on('open', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(ws);
    });

    ws.on('unexpected-response', (_request, response) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      ws.terminate();
      reject(Object.assign(new Error(`handshake rejected with HTTP ${response.statusCode}`), {
        statusCode: response.statusCode,
      }));
    });

    ws.on('error', error => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });
  });
}

async function issueTicket(currentClient) {
  const response = await api('/api/chat/ws-ticket', { method: 'POST', token: currentClient.token });
  if (response.status !== 200 || !response.body?.ticket) {
    throw new Error(`could not issue a WebSocket ticket: HTTP ${response.status}`);
  }
  return response.body.ticket;
}

function socketState(ws) {
  switch (ws.readyState) {
    case WebSocket.CONNECTING: return 'connecting';
    case WebSocket.OPEN: return 'open';
    case WebSocket.CLOSING: return 'closing';
    case WebSocket.CLOSED: return 'closed';
    default: return String(ws.readyState);
  }
}

function otherRole() {
  return client.role === 'alice' ? 'bob' : 'alice';
}

function senderLabel(senderId) {
  if (senderId === client.id) return 'you';
  const other = session.users[otherRole()];
  if (senderId === other?.id) return cap(otherRole());
  return senderId;
}

function cap(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function sendMessage(body) {
  if (!body) return;
  if (socket.readyState !== WebSocket.OPEN) {
    print(red(`[${client.name}] socket is ${socketState(socket)}`));
    return;
  }
  const clientMessageId = `${client.role}-${++messageCounter}`;
  socket.send(JSON.stringify({
    type: 'message',
    conversationId: session.conversationId,
    body,
    clientMessageId,
  }));
  print(cyan(`[${client.name} ->] ${body}`) + dim(` (${clientMessageId})`));
}

async function showList() {
  const response = await api('/api/conversations', { token: client.token });
  if (response.status !== 200) {
    print(red(`[${client.name}] list failed: HTTP ${response.status}`));
    return;
  }
  const thread = response.body?.items?.find(item => item.id === session.conversationId);
  print(`[${client.name}] unread=${thread?.unreadCount ?? '?'} last="${thread?.lastMessage ?? ''}"`);
}

async function markRead() {
  const response = await api(`/api/conversations/${session.conversationId}/read`, {
    method: 'POST',
    token: client.token,
  });
  if (response.status !== 200) {
    print(red(`[${client.name}] mark read failed: HTTP ${response.status}`));
    return;
  }
  print(dim(`[${client.name}] conversation marked read.`));
  await showList();
}

async function showHistory(argument) {
  const size = Math.max(1, Math.min(Number(argument) || 20, 100));
  const response = await api(`/api/conversations/${session.conversationId}/messages?size=${size}`, {
    token: client.token,
  });
  if (response.status !== 200) {
    print(red(`[${client.name}] history failed: HTTP ${response.status}`));
    return;
  }
  const items = response.body?.items ?? [];
  print(`history (${response.body?.total ?? 0} total, showing ${items.length}):`);
  for (const message of items) {
    print(`  ${senderLabel(message.senderId)}: ${message.body}`);
  }
}

function showStatus() {
  print(`role: ${client.name} (${isHost ? 'host' : 'guest'})`);
  print(`session: ${sessionPath}`);
  print(`conversation: ${session.conversationId}`);
  print(`user id: ${client.id}`);
  print(`socket: ${socketState(socket)}`);
}

function showHelp() {
  print('Type a message and press Enter to send it as ' + client.name + '.');
  print('Commands:');
  print('  /read            mark the conversation read for this client');
  print('  /list            show this client\'s unread count and last message');
  print('  /history [n]     show the last n messages (default 20)');
  print('  /status          show role, ids, and socket state');
  print('  /help            show this list');
  print('  /quit            disconnect and exit');
}

async function handleLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return;
  if (!trimmed.startsWith('/')) {
    sendMessage(trimmed);
    return;
  }

  const [command, ...rest] = trimmed.slice(1).split(/\s+/);
  const argument = rest.join(' ').trim();

  switch (command.toLowerCase()) {
    case 'read':
      return markRead();
    case 'list':
      return showList();
    case 'history':
      return showHistory(argument);
    case 'status':
      return showStatus();
    case 'help':
      return showHelp();
    case 'quit':
    case 'exit':
      return shutdown(0);
    default:
      print(dim(`Unknown command "/${command}". Type /help.`));
  }
}

async function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (sessionWatcher) {
    clearInterval(sessionWatcher);
    sessionWatcher = null;
  }
  if (rl) {
    rl.close();
    rl = null;
  }
  if (socket) {
    try {
      socket.close(1000, 'test finished');
    } catch {
      // Best effort.
    }
    await new Promise(resolve => setTimeout(resolve, 100));
    try {
      socket.terminate();
    } catch {
      // Best effort.
    }
  }

  if (isHost && session?.users) {
    cleanupUsers(Object.values(session.users).map(user => user.id), true);
  } else if (!isHost) {
    print(dim('Left the session; the host will clean up.'));
  }

  process.exit(exitCode);
}

function joinCommand(other) {
  const defaultPath = sessionPath === DEFAULT_SESSION_FILE;
  const sessionArg = defaultPath ? '' : ` --session ${sessionPath.includes(' ') ? `"${sessionPath}"` : sessionPath}`;
  return `node scripts/chat-client.js ${other}${sessionArg}`;
}

async function main() {
  try {
    const health = execFileSync(
      'docker',
      ['exec', CHAT_CONTAINER, 'wget', '-qO-', 'http://localhost:8083/actuator/health'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 5000 },
    );
    print(`chat health: ${health.trim()}`);
  } catch {
    print(dim('chat health: unavailable, continuing with the gateway.'));
  }

  await acquireSession();

  if (session.baseUrl !== BASE_URL) {
    throw new Error(`this session was created for ${session.baseUrl}; restart with BASE_URL=${session.baseUrl}`);
  }
  if (!isHost && session.hostRole === role) {
    throw new Error(
      `${cap(role)} is already connected in the other terminal; start this one as ${cap(role === 'alice' ? 'bob' : 'alice')}`,
    );
  }

  client = {
    role,
    name: cap(role),
    ...session.users[role],
  };

  if (!client.id || !client.token) {
    throw new Error(`the session does not contain a usable ${cap(role)} account; restart the host with --fresh`);
  }

  const other = otherRole();
  const ticket = await issueTicket(client);
  socket = await connect(ticket);
  attach(socket, client);

  // Give the server a moment to register the session before the first send.
  await new Promise(resolve => setTimeout(resolve, 300));

  print(cyan(`[${client.name}] connected to conversation ${session.conversationId}`));
  if (isHost) {
    print(`Session file: ${sessionPath}`);
    print(`In the other terminal run:`);
    print(cyan(`  ${joinCommand(other)}`));
  } else {
    print(dim(`Joined the session hosted in the other terminal.`));
  }
  print(dim('Type a message and press Enter. /help for commands, /quit to stop.'));
  print('');

  if (!isHost) {
    // The host removes the session file when it quits.
    sessionWatcher = setInterval(() => {
      if (!fs.existsSync(sessionPath)) {
        print(dim('The host ended the session.'));
        shutdown(0);
      }
    }, 1500);
  }

  rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: Boolean(process.stdin.isTTY),
    prompt: `[${client.name}] > `,
  });

  rl.on('line', line => {
    commandQueue = commandQueue
      .then(() => handleLine(line))
      .catch(error => print(red(`error: ${error.message}`)));
  });

  rl.on('close', () => {
    if (shuttingDown) return;
    commandQueue.finally(() => shutdown(0));
  });

  rl.on('SIGINT', () => {
    print('');
    shutdown(0);
  });

  if (process.stdin.isTTY) rl.prompt();
}

process.on('SIGINT', () => {
  print('');
  shutdown(0);
});

main().catch(async error => {
  print(red(`fatal: ${error.message}`));
  if (process.env.DEBUG) console.error(error.stack);
  await shutdown(1);
});
