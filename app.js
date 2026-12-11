// Clip Editor — UI utama
const APP_VERSION = '1.0.1';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = s => { s = Math.max(0, s || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = Math.floor(s % 60); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const clone = o => JSON.parse(JSON.stringify(o));
function toast(msg, ms = 2400) { const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.add('hidden'), ms); }
function modal(html) { $('#modalCard').innerHTML = html; $('#modal').classList.remove('hidden'); return $('#modalCard'); }
function closeModal() { $('#modal').classList.add('hidden'); $('#modalCard').innerHTML = ''; }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' && !$('#modal').dataset.lock) closeModal(); });

const DEF_SETTINGS = { model: 'onnx-community/whisper-base_timestamped', device: 'auto', lang: 'indonesian', geminiKey: '', geminiModel: 'gemini-2.5-flash', res: 1080, fps: 30 };
const DEF_STYLE = {
  sub: { on: true, style: 'default', color: null, hi: null, size: 1, pos: 0.72, caseMode: 'auto' },
  hook: { on: true, style: 'kartu', dur: 3, color: '#FACC15', hideSub: true },
  wm: { on: false, type: 'text', text: '@akunmu', pos: 'tr', opacity: 0.8, size: 1, assetId: null },
  cta: { on: false, text: 'Follow untuk klip seru lainnya!', sub: '', dur: 3, style: 'kartu', color: '#FACC15' },
};
const DUR = { auto: [20, 60, 35], 30: [22, 38, 30], 45: [35, 55, 45], 60: [48, 72, 60], 90: [70, 105, 90] };
let S = { settings: { ...DEF_SETTINGS }, style: clone(DEF_STYLE), view: 'buat', job: null, editor: null, buat: null };

// ---------- Navigasi ----------
const TITLES = { buat: 'Buat Klip', klip: 'Klip Saya', gaya: 'Gaya Default', bantuan: 'Bantuan', pengaturan: 'Pengaturan', proses: 'Memproses', edit: 'Edit Klip' };
async function go(view, arg) {
  if (S.editor && S.editor.dirty && view !== 'edit') { if (!confirm('Perubahan belum disimpan. Tinggalkan editor?')) return; }
  if (S.editor) { S.editor.player.destroy(); S.editor = null; }
  if (S.job && S.job.running && view !== 'proses') { toast('Proses masih berjalan…'); view = 'proses'; }
  S.view = view; $('#pageTitle').textContent = TITLES[view] || '';
  const navKey = view === 'edit' ? 'klip' : view === 'proses' ? 'buat' : view;
  $$('[data-nav]').forEach(b => b.classList.toggle('active', b.dataset.nav === navKey));
  window.scrollTo(0, 0);
  const V = { buat: viewBuat, klip: viewKlip, gaya: viewGaya, bantuan: viewBantuan, pengaturan: viewPengaturan, proses: viewProses, edit: viewEdit }[view];
  await V(arg);
}
$$('[data-nav]').forEach(b => b.addEventListener('click', () => go(b.dataset.nav)));

// ---------- Buat Klip ----------
async function viewBuat(preVideoId) {
  const videos = (await DB.all('videos')).sort((a, b) => b.createdAt - a.createdAt);
  const B = S.buat = S.buat || { count: 3, dur: 'auto', layout: 'auto', ratio: '9:16', lang: S.settings.lang, ai: S.settings.geminiKey ? 'gemini' : 'lokal', from: '', to: '', source: '' };
  B.subStyle = B.subStyle || S.style.sub.style; B.hookOn = B.hookOn ?? S.style.hook.on; B.hookStyle = B.hookStyle || S.style.hook.style;
  if (preVideoId) { B.videoId = preVideoId; B.file = null; }
  const v = $('#view');
  v.innerHTML = `
  <div class="card">
    <div class="h2">Video jadi klip, otomatis.</div>
    <p class="sub">Unggah video panjang. AI memilih momen terbaik, memotong jadi vertikal, mengikuti wajah, dan menempel subtitle per kata. Semua diproses di perangkatmu, gratis tanpa batas.</p>
    <div id="srcBox"></div>
    ${videos.length ? `<label class="label">Atau pakai video yang sudah pernah diunggah</label>
    <select id="pickVid"><option value="">— pilih video —</option>${videos.map(x => `<option value="${x.id}" ${B.videoId === x.id ? 'selected' : ''}>${esc(x.name)} (${fmt(x.duration)})</option>`).join('')}</select>` : ''}
    <label class="label">Sumber / kredit (opsional, ikut tersalin di caption)</label>
    <input type="text" id="srcCredit" placeholder="mis. Podcast XYZ – YouTube" value="${esc(B.source)}">
  </div>

  <div class="card">
    <label class="label" style="margin-top:0">Jumlah klip</label>
    <div class="seg" id="segCount">${[1, 3, 6, 10].map(n => `<button data-v="${n}" class="${B.count == n ? 'on' : ''}">${n} klip</button>`).join('')}</div>
    <label class="label">Durasi klip</label>
    <div class="seg" id="segDur">${[['auto', 'Otomatis'], ['30', '±30 dtk'], ['45', '±45'], ['60', '±60'], ['90', '±90']].map(([k, l]) => `<button data-v="${k}" class="${B.dur == k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <label class="label">Layout</label>
    <div class="layout-grid" id="layGrid">
      ${[['auto', 'Otomatis', 'focus'], ['focus', 'Fokus Wajah', 'focus'], ['split', 'Split', 'split'], ['game', 'Gameplay', 'game'], ['fit', 'Penuh', 'fit']].map(([k, l, c]) => `<button class="layout-tile ${B.layout === k ? 'on' : ''}" data-v="${k}"><div class="lt ${c}"></div>${l}</button>`).join('')}
    </div>
    <label class="label">Rasio</label>
    <div class="chips" id="chipRatio">${Object.keys(RATIOS).map(r => `<button class="chip ${B.ratio === r ? 'on' : ''}" data-v="${r}">${r}</button>`).join('')}</div>
    <div class="row" style="margin-top:4px">
      <div class="grow"><label class="label">Bahasa video</label>
        <select id="selLang"><option value="indonesian">Indonesia</option><option value="english">Inggris</option><option value="javanese">Jawa</option><option value="malay">Melayu</option><option value="arabic">Arab</option><option value="auto">Deteksi otomatis</option></select></div>
      <div class="grow"><label class="label">Pemilih momen</label>
        <select id="selAI"><option value="lokal">AI lokal (offline)</option><option value="gemini" ${S.settings.geminiKey ? '' : 'disabled'}>Gemini ${S.settings.geminiKey ? '' : '(isi API key di Pengaturan)'}</option></select></div>
    </div>
    <label class="label">Bagian video yang dianalisis (menit, opsional — makin pendek makin cepat)</label>
    <div class="row"><input type="number" id="rFrom" min="0" placeholder="dari menit 0" value="${esc(B.from)}" style="flex:1"><span class="dim">s/d</span><input type="number" id="rTo" min="0" placeholder="sampai akhir" value="${esc(B.to)}" style="flex:1"></div>
  </div>

  <div class="card">
    <label class="label" style="margin-top:0">Gaya subtitle</label>
    <div class="style-grid" id="subGrid"></div>
    <div class="switch" style="margin-top:8px"><div><b>Judul hook</b><div class="small muted">Judul muncul di detik pertama agar penonton berhenti scroll.</div></div><input type="checkbox" id="hookOn" ${B.hookOn ? 'checked' : ''}></div>
    <div class="chips" id="hookChips">${Object.entries(HOOK_STYLES).map(([k, n]) => `<button class="chip ${B.hookStyle === k ? 'on' : ''}" data-v="${k}">${n}</button>`).join('')}</div>
    <label class="label">Subtitle sudah ada? (opsional .srt / .vtt — lewati transkripsi)</label>
    <input type="file" id="srtFile" accept=".srt,.vtt,text/vtt">
  </div>
  <div class="sticky-cta"><button class="btn primary block" id="btnGo" style="padding:15px;font-size:16px">Buat klip</button></div>`;
  $('#selLang').value = B.lang; $('#selAI').value = B.ai;
  renderSrc();
  function renderSrc() {
    const box = $('#srcBox');
    if (B.file) {
      box.innerHTML = `<div class="file-info"><video src="${URL.createObjectURL(B.file)}" muted playsinline preload="metadata"></video><div class="grow"><b>${esc(B.file.name)}</b><div class="small muted">${(B.file.size / 1048576).toFixed(1)} MB</div></div><button class="icon-btn" id="rmFile" aria-label="Hapus">✕</button></div>`;
      $('#rmFile').onclick = () => { B.file = null; renderSrc(); };
    } else {
      box.innerHTML = `<label class="drop" id="drop"><svg viewBox="0 0 24 24"><path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg><b>Unggah video</b><span class="small muted">MP4 dari galeri HP atau laptop. Ideal 5–120 menit, ada omongannya.</span><input type="file" id="vidFile" accept="video/*" hidden></label>`;
      $('#vidFile').onchange = e => { if (e.target.files[0]) { B.file = e.target.files[0]; B.videoId = null; if ($('#pickVid')) $('#pickVid').value = ''; renderSrc(); } };
      const d = $('#drop');
      d.ondragover = e => { e.preventDefault(); d.classList.add('drag'); }; d.ondragleave = () => d.classList.remove('drag');
      d.ondrop = e => { e.preventDefault(); d.classList.remove('drag'); const f = e.dataTransfer.files[0]; if (f && f.type.startsWith('video')) { B.file = f; B.videoId = null; renderSrc(); } };
    }
  }
  if ($('#pickVid')) $('#pickVid').onchange = e => { B.videoId = e.target.value || null; if (B.videoId) { B.file = null; renderSrc(); } };
  const seg = (id, key) => $$('#' + id + ' [data-v]').forEach(b => b.onclick = () => { B[key] = b.dataset.v; $$('#' + id + ' [data-v]').forEach(x => x.classList.toggle('on', x === b)); });
  seg('segCount', 'count'); seg('segDur', 'dur'); seg('layGrid', 'layout'); seg('chipRatio', 'ratio'); seg('hookChips', 'hookStyle');
  $('#hookOn').onchange = e => B.hookOn = e.target.checked;
  $('#selLang').onchange = e => B.lang = e.target.value; $('#selAI').onchange = e => B.ai = e.target.value;
  $('#rFrom').oninput = e => B.from = e.target.value; $('#rTo').oninput = e => B.to = e.target.value; $('#srcCredit').oninput = e => B.source = e.target.value;
  styleGrid($('#subGrid'), B.subStyle, k => B.subStyle = k);
  $('#btnGo').onclick = async () => {
    if (!B.file && !B.videoId) return toast('Unggah video dulu');
    B.srt = $('#srtFile').files[0] || null;
    startJob(clone({ ...B, file: null, srt: null }), B.file, B.srt);
  };
}
async function styleGrid(el, cur, onPick) {
  await loadFonts();
  el.innerHTML = Object.entries(SUB_STYLES).map(([k, st]) => `<button class="style-tile ${k === cur ? 'on' : ''}" data-k="${k}"><canvas width="180" height="240"></canvas>${st.name}</button>`).join('');
  $$('.style-tile', el).forEach(b => {
    const c = $('canvas', b), ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 180, 240); g.addColorStop(0, '#334155'); g.addColorStop(1, '#0f172a'); ctx.fillStyle = g; ctx.fillRect(0, 0, 180, 240);
    const words = [{ w: 'contoh', s: 0, e: 0.4 }, { w: 'gaya', s: 0.4, e: 0.8 }, { w: 'teks', s: 0.8, e: 1.2 }];
    const pages = buildPages(words, b.dataset.k); const t = SUB_STYLES[b.dataset.k].single ? 0.5 : 0.55;
    drawSubtitle(ctx, 180, 240, pages, t + 0.3, { style: b.dataset.k, size: 1.25, pos: 0.55 });
    b.onclick = () => { $$('.style-tile', el).forEach(x => x.classList.toggle('on', x === b)); onPick(b.dataset.k); };
  });
}

// ---------- Proses ----------
const STEPS = [['simpan', 'Menyiapkan video'], ['audio', 'Mengambil audio'], ['asr', 'Transkripsi suara jadi teks'], ['ai', 'AI memilih momen terbaik'], ['face', 'Face tracking, layout & thumbnail'], ['selesai', 'Klip siap']];
async function startJob(B, file, srt) {
  S.job = { B, running: true, steps: {}, abort: { cancelled: false }, error: null };
  await go('proses');
  const J = S.job; const st = (k, state, d, p) => { J.steps[k] = { state, d, p }; if (S.view === 'proses') renderSteps(); };
  try {
    navigator.storage && navigator.storage.persist && navigator.storage.persist();
    // 1. simpan video
    let vid;
    if (file) {
      st('simpan', 'run', 'Menyimpan ke penyimpanan perangkat…');
      const meta = await videoMeta(file);
      vid = { id: uid(), name: file.name, blob: file, type: file.type, size: file.size, duration: meta.duration, w: meta.w, h: meta.h, source: B.source, createdAt: Date.now() };
      await DB.put('videos', vid); B.videoId = vid.id;
    } else { vid = await DB.get('videos', B.videoId); if (B.source) { vid.source = B.source; await DB.put('videos', vid); } }
    st('simpan', 'done', `${vid.name} · ${fmt(vid.duration)}`);
    // 2–3. transkrip
    let tr = await DB.get('transcripts', vid.id);
    const from = B.from ? +B.from * 60 : 0, to = B.to ? +B.to * 60 : vid.duration;
    const covered = tr && tr.complete && tr.from <= from + 1 && tr.to >= to - 1;
    if (srt) {
      st('audio', 'done', 'Dilewati (pakai subtitle)'); st('asr', 'run', 'Membaca subtitle…');
      const words = parseSRT(await srt.text()); if (!words.length) throw new Error('File subtitle kosong / tidak terbaca');
      tr = { id: vid.id, words, energy: tr ? tr.energy : [], from: 0, to: vid.duration, complete: true, srt: true }; await DB.put('transcripts', tr);
      st('asr', 'done', `${words.length} kata dari subtitle`);
    } else if (covered) {
      st('audio', 'done', 'Memakai hasil sebelumnya'); st('asr', 'done', `${tr.words.length} kata (tersimpan)`);
    } else {
      st('audio', 'run', 'Membaca audio…', 0);
      const { pcm } = await extractAudio(file || vid.blob, vid.duration, p => st('audio', 'run', `Membaca audio… ${Math.round(p * 100)}%`, p));
      const energy = energyOf(pcm);
      st('audio', 'done', `${fmt(pcm.length / SR)} audio`);
      const resume = tr && !tr.complete && tr.from === from && tr.lang === B.lang ? tr : null;
      st('asr', 'run', 'Memuat model AI suara…', 0);
      const words = await transcribe(pcm, {
        settings: S.settings, lang: B.lang, from, to, resume, abort: J.abort,
        onPartial: (w, done) => DB.put('transcripts', { id: vid.id, words: w, energy, from, to, doneUntil: done, complete: false, lang: B.lang }),
      }, p => {
        if (p.phase === 'model') st('asr', 'run', `Mengunduh model AI (sekali saja, lalu offline)… ${Math.round(p.p * 100)}%`, p.p);
        else { const rem = ((1 - p.p) * (to - from)) / Math.max(0.05, p.speed); st('asr', 'run', `${Math.round(p.p * 100)}% · ${p.device === 'webgpu' ? 'GPU' : 'CPU'} · sisa ±${fmt(rem)}`, p.p); }
      });
      if (!words.length) throw new Error('Tidak ada suara bicara yang terdeteksi');
      tr = { id: vid.id, words, energy, from, to, doneUntil: to, complete: true, lang: B.lang }; await DB.put('transcripts', tr);
      st('asr', 'done', `${words.length} kata`);
    }
    // 4. pilih momen
    st('ai', 'run', 'Memberi skor setiap momen…');
    const [minD, maxD, target] = DUR[B.dur]; const o = { count: +B.count, minD, maxD, target };
    const words = tr.words.filter(w => w.s >= from && w.e <= to + 0.5);
    let moments = null;
    if (B.ai === 'gemini' && S.settings.geminiKey) {
      try { moments = await selectGemini(words, o, S.settings); } catch (e) { console.warn(e); toast('Gemini gagal, pakai AI lokal'); }
    }
    if (!moments || !moments.length) moments = selectLocal(words, tr.energy, o);
    if (!moments.length) throw new Error('Tidak menemukan momen yang cocok');
    st('ai', 'done', `${moments.length} momen terpilih`);
    // 5. face tracking + thumbnail
    st('face', 'run', 'Menganalisis wajah…', 0);
    const v = await newVideoEl(await videoURL(vid.id));
    const existing = (await DB.all('clips')).filter(c => c.videoId === vid.id).length;
    for (let i = 0; i < moments.length; i++) {
      const m = moments[i];
      const fa = await analyzeFaces(v, m.start, m.end, p => st('face', 'run', `Klip ${i + 1}/${moments.length}: melacak wajah ${Math.round(p * 100)}%`, (i + p) / moments.length));
      const portrait = vid.h > vid.w;
      const layout = B.layout === 'auto' ? (portrait ? 'focus' : (fa ? fa.auto : 'focus')) : B.layout;
      const clip = {
        id: uid(), videoId: vid.id, n: existing + i + 1, start: +m.start.toFixed(2), end: +m.end.toFixed(2), score: m.score, title: m.title, hashtags: m.hashtags || [],
        layout, ratio: B.ratio, track: fa ? fa.track : [], split: fa ? fa.split : { a: 0.3, b: 0.7 },
        game: { cam: (fa && fa.cam) || { x: 0, y: 0, w: 0.3, h: 0.36 }, gx: 0.5, full: false, split: 0.38 }, focusMode: 'auto', manualX: 0.5, zoom: 1,
        words: tr.words.filter(w => w.s >= m.start - 0.01 && w.e <= m.end + 0.3).map(w => ({ ...w })),
        sub: { ...S.style.sub, style: B.subStyle }, hook: { ...S.style.hook, on: B.hookOn, style: B.hookStyle, text: m.title },
        wm: { ...S.style.wm }, cta: { ...S.style.cta }, music: null, overlays: [], createdAt: Date.now() + i, edited: false,
      };
      clip.thumb = await makeThumb(v, clip);
      clip.original = snapshot(clip);
      await DB.put('clips', clip);
    }
    v.removeAttribute('src'); v.load();
    st('face', 'done', 'Layout dipilih per klip'); st('selesai', 'done', 'Buka Klip Saya untuk cek & unduh');
    J.running = false; J.done = true; if (S.view === 'proses') renderSteps();
    toast('Klip siap!');
  } catch (e) {
    console.error(e); J.running = false; J.error = e.message || String(e);
    const k = STEPS.find(([k]) => J.steps[k] && J.steps[k].state === 'run'); if (k) J.steps[k[0]].state = 'err';
    if (S.view === 'proses') renderSteps();
  }
}
function videoMeta(file) {
  return new Promise((res) => { const v = document.createElement('video'); v.preload = 'metadata'; v.muted = true; v.src = URL.createObjectURL(file);
    v.onloadedmetadata = () => { res({ duration: v.duration, w: v.videoWidth, h: v.videoHeight }); URL.revokeObjectURL(v.src); };
    v.onerror = () => res({ duration: 0, w: 1920, h: 1080 }); });
}
async function viewProses() {
  $('#view').innerHTML = `<div class="card"><div class="h2">Sedang membuat klip</div><p class="sub">Biarkan layar menyala dan aplikasi tetap terbuka. Transkripsi berjalan di perangkatmu, jadi kecepatannya tergantung HP.</p><ul class="steps" id="steps"></ul><div id="jobFoot" style="margin-top:14px"></div></div>`;
  renderSteps();
}
function renderSteps() {
  const J = S.job; if (!J || !$('#steps')) return;
  $('#steps').innerHTML = STEPS.map(([k, t], i) => { const s = J.steps[k] || {}; return `<li class="${s.state || ''}"><div class="dot">${s.state === 'done' ? '✓' : s.state === 'err' ? '!' : s.state === 'run' ? '' : i + 1}</div><div class="grow"><div class="t">${t}</div>${s.d ? `<div class="d">${esc(s.d)}</div>` : ''}${s.state === 'run' && s.p != null ? `<div class="bar"><i style="width:${Math.round(s.p * 100)}%"></i></div>` : ''}</div></li>`; }).join('');
  const f = $('#jobFoot');
  if (J.error) f.innerHTML = `<div class="notice warn">Gagal: ${esc(J.error)}</div><div class="row" style="margin-top:10px"><button class="btn" id="jbBack">Kembali</button>${J.B.videoId ? '<button class="btn primary" id="jbRetry">Coba lagi</button>' : ''}</div>`;
  else if (J.done) f.innerHTML = `<button class="btn primary block" id="jbOpen">Lihat klip</button>`;
  else f.innerHTML = `<button class="btn danger" id="jbCancel">Batalkan</button>`;
  if ($('#jbBack')) $('#jbBack').onclick = () => { S.job = null; go('buat'); };
  if ($('#jbRetry')) $('#jbRetry').onclick = () => startJob(J.B, null, null);
  if ($('#jbOpen')) $('#jbOpen').onclick = () => { S.job = null; go('klip'); };
  if ($('#jbCancel')) $('#jbCancel').onclick = () => { J.abort.cancelled = true; toast('Membatalkan…'); };
}

// ---------- Klip Saya ----------
function snapshot(c) { const { original, versions, thumb, ...rest } = c; return clone(rest); }
function caption(c, vid) { return `${c.title}\n\n${(c.hashtags || []).join(' ')}${vid && vid.source ? `\n\nSumber: ${vid.source}` : ''}`; }
async function viewKlip() {
  const [videos, clips] = await Promise.all([DB.all('videos'), DB.all('clips')]);
  const v = $('#view');
  if (!clips.length && !videos.length) {
    v.innerHTML = `<div class="empty"><svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="3"/><path d="M10 9l5 3-5 3z"/></svg><p>Belum ada klip.</p><button class="btn primary" onclick="go('buat')">Buat klip pertama</button></div>`; return;
  }
  videos.sort((a, b) => b.createdAt - a.createdAt);
  v.innerHTML = videos.map(vd => {
    const cs = clips.filter(c => c.videoId === vd.id).sort((a, b) => a.start - b.start);
    return `<div class="group"><div class="group-head"><div class="gt"><b>${esc(vd.name)}</b><span class="small muted">${fmt(vd.duration)} · ${cs.length} klip · ${new Date(vd.createdAt).toLocaleDateString('id-ID')}</span></div>
      <button class="btn sm" data-more="${vd.id}">Buat lagi</button><button class="icon-btn" data-delvid="${vd.id}" aria-label="Hapus video">🗑</button></div>
      <div class="clips">${cs.map(c => `<div class="clip-card">
        <div class="clip-thumb" data-play="${c.id}"><img src="${c.thumb || ''}" alt=""><span class="score">Skor ${String(c.score).replace('.', ',')}</span><span class="dur">${fmt(c.end - c.start)}</span><span class="play"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></span></div>
        <div class="clip-body"><div class="ct">${esc(c.title)}</div><div class="cm">${Math.round(c.end - c.start)} detik, mulai ${fmt(c.start)} · ${LAYOUTS[c.layout]}${c.edited ? ' · <span style="color:var(--acc)">Diedit</span>' : ''}</div>
          <div class="clip-actions"><button class="btn" data-edit="${c.id}">Edit</button><button class="btn primary" data-dl="${c.id}">Unduh</button><button class="btn" data-share="${c.id}">Bagikan</button><button class="btn" data-copy="${c.id}">Salin</button></div>
          <button class="btn sm danger" data-del="${c.id}" style="margin-top:2px">Hapus klip</button></div></div>`).join('') || '<p class="muted small">Belum ada klip dari video ini.</p>'}</div></div>`;
  }).join('');
  const byId = id => clips.find(c => c.id === id), vidOf = c => videos.find(x => x.id === c.videoId);
  $$('[data-edit]').forEach(b => b.onclick = () => go('edit', b.dataset.edit));
  $$('[data-play]').forEach(b => b.onclick = () => openExport(byId(b.dataset.play), vidOf(byId(b.dataset.play)), 'play'));
  $$('[data-dl]').forEach(b => b.onclick = () => openExport(byId(b.dataset.dl), vidOf(byId(b.dataset.dl)), 'download'));
  $$('[data-share]').forEach(b => b.onclick = () => openExport(byId(b.dataset.share), vidOf(byId(b.dataset.share)), 'share'));
  $$('[data-copy]').forEach(b => b.onclick = async () => { const c = byId(b.dataset.copy); try { await navigator.clipboard.writeText(caption(c, vidOf(c))); toast('Judul, hashtag & sumber tersalin'); } catch (e) { prompt('Salin caption:', caption(c, vidOf(c))); } });
  $$('[data-del]').forEach(b => b.onclick = async () => { if (confirm('Hapus klip ini?')) { await DB.del('clips', b.dataset.del); delete EXPORTS[b.dataset.del]; viewKlip(); } });
  $$('[data-more]').forEach(b => b.onclick = () => { S.buat = null; go('buat', b.dataset.more); });
  $$('[data-delvid]').forEach(b => b.onclick = async () => {
    if (!confirm('Hapus video sumber beserta semua klip & transkripnya?')) return;
    for (const c of clips.filter(c => c.videoId === b.dataset.delvid)) await DB.del('clips', c.id);
    await DB.del('transcripts', b.dataset.delvid); await DB.del('videos', b.dataset.delvid); viewKlip();
  });
}

// ---------- Ekspor / unduh / bagikan ----------
const EXPORTS = {};
function fileNameOf(c, type) { const base = (c.title || 'klip').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 50) || 'klip'; return `${base}.${type.includes('mp4') ? 'mp4' : 'webm'}`; }
async function openExport(c, vid, mode) {
  const ex = EXPORTS[c.id];
  const fresh = ex && ex.sig === JSON.stringify(snapshot(c));
  const m = modal(`<h3>${esc(c.title)}</h3><p class="sub">${Math.round(c.end - c.start)} detik · ${c.ratio}</p>
    <div id="exBody"></div>`);
  const body = $('#exBody', m);
  const showResult = (blob) => {
    const url = URL.createObjectURL(blob);
    body.innerHTML = `<video src="${url}" controls playsinline ${mode === 'play' ? 'autoplay' : ''}></video>
      <div class="row" style="margin-top:12px"><a class="btn primary grow" href="${url}" download="${esc(fileNameOf(c, blob.type))}">Unduh</a><button class="btn grow" id="exShare">Bagikan</button><button class="btn" id="exClose">Tutup</button></div>
      <p class="small dim" style="margin-top:8px">Format ${blob.type.includes('mp4') ? 'MP4' : 'WebM'} · ${(blob.size / 1048576).toFixed(1)} MB${blob.type.includes('webm') ? ' · browser ini belum bisa merekam MP4; TikTok/IG/YouTube tetap menerima WebM lewat Bagikan atau unggah' : ''}</p>`;
    $('#exClose').onclick = closeModal;
    $('#exShare').onclick = () => shareBlob(c, vid, blob);
    if (mode === 'share') shareBlob(c, vid, blob);
  };
  if (fresh) return showResult(ex.blob);
  body.innerHTML = `<label class="label">Resolusi</label><div class="seg" id="exRes">${[1080, 720, 480].map(r => `<button data-v="${r}" class="${S.settings.res == r ? 'on' : ''}">${r}p</button>`).join('')}</div>
    <label class="label">Frame rate</label><div class="seg" id="exFps">${[30, 60].map(r => `<button data-v="${r}" class="${S.settings.fps == r ? 'on' : ''}">${r} fps</button>`).join('')}</div>
    <div class="notice" style="margin-top:14px">Klip dirender sesuai durasi aslinya (${Math.round(c.end - c.start)} detik). Biarkan layar menyala sampai selesai.</div>
    <div class="row" style="margin-top:14px"><button class="btn" id="exCancel">Batal</button><button class="btn primary grow" id="exGo">Render klip</button></div>`;
  let res = S.settings.res, fps = S.settings.fps;
  $$('#exRes [data-v]').forEach(b => b.onclick = () => { res = +b.dataset.v; $$('#exRes [data-v]').forEach(x => x.classList.toggle('on', x === b)); });
  $$('#exFps [data-v]').forEach(b => b.onclick = () => { fps = +b.dataset.v; $$('#exFps [data-v]').forEach(x => x.classList.toggle('on', x === b)); });
  $('#exCancel').onclick = closeModal;
  $('#exGo').onclick = async () => {
    S.settings.res = res; S.settings.fps = fps; DB.setKV('settings', S.settings);
    const abort = { cancelled: false }; $('#modal').dataset.lock = '1';
    body.innerHTML = `<p class="muted">Merender… <b id="exPct">0%</b></p><div class="bar"><i id="exBar"></i></div><button class="btn danger" id="exStop" style="margin-top:14px">Batalkan</button>`;
    $('#exStop').onclick = () => { abort.cancelled = true; };
    try {
      const blob = await exportClip(c, { res, fps }, p => { const e = $('#exBar'); if (e) { e.style.width = (p * 100) + '%'; $('#exPct').textContent = Math.round(p * 100) + '%'; } }, abort);
      delete $('#modal').dataset.lock;
      if (!blob) return closeModal();
      EXPORTS[c.id] = { blob, sig: JSON.stringify(snapshot(c)) }; showResult(blob);
    } catch (e) { delete $('#modal').dataset.lock; console.error(e); body.innerHTML = `<div class="notice warn">Render gagal: ${esc(e.message)}</div><button class="btn" style="margin-top:10px" onclick="closeModal()">Tutup</button>`; }
  };
}
async function shareBlob(c, vid, blob) {
  const file = new File([blob], fileNameOf(c, blob.type), { type: blob.type });
  const text = caption(c, vid);
  try { await navigator.clipboard.writeText(text); } catch (e) {}
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: c.title, text }); toast('Caption juga sudah tersalin'); } catch (e) {}
  } else toast('Bagikan tidak didukung di sini — tekan Unduh lalu unggah dari aplikasinya');
}

// ---------- Editor ----------
async function viewEdit(id) {
  const c = await DB.get('clips', id); if (!c) return go('klip');
  const vid = await DB.get('videos', c.videoId); const tr = await DB.get('transcripts', c.videoId);
  await loadFonts();
  const E = S.editor = { c, vid, tr, tab: 'judul', dirty: false, selWord: null };
  $('#view').innerHTML = `<div class="editor">
    <div><div class="preview-wrap"><div class="preview"><canvas id="pv"></canvas></div>
      <div class="pv-ctrl"><button class="icon-btn" id="pvPlay"><svg viewBox="0 0 24 24" id="pvIco"><path d="M8 5v14l11-7z" fill="currentColor"/></svg></button><input type="range" id="pvSeek" min="0" max="1000" value="0" class="grow"><span class="time" id="pvTime">0:00 / 0:00</span></div></div></div>
    <div>
      <div class="tabs" id="edTabs">${[['judul', 'Judul'], ['subtitle', 'Subtitle'], ['video', 'Video'], ['grafik', 'Grafik']].map(([k, l]) => `<button data-t="${k}" class="${k === E.tab ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div id="edPanel"></div>
      <hr class="sep">
      <div class="row"><button class="btn" id="edBack">Kembali</button><button class="btn" id="edReset">Kembalikan ke asli</button><button class="btn primary grow" id="edSave">Simpan Versi Edit</button></div>
    </div></div>`;
  const P = E.player = new Player($('#pv'), (ct, d) => {
    $('#pvTime').textContent = `${fmt(ct)} / ${fmt(d)}`; if (!E.seeking) $('#pvSeek').value = Math.round(ct / d * 1000);
    if (E.tab === 'subtitle') $$('.word').forEach(el => el.classList.toggle('cur', +el.dataset.s <= ct + c.start && +el.dataset.e >= ct + c.start));
  });
  await P.load(c);
  $('#pvPlay').onclick = () => { P.toggle(); setTimeout(() => $('#pvIco').innerHTML = P.playing ? '<path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"/>' : '<path d="M8 5v14l11-7z" fill="currentColor"/>', 50); };
  $('#pvSeek').oninput = e => { E.seeking = true; P.seek(e.target.value / 1000 * (c.end - c.start)).then(() => E.seeking = false); };
  $$('#edTabs button').forEach(b => b.onclick = () => { E.tab = b.dataset.t; $$('#edTabs button').forEach(x => x.classList.toggle('on', x === b)); renderPanel(); });
  $('#edBack').onclick = () => go('klip');
  $('#edReset').onclick = async () => { if (!confirm('Kembalikan klip ke versi asli dari AI?')) return; Object.assign(c, clone(c.original), { original: c.original, thumb: c.thumb }); c.edited = false; changed('all'); renderPanel(); };
  $('#edSave').onclick = saveEdit;
  renderPanel();
}
async function saveEdit() {
  const E = S.editor; const c = E.c; c.edited = true;
  const v = await newVideoEl(await videoURL(c.videoId)); c.thumb = await makeThumb(v, c); v.removeAttribute('src'); v.load();
  await DB.put('clips', c); E.dirty = false; toast('Versi edit tersimpan');
}
function changed(kind) {
  const E = S.editor; E.dirty = true; const P = E.player;
  if (kind === 'pages' || kind === 'all') P.rs.pages = buildPages(E.c.words, E.c.sub.style);
  if (kind === 'assets' || kind === 'all') return P.refresh();
  P.draw();
}
function bindField(root, obj, kind) {
  $$('[data-f]', root).forEach(el => {
    const k = el.dataset.f; const ev = el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input';
    el.addEventListener(ev, () => {
      let v = el.type === 'checkbox' ? el.checked : el.type === 'range' || el.type === 'number' ? +el.value : el.value;
      obj[k] = v; changed(el.dataset.kind || kind);
    });
  });
  $$('[data-chip]', root).forEach(el => el.addEventListener('click', () => {
    const k = el.dataset.chip; obj[k] = el.dataset.v; $$(`[data-chip="${k}"]`, root).forEach(x => x.classList.toggle('on', x === el)); changed(el.dataset.kind || kind);
  }));
}
const chips = (key, map, cur, kind) => `<div class="chips">${Object.entries(map).map(([k, n]) => `<button class="chip ${cur === k ? 'on' : ''}" data-chip="${key}" data-v="${k}" ${kind ? `data-kind="${kind}"` : ''}>${n}</button>`).join('')}</div>`;
function renderPanel() {
  const E = S.editor, c = E.c, el = $('#edPanel');
  if (E.tab === 'judul') {
    el.innerHTML = `<div class="card">
      <label class="label" style="margin-top:0">Judul klip (untuk caption)</label><input type="text" id="tTitle" value="${esc(c.title)}">
      <label class="label">Hashtag</label><input type="text" id="tTags" value="${esc((c.hashtags || []).join(' '))}">
      <hr class="sep">
      <div class="switch"><b>Tampilkan judul hook di awal</b><input type="checkbox" data-f="on" ${c.hook.on ? 'checked' : ''}></div>
      <label class="label">Teks judul hook</label><textarea data-f="text">${esc(c.hook.text)}</textarea>
      <label class="label">Gaya judul</label>${chips('style', HOOK_STYLES, c.hook.style)}
      <div class="row"><div class="grow"><label class="label">Durasi tampil: <span id="hDur">${c.hook.dur}</span> dtk</label><input type="range" min="1" max="8" step="0.5" data-f="dur" value="${c.hook.dur}"></div><div><label class="label">Warna</label><input type="color" data-f="color" value="${c.hook.color || '#FACC15'}"></div></div>
      <div class="switch"><span>Sembunyikan subtitle saat judul tampil</span><input type="checkbox" data-f="hideSub" ${c.hook.hideSub ? 'checked' : ''}></div>
      <hr class="sep"><div class="row"><button class="btn sm" id="applyAll">Terapkan gaya ke klip lain dari video ini</button><button class="btn sm" id="asDef">Jadikan gaya default</button></div>
    </div>`;
    bindField(el, c.hook);
    $('[data-f="dur"]', el).addEventListener('input', e => $('#hDur').textContent = e.target.value);
    $('[data-f="dur"]', el).addEventListener('change', () => E.player.seek(0));
    $('#tTitle').oninput = e => { c.title = e.target.value; E.dirty = true; };
    $('#tTags').oninput = e => { c.hashtags = e.target.value.split(/\s+/).filter(Boolean).map(h => h.startsWith('#') ? h : '#' + h); E.dirty = true; };
  } else if (E.tab === 'subtitle') {
    const w = c.words;
    el.innerHTML = `<div class="card">
      <div class="switch" style="padding-top:0"><b>Tampilkan subtitle</b><input type="checkbox" data-f="on" ${c.sub.on !== false ? 'checked' : ''}></div>
      <label class="label">Gaya subtitle</label><div class="style-grid" id="edSubGrid"></div>
      <div class="row"><div><label class="label">Warna teks</label><input type="color" data-f="color" value="${c.sub.color || SUB_STYLES[c.sub.style].fill}"></div>
        <div><label class="label">Warna sorot</label><input type="color" data-f="hi" value="${c.sub.hi || SUB_STYLES[c.sub.style].hi}"></div>
        <div class="grow"><label class="label">Huruf</label><select data-f="caseMode"><option value="auto">Ikuti gaya</option><option value="upper">KAPITAL</option><option value="lower">kecil</option><option value="normal">Normal</option></select></div></div>
      <label class="label">Ukuran</label><input type="range" min="0.6" max="1.6" step="0.05" data-f="size" value="${c.sub.size || 1}">
      <label class="label">Posisi (atas ↔ bawah)</label><input type="range" min="0.12" max="0.92" step="0.01" data-f="pos" value="${c.sub.pos ?? 0.72}">
      <hr class="sep">
      <b>Koreksi kata</b><p class="small muted" style="margin:2px 0 8px">Ketuk kata untuk memperbaiki, menyembunyikan, atau menyensor. Timing tetap sama.</p>
      <div class="words" id="words">${w.map((x, i) => `<span class="word ${x.off ? 'off' : ''} ${x.cen ? 'cen' : ''} ${x.orig ? 'ed' : ''}" data-i="${i}" data-s="${x.s}" data-e="${x.e}">${esc(x.w)}</span>`).join('')}</div>
      <div id="wordPanel"></div>
      <hr class="sep"><div class="row"><button class="btn sm" id="applyAll">Terapkan gaya ke klip lain dari video ini</button><button class="btn sm" id="asDef">Jadikan gaya default</button></div>
    </div>`;
    $('[data-f="caseMode"]', el).value = c.sub.caseMode || 'auto';
    bindField(el, c.sub, 'pages');
    styleGrid($('#edSubGrid'), c.sub.style, k => { c.sub.style = k; c.sub.color = null; c.sub.hi = null; $('[data-f="color"]', el).value = SUB_STYLES[k].fill; $('[data-f="hi"]', el).value = SUB_STYLES[k].hi; changed('pages'); });
    $$('.word', el).forEach(s => s.onclick = () => wordPanel(+s.dataset.i));
  } else if (E.tab === 'video') {
    const g = c.game;
    el.innerHTML = `<div class="card"><b>Ubah momen</b><p class="small muted" style="margin:2px 0 6px">Geser awal/akhir klip di video sumber (${fmt(E.vid.duration)}).</p>
      <div class="row"><div class="grow"><label class="label">Mulai (detik)</label><div class="row"><button class="btn sm" data-nudge="start" data-d="-5">-5</button><button class="btn sm" data-nudge="start" data-d="-1">-1</button><input type="number" step="0.1" id="mS" value="${c.start}" style="flex:1;min-width:70px"><button class="btn sm" data-nudge="start" data-d="1">+1</button><button class="btn sm" data-nudge="start" data-d="5">+5</button></div></div></div>
      <div class="row"><div class="grow"><label class="label">Selesai (detik)</label><div class="row"><button class="btn sm" data-nudge="end" data-d="-5">-5</button><button class="btn sm" data-nudge="end" data-d="-1">-1</button><input type="number" step="0.1" id="mE" value="${c.end}" style="flex:1;min-width:70px"><button class="btn sm" data-nudge="end" data-d="1">+1</button><button class="btn sm" data-nudge="end" data-d="5">+5</button></div></div></div>
      <button class="btn sm" id="mApply" style="margin-top:10px">Terapkan momen</button> <span class="small muted" id="mInfo">Durasi ${Math.round(c.end - c.start)} dtk</span>
      <label class="label">Layout</label>
      <div class="layout-grid">${Object.entries(LAYOUTS).map(([k, l]) => `<button class="layout-tile ${c.layout === k ? 'on' : ''}" data-lay="${k}"><div class="lt ${k}"></div>${l}</button>`).join('')}</div>
      <label class="label">Rasio</label>${chips('ratio', Object.fromEntries(Object.keys(RATIOS).map(r => [r, r])), c.ratio, 'ratio')}
      <div id="layCtl"></div>
    </div>
    <div class="card"><div class="switch" style="padding-top:0"><b>Watermark sendiri</b><input type="checkbox" data-f="on" data-grp="wm" ${c.wm.on ? 'checked' : ''}></div>
      <div id="wmBox"></div></div>
    <div class="card"><b>Musik latar</b><p class="small muted" style="margin:2px 0 8px">Pakai lagu/backsound milikmu (MP3/M4A). Pastikan kamu berhak memakainya.</p><div id="muBox"></div></div>
    <div class="card"><div class="switch" style="padding-top:0"><b>Kartu ajakan di akhir</b><input type="checkbox" data-f="on" data-grp="cta" ${c.cta.on ? 'checked' : ''}></div><div id="ctaBox"></div></div>`;
    // momen
    $$('[data-nudge]', el).forEach(b => b.onclick = () => { const inp = b.dataset.nudge === 'start' ? $('#mS') : $('#mE'); inp.value = Math.max(0, Math.min(E.vid.duration, +inp.value + +b.dataset.d)).toFixed(1); $('#mInfo').textContent = `Durasi ${Math.round($('#mE').value - $('#mS').value)} dtk`; });
    $('#mApply').onclick = () => applyMoment(+$('#mS').value, +$('#mE').value);
    $$('[data-lay]', el).forEach(b => b.onclick = () => { c.layout = b.dataset.lay; $$('[data-lay]', el).forEach(x => x.classList.toggle('on', x === b)); layCtl(); changed(); });
    $$('[data-chip="ratio"]', el).forEach(b => b.onclick = async () => { c.ratio = b.dataset.v; $$('[data-chip="ratio"]', el).forEach(x => x.classList.toggle('on', x === b)); E.dirty = true; await E.player.load(c); });
    function layCtl() {
      const box = $('#layCtl'); const L = c.layout;
      let h = `<label class="label">Zoom: <span id="zv">${(c.zoom || 1).toFixed(2)}×</span></label><input type="range" min="1" max="2" step="0.05" id="zoom" value="${c.zoom || 1}">`;
      if (L === 'focus') h = `<label class="label">Pelacakan</label><div class="seg" id="fm"><button data-v="auto" class="${c.focusMode !== 'manual' ? 'on' : ''}">Ikuti wajah (auto)</button><button data-v="manual" class="${c.focusMode === 'manual' ? 'on' : ''}">Manual</button></div>
        <div id="mx" class="${c.focusMode === 'manual' ? '' : 'hidden'}"><label class="label">Posisi horizontal</label><input type="range" min="0" max="1" step="0.01" id="manX" value="${c.manualX ?? 0.5}"></div>${c.track && c.track.length ? '' : '<p class="small muted">Wajah tidak terlacak di klip ini; pakai posisi manual.</p>'}<button class="btn sm" id="retrack" style="margin-top:10px">Lacak wajah ulang</button>` + h;
      if (L === 'split') h = `<label class="label">Orang atas (posisi horizontal)</label><input type="range" min="0" max="1" step="0.01" id="spA" value="${c.split.a}"><label class="label">Orang bawah</label><input type="range" min="0" max="1" step="0.01" id="spB" value="${c.split.b}">` + h;
      if (L === 'game') h = `<label class="label">Atur Layout — kotak facecam (x / y / lebar / tinggi)</label>
        ${['x', 'y', 'w', 'h'].map(k => `<input type="range" min="${k === 'w' || k === 'h' ? 0.1 : 0}" max="${k === 'w' || k === 'h' ? 1 : 0.9}" step="0.01" data-cam="${k}" value="${g.cam[k]}">`).join('')}
        <label class="label">Tinggi area facecam</label><input type="range" min="0.2" max="0.6" step="0.01" id="gSplit" value="${g.split || 0.38}">
        <label class="label">Posisi game (horizontal)</label><input type="range" min="0" max="1" step="0.01" id="gx" value="${g.gx}">
        <div class="switch"><span>Tampilkan game utuh</span><input type="checkbox" id="gFull" ${g.full ? 'checked' : ''}></div>` + h;
      if (L === 'fit') h = '<p class="small muted">Video ditampilkan utuh dengan latar blur.</p>';
      box.innerHTML = h;
      const on = (id, fn) => { const x = $('#' + id); if (x) x.oninput = x.onchange = e => { fn(e.target); changed(); }; };
      on('zoom', t => { c.zoom = +t.value; $('#zv').textContent = (+t.value).toFixed(2) + '×'; });
      on('manX', t => c.manualX = +t.value); on('spA', t => c.split.a = +t.value); on('spB', t => c.split.b = +t.value);
      on('gSplit', t => g.split = +t.value); on('gx', t => g.gx = +t.value); on('gFull', t => g.full = t.checked);
      $$('[data-cam]', box).forEach(r => r.oninput = () => { g.cam[r.dataset.cam] = +r.value; changed(); });
      $$('#fm [data-v]', box).forEach(b => b.onclick = () => { c.focusMode = b.dataset.v; $$('#fm [data-v]').forEach(x => x.classList.toggle('on', x === b)); $('#mx').classList.toggle('hidden', c.focusMode !== 'manual'); changed(); });
      if ($('#retrack')) $('#retrack').onclick = retrack;
    }
    layCtl();
    // watermark
    const wmBox = () => {
      const w = c.wm; $('#wmBox').innerHTML = `<div class="seg" style="margin-top:6px"><button data-chip="type" data-v="text" class="${w.type !== 'image' ? 'on' : ''}">Teks</button><button data-chip="type" data-v="image" class="${w.type === 'image' ? 'on' : ''}">Logo</button></div>
        ${w.type === 'image' ? `<label class="label">Logo (PNG transparan disarankan)</label><input type="file" accept="image/*" id="wmFile">` : `<label class="label">Teks watermark</label><input type="text" data-f="text" value="${esc(w.text)}">`}
        <label class="label">Posisi</label>${chips('pos', { tl: 'Kiri atas', tc: 'Tengah atas', tr: 'Kanan atas', bl: 'Kiri bawah', br: 'Kanan bawah', c: 'Tengah' }, w.pos)}
        <label class="label">Transparansi</label><input type="range" min="0.1" max="1" step="0.05" data-f="opacity" value="${w.opacity}">
        <label class="label">Ukuran</label><input type="range" min="0.4" max="3" step="0.05" data-f="size" value="${w.size}">`;
      bindField($('#wmBox'), w, 'assets');
      $$('[data-chip="type"]', $('#wmBox')).forEach(b => b.addEventListener('click', wmBox));
      if ($('#wmFile')) $('#wmFile').onchange = async e => { const f = e.target.files[0]; if (!f) return; const id = uid(); await DB.put('assets', { id, blob: f, name: f.name }); w.assetId = id; w.on = true; $('[data-grp="wm"]').checked = true; changed('assets'); };
    };
    wmBox();
    $('[data-grp="wm"]').onchange = e => { c.wm.on = e.target.checked; changed('assets'); };
    // musik
    const muBox = () => {
      const m = c.music; $('#muBox').innerHTML = m ? `<div class="ov-item"><span class="grow">🎵 ${esc(m.name)}</span><button class="btn sm danger" id="muDel">Hapus</button></div><label class="label">Volume musik</label><input type="range" min="0" max="1" step="0.05" id="muVol" value="${m.vol ?? 0.25}">` : `<input type="file" accept="audio/*" id="muFile">`;
      if ($('#muFile')) $('#muFile').onchange = async e => { const f = e.target.files[0]; if (!f) return; const id = uid(); await DB.put('assets', { id, blob: f, name: f.name }); c.music = { assetId: id, name: f.name, vol: 0.25 }; await changed('assets'); muBox(); };
      if ($('#muDel')) $('#muDel').onclick = async () => { c.music = null; E.player.music && E.player.music.pause(); E.player.musicId = null; await changed('assets'); muBox(); };
      if ($('#muVol')) $('#muVol').oninput = e => { c.music.vol = +e.target.value; if (E.player.music) E.player.music.volume = c.music.vol; E.dirty = true; };
    };
    muBox();
    // CTA
    $('#ctaBox').innerHTML = `<label class="label">Teks ajakan (sepanjang apa pun tidak akan terpotong)</label><textarea data-f="text">${esc(c.cta.text)}</textarea>
      <label class="label">Teks kecil (opsional)</label><input type="text" data-f="sub" value="${esc(c.cta.sub)}" placeholder="mis. Link di bio">
      <label class="label">Gaya</label>${chips('style', CTA_STYLES, c.cta.style)}
      <div class="row"><div class="grow"><label class="label">Durasi di akhir: <span id="cDur">${c.cta.dur}</span> dtk</label><input type="range" min="1" max="8" step="0.5" data-f="dur" value="${c.cta.dur}"></div><div><label class="label">Warna</label><input type="color" data-f="color" value="${c.cta.color || '#FACC15'}"></div></div>
      <button class="btn sm" id="ctaPrev" style="margin-top:10px">Lihat bagian akhir</button>`;
    bindField($('#ctaBox'), c.cta);
    $('[data-grp="cta"]').onchange = e => { c.cta.on = e.target.checked; changed(); };
    $('[data-f="dur"]', $('#ctaBox')).addEventListener('input', e => $('#cDur').textContent = e.target.value);
    $('#ctaPrev').onclick = () => E.player.seek(Math.max(0, c.end - c.start - c.cta.dur - 0.5)).then(() => E.player.play());
  } else if (E.tab === 'grafik') {
    const EMO = ['😂', '🤣', '😱', '🔥', '😭', '😡', '🤯', '👀', '💯', '❤️', '👏', '🙏', '😎', '🤔', '⚡', '💥', '✅', '❌', '⬇️', '👉'];
    el.innerHTML = `<div class="card"><b>Grafik & efek</b><p class="small muted" style="margin:2px 0 10px">Ditambahkan di posisi waktu pratinjau saat ini.</p>
      <label class="label">Emoji</label><div class="chips">${EMO.map(e => `<button class="chip" data-emo="${e}" style="font-size:20px;padding:4px 10px">${e}</button>`).join('')}</div>
      <div class="row" style="margin-top:12px"><button class="btn sm" id="addTxt">+ Teks / label</button><button class="btn sm" id="addZoom">+ Efek zoom</button></div>
      <div id="ovList"></div></div>`;
    const cur = () => Math.max(0, E.player.v.currentTime - c.start);
    const add = o => { c.overlays.push({ id: uid(), from: +cur().toFixed(1), to: +Math.min(c.end - c.start, cur() + 2).toFixed(1), x: 0.5, y: 0.3, size: 1, ...o }); changed(); ovList(); };
    $$('[data-emo]', el).forEach(b => b.onclick = () => add({ kind: 'emoji', content: b.dataset.emo }));
    $('#addTxt').onclick = () => add({ kind: 'text', content: 'TEKS', color: '#FACC15' });
    $('#addZoom').onclick = () => add({ kind: 'zoom', amount: 0.25, to: +Math.min(c.end - c.start, cur() + 1.5).toFixed(1) });
    ovList();
  }
  const ap = $('#applyAll'), df = $('#asDef');
  if (ap) ap.onclick = applyToSiblings;
  if (df) df.onclick = async () => { S.style.sub = { ...c.sub }; S.style.hook = { ...c.hook, text: undefined }; await DB.setKV('style', S.style); toast('Disimpan sebagai gaya default Buat Klip'); };
}
function ovList() {
  const E = S.editor, c = E.c, box = $('#ovList'); if (!box) return;
  const D = c.end - c.start;
  box.innerHTML = c.overlays.map(o => `<div class="ov-item" style="flex-direction:column;align-items:stretch" data-id="${o.id}">
    <div class="row"><b class="grow">${o.kind === 'zoom' ? '🔍 Zoom' : o.kind === 'emoji' ? o.content : '🅣 Teks'}</b><button class="btn sm" data-jump>Putar</button><button class="btn sm danger" data-rm>Hapus</button></div>
    ${o.kind === 'text' ? `<input type="text" data-k="content" value="${esc(o.content)}">` : ''}
    <div class="row small"><span>Dari</span><input type="number" step="0.1" min="0" max="${D}" data-k="from" value="${o.from}" style="width:80px"><span>sampai</span><input type="number" step="0.1" min="0" max="${D}" data-k="to" value="${o.to}" style="width:80px"><span>dtk</span></div>
    ${o.kind === 'zoom' ? `<label class="small muted">Kekuatan zoom</label><input type="range" min="0.05" max="0.8" step="0.05" data-k="amount" value="${o.amount}">` :
      `<label class="small muted">Posisi X / Y / ukuran</label><input type="range" min="0.05" max="0.95" step="0.01" data-k="x" value="${o.x}"><input type="range" min="0.05" max="0.95" step="0.01" data-k="y" value="${o.y}"><input type="range" min="0.3" max="3" step="0.05" data-k="size" value="${o.size}">`}
    </div>`).join('') || '<p class="small dim" style="margin-top:12px">Belum ada grafik.</p>';
  $$('.ov-item', box).forEach(row => {
    const o = c.overlays.find(x => x.id === row.dataset.id);
    $$('[data-k]', row).forEach(inp => inp.oninput = () => { o[inp.dataset.k] = inp.type === 'text' ? inp.value : +inp.value; changed(); });
    $('[data-rm]', row).onclick = () => { c.overlays = c.overlays.filter(x => x !== o); changed(); ovList(); };
    $('[data-jump]', row).onclick = () => E.player.seek(Math.max(0, o.from - 0.3)).then(() => E.player.play());
  });
}
function wordPanel(i) {
  const E = S.editor, c = E.c, w = c.words[i];
  E.player.seek(Math.max(0, w.s - c.start - 0.2));
  $('#wordPanel').innerHTML = `<div class="word-panel"><b>Koreksi Kata</b> <span class="small muted">${fmt(w.s - c.start)}${w.orig ? ` · kata asli: <b>${esc(w.orig)}</b>` : ''}</span>
    <input type="text" id="wTxt" value="${esc(w.w)}" style="margin-top:8px">
    <div class="row" style="margin-top:8px"><button class="btn sm" id="wOk">Simpan kata</button><button class="btn sm" id="wOff">${w.off ? 'Tampilkan' : 'Nonaktifkan'}</button><button class="btn sm" id="wCen">${w.cen ? 'Batal sensor' : 'Sensor'}</button><button class="btn sm" id="wReset">Reset</button></div>
    <p class="small dim" style="margin:8px 0 0">Nonaktifkan hanya menyembunyikan teks. Sensor membisukan suaranya (bunyi bip saat ekspor) dan mengganti teksnya dengan bintang.</p></div>`;
  const upd = () => { const s = $(`.word[data-i="${i}"]`); s.textContent = w.w; s.className = `word ${w.off ? 'off' : ''} ${w.cen ? 'cen' : ''} ${w.orig ? 'ed' : ''}`; changed('pages'); wordPanel(i); };
  $('#wOk').onclick = () => { const v = $('#wTxt').value.trim(); if (!v) return; if (v !== w.w) { if (!w.orig) w.orig = w.w; w.w = v; } upd(); };
  $('#wTxt').onkeydown = e => { if (e.key === 'Enter') $('#wOk').click(); };
  $('#wOff').onclick = () => { w.off = !w.off; upd(); };
  $('#wCen').onclick = () => { w.cen = !w.cen; upd(); };
  $('#wReset').onclick = () => { if (w.orig) w.w = w.orig; delete w.orig; w.off = false; w.cen = false; upd(); };
}
async function applyMoment(s, e) {
  const E = S.editor, c = E.c;
  if (!(e > s + 2)) return toast('Akhir harus lebih besar dari awal');
  if (e - s > 180) return toast('Maksimal 3 menit per klip');
  s = Math.max(0, s); e = Math.min(E.vid.duration, e);
  const edits = {}; c.words.forEach(w => { if (w.orig || w.off || w.cen) edits[w.s] = w; });
  c.words = (E.tr ? E.tr.words : []).filter(w => w.s >= s - 0.01 && w.e <= e + 0.3).map(w => edits[w.s] ? { ...edits[w.s] } : { ...w });
  const outside = !c.track.length || s < c.track[0].t - 1 || e > c.track[c.track.length - 1].t + 1;
  c.start = +s.toFixed(2); c.end = +e.toFixed(2);
  c.overlays.forEach(o => { o.from = Math.min(o.from, e - s); o.to = Math.min(o.to, e - s); });
  changed('pages'); await E.player.seek(0); renderPanel();
  if (outside && c.layout !== 'fit') retrack();
}
async function retrack() {
  const E = S.editor, c = E.c; toast('Melacak wajah…', 8000);
  const v = await newVideoEl(await videoURL(c.videoId));
  const fa = await analyzeFaces(v, c.start, c.end); v.removeAttribute('src'); v.load();
  if (fa) { c.track = fa.track; c.split = fa.split; if (fa.cam) c.game.cam = fa.cam; changed(); toast('Pelacakan wajah diperbarui'); } else toast('Pelacak wajah tidak tersedia (perlu internet sekali)');
  await E.player.seek(0);
}
async function applyToSiblings() {
  const E = S.editor, c = E.c;
  const sibs = (await DB.all('clips')).filter(x => x.videoId === c.videoId && x.id !== c.id);
  if (!sibs.length) return toast('Tidak ada klip lain dari video ini');
  if (!confirm(`Terapkan gaya judul, subtitle, watermark & kartu ajakan ke ${sibs.length} klip lain?`)) return;
  for (const x of sibs) { x.sub = { ...c.sub }; x.hook = { ...c.hook, text: x.hook.text }; x.wm = { ...c.wm }; x.cta = { ...c.cta }; x.edited = true; await DB.put('clips', x); delete EXPORTS[x.id]; }
  toast(`Diterapkan ke ${sibs.length} klip`);
}

// ---------- Gaya default ----------
async function viewGaya() {
  const st = S.style; await loadFonts();
  $('#view').innerHTML = `<div class="card"><div class="h2">Gaya default</div><p class="sub">Dipakai otomatis setiap kali membuat klip baru. Bisa diubah per klip di editor.</p>
    <label class="label">Gaya subtitle</label><div class="style-grid" id="gSub"></div>
    <div class="row"><div><label class="label">Warna teks</label><input type="color" id="gCol" value="${st.sub.color || SUB_STYLES[st.sub.style].fill}"></div><div><label class="label">Warna sorot</label><input type="color" id="gHi" value="${st.sub.hi || SUB_STYLES[st.sub.style].hi}"></div><div class="grow"><label class="label">Posisi</label><input type="range" min="0.12" max="0.92" step="0.01" id="gPos" value="${st.sub.pos}"></div></div>
    <hr class="sep"><div class="switch"><b>Judul hook aktif</b><input type="checkbox" id="gHook" ${st.hook.on ? 'checked' : ''}></div>
    <div class="chips" id="gHookSt">${Object.entries(HOOK_STYLES).map(([k, n]) => `<button class="chip ${st.hook.style === k ? 'on' : ''}" data-v="${k}">${n}</button>`).join('')}</div>
    <hr class="sep"><div class="switch"><b>Watermark sendiri</b><input type="checkbox" id="gWm" ${st.wm.on ? 'checked' : ''}></div>
    <input type="text" id="gWmT" value="${esc(st.wm.text)}" placeholder="@akunmu">
    <div style="margin-top:8px">${Object.entries({ tl: 'Kiri atas', tr: 'Kanan atas', bl: 'Kiri bawah', br: 'Kanan bawah' }).map(([k, n]) => `<button class="chip ${st.wm.pos === k ? 'on' : ''}" data-wp="${k}">${n}</button>`).join(' ')}</div>
    <hr class="sep"><div class="switch"><b>Kartu ajakan di akhir</b><input type="checkbox" id="gCta" ${st.cta.on ? 'checked' : ''}></div>
    <textarea id="gCtaT">${esc(st.cta.text)}</textarea>
    <button class="btn primary block" id="gSave" style="margin-top:16px">Simpan gaya default</button></div>`;
  let subK = st.sub.style;
  styleGrid($('#gSub'), subK, k => { subK = k; $('#gCol').value = SUB_STYLES[k].fill; $('#gHi').value = SUB_STYLES[k].hi; });
  let hookK = st.hook.style, wp = st.wm.pos;
  $$('#gHookSt [data-v]').forEach(b => b.onclick = () => { hookK = b.dataset.v; $$('#gHookSt [data-v]').forEach(x => x.classList.toggle('on', x === b)); });
  $$('[data-wp]').forEach(b => b.onclick = () => { wp = b.dataset.wp; $$('[data-wp]').forEach(x => x.classList.toggle('on', x === b)); });
  $('#gSave').onclick = async () => {
    st.sub = { ...st.sub, style: subK, color: $('#gCol').value, hi: $('#gHi').value, pos: +$('#gPos').value };
    st.hook = { ...st.hook, on: $('#gHook').checked, style: hookK };
    st.wm = { ...st.wm, on: $('#gWm').checked, text: $('#gWmT').value, pos: wp, type: 'text' };
    st.cta = { ...st.cta, on: $('#gCta').checked, text: $('#gCtaT').value };
    await DB.setKV('style', st); if (S.buat) { S.buat.subStyle = subK; S.buat.hookStyle = hookK; S.buat.hookOn = st.hook.on; } toast('Gaya default tersimpan');
  };
}

// ---------- Pengaturan ----------
async function viewPengaturan() {
  const s = S.settings;
  let usage = ''; try { const e = await navigator.storage.estimate(); usage = `${(e.usage / 1048576).toFixed(0)} MB dipakai dari ±${(e.quota / 1073741824).toFixed(1)} GB`; } catch (e) {}
  $('#view').innerHTML = `<div class="card"><div class="h2">Pengaturan</div>
    <label class="label">Model transkripsi (Whisper, berjalan di perangkat)</label>
    <select id="sModel"><option value="onnx-community/whisper-base_timestamped">Base — akurat (±80 MB, disarankan)</option><option value="onnx-community/whisper-tiny_timestamped">Tiny — lebih cepat, kurang akurat (±40 MB)</option></select>
    <label class="label">Prosesor</label><select id="sDev"><option value="auto">Otomatis (GPU bila ada)</option><option value="webgpu">GPU (WebGPU)</option><option value="wasm">CPU</option></select>
    <label class="label">Bahasa default</label><select id="sLang"><option value="indonesian">Indonesia</option><option value="english">Inggris</option><option value="javanese">Jawa</option><option value="auto">Deteksi otomatis</option></select>
    <hr class="sep"><b>Gemini (opsional)</b><p class="small muted" style="margin:2px 0 6px">Isi API key Google AI Studio agar pemilihan momen & judul hook lebih pintar. Hanya teks transkrip yang dikirim. Kosongkan untuk 100% offline.</p>
    <input type="password" id="sKey" placeholder="API key Gemini" value="${esc(s.geminiKey)}">
    <label class="label">Model Gemini</label><input type="text" id="sGM" value="${esc(s.geminiModel)}">
    <button class="btn primary block" id="sSave" style="margin-top:14px">Simpan</button></div>
  <div class="card"><b>Aplikasi</b><div class="kv" style="margin-top:8px"><span class="muted">Versi</span><span>v${APP_VERSION}</span><span class="muted">Penyimpanan</span><span>${usage || '-'}</span></div>
    <div class="row" style="margin-top:12px"><button class="btn" id="sUpd">Cek pembaruan</button><button class="btn danger" id="sWipe">Hapus semua data</button></div></div>`;
  $('#sModel').value = s.model; $('#sDev').value = s.device; $('#sLang').value = s.lang;
  $('#sSave').onclick = async () => { Object.assign(s, { model: $('#sModel').value, device: $('#sDev').value, lang: $('#sLang').value, geminiKey: $('#sKey').value.trim(), geminiModel: $('#sGM').value.trim() || 'gemini-2.5-flash' }); await DB.setKV('settings', s); S.buat = null; toast('Tersimpan'); };
  $('#sUpd').onclick = () => checkUpdate(true);
  $('#sWipe').onclick = async () => { if (!confirm('Hapus semua video, klip, transkrip & pengaturan?')) return; indexedDB.deleteDatabase('clip-editor'); location.reload(); };
}

// ---------- Bantuan ----------
function viewBantuan() {
  $('#view').innerHTML = `<div class="card help"><div class="h2">Bantuan</div>
  <h3>Cara pakai</h3><ol><li>Buka <b>Buat Klip</b>, unggah video (MP4 paling lancar).</li><li>Pilih jumlah klip, durasi, layout, gaya subtitle & judul hook.</li><li>Tekan <b>Buat klip</b>. Pertama kali, model AI diunduh sekali (±80 MB) lalu bisa offline.</li><li>Di <b>Klip Saya</b>: cek hasil, <b>Edit</b>, lalu <b>Unduh</b> atau <b>Bagikan</b> ke TikTok/Reels/Shorts.</li></ol>
  <h3>Layout</h3><p><b>Fokus Wajah</b> mengikuti wajah pembicara. <b>Split</b> untuk dua orang (atas-bawah). <b>Gameplay</b> untuk game + facecam. <b>Penuh</b> menampilkan video utuh dengan latar blur. <b>Otomatis</b> memilih per klip.</p>
  <h3>Yang bisa diedit</h3><ul><li>Judul: teks, gaya (8 gaya), warna, durasi, sembunyikan subtitle saat judul tampil.</li><li>Subtitle: 14 gaya, warna, ukuran, posisi, koreksi kata, nonaktifkan & sensor kata.</li><li>Video: ubah momen, layout, rasio, zoom, watermark sendiri (teks/logo), musik latar, kartu ajakan di akhir.</li><li>Grafik: emoji, label teks, efek zoom.</li></ul><p>Tidak ada batas edit, tidak ada kredit, dan tidak ada watermark paksa. Klip disimpan di perangkat sampai kamu hapus.</p>
  <h3>Tips kecepatan</h3><ul><li>Isi <b>bagian video yang dianalisis</b> (mis. menit 10–30) agar transkripsi lebih cepat.</li><li>Punya file subtitle (.srt/.vtt)? Unggah agar transkripsi dilewati.</li><li>Model <b>Tiny</b> di Pengaturan lebih cepat untuk HP kelas menengah.</li><li>Saat transkripsi & render, biarkan layar menyala.</li></ul>
  <h3>Etika ngeklip</h3><p>Pakai video milik sendiri, materi campaign, atau kreator yang membuka klip. Cantumkan sumber (isi kolom Sumber saat membuat klip — ikut tersalin di caption). Kalau kreator minta dihapus, hapus.</p></div>`;
}

// ---------- PWA: service worker & update ----------
let swReg = null;
async function checkUpdate(manual) {
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' }); const j = await r.json();
    if (j.version !== APP_VERSION) { $('#updateBar').classList.remove('hidden'); $('#updateBar').firstChild.textContent = `Versi baru v${j.version} tersedia. `; if (swReg) swReg.update(); }
    else if (manual) toast('Sudah versi terbaru (v' + APP_VERSION + ')');
  } catch (e) { if (manual) toast('Tidak bisa cek pembaruan (offline?)'); }
}
$('#btnUpdate').onclick = async () => {
  if (swReg && swReg.waiting) swReg.waiting.postMessage('skipWaiting');
  else { if (swReg) await swReg.update().catch(() => {}); const ks = await caches.keys(); await Promise.all(ks.filter(k => k.startsWith('ce-shell')).map(k => caches.delete(k))); location.reload(); }
};
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then(reg => {
    swReg = reg;
    reg.addEventListener('updatefound', () => { const nw = reg.installing; nw && nw.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) $('#updateBar').classList.remove('hidden'); }); });
  });
  let reloaded = false; navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
}
function netBadge() { const b = $('#netBadge'); b.textContent = navigator.onLine ? 'Online' : 'Offline'; b.classList.toggle('off', !navigator.onLine); }
addEventListener('online', netBadge); addEventListener('offline', netBadge);
window.addEventListener('beforeunload', e => { if ((S.job && S.job.running) || (S.editor && S.editor.dirty)) { e.preventDefault(); e.returnValue = ''; } });

(async function init() {
  $('#verLabel').textContent = 'v' + APP_VERSION; netBadge();
  S.settings = { ...DEF_SETTINGS, ...(await DB.getKV('settings', {})) };
  const st = await DB.getKV('style', null); if (st) S.style = { sub: { ...DEF_STYLE.sub, ...st.sub }, hook: { ...DEF_STYLE.hook, ...st.hook }, wm: { ...DEF_STYLE.wm, ...st.wm }, cta: { ...DEF_STYLE.cta, ...st.cta } };
  const p = new URLSearchParams(location.search).get('v');
  go(p && TITLES[p] ? p : 'buat');
  setTimeout(() => checkUpdate(false), 3000);
})();
