#!/usr/bin/env node
'use strict';

/**
 * End-to-end smoke test for the chat service.
 *
 * It talks to the nginx gateway, registers three throwaway users, exercises
 * the REST and WebSocket paths (including the error paths), and deletes its
 * test data at the end.
 *
 * Usage:
 *   node scripts/chat-smoke-test.js
 *
 * Environment:
 *   BASE_URL         gateway URL              (default https://localhost:4430)
 *   WAIT_MS          per-step timeout in ms   (default 5000)
 *   CHAT_CONTAINER   chat container name      (default chat_container)
 *   DB_CONTAINER     postgres container name  (default postgres_container)
 *   DB_USER          database user            (default booking_user)
 *   DB_NAME          database name            (default booking)
 *   KEEP_DATA=1      keep the test users/conversations for inspection
 *   NO_COLOR=1       disable colored output
 *
 * Requirements: the docker compose stack running, plus curl-free Node >= 18
 * and the `ws` package (resolved from node_modules, WS_MODULE, or the system
 * module path).
 */

const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const BASE_URL = (process.env.BASE_URL || 'https://localhost:4430').replace(/\/+$/, '');
const LOOPBACK = /^https?:\/\/(localhost|127\.0\.0\.1)([:/]|$)/.test(BASE_URL);

// The local compose gateway uses a self-signed certificate. Never relax TLS
// verification for a non-loopback BASE_URL.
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

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log('Usage: node scripts/chat-smoke-test.js');
  console.log('See the header of this file for environment variables.');
  process.exit(0);
}

const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const green = text => (useColor ? `\x1b[32m${text}\x1b[0m` : text);
const red = text => (useColor ? `\x1b[31m${text}\x1b[0m` : text);
const dim = text => (useColor ? `\x1b[2m${text}\x1b[0m` : text);

let passed = 0;
let failed = 0;
const failures = [];

function pass(name, detail = '') {
  passed++;
  console.log(`${green('PASS')} ${name}${detail ? dim(` - ${detail}`) : ''}`);
}

function fail(name, detail = '') {
  failed++;
  failures.push({ name, detail });
  console.log(`${red('FAIL')} ${name}${detail ? dim(` - ${detail}`) : ''}`);
}

function check(name, condition, detail = '') {
  if (condition) {
    pass(name, detail);
  } else {
    fail(name, detail);
  }
  return Boolean(condition);
}

async function api(pathname, options = {}) {
  const { method = 'GET', token, body, rawBody } = options;
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  let payload;
  if (rawBody !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = rawBody;
  } else if (body !== undefined) {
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
const created = { userIds: [] };
const sockets = new Set();

async function register(label) {
  const email = `smoke.${label.toLowerCase()}.${suffix}@example.com`;
  const displayName = `Smoke${label}${suffix}`;
  const password = `Smoke-${crypto.randomBytes(9).toString('base64url')}!9`;
  const response = await api('/api/v1/auth/register', {
    method: 'POST',
    body: { email, password, displayName, role: 'CLIENT' },
  });

  if (response.status !== 201 || !response.body?.accessToken) {
    throw new Error(`register ${label} failed: HTTP ${response.status} ${response.text.slice(0, 200)}`);
  }
  return {
    token: response.body.accessToken,
    id: response.body.user.id,
    displayName,
    email,
  };
}

async function issueTicket(token) {
  const response = await api('/api/chat/ws-ticket', { method: 'POST', token });
  if (response.status !== 200 || !response.body?.ticket) {
    throw new Error(`ticket request failed: HTTP ${response.status} ${response.text.slice(0, 200)}`);
  }
  return response.body.ticket;
}

function connect(ticket) {
  const url = `${WS_URL}/api/v1/ws/chat?ticket=${encodeURIComponent(ticket)}`;
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, { rejectUnauthorized: !LOOPBACK });
    const events = [];
    const waiters = new Set();
    let settled = false;

    const rejectConnection = error => {
      if (settled) return;
      settled = true;
      clearTimeout(connectTimer);
      try {
        ws.terminate();
      } catch {
        // The socket may already be closed.
      }
      reject(error);
    };

    const connectTimer = setTimeout(
      () => rejectConnection(new Error(`timed out connecting to the WebSocket`)),
      WAIT_MS,
    );

    ws.on('message', raw => {
      let message;
      try {
        message = JSON.parse(raw.toString());
      } catch {
        message = { raw: raw.toString() };
      }
      events.push(message);
      for (const waiter of [...waiters]) waiter(message);
    });

    ws.on('unexpected-response', (_request, response) => {
      rejectConnection(Object.assign(
        new Error(`handshake rejected with HTTP ${response.statusCode}`),
        { statusCode: response.statusCode },
      ));
    });

    ws.on('error', error => {
      const match = /Unexpected server response: (\d+)/.exec(error.message || '');
      rejectConnection(Object.assign(error, { statusCode: match ? Number(match[1]) : undefined }));
    });

    ws.on('open', () => {
      if (settled) return;
      settled = true;
      clearTimeout(connectTimer);

      const socket = {
        ws,
        events,
        send(payload) {
          events.length = 0;
          ws.send(typeof payload === 'string' ? payload : JSON.stringify(payload));
        },
        waitFor(predicate, label) {
          const existing = events.find(predicate);
          if (existing) return Promise.resolve(existing);
          return new Promise((resolveEvent, rejectEvent) => {
            const timer = setTimeout(() => {
              waiters.delete(handler);
              rejectEvent(new Error(`timed out waiting for ${label}`));
            }, WAIT_MS);
            const handler = message => {
              if (!predicate(message)) return;
              clearTimeout(timer);
              waiters.delete(handler);
              resolveEvent(message);
            };
            waiters.add(handler);
          });
        },
        close() {
          return new Promise(resolveClose => {
            if (ws.readyState === WebSocket.CLOSED) return resolveClose();
            ws.once('close', () => resolveClose());
            ws.close();
          });
        },
        get isOpen() {
          return ws.readyState === WebSocket.OPEN;
        },
      };

      sockets.add(socket);
      resolve(socket);
    });
  });
}

