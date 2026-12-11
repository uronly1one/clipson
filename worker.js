// Worker transkripsi: Whisper (transformers.js) dengan timestamp per kata, berjalan di perangkat
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';
env.allowLocalModels = false;
env.useBrowserCache = true;

let asr = null, loadedKey = '';
async function load(model, device) {
  const key = model + '|' + device;
  if (asr && loadedKey === key) return;
  const progress_callback = p => {
    if (p.status === 'progress' && p.total) self.postMessage({ type: 'dl', file: p.file, loaded: p.loaded, total: p.total });
  };
  const tryLoad = async (dev) => {
    const opts = { progress_callback, device: dev };
    opts.dtype = dev === 'webgpu' ? { encoder_model: 'fp32', decoder_model_merged: 'q4' } : 'q8';
    return pipeline('automatic-speech-recognition', model, opts);
  };
  const BASE = 'onnx-community/whisper-base_timestamped';
  const attempt = async (mdl, dev) => { model = mdl; return pipeline('automatic-speech-recognition', mdl, { progress_callback, device: dev, dtype: dev === 'webgpu' ? { encoder_model: 'fp32', decoder_model_merged: 'q4' } : 'q8' }); };
  const chain = [[model, device]];
  if (device !== 'wasm') chain.push([model, 'wasm']);
  if (model !== BASE) chain.push([BASE, 'wasm']);
  let lastErr;
  for (const [m, d] of chain) {
    try { asr = await attempt(m, d); device = d; lastErr = null; break; } catch (e) { lastErr = e; console.warn('gagal memuat', m, d, e); }
  }
  if (lastErr) throw lastErr;
  loadedKey = model + '|' + device;
  self.postMessage({ type: 'loaded', device });
}

self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'load') { await load(m.model, m.device); return; }
    if (m.type === 'run') {
      const opts = { return_timestamps: 'word', chunk_length_s: 30, stride_length_s: 5, task: 'transcribe' };
      if (m.lang) opts.language = m.lang;
      const out = await asr(m.audio, opts);
      const words = (out.chunks || []).map(c => ({ w: (c.text || '').trim(), s: c.timestamp[0], e: c.timestamp[1] })).filter(w => w.w);
      self.postMessage({ type: 'result', id: m.id, words });
    }
  } catch (err) {
    self.postMessage({ type: 'error', id: m.id, message: String(err && err.message || err) });
  }
};
