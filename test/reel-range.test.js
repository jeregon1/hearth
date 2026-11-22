import test from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../src/worker/index.js';

// The landing page's reel needs 206 answers or Safari on iPhone won't play it.
const body = new Uint8Array(1000).map((_, i) => i % 256);
const env = {
  ASSETS: {
    fetch: async () => new Response(body, { headers: { 'content-type': 'video/mp4', etag: '"v1"' } }),
  },
};
const get = (headers = {}, method = 'GET') =>
  handle(new Request('https://mutaafaziz.com/hearth/reel/hero-16x9.mp4', { method, headers }), env);

test('reel: no Range → the whole file, ranges advertised', async () => {
  const res = await get();
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('accept-ranges'), 'bytes');
  assert.equal(res.headers.get('content-type'), 'video/mp4');
  assert.equal((await res.arrayBuffer()).byteLength, 1000);
});

test('reel: Safari probe bytes=0-1 → 206 with two bytes', async () => {
  const res = await get({ range: 'bytes=0-1' });
  assert.equal(res.status, 206);
  assert.equal(res.headers.get('content-range'), 'bytes 0-1/1000');
  assert.equal(res.headers.get('content-length'), '2');
  assert.deepEqual([...new Uint8Array(await res.arrayBuffer())], [0, 1]);
});

test('reel: open-ended, suffix and clamped ranges', async () => {
  let res = await get({ range: 'bytes=990-' });
  assert.equal(res.headers.get('content-range'), 'bytes 990-999/1000');
  res = await get({ range: 'bytes=-10' });
  assert.equal(res.headers.get('content-range'), 'bytes 990-999/1000');
  res = await get({ range: 'bytes=500-5000' });
  assert.equal(res.headers.get('content-range'), 'bytes 500-999/1000');
});

test('reel: unsatisfiable → 416; stale If-Range → whole file', async () => {
  assert.equal((await get({ range: 'bytes=2000-' })).status, 416);
  assert.equal((await get({ range: 'bytes=0-1', 'if-range': '"old"' })).status, 200);
  assert.equal((await get({ range: 'bytes=0-1', 'if-range': '"v1"' })).status, 206);
});
