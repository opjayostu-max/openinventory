const MAX_BYTES = 50 * 1024 * 1024; // 50 MB limit for serverless safety

function isSafePublicHttps(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:') return null;
    const h = u.hostname.toLowerCase();
    if (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '0.0.0.0' ||
      h === '::1' ||
      h.startsWith('10.') ||
      h.startsWith('192.168.') ||
      h.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
      h.endsWith('.local') ||
      h.endsWith('.internal')
    ) {
      return null;
    }
    return u;
  } catch {
    return null;
  }
}

async function fetchSafe(urlObj, hops = 0) {
  if (hops > 3) throw new Error('Too many redirects');
  const res = await fetch(urlObj.toString(), {
    redirect: 'manual',
    signal: AbortSignal.timeout(15000)
  });
  if (res.status >= 300 && res.status < 400) {
    const loc = res.headers.get('location');
    if (!loc) throw new Error('Invalid redirect');
    const nextUrl = isSafePublicHttps(new URL(loc, urlObj).toString());
    if (!nextUrl) throw new Error('Unsafe redirect target');
    return fetchSafe(nextUrl, hops + 1);
  }
  return res;
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const rawUrl = String((req.query && req.query.url) || '').trim();
  const safeUrl = isSafePublicHttps(rawUrl);
  if (!safeUrl) {
    return res.status(400).json({ error: 'Invalid or unsafe URL (only public HTTPS URLs are allowed)' });
  }

  const reqExt = String((req.query && req.query.ext) || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
  const ext = ['mp3', 'mp4', 'webm', 'ogg', 'wav', 'flac', 'gif', 'png', 'jpg', 'jpeg', 'webp', 'pdf', 'zip', 'txt', 'bin'].includes(reqExt) ? reqExt : 'bin';
  const rawName = String((req.query && req.query.name) || 'openinv-file')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'openinv-file';
  const filename = rawName.toLowerCase().endsWith('.' + ext) ? rawName : rawName + '.' + ext;
  const isRaw = String((req.query && req.query.raw) || '') === '1';

  try {
    const upstream = await fetchSafe(safeUrl);
    if (!upstream.ok) {
      return res.status(upstream.status).json({ error: 'Upstream error ' + upstream.status });
    }

    const contentLength = Number(upstream.headers.get('content-length') || 0);
    if (contentLength > MAX_BYTES) {
      return res.status(413).json({ error: 'File exceeds 50 MB serverless download limit' });
    }

    const ct = (upstream.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html')) {
      return res.status(400).json({ error: 'URL points to an HTML webpage, not a direct file' });
    }

    const reader = upstream.body.getReader();
    const chunks = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > MAX_BYTES) {
        await reader.cancel();
        return res.status(413).json({ error: 'File exceeds 50 MB serverless download limit' });
      }
      chunks.push(value);
    }

    const buf = Buffer.concat(chunks, total);
    res.setHeader('Content-Type', ct || 'application/octet-stream');
    res.setHeader('Content-Length', String(buf.length));
    if (!isRaw) {
      res.setHeader('Content-Disposition', 'attachment; filename="' + filename + '"');
    }
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.status(200).send(buf);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Download failed' });
  }
};
