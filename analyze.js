// Analisis: ekstrak audio, transkripsi, AI pilih momen, face tracking
const SR = 16000;

// ---------- Ekstrak audio 16 kHz mono (hemat memori, streaming) ----------
class Resampler {
  constructor(inRate) { this.r = inRate / SR; this.buf = new Float32Array(0); this.pos = 0; }
  push(x) {
    const b = new Float32Array(this.buf.length + x.length); b.set(this.buf); b.set(x, this.buf.length);
    const out = []; let p = this.pos; const r = this.r;
    while (p + r < b.length) {
      const i0 = Math.floor(p), i1 = Math.max(i0 + 1, Math.floor(p + r)); let s = 0;
      for (let i = i0; i < i1; i++) s += b[i];
      out.push(s / (i1 - i0)); p += r;
    }
    const drop = Math.floor(p); this.buf = b.slice(drop); this.pos = p - drop;
    return out;
  }
}
async function extractAudio(file, durationHint, onProgress) {
  if (window.AudioDecoder && window.MP4Box && /mp4|mov|quicktime|m4a|3gp/i.test(file.type + file.name)) {
    try { return await extractMp4(file, durationHint, onProgress); } catch (e) { console.warn('mp4box gagal, coba cara lain', e); }
  }
  if (file.size > 450 * 1024 * 1024) throw new Error('Format video ini terlalu besar untuk diproses di browser. Gunakan file MP4, atau unggah subtitle (.srt).');
  onProgress && onProgress(0.1);
  const ac = new (window.AudioContext || window.webkitAudioContext)();
  const ab = await ac.decodeAudioData(await file.arrayBuffer()); ac.close();
  const off = new OfflineAudioContext(1, Math.ceil(ab.duration * SR), SR);
  const s = off.createBufferSource(); s.buffer = ab; s.connect(off.destination); s.start();
  const r = await off.startRendering(); const f = r.getChannelData(0);
  const pcm = new Int16Array(f.length); for (let i = 0; i < f.length; i++) pcm[i] = Math.max(-1, Math.min(1, f[i])) * 32767;
  onProgress && onProgress(1);
  return { pcm, duration: ab.duration };
}
function extractMp4(file, durationHint, onProgress) {
  return new Promise((resolve, reject) => {
    const mp4 = MP4Box.createFile(); let dec = null, rs = null, pcm = null, n = 0, total = 0, failed = false, flushing = false;
    const fail = e => { if (!failed) { failed = true; reject(e); } };
    const push = vals => {
      if (n + vals.length > pcm.length) { const np = new Int16Array(Math.ceil((n + vals.length) * 1.2)); np.set(pcm.subarray(0, n)); pcm = np; }
      for (let i = 0; i < vals.length; i++) { const v = vals[i]; pcm[n++] = v > 1 ? 32767 : v < -1 ? -32767 : v * 32767; }
    };
    mp4.onError = fail;
    mp4.onReady = info => {
      const at = info.audioTracks && info.audioTracks[0]; if (!at) return fail(new Error('Video tidak punya audio'));
      const dur = info.duration / info.timescale || durationHint; total = dur;
      pcm = new Int16Array(Math.ceil(dur * SR) + SR);
      const trak = mp4.getTrackById(at.id); let desc;
      for (const en of trak.mdia.minf.stbl.stsd.entries) {
        if (en.esds) { try { desc = en.esds.esd.descs[0].descs[0].data; } catch (e) {} }
      }
      rs = new Resampler(at.audio.sample_rate);
      dec = new AudioDecoder({
        output: ad => {
          const ch = ad.numberOfChannels, len = ad.numberOfFrames; const mono = new Float32Array(len);
          for (let c = 0; c < ch; c++) { const tmp = new Float32Array(len); ad.copyTo(tmp, { planeIndex: c, format: 'f32-planar' }); for (let i = 0; i < len; i++) mono[i] += tmp[i] / ch; }
          ad.close(); push(rs.push(mono));
        },
        error: fail,
      });
      const cfg = { codec: at.codec.startsWith('mp4a') ? at.codec : at.codec, sampleRate: at.audio.sample_rate, numberOfChannels: at.audio.channel_count };
      if (desc) cfg.description = desc;
      try { dec.configure(cfg); } catch (e) { return fail(e); }
      mp4.setExtractionOptions(at.id, null, { nbSamples: 400 }); mp4.start();
    };
    mp4.onSamples = (id, user, samples) => {
      for (const s of samples) {
        if (failed) return;
        try { dec.decode(new EncodedAudioChunk({ type: 'key', timestamp: s.cts * 1e6 / s.timescale, duration: s.duration * 1e6 / s.timescale, data: s.data })); } catch (e) { return fail(e); }
      }
      mp4.releaseUsedSamples(id, samples[samples.length - 1].number + 1);
      if (total) onProgress && onProgress(Math.min(0.99, samples[samples.length - 1].cts / samples[samples.length - 1].timescale / total));
    };
    (async () => {
      const CH = 4 * 1024 * 1024; let off = 0;
      try {
        while (off < file.size && !failed) {
          const buf = await file.slice(off, off + CH).arrayBuffer(); buf.fileStart = off;
          const next = mp4.appendBuffer(buf);
          off = (typeof next === 'number' && next > off) ? next : off + buf.byteLength;
          while (dec && dec.decodeQueueSize > 60) await new Promise(r => setTimeout(r, 5));
        }
        mp4.flush();
        if (!dec) return fail(new Error('Tidak bisa membaca audio MP4'));
        await dec.flush(); flushing = true;
        onProgress && onProgress(1);
        resolve({ pcm: pcm.subarray(0, n), duration: total || n / SR });
      } catch (e) { fail(e); }
    })();
  });
}
function energyOf(pcm) { // RMS tiap 0.5 detik
  const step = SR / 2, n = Math.floor(pcm.length / step), out = new Float32Array(n);
  for (let k = 0; k < n; k++) { let s = 0; for (let i = k * step; i < (k + 1) * step; i += 4) { const v = pcm[i] / 32768; s += v * v; } out[k] = Math.sqrt(s / (step / 4)); }
  return Array.from(out, v => +v.toFixed(4));
}

