const { execFile } = require('child_process');
const { promisify } = require('util');
const { parsePublicHttps, assertPublicHost, hostIs } = require('./_safe');
const execFileAsync = promisify(execFile);

// Only public https URLs (port 443, no credentials, no private addresses).
function isSafePublicUrl(rawUrl) {
  if (String(rawUrl).length > 2048) return null;
  return parsePublicHttps(rawUrl);
}

// Keep only https links in anything we return to the browser.
function httpsOnly(u) {
  try {
    const x = new URL(String(u));
    return x.protocol === 'https:' ? x.toString() : '';
  } catch (e) {
    return '';
  }
}

function detectPlatform(hostname) {
  const is = (d) => hostIs(hostname, d);
  if (is('youtube.com') || is('youtu.be')) return 'YouTube';
  if (is('instagram.com')) return 'Instagram';
  if (is('tiktok.com')) return 'TikTok';
  if (is('facebook.com') || is('fb.watch')) return 'Facebook';
  if (is('twitter.com') || is('x.com')) return 'X (Twitter)';
  if (is('reddit.com') || is('redd.it')) return 'Reddit';
  if (is('vimeo.com')) return 'Vimeo';
  if (is('soundcloud.com')) return 'SoundCloud';
  return 'Web';
}

async function tryRedditJson(safeUrl) {
  const jsonUrl = safeUrl.origin + safeUrl.pathname.replace(/\/$/, '') + '.json';
  const r = await fetch(jsonUrl, {
    headers: { 'User-Agent': 'OpenInv/1.0 (Utilities)' },
    redirect: 'error',
    signal: AbortSignal.timeout(8000)
  });
  if (!r.ok) return null;
  const data = await r.json();
  const post = data && data[0] && data[0].data && data[0].data.children && data[0].data.children[0] && data[0].data.children[0].data;
  if (!post) return null;

  const formats = [];
  if (post.secure_media && post.secure_media.reddit_video && post.secure_media.reddit_video.fallback_url) {
    formats.push({
      id: 'reddit-mp4',
      label: 'MP4 · ' + (post.secure_media.reddit_video.height || 'HD') + 'p',
      ext: 'mp4',
      url: httpsOnly(post.secure_media.reddit_video.fallback_url)
    });
  } else if (post.url_overridden_by_dest && /\.(mp4|webm|jpg|jpeg|png|gif)(\?|$)/i.test(post.url_overridden_by_dest)) {
    const ext = post.url_overridden_by_dest.split('.').pop().split('?')[0].toLowerCase();
    formats.push({ id: 'reddit-direct', label: ext.toUpperCase(), ext, url: httpsOnly(post.url_overridden_by_dest) });
  }
  const redditFormats = formats.filter((f) => f.url);
  if (!redditFormats.length) return null;
  formats.length = 0;
  formats.push(...redditFormats);

  return {
    platform: 'Reddit',
    title: post.title || 'Reddit Media',
    thumbnail: httpsOnly(post.thumbnail),
    duration: (post.secure_media && post.secure_media.reddit_video && post.secure_media.reddit_video.duration) || 0,
    uploader: post.author || '',
    formats
  };
}

async function tryCobalt(rawUrl, platform) {
  const r = await fetch('https://api.cobalt.tools/', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ url: rawUrl }),
    redirect: 'error',
    signal: AbortSignal.timeout(10000)
  });
  if (!r.ok) return null;
  const data = await r.json();
  if (!data || data.status === 'error') return null;

  const formats = [];
  if (httpsOnly(data.url)) {
    formats.push({ id: 'cobalt-best', label: 'Best Quality (MP4/Media)', ext: 'mp4', url: httpsOnly(data.url) });
  }
  if (Array.isArray(data.picker)) {
    data.picker.forEach((p, idx) => {
      if (p && httpsOnly(p.url)) formats.push({ id: 'picker-' + idx, label: String(p.type || 'Media').toUpperCase().slice(0, 20), ext: 'mp4', url: httpsOnly(p.url) });
    });
  }
  if (!formats.length) return null;

  return {
    platform,
    title: String(data.filename || `${platform} Media`).slice(0, 200),
    thumbnail: '',
    duration: 0,
    uploader: '',
    formats
  };
}

module.exports = async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  const rawUrl = String((req.query && req.query.url) || (req.body && req.body.url) || '').trim();
  const safeUrl = isSafePublicUrl(rawUrl);
  if (!safeUrl) {
    return res.status(400).json({ error: 'Please provide a valid public https URL.' });
  }

  const platform = detectPlatform(safeUrl.hostname);

  // 1. Native Reddit JSON extractor (no binary, no API key)
  if (platform === 'Reddit') {
    try {
      const redditRes = await tryRedditJson(safeUrl);
      if (redditRes) return res.status(200).json(redditRes);
    } catch {
      // fall through
    }
  }

  // 2. Free open-source Cobalt API (works in Vercel serverless without binary)
  try {
    const cobaltRes = await tryCobalt(safeUrl.toString(), platform);
    if (cobaltRes) return res.status(200).json(cobaltRes);
  } catch {
    // fall through
  }

  // 3. Local yt-dlp binary fallback (for local dev / self-hosted environments)
  try {
    // yt-dlp does its own DNS lookup, so refuse hosts that resolve to private addresses first.
    if (!(await assertPublicHost(safeUrl.hostname))) throw new Error('blocked host');
    const { stdout } = await execFileAsync(
      'yt-dlp',
      ['--dump-single-json', '--no-warnings', '--no-playlist', '--', safeUrl.toString()],
      { timeout: 20000, maxBuffer: 10 * 1024 * 1024 }
    );
    const info = JSON.parse(stdout);
    const formats = (info.formats || [])
      .filter((f) => httpsOnly(f.url) && (f.vcodec !== 'none' || f.acodec !== 'none'))
      .slice(-12)
      .reverse()
      .map((f) => ({
        id: f.format_id || '',
        label: [
          f.ext ? f.ext.toUpperCase() : '',
          f.height ? f.height + 'p' : f.acodec !== 'none' && f.vcodec === 'none' ? 'Audio' : '',
          f.filesize ? (f.filesize / (1024 * 1024)).toFixed(1) + ' MB' : ''
        ]
          .filter(Boolean)
          .join(' · '),
        ext: String(f.ext || 'mp4').replace(/[^a-z0-9]/gi, '').slice(0, 8) || 'mp4',
        url: httpsOnly(f.url)
      }));

    return res.status(200).json({
      platform,
      title: info.title || 'Media',
      thumbnail: httpsOnly(info.thumbnail),
      duration: info.duration || 0,
      uploader: info.uploader || '',
      formats
    });
  } catch {
    return res.status(422).json({
      platform,
      error: `${platform} extraction is unavailable right now (the URL may require login/DRM, or the public extractor is rate-limited).`
    });
  }
};
