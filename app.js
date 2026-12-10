'use strict';
const VERSION = '1.2';
const $ = (id) => document.getElementById(id);
const vid = $('vid'), cv = $('cv'), g = cv.getContext('2d');

// ---------- setelan ----------
const DEF = {
  logo: { on: false, pos: 'tr', size: 18, op: 85 },
  out: { res: 1080, fps: 30 },
  cta: { on: true, text: '', sub: '', mode: 'overlay', dur: 3, dim: 55, pill: true, color: '#f5b301', logo: true },
};
const PRESETS = [
  ['Follow akun', 'Follow untuk klip lainnya', '@akunbrand'],
  ['Link di bio', 'Cek link di bio!', 'Promo terbatas'],
  ['Website', 'Kunjungi website kami', 'www.brand.com'],
  ['Download app', 'Download aplikasinya sekarang', 'Play Store & App Store'],
  ['Full video', 'Tonton full video-nya', 'di channel YouTube kami'],
  ['Order WA', 'Order sekarang via WhatsApp', '0812-xxxx-xxxx'],
];
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
};
let S = store.get('ks-state', null) || structuredClone(DEF);
S.logo = { ...DEF.logo, ...S.logo }; S.out = { ...DEF.out, ...S.out }; S.cta = { ...DEF.cta, ...S.cta };
let logoData = store.get('ks-logo', null);
let brands = store.get('ks-brands', []);
let activeBrand = store.get('ks-active', null);
let logoImg = null;
const save = () => { store.set('ks-state', S); };

function toast(msg, err) {
  const t = $('toast'); t.textContent = msg; t.className = 'toast show' + (err ? ' err' : '');
  clearTimeout(toast.h); toast.h = setTimeout(() => (t.className = 'toast'), 2600);
}
$('ver').textContent = 'v' + VERSION;

// ---------- tombol kembali tidak keluar aplikasi ----------
history.pushState({ k: 1 }, '');
addEventListener('popstate', () => {
  if (!$('sheet').classList.contains('hidden') && !exporting) closeSheet();
  else toast('Gunakan tombol Home untuk keluar.');
  history.pushState({ k: 1 }, '');
});

// ---------- tab ----------
document.querySelectorAll('#tabs button').forEach((b) => b.onclick = () => {
  document.querySelectorAll('#tabs button').forEach((x) => x.classList.toggle('on', x === b));
  document.querySelectorAll('.pane').forEach((p) => p.classList.toggle('on', p.dataset.pane === b.dataset.tab));
});

// ---------- logo ----------
function loadLogo() {
  logoImg = null;
  $('logo-prev').classList.toggle('hidden', !logoData);
  if (!logoData) return draw();
  const im = new Image();
  im.onload = () => { logoImg = im; draw(); };
  im.src = logoData; $('logo-prev').src = logoData;
}
$('pick-logo').onchange = (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  const im = new Image();
  im.onload = () => {
    // perkecil ke maks 600px supaya muat di penyimpanan HP
    const k = Math.min(1, 600 / Math.max(im.width, im.height));
    const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    logoData = c.toDataURL('image/png');
    store.set('ks-logo', logoData);
    S.logo.on = true; save(); fill(); loadLogo();
    URL.revokeObjectURL(im.src);
    toast('Logo dipasang.');
  };
  im.onerror = () => toast('Gambar tidak bisa dibaca.', true);
  im.src = URL.createObjectURL(f);
};