// ---------- Transkripsi ----------
let _worker = null;
function getWorker() { if (!_worker) _worker = new Worker('worker.js', { type: 'module' }); return _worker; }
function workerCall(msg, onMsg) {
  const w = getWorker(); const id = uid(); msg.id = id;
  return new Promise((res, rej) => {
    const h = e => {
      const d = e.data;
      if (d.type === 'dl' || d.type === 'loaded') { onMsg && onMsg(d); if (d.type === 'loaded' && msg.type === 'load') { w.removeEventListener('message', h); res(d); } return; }
      if (d.id !== id) return;
      w.removeEventListener('message', h);
      d.type === 'error' ? rej(new Error(d.message)) : res(d);
    };
    w.addEventListener('message', h); w.postMessage(msg);
  });
}
async function transcribe(pcm, opts, onProgress) {
  const set = opts.settings;
  const device = set.device === 'auto' ? (navigator.gpu ? 'webgpu' : 'wasm') : set.device;
  onProgress({ phase: 'model', p: 0 });
  const files = {};
  const info = await workerCall({ type: 'load', model: set.model, device }, d => {
    if (d.type === 'dl') { files[d.file] = [d.loaded, d.total]; const L = Object.values(files).reduce((a, b) => a + b[0], 0), T = Object.values(files).reduce((a, b) => a + b[1], 0); onProgress({ phase: 'model', p: L / T }); }
  });
  const WIN = 60, OV = 3; const fromS = opts.from || 0, toS = Math.min(opts.to || 1e9, pcm.length / SR);
  let words = opts.resume ? opts.resume.words.slice() : []; let t0 = opts.resume ? opts.resume.doneUntil : fromS;
  const lang = opts.lang === 'auto' ? null : opts.lang;
  while (t0 < toS - 0.5) {
    if (opts.abort && opts.abort.cancelled) throw new Error('Dibatalkan');
    const a = Math.max(fromS, t0 - (t0 > fromS ? OV : 0)), b = Math.min(toS, t0 + WIN);
    const seg = pcm.subarray(Math.floor(a * SR), Math.floor(b * SR)); const f = new Float32Array(seg.length);
    for (let i = 0; i < seg.length; i++) f[i] = seg[i] / 32768;
    const started = performance.now();
    const r = await workerCall({ type: 'run', audio: f, lang }, null);
    for (const w of r.words) { const s = w.s + a, e = (w.e != null ? w.e : w.s + 0.3) + a; if (s >= t0 - 0.05 && s < b) words.push({ w: w.w, s: +s.toFixed(2), e: +Math.max(s + 0.05, e).toFixed(2) }); }
    t0 = b;
    onProgress({ phase: 'asr', p: (t0 - fromS) / (toS - fromS), speed: (b - a) / ((performance.now() - started) / 1000), device: info.device });
    opts.onPartial && await opts.onPartial(words, t0);
  }
  return words;
}
function parseSRT(text) {
  const words = []; const blocks = text.replace(/\r/g, '').split(/\n\n+/);
  const tc = s => { const m = s.trim().match(/(?:(\d+):)?(\d+):(\d+)[,.](\d+)/); return m ? (+(m[1] || 0)) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4]) / Math.pow(10, m[4].length) : 0; };
  for (const b of blocks) {
    const lines = b.split('\n'); const i = lines.findIndex(l => l.includes('-->')); if (i < 0) continue;
    const [A, B] = lines[i].split('-->'); const s = tc(A), e = tc(B);
    const txt = lines.slice(i + 1).join(' ').replace(/<[^>]+>/g, '').replace(/\{[^}]+\}/g, '').trim(); if (!txt) continue;
    const ws = txt.split(/\s+/); const tot = ws.reduce((a, w) => a + w.length + 1, 0); let cur = s;
    for (const w of ws) { const d = (e - s) * (w.length + 1) / tot; words.push({ w, s: +cur.toFixed(2), e: +(cur + d).toFixed(2) }); cur += d; }
  }
  // hapus duplikat dari VTT YouTube (baris berulang)
  return words.filter((w, i) => !(i && words[i - 1].w === w.w && Math.abs(words[i - 1].s - w.s) < 0.05));
}

