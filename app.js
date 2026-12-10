'use strict';
const VERSION = '1.0';
const $ = (id) => document.getElementById(id);
const vid = $('vid'), cv = $('cv'), g = cv.getContext('2d');

// ---------- setelan ----------
const DEF = {
  logo: { on: false, pos: 'tr', size: 18, op: 85 },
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
S.logo = { ...DEF.logo, ...S.logo }; S.cta = { ...DEF.cta, ...S.cta };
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
vid.onloadedmetadata = () => {
  dur = vid.duration;
  if (!isFinite(dur) || !dur) return toast('Video tidak bisa dibaca di HP ini.', true);
  // batasi resolusi kerja ke 1080 sisi pendek supaya ekspor lancar di HP
  const k = Math.min(1, 1080 / Math.min(vid.videoWidth, vid.videoHeight));
  cv.width = Math.round(vid.videoWidth * k / 2) * 2; cv.height = Math.round(vid.videoHeight * k / 2) * 2;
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
  const fs = Math.round(base * 0.072);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `800 ${fs}px system-ui,Roboto,sans-serif`;
  g.lineJoin = 'round'; g.lineWidth = Math.max(3, fs * 0.14); g.strokeStyle = 'rgba(0,0,0,.85)'; g.fillStyle = '#fff';
  const lines = wrap(c.text.trim(), W * 0.84);
  // susun vertikal: [logo] [teks] [tombol], seluruh blok di tengah layar
  let lw = 0, lh = 0;
  if (bigLogo) { lw = Math.min(W * 0.42, H * 0.22 * logoImg.width / logoImg.height); lh = lw * logoImg.height / logoImg.width; }
  const gap = base * 0.05, textH = lines.length * fs * 1.2, subH = c.sub.trim() ? fs * 0.6 * 2.6 : 0;
  let top = (H - (lh ? lh + gap : 0) - textH - subH) / 2;
  if (bigLogo) { g.drawImage(logoImg, (W - lw) / 2, top, lw, lh); top += lh + gap; }
  let y = top + fs * 0.6;
  for (const ln of lines) { g.strokeText(ln, W / 2, y); g.fillText(ln, W / 2, y); y += fs * 1.2; }
  if (c.sub.trim()) {
    const ss = Math.round(fs * 0.6);
    g.font = `700 ${ss}px system-ui,Roboto,sans-serif`;
    const sub = c.sub.trim(); y += ss * 0.9 - fs * 0.6;
    if (c.pill) {
      const tw = Math.min(g.measureText(sub).width, W * 0.8), ph = ss * 2.1, pw = tw + ss * 2.4;
      // animasi kecil "berdenyut" agar mata tertarik ke tombol
      const pulse = 1 + 0.04 * Math.sin((t - cs) * 6) * a;
      g.save(); g.translate(W / 2, y); g.scale(pulse, pulse);
      g.fillStyle = c.color; rrect(-pw / 2, -ph / 2, pw, ph, ph / 2); g.fill();
      g.fillStyle = contrast(c.color); g.fillText(sub, 0, 1, W * 0.8); g.restore();
    } else {
      g.lineWidth = Math.max(2, ss * 0.14); g.strokeText(sub, W / 2, y, W * 0.84);
      g.fillStyle = '#fff'; g.fillText(sub, W / 2, y, W * 0.84);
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
  $('sheet').classList.remove('hidden'); $('result').classList.add('hidden');
  $('sheet-actions').innerHTML = ''; $('prog').style.width = '0';
}
function closeSheet() { $('sheet').classList.add('hidden'); $('result').pause(); }

$('export').onclick = async () => {
  if (!dur || exporting) return;
  if (!S.logo.on && !(S.cta.on && S.cta.text.trim())) return toast('Nyalakan logo atau isi CTA dulu.', true);
  if (S.logo.on && !logoImg) return toast('Pilih gambar logo dulu.', true);
  const mime = pickMime();
  if (!mime || !cv.captureStream) return toast('Browser ini belum bisa merekam video. Pakai Chrome terbaru.', true);
  stopPreview(); exporting = true; openSheet();
  $('sheet-title').textContent = 'Mengekspor…';
  $('sheet-hint').textContent = `Butuh ±${Math.ceil(total())} detik (real-time). Jangan matikan layar atau pindah aplikasi.`;
  let lock = null;
  try { lock = await navigator.wakeLock?.request('screen'); } catch {}
  try {
    ensureAudio(); await actx.resume(); aOut.gain.value = 0; // jangan bunyi di speaker saat merekam
    const stream = new MediaStream([...cv.captureStream(30).getVideoTracks(), ...aDest.stream.getAudioTracks()]);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000, audioBitsPerSecond: 160_000 });
    const chunks = []; rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise((r) => (rec.onstop = r));
    vid.currentTime = 0; await new Promise((r) => (vid.onseeked = r)); vid.onseeked = () => { if (!playing) draw(); };
    draw(0);
    rec.start(500); await vid.play();
    let endT = 0;
    await new Promise((resolve) => {
      const tick = () => {
        let t;
        if (vid.ended) { if (!endT) endT = performance.now(); t = dur + (performance.now() - endT) / 1000; } else t = vid.currentTime;
        draw(t);
        $('prog').style.width = Math.min(100, t / total() * 100) + '%';
        if (t >= total() || (vid.ended && !extra())) return resolve();
        requestAnimationFrame(tick);
      };
      tick();
    });
    rec.stop(); await done; vid.pause(); aOut.gain.value = 1;
    const ext = mime.startsWith('video/mp4') ? 'mp4' : 'webm';
    const blob = new Blob(chunks, { type: mime.split(';')[0] });
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    resultUrl = URL.createObjectURL(blob);
    const name = `${vid.dataset.name || 'klip'}-${(activeBrand || 'brand').replace(/[^\w-]+/g, '_')}.${ext}`;
    $('prog').style.width = '100%';
    $('sheet-title').textContent = 'Selesai ✅';
    $('sheet-hint').textContent = ext === 'webm'
      ? 'Browser ini menyimpan sebagai WebM. Kalau aplikasi upload menolak, update Chrome supaya bisa MP4.'
      : `Ukuran ${(blob.size / 1048576).toFixed(1)} MB.`;
    const r = $('result'); r.src = resultUrl; r.classList.remove('hidden');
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
    seekTo(pt);
  }
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden && exporting) toast('Ekspor berhenti kalau aplikasi ditinggal. Ulangi bila hasilnya terpotong.', true);
});

// ---------- mulai ----------
fill(); loadLogo();
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