// ---------- form <-> state ----------
function seg(id, key, obj) {
  document.querySelectorAll(`#${id} button`).forEach((b) => {
    b.classList.toggle('on', b.dataset.v === obj[key]);
    b.onclick = () => { obj[key] = b.dataset.v; save(); fill(); draw(); syncDuration(); };
  });
}
function fill() {
  $('logo-on').checked = S.logo.on; $('logo-size').value = S.logo.size; $('logo-op').value = S.logo.op;
  $('logo-size-v').textContent = S.logo.size + '% lebar video'; $('logo-op-v').textContent = S.logo.op + '%';
  seg('logo-pos', 'pos', S.logo);
  $('cta-on').checked = S.cta.on; $('cta-text').value = S.cta.text; $('cta-sub').value = S.cta.sub;
  $('cta-dur').value = S.cta.dur; $('cta-dim').value = S.cta.dim; $('cta-pill').checked = S.cta.pill;
  $('cta-color').value = S.cta.color; $('cta-logo').checked = S.cta.logo;
  $('cta-dur-v').textContent = S.cta.dur + ' detik'; $('cta-dim-v').textContent = S.cta.dim + '%';
  seg('cta-mode', 'mode', S.cta);
  renderBrands();
}
const bind = (id, obj, key, conv = (v) => v, prop = 'value') => $(id).addEventListener('input', () => {
  obj[key] = conv($(id)[prop]); save(); fill(); draw(); syncDuration();
});
bind('logo-on', S.logo, 'on', Boolean, 'checked');
bind('logo-size', S.logo, 'size', Number); bind('logo-op', S.logo, 'op', Number);
bind('cta-on', S.cta, 'on', Boolean, 'checked');
bind('cta-text', S.cta, 'text'); bind('cta-sub', S.cta, 'sub');
bind('cta-dur', S.cta, 'dur', Number); bind('cta-dim', S.cta, 'dim', Number);
bind('cta-pill', S.cta, 'pill', Boolean, 'checked'); bind('cta-color', S.cta, 'color');
bind('cta-logo', S.cta, 'logo', Boolean, 'checked');

$('presets').innerHTML = PRESETS.map((p, i) => `<button class="chip" data-i="${i}">${p[0]}</button>`).join('');
$('presets').onclick = (e) => {
  const b = e.target.closest('.chip'); if (!b) return;
  const p = PRESETS[b.dataset.i]; S.cta.text = p[1]; S.cta.sub = p[2]; S.cta.on = true;
  save(); fill(); draw(); toast('Ganti teksnya sesuai brand klien ya.');
};

// ---------- profil brand ----------
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function renderBrands() {
  $('brands').innerHTML = brands.length
    ? brands.map((b, i) => `<span class="chip${b.name === activeBrand ? ' on' : ''}" data-i="${i}">${esc(b.name)}<b class="x" data-del="${i}">×</b></span>`).join('')
    : '<span class="hint">Belum ada brand tersimpan.</span>';
}
$('brands').onclick = (e) => {
  const del = e.target.dataset.del;
  if (del !== undefined) {
    if (!confirm(`Hapus brand "${brands[del].name}"?`)) return;
    brands.splice(del, 1); store.set('ks-brands', brands); renderBrands(); return;
  }
  const c = e.target.closest('.chip'); if (!c) return;
  const b = brands[c.dataset.i];
  Object.assign(S.logo, b.logo); Object.assign(S.cta, b.cta);
  logoData = b.logoData || null; store.set('ks-logo', logoData);
  activeBrand = b.name; store.set('ks-active', activeBrand);
  save(); fill(); loadLogo(); syncDuration(); toast(`Setelan "${b.name}" dipakai.`);
};
$('brand-save').onclick = () => {
  const name = $('brand-name').value.trim();
  if (!name) return toast('Isi nama brand dulu.', true);
  const item = { name, logo: { ...S.logo }, cta: { ...S.cta }, logoData };
  const i = brands.findIndex((b) => b.name === name);
  if (i >= 0) brands[i] = item; else brands.push(item);
  if (!store.set('ks-brands', brands)) { brands = store.get('ks-brands', []); return toast('Penyimpanan HP penuh. Hapus brand lama dulu.', true); }
  activeBrand = name; store.set('ks-active', name); $('brand-name').value = '';
  renderBrands(); toast(`Brand "${name}" disimpan.`);
};

