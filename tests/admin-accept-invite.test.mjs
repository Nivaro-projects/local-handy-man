/**
 * Admin invite acceptance: a token must be claimed before anyone is promoted.
 *
 * The previous handler promoted first and ignored a failed mark-used write, so
 * the same invite could mint more than one admin.
 */

import http from 'node:http';

const USER_A = '3f1c2a10-5d4e-4f6a-8b7c-9d0e1f2a3b4c';
const USER_B = '7a8b9c0d-1e2f-4a3b-9c8d-7e6f5a4b3c2d';
const TOKEN = 'invite-token-abc';

let server;
let handler;
let state;
let passed = 0;

function check(condition, message) {
  if (!condition) throw new Error(`Assertion failed: ${message}`);
  passed++;
  console.log(`  PASS: ${message}`);
}

function checkEqual(actual, expected, message) {
  if (actual !== expected) {
    throw new Error(`Assertion failed: ${message} (expected ${expected}, got ${actual})`);
  }
  passed++;
  console.log(`  PASS: ${message}`);
}

function futureIso() {
  return new Date(Date.now() + 60 * 60 * 1000).toISOString();
}

function resetState(overrides = {}) {
  state = {
    usersByToken: {
      'token-a': USER_A,
      'token-b': USER_B,
    },
    invite: {
      token: TOKEN,
      used_at: null,
      used_by: null,
      expires_at: futureIso(),
    },
    inviteLookupError: false,
    claimError: false,
    promoteError: false,
    promoted: [],
    ...overrides,
  };
}

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : null;
}

function createRes() {
  const headers = {};
  return {
    statusCode: 0,
    body: '',
    headers,
    status(code) {
      this.statusCode = code;
      return this;
    },
    setHeader(name, value) {
      headers[name.toLowerCase()] = value;
    },
    json(body) {
      this.body = JSON.stringify(body);
      return this;
    },
    end(chunk = '') {
      this.body += chunk;
    },
  };
}

async function callHandler({ method = 'POST', body = { token: TOKEN }, token = 'token-a' } = {}) {
  const headers = token ? { authorization: `Bearer ${token}` } : {};
  const res = createRes();
  await handler({ method, headers, body }, res);
  return {
    status: res.statusCode,
    body: res.body ? JSON.parse(res.body) : null,
  };
}

async function quietly(fn) {
  const original = console.error;
  console.error = () => {};
  try {
    return await fn();
  } finally {
    console.error = original;
  }
}

function wantsObject(req) {
  return String(req.headers.accept || '').includes('application/vnd.pgrst.object+json');
}

