// Komposisi frame, pratinjau, dan ekspor video
const RATIOS = { '9:16': [1080, 1920], '1:1': [1080, 1080], '4:5': [1080, 1350], '16:9': [1920, 1080] };
const LAYOUTS = { focus: 'Fokus Wajah', split: 'Split', game: 'Gameplay', fit: 'Penuh' };

function trackAt(track, t, def) {
  if (!track || !track.length) return def;
  if (t <= track[0].t) return track[0].x;
  for (let i = 1; i < track.length; i++) {
    if (t <= track[i].t) { const a = track[i - 1], b = track[i]; const k = (t - a.t) / Math.max(0.001, b.t - a.t); return a.x + (b.x - a.x) * k; }
  }
  return track[track.length - 1].x;
}
// gambar potongan video (cover) ke area tujuan, berpusat di cx/cy (0..1)
function drawCrop(ctx, v, cx, cy, dx, dy, dw, dh, zoom, srcRect) {
  const VW = v.videoWidth, VH = v.videoHeight; if (!VW) return;
  const R = srcRect ? { x: srcRect.x * VW, y: srcRect.y * VH, w: srcRect.w * VW, h: srcRect.h * VH } : { x: 0, y: 0, w: VW, h: VH };
  const ar = dw / dh; let sw, sh;
  if (R.w / R.h > ar) { sh = R.h; sw = sh * ar; } else { sw = R.w; sh = sw / ar; }
  sw /= zoom || 1; sh /= zoom || 1;
  let sx = R.x + cx * R.w - sw / 2, sy = R.y + cy * R.h - sh / 2;
  sx = Math.max(R.x, Math.min(R.x + R.w - sw, sx)); sy = Math.max(R.y, Math.min(R.y + R.h - sh, sy));
  ctx.drawImage(v, sx, sy, sw, sh, dx, dy, dw, dh);
}
const _blurC = document.createElement('canvas'); _blurC.width = 48; _blurC.height = 86;
function drawBlurBg(ctx, v, W, H) {
  const b = _blurC.getContext('2d'); b.drawImage(v, 0, 0, 48, 86);
  ctx.save(); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(_blurC, -20, -20, W + 40, H + 40); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(0, 0, W, H); ctx.restore();
}
function drawContain(ctx, v, dx, dy, dw, dh) {
  const VW = v.videoWidth, VH = v.videoHeight; if (!VW) return;
  const s = Math.min(dw / VW, dh / VH), w = VW * s, h = VH * s;
  ctx.drawImage(v, dx + (dw - w) / 2, dy + (dh - h) / 2, w, h);
}
function zoomAt(clip, ct) {
  let z = clip.zoom || 1;
  for (const o of clip.overlays || []) if (o.kind === 'zoom' && ct >= o.from && ct <= o.to) {
    const env = Math.min(1, (ct - o.from) / 0.25, (o.to - ct) / 0.25); z *= 1 + (o.amount || 0.2) * ease.out(env);
  }
  return z;
}
function drawVideoLayer(ctx, W, H, v, clip, t) {
  const ct = t - clip.start, z = zoomAt(clip, ct);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const L = clip.layout || 'focus';
  if (L === 'fit') { drawBlurBg(ctx, v, W, H); drawContain(ctx, v, 0, 0, W, H); return; }
  if (L === 'split') {
    const s = clip.split || { a: 0.3, b: 0.7 };
    drawCrop(ctx, v, s.a, 0.45, 0, 0, W, H / 2, z); drawCrop(ctx, v, s.b, 0.45, 0, H / 2, W, H / 2, z);
    ctx.fillStyle = '#000'; ctx.fillRect(0, H / 2 - 2, W, 4); return;
  }
  if (L === 'game') {
    const g = clip.game || { cam: { x: 0, y: 0, w: 0.3, h: 0.35 }, gx: 0.5, full: false, split: 0.38 };
    const hTop = H * (g.split || 0.38);
    drawCrop(ctx, v, 0.5, 0.5, 0, 0, W, hTop, 1, g.cam);
    if (g.full) { ctx.save(); ctx.beginPath(); ctx.rect(0, hTop, W, H - hTop); ctx.clip(); drawBlurBg(ctx, v, W, H); ctx.restore(); drawContain(ctx, v, 0, hTop, W, H - hTop); }
    else drawCrop(ctx, v, g.gx != null ? g.gx : 0.5, 0.5, 0, hTop, W, H - hTop, z);
    ctx.fillStyle = '#000'; ctx.fillRect(0, hTop - 2, W, 4); return;
  }
  const cx = clip.focusMode === 'manual' ? (clip.manualX != null ? clip.manualX : 0.5) : trackAt(clip.track, t, 0.5);
  drawCrop(ctx, v, cx, 0.45, 0, 0, W, H, z);
}
function composeFrame(ctx, W, H, v, clip, t, rs) {
  drawVideoLayer(ctx, W, H, v, clip, t);
  const ct = t - clip.start, dur = clip.end - clip.start;
  drawOverlays(ctx, W, H, clip.overlays, ct);
  const hookVisible = clip.hook && clip.hook.on && clip.hook.text && ct <= clip.hook.dur;
  const ctaVisible = clip.cta && clip.cta.on && ct >= dur - (clip.cta.dur || 3);
  if (clip.sub && clip.sub.on !== false && !(hookVisible && clip.hook.hideSub) && !ctaVisible) drawSubtitle(ctx, W, H, rs.pages, t, clip.sub, rs);
  drawHook(ctx, W, H, clip.hook, ct);
  drawCTA(ctx, W, H, clip.cta, ct, dur);
  drawWatermark(ctx, W, H, clip.wm, rs.wmImg);
}
async function prepRS(clip) {
  const rs = { pages: buildPages(clip.words || [], clip.sub ? clip.sub.style : 'default'), wmImg: null };
  if (clip.wm && clip.wm.on && clip.wm.type === 'image' && clip.wm.assetId) {
    const a = await DB.get('assets', clip.wm.assetId);
    if (a) rs.wmImg = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = URL.createObjectURL(a.blob); });
  }
  return rs;
}
function censorAt(clip, t) { for (const w of clip.words || []) if (w.cen && t >= w.s && t <= w.e) return true; return false; }
const _vidURLs = {};
async function videoURL(videoId) {
  if (_vidURLs[videoId]) return _vidURLs[videoId];
  const v = await DB.get('videos', videoId); if (!v) throw new Error('Video sumber tidak ditemukan');
  return (_vidURLs[videoId] = URL.createObjectURL(v.blob));
}
function waitEv(el, ev, ms) { return new Promise((res, rej) => { const to = setTimeout(() => { el.removeEventListener(ev, h); res(); }, ms || 8000); function h() { clearTimeout(to); el.removeEventListener(ev, h); res(); } el.addEventListener(ev, h); }); }
async function seekTo(v, t) { if (Math.abs(v.currentTime - t) < 0.01 && v.readyState >= 2) return; v.currentTime = t; await waitEv(v, 'seeked', 6000); }
async function newVideoEl(url) {
  const v = document.createElement('video'); v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous'; v.src = url;
  if (v.readyState < 1) await waitEv(v, 'loadedmetadata', 15000);
  return v;
}
function boomSound(ac, dest, when) {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine';
  o.frequency.setValueAtTime(140, when); o.frequency.exponentialRampToValueAtTime(35, when + 0.6);
  g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(0.9, when + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, when + 0.8);
  o.connect(g).connect(dest); o.start(when); o.stop(when + 0.9);
}

