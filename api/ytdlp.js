const { execFile } = require('child_process');
const { promisify } = require('util');
const execFileAsync = promisify(execFile);

function isSafePublicUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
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

function detectPlatform(hostname) {
  const h = hostname.toLowerCase();
  if (h.includes('youtube.com') || h.includes('youtu.be')) return 'YouTube';
  if (h.includes('instagram.com')) return 'Instagram';
  if (h.includes('tiktok.com')) return 'TikTok';
  if (h.includes('facebook.com') || h.includes('fb.watch')) return 'Facebook';
  if (h.includes('twitter.com') || h.includes('x.com')) return 'X (Twitter)';
  if (h.includes('reddit.com') || h.includes('redd.it')) return 'Reddit';
  if (h.includes('vimeo.com')) return 'Vimeo';
  if (h.includes('soundcloud.com')) return 'SoundCloud';
  return 'Web';
}

async function tryRedditJson(safeUrl) {
  const jsonUrl = safeUrl.origin + safeUrl.pathname.replace(/\/$/, '') + '.json';
  const r = await fetch(jsonUrl, {
    headers: { 'User-Agent': 'OpenInv/1.0 (Utilities)' },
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
      url: post.secure_media.reddit_video.fallback_url
    });
  } else if (post.url_overridden_by_dest && /\.(mp4|webm|jpg|jpeg|png|gif)(\?|$)/i.test(post.url_overridden_by_dest)) {
    const ext = post.url_overridden_by_dest.split('.').pop().split('?')[0].toLowerCase();
    formats.push({ id: 'reddit-direct', label: ext.toUpperCase(), ext, url: post.url_overridden_by_dest });
  }
  if (!formats.length) return null;

  return {
    platform: 'Reddit',
    title: post.title || 'Reddit Media',
    thumbnail: post.thumbnail && post.thumbnail.startsWith('http') ? post.thumbnail : '',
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
    signal: AbortSignal.timeout(10000)
  });
  if (!r.ok) return null;
  const data = await r.json();
  if (!data || data.status === 'error') return null;

  const formats = [];
  if (data.url) {
    formats.push({ id: 'cobalt-best', label: 'Best Quality (MP4/Media)', ext: 'mp4', url: data.url });
  }
  if (Array.isArray(data.picker)) {
    data.picker.forEach((p, idx) => {
      if (p.url) formats.push({ id: 'picker-' + idx, label: (p.type || 'Media').toUpperCase(), ext: 'mp4', url: p.url });
    });
  }
  if (!formats.length) return null;

  return {
    platform,
    title: data.filename || `${platform} Media`,
    thumbnail: '',
    duration: 0,
    uploader: '',
    formats
  };
}

module.exports = async function handler(req, res) {
  const rawUrl = String((req.query && req.query.url) || (req.body && req.body.url) || '').trim();
  const safeUrl = isSafePublicUrl(rawUrl);
  if (!safeUrl) {
    return res.status(400).json({ error: 'Please provide a valid public http/https URL.' });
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
    const { stdout } = await execFileAsync(
      'yt-dlp',
      ['--dump-single-json', '--no-warnings', '--no-playlist', safeUrl.toString()],
      { timeout: 20000, maxBuffer: 10 * 1024 * 1024 }
    );
    const info = JSON.parse(stdout);
    const formats = (info.formats || [])
      .filter((f) => f.url && (f.vcodec !== 'none' || f.acodec !== 'none'))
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
        ext: f.ext || 'mp4',
        url: f.url
      }));

    return res.status(200).json({
      platform,
      title: info.title || 'Media',
      thumbnail: info.thumbnail || '',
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