async function main() {
  try {
    const health = execFileSync(
      'docker',
      ['exec', CHAT_CONTAINER, 'wget', '-qO-', 'http://localhost:8083/actuator/health'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: WAIT_MS },
    );
    check('chat health endpoint returns UP', health.includes('"status":"UP"'), health.trim());
  } catch (error) {
    fail('chat health endpoint', `unreachable (${String(error.message).split('\n')[0]})`);
  }

  const alice = await register('A');
  created.userIds.push(alice.id);
  const bob = await register('B');
  created.userIds.push(bob.id);
  pass('registered two test users');

  const create = await api('/api/conversations', {
    method: 'POST',
    token: alice.token,
    body: { displayName: bob.displayName },
  });
  check(
    'creates a conversation by display name',
    create.status === 200 && create.body?.peerName === bob.displayName,
    `HTTP ${create.status}, peer ${create.body?.peerName}`,
  );
  const conversationId = create.body?.id;
  if (!conversationId) throw new Error('conversation creation returned no id');

  const reuse = await api('/api/conversations', {
    method: 'POST',
    token: alice.token,
    body: { participantId: bob.id },
  });
  check(
    'reuses the existing conversation by participant id',
    reuse.status === 200 && reuse.body?.id === conversationId,
    `HTTP ${reuse.status}, id ${reuse.body?.id}`,
  );

  const aliceList = await api('/api/conversations', { token: alice.token });
  const aliceThread = aliceList.body?.items?.find(item => item.id === conversationId);
  check('Alice sees the conversation', Boolean(aliceThread), `HTTP ${aliceList.status}`);
  check('sender starts with no unread messages', aliceThread?.unreadCount === 0, `unread ${aliceThread?.unreadCount}`);

  const bobList = await api('/api/conversations', { token: bob.token });
  const bobThread = bobList.body?.items?.find(item => item.id === conversationId);
  check(
    'Bob sees Alice as the peer',
    bobThread?.peerName === alice.displayName,
    `peer ${bobThread?.peerName}`,
  );

  const ticketA = await issueTicket(alice.token);
  const ticketB = await issueTicket(bob.token);
  pass('issued two WebSocket tickets');

  const socketA = await connect(ticketA);
  const socketB = await connect(ticketB);
  // Let the server finish registering both sessions before the first send; the
  // client's `open` event can arrive just before afterConnectionEstablished runs.
  await new Promise(resolve => setTimeout(resolve, 300));
  pass('opened two WebSocket connections');

  socketA.send({
    type: 'message',
    conversationId,
    body: 'smoke hello',
    clientMessageId: 'smoke-1',
  });
  const [messageForA, messageForB, ack] = await Promise.all([
    socketA.waitFor(m => m.type === 'message' && m.message?.clientMessageId === 'smoke-1', 'message for Alice'),
    socketB.waitFor(m => m.type === 'message' && m.message?.clientMessageId === 'smoke-1', 'message for Bob'),
    socketA.waitFor(m => m.type === 'ack' && m.clientMessageId === 'smoke-1', 'ack for Alice'),
  ]);
  check(
    'delivers the message to both participants',
    messageForA.message?.id === messageForB.message?.id && messageForB.message?.body === 'smoke hello',
    `message id ${messageForB.message?.id}`,
  );
  check('sender receives an ack', Boolean(ack));

  socketA.send({
    type: 'message',
    conversationId,
    body: 'smoke hello',
    clientMessageId: 'smoke-1',
  });
  const duplicate = await socketB.waitFor(
    m => m.type === 'message' && m.message?.clientMessageId === 'smoke-1',
    'duplicate delivery',
  );
  check(
    'duplicate clientMessageId returns the same message',
    duplicate.message?.id === messageForA.message?.id,
    `message id ${duplicate.message?.id}`,
  );

  const afterDuplicate = await api(`/api/conversations/${conversationId}/messages`, { token: alice.token });
  check(
    'duplicate clientMessageId is stored once',
    afterDuplicate.body?.total === 1,
    `stored ${afterDuplicate.body?.total}`,
  );

  const expectError = async (payload, code, label) => {
    socketA.send(payload);
    const error = await socketA.waitFor(m => m.type === 'error', `${label} error frame`);
    check(`${label} returns an error frame`, error.code === code, `code ${error.code}`);
    check(`${label} keeps the socket open`, socketA.isOpen);
  };

  await expectError('{not json', 'invalid_payload', 'malformed JSON');
  await expectError(
    { type: 'message', conversationId: crypto.randomUUID(), body: 'hi' },
    'conversation_not_found',
    'unknown conversation',
  );
  await expectError(
    { type: 'message', conversationId: 'not-a-uuid', body: 'hi' },
    'invalid_conversation',
    'invalid conversation id',
  );
  await expectError(
    { type: 'message', conversationId, body: '   ' },
    'invalid_message',
    'blank message body',
  );

  socketA.send({
    type: 'message',
    conversationId,
    body: 'after errors',
    clientMessageId: 'smoke-2',
  });
  const [afterErrorsA, afterErrorsB] = await Promise.all([
    socketA.waitFor(m => m.type === 'message' && m.message?.clientMessageId === 'smoke-2', 'message after errors for Alice'),
    socketB.waitFor(m => m.type === 'message' && m.message?.clientMessageId === 'smoke-2', 'message after errors for Bob'),
  ]);
  check(
    'socket still works after error frames',
    afterErrorsA.message?.body === 'after errors' && afterErrorsB.message?.body === 'after errors',
  );

  let reusedTicketStatus;
  try {
    const reused = await connect(ticketA);
    await reused.close();
    reusedTicketStatus = 101;
  } catch (error) {
    reusedTicketStatus = error.statusCode;
  }
  check('a used ticket is rejected with 401', reusedTicketStatus === 401, `status ${reusedTicketStatus ?? 'none'}`);

  await socketA.close();
  await socketB.close();

  const messages = await api(`/api/conversations/${conversationId}/messages`, { token: alice.token });
  check(
    'persists both messages',
    messages.status === 200 && messages.body?.total === 2,
    `HTTP ${messages.status}, total ${messages.body?.total}`,
  );
  const bodies = (messages.body?.items || []).map(item => item.body);
  check(
    'returns messages in chronological order',
    JSON.stringify(bodies) === JSON.stringify(['smoke hello', 'after errors']),
    bodies.join(', '),
  );

  const bobUnread = await api('/api/conversations', { token: bob.token });
  const bobAfterMessages = bobUnread.body?.items?.find(item => item.id === conversationId);
  check(
    'recipient sees two unread messages',
    bobAfterMessages?.unreadCount === 2,
    `unread ${bobAfterMessages?.unreadCount}`,
  );

  const aliceUnread = await api('/api/conversations', { token: alice.token });
  const aliceAfterMessages = aliceUnread.body?.items?.find(item => item.id === conversationId);
  check(
    'sender still has no unread messages',
    aliceAfterMessages?.unreadCount === 0,
    `unread ${aliceAfterMessages?.unreadCount}`,
  );

  const markRead = await api(`/api/conversations/${conversationId}/read`, { method: 'POST', token: bob.token });
  check('marking the conversation read succeeds', markRead.status === 200, `HTTP ${markRead.status}`);

  const bobAfterRead = await api('/api/conversations', { token: bob.token });
  const bobReadThread = bobAfterRead.body?.items?.find(item => item.id === conversationId);
  check('unread count resets after mark read', bobReadThread?.unreadCount === 0, `unread ${bobReadThread?.unreadCount}`);

  const carol = await register('C');
  created.userIds.push(carol.id);

  const outsiderRead = await api(`/api/conversations/${conversationId}/messages`, { token: carol.token });
  check(
    'non-participant cannot read messages',
    outsiderRead.status === 404 && outsiderRead.body?.code === 'NOT_FOUND',
    `HTTP ${outsiderRead.status}`,
  );
  const carolList = await api('/api/conversations', { token: carol.token });
  check('non-participant has no conversations', carolList.body?.total === 0, `total ${carolList.body?.total}`);

  const noToken = await api('/api/conversations');
  check(
    'missing token returns JSON 401',
    noToken.status === 401 && noToken.body?.code === 'UNAUTHENTICATED',
    `HTTP ${noToken.status}`,
  );

  const badToken = await api('/api/conversations', { token: 'not.a.token' });
  check('invalid token returns 401', badToken.status === 401, `HTTP ${badToken.status}`);

  const unknownName = await api('/api/conversations', {
    method: 'POST',
    token: alice.token,
    body: { displayName: 'DefinitelyNotAUser999' },
  });
  check(
    'unknown display name returns 404',
    unknownName.status === 404 && unknownName.body?.code === 'NOT_FOUND',
    `HTTP ${unknownName.status}`,
  );

  const selfConversation = await api('/api/conversations', {
    method: 'POST',
    token: alice.token,
    body: { participantId: alice.id },
  });
  check(
    'conversation with yourself returns 400',
    selfConversation.status === 400 && selfConversation.body?.code === 'BAD_REQUEST',
    `HTTP ${selfConversation.status}`,
  );

  const malformedJson = await api('/api/conversations', {
    method: 'POST',
    token: alice.token,
    rawBody: '{bad json',
  });
  check('malformed JSON returns 400', malformedJson.status === 400, `HTTP ${malformedJson.status}`);

  const malformedUuid = await api('/api/conversations/not-a-uuid/messages', { token: alice.token });
  check('malformed conversation id returns 400', malformedUuid.status === 400, `HTTP ${malformedUuid.status}`);

  const wrongMethod = await api(`/api/conversations/${conversationId}/messages`, {
    method: 'POST',
    token: alice.token,
  });
  check('wrong method returns 405', wrongMethod.status === 405, `HTTP ${wrongMethod.status}`);
}

