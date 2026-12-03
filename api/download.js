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
    return res.status(400).json({ error: 'Invalid media URL' });
  }

  const reqExt = String((req.query && req.query.ext) || 'mp3').toLowerCase().replace(/[^a-z0-9]/g, '');
  const ext = ['mp3', 'mp4', 'webm', 'ogg', 'gif', 'png', 'jpg', 'jpeg', 'webp'].includes(reqExt) ? reqExt : 'mp3';
  const rawName = String((req.query && req.query.name) || 'openinv-media')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'openinv-media';
  const filename = rawName.toLowerCase().endsWith('.' + ext) ? rawName : rawName + '.' + ext;
  const isRaw = String((req.query && req.query.raw) || '') === '1';

  try {
    const upstream = await fetch(safeUrl.toString());
    if (!upstream.ok) {
      return res.status(upstream.status).json({ error: 'Upstream error ' + upstream.status });
    }
    const ct = (upstream.headers.get('content-type') || '').toLowerCase();
    const allowed =
      !ct ||
      ct.startsWith('audio/') ||
      ct.startsWith('video/') ||
      ct.startsWith('image/') ||
      ct.indexOf('ogg') !== -1 ||
      ct.indexOf('octet-stream') !== -1;

    if (!allowed) {
      return res.status(400).json({ error: 'URL is not supported media' });
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    res.setHeader('Content-Type', ct || (ext === 'mp4' ? 'video/mp4' : 'audio/mpeg'));
    if (!isRaw) {
      res.setHeader('Content-Disposition', 'attachment; filename="' + filename + '"');
    }
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.status(200).send(buf);
  } catch {
    return res.status(500).json({ error: 'Download failed' });
  }
};
