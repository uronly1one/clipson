// Gaya subtitle, judul hook, kartu ajakan (CTA), watermark & grafik
const FONTS = {
  mont: 'Montserrat', pop: 'Poppins', anton: 'Anton', bebas: '"Bebas Neue"', caveat: 'Caveat', patrick: '"Patrick Hand"', inter: 'Inter',
};
const FONT_LOADS = ['900 40px Montserrat', '800 40px Montserrat', '700 40px Montserrat', '800 40px Poppins', '700 40px Poppins', '600 40px Poppins',
  '400 40px Anton', '400 40px "Bebas Neue"', '700 40px Caveat', '400 40px "Patrick Hand"', '800 40px Inter', '600 40px Inter'];
async function loadFonts() {
  try { await Promise.all(FONT_LOADS.map(f => document.fonts.load(f, 'AaBb'))); } catch (e) {}
}

const SUB_STYLES = {
  default: { name: 'Default', fam: 'mont', wt: 900, size: 78, upper: true, fill: '#ffffff', hi: '#FACC15', stroke: 11, max: 3, anim: 'pop' },
  casual: { name: 'Casual', fam: 'pop', wt: 800, size: 70, fill: '#ffffff', hi: '#4ADE80', stroke: 0, shadow: true, max: 4 },
  pill: { name: 'Pill', fam: 'pop', wt: 700, size: 56, lower: true, fill: '#111111', hi: '#7C3AED', box: 'pill', max: 5 },
  kinetik: { name: 'Kinetik', fam: 'anton', wt: 400, size: 150, upper: true, fill: '#ffffff', hi: '#FACC15', stroke: 13, single: true, anim: 'kinetic' },
  kertas: { name: 'Kertas', fam: 'patrick', wt: 400, size: 74, fill: '#222222', hi: '#D9480F', box: 'paper', max: 4 },
  kombo: { name: 'Kombo', fam: 'mont', wt: 900, size: 72, upper: true, fill: '#ffffff', hi: '#FACC15', stroke: 9, box: 'word', max: 3 },
  puisi: { name: 'Puisi', fam: 'caveat', wt: 700, size: 96, lower: true, fill: '#ffffff', hi: '#ffffff', shadow: true, reveal: true, max: 6, anim: 'fade' },
  chat: { name: 'Chat', fam: 'pop', wt: 600, size: 54, fill: '#111111', hi: '#2563EB', box: 'bubble', max: 6 },
  simpel: { name: 'Simpel', fam: 'pop', wt: 600, size: 54, fill: '#ffffff', hi: '#ffffff', shadow: true, max: 7 },
  pantul: { name: 'Pantul', fam: 'mont', wt: 900, size: 80, upper: true, fill: '#ffffff', hi: '#22D3EE', stroke: 10, max: 3, anim: 'bounce' },
  bebas: { name: 'Bebas', fam: 'bebas', wt: 400, size: 124, upper: true, fill: '#ffffff', hi: '#FACC15', shadow: true, reveal: true, max: 4 },
  viralpop: { name: 'Viral Pop', fam: 'anton', wt: 400, size: 170, upper: true, fill: '#ffffff', hi: '#FACC15', stroke: 15, single: true, anim: 'poprot', alt: true },
  neon: { name: 'Neon', fam: 'mont', wt: 800, size: 72, upper: true, fill: '#ffffff', hi: '#F472B6', glow: true, max: 3 },
  kotak: { name: 'Kotak', fam: 'mont', wt: 900, size: 70, upper: true, fill: '#ffffff', hi: '#EF4444', stroke: 8, box: 'tilt', max: 3 },
};
const HOOK_STYLES = {
  kartu: 'Kartu', sinema: 'Sinema', kutipan: 'Kutipan Terang', boom: 'Boom', stiker: 'Stiker', neon: 'Neon', berita: 'Berita', ketik: 'Ketik',
};
const CTA_STYLES = { kartu: 'Kartu', strip: 'Strip', tengah: 'Tengah' };