// ---------- video ----------
let dur = 0, vUrl = null;
function pickVideo(e) {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  if (vUrl) URL.revokeObjectURL(vUrl);
  vUrl = URL.createObjectURL(f);
  vid.src = vUrl;
  vid.dataset.name = f.name.replace(/\.[^.]+$/, '');
}
$('pick-video').onchange = pickVideo; $('pick-video2').onchange = pickVideo;
const srcShort = () => Math.min(vid.videoWidth, vid.videoHeight);
function sizeCanvas(res) {
  // res = sisi pendek (1080/720/480); tidak memperbesar melebihi video sumber
  const k = Math.min(res, srcShort()) / srcShort();
  cv.width = Math.round(vid.videoWidth * k / 2) * 2; cv.height = Math.round(vid.videoHeight * k / 2) * 2;
}
vid.onloadedmetadata = () => {
  dur = vid.duration;
  if (!isFinite(dur) || !dur) return toast('Video tidak bisa dibaca di HP ini.', true);
  // batasi resolusi kerja ke 1080 sisi pendek supaya ekspor lancar di HP
  sizeCanvas(720); // preview cukup 720p supaya ringan
  ['empty'].forEach((id) => $(id).classList.add('hidden'));
  ['cv', 'controls', 'change-video'].forEach((id) => $(id).classList.remove('hidden'));
  $('export').disabled = false;
  syncDuration();
  seekTo(Math.max(0, total() - Math.min(1, S.cta.dur / 2)));
};
vid.onerror = () => toast('Format video tidak didukung browser. Coba file MP4.', true);
const extra = () => (S.cta.on && S.cta.text.trim() && S.cta.mode === 'extend' ? S.cta.dur : 0);
const total = () => dur + extra();
let pt = 0; // waktu preview (detik, bisa melewati durasi video saat layar penutup)
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function syncDuration() { if (dur) $('time').textContent = `${fmt(pt)} / ${fmt(total())}`; }
function seekTo(t) {
  pt = Math.max(0, Math.min(total(), t));
  $('seek').value = Math.round(pt / total() * 1000);
  vid.currentTime = Math.min(pt, dur - 0.04);
  syncDuration();
}
vid.onseeked = () => { if (!playing) draw(); };
$('seek').oninput = () => { stopPreview(); seekTo($('seek').value / 1000 * total()); };

let playing = false, raf = 0, endAt = 0;
function stopPreview() { playing = false; cancelAnimationFrame(raf); vid.pause(); $('play').textContent = '▶'; }
$('play').onclick = async () => {
  if (playing) return stopPreview();
  if (pt >= total() - 0.05) seekTo(0);
  playing = true; $('play').textContent = '❚❚'; endAt = 0;
  if (pt < dur) { try { await vid.play(); } catch { stopPreview(); return toast('Tidak bisa memutar video.', true); } }
  else endAt = performance.now() - (pt - dur) * 1000;
  const loop = () => {
    if (!playing) return;
    if (vid.ended || pt >= dur - 0.05 && vid.paused) { if (!endAt) endAt = performance.now(); pt = dur + (performance.now() - endAt) / 1000; }
    else pt = vid.currentTime;
    if (pt >= total()) { pt = total(); draw(); stopPreview(); syncDuration(); return; }
    draw(); $('seek').value = Math.round(pt / total() * 1000); syncDuration();
    raf = requestAnimationFrame(loop);
  };
  loop();
};