// ---------- AI pilih momen ----------
const HOOK_KW = ['ternyata', 'rahasia', 'kenapa', 'gimana', 'bagaimana', 'jangan', 'pernah', 'pertama', 'gila', 'parah', 'serius', 'sumpah', 'jujur', 'bayangin', 'faktanya', 'masalahnya', 'intinya', 'kalian tahu', 'tau gak', 'tahu nggak', 'why', 'how', 'secret', 'never', 'actually', 'truth', 'what if', 'imagine'];
const EMO_KW = ['wkwk', 'haha', 'hahaha', 'anjir', 'astaga', 'astagfirullah', 'masya allah', 'ya allah', 'waduh', 'wah', 'loh', 'lho', 'kok', 'banget', 'takut', 'nangis', 'marah', 'kaget', 'panik', 'bahagia', 'sedih', 'malu', 'bangga', 'love', 'crazy', 'insane', 'omg', 'wow', 'damn', 'hah'];
const STOP = new Set('yang dan di ke dari ini itu aku kamu saya dia kita kami mereka ada akan jadi juga aja sih kan ya yah nya dengan untuk pada karena kalau tapi atau udah sudah belum bisa gak nggak enggak tidak lagi mau apa terus jadi gitu kayak seperti dalam sama lebih bang kak mas mbak oh eh nah the a an and to of is in it that you i we they this for on with be are was so but just like'.split(' '));
function sentencesOf(words) {
  const out = []; let cur = [];
  words.forEach((w, i) => {
    cur.push(w); const nx = words[i + 1];
    if (!nx || /[.?!]$/.test(w.w) || nx.s - w.e > 0.9 || cur.length >= 28) { out.push({ s: cur[0].s, e: cur[cur.length - 1].e, words: cur, text: cur.map(x => x.w).join(' ') }); cur = []; }
  });
  return out;
}
function kwCount(text, list) { const t = ' ' + text.toLowerCase() + ' '; let n = 0; for (const k of list) { if (t.includes(' ' + k) || t.includes(k + ' ')) n++; } return n; }
function selectLocal(words, energy, o) {
  const sents = sentencesOf(words); if (!sents.length) return [];
  const minD = o.minD, maxD = o.maxD, tgt = o.target;
  const eArr = energy || []; const eSorted = eArr.slice().sort((a, b) => a - b);
  const eMean = eArr.reduce((a, b) => a + b, 0) / (eArr.length || 1) || 1e-3, eP80 = eSorted[Math.floor(eSorted.length * 0.8)] || 0;
  const gDens = words.length / Math.max(1, words[words.length - 1].e - words[0].s);
  const cands = [];
  for (let i = 0; i < sents.length; i++) {
    let best = null;
    for (let j = i; j < sents.length; j++) {
      const d = sents[j].e - sents[i].s; if (d > maxD) break;
      if (d >= minD && (!best || Math.abs(d - tgt) < Math.abs(best.d - tgt))) best = { j, d };
    }
    if (!best) continue;
    const s = sents[i].s, e = sents[best.j].e; const ws = words.filter(w => w.s >= s && w.e <= e + 0.01);
    const text = ws.map(w => w.w).join(' ');
    const first = words.filter(w => w.s >= s && w.s < s + 5).map(w => w.w).join(' ');
    let gaps = 0; for (let k = 1; k < ws.length; k++) { const g = ws[k].s - ws[k - 1].e; if (g > 1) gaps += g; }
    const eb = eArr.slice(Math.floor(s * 2), Math.ceil(e * 2)); const eM = eb.reduce((a, b) => a + b, 0) / (eb.length || 1);
    const peaks = eb.filter(x => x > eP80).length / (eb.length || 1);
    const dens = Math.min(1.6, (ws.length / best.d) / gDens);
    const hook = Math.min(1, kwCount(first, HOOK_KW) * 0.5 + (/\?/.test(sents[i].text) ? 0.4 : 0));
    const emo = Math.min(1, (kwCount(text, EMO_KW) + (text.match(/!/g) || []).length) / 4);
    const en = Math.min(1.5, eM / eMean);
    const complete = /[.!?]$/.test(sents[best.j].text) ? 1 : 0.3;
    const raw = 0.25 * dens + 0.2 * hook + 0.2 * emo + 0.2 * en + 0.1 * peaks + 0.05 * complete - Math.min(0.4, gaps / best.d);
    cands.push({ start: s, end: e, raw, text, sents: sents.slice(i, best.j + 1) });
  }
  if (!cands.length) { const s = words[0].s; return [{ start: s, end: Math.min(words[words.length - 1].e, s + tgt), raw: 1, text: '', sents }]; }
  const rMin = Math.min(...cands.map(c => c.raw)), rMax = Math.max(...cands.map(c => c.raw));
  cands.sort((a, b) => b.raw - a.raw);
  const picked = [];
  for (const c of cands) {
    if (picked.length >= o.count) break;
    if (picked.some(p => c.start < p.end + 3 && c.end > p.start - 3)) continue;
    c.score = +(6.4 + 3.2 * ((c.raw - rMin) / Math.max(1e-6, rMax - rMin))).toFixed(1);
    c.title = localTitle(c); c.hashtags = localTags(c.text); picked.push(c);
  }
  return picked.sort((a, b) => a.start - b.start);
}
function localTitle(c) {
  let best = c.sents[0], bs = -1;
  for (const s of c.sents) { const sc = kwCount(s.text, HOOK_KW) * 2 + kwCount(s.text, EMO_KW) + (s.words.length >= 5 && s.words.length <= 14 ? 1 : 0); if (sc > bs) { bs = sc; best = s; } }
  let t = best.words.slice(0, 9).map(w => w.w).join(' ').replace(/[.,!?;:]+$/, '');
  if (best.words.length > 9) t += '...';
  return t.charAt(0).toUpperCase() + t.slice(1);
}
function localTags(text) {
  const f = {}; text.toLowerCase().replace(/[^\p{L}\s]/gu, ' ').split(/\s+/).forEach(w => { if (w.length > 3 && !STOP.has(w)) f[w] = (f[w] || 0) + 1; });
  const top = Object.entries(f).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => '#' + x[0]);
  return ['#fyp', '#viral', ...top];
}
async function selectGemini(words, o, set) {
  const sents = sentencesOf(words);
  const tr = sents.map(s => `[${s.s.toFixed(1)}-${s.e.toFixed(1)}] ${s.text}`).join('\n');
  const prompt = `Kamu editor video pendek viral (TikTok/Reels/Shorts) berbahasa Indonesia. Dari transkrip bertimestamp (detik) berikut, pilih ${o.count} momen terbaik yang berdiri sendiri, punya hook kuat di 3 detik pertama, payoff/punchline, dan emosi. Durasi tiap momen ${o.minD}-${o.maxD} detik (ideal ${o.target}). Momen tidak boleh tumpang tindih. Mulai dan akhiri di batas kalimat.
Balas JSON array saja: [{"start":detik,"end":detik,"title":"judul hook singkat maksimal 8 kata, menarik, bahasa sama dengan video","score":angka 1-10 satu desimal,"hashtags":["#..",".."]}]
TRANSKRIP:
${tr}`;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(set.geminiModel || 'gemini-2.5-flash')}:generateContent?key=${encodeURIComponent(set.geminiKey)}`;
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.4 } }) });
  if (!res.ok) throw new Error('Gemini ' + res.status + ': ' + (await res.text()).slice(0, 160));
  const j = await res.json(); const txt = j.candidates[0].content.parts.map(p => p.text || '').join('');
  const arr = JSON.parse(txt.replace(/^```json|```$/g, ''));
  const snapS = t => { const w = words.find(w => w.s >= t - 0.6) || words[0]; return w.s; };
  const snapE = t => { let r = words[0].e; for (const w of words) { if (w.e <= t + 0.8) r = w.e; else break; } return r; };
  return arr.slice(0, o.count).map(m => {
    const start = snapS(+m.start), end = Math.max(start + 5, snapE(+m.end));
    return { start, end, score: Math.max(1, Math.min(10, +m.score || 8)), title: String(m.title || '').trim(), hashtags: (m.hashtags || []).map(h => h.startsWith('#') ? h : '#' + h).slice(0, 6), text: '' };
  }).filter(m => m.end - m.start <= o.maxD + 15).sort((a, b) => a.start - b.start);
}

// ---------- Face tracking (MediaPipe) ----------
let _fd = null;
async function getFaceDetector() {
  if (_fd) return _fd;
  const V = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35';
  const { FaceDetector, FilesetResolver } = await import(V + '/vision_bundle.mjs');
  const fs = await FilesetResolver.forVisionTasks(V + '/wasm');
  const mk = d => FaceDetector.createFromOptions(fs, { baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite', delegate: d }, runningMode: 'IMAGE', minDetectionConfidence: 0.45 });
  try { _fd = await mk('GPU'); } catch (e) { _fd = await mk('CPU'); }
  return _fd;
}
async function analyzeFaces(v, start, end, onP) {
  const fd = await getFaceDetector().catch(e => { console.warn('face detector gagal', e); return null; });
  if (!fd) return null;
  const c = document.createElement('canvas'); const sc = 480 / v.videoWidth; c.width = 480; c.height = Math.round(v.videoHeight * sc); const ctx = c.getContext('2d');
  const step = Math.max(0.5, (end - start) / 140); const samples = [];
  for (let t = start; t <= end; t += step) {
    await seekTo(v, t); ctx.drawImage(v, 0, 0, c.width, c.height);
    let det = []; try { det = fd.detect(c).detections || []; } catch (e) {}
    samples.push({ t, faces: det.map(d => ({ x: (d.boundingBox.originX + d.boundingBox.width / 2) / c.width, y: (d.boundingBox.originY + d.boundingBox.height / 2) / c.height, a: d.boundingBox.width * d.boundingBox.height / (c.width * c.height), b: d.boundingBox })) });
    onP && onP((t - start) / (end - start));
  }
  // jalur kamera: ikuti wajah terbesar, dengan histeresis agar tidak goyang
  let cam = 0.5, prev = null; const raw = [];
  for (const s of samples) {
    let pick = null, best = -1;
    for (const f of s.faces) { const sc2 = f.a * (prev != null && Math.abs(f.x - prev) < 0.12 ? 1.6 : 1); if (sc2 > best) { best = sc2; pick = f; } }
    if (pick) prev = pick.x;
    const target = prev != null ? prev : 0.5;
    if (Math.abs(target - cam) > 0.05) cam = target;
    raw.push({ t: s.t, x: cam });
  }
  const track = raw.map((p, i) => { const a = raw.slice(Math.max(0, i - 2), i + 3); return { t: +p.t.toFixed(2), x: +(a.reduce((s, q) => s + q.x, 0) / a.length).toFixed(3) }; });
  const two = samples.filter(s => s.faces.length >= 2 && Math.abs(s.faces[0].x - s.faces[1].x) > 0.25).length / samples.length;
  const none = samples.filter(s => !s.faces.length).length / samples.length;
  const xs = samples.flatMap(s => s.faces.map(f => f.x)).sort((a, b) => a - b);
  const left = xs.filter(x => x < 0.5), right = xs.filter(x => x >= 0.5);
  const med = a => a[Math.floor(a.length / 2)];
  const split = { a: left.length ? +med(left).toFixed(3) : 0.3, b: right.length ? +med(right).toFixed(3) : 0.7 };
  // facecam kecil di pojok → kotak kamera untuk layout gameplay
  const small = samples.flatMap(s => s.faces.filter(f => f.a < 0.06));
  let cam2 = null;
  if (small.length > samples.length * 0.4) {
    const cx = med(small.map(f => f.x).sort((a, b) => a - b)), cy = med(small.map(f => f.y).sort((a, b) => a - b));
    const w = 0.3, h = 0.36; cam2 = { x: +Math.max(0, Math.min(1 - w, cx - w / 2)).toFixed(3), y: +Math.max(0, Math.min(1 - h, cy - h / 2)).toFixed(3), w, h };
  }
  let auto = 'focus'; if (two > 0.45) auto = 'split'; else if (cam2 && none < 0.6) auto = 'game'; else if (none > 0.7) auto = 'fit';
  return { track, split, cam: cam2, auto };
}