const ease = {
  out: t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3),
  back: t => { t = Math.min(1, Math.max(0, t)); const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
};
function font(fam, wt, px) { return `${wt} ${Math.round(px)}px ${FONTS[fam] || fam}`; }
function rrect(ctx, x, y, w, h, r) {
  r = Math.min(r, h / 2, w / 2);
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function wrapLines(ctx, text, maxW) {
  const words = String(text || '').split(/\s+/).filter(Boolean); const lines = []; let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (ctx.measureText(t).width <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}
// Teks panjang tidak boleh terpotong: kecilkan font sampai muat
function fitText(ctx, text, fam, wt, size, maxW, maxLines, minSize) {
  let s = size; minSize = minSize || size * 0.4;
  while (true) {
    ctx.font = font(fam, wt, s);
    const lines = wrapLines(ctx, text, maxW);
    const tooWide = lines.some(l => ctx.measureText(l).width > maxW);
    if ((lines.length <= maxLines && !tooWide) || s <= minSize) return { size: s, lines };
    s *= 0.92;
  }
}

// ---------- Subtitle ----------
function buildPages(words, styleKey) {
  const st = SUB_STYLES[styleKey] || SUB_STYLES.default;
  const vis = words.filter(w => !w.off);
  const pages = []; let cur = null;
  for (let i = 0; i < vis.length; i++) {
    const w = vis[i], prev = vis[i - 1];
    const brk = !cur || st.single || cur.words.length >= st.max || (prev && w.s - prev.e > 0.7) || (prev && /[.?!,;:]$/.test(prev.w));
    if (brk) { cur = { words: [] }; pages.push(cur); }
    cur.words.push(w);
  }
  for (const p of pages) p.s = p.words[0].s;
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i]; const last = p.words[p.words.length - 1];
    const next = pages[i + 1]; p.e = next ? Math.min(next.s, last.e + 0.6) : last.e + 0.6;
  }
  return pages;
}
function wordText(w, st, sub) {
  let t = w.cen ? '*'.repeat(Math.max(3, w.w.replace(/[^\p{L}\p{N}]/gu, '').length)) : w.w;
  const up = sub.caseMode === 'upper' || (sub.caseMode !== 'normal' && sub.caseMode !== 'lower' && st.upper);
  const lo = sub.caseMode === 'lower' || (sub.caseMode !== 'normal' && sub.caseMode !== 'upper' && st.lower);
  if (up) t = t.toUpperCase(); else if (lo) t = t.toLowerCase();
  if (st.box === 'pill' || st.anim === 'fade') t = t.replace(/[.,]$/, '');
  return t;
}
function drawSubtitle(ctx, W, H, pages, t, sub, cache) {
  const st = SUB_STYLES[sub.style] || SUB_STYLES.default;
  let page = null, pi = -1;
  for (let i = 0; i < pages.length; i++) { if (t >= pages[i].s - 0.05 && t < pages[i].e) { page = pages[i]; pi = i; break; } }
  if (!page) return;
  const u = W / 1080; const size = st.size * (sub.size || 1) * u;
  const fill = sub.color || st.fill, hi = sub.hi || st.hi;
  ctx.save();
  ctx.font = font(st.fam, st.wt, size); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  const items = page.words.filter(w => !st.reveal || t >= w.s - 0.03).map(w => ({ w, text: wordText(w, st, sub) }));
  if (!items.length) { ctx.restore(); return; }
  const space = ctx.measureText(' ').width * (st.box === 'word' || st.box === 'tilt' ? 1.6 : 1);
  const maxW = W * 0.84;
  // susun baris
  const lines = []; let line = { items: [], w: 0 };
  for (const it of items) {
    it.mw = ctx.measureText(it.text).width;
    if (line.items.length && line.w + space + it.mw > maxW) { lines.push(line); line = { items: [], w: 0 }; }
    line.w += (line.items.length ? space : 0) + it.mw; line.items.push(it);
  }
  lines.push(line);
  // kecilkan bila satu kata terlalu lebar
  let scale = 1; const widest = Math.max(...lines.map(l => l.w));
  if (widest > maxW) scale = maxW / widest;
  const lh = size * (st.fam === 'caveat' ? 1.05 : 1.18) * scale;
  const cx = W / 2, cy = H * (sub.pos != null ? sub.pos : 0.72);
  const totalH = lh * lines.length;
  // kotak latar (pill/paper/bubble)
  if (st.box === 'pill' || st.box === 'paper' || st.box === 'bubble') {
    const bw = widest * scale + size * 1.0, bh = totalH + size * 0.55;
    ctx.save(); ctx.translate(cx, cy);
    if (st.box === 'paper') { ctx.rotate(-0.025); ctx.fillStyle = sub.bg || '#FFF6DC'; ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 18 * u; ctx.shadowOffsetY = 6 * u; ctx.fillRect(-bw / 2, -bh / 2, bw, bh); }
    else if (st.box === 'bubble') {
      ctx.fillStyle = sub.bg || '#ffffff'; ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 14 * u;
      rrect(ctx, -bw / 2, -bh / 2, bw, bh, 34 * u); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-bw / 2 + 40 * u, bh / 2 - 2); ctx.lineTo(-bw / 2 + 20 * u, bh / 2 + 26 * u); ctx.lineTo(-bw / 2 + 80 * u, bh / 2 - 2); ctx.fill();
    } else { ctx.fillStyle = sub.bg || '#ffffff'; rrect(ctx, -bw / 2, -bh / 2, bw, bh, bh / 2); ctx.fill(); }
    ctx.restore();
  }
  // index kata aktif
  let activeIdx = -1;
  items.forEach((it, i) => { if (t >= it.w.s - 0.02) activeIdx = i; });
  let idx = 0;
  lines.forEach((ln, li) => {
    let x = cx - (ln.w * scale) / 2; const y = cy - totalH / 2 + lh * (li + 0.5);
    for (const it of ln.items) {
      const active = idx === activeIdx; const spoken = idx <= activeIdx;
      const w = it.mw * scale; const wx = x + w / 2;
      let sc = scale, dy = 0, rot = 0, alpha = 1;
      const since = t - it.w.s;
      if (st.anim === 'pop' && active) sc *= 1 + 0.12 * (1 - ease.out(since / 0.18));
      if (st.anim === 'bounce') dy = since < 0.25 && since > -0.05 ? -Math.sin(Math.max(0, since) / 0.25 * Math.PI) * size * 0.25 : 0;
      if (st.anim === 'kinetic') { sc *= 1 + 0.45 * (1 - ease.back(since / 0.22)); rot = (pi % 2 ? 1 : -1) * 0.04 * (1 - ease.out(since / 0.3)); }
      if (st.anim === 'poprot') { sc *= 0.6 + 0.4 * ease.back(since / 0.2); rot = (pi % 3 - 1) * 0.06; }
      if (st.anim === 'fade') alpha = Math.min(1, Math.max(0, since / 0.25));
      let col = fill;
      if (st.alt) col = [fill, hi, '#4ADE80'][pi % 3];
      else if (active && hi && st.box !== 'word' && st.box !== 'tilt') col = hi;
      if (st.box === 'pill' || st.box === 'bubble') col = active ? hi : (sub.color || st.fill);
      ctx.save(); ctx.globalAlpha = alpha; ctx.translate(wx, y + dy); ctx.rotate(rot); ctx.scale(sc, sc);
      ctx.font = font(st.fam, (st.box === 'pill' && active) ? 800 : st.wt, size);
      if ((st.box === 'word' || st.box === 'tilt') && active) {
        ctx.save(); if (st.box === 'tilt') ctx.rotate(-0.04);
        ctx.fillStyle = hi; rrect(ctx, -it.mw / 2 - size * 0.18, -size * 0.62, it.mw + size * 0.36, size * 1.2, size * 0.18); ctx.fill(); ctx.restore();
        col = st.box === 'word' ? '#111111' : '#ffffff';
      }
      if (st.glow) { ctx.shadowColor = hi; ctx.shadowBlur = (active ? 34 : 18) * u; }
      if (st.shadow) { ctx.shadowColor = 'rgba(0,0,0,.75)'; ctx.shadowBlur = 14 * u; ctx.shadowOffsetY = 4 * u; }
      if (st.stroke && !(st.box === 'word' && active)) {
        ctx.lineJoin = 'round'; ctx.lineWidth = st.stroke * u * (sub.size || 1); ctx.strokeStyle = sub.strokeColor || '#000000';
        ctx.strokeText(it.text, -it.mw / 2, 0);
      }
      ctx.fillStyle = col; ctx.fillText(it.text, -it.mw / 2, 0);
      if (!spoken && st.dimUnspoken) ctx.globalAlpha = 0.6;
      ctx.restore();
      x += w + space * scale; idx++;
    }
  });
  ctx.restore();
}