// ---------- Pratinjau di editor ----------
class Player {
  constructor(canvas, onTime) { this.c = canvas; this.ctx = canvas.getContext('2d'); this.onTime = onTime; this.playing = false; this.raf = 0; }
  async load(clip) {
    this.clip = clip; const [W, H] = RATIOS[clip.ratio || '9:16']; const s = 540 / W;
    this.c.width = Math.round(W * s); this.c.height = Math.round(H * s);
    if (!this.v) { this.v = await newVideoEl(await videoURL(clip.videoId)); this.v.addEventListener('ended', () => this.pause()); }
    await this.refresh(); await seekTo(this.v, clip.start); this.draw();
  }
  async refresh() { this.rs = await prepRS(this.clip); if (this.clip.music && this.clip.music.assetId) await this.loadMusic(); else this.music = null; this.draw(); }
  async loadMusic() {
    if (this.musicId === this.clip.music.assetId) { if (this.music) this.music.volume = this.clip.music.vol ?? 0.25; return; }
    const a = await DB.get('assets', this.clip.music.assetId); if (!a) return;
    this.music = new Audio(URL.createObjectURL(a.blob)); this.music.loop = true; this.musicId = this.clip.music.assetId; this.music.volume = this.clip.music.vol ?? 0.25;
  }
  draw() {
    if (!this.v || !this.clip) return;
    const t = this.v.currentTime; composeFrame(this.ctx, this.c.width, this.c.height, this.v, this.clip, t, this.rs);
    this.onTime && this.onTime(t - this.clip.start, this.clip.end - this.clip.start);
  }
  loop = () => {
    if (!this.playing) return;
    const t = this.v.currentTime;
    if (t >= this.clip.end) { this.pause(); this.seek(0); return; }
    this.v.muted = censorAt(this.clip, t);
    this.draw(); this.raf = requestAnimationFrame(this.loop);
  };
  async play() {
    if (this.v.currentTime >= this.clip.end - 0.05 || this.v.currentTime < this.clip.start - 0.05) await seekTo(this.v, this.clip.start);
    this.playing = true; try { await this.v.play(); } catch (e) { this.playing = false; return; }
    if (this.music) { this.music.currentTime = (this.v.currentTime - this.clip.start) % (this.music.duration || 1e9); this.music.play().catch(() => {}); }
    this.loop();
  }
  pause() { this.playing = false; cancelAnimationFrame(this.raf); this.v && this.v.pause(); this.music && this.music.pause(); this.draw(); }
  toggle() { this.playing ? this.pause() : this.play(); }
  async seek(ct) { await seekTo(this.v, this.clip.start + Math.max(0, ct)); if (this.music && this.music.duration) this.music.currentTime = ct % this.music.duration; this.draw(); }
  destroy() { this.pause(); if (this.v) { this.v.removeAttribute('src'); this.v.load(); } if (this.music) this.music.pause(); }
}