// ---------- gambar 1 frame ----------
function wrap(text, maxW) {
  const words = text.split(/\s+/), lines = []; let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (g.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}
function rrect(x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function draw(t = pt) {
  if (!dur) return;
  const W = cv.width, H = cv.height, c = S.cta, L = S.logo;
  g.globalAlpha = 1;
  g.drawImage(vid, 0, 0, W, H);
  const ctaOn = c.on && c.text.trim();
  const cs = c.mode === 'extend' ? dur : Math.max(0, dur - c.dur);
  const inCta = ctaOn && t >= cs;
  const a = inCta ? Math.min(1, (t - cs) / 0.35) : 0;
  const bigLogo = inCta && c.logo && logoImg;
  const base = Math.min(W, H);

  if (L.on && logoImg && !bigLogo) {
    const lw = W * L.size / 100, lh = lw * logoImg.height / logoImg.width, m = base * 0.035;
    const x = L.pos[1] === 'l' ? m : L.pos[1] === 'r' ? W - lw - m : (W - lw) / 2;
    const y = L.pos[0] === 't' ? m : H - lh - m;
    g.globalAlpha = L.op / 100; g.drawImage(logoImg, x, y, lw, lh); g.globalAlpha = 1;
  }
  if (!inCta) return;
  if (c.dim > 0) { g.fillStyle = `rgba(0,0,0,${(c.dim / 100) * a})`; g.fillRect(0, 0, W, H); }
  g.globalAlpha = a;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,.85)';
  // teks panjang: huruf mengecil otomatis supaya maksimal 4 baris
  let fs = Math.round(base * 0.072), lines;
  for (;;) {
    g.font = `800 ${fs}px system-ui,Roboto,sans-serif`;
    lines = wrap(c.text.trim(), W * 0.86);
    if (lines.length <= 4 || fs <= base * 0.042) break;
    fs = Math.round(fs * 0.92);
  }
  const sub = c.sub.trim(), ss = Math.round(Math.max(fs * 0.62, base * 0.036));
  g.font = `700 ${ss}px system-ui,Roboto,sans-serif`;
  const subLines = sub ? wrap(sub, W * (c.pill ? 0.72 : 0.84)) : [];
  const subLH = ss * 1.25, padY = c.pill ? ss * 0.55 : 0;
  // susun vertikal: [logo] [teks] [tombol], seluruh blok di tengah layar
  let lw = 0, lh = 0;
  if (bigLogo) { lw = Math.min(W * 0.42, H * 0.2 * logoImg.width / logoImg.height); lh = lw * logoImg.height / logoImg.width; }
  const gap = base * 0.045, textH = lines.length * fs * 1.2;
  const subH = subLines.length ? subLines.length * subLH + padY * 2 : 0;
  let top = (H - (lh ? lh + gap : 0) - textH - (subH ? subH + gap : 0)) / 2;
  if (bigLogo) { g.drawImage(logoImg, (W - lw) / 2, top, lw, lh); top += lh + gap; }
  g.font = `800 ${fs}px system-ui,Roboto,sans-serif`;
  g.lineWidth = Math.max(3, fs * 0.14); g.fillStyle = '#fff';
  let y = top + fs * 0.6;
  for (const ln of lines) { g.strokeText(ln, W / 2, y); g.fillText(ln, W / 2, y); y += fs * 1.2; }
  if (subLines.length) {
    g.font = `700 ${ss}px system-ui,Roboto,sans-serif`;
    const cy = top + textH + gap + subH / 2;
    const ly0 = cy - (subLines.length - 1) * subLH / 2;
    if (c.pill) {
      const tw = Math.max(...subLines.map((l) => g.measureText(l).width));
      const pw = tw + ss * 2.2, ph = subH, r = Math.min(ph / 2, ss * 1.1);
      // animasi kecil "berdenyut" agar mata tertarik ke tombol
      const pulse = 1 + 0.035 * Math.sin((t - cs) * 6) * a;
      g.save(); g.translate(W / 2, cy); g.scale(pulse, pulse);
      g.fillStyle = c.color; rrect(-pw / 2, -ph / 2, pw, ph, r); g.fill();
      g.fillStyle = contrast(c.color);
      subLines.forEach((l, i) => g.fillText(l, 0, ly0 - cy + i * subLH + 1));
      g.restore();
    } else {
      g.lineWidth = Math.max(2, ss * 0.14); g.fillStyle = '#fff';
      subLines.forEach((l, i) => { g.strokeText(l, W / 2, ly0 + i * subLH); g.fillText(l, W / 2, ly0 + i * subLH); });
    }
  }
  g.globalAlpha = 1;
}
function contrast(hex) {
  const n = parseInt(hex.slice(1), 16), r = n >> 16, gg = (n >> 8) & 255, b = n & 255;
  return (r * 299 + gg * 587 + b * 114) / 1000 > 150 ? '#111' : '#fff';
}

// ---------- ekspor (rekam kanvas + audio, waktu nyata) ----------
let exporting = false, actx = null, aDest = null, aOut = null, resultUrl = null;
function pickMime() {
  const list = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a', 'video/mp4',
    'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  return list.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
}
function ensureAudio() {
  if (actx) return;
  actx = new (window.AudioContext || window.webkitAudioContext)();
  const src = actx.createMediaElementSource(vid);
  aDest = actx.createMediaStreamDestination();
  aOut = actx.createGain();
  src.connect(aDest); src.connect(aOut); aOut.connect(actx.destination);
}
function openSheet() {
  document.querySelectorAll('.exp-opts').forEach((e) => e.remove());
  $('prog').parentElement.classList.remove('hidden');
  $('sheet').classList.remove('hidden'); $('result').classList.add('hidden');
  $('sheet-actions').innerHTML = ''; $('prog').style.width = '0';
}
function closeSheet() { $('sheet').classList.add('hidden'); $('result').pause(); }

$('export').onclick = () => {
  if (!dur || exporting) return;
  if (!S.logo.on && !(S.cta.on && S.cta.text.trim())) return toast('Nyalakan logo atau isi CTA dulu.', true);
  if (S.logo.on && !logoImg) return toast('Pilih gambar logo dulu.', true);
  stopPreview(); openSheet();
  $('sheet-title').textContent = 'Pengaturan ekspor';
  $('prog').parentElement.classList.add('hidden');
  const src = srcShort();
  $('sheet-hint').textContent = `Video sumber ${src}p. Resolusi di atas sumber tidak menambah ketajaman.`;
  const opts = document.createElement('div'); opts.className = 'exp-opts';
  opts.innerHTML = `<span class="lbl">Resolusi</span><div class="seg" id="o-res">${[1080, 720, 480].map((r) =>
    `<button data-v="${r}">${r}p${r > src ? ' ⤴' : ''}</button>`).join('')}</div>
    <span class="lbl">Frame rate</span><div class="seg" id="o-fps">${[60, 45, 30].map((f) => `<button data-v="${f}">${f} fps</button>`).join('')}</div>
    <p class="hint" id="o-note"></p>`;
  $('sheet-actions').before(opts);
  const paint = () => {
    opts.querySelectorAll('#o-res button').forEach((b) => b.classList.toggle('on', +b.dataset.v === S.out.res));
    opts.querySelectorAll('#o-fps button').forEach((b) => b.classList.toggle('on', +b.dataset.v === S.out.fps));
    $('o-note').textContent = S.out.fps > 30
      ? '60/45 fps lebih halus kalau video sumber juga 60 fps. HP kentang bisa patah-patah, pilih 30 fps kalau begitu.'
      : '30 fps paling stabil dan ukuran file paling kecil.';
  };
  opts.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.parentElement.id === 'o-res') S.out.res = +b.dataset.v; else S.out.fps = +b.dataset.v;
    save(); paint();
  };
  paint();
  const go = document.createElement('button'); go.className = 'btn primary'; go.textContent = 'Mulai ekspor';
  go.onclick = () => { opts.remove(); $('prog').parentElement.classList.remove('hidden'); startExport(); };
  const cl = document.createElement('button'); cl.className = 'btn ghost'; cl.textContent = 'Batal';
  cl.onclick = () => { opts.remove(); $('prog').parentElement.classList.remove('hidden'); closeSheet(); };
  $('sheet-actions').append(go, cl);
};