// ---------- Judul hook ----------
function drawHook(ctx, W, H, hook, ct) {
  if (!hook || !hook.on || !hook.text || ct > hook.dur) return;
  const u = W / 1080, st = hook.style || 'kartu';
  const tIn = ct, tOut = hook.dur - ct;
  const a = Math.min(1, tIn / 0.25, tOut / 0.25);
  const color = hook.color || '#FACC15';
  ctx.save(); ctx.globalAlpha = Math.max(0, a); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const maxW = W * 0.8;
  if (st === 'kartu') {
    const f = fitText(ctx, hook.text, 'mont', 900, 66 * u, maxW - 60 * u, 3);
    const lh = f.size * 1.2, bh = lh * f.lines.length + 70 * u, bw = Math.min(W * 0.9, Math.max(...f.lines.map(l => ctx.measureText(l).width)) + 90 * u);
    const y = H * 0.16 + (1 - ease.back(tIn / 0.35)) * -60 * u;
    ctx.fillStyle = '#ffffff'; ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 24 * u; rrect(ctx, W / 2 - bw / 2, y - bh / 2, bw, bh, 26 * u); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = '#0b0b0b'; f.lines.forEach((l, i) => ctx.fillText(l, W / 2, y - (f.lines.length - 1) * lh / 2 + i * lh));
    ctx.fillStyle = color; ctx.fillRect(W / 2 - 40 * u, y + bh / 2 - 14 * u, 80 * u, 6 * u);
  } else if (st === 'sinema') {
    const g = ctx.createLinearGradient(0, H * 0.55, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.85)');
    ctx.fillStyle = g; ctx.fillRect(0, H * 0.55, W, H * 0.45);
    const f = fitText(ctx, hook.text.toUpperCase(), 'anton', 400, 92 * u, maxW, 3);
    const lh = f.size * 1.1; const y0 = H * 0.86 - (f.lines.length - 1) * lh;
    f.lines.forEach((l, i) => { ctx.fillStyle = i === 0 ? color : '#ffffff'; ctx.fillText(l, W / 2, y0 + i * lh + (1 - ease.out(tIn / 0.4)) * 40 * u); });
  } else if (st === 'kutipan') {
    const f = fitText(ctx, hook.text, 'pop', 800, 60 * u, maxW - 80 * u, 4);
    const lh = f.size * 1.25, bh = lh * f.lines.length + 110 * u, bw = W * 0.86;
    const x = W / 2 + (1 - ease.out(tIn / 0.35)) * -W; const y = H * 0.2;
    ctx.fillStyle = '#ffffff'; ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 30 * u; rrect(ctx, x - bw / 2, y - bh / 2, bw, bh, 18 * u); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = color; ctx.font = font('mont', 900, 130 * u); ctx.textAlign = 'left'; ctx.fillText('“', x - bw / 2 + 24 * u, y - bh / 2 + 40 * u);
    ctx.textAlign = 'center'; ctx.font = font('pop', 800, f.size); ctx.fillStyle = '#111111';
    f.lines.forEach((l, i) => ctx.fillText(l, x, y - (f.lines.length - 1) * lh / 2 + i * lh + 18 * u));
  } else if (st === 'boom') {
    const f = fitText(ctx, hook.text.toUpperCase(), 'anton', 400, 150 * u, maxW, 4);
    const k = tIn < 0.18 ? 3 - 2 * ease.out(tIn / 0.18) : 1; const sh = tIn > 0.18 && tIn < 0.5 ? (Math.random() - 0.5) * 16 * u : 0;
    const lh = f.size * 1.05; ctx.translate(W / 2 + sh, H * 0.38 + sh); ctx.scale(k, k);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(-W, -lh * f.lines.length / 2 - 30 * u, W * 2, lh * f.lines.length + 60 * u);
    f.lines.forEach((l, i) => { const y = -(f.lines.length - 1) * lh / 2 + i * lh; ctx.lineWidth = 16 * u; ctx.lineJoin = 'round'; ctx.strokeStyle = '#000'; ctx.strokeText(l, 0, y); ctx.fillStyle = i % 2 ? '#ffffff' : color; ctx.fillText(l, 0, y); });
  } else if (st === 'stiker') {
    const f = fitText(ctx, hook.text.toUpperCase(), 'mont', 900, 64 * u, maxW - 60 * u, 3);
    const lh = f.size * 1.15, bh = lh * f.lines.length + 50 * u, bw = Math.max(...f.lines.map(l => ctx.measureText(l).width)) + 70 * u;
    ctx.translate(W / 2, H * 0.17); ctx.rotate(-0.05); const k = 0.5 + 0.5 * ease.back(tIn / 0.3); ctx.scale(k, k);
    ctx.fillStyle = '#000'; rrect(ctx, -bw / 2 + 10 * u, -bh / 2 + 12 * u, bw, bh, 12 * u); ctx.fill();
    ctx.fillStyle = color; rrect(ctx, -bw / 2, -bh / 2, bw, bh, 12 * u); ctx.fill();
    ctx.fillStyle = '#111'; f.lines.forEach((l, i) => ctx.fillText(l, 0, -(f.lines.length - 1) * lh / 2 + i * lh));
  } else if (st === 'neon') {
    const f = fitText(ctx, hook.text.toUpperCase(), 'mont', 800, 80 * u, maxW, 3); const lh = f.size * 1.2;
    const fl = tIn < 0.4 ? (Math.random() > 0.4 ? 1 : 0.3) : 1; ctx.globalAlpha *= fl;
    ctx.shadowColor = color; ctx.shadowBlur = 40 * u; ctx.lineWidth = 4 * u; ctx.strokeStyle = color; ctx.fillStyle = '#ffffff';
    f.lines.forEach((l, i) => { const y = H * 0.18 - (f.lines.length - 1) * lh / 2 + i * lh; ctx.strokeText(l, W / 2, y); ctx.fillText(l, W / 2, y); });
  } else if (st === 'berita') {
    const f = fitText(ctx, hook.text, 'inter', 800, 54 * u, W * 0.86, 3); const lh = f.size * 1.25;
    const bh = lh * f.lines.length + 40 * u, y = H * 0.74; const x = -W + W * ease.out(tIn / 0.35);
    ctx.fillStyle = '#DC2626'; ctx.fillRect(x, y - bh / 2 - 56 * u, 300 * u, 56 * u);
    ctx.fillStyle = '#fff'; ctx.font = font('inter', 800, 32 * u); ctx.textAlign = 'left'; ctx.fillText('BREAKING', x + 26 * u, y - bh / 2 - 28 * u);
    ctx.fillStyle = 'rgba(255,255,255,.96)'; ctx.fillRect(x, y - bh / 2, W, bh);
    ctx.fillStyle = '#111'; ctx.font = font('inter', 800, f.size); f.lines.forEach((l, i) => ctx.fillText(l, x + 40 * u, y - (f.lines.length - 1) * lh / 2 + i * lh));
  } else if (st === 'ketik') {
    const n = Math.floor(hook.text.length * Math.min(1, tIn / Math.max(0.5, hook.dur * 0.6)));
    const txt = hook.text.slice(0, n) + (Math.floor(ct * 3) % 2 ? '▍' : '');
    const f = fitText(ctx, hook.text, 'inter', 800, 64 * u, maxW, 4); const lines = (ctx.font = font('inter', 800, f.size), wrapLines(ctx, txt, maxW));
    const lh = f.size * 1.25, bh = lh * Math.max(1, f.lines.length) + 60 * u;
    ctx.fillStyle = 'rgba(0,0,0,.7)'; rrect(ctx, W * 0.06, H * 0.16 - bh / 2, W * 0.88, bh, 18 * u); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; lines.forEach((l, i) => ctx.fillText(l, W * 0.06 + 40 * u, H * 0.16 - (f.lines.length - 1) * lh / 2 + i * lh));
  }
  ctx.restore();
}

