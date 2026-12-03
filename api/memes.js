'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_SUPABASE_URL = 'https://lyytexyeumzibgzywzhh.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_vvzXOp06OrY4bQ3fsZ7cSw_8SjswBWO';
const GIPHY_BASE = 'https://api.giphy.com/v1/gifs';
const REQUEST_TIMEOUT_MS = 10000;
const BLOCKED_RE = /\b(nsfw|xxx|porn|porno|pornography|hentai|ecchi|erotic|erotica|sex|sexual|sexy|nude|nudity|naked|boob|boobs|tits|titty|nipple|nipples|pussy|vagina|penis|cock|cocks|dick|dicks|dildo|vibrator|orgasm|moan|moaning|climax|cum|cumming|ejaculate|masturbate|masturbation|fap|blowjob|handjob|rimjob|anal|bdsm|fetish|kink|kinky|slut|whore|hooker|prostitute|stripper|escort|onlyfans|milf|incest|rape|molest|pedo|loli|shota|horny|lingerie|panties|threesome|gangbang|bukkake|creampie|fuck|fucker|fucking|fucked|motherfucker|shit|shitty|bullshit|bitch|bitches|asshole|bastard|cunt|twat|wanker|bollocks|prick|douche|douchebag|jackass|dumbass|dipshit|shithead|fuk|fck|stfu|gtfo|nigga|nigger|faggot|fag|dyke|retard|retarded)\b/i;

function normalizeSafety(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/18\s*\+/g, ' nsfw ')
    .replace(/[@]/g, 'a')
    .replace(/[$]/g, 's')
    .replace(/[0]/g, 'o')
    .replace(/[1!]/g, 'i')
    .replace(/[3]/g, 'e')
    .replace(/[4]/g, 'a')
    .replace(/[5]/g, 's');
}

function isCleanText(s) {
  const raw = String(s || '');
  if (/18\s*\+/i.test(raw)) return false;
  if (BLOCKED_RE.test(raw)) return false;
  if (BLOCKED_RE.test(normalizeSafety(raw))) return false;
  return true;
}

function isCleanGiphy(g) {
  if (!g) return false;
  const rating = String(g.rating || '').toLowerCase();
  if (rating && rating !== 'g' && rating !== 'pg') return false;
  return isCleanText(g.title) && isCleanText(g.username) && isCleanText(g.slug);
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Content-Type': 'application/json; charset=utf-8'
};

function sendJson(res, statusCode, payload, extraHeaders) {
  res.statusCode = statusCode;
  for (const [name, value] of Object.entries(CORS_HEADERS)) {
    res.setHeader(name, value);
  }
  if (extraHeaders) {
    for (const [name, value] of Object.entries(extraHeaders)) {
      res.setHeader(name, value);
    }
  }
  res.end(payload === null ? '' : JSON.stringify(payload));
}

function getParams(req) {
  if (req.query && typeof req.query === 'object') {
    const pick = (k) => (typeof req.query[k] === 'string' ? req.query[k] : '');
    return {
      mode: pick('mode') || 'trending',
      q: pick('q'),
      limit: pick('limit'),
      offset: pick('offset')
    };
  }
  try {
    const parsed = new URL(req.url || '/', 'http://localhost');
    return {
      mode: parsed.searchParams.get('mode') || 'trending',
      q: parsed.searchParams.get('q') || '',
      limit: parsed.searchParams.get('limit') || '',
      offset: parsed.searchParams.get('offset') || ''
    };
  } catch (_err) {
    return { mode: 'trending', q: '', limit: '', offset: '' };
  }
}