async function startExport() {
  const mime = pickMime();
  if (!mime || !cv.captureStream) { closeSheet(); return toast('Browser ini belum bisa merekam video. Pakai Chrome terbaru.', true); }
  const FPS = S.out.fps;
  sizeCanvas(S.out.res);
  const short = Math.min(cv.width, cv.height);
  const vbr = Math.round((short >= 1000 ? 8e6 : short >= 700 ? 5e6 : 2.5e6) * (FPS >= 60 ? 1.5 : FPS >= 45 ? 1.25 : 1));
  exporting = true; $('sheet-actions').innerHTML = '';
  $('sheet-title').textContent = `Mengekspor ${short}p · ${FPS} fps…`;
  $('sheet-hint').textContent = `Butuh ±${Math.ceil(total())} detik (real-time). Jangan matikan layar atau pindah aplikasi.`;
  let lock = null;
  try { lock = await navigator.wakeLock?.request('screen'); } catch {}
  try {
    ensureAudio(); await actx.resume(); aOut.gain.value = 0; // jangan bunyi di speaker saat merekam
    // captureStream(0) + requestFrame(): tiap frame yang digambar pasti masuk rekaman (fix video cuma beberapa detik di Android)
    let vtrack = cv.captureStream(0).getVideoTracks()[0];
    const manual = typeof vtrack.requestFrame === 'function';
    if (!manual) { vtrack.stop(); vtrack = cv.captureStream(FPS).getVideoTracks()[0]; }
    const stream = new MediaStream([vtrack, ...aDest.stream.getAudioTracks()]);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: vbr, audioBitsPerSecond: 160_000 });
    const chunks = []; rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise((r) => (rec.onstop = r));
    vid.currentTime = 0; await new Promise((r) => (vid.onseeked = r)); vid.onseeked = () => { if (!playing) draw(); };
    draw(0);
    rec.start(500); await vid.play();
    let endT = 0, lastT = -1, stall = 0;
    await new Promise((resolve, reject) => {
      // pakai timer sesuai fps pilihan (bukan requestAnimationFrame) supaya ritme frame stabil di HP
      const iv = setInterval(() => {
        let t;
        if (vid.ended || vid.currentTime >= dur - 0.02) { if (!endT) endT = performance.now(); t = dur + (performance.now() - endT) / 1000; }
        else t = vid.currentTime;
        // video macet (mis. HP menahan decoder) -> coba putar lagi
        if (!vid.ended && vid.paused) vid.play().catch(() => {});
        if (Math.abs(t - lastT) < 1e-4) { if (++stall > FPS * 10) { clearInterval(iv); reject(new Error('Video macet saat diputar. Coba lagi dan jangan sentuh layar.')); return; } } else stall = 0;
        lastT = t;
        draw(t);
        if (manual) vtrack.requestFrame();
        $('prog').style.width = Math.min(100, t / total() * 100) + '%';
        if (t >= total() || (vid.ended && !extra() && t >= dur)) { clearInterval(iv); resolve(); }
      }, 1000 / FPS);
    });
    rec.stop(); await done; vid.pause(); aOut.gain.value = 1;
    const ext = mime.startsWith('video/mp4') ? 'mp4' : 'webm';
    const blob = new Blob(chunks, { type: mime.split(';')[0] });
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    resultUrl = URL.createObjectURL(blob);
    const name = `${vid.dataset.name || 'klip'}-${(activeBrand || 'brand').replace(/[^\w-]+/g, '_')}-${short}p${FPS}.${ext}`;
    $('prog').style.width = '100%';
    $('sheet-title').textContent = 'Selesai ✅';
    $('sheet-hint').textContent = ext === 'webm'
      ? 'Browser ini menyimpan sebagai WebM. Kalau aplikasi upload menolak, update Chrome supaya bisa MP4.'
      : `Ukuran ${(blob.size / 1048576).toFixed(1)} MB.`;
    const r = $('result'); r.src = resultUrl; r.classList.remove('hidden');
    r.onloadedmetadata = () => {
      if (isFinite(r.duration) && r.duration < total() - 1.5)
        $('sheet-hint').textContent = `⚠️ Durasi hasil ${fmt(r.duration)} lebih pendek dari ${fmt(total())}. Ekspor ulang dan jaga layar tetap menyala.`;
    };
    const file = new File([blob], name, { type: blob.type });
    const acts = $('sheet-actions');
    if (navigator.canShare?.({ files: [file] })) {
      const sh = document.createElement('button'); sh.className = 'btn primary'; sh.textContent = 'Bagikan';
      sh.onclick = () => navigator.share({ files: [file], title: name }).catch(() => {});
      acts.append(sh);
    }
    const dl = document.createElement('a'); dl.className = 'btn'; dl.textContent = 'Simpan'; dl.href = resultUrl; dl.download = name;
    const cl = document.createElement('button'); cl.className = 'btn ghost'; cl.textContent = 'Tutup'; cl.onclick = closeSheet;
    acts.append(dl, cl);
  } catch (e) {
    $('sheet-title').textContent = 'Gagal ekspor';
    $('sheet-hint').textContent = e.message || String(e);
    const cl = document.createElement('button'); cl.className = 'btn'; cl.textContent = 'Tutup'; cl.onclick = closeSheet;
    $('sheet-actions').append(cl);
    if (aOut) aOut.gain.value = 1;
  } finally {
    exporting = false; lock?.release?.().catch(() => {});
    sizeCanvas(720); seekTo(pt);
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden && exporting) toast('Ekspor berhenti kalau aplikasi ditinggal. Ulangi bila hasilnya terpotong.', true);
});