// ---------- Kartu ajakan (CTA) di akhir ----------
function drawCTA(ctx, W, H, cta, ct, clipDur) {
  if (!cta || !cta.on || !cta.text) return;
  const from = clipDur - (cta.dur || 3); if (ct < from) return;
  const u = W / 1080, k = ease.out((ct - from) / 0.4), st = cta.style || 'kartu';
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const color = cta.color || '#FACC15';
  if (st === 'tengah') {
    ctx.fillStyle = `rgba(0,0,0,${0.55 * k})`; ctx.fillRect(0, 0, W, H);
    const f = fitText(ctx, cta.text, 'mont', 900, 76 * u, W * 0.82, 6, 26 * u); const lh = f.size * 1.22;
    ctx.globalAlpha = k; ctx.translate(W / 2, H / 2); ctx.scale(0.8 + 0.2 * k, 0.8 + 0.2 * k);
    ctx.fillStyle = '#fff'; f.lines.forEach((l, i) => ctx.fillText(l, 0, -(f.lines.length - 1) * lh / 2 + i * lh));
    if (cta.sub) { ctx.font = font('pop', 700, 44 * u); ctx.fillStyle = color; ctx.fillText(cta.sub, 0, (f.lines.length) * lh / 2 + 50 * u); }
  } else if (st === 'strip') {
    const f = fitText(ctx, cta.text, 'pop', 800, 50 * u, W * 0.86, 4, 22 * u); const lh = f.size * 1.25;
    const bh = lh * f.lines.length + 50 * u + (cta.sub ? 50 * u : 0); const y = H - bh - 120 * u + (1 - k) * (bh + 140 * u);
    ctx.fillStyle = color; ctx.fillRect(0, y, W, bh);
    ctx.fillStyle = '#111'; f.lines.forEach((l, i) => ctx.fillText(l, W / 2, y + 25 * u + lh / 2 + i * lh));
    if (cta.sub) { ctx.font = font('pop', 600, 36 * u); ctx.fillText(cta.sub, W / 2, y + bh - 40 * u); }
  } else {
    const bw = W * 0.88; ctx.font = font('pop', 800, 52 * u);
    const f = fitText(ctx, cta.text, 'pop', 800, 52 * u, bw - 80 * u, 5, 24 * u); const lh = f.size * 1.25;
    const bh = lh * f.lines.length + 80 * u + (cta.sub ? 56 * u : 0); const y = H * 0.62 - bh / 2 + (1 - k) * 200 * u;
    ctx.globalAlpha = k; ctx.fillStyle = '#ffffff'; ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 30 * u;
    rrect(ctx, W / 2 - bw / 2, y, bw, bh, 30 * u); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = color; rrect(ctx, W / 2 - bw / 2, y, 16 * u, bh, 8 * u); ctx.fill();
    ctx.fillStyle = '#111'; ctx.font = font('pop', 800, f.size); f.lines.forEach((l, i) => ctx.fillText(l, W / 2, y + 40 * u + lh / 2 + i * lh));
    if (cta.sub) { ctx.font = font('pop', 600, 36 * u); ctx.fillStyle = '#475569'; ctx.fillText(cta.sub, W / 2, y + bh - 44 * u); }
  }
  ctx.restore();
}

