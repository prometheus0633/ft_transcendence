#!/usr/bin/env node
'use strict';

/**
 * Interactive two-client tester for the chat service.
 *
 * Creates two throwaway users ("Alice" and "Bob"), a conversation between
 * them, and two live WebSocket connections. Type a command to send as either
 * client and watch what both sides receive.
 *
 * Usage:
 *   node scripts/chat-two-clients.js
 *
 * Commands:
 *   a <message>     send a message as Alice
 *   b <message>     send a message as Bob
 *   read a|b        mark the conversation read for that client
 *   list            show unread count / last message for both clients
 *   history [n]     show the last n messages (default 20)
 *   status          show user ids, conversation id, socket state
 *   help            show this command list
 *   quit            close both sockets and clean up test data
 *
 * Environment:
 *   BASE_URL         gateway URL              (default https://localhost:4430)
 *   KEEP_DATA=1      keep the test users/conversation for inspection
 *   CHAT_CONTAINER   chat container name      (default chat_container)
 *   DB_CONTAINER     postgres container name  (default postgres_container)
 *   DB_USER          database user            (default booking_user)
 *   DB_NAME          database name            (default booking)
 *   NO_COLOR=1       disable colored output
 *
 * Requires the docker compose stack, Node >= 18, and the `ws` package.
 */

const path = require('node:path');
const crypto = require('node:crypto');
const readline = require('node:readline');
const { execFileSync } = require('node:child_process');

const BASE_URL = (process.env.BASE_URL || 'https://localhost:4430').replace(/\/+$/, '');
const LOOPBACK = /^https?:\/\/(localhost|127\.0\.0\.1)([:/]|$)/.test(BASE_URL);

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
const WAIT_MS = Number(process.env.WAIT_MS || 5000);
const KEEP_DATA = process.env.KEEP_DATA === '1';
const CHAT_CONTAINER = process.env.CHAT_CONTAINER || 'chat_container';
const DB_CONTAINER = process.env.DB_CONTAINER || 'postgres_container';
const DB_USER = process.env.DB_USER || 'booking_user';
const DB_NAME = process.env.DB_NAME || 'booking';

const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const cyan = text => (useColor ? `\x1b[36m${text}\x1b[0m` : text);
const dim = text => (useColor ? `\x1b[2m${text}\x1b[0m` : text);
const red = text => (useColor ? `\x1b[31m${text}\x1b[0m` : text);

let rl = null;
let shuttingDown = false;
let messageCounter = 0;
const createdUserIds = [];

function print(line = '') {
  if (rl && process.stdin.isTTY) {
    readline.clearLine(process.stdout, 0);
    readline.cursorTo(process.stdout, 0);
  }
  console.log(line);
  if (rl && process.stdin.isTTY) rl.prompt(true);
}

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
  const email = `clients.${label.toLowerCase()}.${suffix}@example.com`;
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
    name: label,
    token: response.body.accessToken,
    id: response.body.user.id,
    displayName,
  };
}

async function issueTicket(client) {
  const response = await api('/api/chat/ws-ticket', { method: 'POST', token: client.token });
  if (response.status !== 200 || !response.body?.ticket) {
    throw new Error(`could not issue a WebSocket ticket for ${client.name}`);
  }
  return response.body.ticket;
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
    }, WAIT_MS);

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

function socketState(ws) {
  switch (ws.readyState) {
    case WebSocket.CONNECTING: return 'connecting';
    case WebSocket.OPEN: return 'open';
    case WebSocket.CLOSING: return 'closing';
    case WebSocket.CLOSED: return 'closed';
    default: return String(ws.readyState);
  }
}

function cleanupSql() {
  const ids = createdUserIds.map(id => `'${id}'`).join(',');
  return `DELETE FROM chat_conversations WHERE participant_one IN (${ids}) OR participant_two IN (${ids}); `
    + `DELETE FROM users WHERE id IN (${ids});`;
}

async function cleanup() {
  if (KEEP_DATA || createdUserIds.length === 0) {
    if (KEEP_DATA) {
      print(dim('KEEP_DATA=1: test users and conversation left in place.'));
    }
    return;
  }
  const sql = cleanupSql();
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
  }
}

async function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (rl) {
    rl.close();
    rl = null;
  }
  for (const client of clients) {
    if (!client.ws) continue;
    try {
      client.ws.close(1000, 'test finished');
    } catch {
      // Best effort.
    }
  }
  await new Promise(resolve => setTimeout(resolve, 150));
  for (const client of clients) {
    if (!client.ws) continue;
    try {
      client.ws.terminate();
    } catch {
      // Best effort.
    }
  }
  await cleanup();
  process.exit(exitCode);
}

const clients = [];
let conversationId = null;

function senderName(senderId) {
  const match = clients.find(client => client.id === senderId);
  return match ? match.name : senderId;
}

function attach(client) {
  client.ws.on('message', raw => {
    let frame;
    try {
      frame = JSON.parse(raw.toString());
    } catch {
      print(`[${client.name}] non-JSON frame: ${raw}`);
      return;
    }
    if (frame.type === 'message') {
      print(`[${client.name}] <- ${senderName(frame.message.senderId)}: ${frame.message.body}`);
    } else if (frame.type === 'ack') {
      print(dim(`[${client.name}] ack ${frame.clientMessageId}`));
    } else if (frame.type === 'error') {
      print(red(`[${client.name}] error ${frame.code}: ${frame.message}`));
    } else {
      print(`[${client.name}] ${JSON.stringify(frame)}`);
    }
  });
  client.ws.on('close', (code, reason) => {
    if (shuttingDown) return;
    print(cmd(`[${client.name}] socket closed (${code}${reason?.length ? `: ${reason}` : ''})`));
  });
  client.ws.on('error', error => {
    if (shuttingDown) return;
    print(red(`[${client.name}] socket error: ${error.message}`));
  });
}

