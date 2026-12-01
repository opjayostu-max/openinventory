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

module.exports = async function handler(req, res) {
  const rawUrl = String((req.query && req.query.url) || '').trim();
  const safeUrl = isSafePublicHttps(rawUrl);
  if (!safeUrl) {
    return res.status(400).json({ error: 'Invalid audio URL' });
  }

  const rawName = String((req.query && req.query.name) || 'sound-effect')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'sound-effect';
  const filename = rawName.toLowerCase().endsWith('.mp3') ? rawName : rawName + '.mp3';

  try {
    const upstream = await fetch(safeUrl.toString());
    if (!upstream.ok) {
      return res.status(upstream.status).json({ error: 'Upstream error ' + upstream.status });
    }
    const ct = (upstream.headers.get('content-type') || '').toLowerCase();
    if (
      ct &&
      !ct.startsWith('audio/') &&
      ct.indexOf('ogg') === -1 &&
      ct.indexOf('octet-stream') === -1
    ) {
      return res.status(400).json({ error: 'URL is not audio' });
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Disposition', 'attachment; filename="' + filename + '"');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.status(200).send(buf);
  } catch {
    return res.status(500).json({ error: 'Download failed' });
  }
};