// ---------- Thumbnail ----------
async function makeThumb(v, clip) {
  const c = document.createElement('canvas'); const [W, H] = RATIOS[clip.ratio || '9:16']; const s = 300 / W; c.width = W * s; c.height = H * s;
  await seekTo(v, Math.min(clip.end - 0.1, clip.start + 1.5));
  const ctx = c.getContext('2d'); drawVideoLayer(ctx, c.width, c.height, v, clip, v.currentTime);
  return c.toDataURL('image/jpeg', 0.75);
}

// ---------- Ekspor (real-time, tidak memotong durasi) ----------
function pickMime() {
  const list = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  for (const m of list) if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m;
  return '';
}
async function exportClip(clip, opt, onProgress, abort) {
  await loadFonts();
  const [BW, BH] = RATIOS[clip.ratio || '9:16']; const s = (opt.res || 1080) / Math.min(BW, BH);
  const W = Math.round(BW * s / 2) * 2, H = Math.round(BH * s / 2) * 2, fps = opt.fps || 30;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d');
  const v = await newVideoEl(await videoURL(clip.videoId));
  const rs = await prepRS(clip);
  const ac = new (window.AudioContext || window.webkitAudioContext)(); await ac.resume();
  const dest = ac.createMediaStreamDestination();
  const src = ac.createMediaElementSource(v); const vg = ac.createGain(); src.connect(vg).connect(dest);
  const osc = ac.createOscillator(); osc.frequency.value = 1000; const bg = ac.createGain(); bg.gain.value = 0; osc.connect(bg).connect(dest); osc.start();
  let musicNode = null;
  if (clip.music && clip.music.assetId) {
    const a = await DB.get('assets', clip.music.assetId);
    if (a) try {
      const buf = await ac.decodeAudioData(await a.blob.arrayBuffer());
      musicNode = ac.createBufferSource(); musicNode.buffer = buf; musicNode.loop = true;
      const mg = ac.createGain(); mg.gain.value = clip.music.vol ?? 0.25; musicNode.connect(mg).connect(dest);
    } catch (e) { console.warn('musik gagal', e); }
  }
  await seekTo(v, clip.start); composeFrame(ctx, W, H, v, clip, v.currentTime, rs);
  const stream = c.captureStream(fps); dest.stream.getAudioTracks().forEach(t => stream.addTrack(t));
  const mime = pickMime(); if (!mime) throw new Error('Perekam video tidak didukung browser ini');
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: (opt.res >= 1080 ? 9 : opt.res >= 720 ? 5 : 2.5) * 1e6 * (fps > 30 ? 1.5 : 1), audioBitsPerSecond: 160000 });
  const chunks = []; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  const done = new Promise(r => (rec.onstop = r));
  let wake = null; try { wake = await navigator.wakeLock.request('screen'); } catch (e) {}
  rec.start(1000);
  const dur = clip.end - clip.start;
  await v.play();
  if (musicNode) musicNode.start();
  if (clip.hook && clip.hook.on && clip.hook.style === 'boom') boomSound(ac, dest, ac.currentTime + 0.05);
  await new Promise((resolve) => {
    let stopped = false;
    const finish = () => { if (stopped) return; stopped = true; v.pause(); resolve(); };
    v.addEventListener('ended', finish);
    const tick = () => {
      if (stopped) return;
      if (abort && abort.cancelled) return finish();
      const t = v.currentTime;
      const cen = censorAt(clip, t); vg.gain.value = cen ? 0 : 1; bg.gain.value = cen ? 0.18 : 0;
      composeFrame(ctx, W, H, v, clip, Math.min(t, clip.end), rs);
      onProgress && onProgress(Math.min(1, (t - clip.start) / dur));
      if (t >= clip.end) return finish();
      if (v.paused && !v.ended) v.play().catch(() => {});
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(tick); else requestAnimationFrame(tick);
    };
    // gambar juga lewat timer agar animasi tetap jalan saat frame video diam
    const iv = setInterval(() => { if (stopped) return clearInterval(iv); if (!v.requestVideoFrameCallback) return; const t = v.currentTime; composeFrame(ctx, W, H, v, clip, Math.min(t, clip.end), rs); if (t >= clip.end) finish(); }, 1000 / fps);
    tick();
  });
  rec.stop(); await done;
  try { musicNode && musicNode.stop(); osc.stop(); await ac.close(); } catch (e) {}
  try { wake && wake.release(); } catch (e) {}
  v.removeAttribute('src'); v.load();
  if (abort && abort.cancelled) return null;
  const type = mime.split(';')[0];
  return new Blob(chunks, { type });
}