// ---------- Watermark sendiri (bebas, tanpa kunci) ----------
function drawWatermark(ctx, W, H, wm, img) {
  if (!wm || !wm.on) return;
  const u = W / 1080, m = 40 * u, pos = wm.pos || 'tr';
  ctx.save(); ctx.globalAlpha = wm.opacity != null ? wm.opacity : 0.85;
  let w, h;
  if (wm.type === 'image' && img) { w = (wm.size || 1) * 200 * u; h = w * img.height / img.width; }
  else { ctx.font = font('inter', 800, (wm.size || 1) * 52 * u); w = ctx.measureText(wm.text || '').width; h = (wm.size || 1) * 52 * u; }
  let x = pos.includes('l') ? m : pos.includes('r') ? W - m - w : (W - w) / 2;
  let y = pos.includes('t') ? m + (pos === 'tc' ? 0 : 0) : pos.includes('b') ? H - m - h - 60 * u : (H - h) / 2;
  if (pos === 'c') { x = (W - w) / 2; y = (H - h) / 2; }
  if (wm.type === 'image' && img) ctx.drawImage(img, x, y, w, h);
  else if (wm.text) { ctx.textBaseline = 'top'; ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 8 * u; ctx.fillStyle = wm.color || '#ffffff'; ctx.fillText(wm.text, x, y); }
  ctx.restore();
}