function commandName(client) {
  return client.name === 'Alice' ? 'a' : 'b';
}

function cmd(text) {
  return dim(text);
}

function send(client, body) {
  if (!body) {
    print(cmd(`Usage: ${commandName(client)} <message>`));
    return;
  }
  if (client.ws.readyState !== WebSocket.OPEN) {
    print(red(`[${client.name}] socket is ${socketState(client.ws)}`));
    return;
  }
  const clientMessageId = `cli-${++messageCounter}`;
  client.ws.send(JSON.stringify({
    type: 'message',
    conversationId,
    body,
    clientMessageId,
  }));
  print(cyan(`[${client.name} ->] ${body}`) + dim(` (${clientMessageId})`));
}

async function showList() {
  for (const client of clients) {
    const response = await api('/api/conversations', { token: client.token });
    const thread = response.body?.items?.find(item => item.id === conversationId);
    print(`[${client.name}] unread=${thread?.unreadCount ?? '?'} last="${thread?.lastMessage ?? ''}"`);
  }
}

async function markRead(client) {
  const response = await api(`/api/conversations/${conversationId}/read`, {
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

async function showHistory(limit) {
  const size = Math.max(1, Math.min(Number(limit) || 20, 100));
  const response = await api(`/api/conversations/${conversationId}/messages?size=${size}`, {
    token: clients[0].token,
  });
  if (response.status !== 200) {
    print(red(`history failed: HTTP ${response.status}`));
    return;
  }
  const items = response.body?.items ?? [];
  print(`history (${response.body?.total ?? 0} total, showing ${items.length}):`);
  for (const message of items) {
    print(`  ${senderName(message.senderId)}: ${message.body}`);
  }
}

function showStatus() {
  print(`conversation: ${conversationId}`);
  for (const client of clients) {
    print(`  ${client.name}: id=${client.id} socket=${socketState(client.ws)}`);
  }
}

function showHelp() {
  print('Commands:');
  print('  a <message>     send as Alice');
  print('  b <message>     send as Bob');
  print('  read a|b        mark the conversation read for that client');
  print('  list            show unread count / last message for both clients');
  print('  history [n]     show the last n messages (default 20)');
  print('  status          show ids and socket state');
  print('  help            show this list');
  print('  quit            close both sockets and clean up');
}

async function handleCommand(line) {
  const trimmed = line.trim();
  if (!trimmed) return;
  const match = /^(\S+)(?:\s+([\s\S]*))?$/.exec(trimmed);
  const command = match[1].toLowerCase();
  const argument = (match[2] || '').trim();

  switch (command) {
    case 'a':
      return send(clients[0], argument);
    case 'b':
      return send(clients[1], argument);
    case 'read': {
      const target = argument.toLowerCase();
      if (target === 'a' || target === 'alice') return markRead(clients[0]);
      if (target === 'b' || target === 'bob') return markRead(clients[1]);
      print(cmd('Usage: read a|b'));
      return;
    }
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
      print(cmd(`Unknown command "${command}". Type help.`));
  }
}

async function main() {
  try {
    const health = execFileSync(
      'docker',
      ['exec', CHAT_CONTAINER, 'wget', '-qO-', 'http://localhost:8083/actuator/health'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: WAIT_MS },
    );
    print(`chat health: ${health.trim()}`);
  } catch {
    print(cmd('chat health: unavailable, continuing with the gateway.'));
  }

  const alice = await register('Alice');
  const bob = await register('Bob');
  clients.push(alice, bob);
  print(`registered ${alice.displayName} and ${bob.displayName}`);

  const create = await api('/api/conversations', {
    method: 'POST',
    token: alice.token,
    body: { displayName: bob.displayName },
  });
  if (create.status !== 200 || !create.body?.id) {
    throw new Error(`could not create the conversation: HTTP ${create.status} ${create.text.slice(0, 200)}`);
  }
  conversationId = create.body.id;
  print(`conversation: ${conversationId}`);

  const ticketA = await issueTicket(alice);
  const ticketB = await issueTicket(bob);
  alice.ws = await connect(ticketA);
  bob.ws = await connect(ticketB);
  attach(alice);
  attach(bob);

  // Let the server register both WebSocket sessions before the first send.
  await new Promise(resolve => setTimeout(resolve, 300));

  print('');
  print(cyan('Both clients are connected. Messages from one should appear on both.'));
  print(cmd('Type "a hello" or "b hello" to send, "help" for commands, "quit" to stop.'));
  print('');

  rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: Boolean(process.stdin.isTTY),
    prompt: 'chat> ',
  });

  let commandQueue = Promise.resolve();
  rl.on('line', line => {
    commandQueue = commandQueue
      .then(() => handleCommand(line))
      .catch(error => print(red(`error: ${error.message}`)));
  });

  rl.on('close', () => {
    if (shuttingDown) return;
    // If stdin closed while commands were still running, let them finish.
    commandQueue.finally(() => shutdown(0));
  });

  rl.on('SIGINT', () => {
    print('');
    shutdown(0);
  });

  if (process.stdin.isTTY) rl.prompt();
}

process.on('SIGINT', () => {
  if (!rl) {
    print('');
    shutdown(0);
  }
});

main().catch(async error => {
  print(red(`fatal: ${error.message}`));
  if (process.env.DEBUG) console.error(error.stack);
  await shutdown(1);
});
