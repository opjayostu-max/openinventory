'use strict';
// Media download proxy. Hardened against SSRF, DNS rebinding, redirect
// bypass, oversized bodies, slow upstreams and active-content (XSS) types.
const https = require('https');
const dns = require('dns');
const net = require('net');

const MAX_BYTES = 25 * 1024 * 1024; // 25 MB
const TIMEOUT_MS = 15000;
const MAX_REDIRECTS = 3;

function isPrivateIPv4(ip) {
  const p = ip.split('.').map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const a = p[0], b = p[1];
  return (
    a === 0 || a === 10 || a === 127 ||
    (a === 100 && b >= 64 && b <= 127) || // CGNAT
    (a === 169 && b === 254) ||           // link-local / cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0) ||             // 192.0.0.0/24, 192.0.2.0/24
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224                               // multicast, reserved, broadcast
  );
}

function isPrivateIp(ip) {
  ip = String(ip).toLowerCase().replace(/^\[|\]$/g, '');
  const fam = net.isIP(ip);
  if (fam === 4) return isPrivateIPv4(ip);
  if (fam !== 6) return true;
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateIPv4(mapped[1]);
  const hexMapped = ip.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hexMapped) {
    const hi = parseInt(hexMapped[1], 16), lo = parseInt(hexMapped[2], 16);
    return isPrivateIPv4([hi >> 8, hi & 255, lo >> 8, lo & 255].join('.'));
  }
  if (ip === '::' || ip === '::1') return true;
  const first = parseInt(ip.split(':')[0] || '0', 16);
  if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 unique-local
  if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((first & 0xff00) === 0xff00) return true; // multicast
  if (ip.startsWith('64:ff9b:') || ip.startsWith('2001:db8') || ip.startsWith('100::')) return true;
  return false;
}

function parsePublicHttps(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:') return null;
    if (u.username || u.password) return null;
    if (u.port && u.port !== '443') return null;
    const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (!h || h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return null;
    if (net.isIP(h) && isPrivateIp(h)) return null;
    return u;
  } catch (e) {
    return null;
  }
}

// Resolve at connect time and refuse private addresses (closes DNS rebinding).
function safeLookup(hostname, options, cb) {
  if (typeof options === 'function') { cb = options; options = {}; }
  dns.lookup(hostname, { all: true }, (err, addrs) => {
    if (err) return cb(err);
    const ok = (addrs || []).filter((a) => !isPrivateIp(a.address));
    if (!ok.length || ok.length !== addrs.length) {
      return cb(new Error('blocked address'));
    }
    if (options && options.all) return cb(null, ok);
    return cb(null, ok[0].address, ok[0].family);
  });
}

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

// Safe, passive media types only. No svg / html / xml / javascript.
function pickType(ct, ext) {
  const t = (ct || '').split(';')[0].trim();
  if (/^audio\/[a-z0-9.+-]+$/.test(t) || /^video\/[a-z0-9.+-]+$/.test(t)) return t;
  if (['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif'].includes(t)) return t;
  if (t === 'application/ogg') return 'audio/ogg';
  if (!t || t === 'application/octet-stream' || t === 'binary/octet-stream') {
    return { mp4: 'video/mp4', webm: 'video/webm', ogg: 'audio/ogg', gif: 'image/gif', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', mp3: 'audio/mpeg' }[ext] || 'application/octet-stream';
  }
  return null;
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
  const ext = ['mp3', 'mp4', 'webm', 'ogg', 'gif', 'png', 'jpg', 'jpeg', 'webp'].includes(reqExt) ? reqExt : 'mp3';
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
    res.setHeader('Content-Type', type);
    if (!isRaw) res.setHeader('Content-Disposition', 'attachment; filename="' + filename + '"');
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
