const BLOCKED_RE = /\b(nsfw|xxx|porn|porno|pornography|hentai|erotic|erotica|sex|sexual|sexy|nude|nudity|naked|boob|boobs|tits|titty|nipple|nipples|pussy|vagina|penis|cock|cocks|dick|dicks|dildo|vibrator|orgasm|moan|moaning|climax|cum|cumming|ejaculate|masturbate|masturbation|fap|blowjob|handjob|rimjob|anal|bdsm|fetish|kink|kinky|slut|whore|hooker|prostitute|stripper|escort|onlyfans|milf|incest|rape|molest|pedo|loli|shota|horny|lingerie|panties|threesome|gangbang|bukkake|creampie|fuck|fucker|fucking|fucked|motherfucker|shit|shitty|bullshit|bitch|bitches|asshole|bastard|cunt|twat|wanker|bollocks|prick|douche|douchebag|jackass|dumbass|dipshit|shithead|fuk|fck|stfu|gtfo|nigga|nigger|faggot|fag|dyke|retard|retarded)\b/i;

function normalizeText(s) {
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
  if (BLOCKED_RE.test(normalizeText(raw))) return false;
  return true;
}

function isCleanSound(s) {
  if (!s) return false;
  if (!isCleanText(s.name)) return false;
  if (!isCleanText(s.username)) return false;
  if (Array.isArray(s.tags) && s.tags.some((t) => !isCleanText(t))) return false;
  return true;
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const key = process.env.FREESOUND_API_KEY;
  if (!key) {
    return res.status(503).json({ error: 'FREESOUND_API_KEY not configured in Vercel' });
  }

  const q = String((req.query && req.query.q) || '').trim();
  if (!q || q.length > 100) {
    return res.status(400).json({ error: 'Invalid query' });
  }

  if (!isCleanText(q)) {
    return res.status(400).json({ error: 'Search term blocked: keep it family-friendly.' });
  }

  try {
    const url =
      'https://freesound.org/apiv2/search/text/?query=' +
      encodeURIComponent(q) +
      '&fields=id,name,duration,tags,previews,license,username&sort=score&page_size=24&token=' +
      encodeURIComponent(key);

    const r = await fetch(url);
    if (!r.ok) {
      return res.status(r.status).json({ error: 'Freesound error ' + r.status });
    }
    const data = await r.json();
    if (Array.isArray(data.results)) {
      data.results = data.results.filter(isCleanSound);
    }
    return res.status(200).json(data);
  } catch (err) {
    return res.status(500).json({ error: 'Proxy fetch failed' });
  }
};