// ---------- Grafik & efek (emoji/teks) ----------
function drawOverlays(ctx, W, H, overlays, ct) {
  if (!overlays) return;
  const u = W / 1080;
  for (const o of overlays) {
    if (o.kind === 'zoom' || ct < o.from || ct > o.to) continue;
    const k = ease.back((ct - o.from) / 0.3), out = Math.min(1, (o.to - ct) / 0.2);
    ctx.save(); ctx.globalAlpha = Math.max(0, out); ctx.translate(o.x * W, o.y * H); ctx.scale(k, k); ctx.rotate(o.rot || 0);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (o.kind === 'emoji') { ctx.font = `${Math.round((o.size || 1) * 150 * u)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; ctx.fillText(o.content, 0, 0); }
    else {
      const f = fitText(ctx, o.content, 'mont', 900, (o.size || 1) * 64 * u, W * 0.8, 3); const lh = f.size * 1.15;
      const bw = Math.max(...f.lines.map(l => ctx.measureText(l).width)) + 50 * u, bh = lh * f.lines.length + 30 * u;
      if (o.bg !== false) { ctx.fillStyle = o.color || '#FACC15'; rrect(ctx, -bw / 2, -bh / 2, bw, bh, 14 * u); ctx.fill(); ctx.fillStyle = '#111'; }
      else ctx.fillStyle = o.color || '#fff';
      f.lines.forEach((l, i) => ctx.fillText(l, 0, -(f.lines.length - 1) * lh / 2 + i * lh));
    }
    ctx.restore();
  }
}
