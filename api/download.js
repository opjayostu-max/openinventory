'use strict';
// Media download proxy. Hardened against SSRF, DNS rebinding, redirect
// bypass, oversized bodies, slow upstreams and active-content (XSS) types.
const https = require('https');
const { isPrivateIp, parsePublicHttps, safeLookup } = require('./_safe');

const MAX_BYTES = 25 * 1024 * 1024; // 25 MB
const TIMEOUT_MS = 15000;
const MAX_REDIRECTS = 3;

function fetchOnce(u) {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        protocol: 'https:',
        hostname: u.hostname.replace(/^\[|\]$/g, ''),
        port: 443,
        path: u.pathname + u.search,
        method: 'GET',
        lookup: safeLookup,
        headers: { 'User-Agent': 'OpenInv-Proxy/1.0', Accept: 'audio/*,video/*,image/*', 'Accept-Encoding': 'identity' },
        timeout: TIMEOUT_MS,
      },
      resolve
    );
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    req.end();
  });
}

async function fetchSafe(startUrl) {
  let u = startUrl;
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const res = await fetchOnce(u);
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
      res.resume();
      const next = parsePublicHttps(new URL(res.headers.location, u).toString());
      if (!next) throw new Error('blocked redirect');
      u = next;
      continue;
    }
    return res;
  }
  throw new Error('too many redirects');
}

function readCapped(res) {
  return new Promise((resolve, reject) => {
    const len = parseInt(res.headers['content-length'] || '0', 10);
    if (len > MAX_BYTES) { res.destroy(); return reject(new Error('too large')); }
    const chunks = [];
    let total = 0;
    const timer = setTimeout(() => { res.destroy(); reject(new Error('timeout')); }, TIMEOUT_MS * 2);
    res.on('data', (c) => {
      total += c.length;
      if (total > MAX_BYTES) { clearTimeout(timer); res.destroy(); return reject(new Error('too large')); }
      chunks.push(c);
    });
    res.on('end', () => { clearTimeout(timer); resolve(Buffer.concat(chunks)); });
    res.on('error', (e) => { clearTimeout(timer); reject(e); });
  });
}

// Media types we pass through as-is (passive, cannot run script).
// Returns {type, inline}. Anything that can carry active content (html, svg,
// xml, javascript, ...) is refused; other files are forced to download as
// application/octet-stream so a browser never renders them from our origin.
function pickType(ct, ext) {
  const t = (ct || '').split(';')[0].trim();
  if (/^audio\/[a-z0-9.+-]+$/.test(t) || /^video\/[a-z0-9.+-]+$/.test(t)) return { type: t, inline: true };
  if (['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif'].includes(t)) return { type: t, inline: true };
  if (t === 'application/ogg') return { type: 'audio/ogg', inline: true };
  if (/html|xml|svg|javascript|ecmascript/.test(t)) return null;
  if (!t || t === 'application/octet-stream' || t === 'binary/octet-stream') {
    const guess = { mp4: 'video/mp4', webm: 'video/webm', ogg: 'audio/ogg', gif: 'image/gif', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', mp3: 'audio/mpeg', wav: 'audio/wav', flac: 'audio/flac' }[ext];
    return guess ? { type: guess, inline: true } : { type: 'application/octet-stream', inline: false };
  }
  return { type: 'application/octet-stream', inline: false };
}

async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Referrer-Policy', 'no-referrer');

  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rawUrl = String((req.query && req.query.url) || '').trim();
  if (rawUrl.length > 2048) return res.status(400).json({ error: 'Invalid media URL' });
  const safeUrl = parsePublicHttps(rawUrl);
  if (!safeUrl) return res.status(400).json({ error: 'Invalid media URL' });

  const reqExt = String((req.query && req.query.ext) || 'mp3').toLowerCase().replace(/[^a-z0-9]/g, '');
  const ext = ['mp3', 'mp4', 'webm', 'ogg', 'wav', 'flac', 'gif', 'png', 'jpg', 'jpeg', 'webp', 'pdf', 'zip', 'txt', 'bin'].includes(reqExt) ? reqExt : 'mp3';
  const rawName = String((req.query && req.query.name) || 'openinv-media')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'openinv-media';
  const filename = rawName.toLowerCase().endsWith('.' + ext) ? rawName : rawName + '.' + ext;
  const isRaw = String((req.query && req.query.raw) || '') === '1';

  try {
    const upstream = await fetchSafe(safeUrl);
    if (upstream.statusCode < 200 || upstream.statusCode >= 300) {
      upstream.resume();
      return res.status(upstream.statusCode === 404 ? 404 : 502).json({ error: 'Upstream error ' + upstream.statusCode });
    }
    const type = pickType(upstream.headers['content-type'], ext);
    if (!type) {
      upstream.resume();
      return res.status(400).json({ error: 'URL is not supported media' });
    }
    const buf = await readCapped(upstream);
    res.setHeader('Content-Type', type.type);
    if (!isRaw || !type.inline) res.setHeader('Content-Disposition', 'attachment; filename="' + filename + '"');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.status(200).send(buf);
  } catch (e) {
    const msg = String(e && e.message);
    if (msg === 'too large') return res.status(413).json({ error: 'File too large' });
    if (msg === 'timeout') return res.status(504).json({ error: 'Upstream timeout' });
    return res.status(502).json({ error: 'Download failed' });
  }
}

module.exports = handler;
module.exports._isPrivateIp = isPrivateIp;
module.exports._parsePublicHttps = parsePublicHttps;
