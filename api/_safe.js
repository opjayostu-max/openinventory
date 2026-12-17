'use strict';
// Shared SSRF guards for the /api functions (underscore prefix = not a route).
const dns = require('dns');
const net = require('net');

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


// Resolve a hostname now and make sure every address is public (for code paths
// that hand the URL to something else, e.g. a child process).
function assertPublicHost(hostname) {
  const h = String(hostname).replace(/^\[|\]$/g, '');
  if (net.isIP(h)) return Promise.resolve(!isPrivateIp(h));
  return new Promise((resolve) => {
    dns.lookup(h, { all: true }, (err, addrs) => {
      resolve(!err && !!addrs && addrs.length > 0 && addrs.every((a) => !isPrivateIp(a.address)));
    });
  });
}

// True when hostname is `domain` or a subdomain of it (not a lookalike).
function hostIs(hostname, domain) {
  const h = String(hostname).toLowerCase();
  return h === domain || h.endsWith('.' + domain);
}

module.exports = { isPrivateIp, parsePublicHttps, safeLookup, assertPublicHost, hostIs };
