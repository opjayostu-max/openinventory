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

function parseLen(lenStr) {
  if (!lenStr) return 0;
  const s = String(lenStr).trim();
  if (/^\d+(\.\d+)?$/.test(s)) return Math.round(parseFloat(s));
  const parts = s.split(':').map((n) => parseFloat(n) || 0);
  if (parts.length === 2) return Math.round(parts[0] * 60 + parts[1]);
  if (parts.length === 3) return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2]);
  return 0;
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(204).end();

  const q = String((req.query && req.query.q) || '').trim();
  if (!q || q.length > 80) return res.status(400).json({ error: 'Invalid query' });
  if (!isCleanText(q)) return res.status(400).json({ error: 'Search term blocked: keep it family-friendly.' });

  const safeQ = q.replace(/[^a-zA-Z0-9\s_-]/g, ' ').trim();
  if (!safeQ) return res.status(200).json({ results: [] });

  try {
    const query =
      'mediatype:audio AND (collection:sound_effects OR subject:"sound effects" OR subject:sfx) AND (title:(' +
      safeQ +
      ') OR subject:(' +
      safeQ +
      '))';
    const searchUrl =
      'https://archive.org/advancedsearch.php?q=' +
      encodeURIComponent(query) +
      '&fl[]=identifier,title,creator,licenseurl&sort[]=downloads+desc&rows=10&output=json';

    const sr = await fetch(searchUrl, {
      headers: { 'User-Agent': 'OpenInv/1.0' },
      signal: AbortSignal.timeout(7000)
    });
    if (!sr.ok) return res.status(sr.status).json({ error: 'Archive error ' + sr.status });
    const sd = await sr.json();
    const docs = ((sd && sd.response && sd.response.docs) || []).slice(0, 8);

    const resolved = await Promise.all(
      docs.map(async (doc) => {
        const title = String(doc.title || 'Sound Effect');
        const creator = Array.isArray(doc.creator) ? doc.creator.join(', ') : String(doc.creator || '');
        if (!isCleanText(title) || !isCleanText(creator)) return null;
        try {
          const mr = await fetch('https://archive.org/metadata/' + encodeURIComponent(doc.identifier) + '/files', {
            headers: { 'User-Agent': 'OpenInv/1.0' },
            signal: AbortSignal.timeout(5000)
          });
          if (!mr.ok) return null;
          const md = await mr.json();
          const files = (md && md.result) || [];
          const mp3 = files.find((f) => f && f.name && /\.mp3$/i.test(f.name) && isCleanText(f.name));
          if (!mp3) return null;
          return {
            source: 'archive',
            id: 'ar_' + doc.identifier,
            raw_id: String(doc.identifier),
            name: title.slice(0, 120),
            artist: creator.slice(0, 60),
            duration: parseLen(mp3.length),
            tags: ['SFX', 'Internet Archive'],
            preview_url:
              'https://archive.org/download/' +
              encodeURIComponent(doc.identifier) +
              '/' +
              mp3.name.split('/').map(encodeURIComponent).join('/'),
            licence: doc.licenseurl ? 'CC / Archive' : 'Public Domain',
            licence_url: doc.licenseurl || 'https://archive.org/details/' + encodeURIComponent(doc.identifier),
            page_url: 'https://archive.org/details/' + encodeURIComponent(doc.identifier)
          };
        } catch {
          return null;
        }
      })
    );

    return res.status(200).json({ results: resolved.filter(Boolean) });
  } catch {
    return res.status(500).json({ error: 'Archive fetch failed' });
  }
};
