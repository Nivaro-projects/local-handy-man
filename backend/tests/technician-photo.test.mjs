/** Technician photos: what a saved file may contain, who may do what, and that a swapped photo is never approved unseen. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'https://db.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key';
process.env.UPSTASH_REDIS_REST_URL = 'https://redis.test';
process.env.UPSTASH_REDIS_REST_TOKEN = 'redis-token';

const part = (marker, body) => Buffer.concat([Buffer.from([0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255]), Buffer.from(body)]);
const frame = (w, h) => part(0xc0, [8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0]);
const scan = Buffer.concat([part(0xda, [1, 1, 0, 0, 63, 0]), Buffer.from([1, 0xff, 0, 2, 0xff, 0xd0, 3])]);
const jpeg = ({ w = 512, h = 512, before = [], after = [] } = {}) =>
  Buffer.concat([Buffer.from([0xff, 0xd8]), ...before, frame(w, h), scan, ...after, Buffer.from([0xff, 0xd9])]);

const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const T = 'd0000000-0000-4000-8000-000000000001';
let db;
const reset = () => {
  db = { status: 'Approved', row: null, files: new Set(), failSave: false, failDelete: false, bookingQuery: null, log: [], techDeleted: false };
};
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url);
  const method = init.method || 'GET';
  const headers = new Headers(init.headers);
  const json = typeof init.body === 'string' ? JSON.parse(init.body) : null;
  if (url.host === 'redis.test') return reply(200, [{ result: 1 }, { result: 1 }]);
  if (url.pathname === '/auth/v1/user') {
    const id = headers.get('Authorization').slice(7);
    return ['tech', 'cust', 'boss'].includes(id) ? reply(200, { id }) : reply(401, { msg: 'bad token' });
  }
  if (url.pathname.startsWith('/storage/v1/object/sign/')) return reply(200, json.paths.map((path) => ({ path, error: null, signedURL: `/signed/${path}` })));
  if (url.pathname.startsWith('/storage/v1/object/list/')) return reply(200, [...db.files].map((f) => ({ name: f.split('/')[1] })));
  if (url.pathname.startsWith('/storage/v1/object/')) {
    if (method === 'DELETE') {
      if (db.failDelete) return reply(500, { message: 'down' });
      json.prefixes.forEach((p) => db.files.delete(p));
      return reply(200, []);
    }
    const path = url.pathname.split('/technician-photos/')[1];
    db.files.add(path);
    db.onUpload?.();
    return reply(200, { Id: '1', Key: path });
  }
  const table = url.pathname.split('/').pop();
  const single = (headers.get('Accept') ?? '').includes('vnd.pgrst.object');
  const rows = (list) => reply(200, single ? list[0] : list);
  if (table === 'admin_users') return rows(url.searchParams.get('auth_user_id') === 'eq.boss' ? [{ role: 'admin' }] : []);
  if (table === 'customers') return rows(url.searchParams.get('id') === 'eq.cust' ? [{ full_name: 'C' }] : []);
  if (table === 'payments' || table === 'commissions') return rows([]);
  if (table === 'audit_log') { db.log.push(json.action); return reply(201, []); }
  if (table === 'bookings') {
    if (method !== 'GET') return reply(200, []);
    db.bookingQuery = url.searchParams;
    return rows(url.searchParams.has('customer_id') && db.row ? [{ id: 'LH-1', technician: { status: 'Approved', photo: db.row } }] : []);
  }
  if (table === 'technicians') {
    if (method === 'DELETE') db.techDeleted = true;
    if (method !== 'GET') return rows([{ id: T }]);
    return rows(url.searchParams.get('auth_user_id') === 'eq.tech' ? [{ id: T, status: db.status, full_name: 'T' }] : []);
  }
  if (method === 'POST') {
    if (db.failSave) return reply(500, { message: 'down' });
    db.row = { approved_path: null, ...db.row, ...json };
    return rows([db.row]);
  }
  if (method === 'DELETE') { db.row = null; return reply(200, []); }
  if (method === 'PATCH') {
    if (url.searchParams.get('pending_path') !== `eq.${db.row?.pending_path}`) return reply(200, []);
    Object.assign(db.row, json);
  }
  return rows(db.row ? [{ technician_id: T, ...db.row }] : []);
};

const { cleanJpeg } = await import('../api/_lib/technicianPhoto.mjs');
const { default: account } = await import('../api/account.mjs');
const { default: admin } = await import('../api/admin/technicians.mjs');
const call = async (handler, method, token, body, query = {}) => {
  const res = { status(s) { this.code = s; return this; }, setHeader() {}, end(b) { this.body = JSON.parse(b); } };
  await handler({ method, headers: token ? { authorization: `Bearer ${token}` } : {}, body, query }, res);
  return res;
};
const save = (token, photo = jpeg().toString('base64')) => call(account, 'POST', token, { scope: 'technician', action: 'photo', photo });
const asAdmin = (action, body = {}, token = 'boss', method = 'POST') => call(admin, method, token, { id: T, ...body }, { action });
const test = async (name, run) => { reset(); await run(); console.log(`  PASS: ${name}`); };
const realError = console.error;
console.error = () => {};

await test('a photo approved while its replacement uploads is not deleted', async () => {
  await save('tech');
  const first = db.row.pending_path;
  db.onUpload = () => Object.assign(db.row, { approved_path: first, pending_path: null });
  assert.equal((await save('tech')).code, 200);
  assert.equal(db.row.approved_path, first);
  assert.ok(db.files.has(first) && db.files.has(db.row.pending_path) && db.files.size === 2);
});
await test('hidden details and anything after the end are cut out, and the picture data stays', () => {
  const dirty = Buffer.concat([jpeg({ before: [part(0xe1, Buffer.from('Exif GPS')), part(0xfe, Buffer.from('note'))], after: [part(0xe2, Buffer.from('GPS'))] }), Buffer.from('<script>')]);
  assert.deepEqual(cleanJpeg(dirty), jpeg());
});
await test('other files, other sizes, cut files and big files are refused', () => {
  const good = jpeg();
  for (const bad of [
    Buffer.alloc(0), Buffer.from('GIF89a'), Buffer.from('<svg onload=1>'), jpeg({ w: 4000 }), jpeg({ h: 100 }), jpeg({ before: [frame(512, 512)] }),
    good.subarray(0, -2), good.subarray(0, 9), Buffer.from([0xff, 0xd8, 0xff, 0xd9]), jpeg({ before: Array(8).fill(part(0xe1, Buffer.alloc(60000))) }),
  ]) assert.equal(cleanJpeg(bad), null);
});
await test('only a technician saves a photo, and not while blocked or rejected', async () => {
  assert.equal((await save(null)).code, 401);
  assert.equal((await save('cust')).code, 403);
  for (const status of ['Blocked', 'Rejected']) { db.status = status; assert.equal((await save('tech')).code, 403); }
  db.status = 'Approved';
  for (const bad of [0, {}, 'not base64!', Buffer.from('GIF89a').toString('base64')]) assert.equal((await save('tech', bad)).code, 400);
  assert.equal(db.files.size, 0);
});
await test('a new photo waits, the approved one stays, and a failed save leaves both alone', async () => {
  db.row = { approved_path: `${T}/old.jpg`, pending_path: null, refused: false };
  db.files.add(`${T}/old.jpg`);
  db.failSave = true;
  assert.equal((await save('tech')).code, 500);
  assert.deepEqual([...db.files], [`${T}/old.jpg`]);
  db.failSave = false;
  assert.equal((await save('tech')).body.photo.state, 'waiting');
  assert.equal(db.row.approved_path, `${T}/old.jpg`);
  assert.equal(db.files.size, 2);
});
await test('only an admin decides, and only on the photo they saw', async () => {
  await save('tech');
  const seen = (await asAdmin('photos')).body.photos[0].waiting.id;
  for (const token of ['tech', 'cust']) for (const action of ['photos', 'approve-photo', 'reject-photo']) assert.equal((await asAdmin(action, { photoId: seen }, token)).code, 403);
  await save('tech');
  assert.equal((await asAdmin('approve-photo', { photoId: seen })).code, 409);
  assert.equal(db.row.approved_path, null);
  assert.equal((await asAdmin('approve-photo', { photoId: db.row.pending_path })).code, 200);
  assert.ok(db.row.approved_path && !db.row.pending_path);
  assert.deepEqual(db.log, ['TECHNICIAN_PHOTO_APPROVED']);
});
await test('a customer gets approved photos for their own open jobs only', async () => {
  await save('tech');
  const get = () => call(account, 'GET', 'cust', undefined, { scope: 'customer', view: 'photo' });
  assert.deepEqual((await get()).body.photos, {}, 'a waiting photo is not shown');
  await asAdmin('approve-photo', { photoId: db.row.pending_path });
  assert.deepEqual(Object.keys((await get()).body.photos), ['LH-1']);
  assert.equal(db.bookingQuery.get('customer_id'), 'eq.cust');
  assert.equal(db.bookingQuery.get('status'), 'in.(Assigned,Accepted,In Progress)');
  assert.equal(db.bookingQuery.get('technician.status'), 'eq.Approved');
});
await test('files go when the technician removes the photo or an admin removes the technician', async () => {
  await save('tech');
  assert.equal((await save('tech', null)).body.photo.state, 'none');
  assert.equal(db.files.size, 0);
  await save('tech');
  db.failDelete = true;
  assert.equal((await asAdmin('remove', {}, 'boss', 'DELETE')).code, 500);
  assert.equal(db.techDeleted, false, 'the technician stays until the files are gone');
  db.failDelete = false;
  assert.equal((await asAdmin('remove', {}, 'boss', 'DELETE')).code, 200);
  assert.equal(db.files.size, 0);
});
await test('the crop always covers the square and cuts the part on screen', async () => {
  const source = fs.readFileSync(new URL('../../frontend/src/lib/photoCrop.ts', import.meta.url), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const { cutOut, hold, START, zoomTo } = await import(`data:text/javascript,${encodeURIComponent(js)}`);
  const size = { width: 4000, height: 3000 };
  assert.deepEqual(cutOut(size, START), { left: 500, top: 0, side: 3000 });
  assert.equal(Math.round(cutOut(size, hold(size, { zoom: 1, x: 9, y: 9 })).left), 0);
  const far = cutOut(size, hold(size, { zoom: 2, x: -9, y: -9 }));
  assert.deepEqual([Math.round(far.left + far.side), Math.round(far.top + far.side)], [4000, 3000]);
  assert.deepEqual(zoomTo(size, zoomTo(size, START, 99), 1), START);
});
await test('customers no longer read the technicians table', () => {
  const read = (p) => fs.readFileSync(new URL(`../../frontend/src/${p}`, import.meta.url), 'utf8');
  assert.ok(!read('components/CustomerDashboard.tsx').includes('technicianService'));
  assert.ok(read('services/bookingService.ts').split('public async fetchBookingsForCustomer')[1].split('private async')[0].includes("rpc('my_booking_technicians')"));
});
console.error = realError;