async function verifySupabaseUser(authHeader) {
  const match = typeof authHeader === 'string' && authHeader.match(/^Bearer\s+([^\s]+)$/i);
  if (!match) return null;
  const token = match[1];

  const sbUrl = (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, '');
  const sbKey = (process.env.SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY).trim();
  if (!sbUrl.startsWith('https://') || !sbKey) return null;

  try {
    const res = await fetch(sbUrl + '/auth/v1/user', {
      method: 'GET',
      headers: {
        apikey: sbKey,
        Authorization: 'Bearer ' + token
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
    if (!res.ok) return null;
    const user = await res.json();
    return user && user.id ? user : null;
  } catch (_err) {
    return null;
  }
}

function readEnvLocalKey(name) {
  try {
    const envPath = path.join(__dirname, '..', '.env.local');
    if (!fs.existsSync(envPath)) return '';
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      if (trimmed.startsWith(name + '=')) {
        return trimmed.slice(name.length + 1).trim().replace(/^["']|["']$/g, '');
      }
    }
  } catch (_err) {}
  return '';
}

module.exports = async function handler(req, res) {
  const method = (req.method || 'GET').toUpperCase();

  if (method === 'OPTIONS') {
    return sendJson(res, 204, null);
  }

  if (method !== 'GET') {
    return sendJson(res, 405, { error: 'Method not allowed' }, { Allow: 'GET, OPTIONS' });
  }

  const user = await verifySupabaseUser(req.headers && (req.headers.authorization || req.headers.Authorization));
  if (!user) {
    return sendJson(res, 401, { error: 'Authentication required' });
  }

  const giphyKey = (process.env.GIPHY_API_KEY || readEnvLocalKey('GIPHY_API_KEY')).trim();
  if (!giphyKey) {
    return sendJson(res, 503, {
      error: 'GIPHY_API_KEY not configured on server',
      code: 'MISSING_PROVIDER_KEY'
    });
  }

  const params = getParams(req);
  const mode = ['trending', 'search', 'random'].includes(params.mode) ? params.mode : 'trending';
  const q = params.q.trim();
  const limitNum = Math.min(24, Math.max(1, parseInt(params.limit || '18', 10) || 18));
  const offsetNum = Math.min(499, Math.max(0, parseInt(params.offset || '0', 10) || 0));

  if (mode === 'search' && (!q || q.length > 50)) {
    return sendJson(res, 400, { error: 'Query must be 1 to 50 characters' });
  }
  if (q.length > 50) {
    return sendJson(res, 400, { error: 'Query must be at most 50 characters' });
  }
  if (q && !isCleanText(q)) {
    return sendJson(res, 400, { error: 'Search term blocked: keep it family-friendly.' });
  }

  let endpoint = GIPHY_BASE + '/trending';
  const qs = new URLSearchParams({
    api_key: giphyKey,
    limit: String(limitNum),
    offset: String(offsetNum),
    rating: 'pg'
  });

  if (mode === 'search') {
    endpoint = GIPHY_BASE + '/search';
    qs.set('q', q);
    qs.set('lang', 'en');
  } else if (mode === 'random') {
    endpoint = GIPHY_BASE + '/trending';
    qs.set('offset', String(Math.floor(Math.random() * 60)));
  }

  try {
    const upstream = await fetch(endpoint + '?' + qs.toString(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });

    if (!upstream.ok) {
      return sendJson(res, upstream.status, { error: 'GIPHY error ' + upstream.status });
    }

    const body = await upstream.json();
    const items = (body.data || []).filter(isCleanGiphy).map((g) => {
      const images = g.images || {};
      const fixed = images.fixed_width || images.downsized || images.original || {};
      const still = images.fixed_width_still || images.original_still || fixed;
      const orig = images.original || fixed;
      return {
        source: 'giphy',
        id: 'gp_' + g.id,
        raw_id: String(g.id),
        title: (g.title || 'GIF').trim() || 'GIF',
        image_url: orig.url || fixed.url || '',
        mp4_url: orig.mp4 || fixed.mp4 || '',
        preview_url: fixed.url || still.url || orig.url || '',
        still_url: still.url || fixed.url || '',
        page_url: g.url || ('https://giphy.com/gifs/' + g.id),
        width: parseInt(orig.width || fixed.width || '0', 10) || 0,
        height: parseInt(orig.height || fixed.height || '0', 10) || 0,
        author: g.username || '',
        attribution: 'Powered by GIPHY',
        tags: ['GIF', 'GIPHY'],
        cors_canvas: false
      };
    }).filter((item) => item.image_url);

    return sendJson(res, 200, {
      provider: 'giphy',
      attribution: 'Powered by GIPHY',
      pagination: body.pagination || { count: items.length, offset: offsetNum },
      items
    });
  } catch (err) {
    if (err && err.name === 'TimeoutError') {
      return sendJson(res, 504, { error: 'Upstream request timed out' });
    }
    return sendJson(res, 500, { error: 'Proxy fetch failed' });
  }
};
