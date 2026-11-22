// Byte ranges for the landing page's reel (site/reel/*.mp4). Workers Static Assets
// answer a Range request with the whole file (200), and Safari on iPhone won't play
// a <video> unless the server answers ranges with 206. wrangler.jsonc routes
// /hearth/reel/* here first; everything else stays plain assets.

export async function ranged(req, env) {
  const res = await env.ASSETS.fetch(req);
  const range = req.headers.get('range');
  if (res.status !== 200 || (req.method !== 'GET' && req.method !== 'HEAD')) return res;
  const headers = new Headers(res.headers);
  headers.set('Accept-Ranges', 'bytes');
  const ifRange = req.headers.get('if-range');
  const stale = ifRange && ifRange !== res.headers.get('etag');
  if (!range || stale || req.method === 'HEAD') return new Response(res.body, { status: 200, headers });

  const buf = await res.arrayBuffer();
  const size = buf.byteLength;
  const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  let start, end;
  if (m && (m[1] || m[2])) {
    if (m[1] === '') { start = Math.max(0, size - Number(m[2])); end = size - 1; }
    else { start = Number(m[1]); end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1); }
  }
  if (start === undefined || start > end || start >= size) {
    headers.set('Content-Range', `bytes */${size}`);
    headers.delete('Content-Length');
    return new Response(null, { status: 416, headers });
  }
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Content-Length', String(end - start + 1));
  return new Response(buf.slice(start, end + 1), { status: 206, headers });
}
