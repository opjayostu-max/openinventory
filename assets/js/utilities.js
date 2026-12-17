/* OpenInv Utilities Suite — Client-Side Converters & Downloaders */
(function () {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  // Tab switching
  $$('.util-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      $$('.util-tab').forEach((b) => {
        const active = b.dataset.tab === target;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      $$('.util-panel').forEach((p) => p.classList.toggle('active', p.id === 'panel-' + target));
    });
  });

  function formatBytes(bytes) {
    if (!bytes && bytes !== 0) return 'Unknown size';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  function replaceExt(name, newExt) {
    const idx = name.lastIndexOf('.');
    const base = idx > 0 ? name.slice(0, idx) : name;
    return base + '.' + newExt;
  }

  const loadedScripts = {};
  // Subresource Integrity for every CDN script (pinned exact versions only).
  const SRI = {
    'https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.11.6/dist/ffmpeg.min.js': 'sha384-m5or9sW5FUT2WQbj3UthGceVpwo9zSgHKdCugYKHl19lyXPvwO/oQcmq8Fw0FfaA',
    'https://cdn.jsdelivr.net/npm/marked@12.0.2/marked.min.js': 'sha384-/TQbtLCAerC3jgaim+N78RZSDYV7ryeoBCVqTuzRrFec2akfBkHS7ACQ3PQhvMVi',
    'https://cdn.jsdelivr.net/npm/mammoth@1.6.0/mammoth.browser.min.js': 'sha384-nFoSjZIoH3CCp8W639jJyQkuPHinJ2NHe7on1xvlUA7SuGfJAfvMldrsoAVm6ECz',
    'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js': 'sha384-vtjasyidUo0kW94K5MXDXntzOJpQgBKXmE7e2Ga4LG0skTTLeBi97eFAXsqewJjw',
    'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js': 'sha384-/1qUCSGwTur9vjf/z9lmu/eCUYbpOTgSjmpbMQZ1/CtX2v/WcAIKqRv+U1DUCG6e',
    'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js': 'sha384-JcnsjUPPylna1s1fvi1u12X5qjY5OL56iySh75FdtrwhO/SWXgMjoVqcKyIIWOLk',
    'https://cdn.jsdelivr.net/npm/docx@8.5.0/build/index.umd.js': 'sha384-4xaIisuLEy2lo2HkB2C4rEf7v8jbTb2kuogX6TkuEt9feTWKBSFSOzsqNNbV+sKh'
  };

  // Parse untrusted HTML into plain text without running scripts or loading images.
  function htmlToText(html) {
    const doc = new DOMParser().parseFromString(String(html), 'text/html');
    return doc.body ? doc.body.textContent || '' : '';
  }

  // Only plain https links are allowed from third-party API data.
  function safeHttpsUrl(u) {
    try {
      const x = new URL(String(u));
      return x.protocol === 'https:' ? x.toString() : '';
    } catch (e) {
      return '';
    }
  }

  function loadScript(src) {
    if (loadedScripts[src]) return loadedScripts[src];
    loadedScripts[src] = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      if (!SRI[src]) { reject(new Error('Blocked unpinned script ' + src)); return; }
      s.src = src;
      s.integrity = SRI[src];
      s.crossOrigin = 'anonymous';
      s.onload = resolve;
      s.onerror = () => reject(new Error('Failed to load ' + src));
      document.head.appendChild(s);
    });
    return loadedScripts[src];
  }

  function setupDropzone(dropId, inputId, listId, btnId, onFiles) {
    const drop = $(dropId);
    const input = $(inputId);
    const list = $(listId);
    const btn = $(btnId);
    let files = [];

    function render() {
      list.innerHTML = '';
      btn.disabled = files.length === 0;
      files.forEach((f, idx) => {
        const item = document.createElement('div');
        item.className = 'file-item';
        item.dataset.idx = idx;

        const thumb = document.createElement('div');
        thumb.className = 'file-thumb';
        if (f.type.startsWith('image/')) {
          const img = document.createElement('img');
          img.src = URL.createObjectURL(f);
          img.onload = () => URL.revokeObjectURL(img.src);
          thumb.appendChild(img);
        } else {
          const ext = (f.name.split('.').pop() || 'FILE').slice(0, 4);
          thumb.textContent = ext;
        }

        const meta = document.createElement('div');
        meta.className = 'file-meta';
        meta.innerHTML = `<div class="file-name">${escapeHtml(f.name)}</div>
          <div class="file-info">${formatBytes(f.size)} · ${escapeHtml(f.type || 'unknown')}</div>
          <div class="progress-wrap" hidden><div class="progress-bar"></div></div>`;

        const actions = document.createElement('div');
        actions.className = 'file-actions';
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'btn btn-ghost btn-sm';
        rm.textContent = 'Remove';
        rm.onclick = () => {
          files.splice(idx, 1);
          render();
          onFiles(files);
        };
        actions.appendChild(rm);

        item.append(thumb, meta, actions);
        list.appendChild(item);
      });
    }

    function addFiles(newFiles) {
      const arr = Array.from(newFiles || []);
      if (!arr.length) return;
      files = files.concat(arr);
      render();
      onFiles(files);
    }

    drop.addEventListener('click', () => input.click());
    drop.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        input.click();
      }
    });
    input.addEventListener('change', () => {
      addFiles(input.files);
      input.value = '';
    });
    drop.addEventListener('dragover', (e) => {
      e.preventDefault();
      drop.classList.add('dragover');
    });
    drop.addEventListener('dragleave', () => drop.classList.remove('dragover'));
    drop.addEventListener('drop', (e) => {
      e.preventDefault();
      drop.classList.remove('dragover');
      addFiles(e.dataTransfer.files);
    });

    return {
      getFiles: () => files,
      setItemProgress: (idx, pct) => {
        const item = list.children[idx];
        if (!item) return;
        const wrap = $('.progress-wrap', item);
        const bar = $('.progress-bar', item);
        wrap.hidden = false;
        bar.style.width = Math.min(100, Math.max(0, pct)) + '%';
      },
      setItemDownload: (idx, blob, filename) => {
        const item = list.children[idx];
        if (!item) return;
        const actions = $('.file-actions', item);
        let dl = $('.dl-res', actions);
        if (!dl) {
          dl = document.createElement('button');
          dl.type = 'button';
          dl.className = 'btn btn-primary btn-sm dl-res';
          dl.textContent = 'Download';
          actions.prepend(dl);
        }
        dl.onclick = () => triggerDownload(blob, filename);
      }
    };
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // =========================================================
  // 1. UNIVERSAL URL DOWNLOADER
  // =========================================================
  function detectPlatform(urlStr) {
    try {
      const h = new URL(urlStr).hostname.toLowerCase();
      if (h.includes('youtube.com') || h.includes('youtu.be')) return 'YouTube';
      if (h.includes('instagram.com')) return 'Instagram';
      if (h.includes('tiktok.com')) return 'TikTok';
      if (h.includes('facebook.com') || h.includes('fb.watch')) return 'Facebook';
      if (h.includes('twitter.com') || h.includes('x.com')) return 'X (Twitter)';
      if (h.includes('reddit.com') || h.includes('redd.it')) return 'Reddit';
      if (h.includes('vimeo.com')) return 'Vimeo';
      if (h.includes('soundcloud.com')) return 'SoundCloud';
      return 'Web';
    } catch {
      return 'Invalid URL';
    }
  }

  $('#url-dl-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = $('#url-dl-input').value.trim();
    const status = $('#url-dl-status');
    const result = $('#url-dl-result');
    const platform = detectPlatform(url);

    status.className = 'status-msg';
    status.textContent = `Detected ${platform}. Fetching media info...`;
    result.innerHTML = '';

    try {
      const res = await fetch('/api/ytdlp?url=' + encodeURIComponent(url));
      const data = await res.json();
      if (!res.ok) {
        status.className = 'status-msg err';
        status.textContent = data.error || 'Failed to fetch media info.';
        return;
      }
      status.className = 'status-msg ok';
      status.textContent = 'Media info loaded.';

      const formatsHtml = (data.formats || []).length
        ? data.formats
            .map(
              (f, i) =>
                `<option value="${escapeHtml(safeHttpsUrl(f.url))}" data-ext="${escapeHtml(f.ext)}">${escapeHtml(f.label || f.ext)}</option>`
            )
            .join('')
        : '<option value="">No direct formats available</option>';

      result.innerHTML = `
        <div class="media-preview-box">
          <img src="${escapeHtml(safeHttpsUrl(data.thumbnail) || 'assets/img/openinv-mark.png')}" alt="Thumbnail" referrerpolicy="no-referrer">
          <div>
            <span class="platform-badge">${escapeHtml(data.platform || platform)}</span>
            <div style="font-weight:600;font-size:15px;margin-bottom:4px">${escapeHtml(data.title || 'Media')}</div>
            <div style="font-size:12px;color:var(--muted);margin-bottom:10px">${data.uploader ? escapeHtml(data.uploader) + ' · ' : ''}${data.duration ? Math.round(data.duration) + 's' : ''}</div>
            <div class="util-row">
              <select id="ytdlp-fmt" class="util-select">${formatsHtml}</select>
              <a id="ytdlp-dl-link" class="btn btn-primary btn-sm" target="_blank" rel="noopener">Download</a>
            </div>
          </div>
        </div>`;

      const sel = $('#ytdlp-fmt');
      const link = $('#ytdlp-dl-link');
      const syncLink = () => {
        const opt = sel.options[sel.selectedIndex];
        link.href = (opt && safeHttpsUrl(opt.value)) || '#';
      };
      sel.addEventListener('change', syncLink);
      syncLink();
    } catch (err) {
      status.className = 'status-msg err';
      status.textContent = 'Network error: ' + err.message;
    }
  });

  // =========================================================
  // 2. IMAGE CONVERTER (JPG, PNG, WEBP, GIF, BMP)
  // =========================================================
  $('#img-quality').addEventListener('input', (e) => {
    $('#img-quality-val').textContent = e.target.value + '%';
  });

  const imgZone = setupDropzone('#img-drop', '#img-files', '#img-list', '#img-convert-btn', () => {});

  $('#img-convert-btn').addEventListener('click', async () => {
    const files = imgZone.getFiles();
    const sel = $('#img-format');
    const mime = sel.value;
    const ext = sel.options[sel.selectedIndex].dataset.ext;
    const quality = Number($('#img-quality').value) / 100;
    const status = $('#img-status');
    status.className = 'status-msg';
    status.textContent = 'Converting images...';

    try {
      for (let i = 0; i < files.length; i++) {
        imgZone.setItemProgress(i, 25);
        const f = files[i];
        const bmp = await createImageBitmap(f);
        const canvas = document.createElement('canvas');
        canvas.width = bmp.width;
        canvas.height = bmp.height;
        const ctx = canvas.getContext('2d');
        if (mime === 'image/jpeg' || mime === 'image/bmp') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(bmp, 0, 0);
        imgZone.setItemProgress(i, 65);

        let blob;
        if (mime === 'image/gif' && f.type === 'image/gif') {
          // Preserve original animated GIF
          blob = f;
        } else if (mime === 'image/gif') {
          const { GIFEncoder, quantize, applyPalette } = await import('./gifenc.esm.js');
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const palette = quantize(imgData.data, 256);
          const index = applyPalette(imgData.data, palette);
          const gif = GIFEncoder();
          gif.writeFrame(index, canvas.width, canvas.height, { palette });
          gif.finish();
          blob = new Blob([gif.bytes()], { type: 'image/gif' });
        } else if (mime === 'image/bmp') {
          blob = encodeBMP(ctx.getImageData(0, 0, canvas.width, canvas.height));
        } else {
          blob = await new Promise((res) => canvas.toBlob(res, mime, quality));
        }

        imgZone.setItemProgress(i, 100);
        imgZone.setItemDownload(i, blob, replaceExt(f.name, ext));
      }
      status.className = 'status-msg ok';
      status.textContent = `Converted ${files.length} image(s) to ${ext.toUpperCase()}.`;
    } catch (err) {
      status.className = 'status-msg err';
      status.textContent = 'Conversion error: ' + err.message;
    }
  });

  function encodeBMP(imgData) {
    const w = imgData.width, h = imgData.height, d = imgData.data;
    const rowSize = Math.floor((24 * w + 31) / 32) * 4;
    const pixelSize = rowSize * h;
    const buf = new ArrayBuffer(54 + pixelSize);
    const v = new DataView(buf);
    v.setUint16(0, 0x424d, false);
    v.setUint32(2, 54 + pixelSize, true);
    v.setUint32(10, 54, true);
    v.setUint32(14, 40, true);
    v.setInt32(18, w, true);
    v.setInt32(22, h, true);
    v.setUint16(26, 1, true);
    v.setUint16(28, 24, true);
    v.setUint32(34, pixelSize, true);
    for (let y = 0; y < h; y++) {
      const rowOffset = 54 + (h - 1 - y) * rowSize;
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const o = rowOffset + x * 3;
        v.setUint8(o, d[i + 2]);
        v.setUint8(o + 1, d[i + 1]);
        v.setUint8(o + 2, d[i]);
      }
    }
    return new Blob([buf], { type: 'image/bmp' });
  }

  // =========================================================
  // SHARED FFMPEG WASM LOADER (Audio & Video Converters)
  // =========================================================
  let ffmpegInstance = null;
  async function getFFmpeg(statusEl) {
    if (ffmpegInstance) return ffmpegInstance;
    statusEl.className = 'status-msg';
    statusEl.textContent = 'Loading FFmpeg WASM (~25 MB, cached by browser)...';
    await loadScript('https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.11.6/dist/ffmpeg.min.js');
    const { createFFmpeg, fetchFile } = window.FFmpeg;
    const ffmpeg = createFFmpeg({
      log: false,
      corePath: 'https://cdn.jsdelivr.net/npm/@ffmpeg/core-st@0.11.1/dist/ffmpeg-core.js',
      mainName: 'main'
    });
    await ffmpeg.load();
    ffmpegInstance = { ffmpeg, fetchFile };
    return ffmpegInstance;
  }

  // =========================================================
  // 3. AUDIO CONVERTER (MP3, WAV, OGG, FLAC)
  // =========================================================
  const audZone = setupDropzone('#aud-drop', '#aud-files', '#aud-list', '#aud-convert-btn', () => {});

  $('#aud-convert-btn').addEventListener('click', async () => {
    const files = audZone.getFiles();
    const outExt = $('#aud-format').value;
    const bitrate = $('#aud-bitrate').value;
    const status = $('#aud-status');

    try {
      const { ffmpeg, fetchFile } = await getFFmpeg(status);
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        status.textContent = `Converting ${f.name} (${i + 1}/${files.length})...`;
        audZone.setItemProgress(i, 15);
        ffmpeg.setProgress(({ ratio }) => {
          audZone.setItemProgress(i, Math.round(15 + (ratio || 0) * 80));
        });

        const inName = 'in_' + i + '_' + f.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const outName = 'out_' + i + '.' + outExt;
        ffmpeg.FS('writeFile', inName, await fetchFile(f));

        const args = ['-i', inName];
        if (outExt === 'mp3' || outExt === 'ogg') args.push('-b:a', bitrate);
        args.push(outName);

        await ffmpeg.run(...args);
        const data = ffmpeg.FS('readFile', outName);
        ffmpeg.FS('unlink', inName);
        ffmpeg.FS('unlink', outName);

        const blob = new Blob([data.buffer], { type: 'audio/' + outExt });
        audZone.setItemProgress(i, 100);
        audZone.setItemDownload(i, blob, replaceExt(f.name, outExt));
      }
      status.className = 'status-msg ok';
      status.textContent = `Converted ${files.length} audio file(s) to ${outExt.toUpperCase()}.`;
    } catch (err) {
      status.className = 'status-msg err';
      status.textContent = 'Audio conversion error: ' + err.message;
    }
  });

  // =========================================================
  // 4. DOCUMENT CONVERTER (PDF, DOCX, XLSX, TXT, HTML, MD)
  // =========================================================
  const docZone = setupDropzone('#doc-drop', '#doc-files', '#doc-list', '#doc-convert-btn', () => {});

  async function extractDocContent(file) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (ext === 'txt' || ext === 'md' || ext === 'markdown' || ext === 'html' || ext === 'htm' || ext === 'csv') {
      const text = await file.text();
      if (ext === 'md' || ext === 'markdown') {
        await loadScript('https://cdn.jsdelivr.net/npm/marked@12.0.2/marked.min.js');
        return { text, html: window.marked.parse(text) };
      }
      if (ext === 'html' || ext === 'htm') {
        return { text: htmlToText(text), html: text };
      }
      return { text, html: '<pre>' + escapeHtml(text) + '</pre>' };
    }
    if (ext === 'docx') {
      await loadScript('https://cdn.jsdelivr.net/npm/mammoth@1.6.0/mammoth.browser.min.js');
      const buf = await file.arrayBuffer();
      const res = await window.mammoth.convertToHtml({ arrayBuffer: buf });
      return { text: htmlToText(res.value), html: res.value };
    }
    if (ext === 'xlsx' || ext === 'xls') {
      await loadScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js');
      const buf = await file.arrayBuffer();
      const wb = window.XLSX.read(buf, { type: 'array' });
      const first = wb.Sheets[wb.SheetNames[0]];
      return {
        text: window.XLSX.utils.sheet_to_csv(first),
        html: window.XLSX.utils.sheet_to_html(first)
      };
    }
    if (ext === 'pdf') {
      await loadScript('https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js');
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
      const buf = await file.arrayBuffer();
      const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
      let fullText = '';
      for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p);
        const content = await page.getTextContent();
        fullText += content.items.map((it) => it.str).join(' ') + '\n\n';
      }
      return { text: fullText.trim(), html: '<pre>' + escapeHtml(fullText.trim()) + '</pre>' };
    }
    throw new Error('Unsupported input format: .' + ext);
  }

  $('#doc-convert-btn').addEventListener('click', async () => {
    const files = docZone.getFiles();
    const outExt = $('#doc-format').value;
    const status = $('#doc-status');
    status.className = 'status-msg';
    status.textContent = 'Converting documents...';

    try {
      for (let i = 0; i < files.length; i++) {
        docZone.setItemProgress(i, 30);
        const f = files[i];
        const { text, html } = await extractDocContent(f);
        docZone.setItemProgress(i, 70);

        let blob;
        if (outExt === 'txt') {
          blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        } else if (outExt === 'html') {
          blob = new Blob([`<!doctype html><html><meta charset="utf-8"><body>${html}</body></html>`], { type: 'text/html;charset=utf-8' });
        } else if (outExt === 'md') {
          blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
        } else if (outExt === 'pdf') {
          await loadScript('https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js');
          const { jsPDF } = window.jspdf;
          const doc = new jsPDF();
          const lines = doc.splitTextToSize(text, 180);
          let y = 15;
          for (let li = 0; li < lines.length; li++) {
            if (y > 280) {
              doc.addPage();
              y = 15;
            }
            doc.text(lines[li], 15, y);
            y += 6;
          }
          blob = doc.output('blob');
        } else if (outExt === 'docx') {
          await loadScript('https://cdn.jsdelivr.net/npm/docx@8.5.0/build/index.umd.js');
          const { Document, Packer, Paragraph } = window.docx;
          const doc = new Document({
            sections: [{ children: text.split(/\r?\n/).map((line) => new Paragraph(line)) }]
          });
          blob = await Packer.toBlob(doc);
        } else if (outExt === 'xlsx') {
          await loadScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js');
          const rows = text.split(/\r?\n/).map((r) => r.split(','));
          const ws = window.XLSX.utils.aoa_to_sheet(rows);
          const wb = window.XLSX.utils.book_new();
          window.XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
          const out = window.XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
          blob = new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        }

        docZone.setItemProgress(i, 100);
        docZone.setItemDownload(i, blob, replaceExt(f.name, outExt));
      }
      status.className = 'status-msg ok';
      status.textContent = `Converted ${files.length} document(s) to ${outExt.toUpperCase()}.`;
    } catch (err) {
      status.className = 'status-msg err';
      status.textContent = 'Document conversion error: ' + err.message;
    }
  });

  // =========================================================
  // 5. VIDEO CONVERTER (MP4, MOV, WEBM, AVI + resolution/CRF)
  // =========================================================
  const vidZone = setupDropzone('#vid-drop', '#vid-files', '#vid-list', '#vid-convert-btn', () => {});

  $('#vid-convert-btn').addEventListener('click', async () => {
    const files = vidZone.getFiles();
    const outExt = $('#vid-format').value;
    const res = $('#vid-res').value;
    const crf = $('#vid-crf').value;
    const status = $('#vid-status');

    try {
      const { ffmpeg, fetchFile } = await getFFmpeg(status);
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        status.textContent = `Converting ${f.name} (${i + 1}/${files.length})...`;
        vidZone.setItemProgress(i, 10);
        ffmpeg.setProgress(({ ratio }) => {
          vidZone.setItemProgress(i, Math.round(10 + (ratio || 0) * 85));
        });

        const inName = 'vin_' + i + '_' + f.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const outName = 'vout_' + i + '.' + outExt;
        ffmpeg.FS('writeFile', inName, await fetchFile(f));

        const args = ['-i', inName];
        if (res !== 'orig') args.push('-vf', `scale=-2:${res}`);
        if (outExt === 'mp4' || outExt === 'mov') args.push('-crf', crf, '-preset', 'veryfast');
        args.push(outName);

        await ffmpeg.run(...args);
        const data = ffmpeg.FS('readFile', outName);
        ffmpeg.FS('unlink', inName);
        ffmpeg.FS('unlink', outName);

        const blob = new Blob([data.buffer], { type: 'video/' + outExt });
        vidZone.setItemProgress(i, 100);
        vidZone.setItemDownload(i, blob, replaceExt(f.name, outExt));
      }
      status.className = 'status-msg ok';
      status.textContent = `Converted ${files.length} video(s) to ${outExt.toUpperCase()}.`;
    } catch (err) {
      status.className = 'status-msg err';
      status.textContent = 'Video conversion error: ' + err.message;
    }
  });

  // =========================================================
  // 6. DIRECT FILE DOWNLOADER
  // =========================================================
  $('#file-dl-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = $('#file-dl-input').value.trim();
    const status = $('#file-dl-status');
    const infoBox = $('#file-dl-info');

    status.className = 'status-msg';
    status.textContent = 'Connecting...';
    infoBox.innerHTML = `
      <div class="file-item" style="margin-top:14px">
        <div class="file-thumb">FILE</div>
        <div class="file-meta">
          <div class="file-name" id="fd-name">${escapeHtml(url.split('/').pop().split('?')[0] || 'download')}</div>
          <div class="file-info" id="fd-meta">Fetching headers...</div>
          <div class="progress-wrap"><div class="progress-bar" id="fd-bar"></div></div>
        </div>
        <div class="file-actions" id="fd-act"></div>
      </div>`;

    try {
      let res = await fetch(url).catch(() => null);
      if (!res || !res.ok) {
        // Fallback through existing /api/download proxy if CORS blocks direct fetch
        res = await fetch('/api/download?raw=1&url=' + encodeURIComponent(url));
      }
      if (!res.ok) throw new Error('HTTP ' + res.status);

      const total = Number(res.headers.get('content-length') || 0);
      const mime = res.headers.get('content-type') || 'application/octet-stream';
      const reader = res.body.getReader();
      const chunks = [];
      let loaded = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        loaded += value.length;
        const pct = total ? Math.round((loaded / total) * 100) : 50;
        $('#fd-bar').style.width = pct + '%';
        $('#fd-meta').textContent = `${formatBytes(loaded)}${total ? ' / ' + formatBytes(total) : ''} · ${mime}`;
      }

      const blob = new Blob(chunks, { type: mime });
      const filename = $('#fd-name').textContent;
      $('#fd-bar').style.width = '100%';
      status.className = 'status-msg ok';
      status.textContent = 'Download ready.';
      triggerDownload(blob, filename);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-primary btn-sm';
      btn.textContent = 'Save Again';
      btn.onclick = () => triggerDownload(blob, filename);
      $('#fd-act').appendChild(btn);
    } catch (err) {
      status.className = 'status-msg err';
      status.textContent = 'Download failed: ' + err.message;
    }
  });
})();
