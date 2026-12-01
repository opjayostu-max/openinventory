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
    return res.status(200).json(data);
  } catch (err) {
    return res.status(500).json({ error: 'Proxy fetch failed' });
  }
};