async function cleanup() {
  if (KEEP_DATA || created.userIds.length === 0) {
    if (KEEP_DATA) {
      console.log('KEEP_DATA=1: leaving test users and conversations in place');
    }
    return;
  }

  const ids = created.userIds.map(id => `'${id}'`).join(',');
  const sql = `DELETE FROM chat_conversations WHERE participant_one IN (${ids}) OR participant_two IN (${ids}); `
    + `DELETE FROM users WHERE id IN (${ids});`;

  try {
    execFileSync(
      'docker',
      ['exec', DB_CONTAINER, 'psql', '-U', DB_USER, '-d', DB_NAME, '-v', 'ON_ERROR_STOP=1', '-c', sql],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15000 },
    );
    console.log('cleanup: removed the test users and their conversations');
  } catch {
    console.log('cleanup failed; remove the test data manually:');
    console.log(sql);
  }
}

(async () => {
  const startedAt = Date.now();
  try {
    await main();
  } catch (error) {
    fail('fatal error', error.message);
    if (process.env.DEBUG) console.error(error.stack);
  } finally {
    for (const socket of sockets) {
      try {
        await socket.close();
      } catch {
        // Best effort.
      }
    }
    await cleanup();

    const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.log(`\n${passed} passed, ${failed} failed in ${seconds}s`);
    if (failures.length > 0) {
      console.log('Failures:');
      for (const failure of failures) {
        console.log(` - ${failure.name}${failure.detail ? `: ${failure.detail}` : ''}`);
      }
    }
    process.exitCode = failed === 0 ? 0 : 1;
  }
})();