function sendRows(req, res, rows) {
  if (wantsObject(req)) {
    if (rows.length === 1) return sendJson(res, 200, rows[0]);
    return sendJson(res, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' });
  }
  return sendJson(res, 200, rows);
}

server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');

  if (url.pathname === '/auth/v1/user') {
    const auth = String(req.headers.authorization || '');
    const bearer = auth.startsWith('Bearer ') ? auth.slice('Bearer '.length) : '';
    const userId = state.usersByToken[bearer];
    if (!userId) return sendJson(res, 401, { message: 'invalid token' });
    return sendJson(res, 200, { id: userId, aud: 'authenticated', role: 'authenticated' });
  }

  if (url.pathname === '/rest/v1/admin_invites' && req.method === 'GET') {
    if (state.inviteLookupError) {
      return sendJson(res, 500, { code: 'XX000', message: 'lookup failed' });
    }
    const token = url.searchParams.get('token')?.replace(/^eq\./, '');
    const rows = state.invite && state.invite.token === token ? [state.invite] : [];
    return sendRows(req, res, rows);
  }

  if (url.pathname === '/rest/v1/admin_invites' && req.method === 'PATCH') {
    if (state.claimError) {
      return sendJson(res, 500, { code: 'XX000', message: 'claim failed' });
    }

    const body = await readBody(req);
    const token = url.searchParams.get('token')?.replace(/^eq\./, '');
    const usedAtIsNull = url.searchParams.get('used_at') === 'is.null';
    const expiresGt = url.searchParams.get('expires_at')?.replace(/^gt\./, '');
    const usedByEq = url.searchParams.get('used_by')?.replace(/^eq\./, '');

    // Check-and-set with no await so two in-flight claims cannot both win.
    if (!state.invite || state.invite.token !== token) {
      return sendRows(req, res, []);
    }

    // Release path after a failed promotion: used_by=eq.<claimer>
    if (usedByEq) {
      if (state.invite.used_by !== usedByEq) return sendRows(req, res, []);
      state.invite = { ...state.invite, ...body };
      return sendRows(req, res, [state.invite]);
    }

    if (usedAtIsNull && state.invite.used_at) {
      return sendRows(req, res, []);
    }
    if (expiresGt && !(state.invite.expires_at > expiresGt)) {
      return sendRows(req, res, []);
    }

    state.invite = { ...state.invite, ...body };
    return sendRows(req, res, [state.invite]);
  }

  if (url.pathname === '/rest/v1/admin_users' && (req.method === 'POST' || req.method === 'PATCH')) {
    const body = await readBody(req);
    if (state.promoteError) {
      return sendJson(res, 500, { code: 'XX000', message: 'promote failed' });
    }
    const row = Array.isArray(body) ? body[0] : body;
    state.promoted.push(row);
    return sendJson(res, 201, row);
  }

  sendJson(res, 404, { message: `unexpected ${req.method} ${url.pathname}` });
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();

process.env.SUPABASE_URL = `http://127.0.0.1:${port}`;
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

const module = await import('../api/admin/accept-invite.mjs');
handler = module.default;

resetState();
let result = await callHandler({ method: 'GET' });
checkEqual(result.status, 405, 'rejects non-POST methods');

resetState();
result = await callHandler({ token: null });
checkEqual(result.status, 401, 'rejects a request without a bearer token');

resetState();
result = await callHandler({ body: {} });
checkEqual(result.status, 400, 'rejects a missing invite token');

resetState({ invite: null });
result = await callHandler();
checkEqual(result.status, 404, 'returns 404 when the invite does not exist');

resetState({
  invite: { token: TOKEN, used_at: '2026-01-01T00:00:00.000Z', used_by: USER_A, expires_at: futureIso() },
});
result = await callHandler();
checkEqual(result.status, 410, 'rejects an invite that was already used');
checkEqual(state.promoted.length, 0, 'does not promote when the invite is already used');

resetState({
  invite: { token: TOKEN, used_at: null, used_by: null, expires_at: '2020-01-01T00:00:00.000Z' },
});
result = await callHandler();
checkEqual(result.status, 410, 'rejects an expired invite');
checkEqual(state.promoted.length, 0, 'does not promote when the invite is expired');

resetState();
result = await callHandler();
checkEqual(result.status, 200, 'accepts a valid unused invite');
checkEqual(state.promoted.length, 1, 'promotes exactly one user');
checkEqual(state.promoted[0].auth_user_id, USER_A, 'promotes the authenticated caller');
check(Boolean(state.invite.used_at), 'marks the invite used');
checkEqual(state.invite.used_by, USER_A, 'records who consumed the invite');

resetState();
result = await callHandler({ token: 'token-a' });
checkEqual(result.status, 200, 'first acceptor succeeds');
result = await callHandler({ token: 'token-b' });
checkEqual(result.status, 410, 'second acceptor is rejected after the invite is claimed');
checkEqual(state.promoted.length, 1, 'a consumed invite cannot promote a second user');
checkEqual(state.promoted[0].auth_user_id, USER_A, 'only the first acceptor is promoted');

resetState();
const [first, second] = await Promise.all([
  callHandler({ token: 'token-a' }),
  callHandler({ token: 'token-b' }),
]);
const statuses = [first.status, second.status].sort();
checkEqual(statuses[0], 200, 'one concurrent acceptor succeeds');
checkEqual(statuses[1], 410, 'the other concurrent acceptor is rejected');
checkEqual(state.promoted.length, 1, 'a concurrent race still promotes only one user');

resetState({ claimError: true });
result = await quietly(() => callHandler());
checkEqual(result.status, 500, 'fails closed when the invite cannot be claimed');
checkEqual(state.promoted.length, 0, 'does not promote if the invite claim fails');

resetState({ promoteError: true });
result = await quietly(() => callHandler());
checkEqual(result.status, 500, 'returns 500 when promotion fails');
checkEqual(state.invite.used_at, null, 'releases the invite if promotion fails');

server.close();
console.log(`\n${passed} admin accept-invite checks passed.`);