// ---------- cek update ----------
async function checkUpdate(manual) {
  if (!navigator.onLine) { if (manual) toast('Sedang offline. Sambungkan internet untuk cek update.', true); return; }
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
    const info = await r.json();
    const newer = info.version.split('.').map(Number).reduce((d, n, i) => d || n - (VERSION.split('.').map(Number)[i] || 0), 0) > 0;
    $('ver').classList.toggle('new', newer);
    if (!newer) { if (manual) toast(`Sudah versi terbaru (v${VERSION}).`); return; }
    if (!manual) { $('ver').textContent = `v${VERSION} • update!`; return; }
    openSheet(); $('prog').parentElement.classList.add('hidden');
    $('sheet-title').textContent = `Versi ${info.version} tersedia`;
    $('sheet-hint').innerHTML = `Kamu pakai v${VERSION}.<br>` + (info.notes || []).map((n) => '• ' + esc(n)).join('<br>');
    const up = document.createElement('button'); up.className = 'btn primary'; up.textContent = 'Update sekarang';
    up.onclick = applyUpdate;
    const cl = document.createElement('button'); cl.className = 'btn ghost'; cl.textContent = 'Nanti';
    cl.onclick = () => { $('prog').parentElement.classList.remove('hidden'); closeSheet(); };
    $('sheet-actions').append(up, cl);
  } catch { if (manual) toast('Gagal cek update. Coba lagi nanti.', true); }
}
async function applyUpdate() {
  $('sheet-title').textContent = 'Mengunduh update…';
  try {
    // hapus cache lama lalu unduh ulang semua file langsung dari server (lewati cache browser)
    for (const k of await caches.keys()) await caches.delete(k);
    const c = await caches.open('klipku-studio');
    await Promise.all(['./', 'index.html', 'style.css', 'app.js', 'manifest.json', 'icon-192.png', 'icon-512.png']
      .map(async (f) => { const r = await fetch(f, { cache: 'reload' }); if (r.ok) await c.put(f, r); }));
    const reg = await navigator.serviceWorker?.getRegistration();
    await reg?.update().catch(() => {});
  } catch {}
  location.replace(location.pathname + '?v=' + Date.now());
}
$('ver').onclick = () => checkUpdate(true);

// ---------- mulai ----------
fill(); loadLogo();
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {}));
setTimeout(() => checkUpdate(false), 1500); // cek diam-diam (±200 byte) saat ada internet
