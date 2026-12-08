'use strict';
// Flip 7 awards ceremony: six hand-built canvas scenes, one per award.
// Every scene is a pure function of time (draw(stage, t, data)), so it can be
// started part-way through (late joiners / reconnects), skipped to its reveal,
// or drawn as a single still frame for reduced motion.
window.Awards = (() => {
  const DUR = 8000;                 // length of a reveal; scenes keep idling after it
  const FD = '"Bangers","Fredoka","Segoe UI","Noto Sans Arabic",system-ui,sans-serif';   // display
  const FU = '"Fredoka","Segoe UI","Noto Sans Arabic",system-ui,sans-serif';             // rounded UI

  // ---------- maths ----------
  const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const seg = (t, a, b) => cl((t - a) / (b - a));
  const lerp = (a, b, p) => a + (b - a) * p;
  const bump01 = (t, a, b) => Math.sin(Math.max(0, Math.min(1, (t - a) / (b - a))) * Math.PI);
  const eo = x => 1 - Math.pow(1 - x, 3);
  const eio = x => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const back = x => { const c = 1.70158; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
  const elastic = x => x <= 0 ? 0 : x >= 1 ? 1 : Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * (2 * Math.PI / 3)) + 1;
  const hash = (i, s = 0) => { const x = Math.sin(i * 127.1 + s * 311.7 + 17.3) * 43758.5453; return x - Math.floor(x); };
  const TAU = Math.PI * 2;

  // ---------- text ----------
  const graphemes = str => {
    try { return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(str)].map(x => x.segment); }
    catch (e) { return Array.from(str); }
  };
  const isRTL = str => /[֐-ࣿיִ-ﻼ]/.test(str);
  function fit(c, text, maxW, size, font, weight = '700') {
    c.font = `${weight} ${size}px ${font}`;
    const w = c.measureText(text).width;
    if (w > maxW) { size *= maxW / w; c.font = `${weight} ${size}px ${font}`; }
    return size;
  }
  function label(c, text, x, y, o) {   // centred text with optional outline, fitted to a width
    c.save();
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    fit(c, text, o.w || 900, o.size, o.font || FU, o.weight || '700');
    if (o.stroke) { c.strokeStyle = o.stroke; c.lineWidth = o.lw || 8; c.strokeText(text, x, y); }
    c.fillStyle = o.fill || '#fff';
    c.fillText(text, x, y);
    c.restore();
  }
  // A bright band sweeping across text (drawn through an offscreen mask).
  let OFF = null;
  function sweep(c, text, x, y, size, font, maxW, p, weight = '700') {
    if (p <= 0 || p >= 1) return;
    if (!OFF) { OFF = document.createElement('canvas'); OFF.width = 1200; OFF.height = 320; }
    const o = OFF.getContext('2d');
    o.globalCompositeOperation = 'source-over';
    o.clearRect(0, 0, 1200, 320);
    o.textAlign = 'center'; o.textBaseline = 'middle'; o.fillStyle = '#fff';
    fit(o, text, maxW, size, font, weight);
    o.fillText(text, 600, 160);
    o.globalCompositeOperation = 'source-in';
    const px = -200 + p * 1600;
    const g = o.createLinearGradient(px - 110, 0, px + 110, 80);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    o.fillStyle = g; o.fillRect(0, 0, 1200, 320);
    c.save(); c.globalCompositeOperation = 'lighter'; c.drawImage(OFF, x - 600, y - 160); c.restore();
  }

  // ---------- shapes ----------
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function sparkle(c, x, y, r, rot, color) {
    c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = color; c.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? r * 0.22 : r; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
    c.closePath(); c.fill(); c.restore();
  }
  function rays(c, x, y, r, n, rot, color, alpha) {
    c.save(); c.translate(x, y); c.rotate(rot); c.globalAlpha = alpha; c.fillStyle = color;
    for (let i = 0; i < n; i++) { c.rotate(TAU / n); c.beginPath(); c.moveTo(0, 0); c.lineTo(r, -r * 0.09); c.lineTo(r, r * 0.09); c.closePath(); c.fill(); }
    c.restore();
  }
  function heart(c, s) {   // a leaf: heart with its point at the origin, growing upwards
    c.beginPath(); c.moveTo(0, 0);
    c.bezierCurveTo(-s * 0.9, -s * 0.5, -s * 0.75, -s * 1.25, 0, -s * 0.85);
    c.bezierCurveTo(s * 0.75, -s * 1.25, s * 0.9, -s * 0.5, 0, 0);
    c.closePath();
  }
  function clover(c, x, y, s, rot, leaves, fill, stroke) {
    c.save(); c.translate(x, y); c.rotate(rot);
    for (let i = 0; i < leaves; i++) { c.save(); c.rotate(i * TAU / leaves); heart(c, s); c.fillStyle = fill; c.fill(); if (stroke) { c.strokeStyle = stroke; c.lineWidth = s * 0.08; c.stroke(); } c.restore(); }
    c.restore();
  }
  function begin(s) { const c = s.c; c.save(); c.translate(s.W / 2, s.H * 0.47); c.scale(s.u, s.u); return c; }
  function vgrad(c, s, stops) { const g = c.createLinearGradient(0, 0, 0, s.H); stops.forEach((col, i) => g.addColorStop(i / (stops.length - 1), col)); c.fillStyle = g; c.fillRect(0, 0, s.W, s.H); }

  // The casino floor behind the hero machine: panelled wall, neon, rows of machines, patterned carpet.
  function casino(c, s, t, L, fy, ny) {
    const floorY = fy == null ? L.mh / 2 + 6 : fy, W = s.vw + 40;
    const wg = c.createLinearGradient(0, -s.vh, 0, floorY); wg.addColorStop(0, '#1a0626'); wg.addColorStop(0.6, '#4a0f38'); wg.addColorStop(1, '#6a1430');
    c.fillStyle = wg; c.fillRect(-W, -s.vh - 60, W * 2, s.vh + 60 + floorY);
    // wall panels with gold trim
    c.strokeStyle = 'rgba(255,200,90,.28)'; c.lineWidth = 4;
    for (let x = -Math.ceil(W / 260) * 260; x <= W; x += 260) { c.beginPath(); c.moveTo(x, floorY); c.lineTo(x, -s.vh); c.stroke(); rr(c, x + 34, floorY - 300, 192, 250, 96); c.stroke(); }
    // ceiling lights
    c.save(); c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 30; i++) { const x = (hash(i, 60) - 0.5) * 2 * W, y = -s.vh * (0.35 + hash(i, 61) * 0.6), r = 14 + hash(i, 62) * 34, a = 0.1 + 0.12 * (0.5 + 0.5 * Math.sin(t * 0.003 + i * 2.1));
      c.fillStyle = ['rgba(255,210,90,', 'rgba(255,110,170,', 'rgba(120,220,255,'][i % 3] + a + ')'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
    c.restore();
    // neon signs either side
    for (const [sx, txt, col] of [[-1, '777', '#ff4fa3'], [1, 'WIN', '#3fe0ff']]) {
      const x = sx * Math.max(L.mw / 2 + 150, W * 0.68), y = ny == null ? -L.mh / 2 - 120 : ny, on = Math.sin(t * 0.02 + sx) > -0.92 ? 1 : 0.35;
      c.save(); c.globalAlpha = on; c.shadowColor = col; c.shadowBlur = 26; c.strokeStyle = col; c.lineWidth = 6; rr(c, x - 92, y - 46, 184, 92, 22); c.stroke();
      label(c, txt, x, y + 3, { size: 62, font: FD, fill: '#fff', stroke: col, lw: 5, weight: '400', w: 150 }); c.restore();
    }
    // rows of machines down both sides
    for (const sx of [-1, 1]) for (let i = 3; i >= 0; i--) {
      const sc = 1 - i * 0.13, x = sx * (L.mw / 2 + 150 + i * 190), h = 330 * sc, w = 170 * sc, y = floorY - h;
      c.save(); c.globalAlpha = 1 - i * 0.16;
      const bg = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0); bg.addColorStop(0, '#2b1a5a'); bg.addColorStop(0.5, '#4a2f9a'); bg.addColorStop(1, '#22134a');
      rr(c, x - w / 2, y, w, h, 20 * sc); c.fillStyle = bg; c.fill(); c.lineWidth = 5 * sc; c.strokeStyle = '#d9a441'; c.stroke();
      const hue = (i * 80 + (sx > 0 ? 40 : 200) + Math.floor(t / 400 + i) * 47) % 360;
      rr(c, x - w * 0.36, y + h * 0.16, w * 0.72, h * 0.3, 8 * sc); c.fillStyle = `hsl(${hue} 90% 62%)`; c.fill();
      c.fillStyle = 'rgba(255,255,255,.55)'; for (let k = -1; k <= 1; k++) c.fillRect(x + k * w * 0.22 - w * 0.07, y + h * 0.22, w * 0.14, h * 0.18);
      rr(c, x - w * 0.3, y + h * 0.56, w * 0.6, h * 0.1, 5 * sc); c.fillStyle = '#12061f'; c.fill();
      c.fillStyle = (Math.floor(t / 260) + i) % 2 ? '#ffd23f' : '#7a5a10'; c.beginPath(); c.arc(x, y - 6 * sc, 13 * sc, 0, TAU); c.fill();
      c.fillStyle = '#1a0a2a'; c.fillRect(x - w * 0.4, floorY - 6, w * 0.8, 8);
      c.restore();
    }
    // carpet
    const cg = c.createLinearGradient(0, floorY, 0, s.vh); cg.addColorStop(0, '#3a0818'); cg.addColorStop(1, '#6a1228');
    c.fillStyle = cg; c.fillRect(-W, floorY, W * 2, s.vh - floorY + 60);
    c.save(); c.beginPath(); c.rect(-W, floorY, W * 2, s.vh - floorY + 60); c.clip(); c.strokeStyle = 'rgba(255,200,90,.22)'; c.lineWidth = 4;
    for (let x = -Math.ceil(W / 120) * 120 - 600; x <= W + 600; x += 120) { c.beginPath(); c.moveTo(x, floorY); c.lineTo(x + 500, floorY + 500); c.moveTo(x, floorY); c.lineTo(x - 500, floorY + 500); c.stroke(); }
    c.restore();
    c.fillStyle = '#d9a441'; c.fillRect(-W, floorY - 4, W * 2, 8);
    c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(0, floorY + 14, L.mw * 0.55, 26, 0, 0, TAU); c.fill();
  }

  // =====================================================================
  // 1. THE GAMBLER — slot machine spells the name, then jackpot
  // =====================================================================
  const SYM = ['🍒', '7', '🔔', '💎', '🍋', '★', '🍀', 'BAR'];
  function slotLayout(d) {
    if (d._slot) return d._slot;
    const g = graphemes(d.name).slice(0, 18);
    const n = g.length, rows = n > 9 ? 2 : 1, cols = Math.ceil(n / rows);
    const cell = Math.min(118, 800 / cols);
    const rtl = isRTL(d.name);
    const reels = g.map((ch, i) => {
      const r = Math.floor(i / cols), inRow = r === rows - 1 ? n - cols * (rows - 1) : cols;
      let k = i % cols; if (rtl) k = inRow - 1 - k;
      return { ch, x: (k - (inRow - 1) / 2) * cell, y: (r - (rows - 1) / 2) * cell * 1.08, stop: i === n - 1 ? 5500 : 1950 + (i + 1) * (2550 / Math.max(1, n - 1)) };   // the last one gets a shot of its own
    });
    return (d._slot = { reels, cell, rows, cols, mw: cols * cell + 150, mh: rows * cell * 1.08 + 190 });
  }
  // A gold coin, turning about its upright axis: sx is how much of the face shows (-1..1).
  const bigCoin = (c, x, y, R, sx, txt) => {
    c.save(); c.translate(x, y); const w = Math.max(0.07, Math.abs(sx));
    c.fillStyle = '#8a5a00'; c.beginPath(); c.ellipse(R * 0.08 * (1 - w), 0, R * w + R * 0.05, R, 0, 0, TAU); c.fill();   // the edge
    c.scale(w, 1); const g = c.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R); g.addColorStop(0, '#fff6b0'); g.addColorStop(0.6, '#ffd23f'); g.addColorStop(1, '#e08a00');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill(); c.lineWidth = R * 0.06; c.strokeStyle = '#8a5a00'; c.stroke();
    c.lineWidth = R * 0.035; c.strokeStyle = 'rgba(138,90,0,.7)'; c.beginPath(); c.arc(0, 0, R * 0.8, 0, TAU); c.stroke();
    if (w > 0.3 && txt) label(c, txt, 0, R * 0.06, { size: R * 1.1, font: FD, fill: '#b36b00', stroke: '#fff3a0', lw: R * 0.05, weight: '400', w: R * 1.3 });
    c.restore();
  };
  // A cartoon fist closed round something, the arm going off to the right.
  const fistGrip = (c, x, y, sc, rot, pal) => {   // pal: [light, dark, outline], yellow if none is given
    pal = pal || ['#ffe066', '#f7b21a', '#c47f08'];
    c.save(); c.translate(x, y); c.rotate(rot); c.scale(sc, sc); const hg = c.createLinearGradient(-100, 0, 200, 0); hg.addColorStop(0, pal[0]); hg.addColorStop(1, pal[1]); c.fillStyle = hg; c.strokeStyle = pal[2]; c.lineWidth = 8; c.lineJoin = 'round';
    rr(c, 60, -62, 1400, 124, 56); c.fill(); c.stroke();   // forearm
    rr(c, -100, -112, 220, 224, 76); c.fill(); c.stroke();   // the fist
    for (let k = 0; k < 4; k++) { rr(c, -122, -104 + k * 52, 132, 48, 24); c.fill(); c.stroke(); }   // four fingers over the top
    c.save(); c.translate(-6, 118); c.rotate(-0.45); c.beginPath(); c.ellipse(0, 0, 70, 32, 0, 0, TAU); c.fill(); c.stroke(); c.restore();   // the thumb underneath
    c.restore();
  };
  // The machine's head: lever, sign, chasing bulbs, and the reels that spell the name. Origin: the middle of the reels. o: {jack, pull}
  function slotBody(c, L, t, o) {
    const mw = L.mw, mh = L.mh, jack = o.jack, n = L.reels.length;
    c.save(); c.translate(mw / 2 + 6, 30); c.rotate(lerp(-0.75, 0.75, o.pull || 0));
    c.strokeStyle = '#c9c9d6'; c.lineWidth = 16; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.lineTo(70, -110); c.stroke();
    c.fillStyle = '#ff3355'; c.beginPath(); c.arc(70, -110, 30, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.arc(60, -120, 9, 0, TAU); c.fill(); c.restore();
    const bg = c.createLinearGradient(0, -mh / 2, 0, mh / 2); bg.addColorStop(0, '#ff4d6a'); bg.addColorStop(0.5, '#c2143a'); bg.addColorStop(1, '#7c0a22');
    rr(c, -mw / 2, -mh / 2, mw, mh, 46); c.fillStyle = bg; c.fill(); c.lineWidth = 12; c.strokeStyle = '#ffd23f'; c.stroke();
    rr(c, -190, -mh / 2 - 62, 380, 96, 30); c.fillStyle = '#1c0410'; c.fill(); c.lineWidth = 8; c.strokeStyle = '#ffd23f'; c.stroke();
    label(c, jack ? 'JACKPOT!' : 'LUCKY 7s', 0, -mh / 2 - 12, { size: 64, font: FD, fill: jack && Math.floor(t / 90) % 2 ? '#fff' : '#ffd23f', w: 330, weight: '400' });
    const nb = 30;
    for (let i = 0; i < nb; i++) {
      const per = 2 * (mw + mh), dd = i / nb * per; let bx, by;
      if (dd < mw) { bx = -mw / 2 + dd; by = -mh / 2; } else if (dd < mw + mh) { bx = mw / 2; by = -mh / 2 + dd - mw; } else if (dd < 2 * mw + mh) { bx = mw / 2 - (dd - mw - mh); by = mh / 2; } else { bx = -mw / 2; by = mh / 2 - (dd - 2 * mw - mh); }
      const on = jack ? (i + Math.floor(t / 70)) % 2 : (i + Math.floor(t / 200)) % 3 === 0;
      c.fillStyle = on ? (jack ? `hsl(${(i * 37 + t * 0.4) % 360} 100% 70%)` : '#fff6b0') : '#7a5a10'; c.beginPath(); c.arc(bx, by, 9, 0, TAU); c.fill();
    }
    const ww = mw - 96, wh = L.rows * L.cell * 1.08 + 26;
    rr(c, -ww / 2, -wh / 2 + 18, ww, wh, 20); c.fillStyle = '#12020a'; c.fill();
    for (let i = 0; i < n; i++) {
      const r = L.reels[i], cs = L.cell * 0.9, cx = r.x, cy = r.y + 18, last = i === n - 1;
      c.save(); rr(c, cx - cs / 2, cy - cs / 2, cs, cs, 12); c.clip();
      const g2 = c.createLinearGradient(0, cy - cs / 2, 0, cy + cs / 2); g2.addColorStop(0, '#d9cfa8'); g2.addColorStop(0.5, '#fffdf0'); g2.addColorStop(1, '#d9cfa8');
      c.fillStyle = g2; c.fillRect(cx - cs / 2, cy - cs / 2, cs, cs);
      const rem = Math.max(0, r.stop - Math.max(t, 1300));
      const dist = last ? (rem <= 1000 ? Math.pow(rem / 1000, 1.5) * 3 : 3 + (rem - 1000) * 0.0111) : rem <= 450 ? Math.pow(rem / 450, 2) * 2.5 : 2.5 + (rem - 450) * 0.0111;   // the last one crawls in
      const base = Math.floor(dist), bounce = t >= r.stop ? -10 * Math.sin(seg(t, r.stop, r.stop + 200) * Math.PI) : 0;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      for (let j = -1; j <= 1; j++) {
        const idx = base + j; if (idx < 0) continue;
        const sym = idx === 0 ? r.ch : last && idx === 1 ? '7' : last && idx === 2 ? '💎' : SYM[Math.floor(hash(i * 31 + idx) * SYM.length)];
        const yy = cy + (dist - idx) * cs + bounce, fs = fit(c, sym, cs * 0.8, cs * 0.66, idx === 0 ? FU : FD, idx === 0 ? '700' : '400');
        c.fillStyle = idx === 0 ? '#b30d2c' : '#3b2a55'; if (rem > (last ? 1000 : 450)) c.globalAlpha = 0.75;
        c.fillText(sym, cx, yy + fs * 0.04); c.globalAlpha = 1;
      }
      const fl = t >= r.stop ? 1 - seg(t, r.stop, r.stop + 260) : 0;
      if (fl > 0) { c.fillStyle = `rgba(255,240,150,${fl * 0.85})`; c.fillRect(cx - cs / 2, cy - cs / 2, cs, cs); }
      c.restore();
      if (t >= r.stop) { rr(c, cx - cs / 2, cy - cs / 2, cs, cs, 12); c.lineWidth = 4; c.strokeStyle = jack ? '#ffd23f' : '#8d7a3a'; c.stroke(); }
    }
  }
  // The rest of the cabinet: a lit crest above the sign and, below, a button deck, a belly glass and the coin tray, down to the floor.
  function slotCabinet(c, L, t, topH, baseH, jack) {
    const mw = L.mw, y0 = -L.mh / 2, y1 = L.mh / 2, fl = y1 + baseH, deckH = 96, trayH = Math.min(120, baseH * 0.24);
    const lg = c.createLinearGradient(-mw / 2, 0, mw / 2, 0); lg.addColorStop(0, '#5a0a1c'); lg.addColorStop(0.5, '#a8102e'); lg.addColorStop(1, '#4a0716');
    rr(c, -mw / 2 + 26, y1 - 30, mw - 52, baseH + 8, 22); c.fillStyle = lg; c.fill(); c.lineWidth = 8; c.strokeStyle = '#d9a441'; c.stroke();
    rr(c, -mw / 2 + 4, fl - 28, mw - 8, 28, 8); c.fillStyle = '#2a0410'; c.fill(); c.lineWidth = 5; c.strokeStyle = '#d9a441'; c.stroke();   // plinth
    const gy0 = y1 + deckH + 26, gy1 = fl - 28 - trayH - 40, gh = gy1 - gy0;
    if (gh > 70) {   // belly glass
      rr(c, -mw / 2 + 62, gy0, mw - 124, gh, 18); const gg = c.createLinearGradient(0, gy0, 0, gy1); gg.addColorStop(0, '#2a0f4a'); gg.addColorStop(1, '#12061f'); c.fillStyle = gg; c.fill();
      c.save(); c.clip(); rays(c, 0, gy0 + gh / 2, mw, 14, t * 0.0004, jack ? '#ffd23f' : '#7a3fd0', jack ? 0.4 : 0.25);
      const S7 = Math.min(gh * 0.66, 200, mw * 0.3); for (const k of [-1, 1, 0]) label(c, '7', k * S7 * 0.74, gy0 + gh / 2 + 8 + (jack ? Math.sin(t * 0.012 + k) * 8 : 0), { size: S7 * (k ? 0.8 : 1.05), font: FD, fill: jack && Math.floor(t / 120 + k) % 2 ? '#fff' : '#ff4d6a', stroke: '#ffd23f', lw: 8, weight: '400' });
      c.restore(); rr(c, -mw / 2 + 62, gy0, mw - 124, gh, 18); c.lineWidth = 6; c.strokeStyle = '#ffd23f'; c.stroke();
    }
    const ty = fl - 28 - trayH - 14; rr(c, -mw * 0.32, ty, mw * 0.64, trayH, 16); c.fillStyle = '#12020a'; c.fill(); c.lineWidth = 7; c.strokeStyle = '#c9c9d6'; c.stroke();
    rr(c, -mw * 0.36, ty + trayH - 16, mw * 0.72, 24, 10); c.fillStyle = '#c9c9d6'; c.fill();
    // the deck
    const dg = c.createLinearGradient(0, y1, 0, y1 + deckH); dg.addColorStop(0, '#3a0818'); dg.addColorStop(1, '#7c0a22');
    c.beginPath(); c.moveTo(-mw / 2 + 12, y1 - 6); c.lineTo(mw / 2 - 12, y1 - 6); c.lineTo(mw / 2 + 16, y1 + deckH); c.lineTo(-mw / 2 - 16, y1 + deckH); c.closePath(); c.fillStyle = dg; c.fill(); c.lineWidth = 7; c.strokeStyle = '#d9a441'; c.stroke();
    ['#3fe0ff', '#7dff6a', '#ffd23f'].forEach((col, i) => { const x = -mw * 0.34 + i * mw * 0.13, on = jack ? (i + Math.floor(t / 90)) % 2 : (i + Math.floor(t / 300)) % 3 === 0; c.fillStyle = '#12020a'; c.beginPath(); c.ellipse(x, y1 + 50, 30, 20, 0, 0, TAU); c.fill(); c.globalAlpha = on ? 1 : 0.5; c.fillStyle = col; c.beginPath(); c.ellipse(x, y1 + 45, 25, 16, 0, 0, TAU); c.fill(); c.globalAlpha = 1; });
    rr(c, mw * 0.1, y1 + 24, mw * 0.3, 48, 24); c.fillStyle = jack && Math.floor(t / 90) % 2 ? '#fff' : '#ff3355'; c.fill(); c.lineWidth = 5; c.strokeStyle = '#12020a'; c.stroke(); label(c, 'SPIN', mw * 0.25, y1 + 50, { size: 34, font: FD, fill: '#12020a', weight: '400' });
    // the crest
    const cy = y0 - 40, cw = mw * 0.42, top = y0 - 62 - topH;
    c.beginPath(); c.moveTo(-cw, cy); c.bezierCurveTo(-cw, top - topH * 0.05, cw, top - topH * 0.05, cw, cy); c.closePath();
    const cg = c.createLinearGradient(0, top, 0, cy); cg.addColorStop(0, '#6a1ad6'); cg.addColorStop(1, '#2a0f4a'); c.fillStyle = cg; c.fill(); c.lineWidth = 8; c.strokeStyle = '#ffd23f'; c.stroke();
    for (let i = 1; i < 12; i++) { const p = i / 12, q = 1 - p, bx = q * q * q * -cw + 3 * q * q * p * -cw + 3 * q * p * p * cw + p * p * p * cw, by = q * q * q * cy + 3 * q * q * p * (top - topH * 0.05) + 3 * q * p * p * (top - topH * 0.05) + p * p * p * cy;
      c.fillStyle = (jack ? (i + Math.floor(t / 70)) % 2 : (i + Math.floor(t / 160)) % 4 === 0) ? '#fff6b0' : '#7a5a10'; c.beginPath(); c.arc(bx, by + 14, 8, 0, TAU); c.fill(); }
    const er = cl(topH * 0.3, 26, 86), ey = lerp(top, cy, 0.62) - 6; rays(c, 0, ey, er * 2.1, 12, t * 0.0008, '#ffd23f', 0.5); bigCoin(c, 0, ey, er, jack ? Math.cos(t * 0.012) : 1, '7');
    return { floor: fl, trayY: ty + trayH * 0.35 };
  }

  const gambler = {
    title: 'THE GAMBLER', sub: 'Pushed their luck the hardest', icon: '🎰', reveal: 5900, thumb: 8300, dur: 9000,
    cues(d) {
      const L = slotLayout(d), n = L.reels.length, q = [], PENTA = [0, 2, 4, 7, 9], MOTIF = [0, 4, 7, 12, 7, 4], JT = 5600;
      q.push([0, s => s.noise(0, 5.55, 0.022, 520, 'bandpass', { q: 0.6, sus: true, a: 0.5, rel: 0.2, rev: 0.6 })]);
      for (let t = 1700; t < 4600; t += 330 + hash(t) * 260) q.push([t, s => s.bell(N(84 + [0, 4, 7, 12, 16][Math.floor(hash(t, 1) * 5)]), 0, 0.3, 0.014, { pan: hash(t, 2) > 0.5 ? 0.9 : -0.9, rev: 0.9 })]);
      q.push([0, s => s.pad([N(36), N(43)], 0, 4.7, 0.028, { cut: 320, a: 1.2, rev: 0.3 })]);
      // the coin: it sings on the way down, rings on the plate, rattles inside
      q.push([60, s => s.tone(2400, 0, 0.5, 'sine', 0.03, 3100, { vib: [26, 60], rev: 0.5 })]);
      q.push([560, s => { s.bell(N(100), 0, 0.5, 0.12, { rev: 0.4 }); s.bell(N(107), 0.02, 0.4, 0.07, { rev: 0.4 }); s.noise(0, 0.03, 0.25, 5200, 'bandpass', { q: 2 }); [0.09, 0.15, 0.2, 0.24].forEach((at, k) => s.noise(at, 0.02, 0.12 - k * 0.02, 3000 - k * 400, 'bandpass', { q: 4, pan: k % 2 ? 0.2 : -0.2 })); s.kick(0.02, 0.35, { f: 110, f2: 50, dur: 0.18 }); }]);
      q.push([620, s => { [60, 67, 72].forEach((m, i) => s.brass(N(m), 0, 0.16, 0.09, { pan: (i - 1) * 0.3 })); }]);
      // the lever: a hand lands on it, the ratchet, the thunk at the bottom, and the spring going back
      q.push([960, s => s.noise(0, 0.05, 0.14, 500, 'lowpass', { pan: 0.3 })]);
      q.push([1040, s => { for (let i = 0; i < 6; i++) s.noise(i * 0.034, 0.03, 0.22, 2400 + i * 120, 'bandpass', { q: 3, pan: 0.3, rev: 0.05 }); s.whoosh(0, 0.22, 0.12, 500, 2400, { peak: 0.8 }); }]);
      q.push([1250, s => { s.kick(0, 0.6, { f: 110, f2: 42, dur: 0.22 }); s.noise(0, 0.07, 0.22, 900, 'lowpass'); }]);
      q.push([1300, s => { s.tone(120, 0, 0.5, 'triangle', 0.16, 64, { vib: [17, 30], pan: 0.3 }); s.noise(0, 0.3, 0.08, 700, 'lowpass', { pan: 0.3 }); }]);
      // spinning: mechanical ticks plus a looping tune that steps up each time a reel locks
      for (let t = 1350, k = 0; t < 4680; t += 90, k++) {
        const up = Math.floor(L.reels.filter(r => r.stop <= t).length * 7 / n);
        q.push([t, s => { s.noise(0, 0.025, 0.1, 3000 + (k % 2) * 1000, 'bandpass', { q: 2, pan: k % 2 ? 0.25 : -0.25, rev: 0.04 }); s.tone(N(72 + up + MOTIF[k % 6]), 0, 0.085, 'square', 0.032, null, { rev: 0.2, cut: 3500 }); }]);
      }
      L.reels.forEach((r, i) => { if (i < n - 1) q.push([r.stop, s => { const pan = cl(r.x / 420, -0.8, 0.8); s.kick(0, 0.3, { f: 140, f2: 52, dur: 0.14, pan }); s.noise(0, 0.05, 0.2, 1700, 'bandpass', { pan, rev: 0.1 }); s.bell(N(72 + PENTA[i % 5] + 12 * Math.floor(i / 5)), 0.01, 0.8, 0.11, { pan, rev: 0.4 }); }]); });
      // the last reel: the tune stops. A heartbeat, three slow clicks, one thin rising note.
      [4720, 4980, 5240].forEach((t, k) => q.push([t, s => { s.kick(0, 0.5 + k * 0.08, { f: 62, f2: 36, dur: 0.16 }); s.kick(0.13, 0.36 + k * 0.08, { f: 56, f2: 34, dur: 0.16 }); }]));
      [4737, 5019].forEach(t => q.push([t, s => { s.noise(0, 0.03, 0.2, 2600, 'bandpass', { q: 3 }); s.tone(N(79), 0, 0.09, 'square', 0.04, null, { cut: 3000 }); }]));
      q.push([4720, s => s.tone(N(84), 0, 0.8, 'sine', 0.03, N(91), { sus: true, a: 0.5, rel: 0.05, vib: [7, 14], rev: 0.5 })]);
      q.push([5500, s => { s.kick(0, 0.5, { f: 140, f2: 46, dur: 0.2 }); s.noise(0, 0.06, 0.26, 1700, 'bandpass', { rev: 0.1 }); s.bell(N(84), 0.01, 0.5, 0.13, { rev: 0.4 }); }]);
      // JACKPOT: hit, fanfare, alarm bell
      q.push([JT, s => {
        s.boom(0, 0.5, 1.5); s.cym(0, 2.4, 0.18);
        [[60, 0, 0.13], [64, 0.14, 0.13], [67, 0.28, 0.13], [72, 0.42, 0.95]].forEach(([m, at, len]) => { s.brass(N(m), at, len, 0.17, { pan: -0.2 }); s.brass(N(m + 12), at, len, 0.09, { pan: 0.25 }); });
        s.brass(N(64), 0.42, 0.95, 0.1, { pan: 0.3 }); s.brass(N(67), 0.42, 0.95, 0.1, { pan: -0.3 }); s.brass(N(48), 0.42, 0.95, 0.11);
        for (let i = 0; i < 18; i++) s.bell(N(i % 2 ? 91 : 86), 0.05 + i * 0.07, 0.12, 0.085, { pan: i % 2 ? 0.6 : -0.6, rev: 0.25 });
      }]);
      // coins pouring out and landing, thinning as the pile settles
      for (let t = JT + 120; t < 9000; t += 55 + (t - JT - 120) * 0.055) q.push([t, s => { const p = hash(t) * 2 - 1; s.bell(N(96 + Math.floor(hash(t, 1) * 9)), 0, 0.16, 0.075, { pan: p, rev: 0.3 }); s.noise(0, 0.018, 0.06, 7500, 'highpass', { pan: p, rev: 0.1 }); }]);
      q.push([7200, s => { s.kick(0, 0.4, { f: 120, f2: 40, dur: 0.4 }); s.cym(0, 1.6, 0.1); [48, 60, 64, 67, 72, 76].forEach((m, i) => s.brass(N(m), 0, 1.0, i ? 0.085 : 0.12, { pan: (i - 2.5) * 0.2 })); }]);
      return q;
    },
    draw(s, t, d) {
      // shots: 0 the coin slot, very close: everything goes in · 1 the lever: one hand, one pull · 2 the whole machine: the reels lock one at a time
      //        3 the last reel, crawling · 4 jackpot: it pays out, and the floor fills with gold
      const L = slotLayout(d), n = L.reels.length, JT = 5600, CUTS = [800, 1600, 4700, JT]; let shot = 0; while (shot < 4 && t >= CUTS[shot]) shot++;
      const jack = shot === 4;
      vgrad(s.c, s, jack && Math.floor(t / 110) % 2 ? ['#5a0a1c', '#a8102e', '#3a0512'] : ['#2a0410', '#7a0c24', '#1c030b']);
      const c = begin(s), VW = s.vw, VH = s.vh, all = () => c.fillRect(-VW - 40, -VH - 40, VW * 2 + 80, VH * 2 + 80);
      if (shot === 0) {
        const g = c.createLinearGradient(0, -VH, 0, VH); g.addColorStop(0, '#d21a40'); g.addColorStop(0.5, '#a8102e'); g.addColorStop(1, '#5a0a1c'); c.fillStyle = g; all();
        c.strokeStyle = 'rgba(255,255,255,.05)'; c.lineWidth = 3; for (let y = -VH; y < VH; y += 26) { c.beginPath(); c.moveTo(-VW, y + hash(y) * 8); c.lineTo(VW, y + hash(y, 1) * 8); c.stroke(); }   // brushed metal
        const pw = Math.min(700, VW * 2 - 110), inT = 560, done = t >= inT, pop = back(seg(t, inT + 40, inT + 240)), SY = 97;
        c.save(); c.translate(0, done ? Math.sin((t - inT) * 0.08) * 9 * (1 - seg(t, inT, inT + 220)) : 0);
        const pg = c.createLinearGradient(0, -30, 0, 330); pg.addColorStop(0, '#fff3a0'); pg.addColorStop(0.5, '#ffd23f'); pg.addColorStop(1, '#b97800');
        rr(c, -pw / 2, -30, pw, 360, 46); c.fillStyle = pg; c.fill(); c.lineWidth = 10; c.strokeStyle = '#5a2a00'; c.stroke();
        for (const sx of [-1, 1]) for (const sy of [0, 1]) { const x = sx * (pw / 2 - 40), y = 10 + sy * 280; c.fillStyle = '#b97800'; c.beginPath(); c.arc(x, y, 13, 0, TAU); c.fill(); c.strokeStyle = '#5a2a00'; c.lineWidth = 4; c.beginPath(); c.moveTo(x - 8, y - 5); c.lineTo(x + 8, y + 5); c.stroke(); }
        rr(c, -pw * 0.37, SY - 27, pw * 0.74, 54, 27); c.fillStyle = '#12020a'; c.fill(); c.lineWidth = 6; c.strokeStyle = '#5a2a00'; c.stroke();
        label(c, 'INSERT COIN', 0, 222, { size: 54, font: FD, fill: '#5a2a00', weight: '400', w: pw * 0.7 });
        for (let i = 0; i < 7; i++) { c.fillStyle = done ? (Math.floor(t / 60) % 2 ? '#fff' : '#ff3355') : (i + Math.floor(t / 110)) % 3 === 0 ? '#fff' : '#b97800'; c.beginPath(); c.arc((i - 3) * pw * 0.1, 288, 9, 0, TAU); c.fill(); }
        c.restore();
        // the coin: flipping as it falls, square-on as it goes in
        const fall = seg(t, 40, inT + 70), R = Math.min(200, pw * 0.31), cy = lerp(-VH * 0.9 - R, SY + R + 12, fall * fall), sx = lerp(Math.cos(t * 0.024), 1, seg(t, 300, 470));
        c.save(); c.beginPath(); c.rect(-VW, -VH * 2, VW * 2, VH * 2 + SY); c.clip(); bigCoin(c, 0, cy, R, sx, '7'); c.restore();
        if (done) {
          const p = seg(t, inT, inT + 240); c.strokeStyle = `rgba(255,255,255,${1 - p})`; c.lineWidth = 8; c.lineCap = 'round';
          for (let k = 0; k < 14; k++) { const a = -Math.PI * (k + 0.5) / 14; c.beginPath(); c.moveTo(Math.cos(a) * (70 + p * 200), SY - 20 + Math.sin(a) * (30 + p * 160)); c.lineTo(Math.cos(a) * (130 + p * 330), SY - 20 + Math.sin(a) * (60 + p * 300)); c.stroke(); }
          c.save(); c.translate(0, -250); c.rotate(-0.07); c.scale(pop, pop); label(c, 'ALL IN!', 0, 0, { size: 200, font: FD, fill: '#fff', stroke: '#12020a', lw: 20, weight: '400', w: VW * 2 - 110 }); c.restore();
        }
      } else if (shot === 1) {
        const g = c.createLinearGradient(0, -VH, 0, VH); g.addColorStop(0, '#1a0626'); g.addColorStop(1, '#4a0f38'); c.fillStyle = g; all();
        c.save(); c.globalCompositeOperation = 'lighter'; for (let i = 0; i < 24; i++) { c.fillStyle = ['rgba(255,210,90,', 'rgba(255,110,170,', 'rgba(120,220,255,'][i % 3] + (0.1 + 0.1 * Math.sin(t * 0.004 + i * 2.1)) + ')'; c.beginPath(); c.arc((hash(i, 80) - 0.5) * 2 * VW, (hash(i, 81) - 0.6) * 1.6 * VH, 30 + hash(i, 82) * 70, 0, TAU); c.fill(); } c.restore();
        const grab = eo(seg(t, 800, 1010)), yank = eio(seg(t, 1040, 1250)), rel = (t - 1300) / 300;
        const a = t < 1300 ? lerp(-0.42, 0.98, yank) : -0.42 + 1.4 * Math.exp(-rel * 3.2) * Math.cos(rel * 10), px = -Math.min(170, VW * 0.3), py = Math.min(VH * 0.6, 600), LEN = Math.min(780, py + VH * 0.52);
        const at = an => [px + Math.sin(an) * LEN, py - Math.cos(an) * LEN], [bx, by] = at(a), [rx, ry] = at(0.98), sh = t >= 1250 && t < 1430 ? Math.sin(t * 0.2) * 12 * (1 - seg(t, 1250, 1430)) : 0;
        c.save(); c.translate(0, sh);
        const mg = c.createLinearGradient(0, py - 60, 0, VH); mg.addColorStop(0, '#c2143a'); mg.addColorStop(1, '#5a0a1c'); rr(c, -VW - 80, py - 50, VW + 80 + Math.min(300, VW * 0.5), VH, 46); c.fillStyle = mg; c.fill(); c.lineWidth = 12; c.strokeStyle = '#ffd23f'; c.stroke();
        if (t >= 1040 && t < 1340) { c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineCap = 'round'; for (let k = 0; k < 5; k++) { c.lineWidth = 7 - k; c.beginPath(); c.arc(px, py, LEN - 90 + k * 46, a - Math.PI / 2 - 0.55 - k * 0.05, a - Math.PI / 2 - 0.1); c.stroke(); } }
        c.lineCap = 'round'; c.strokeStyle = '#1d1d2b'; c.lineWidth = 58; c.beginPath(); c.moveTo(px, py); c.lineTo(bx, by); c.stroke(); c.strokeStyle = '#c9c9d6'; c.lineWidth = 44; c.stroke();
        c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 9; c.beginPath(); c.moveTo(px - Math.cos(a) * 10, py - Math.sin(a) * 10); c.lineTo(bx - Math.cos(a) * 10, by - Math.sin(a) * 10); c.stroke();
        c.fillStyle = '#1d1d2b'; c.beginPath(); c.arc(px, py, 96, 0, TAU); c.fill(); c.fillStyle = '#c9c9d6'; c.beginPath(); c.arc(px, py, 84, 0, TAU); c.fill(); c.fillStyle = '#8d8da0'; c.beginPath(); c.arc(px, py, 44, 0, TAU); c.fill();
        const bgd = c.createRadialGradient(bx - 40, by - 44, 10, bx, by, 126); bgd.addColorStop(0, '#ff8a9c'); bgd.addColorStop(0.5, '#ff3355'); bgd.addColorStop(1, '#a00a26');
        c.fillStyle = bgd; c.beginPath(); c.arc(bx, by, 122, 0, TAU); c.fill(); c.lineWidth = 8; c.strokeStyle = '#5a0a1c'; c.stroke(); c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.ellipse(bx - 44, by - 50, 30, 18, -0.6, 0, TAU); c.fill();
        const hx = t < 1300 ? lerp(VW + 460, bx + 30, grab) : rx + 30 + (t - 1300) * 1.7, hy = t < 1300 ? by + lerp(-220, 0, grab) : ry + (t - 1300) * 1.1;
        fistGrip(c, hx, hy, 1.12, t < 1300 ? -0.25 + a * 0.45 : 0.2 + (t - 1300) * 0.001);
        c.restore();
      } else if (shot === 3) {
        const r = L.reels[n - 1], cs = L.cell * 0.9, beat = Math.pow(Math.max(0, Math.sin((t - 4720) / 260 * TAU)), 6), Zc = Math.min(VW * 2 * 0.6, 620) / cs * lerp(1, 1.12, seg(t, 4700, 5500)) * (1 + beat * 0.03);
        c.fillStyle = '#12020a'; all();
        c.save(); c.translate(0, -30); c.scale(Zc, Zc); c.translate(-r.x, -(r.y + 18)); slotBody(c, L, t, { jack: false }); c.restore();
        const hw = cs * Zc / 2 + 26, gp = 0.55 + 0.45 * Math.sin(t * 0.025); c.fillStyle = `rgba(255,210,63,${gp})`; c.strokeStyle = '#5a2a00'; c.lineWidth = 6; c.lineJoin = 'round';
        for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(sx * hw, -30); c.lineTo(sx * (hw + 80), -86); c.lineTo(sx * (hw + 80), 26); c.closePath(); c.fill(); c.stroke(); }
        const vg = c.createRadialGradient(0, -30, hw * 0.9, 0, -30, Math.max(VW, VH) * 1.05); vg.addColorStop(0, 'rgba(10,0,4,0)'); vg.addColorStop(0.5, `rgba(${Math.round(60 + beat * 120)},0,10,.55)`); vg.addColorStop(1, 'rgba(10,0,4,.92)'); c.fillStyle = vg; all();
        const fl = t >= r.stop ? 1 : 0; if (fl) { c.fillStyle = `rgba(255,255,220,${0.35 + 0.65 * seg(t, r.stop, JT)})`; all(); }
      } else {
        // the whole cabinet, sized to stand in the frame: tall on a phone held upright, squat on one held sideways
        const FT = -0.887 * VH, tall = VH > VW * 1.15, TOP = FT + (tall ? 275 : 420), ff = tall ? 0.8 : 0.95,   // the award's title sits over the top of the frame
         need = L.mh + 62 + 70 + 230;
        const k = Math.min(1.5, (2 * VW - 60) / (L.mw + 150), (VH - TOP) * (ff - 0.01) / need), top = TOP / k, span = (VH - TOP) / k * ff, topH = cl((span - need) * 0.3 + 70, 70, 260), yR = top + topH + 62 + L.mh / 2, baseH = top + span - (yR + L.mh / 2);
        const push = shot === 2 ? lerp(1, 1.06, seg(t, 1600, 4700)) : 1, vw = VW / k / push + 40, bot = (VH / k - yR) / push + 40, S2 = { vw, vh: Math.max(-(FT / k - yR), bot) + 120 };
        c.scale(k, k); c.translate(0, yR); c.scale(push, push);
        if (jack) rays(c, 0, 0, 2400, 16, t * 0.0006, '#ffd23f', 0.16 + 0.08 * Math.sin(t * 0.02));
        else casino(c, S2, t, L, L.mh / 2 + baseH, -L.mh / 2 - 62 - topH * 0.55);
        c.save(); c.translate(jack ? Math.sin(t * 0.09) * 9 * (1 - seg(t, JT, JT + 1200)) : 0, 0);
        const cab = slotCabinet(c, L, t, topH, baseH, jack); slotBody(c, L, t, { jack });
        c.restore();
        if (jack) {
          const jp = seg(t, JT, JT + 600), fl = cab.floor, coin = (x, y, w) => { c.fillStyle = '#b97800'; c.beginPath(); c.ellipse(x, y + 3, w, 27, 0, 0, TAU); c.fill(); c.fillStyle = '#ffd23f'; c.beginPath(); c.ellipse(x, y, w, 26, 0, 0, TAU); c.fill(); c.fillStyle = '#fff3a0'; c.beginPath(); c.ellipse(x - w * 0.2, y - 6, w * 0.45, 12, 0, 0, TAU); c.fill(); };
          // out of the tray, in arcs
          for (let i = 0; i < 46; i++) { const t0 = JT + 80 + hash(i, 90) * 1500, age = (t - t0) % 1650; if (t < t0) continue; const vx = (hash(i, 91) - 0.5) * 1.5, vy = -(0.9 + hash(i, 92) * 0.9), x = vx * age, y = cab.trayY + vy * age + 0.0021 * age * age; if (y > bot) continue; coin(x, y, Math.abs(Math.cos(age * 0.012 + i)) * 26 + 3); }
          // the pile: it rises from the bottom of the frame until the machine is knee-deep
          const P = eo(seg(t, JT + 200, JT + 3000)), rise = (bot - fl) + baseH * 0.34, hill = x => 1 - Math.pow(Math.min(1, Math.abs(x) / vw), 1.7) * 0.45, topY = x => bot + 30 - P * rise * hill(x) + Math.sin(x * 0.045) * 9 + Math.sin(x * 0.11 + 2) * 5;
          if (P > 0) {
            const pg = c.createLinearGradient(0, bot - rise, 0, bot); pg.addColorStop(0, '#ffd23f'); pg.addColorStop(1, '#a86b00'); c.fillStyle = pg; c.beginPath(); c.moveTo(-vw, bot + 60); for (let x = -vw; x <= vw; x += 30) c.lineTo(x, topY(x)); c.lineTo(vw, bot + 60); c.closePath(); c.fill();
            for (let i = 0; i < 90; i++) { const x = (hash(i, 95) - 0.5) * 2 * vw, dep = hash(i, 96), y = topY(x) + 6 + dep * dep * P * rise * hill(x) * 0.9; if (y > bot + 30) continue; const w = 22 + hash(i, 97) * 12; c.save(); c.translate(x, y); c.rotate((hash(i, 98) - 0.5) * 0.9); c.fillStyle = '#8a5a00'; c.beginPath(); c.ellipse(0, 4, w, w * 0.42, 0, 0, TAU); c.fill(); c.fillStyle = dep < 0.3 ? '#ffe680' : '#ffd23f'; c.beginPath(); c.ellipse(0, 0, w, w * 0.42, 0, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(-w * 0.25, -w * 0.1, w * 0.4, w * 0.12, 0, 0, TAU); c.fill(); c.restore(); }
            for (let i = 0; i < 8; i++) { const x = (hash(i, 99) - 0.5) * 1.8 * vw, tw = Math.max(0, Math.sin(t * 0.006 + i * 1.7)); sparkle(c, x, topY(x) + 20 + hash(i, 100) * 60, 34 * tw * P, t * 0.002, '#fff'); }
          }
          // the name, across the front of the machine
          const sc = lerp(0.2, 1, elastic(jp)) * Math.min(1.25, (2 * VW / k - 50) / 880);
          c.save(); c.translate(0, L.mh / 2 + 84); c.scale(sc, sc);
          rr(c, -430, -62, 860, 124, 30); c.fillStyle = '#1c0410'; c.fill(); c.lineWidth = 8; c.strokeStyle = '#ffd23f'; c.stroke();
          const gg = c.createLinearGradient(0, -50, 0, 50); gg.addColorStop(0, '#fff6b0'); gg.addColorStop(0.5, '#ffd23f'); gg.addColorStop(1, '#e08a00');
          label(c, d.name, 0, 4, { size: 92, font: FU, fill: gg, stroke: '#5a2a00', lw: 10, w: 800 });
          sweep(c, d.name, 0, 4, 92, FU, 800, ((t - JT - 500) % 1800) / 1100);
          c.restore();
          // and it rains
          for (let i = 0; i < 60; i++) { const t0 = JT + hash(i) * 1700, age = (t - t0) % 2300; if (t < t0) continue; const x = (hash(i, 1) - 0.5) * 2 * vw, y = FT / k - yR - 60 + age * (0.5 + hash(i, 2) * 0.45) + age * age * 0.00016; if (y > topY(x) + 10) continue; coin(x, y, Math.abs(Math.cos(age * 0.011 + i)) * 26 + 3); }
          const f2 = 1 - seg(t, JT, JT + 350); if (f2 > 0) { c.fillStyle = `rgba(255,255,220,${f2 * 0.85})`; c.fillRect(-vw, FT / k - yR - 100, vw * 2, 6000); }
        }
      }
      c.restore();
      const lastCut = shot ? CUTS[shot - 1] : -999, cf = 1 - seg(t, lastCut, lastCut + 70); if (cf > 0 && shot && shot < 4) { s.c.fillStyle = `rgba(0,0,0,${0.8 * cf})`; s.c.fillRect(0, 0, s.W, s.H); }
    },
  };

  // A school corridor in one-point perspective: lockers down both walls, tiled floor, strip lights.
  function hallway(c, s, t) {
    const E = Math.max(s.vw, 560) + 60, bx = 200, bt = -250, bb = 120;
    const yt = bt - (E - bx) * 0.95, yb = bb + (E - bx) * 0.8;
    const at = u => ({ x: lerp(bx, E, u), top: lerp(bt, yt, u), bot: lerp(bb, yb, u) });
    // ceiling with strip lights
    c.fillStyle = '#f4f0e2'; c.beginPath(); c.moveTo(-E, yt); c.lineTo(E, yt); c.lineTo(bx, bt); c.lineTo(-bx, bt); c.fill();
    for (const [u0, u1] of [[0.06, 0.16], [0.3, 0.46], [0.66, 0.9]]) { const a = at(u0), b = at(u1); c.fillStyle = '#fffdf0'; c.beginPath(); c.moveTo(-a.x * 0.3, a.top); c.lineTo(a.x * 0.3, a.top); c.lineTo(b.x * 0.3, b.top); c.lineTo(-b.x * 0.3, b.top); c.fill(); c.strokeStyle = '#d6d0ba'; c.lineWidth = 4; c.stroke(); }
    // floor: polished tiles
    const fg = c.createLinearGradient(0, bb, 0, yb); fg.addColorStop(0, '#b3a27e'); fg.addColorStop(1, '#e6dbbd');
    c.fillStyle = fg; c.beginPath(); c.moveTo(-bx, bb); c.lineTo(bx, bb); c.lineTo(E, yb); c.lineTo(-E, yb); c.fill();
    c.strokeStyle = 'rgba(110,92,60,.35)'; c.lineWidth = 3;
    for (let i = -4; i <= 4; i++) { c.beginPath(); c.moveTo(i * bx / 4, bb); c.lineTo(i * E / 4, yb); c.stroke(); }
    for (let j = 1; j <= 6; j++) { const a = at(Math.pow(j / 6, 1.8)); c.beginPath(); c.moveTo(-a.x, a.bot); c.lineTo(a.x, a.bot); c.stroke(); }
    c.fillStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.moveTo(-40, bb); c.lineTo(40, bb); c.lineTo(E * 0.3, yb); c.lineTo(-E * 0.3, yb); c.fill();
    // end wall with double doors and an exit sign
    c.fillStyle = '#d3dfcb'; c.fillRect(-bx, bt, bx * 2, bb - bt);
    for (const sx of [-1, 1]) { c.fillStyle = '#8a5a33'; c.fillRect(sx > 0 ? 6 : -132, -120, 126, bb + 120); c.fillStyle = '#bfe6ff'; c.fillRect(sx > 0 ? 30 : -108, -96, 78, 90); }
    rr(c, -52, -196, 104, 40, 8); c.fillStyle = '#1f9d55'; c.fill(); label(c, 'EXIT', 0, -175, { size: 26, font: FU, fill: '#fff' });
    // side walls: paint above, lockers below, posters
    for (const sx of [-1, 1]) {
      c.fillStyle = sx < 0 ? '#cfdcc6' : '#c6d5bd'; c.beginPath(); c.moveTo(sx * bx, bt); c.lineTo(sx * E, yt); c.lineTo(sx * E, yb); c.lineTo(sx * bx, bb); c.fill();
      const n = 6;
      for (let i = 0; i < n; i++) {
        const a = at(Math.pow(i / n, 1.5)), b = at(Math.pow((i + 1) / n, 1.5));
        const la = lerp(a.top, a.bot, 0.3), lb = lerp(b.top, b.bot, 0.3);
        c.fillStyle = i % 2 ? '#3f86c9' : '#3577b8'; c.strokeStyle = '#1f4f7c'; c.lineWidth = 4;
        c.beginPath(); c.moveTo(sx * a.x, la); c.lineTo(sx * b.x, lb); c.lineTo(sx * b.x, b.bot); c.lineTo(sx * a.x, a.bot); c.closePath(); c.fill(); c.stroke();
        const px = p => sx * lerp(a.x, b.x, p), py = (p, v) => lerp(lerp(la, a.bot, v), lerp(lb, b.bot, v), p);
        c.strokeStyle = 'rgba(15,45,80,.6)'; c.lineWidth = 3;
        for (let v = 0; v < 3; v++) { c.beginPath(); c.moveTo(px(0.25), py(0.25, 0.07 + v * 0.035)); c.lineTo(px(0.75), py(0.75, 0.07 + v * 0.035)); c.stroke(); }
        c.fillStyle = '#d9dde3'; c.beginPath(); c.arc(px(0.78), py(0.78, 0.5), 3 + 5 * (i + 1) / n, 0, TAU); c.fill();
      }
      // a poster on each wall
      const a = at(0.22), b = at(0.5), ya = lerp(a.top, a.bot, 0.07), yb2 = lerp(b.top, b.bot, 0.07), ha = (a.bot - a.top) * 0.17, hb = (b.bot - b.top) * 0.17;
      c.fillStyle = sx < 0 ? '#ffd23f' : '#ff7a8a'; c.strokeStyle = '#fff'; c.lineWidth = 4;
      c.beginPath(); c.moveTo(sx * a.x, ya); c.lineTo(sx * b.x, yb2); c.lineTo(sx * b.x, yb2 + hb); c.lineTo(sx * a.x, ya + ha); c.closePath(); c.fill(); c.stroke();
    }
  }

  // The nerd: a round yellow face, two front teeth, heavy glasses. Radius 200 at the origin.
  // o: {gy: where the glasses sit (-42 at rest), glint: 0..1 a shine crossing the lenses, soft: the shine only (no white-out), star: 0..1, look: [x, y], blink, grin}
  function nerdFace(c, t, o) {
    const gy = o.gy == null ? -42 : o.gy, glint = o.glint || 0, look = o.look || [0, 0];
    const fg = c.createRadialGradient(-60, -70, 20, 0, 0, 200); fg.addColorStop(0, '#fff07a'); fg.addColorStop(1, '#f7b500');
    c.fillStyle = fg; c.beginPath(); c.arc(0, 0, 200, 0, TAU); c.fill(); c.lineWidth = 8; c.strokeStyle = '#a86b00'; c.stroke();
    c.lineCap = 'round';
    if (o.grin) {   // a wide open grin, the two teeth on top
      c.fillStyle = '#5a3200'; c.beginPath(); c.moveTo(-86, 54); c.quadraticCurveTo(0, 170, 86, 54); c.closePath(); c.fill();
      c.fillStyle = '#fff'; c.strokeStyle = '#cfcfcf'; c.lineWidth = 2.5; rr(c, -26, 56, 24, 32, 6); c.fill(); c.stroke(); rr(c, 2, 56, 24, 32, 6); c.fill(); c.stroke();
      c.strokeStyle = '#5a3200'; c.lineWidth = 9; c.beginPath(); c.moveTo(-86, 54); c.lineTo(86, 54); c.stroke();
    } else {   // closed smile, teeth peeking out under the lip
      c.fillStyle = '#fff'; c.strokeStyle = '#cfcfcf'; c.lineWidth = 2.5; rr(c, -25, 80, 23, 28, 6); c.fill(); c.stroke(); rr(c, 2, 80, 23, 28, 6); c.fill(); c.stroke();
      c.strokeStyle = '#5a3200'; c.lineWidth = 9; c.beginPath(); c.moveTo(-72, 60); c.quadraticCurveTo(0, 112, 72, 60); c.stroke();
    }
    if (o.soft || glint < 0.05 || glint > 0.98) {   // eyes, behind the lenses
      if (o.blink) { c.strokeStyle = '#3a2a1a'; c.lineWidth = 8; for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(sx * 74 - 17, -40); c.quadraticCurveTo(sx * 74, -30, sx * 74 + 17, -40); c.stroke(); } }
      else { c.fillStyle = '#3a2a1a'; c.beginPath(); c.arc(-74 + look[0] * 14, -40 + look[1] * 11, 15, 0, TAU); c.arc(74 + look[0] * 14, -40 + look[1] * 11, 15, 0, TAU); c.fill(); }
    }
    for (const sx of [-1, 1]) {
      const lx = sx * 76; rr(c, lx - 62, gy - 48, 124, 96, 26);
      const white = o.soft ? 0 : cl(Math.sin(glint * Math.PI) * 1.6);
      c.fillStyle = `rgba(${lerp(200, 255, white)},${lerp(235, 255, white)},255,${lerp(0.28, 1, white)})`; c.fill();
      c.save(); c.clip(); const bx = lx - 150 + glint * 300;   // the travelling shine
      if (glint > 0 && glint < 1) { c.fillStyle = 'rgba(255,255,255,1)'; c.beginPath(); c.moveTo(bx - 20, gy - 60); c.lineTo(bx + 30, gy - 60); c.lineTo(bx - 10, gy + 60); c.lineTo(bx - 60, gy + 60); c.fill();
        c.fillStyle = 'rgba(120,200,255,.9)'; c.beginPath(); c.moveTo(bx + 44, gy - 60); c.lineTo(bx + 58, gy - 60); c.lineTo(bx + 18, gy + 60); c.lineTo(bx + 4, gy + 60); c.fill(); }
      c.restore(); rr(c, lx - 62, gy - 48, 124, 96, 26); c.lineWidth = 13; c.strokeStyle = '#1d1d2b'; c.stroke();
    }
    c.strokeStyle = '#1d1d2b'; c.lineWidth = 13; c.beginPath(); c.moveTo(-14, gy - 6); c.lineTo(14, gy - 6); c.stroke();
    const st = o.star || 0; if (st > 0) { sparkle(c, 150, gy - 52, 120 * st, t * 0.004, '#fff'); sparkle(c, 150, gy - 52, 60 * st, -t * 0.006, '#9fe0ff'); }
  }
  // The pushing hand: emoji-style, one finger on the bridge of the glasses. hp: 0 away .. 1 touching.
  function nerdHand(c, hp, gy) {
    c.save(); c.translate(lerp(210, 4, hp), lerp(470, gy + 14, hp)); c.rotate(lerp(-0.75, -0.3, hp));
    const hg = c.createLinearGradient(-30, 0, 100, 0); hg.addColorStop(0, '#ffe066'); hg.addColorStop(1, '#f7b21a');
    c.fillStyle = hg; c.strokeStyle = '#c47f08'; c.lineWidth = 7; c.lineJoin = 'round';
    rr(c, 2, 232, 84, 300, 30); c.fill(); c.stroke(); rr(c, -30, 122, 130, 132, 44); c.fill(); c.stroke();
    c.save(); c.translate(-34, 196); c.rotate(0.5); c.beginPath(); c.ellipse(0, 0, 24, 46, 0, 0, TAU); c.fill(); c.stroke(); c.restore();
    rr(c, -22, 0, 44, 178, 22); c.fill(); c.stroke(); c.fillStyle = hg; c.fillRect(-18, 150, 36, 40);
    c.lineWidth = 5; for (const kx of [40, 66, 90]) { c.beginPath(); c.moveTo(kx - 12, 128); c.quadraticCurveTo(kx - 10, 160, kx - 12, 186); c.stroke(); }
    c.strokeStyle = 'rgba(196,127,8,.55)'; c.beginPath(); c.moveTo(-10, 28); c.lineTo(10, 28); c.stroke();
    c.restore();
  }
  const star5 = (c, x, y, R, rot, fill, stroke) => { c.save(); c.translate(x, y); c.rotate(rot); c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? R * 0.46 : R; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); c.fillStyle = fill; c.fill(); if (stroke) { c.lineJoin = 'round'; c.lineWidth = R * 0.12; c.strokeStyle = stroke; c.stroke(); } c.restore(); };

  // =====================================================================
  // 2. THE SAFE NERD — the glasses, the glint, the sums on the board, the test that comes back A+
  // =====================================================================
  const nerd = {
    title: 'THE SAFE NERD', sub: 'Played it safest', icon: '🤓', reveal: 6500, thumb: 8700, dur: 9000,
    cues() {
      const q = [];
      q.push([0, s => { for (let i = 0; i < 9; i++) s.bell(N(93), i * 0.045, 0.1, 0.035, { pan: -0.5, rev: 0.6 }); }]);   // school bell down the corridor
      q.push([100, s => { s.tone(N(53), 0, 0.2, 'sine', 0.2, N(65)); s.noise(0.13, 0.04, 0.1, 2600, 'bandpass', { rev: 0.2 }); }]);
      [65, 69, 72, 69, 65, 69, 72, 77, 72, 69, 65].forEach((m, i) => q.push([260 + i * 150, s => s.pluck(N(m), 0, 0.28, 0.1, { pan: i % 2 ? 0.25 : -0.25, rev: 0.25 })]));
      q.push([950, s => s.slide(N(86), N(74), 0, 0.42, 0.08, { vib: [9, 28], pan: -0.1 })]);   // the glasses slip
      q.push([1500, s => { s.slide(480, 900, 0, 0.17, 0.07, { vib: [30, 12] }); s.slide(640, 1300, 0.21, 0.2, 0.08, { vib: [30, 12] }); }]);   // two rubbery squeaks up
      q.push([2010, s => { s.noise(0, 0.03, 0.2, 4200, 'bandpass', { q: 3 }); s.pluck(N(89), 0, 0.2, 0.07); s.riser(0, 0.32, 0.12); }]);
      // the glint: sub drop, low drone, and a wide shimmering "shiiing"
      q.push([2330, s => {
        s.kick(0, 0.5, { f: 95, f2: 36, dur: 0.6, rev: 0.3 }); s.tone(N(41), 0, 1.0, 'sawtooth', 0.07, null, { cut: 420, sus: true, a: 0.02, rel: 0.5, rev: 0.4 });
        s.noise(0, 1.1, 0.15, 7500, 'highpass', { rev: 0.7 });
        [96, 103, 108, 115].forEach((m, i) => s.bell(N(m), i * 0.012, 1.7, 0.065, { pan: (i - 1.5) * 0.45, rev: 0.8 }));
      }]);
      q.push([2900, s => { s.bell(N(108), 0, 0.7, 0.06, { pan: 0.5, rev: 0.7 }); s.bell(N(113), 0.07, 0.7, 0.05, { pan: 0.65, rev: 0.7 }); }]);
      // the blackboard: chalk taps for every line, and a busy little tune that climbs while he works it out
      [[3420, 380], [4200, 380], [4620, 280], [4930, 230]].forEach(([t0, len], j) => { for (let u = 0; u < len; u += 52) q.push([t0 + u, s => { s.noise(0, 0.028, 0.085, 2600 + hash(u, j) * 1800, 'bandpass', { q: 3, pan: -0.35 + u / len * 0.7, rev: 0.12 }); if (u % 156 === 0) s.noise(0.01, 0.05, 0.03, 900, 'bandpass', { q: 1 }); }]); });
      [0, 1, 2, 3].forEach(i => q.push([3880 + i * 70, s => s.pluck(N(79 + i * 2), 0, 0.14, 0.08, { pan: (i - 1.5) * 0.3 })]));
      [60, 64, 67, 64, 62, 65, 69, 65, 64, 67, 71, 67, 65, 69, 72, 76].forEach((m, i) => q.push([3400 + i * 96, s => { s.pluck(N(m + 12), 0, 0.16, 0.06, { pan: i % 2 ? 0.3 : -0.3, rev: 0.2 }); if (i % 4 === 0) s.pluck(N(m - 12), 0, 0.3, 0.08); }]));
      q.push([5040, s => { s.whoosh(0, 0.22, 0.08, 900, 3600, { peak: 0.7 }); s.bell(N(96), 0.14, 0.6, 0.1, { rev: 0.5 }); s.bell(N(103), 0.24, 0.8, 0.1, { rev: 0.5 }); }]);
      // the test: the paper slides in, two stamps, one sticker
      q.push([5300, s => s.whoosh(0, 0.16, 0.1, 700, 3200, { peak: 0.6 })]);
      q.push([5470, s => { s.kick(0, 0.75, { f: 105, f2: 40, dur: 0.22 }); s.noise(0, 0.07, 0.3, 600, 'lowpass'); s.noise(0, 0.03, 0.16, 3000, 'bandpass', { q: 1 }); }]);
      q.push([5740, s => { s.kick(0, 0.55, { f: 120, f2: 46, dur: 0.18 }); s.noise(0, 0.06, 0.22, 700, 'lowpass'); }]);
      q.push([5950, s => { s.tone(N(72), 0, 0.09, 'sine', 0.14, N(86)); s.bell(N(100), 0.07, 0.5, 0.09, { rev: 0.5 }); }]);
      // the name arrives: warm chord and a rising glockenspiel run
      q.push([6400, s => { s.whoosh(0, 0.5, 0.08, 400, 2600); s.pad([N(53), N(60), N(65), N(69), N(79)], 0, 2.6, 0.075, { cut: 1700, a: 0.5, rev: 0.5 }); [65, 69, 72, 77, 81, 84].forEach((m, i) => s.pluck(N(m), 0.05 + i * 0.07, 0.6, 0.14, { pan: (i - 2.5) * 0.22, rev: 0.45 })); }]);
      [0, 2, 4, 7, 9].forEach((st, i) => q.push([6950 + i * 150, s => { s.pluck(N(84 + st), 0, 0.3, 0.11, { pan: (i - 2) * 0.3, rev: 0.4 }); s.bell(N(96 + st), 0, 0.3, 0.035, { pan: (i - 2) * 0.3, rev: 0.5 }); }]));   // five gold stars
      q.push([7750, s => { s.kick(0, 0.3, { f: 130, f2: 50, dur: 0.12 }); s.bell(N(103), 0.02, 0.7, 0.09, { rev: 0.5 }); s.bell(N(108), 0.1, 0.9, 0.08, { rev: 0.5 }); }]);   // the A+ badge
      q.push([7400, s => { s.whoosh(0, 0.9, 0.09, 2000, 9500, { rev: 0.45 }); }]);
      q.push([8250, s => { s.pluck(N(77), 0, 0.3, 0.17); s.pluck(N(84), 0.16, 0.7, 0.2, { rev: 0.5 }); s.pluck(N(65), 0.16, 0.7, 0.12, { rev: 0.5 }); s.bell(N(96), 0.16, 0.7, 0.08, { rev: 0.6 }); s.kick(0.16, 0.25); }]);
      return q;
    },
    draw(s, t, d) {
      // shots: 0 the corridor: in he pops, and the glasses slip · 1 close: one finger pushes them back up · 2 the glint
      //        3 the blackboard: he does the sums before he touches a card · 4 the test comes back · 5 the name, top of the class
      const CUTS = [1450, 2330, 3350, 5300, 6300]; let shot = 0; while (shot < 5 && t >= CUTS[shot]) shot++;
      vgrad(s.c, s, shot < 2 ? ['#efe9d2', '#ddd5b6', '#bdb08c'] : ['#bfe6ff', '#dff3ff', '#a9d4ff']);
      const c = begin(s), k0 = Math.min(1.25, (2 * s.vw - 40) / 960); c.scale(k0, k0);
      const VW = s.vw / k0, VH = s.vh / k0, S2 = Object.assign({}, s, { vw: VW, vh: VH }), tall = VH > VW * 1.15, TOP = -0.887 * VH + (tall ? 275 : 420) / k0;   // the award's title sits over the top of the frame
      const all = () => c.fillRect(-VW - 40, -VH - 40, VW * 2 + 80, VH * 2 + 80);
      if (shot <= 2) {
        const gy = -42 + eo(seg(t, 900, 1400)) * 34 - back(seg(t, 1600, 2000)) * 44, pop = back(seg(t, 100, 650)), fy = -110 + (1 - pop) * 60;
        c.save();
        if (shot === 1) { const z = lerp(1.75, 1.95, seg(t, 1450, 2330)); c.scale(z, z); c.translate(0, 150); }   // tight on the glasses
        if (shot < 2) hallway(c, S2, t);
        else {   // the world goes black, and everything rushes at him
          c.fillStyle = '#06081e'; all(); c.strokeStyle = 'rgba(255,255,255,.5)';
          for (let i = 0; i < 44; i++) { const a = hash(i, 5) * TAU, r0 = 360 + hash(i, 6) * 200 - ((t * 0.5) % 80); c.lineWidth = 2 + hash(i, 7) * 5; c.beginPath(); c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0 - 110); c.lineTo(Math.cos(a) * 2400, Math.sin(a) * 2400 - 110); c.stroke(); }
          const z = lerp(1.2, 1.36, seg(t, 2330, 3350)); c.scale(z, z);
        }
        if (pop > 0.02) {
          c.save(); c.translate(0, fy + Math.sin(t * 0.004) * 4); c.scale(pop, pop);
          nerdFace(c, t, { gy, glint: seg(t, 2330, 3300), star: Math.sin(seg(t, 2700, 3350) * Math.PI) });
          const hp = eo(seg(t, 1450, 1750)) - eo(seg(t, 2050, 2330)); if (hp > 0.01) nerdHand(c, hp, gy);
          c.restore();
        }
        c.restore();
        const fl = shot === 2 ? 1 - seg(t, 2330, 2600) : 0; if (fl > 0) { c.fillStyle = `rgba(255,255,255,${fl * 0.55})`; all(); }
      } else if (shot === 3) {
        c.fillStyle = '#d9cfb4'; all();
        const hw = Math.min(VW - 34, 760), bx0 = -hw, bw = hw * 2, by0 = TOP + 34, by1 = Math.min(VH - 150, by0 + 1380), bh = by1 - by0, mw = bw - 110;
        rr(c, bx0 - 22, by0 - 22, bw + 44, bh + 44, 14); c.fillStyle = '#8a5a33'; c.fill(); c.lineWidth = 5; c.strokeStyle = '#5a3a1c'; c.stroke();
        const bg = c.createLinearGradient(0, by0, 0, by1); bg.addColorStop(0, '#2a5e4e'); bg.addColorStop(1, '#1b4035'); rr(c, bx0, by0, bw, bh, 6); c.fillStyle = bg; c.fill();
        c.save(); c.clip(); for (let i = 0; i < 9; i++) { c.fillStyle = 'rgba(255,255,255,.035)'; c.beginPath(); c.ellipse(bx0 + hash(i, 20) * bw, by0 + hash(i, 21) * bh, 160 + hash(i, 22) * 200, 40 + hash(i, 23) * 50, hash(i, 24) - 0.5, 0, TAU); c.fill(); } c.restore();   // old chalk, wiped
        c.fillStyle = '#6e4626'; c.fillRect(bx0 - 34, by1 + 12, bw + 68, 26); c.fillStyle = '#fff'; rr(c, bx0 + 60, by1 - 2, 54, 14, 5); c.fill(); c.fillStyle = '#ffe27a'; rr(c, bx0 + 130, by1 - 2, 40, 14, 5); c.fill(); c.fillStyle = '#3a3a4a'; rr(c, bx0 + bw * 0.34, by1 - 12, 110, 24, 6); c.fill();
        const lh = Math.min(250, bh / 5.6), Y = k => by0 + lh * (0.72 + k);
        const chalk = (text, y, size, t0, len, col) => {   // written left to right, the chalk riding the leading edge
          const p = seg(t, t0, t0 + len); if (p <= 0) return 0;
          c.save(); const fs = fit(c, text, mw, size, FU, '600'), w = c.measureText(text).width;
          c.beginPath(); c.rect(-w / 2 - 14, y - fs, (w + 28) * p, fs * 2); c.clip();
          label(c, text, 3, y + 3, { size: fs, font: FU, fill: 'rgba(255,255,255,.22)', w: mw + 60, weight: '600' }); label(c, text, 0, y, { size: fs, font: FU, fill: col || '#f4f1e4', w: mw + 60, weight: '600' });
          c.restore();
          if (p < 1) { c.save(); c.translate(-w / 2 + w * p, y + Math.sin(t * 0.07) * fs * 0.3); c.rotate(-0.6); rr(c, -7, -40, 16, 50, 5); c.fillStyle = col || '#fff'; c.fill(); c.restore(); }
          return w;
        };
        const w0 = chalk('TO FLIP… OR NOT?', Y(0), Math.min(130, lh * 0.56), 3420, 380); const ul = seg(t, 3800, 3900); if (ul > 0) { c.strokeStyle = '#f4f1e4'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(-w0 / 2, Y(0) + lh * 0.3); c.lineTo(-w0 / 2 + w0 * ul, Y(0) + lh * 0.3 + 5); c.stroke(); }
        ['4', '9', '11', '?'].forEach((n, i) => { const p = back(seg(t, 3880 + i * 70, 4080 + i * 70)); if (p <= 0) return; const cw = Math.min(lh * 0.6, mw / 5.2), x = (i - 1.5) * cw * 1.3; c.save(); c.translate(x, Y(1.08)); c.rotate((hash(i, 30) - 0.5) * 0.14); c.scale(p, p); rr(c, -cw / 2, -cw * 0.7, cw, cw * 1.4, cw * 0.14); c.lineWidth = 6; c.strokeStyle = i === 3 ? '#ffe27a' : '#f4f1e4'; c.stroke(); label(c, n, 0, 4, { size: cw * 0.7, font: FU, fill: i === 3 ? '#ffe27a' : '#f4f1e4', weight: '600' }); c.restore(); });
        chalk('BUST CHANCE = 43%', Y(2.18), Math.min(110, lh * 0.48), 4200, 380);
        chalk('RISK  >  REWARD', Y(3.0), Math.min(110, lh * 0.48), 4620, 280);
        const ws = chalk('ANSWER:  STAY', Y(4.0), Math.min(170, lh * 0.74), 4930, 230, '#ffe27a'), ring = seg(t, 5060, 5260);
        if (ring > 0) { c.strokeStyle = '#ffe27a'; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.ellipse(0, Y(4.0), ws / 2 + 46, lh * 0.5, -0.03, -2.2, -2.2 + ring * TAU * 1.06); c.stroke(); }
        // he watches from the corner, and likes the answer
        const up = eo(seg(t, 3400, 3750)), fz = Math.min(0.62, VW / 800);
        c.save(); c.translate(hw - 170 * fz - 30, by1 + 20 + (1 - up) * 500 + (t > 5100 ? -Math.abs(Math.sin((t - 5100) * 0.016)) * 26 : 0)); c.scale(fz, fz); nerdFace(c, t, { look: [-0.9, -0.9], grin: t > 5080, blink: t % 1700 < 110 }); c.restore();
      } else if (shot === 4) {
        const wg = c.createLinearGradient(0, -VH, 0, VH); wg.addColorStop(0, '#b0793f'); wg.addColorStop(1, '#8a5a2c'); c.fillStyle = wg; all();
        c.strokeStyle = 'rgba(60,30,8,.22)'; c.lineWidth = 4; for (let i = 0; i < 18; i++) { const y = -VH + i * VH / 8.5; c.beginPath(); c.moveTo(-VW - 40, y); c.bezierCurveTo(-VW / 3, y + 30 * Math.sin(i), VW / 3, y - 30 * Math.cos(i * 2), VW + 40, y + 10); c.stroke(); }   // grain
        const s1 = t - 5470, s2 = t - 5740, s3 = t - 5950, shake = (s1 >= 0 && s1 < 170 ? Math.sin(s1 * 0.2) * 14 * (1 - s1 / 170) : 0) + (s2 >= 0 && s2 < 150 ? Math.sin(s2 * 0.2) * 9 * (1 - s2 / 150) : 0);
        const pk = Math.min(1.2, (VW * 2 - 60) / 700, (VH * 0.86 - TOP) / 985), cy = (TOP + VH * 0.86) / 2 + 10, slide = eo(seg(t, 5300, 5450));
        c.save(); c.translate(lerp(-VW * 2.2, 0, slide), cy + shake); c.rotate(-0.045 - (1 - slide) * 0.3); c.scale(pk, pk);
        c.fillStyle = 'rgba(0,0,0,.25)'; rr(c, -336, -466, 700, 960, 10); c.fill(); c.fillStyle = '#fffdf5'; rr(c, -350, -480, 700, 960, 10); c.fill();
        label(c, 'RISK ASSESSMENT', 0, -418, { size: 48, font: FU, fill: '#2a2a3a', w: 600 }); label(c, 'FINAL EXAM  ·  SHOW YOUR WORKING', 0, -372, { size: 22, font: FU, fill: '#8a8a9a', w: 600, weight: '500' });
        c.strokeStyle = '#2a2a3a'; c.lineWidth = 3; c.beginPath(); c.moveTo(-300, -344); c.lineTo(300, -344); c.stroke();
        ['Flip again on five cards?', 'Flip again on six cards?', 'One more? Just one?', 'Everyone else is flipping.', 'What could go wrong?'].forEach((qq, i) => {   // five questions, all answered the same way
          const y = -286 + i * 126; c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = `600 30px ${FU}`; c.fillStyle = '#2a2a3a'; c.fillText((i + 1) + '.  ' + qq, -300, y);
          c.font = `500 25px ${FU}`; c.fillStyle = '#5a5a6a'; c.fillText('FLIP', -236, y + 50); c.fillText('STAY', -56, y + 50);
          c.strokeStyle = '#2a2a3a'; c.lineWidth = 3; c.strokeRect(-280, y + 36, 28, 28); c.strokeRect(-100, y + 36, 28, 28);
          c.strokeStyle = '#1f4fd6'; c.lineWidth = 6; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(-98, y + 48); c.lineTo(-88, y + 62); c.lineTo(-62, y + 26); c.stroke();
        });
        const RED = '#d6202a';
        if (s1 >= 0) { const z = lerp(3, 1, eo(Math.min(1, s1 / 120))); c.save(); c.translate(196, -150); c.rotate(0.2); c.scale(z, z); c.globalAlpha = Math.min(1, s1 / 60) * 0.92; c.strokeStyle = RED; c.lineWidth = 12; c.beginPath(); c.arc(0, 0, 122, 0, TAU); c.stroke(); c.lineWidth = 4; c.beginPath(); c.arc(0, 0, 103, 0, TAU); c.stroke(); label(c, 'A+', 0, 8, { size: 150, font: FD, fill: RED, weight: '400' }); c.restore();
          if (s1 < 320) { c.strokeStyle = `rgba(214,32,42,${0.5 * (1 - s1 / 320)})`; c.lineWidth = 8; c.beginPath(); c.arc(196, -150, 130 + s1 * 0.8, 0, TAU); c.stroke(); } }
        if (s2 >= 0) { const z = lerp(2.6, 1, eo(Math.min(1, s2 / 110))); c.save(); c.translate(120, 392); c.rotate(-0.09); c.scale(z, z); c.globalAlpha = Math.min(1, s2 / 60) * 0.9; rr(c, -196, -54, 392, 108, 14); c.lineWidth = 10; c.strokeStyle = RED; c.stroke(); label(c, '0 BUSTS', 0, 6, { size: 82, font: FD, fill: RED, weight: '400', w: 350 }); c.restore(); }
        if (s3 >= 0) { const p = back(Math.min(1, s3 / 220)); star5(c, -238, 392, 62 * p, -0.2 + (1 - p) * 2, '#ffd23f', '#b97800'); if (s3 < 300) sparkle(c, -190, 350, 70 * Math.sin(s3 / 300 * Math.PI), t * 0.004, '#fff'); }
        c.restore();
      } else {
        // the notebook page, with sums drifting up it
        c.strokeStyle = 'rgba(70,130,220,.18)'; c.lineWidth = 2;
        for (let x = -Math.ceil(VW / 80) * 80; x <= VW; x += 80) { c.beginPath(); c.moveTo(x, -VH); c.lineTo(x, VH); c.stroke(); }
        for (let y = -Math.ceil(VH / 80) * 80; y <= VH; y += 80) { c.beginPath(); c.moveTo(-VW, y); c.lineTo(VW, y); c.stroke(); }
        const M = ['π', '∑', '√', '∞', '%', '÷', '≈', 'x²', '∫', '7'];
        for (let i = 0; i < 16; i++) { const x = (hash(i) - 0.5) * 2 * VW, y = ((hash(i, 1) * 2 * VH - t * (0.02 + hash(i, 2) * 0.03)) % (2 * VH) + 2 * VH) % (2 * VH) - VH; label(c, M[i % M.length], x, y, { size: 54 + hash(i, 3) * 40, font: FU, fill: 'rgba(40,90,190,.2)' }); }
        const plane = (x, y, rot) => { c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = '#fff'; c.strokeStyle = '#7fa6de'; c.lineWidth = 4; c.lineJoin = 'round'; c.beginPath(); c.moveTo(66, 0); c.lineTo(-54, -40); c.lineTo(-32, 0); c.lineTo(-54, 40); c.closePath(); c.fill(); c.stroke(); c.beginPath(); c.moveTo(66, 0); c.lineTo(-32, 0); c.stroke(); c.restore(); };
        for (const k of [0, 1]) { const u = ((t - 6300) / 3300 + k * 0.45) % 1, dir = k ? -1 : 1; plane(dir * lerp(-VW - 140, VW + 140, u), (tall ? (k ? 330 : -600) : (k ? 60 : -360)) + Math.sin(u * 9 + k) * 46, (k ? Math.PI : 0) + dir * Math.cos(u * 9 + k) * 0.22); }
        const PY = tall ? 70 : 250, FY = tall ? -300 : -218, FZ = tall ? 0.9 : 0.62, drop = back(seg(t, 6300, 6700));
        // the desk, on a tall screen: his books, an apple, the pencils
        if (tall) {
          const DY = Math.min(VH - 190, PY + 740) + (1 - eo(seg(t, 6350, 6850))) * 700;
          c.fillStyle = '#b0793f'; c.fillRect(-VW - 40, DY, VW * 2 + 80, VH); c.fillStyle = '#8a5a2c'; c.fillRect(-VW - 40, DY, VW * 2 + 80, 16);
          const book = (x, y, w, h, col, rot) => { c.save(); c.translate(x, y); c.rotate(rot); rr(c, -w / 2, -h / 2, w, h, 9); c.fillStyle = col; c.fill(); c.lineWidth = 5; c.strokeStyle = 'rgba(0,0,0,.3)'; c.stroke(); c.fillStyle = '#fffdf0'; c.fillRect(w / 2 - 30, -h / 2 + 8, 24, h - 16); c.fillStyle = 'rgba(255,255,255,.45)'; c.fillRect(-w / 2 + 22, -h / 2 + 6, 9, h - 12); c.restore(); };
          book(-170, DY - 37, 380, 74, '#3f86c9', 0); book(-150, DY - 108, 330, 68, '#e0533c', 0.015); book(-188, DY - 174, 300, 62, '#3fae6a', -0.02); book(-160, DY - 233, 256, 56, '#8a5ad6', 0.03);
          c.fillStyle = '#e0303c'; c.beginPath(); c.arc(-160, DY - 306, 46, 0, TAU); c.fill(); c.lineWidth = 5; c.strokeStyle = '#8a1420'; c.stroke(); c.strokeStyle = '#5a3a1c'; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.moveTo(-160, DY - 348); c.lineTo(-152, DY - 372); c.stroke(); c.fillStyle = '#3fae6a'; c.beginPath(); c.ellipse(-134, DY - 368, 20, 9, -0.5, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.ellipse(-176, DY - 322, 12, 8, -0.6, 0, TAU); c.fill();
          [['#ffd23f', -0.22, 150], ['#ff7a8a', 0.02, 172], ['#7dd3fc', 0.24, 140]].forEach(([col, rot, len], i) => { c.save(); c.translate(232 + (i - 1) * 26, DY - 120); c.rotate(rot); c.fillStyle = col; c.fillRect(-10, -len, 20, len); c.fillStyle = '#f2d2a0'; c.beginPath(); c.moveTo(-10, -len); c.lineTo(0, -len - 26); c.lineTo(10, -len); c.fill(); c.fillStyle = '#2a2a3a'; c.beginPath(); c.moveTo(-4, -len - 16); c.lineTo(0, -len - 26); c.lineTo(4, -len - 16); c.fill(); c.restore(); });
          c.beginPath(); c.moveTo(160, DY - 150); c.lineTo(304, DY - 150); c.lineTo(290, DY); c.lineTo(174, DY); c.closePath(); c.fillStyle = '#5e8fd6'; c.fill(); c.lineWidth = 5; c.strokeStyle = '#1f4f7c'; c.stroke(); c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(178, DY - 140, 16, 130);
        }
        // the face, top of the page: it nods, it blinks, and every so often a shine crosses the lenses
        const gl = t > 7300 ? ((t - 7300) % 2600) / 650 : 0;
        c.save(); c.translate(0, FY - (1 - drop) * 500 + Math.sin(t * 0.004) * 5); c.rotate(Math.sin(t * 0.0025) * 0.04); c.scale(FZ, FZ); nerdFace(c, t, { grin: t > 6900, blink: t % 2300 < 120, glint: gl < 1 ? gl : 0, soft: true }); c.restore();
        // the name, in polished chrome lettering
        const np = seg(t, 6400, 7300);
        if (np > 0) {
          const size = 150;
          c.save(); c.globalAlpha = cl(np * 2); c.translate(0, PY + (1 - back(np)) * 120);
          rr(c, -470, -100, 940, 200, 40); c.fillStyle = 'rgba(14,26,70,.92)'; c.fill(); c.lineWidth = 6; c.strokeStyle = '#8fd0ff'; c.stroke();
          const g = c.createLinearGradient(0, -70, 0, 70); g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#bfe2ff'); g.addColorStop(0.5, '#5e8fd6'); g.addColorStop(0.56, '#d9efff'); g.addColorStop(1, '#8fb6ee');
          label(c, d.name, 0, 4, { size, font: FU, fill: g, stroke: '#0a1440', lw: 12, w: 860 });
          sweep(c, d.name, 0, 4, size, FU, 860, t < 8700 ? seg(t, 7400, 8400) : ((t - 8700) % 2400) / 1000);
          c.restore();
          // five gold stars, one at a time
          for (let i = 0; i < 5; i++) { const p = back(seg(t, 6950 + i * 150, 7200 + i * 150)); if (p <= 0) continue; const x = (i - 2) * (tall ? 150 : 118), y = tall ? PY + 186 : PY - 222; star5(c, x, y, (tall ? 58 : 42) * p * (1 + 0.06 * Math.sin(t * 0.006 + i)), (1 - p) * 2 + Math.sin(t * 0.003 + i) * 0.08, '#ffd23f', '#b97800'); }
          // and the grade, stuck on the corner
          const bp = back(seg(t, 7750, 7980)); if (bp > 0) { c.save(); c.translate(Math.min(412, VW - 104), PY - 100); c.rotate(0.2 + (1 - bp) * 1.2); c.scale(bp, bp); c.fillStyle = '#fffdf5'; c.beginPath(); c.arc(0, 0, 84, 0, TAU); c.fill(); c.lineWidth = 9; c.strokeStyle = '#d6202a'; c.stroke(); label(c, 'A+', 0, 6, { size: 100, font: FD, fill: '#d6202a', weight: '400' }); c.restore(); }
          for (let i = 0; i < 9; i++) { const tw = Math.max(0, Math.sin(t * 0.004 + i * 1.9)); if (t > 7900) sparkle(c, (hash(i, 9) - 0.5) * 900, PY + (hash(i, 10) - 0.5) * 230, 30 * tw, t * 0.002, '#fff'); }
        }
      }
      c.restore();
      const lastCut = shot ? CUTS[shot - 1] : -999, cf = 1 - seg(t, lastCut, lastCut + 70); if (cf > 0 && shot && shot !== 2) { s.c.fillStyle = `rgba(0,0,0,${0.7 * cf})`; s.c.fillRect(0, 0, s.W, s.H); }
    },
  };

  // =====================================================================
  // 3. THE LUCKIEST — sprout, vines and clovers grow around the name
  // =====================================================================
  const VM = 110;
  function vinePts(d) {
    if (d._v) return d._v;
    const vs = [];
    for (let k = 0; k < 6; k++) {
      const dir = k % 2 ? 1 : -1, a0 = Math.PI / 2 + dir * 0.25, turns = 1.05 + hash(k, 3) * 0.35, pts = [];
      for (let j = 0; j <= VM; j++) {
        const p = j / VM, a = a0 + dir * p * turns * TAU;
        const ex = Math.cos(a) * (470 + 36 * Math.sin(p * 9 + k * 2) - k * 9), ey = 30 + Math.sin(a) * (188 + 22 * Math.cos(p * 7 + k) - k * 4);
        const b = eo(Math.min(1, p * 5));
        pts.push([lerp(0, ex, b) + Math.sin(p * 30 + k) * 5, lerp(318, ey, b)]);
      }
      vs.push(pts);
    }
    return (d._v = vs);
  }
  const luckiest = {
    title: 'THE LUCKIEST', sub: 'Fortune smiled on them', icon: '🍀', reveal: 5600,
    cues() {
      const q = [], LYD = [0, 2, 4, 6, 7, 9, 11];
      // earth and air
      q.push([0, s => { s.pad([N(38), N(45)], 0, 5.6, 0.06, { cut: 520, a: 2, rev: 0.45 }); s.noise(0, 1.3, 0.05, 280, 'lowpass', { sus: true, a: 0.3, rel: 0.6 }); s.whoosh(0.2, 5, 0.04, 500, 1600, { rev: 0.4 }); }]);
      q.push([230, s => { s.kick(0, 0.3, { f: 170, f2: 70, dur: 0.12 }); s.bell(N(79), 0, 0.25, 0.05, { rev: 0.3 }); }]);   // the pot is set down
      // the sprout pushes through and wiggles
      q.push([650, s => { s.tone(N(62), 0, 0.24, 'sine', 0.14, N(74)); s.noise(0, 0.05, 0.08, 1300, 'bandpass'); }]);
      q.push([950, s => { s.slide(900, 1250, 0, 0.1, 0.04, { vib: [25, 15] }); s.slide(1000, 1400, 0.16, 0.1, 0.04, { vib: [25, 15] }); }]);
      // growth: a harp climbing three octaves, with soft pops as leaves open
      for (let i = 0; i < 21; i++) q.push([1250 + i * 172, s => { const pan = Math.sin(i * 1.3) * 0.65; s.pluck(N(62 + LYD[i % 7] + 12 * Math.floor(i / 7)), 0, 1.0, 0.11, { pan, rev: 0.55 }); if (i % 2) s.tone(520 + hash(i) * 500, 0.07, 0.07, 'sine', 0.045, 1500, { pan: -pan, rev: 0.3 }); }]);
      q.push([2500, s => s.pad([N(50), N(57), N(62), N(66), N(69)], 0, 3.1, 0.045, { cut: 900, cut2: 2600, a: 2.3, rel: 0.5, rev: 0.5 })]);
      q.push([4650, s => s.whoosh(0, 0.6, 0.09, 800, 6500, { peak: 0.92 })]);
      // the four-leaf clover: full chord and a bell-tree shimmer
      q.push([5200, s => {
        s.boom(0, 0.3, 1.3); s.cym(0, 2.0, 0.06);
        s.pad([N(50), N(57), N(62), N(66), N(69), N(73), N(76)], 0, 3.6, 0.1, { cut: 2800, a: 0.08, rel: 1.4, rev: 0.6 });
        [86, 90, 93, 98, 102, 105, 110, 114, 110, 105, 102, 98, 93, 98].forEach((m, i) => s.bell(N(m), i * 0.06, 1.4, 0.065, { pan: -0.7 + (i % 7) * 0.23, rev: 0.75 }));
      }]);
      for (let t = 5900; t < 8300; t += 210) q.push([t, s => s.bell(N(98 + LYD[Math.floor(hash(t) * 7)] + (hash(t, 2) > 0.5 ? 12 : 0)), 0, 0.5, 0.028, { pan: hash(t, 1) * 2 - 1, rev: 0.65 })]);
      q.push([7000, s => [74, 78, 81, 86].forEach((m, i) => s.pluck(N(m), i * 0.1, 1.5, 0.09, { pan: (i - 1.5) * 0.3, rev: 0.6 }))]);
      return q;
    },
    draw(s, t, d) {
      // starts as a brown potting shed and turns into the green glade as the plant takes over
      const gp = eio(seg(t, 1300, 4700));
      vgrad(s.c, s, ['#3a2513', '#5a3a1e', '#24160b']);
      s.c.save(); s.c.globalAlpha = gp; vgrad(s.c, s, ['#03231a', '#0a4a30', '#04180f']); s.c.restore();
      const c = begin(s), big = seg(t, 5200, 6200);
      const k0 = Math.min(1.3, (2 * s.vw - 30) / 1080); c.scale(k0, k0); s = Object.assign({}, s, { vw: s.vw / k0, vh: s.vh / k0 });
      if (gp < 1) {   // wooden wall planks, fading away
        c.save(); c.globalAlpha = (1 - gp) * 0.5; c.strokeStyle = '#1c1008'; c.lineWidth = 5;
        for (let x = -Math.ceil(s.vw / 150) * 150; x <= s.vw; x += 150) { c.beginPath(); c.moveTo(x, -s.vh); c.lineTo(x, 446); c.stroke(); }
        c.globalAlpha = (1 - gp) * 0.25; c.fillStyle = '#ffcf8a'; c.beginPath(); c.moveTo(-s.vw, -s.vh); c.lineTo(-s.vw + 420, -s.vh); c.lineTo(160, 446); c.lineTo(-260, 446); c.fill();   // dusty window light
        c.restore();
      }
      // light shafts + fireflies
      c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = gp;
      for (let i = 0; i < 5; i++) { c.fillStyle = `rgba(120,255,170,${0.035 + 0.02 * Math.sin(t * 0.001 + i)})`; c.beginPath(); const x = -500 + i * 230 + Math.sin(t * 0.0004 + i) * 40; c.moveTo(x, -s.vh); c.lineTo(x + 130, -s.vh); c.lineTo(x - 180, s.vh); c.lineTo(x - 380, s.vh); c.fill(); }
      for (let i = 0; i < 26; i++) { const x = (hash(i) - 0.5) * 2 * s.vw + Math.sin(t * 0.001 + i) * 30, y = (hash(i, 1) - 0.5) * 2 * s.vh + Math.cos(t * 0.0013 + i * 2) * 30; c.fillStyle = `rgba(200,255,120,${0.25 + 0.25 * Math.sin(t * 0.004 + i * 3)})`; c.beginPath(); c.arc(x, y, 5, 0, TAU); c.fill(); }
      c.restore();
      const V = vinePts(d), rtl = isRTL(d.name);
      const grow = k => eio(seg(t, 1200 + k * 230, 4700 + k * 110));
      const drawVine = k => {
        const pts = V[k], n = Math.floor(grow(k) * VM); if (n < 2) return;
        c.lineCap = 'round'; c.lineJoin = 'round';
        for (const [w, col] of [[15, '#0c4a26'], [9, '#2fae5b'], [3, '#9cf5ae']]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let j = 1; j <= n; j++) c.lineTo(pts[j][0], pts[j][1]); c.stroke(); }
        for (let j = 7; j <= n; j += 7) { const g = back(seg(n - j, 0, 7)), [x, y] = pts[j]; const side = j % 14 ? 1 : -1; clover(c, x + side * 16, y - 10, (24 + hash(j, k) * 20) * g, hash(j, k + 9) * TAU + Math.sin(t * 0.002 + j) * 0.15, 3, '#39c46a', '#0c4a26'); }
      };
      // the bench and the terracotta pot everything grows out of
      c.fillStyle = gp < 0.5 ? '#3a2413' : '#1f2a14'; c.fillRect(-s.vw, 446, s.vw * 2, s.vh);
      c.fillStyle = gp < 0.5 ? '#5a3a1e' : '#2f4a22'; c.fillRect(-s.vw, 446, s.vw * 2, 12);
      const pp = back(seg(t, 0, 450));
      c.save(); c.translate(0, 446); c.scale(pp, pp); c.translate(0, -446);
      c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(0, 450, 130, 16, 0, 0, TAU); c.fill();
      const tg = c.createLinearGradient(-120, 0, 120, 0); tg.addColorStop(0, '#9c4a22'); tg.addColorStop(0.35, '#e0763c'); tg.addColorStop(0.6, '#c95f2c'); tg.addColorStop(1, '#7c3616');
      c.fillStyle = tg; c.strokeStyle = '#5a2710'; c.lineWidth = 6; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(-98, 350); c.lineTo(98, 350); c.lineTo(72, 446); c.lineTo(-72, 446); c.closePath(); c.fill(); c.stroke();
      rr(c, -118, 318, 236, 38, 10); c.fill(); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.18)'; rr(c, -62, 362, 16, 70, 8); c.fill();
      c.fillStyle = '#3b2412'; c.beginPath(); c.ellipse(0, 322, 104, 13, 0, 0, TAU); c.fill();
      c.fillStyle = '#5a3a1e'; c.beginPath(); c.ellipse(-10, 320, 70, 8, 0, 0, TAU); c.fill();
      c.restore();
      const sp = eo(seg(t, 300, 1200)), wig = Math.sin(t * 0.012) * 0.12 * (1 - seg(t, 900, 1600));
      if (sp > 0) { c.save(); c.translate(0, 322); c.rotate(wig); c.strokeStyle = '#2fae5b'; c.lineWidth = 12; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(14, -40 * sp, 0, -80 * sp); c.stroke();
        for (const sx of [-1, 1]) { c.save(); c.translate(0, -80 * sp); c.rotate(sx * lerp(0.1, 1.05, back(seg(t, 700, 1300)))); c.fillStyle = '#58d97e'; c.beginPath(); c.ellipse(0, -30 * sp, 17 * sp, 36 * sp, 0, 0, TAU); c.fill(); c.restore(); }
        c.restore(); }
      for (const k of [0, 1, 2]) drawVine(k);
      // the name, revealed as the growth passes over it
      const np = eio(seg(t, 2500, 5000)), size = 150, maxW = 610;
      if (np > 0) {
        c.save(); c.beginPath(); const half = 330, x0 = rtl ? half - np * 2 * half : -half; c.rect(x0 - 30, -120, np * 2 * half + 60, 300); c.clip();
        const g = c.createLinearGradient(0, -50, 0, 110); g.addColorStop(0, '#f4ffd9'); g.addColorStop(0.5, '#a8f29a'); g.addColorStop(1, '#43c267');
        label(c, d.name, 0, 30, { size, font: FU, fill: g, stroke: '#07351c', lw: 16, w: maxW });
        if (big > 0) { c.save(); c.globalAlpha = big; label(c, d.name, 0, 30, { size, font: FU, fill: 'rgba(0,0,0,0)', stroke: '#ffd23f', lw: 4, w: maxW }); c.restore(); sweep(c, d.name, 0, 30, size, FU, maxW, ((t - 5600) % 2200) / 1100); }
        c.restore();
        if (np < 1) { const ex = rtl ? 330 - np * 660 : -330 + np * 660; for (let i = 0; i < 5; i++) clover(c, ex + Math.sin(t * 0.02 + i) * 16, -60 + i * 46, 18, t * 0.004 + i, 3, '#7dffa0'); }
      }
      for (const k of [3, 4, 5]) drawVine(k);
      // the four-leaf finale
      if (big > 0) {
        const cy = -260, sc = elastic(big);
        c.save(); c.globalCompositeOperation = 'lighter';
        const gl = c.createRadialGradient(0, cy, 10, 0, cy, 340); gl.addColorStop(0, `rgba(130,255,160,${0.55 * big * (0.8 + 0.2 * Math.sin(t * 0.006))})`); gl.addColorStop(1, 'rgba(130,255,160,0)');
        c.fillStyle = gl; c.fillRect(-400, cy - 400, 800, 800); c.restore();
        rays(c, 0, cy, 420, 12, t * 0.0005, '#b8ffcf', 0.12 * big);
        c.strokeStyle = '#1f8f47'; c.lineWidth = 12; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, cy); c.quadraticCurveTo(40, cy + 80 * sc, 10, cy + 150 * sc); c.stroke();
        clover(c, 0, cy, 118 * sc, Math.PI / 4 + (1 - sc) * 3 + Math.sin(t * 0.002) * 0.05, 4, '#2fd06a', '#0b5c2c');
        clover(c, 0, cy, 70 * sc, Math.PI / 4 + (1 - sc) * 3 + Math.sin(t * 0.002) * 0.05, 4, '#7df5a0');
        for (let i = 0; i < 46; i++) {   // emerald particles
          const age = ((t - 5200) * (0.00022 + hash(i, 2) * 0.0002) + hash(i)) % 1;
          const x = (hash(i, 1) - 0.5) * 1100 + Math.sin(age * 8 + i) * 30, y = 420 - age * 900, r = (8 + hash(i, 3) * 12) * Math.sin(age * Math.PI);
          c.fillStyle = i % 3 ? '#4dffa0' : '#d6ffe2'; c.save(); c.translate(x, y); c.rotate(age * 6 + i); c.beginPath(); c.moveTo(0, -r); c.lineTo(r * 0.6, 0); c.lineTo(0, r); c.lineTo(-r * 0.6, 0); c.fill(); c.restore();
        }
      }
      c.restore();
    },
  };

  // ----- graveyard props -----
  function deadTree(c, x, y, sc, flip, t) {
    c.save(); c.translate(x, y); c.scale(sc * flip, sc);
    const sway = Math.sin(t * 0.0009 + x) * 0.012;
    c.fillStyle = '#0a0818'; c.strokeStyle = '#0a0818'; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(-34, 70); c.bezierCurveTo(-22, 20, -40, -40, -18, -110); c.bezierCurveTo(-12, -170, -2, -200, 10, -250); c.lineTo(26, -246);
    c.bezierCurveTo(22, -190, 30, -150, 24, -100); c.bezierCurveTo(20, -40, 44, 10, 46, 70); c.closePath(); c.fill();
    for (const [a, b] of [[-34, -78], [46, 96], [0, -26]]) { c.lineWidth = 14; c.beginPath(); c.moveTo(a * 0.6, 58); c.quadraticCurveTo(a, 74, b, 78); c.stroke(); }
    const br = (x0, y0, ang, len, w, depth, seed) => {
      const x1 = x0 + Math.cos(ang) * len, y1 = y0 + Math.sin(ang) * len;
      c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(x0 + Math.cos(ang + 0.35) * len * 0.5, y0 + Math.sin(ang + 0.35) * len * 0.5, x1, y1); c.stroke();
      if (depth > 0) {
        br(x1, y1, ang - 0.45 - hash(seed) * 0.3 + sway * depth * 4, len * 0.68, w * 0.62, depth - 1, seed * 2 + 1);
        br(x1, y1, ang + 0.4 + hash(seed, 1) * 0.35 + sway * depth * 4, len * 0.6, w * 0.58, depth - 1, seed * 2 + 2);
        if (depth > 1 && hash(seed, 2) > 0.4) br((x0 + x1) / 2, (y0 + y1) / 2, ang + (hash(seed, 3) > 0.5 ? 0.9 : -0.9), len * 0.45, w * 0.4, depth - 2, seed * 3 + 7);
      }
    };
    br(-6, -120, -2.5, 120, 16, 3, 1); br(16, -170, -0.6, 130, 15, 3, 2); br(12, -246, -1.5, 110, 13, 3, 3); br(-14, -60, -2.9, 70, 10, 2, 4);
    c.fillStyle = '#1f1b3a'; c.beginPath(); c.ellipse(8, -70, 10, 17, 0.2, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(40,36,70,.9)'; c.lineWidth = 3; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(-20 + i * 11, 40 - i * 30); c.quadraticCurveTo(-8 + i * 9, 20 - i * 30, -16 + i * 12, -10 - i * 30); c.stroke(); }
    c.strokeStyle = 'rgba(70,105,80,.55)'; c.lineWidth = 3;   // hanging moss
    for (let i = 0; i < 7; i++) { const mx = -150 + i * 52, my = -250 + hash(i, 70) * 60; c.beginPath(); c.moveTo(mx, my); c.quadraticCurveTo(mx + Math.sin(t * 0.002 + i) * 8, my + 30, mx + Math.sin(t * 0.002 + i) * 12, my + 46 + hash(i, 71) * 30); c.stroke(); }
    c.restore();
  }
  // A skeleton arm, origin at the elbow end, pointing up. curl 0..1 closes the fingers.
  function boneArm(c, x, y, sc, ang, curl, out) {
    if (out <= 0.01) return;
    c.save(); c.translate(x, y); c.rotate(ang); c.scale(sc, sc);
    c.beginPath(); c.rect(-220, -420, 440, 432); c.clip(); c.translate(0, (1 - out) * 230);
    c.lineCap = 'round';
    const bone = (x0, y0, x1, y1, w) => {
      c.strokeStyle = '#2a2438'; c.lineWidth = w + 6; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
      c.fillStyle = '#2a2438'; c.beginPath(); c.arc(x0, y0, w * 0.8 + 3, 0, TAU); c.arc(x1, y1, w * 0.8 + 3, 0, TAU); c.fill();
      c.strokeStyle = '#efe9d6'; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
      c.fillStyle = '#efe9d6'; c.beginPath(); c.arc(x0, y0, w * 0.8, 0, TAU); c.arc(x1, y1, w * 0.8, 0, TAU); c.fill();
    };
    bone(-9, 40, -9, -120, 9); bone(9, 40, 9, -120, 9);
    for (let i = 0; i < 4; i++) { c.fillStyle = '#2a2438'; c.beginPath(); c.arc(-15 + i * 10, -134, 8, 0, TAU); c.fill(); c.fillStyle = '#efe9d6'; c.beginPath(); c.arc(-15 + i * 10, -134, 5.5, 0, TAU); c.fill(); }
    [[-22, -0.75, [26, 20]], [-11, -0.22, [36, 26, 19]], [0, 0, [40, 28, 20]], [11, 0.2, [36, 25, 18]], [21, 0.48, [28, 20, 15]]].forEach(([fx, fa, segs], i) => {
      c.save(); c.translate(fx, -144); c.rotate(fa * (1 - curl * 0.5));
      for (const len of segs) { bone(0, 0, 0, -len, 5.5); c.translate(0, -len); c.rotate((i === 0 ? -1 : 1) * curl * (0.75 + i * 0.05)); }
      c.restore();
    });
    c.restore();
  }
  function crow(c, x, y, sc, t) {
    c.save(); c.translate(x, y + Math.abs(Math.sin(t * 0.004)) * -3); c.scale(sc, sc); c.fillStyle = '#07060f';
    c.beginPath(); c.ellipse(0, -20, 30, 19, -0.25, 0, TAU); c.fill();
    c.beginPath(); c.arc(24, -36, 13, 0, TAU); c.fill();
    c.beginPath(); c.moveTo(34, -40); c.lineTo(56, -33); c.lineTo(34, -29); c.fill();
    c.beginPath(); c.moveTo(-24, -24); c.lineTo(-62, -8); c.lineTo(-22, -8); c.fill();
    c.strokeStyle = '#07060f'; c.lineWidth = 3; c.beginPath(); c.moveTo(-4, -4); c.lineTo(-4, 6); c.moveTo(8, -4); c.lineTo(8, 6); c.stroke();
    c.fillStyle = Math.sin(t * 0.0021) > 0.96 ? '#07060f' : '#fff'; c.beginPath(); c.arc(28, -39, 2.6, 0, TAU); c.fill();
    c.restore();
  }

  // Three bad omens, one after another, each on screen for less than half a second: a black cat, a broken mirror, a pair of sevens.
  function unluckyOmens(s, t) {
    const k = Math.max(0, Math.min(2, Math.floor(t / 433))), u = (t - k * 433) / 433;   // a first frame can arrive a moment before time zero
    vgrad(s.c, s, [['#0e0b22', '#2b2350', '#15122a'], ['#1a1030', '#3a1f55', '#170f2a'], ['#0b2a1c', '#145238', '#0a1f16']][k]);
    const c = begin(s), Z = Math.min(1, s.vw / 470); c.scale(Z, Z); const VW = s.vw / Z, pop = back(Math.min(1, u * 3.4));
    c.translate((1 - Math.min(1, u * 4)) * 16 * Math.sin(t * 0.3), 0); c.lineCap = 'round'; c.lineJoin = 'round';
    if (k === 0) {
      c.fillStyle = 'rgba(255,250,210,.14)'; c.beginPath(); c.arc(40, -70, 330, 0, TAU); c.fill(); c.fillStyle = '#f6efc0'; c.beginPath(); c.arc(40, -70, 250, 0, TAU); c.fill();
      c.save(); c.translate(30, 0); c.scale(pop, pop); c.strokeStyle = '#07060f'; c.fillStyle = '#07060f';
      c.lineWidth = 116; c.beginPath(); c.moveTo(-120, 70); c.quadraticCurveTo(10, -190, 150, 70); c.stroke();   // the back, arched
      c.lineWidth = 36; for (const [a, b] of [[-150, -164], [-96, -90], [120, 112], [170, 184]]) { c.beginPath(); c.moveTo(a, 70); c.lineTo(b, 214); c.stroke(); }
      c.lineWidth = 30; c.beginPath(); c.moveTo(170, 20); c.bezierCurveTo(280, -40, 200, -170, 280, -250); c.stroke();   // tail, straight up
      c.beginPath(); c.arc(-196, -6, 76, 0, TAU); c.fill(); c.beginPath(); c.moveTo(-262, -44); c.lineTo(-268, -134); c.lineTo(-204, -76); c.fill(); c.beginPath(); c.moveTo(-180, -78); c.lineTo(-146, -146); c.lineTo(-128, -46); c.fill();
      for (let i = 0; i < 7; i++) { const p = i / 6, x = lerp(-90, 120, p), y = 70 - 4 * 130 * p * (1 - p) * 1.02 - 56; c.beginPath(); c.moveTo(x - 16, y + 14); c.lineTo(x + 4, y - 34); c.lineTo(x + 20, y + 14); c.fill(); }   // fur on end
      c.fillStyle = '#7dff6a'; c.shadowColor = '#7dff6a'; c.shadowBlur = 24; for (const ex of [-226, -168]) { c.beginPath(); c.ellipse(ex, -12, 17, 11, ex < -200 ? 0.25 : -0.25, 0, TAU); c.fill(); } c.shadowBlur = 0;
      c.fillStyle = '#07060f'; for (const ex of [-226, -168]) { c.beginPath(); c.ellipse(ex, -12, 3.5, 10, 0, 0, TAU); c.fill(); }
      c.restore();
    } else if (k === 1) {
      c.save(); c.translate(0, -40); c.scale(pop, pop);
      c.beginPath(); c.ellipse(0, 0, 232, 300, 0, 0, TAU); c.fillStyle = '#d9a441'; c.fill(); c.lineWidth = 8; c.strokeStyle = '#7a5310'; c.stroke();
      c.beginPath(); c.ellipse(0, 0, 196, 264, 0, 0, TAU); const mg = c.createLinearGradient(-200, -260, 200, 260); mg.addColorStop(0, '#eef4ff'); mg.addColorStop(0.5, '#9fb2d6'); mg.addColorStop(1, '#5d6f9a'); c.fillStyle = mg; c.fill(); c.strokeStyle = '#7a5310'; c.lineWidth = 5; c.stroke();
      c.save(); c.clip(); c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.moveTo(-200, -120); c.lineTo(-40, -280); c.lineTo(40, -280); c.lineTo(-200, -20); c.fill();
      const g = Math.min(1, u * 3.2), ox = 30, oy = -30; c.strokeStyle = '#1a1030'; c.lineWidth = 6;
      for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + hash(i, 7) * 0.4, L = (150 + hash(i, 8) * 220) * g; c.beginPath(); c.moveTo(ox, oy); c.lineTo(ox + Math.cos(a + 0.12) * L * 0.5, oy + Math.sin(a + 0.12) * L * 0.5); c.lineTo(ox + Math.cos(a) * L, oy + Math.sin(a) * L); c.stroke(); if (i % 2) { c.beginPath(); c.moveTo(ox + Math.cos(a + 0.12) * L * 0.5, oy + Math.sin(a + 0.12) * L * 0.5); c.lineTo(ox + Math.cos(a + 0.5) * L * 0.72, oy + Math.sin(a + 0.5) * L * 0.72); c.stroke(); } }
      c.fillStyle = '#1a1030'; c.beginPath(); c.arc(ox, oy, 16 * g, 0, TAU); c.fill(); c.restore();
      if (u > 0.3) { const f = (u - 0.3) / 0.7; c.save(); c.translate(90 + f * 40, 150 + f * f * 420); c.rotate(f * 2.4); c.fillStyle = '#cfdcf5'; c.strokeStyle = '#1a1030'; c.lineWidth = 5; c.beginPath(); c.moveTo(-40, -30); c.lineTo(46, -10); c.lineTo(-6, 54); c.closePath(); c.fill(); c.stroke(); c.restore(); }   // a piece of it lets go
      c.restore();
    } else {
      c.save(); c.translate(0, -40); c.scale(pop, pop); const cw = Math.min(250, VW * 0.5);
      gameCard(c, -cw * 0.56, 0, cw, '7', 150, -0.1); gameCard(c, cw * 0.56, 10, cw, '7', 150, 0.08);
      const st = back(Math.min(1, Math.max(0, u - 0.3) * 4)); if (st > 0) { c.save(); c.rotate(-0.16); c.scale(lerp(2.4, 1, st), lerp(2.4, 1, st)); c.globalAlpha = Math.min(1, st * 1.5); rr(c, -cw * 1.1, -cw * 0.36, cw * 2.2, cw * 0.72, 18); c.fillStyle = 'rgba(214,32,42,.2)'; c.fill(); c.lineWidth = 14; c.strokeStyle = '#ff3b4a'; c.stroke(); label(c, 'BUST', 0, 8, { size: cw * 0.62, font: FD, fill: '#ff3b4a', stroke: '#2a0606', lw: 8, weight: '400' }); c.restore(); }
      c.restore();
    }
    label(c, ['A BLACK CAT…', 'A BROKEN MIRROR…', '…AND TWO SEVENS'][k], 0, 350, { size: 72, font: FD, fill: '#fff', stroke: '#07060f', lw: 12, weight: '400', w: VW * 2 - 80 });
    c.restore();
    const cf = 1 - Math.min(1, u * 433 / 60); if (cf > 0) { s.c.fillStyle = `rgba(255,255,255,${0.6 * cf})`; s.c.fillRect(0, 0, s.W, s.H); }
  }
  // From the bottom of the grave, looking up: a rectangle of night, two shovels, and the dirt coming down until there is nothing left to see.
  function unluckyPOV(s, t) {
    s.c.fillStyle = '#05030a'; s.c.fillRect(0, 0, s.W, s.H);
    const c = begin(s), Z = Math.min(1, s.vw / 470); c.scale(Z, Z); const VW = s.vw / Z, VH = s.vh / Z, u = seg(t, 2600, 3700), ow = Math.min(VW * 0.6, 320), oh = Math.min(VH * 0.42, 430), oy = -70;
    const wg = c.createRadialGradient(0, oy, ow * 0.8, 0, oy, Math.max(VW, VH) * 1.2); wg.addColorStop(0, '#4a2e16'); wg.addColorStop(0.5, '#24160b'); wg.addColorStop(1, '#05030a'); c.fillStyle = wg; c.fillRect(-VW - 60, -VH - 60, VW * 2 + 120, VH * 2 + 120);
    c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 7; for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.beginPath(); c.moveTo(sx * ow, oy + sy * oh); c.lineTo(sx * (VW + 60), oy + sy * (VH + 400)); c.stroke(); }
    c.strokeStyle = 'rgba(110,72,38,.35)'; c.lineWidth = 5; for (let k = 1; k < 5; k++) { const e = 1 + k * 0.42; rr(c, -ow * e, oy - oh * e, ow * 2 * e, oh * 2 * e, 30 * e); c.stroke(); }   // layers of earth, nearer and nearer
    for (let i = 0; i < 14; i++) { c.fillStyle = 'rgba(210,200,180,.5)'; c.beginPath(); c.ellipse((hash(i, 60) - 0.5) * 2 * VW, oy + (hash(i, 61) - 0.5) * 2 * VH, 10 + hash(i, 62) * 14, 6, hash(i, 63) * 3, 0, TAU); c.fill(); }   // stones in the wall
    c.save(); rr(c, -ow, oy - oh, ow * 2, oh * 2, 34); c.clip();
    const sg = c.createLinearGradient(0, oy - oh, 0, oy + oh); sg.addColorStop(0, '#0e0b22'); sg.addColorStop(1, '#2f2760'); c.fillStyle = sg; c.fillRect(-ow, oy - oh, ow * 2, oh * 2);
    c.fillStyle = 'rgba(255,250,210,.14)'; c.beginPath(); c.arc(-ow * 0.3, oy - oh * 0.4, 100, 0, TAU); c.fill(); c.fillStyle = '#f6efc0'; c.beginPath(); c.arc(-ow * 0.3, oy - oh * 0.4, 62, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(190,200,255,.4)'; c.lineWidth = 3; for (let i = 0; i < 26; i++) { const x = (hash(i, 50) - 0.5) * 2 * ow, y = oy - oh + ((hash(i, 51) * 2 * oh + t * (1.2 + hash(i, 52))) % (2 * oh)); c.beginPath(); c.moveTo(x, y); c.lineTo(x - 5, y + 30); c.stroke(); }
    for (const sx of [-1, 1]) {   // a shovel over each edge, taking turns
      const ph = ((t - 2600) / 440 + (sx > 0 ? 0.5 : 0)) % 1, tip = Math.sin(ph * Math.PI);
      c.save(); c.translate(sx * (ow + 50 - tip * 120), oy - oh * 0.1 + (sx > 0 ? 70 : -60)); c.rotate(sx * (0.5 - tip * 1.0)); c.fillStyle = '#b9bccb'; c.strokeStyle = '#3a3d4d'; c.lineWidth = 5; c.beginPath(); c.moveTo(0, -46); c.lineTo(-sx * 96, -38); c.quadraticCurveTo(-sx * 140, 0, -sx * 96, 38); c.lineTo(0, 46); c.closePath(); c.fill(); c.stroke(); c.strokeStyle = '#9a6a3a'; c.lineWidth = 20; c.beginPath(); c.moveTo(0, 0); c.lineTo(sx * 300, 0); c.stroke(); c.restore();
    }
    c.restore();
    rr(c, -ow, oy - oh, ow * 2, oh * 2, 34); c.lineWidth = 12; c.strokeStyle = '#6b4526'; c.stroke();
    for (let i = 0; i < 22; i++) {   // each shovelful comes straight at the lens, and stays there
      const ti = 2690 + i * 44, p = (t - ti) / 420; if (p <= 0) continue; const q = Math.min(1, p), sx = i % 2 ? 1 : -1, tx = (hash(i, 70) - 0.5) * 1.9 * VW, ty = oy + (hash(i, 71) - 0.5) * 1.7 * VH, R = lerp(18, 170 + hash(i, 72) * 150, q * q);
      const x = lerp(sx * ow * 0.7, tx, eo(q)), y = lerp(oy - oh * 0.2, ty, q * q) - Math.sin(q * Math.PI) * 80;
      c.fillStyle = ['#3d2713', '#2e1c0d', '#4a2e16'][i % 3]; c.beginPath(); for (let k = 0; k < 9; k++) { const a = k / 9 * TAU, r = R * (0.8 + hash(i * 9 + k, 73) * 0.35); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); c.fill();
      c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.arc(x + R * 0.2, y + R * 0.2, R * 0.5, 0, TAU); c.fill();
    }
    c.fillStyle = `rgba(5,3,10,${Math.min(1, u * u * 0.8 + seg(t, 3560, 3700))})`; c.fillRect(-VW - 60, -VH - 60, VW * 2 + 120, VH * 2 + 120);
    c.restore();
  }

  // =====================================================================
  // 4. THE UNLUCKIEST — three omens, their luck in a box, the dirt, the arm, the stone with the name cut into it, sad trombone
  // =====================================================================
  // This scene was written against a nine-second clock and then given room to breathe. These map between that clock and real time,
  // shot by shot: the omens and the arm get the most extra, the last wide shot the least.
  const UNL_OLD = [0, 1300, 2600, 3700, 4700, 6200, 9000], UNL_NEW = [0, 2100, 4000, 5600, 7200, 9300, 12600];
  const unlMap = (x, A, B) => { for (let i = 1; i < A.length; i++) if (x < A[i]) return lerp(B[i - 1], B[i], (x - A[i - 1]) / (A[i] - A[i - 1])); return B[B.length - 1] + (x - A[A.length - 1]); };
  const unlWarp = T => unlMap(T, UNL_NEW, UNL_OLD), unlAt = to => Math.round(unlMap(to, UNL_OLD, UNL_NEW));
  const unluckiest = {
    title: 'THE UNLUCKIEST', sub: 'Gone too soon (again and again)', icon: '⚰️', reveal: 9300, thumb: 11900, dur: 12600,
    cues(d) {
      const q = [], n = graphemes(d.name).length;
      const toll = v => s => { s.bell(N(46), 0, 3.4, 0.1 * v, { rev: 0.85 }); s.bell(N(58), 0, 2.4, 0.04 * v, { rev: 0.85 }); s.tone(N(34), 0, 2.6, 'sine', 0.045 * v, null, { rev: 0.5 }); };
      const thunder = v => s => { s.noise(0, 0.14, 0.3 * v, 3200, 'highpass', { rev: 0.6 }); s.noise(0.04, 2.4, 0.3 * v, 150, 'lowpass', { rev: 0.7 }); s.kick(0.04, 0.35 * v, { f: 70, f2: 27, dur: 1.1, rev: 0.4 }); };
      // three omens: a yowl, breaking glass, the buzzer and a stamp
      q.push([0, s => { s.noise(0, 0.3, 0.12, 2400, 'bandpass', { q: 1.2, f2: 5200 }); s.tone(N(70), 0, 0.32, 'sawtooth', 0.05, N(83), { cut: 2600, vib: [18, 70] }); s.kick(0, 0.5, { f: 80, f2: 34, dur: 0.3 }); }]);
      q.push([433, s => { s.noise(0, 0.05, 0.4, 5200, 'highpass'); for (let i = 0; i < 8; i++) s.bell(N(108 - i * 2 + Math.floor(hash(i, 3) * 3)), 0.02 + i * 0.03, 0.3, 0.06, { pan: hash(i, 4) * 2 - 1, rev: 0.4 }); s.kick(0, 0.5, { f: 80, f2: 34, dur: 0.3 }); }]);
      q.push([866, s => { s.tone(N(40), 0, 0.3, 'sawtooth', 0.14, N(38), { cut: 700, sus: true, a: 0.01, rel: 0.05 }); s.tone(N(46), 0, 0.3, 'square', 0.06, N(44), { cut: 900, sus: true, a: 0.01, rel: 0.05 }); }]);
      q.push([1000, s => { s.kick(0, 0.7, { f: 110, f2: 40, dur: 0.2 }); s.noise(0, 0.06, 0.3, 700, 'lowpass'); }]);
      // night: wind and rain from here to the end
      q.push([1300, s => { s.whoosh(0, 5.6, 0.05, 420, 1250, { rev: 0.5, peak: 0.5 }); s.whoosh(5.1, 5.6, 0.05, 520, 1500, { rev: 0.5, peak: 0.5 }); s.noise(0, 10.7, 0.03, 6000, 'highpass', { sus: true, a: 0.6, rel: 1, rev: 0.2 }); }]);
      q.push([1300, thunder(0.6)]); q.push([1380, toll(1)]);
      // Chopin's funeral march on a wheezy low organ
      [[58, 0.55], [58, 0.4], [58, 0.15], [58, 0.55], [61, 0.4], [60, 0.15], [60, 0.4], [58, 0.15], [58, 0.4], [57, 0.15], [58, 0.7]]
        .reduce((at, [m, len]) => { q.push([at, s => { s.brass(N(m - 24), 0, len * 0.5, 0.045, { bright: 3, rev: 0.5 }); s.tone(N(m - 12), 0, len * 0.5, 'triangle', 0.05, null, { sus: true, rel: 0.08, rev: 0.5 }); }]); return at + len * 520; }, 1500);
      const chip = (at, pan) => q.push([at, s => { s.bell(N(100 + Math.round(at) % 3), 0, 0.09, 0.095, { pan, rev: 0.3 }); s.noise(0, 0.03, 0.16, 4600, 'highpass', { pan, rev: 0.2 }); }]);
      for (let i = 0; i < 4; i++) chip(1750 + i * 170, -0.3 + i * 0.2);   // L, U, C, K
      // from inside: every shovelful lands on the lid, duller each time
      [2700, 2920, 3140, 3360, 3560].forEach((at, i) => { q.push([at - 120, s => s.noise(0, 0.12, 0.08, 1400, 'bandpass', { f2: 600, q: 2, pan: i % 2 ? 0.6 : -0.6 })]); q.push([at, s => { s.kick(0, 0.5 + i * 0.07, { f: 82 - i * 6, f2: 32, dur: 0.3 }); s.noise(0, 0.26, 0.24, 210 - i * 22, 'lowpass', { rev: 0.2 }); }]); });
      // the arm: out it comes, rattling, and a shovel puts it back
      q.push([3780, s => { s.noise(0, 0.18, 0.2, 500, 'lowpass', { pan: 0.2 }); s.tone(300, 0, 0.12, 'sine', 0.1, 700, { pan: 0.2 }); }]);
      for (let t = 3880; t < 4330; t += 85) if (hash(Math.floor(t / 360), 5) > 0.4) q.push([t, s => { s.tone(1100 + hash(t) * 1100, 0, 0.035, 'square', 0.035, null, { pan: 0.2, cut: 4000 }); s.noise(0, 0.02, 0.05, 3500, 'bandpass', { q: 4, pan: 0.2 }); }]);
      q.push([4200, s => s.whoosh(0, 0.19, 0.12, 500, 2600, { peak: 0.85, pan: 0.4 })]);
      q.push([4390, s => { s.bell(N(62), 0, 0.6, 0.16, { rev: 0.3 }); s.bell(N(69.4), 0, 0.5, 0.1, { rev: 0.3 }); s.kick(0, 0.7, { f: 150, f2: 52, dur: 0.14 }); s.noise(0, 0.04, 0.3, 1800, 'bandpass', { q: 1 }); }]);
      q.push([4440, s => s.slide(N(76), N(57), 0, 0.26, 0.07, { vib: [9, 30] })]);
      // the stone grinds up out of the ground, and the name is cut into it
      q.push([4750, s => { s.noise(0, 1.3, 0.26, 90, 'lowpass', { sus: true, a: 0.25, rel: 0.3 }); s.tone(42, 0, 1.25, 'sawtooth', 0.1, 56, { cut: 170, vib: [14, 12], sus: true, a: 0.2, rel: 0.2 }); s.noise(0, 1.25, 0.08, 430, 'bandpass', { q: 4, sus: true, a: 0.2, rel: 0.2 }); }]);
      for (let i = 0; i < n; i++) chip(5650 + i * (480 / n), -0.4 + 0.8 * i / Math.max(1, n - 1));
      q.push([6200, thunder(1.15)]);
      q.push([6280, s => s.kick(0, 0.5, { f: 82, f2: 30, dur: 0.5 })]);
      // sad trombone
      q.push([6500, s => { [[58, 0, 0.34], [57, 0.4, 0.34], [56, 0.8, 0.34]].forEach(([m, at, len]) => s.brass(N(m), at, len, 0.21, { bright: 5, vibDepth: 14, rev: 0.35 })); s.brass(N(55), 1.2, 1.1, 0.22, { bright: 4.5, fall: N(49), vibDepth: 30, vibRate: 6.5, rev: 0.4 }); }]);
      q.push([6820, s => { s.tone(560, 0, 0.17, 'sawtooth', 0.06, 430, { cut: 2400, pan: 0.2, rev: 0.4 }); s.tone(540, 0.24, 0.2, 'sawtooth', 0.06, 400, { cut: 2400, pan: 0.2, rev: 0.4 }); }]);   // the crow
      for (let i = 0; i < 6; i++) q.push([7100 + i * 130, s => s.tone(1300 + (i % 2) * 500, 0, 0.035, 'square', 0.03, null, { pan: -0.3, cut: 4000 })]);
      q.push([7300, s => { s.slide(N(72), N(79), 0, 0.5, 0.045, { vib: [6, 45], rev: 0.85, pan: 0.4 }); s.slide(N(79), N(67), 0.5, 0.9, 0.045, { vib: [6, 45], rev: 0.85, pan: 0.6 }); }]);   // the ghost leaves
      q.push([8250, toll(0.6)]);
      return q.map(([to, fn]) => [unlAt(to), fn]);   // written on the short clock, played on the long one
    },
    draw(s, T, d) {
      const t = unlWarp(T);
      // shots: 0 three bad omens · 1 the graveyard: their luck, in a box · 2 from inside: the dirt comes down
      //        3 an arm comes back up, and is sent back down · 4 the stone rises, and the name is cut into it · 5 the whole sorry scene
      const CUTS = [1300, 2600, 3700, 4700, 6200]; let shot = 0; while (shot < 5 && t >= CUTS[shot]) shot++;
      if (shot === 0) return unluckyOmens(s, t);
      if (shot === 2) return unluckyPOV(s, t);
      const bolt = Math.max(1 - seg(t, 6200, 6450), 1 - seg(t, 1300, 1480)) * (t >= 6200 || (t >= 1300 && t < 1480) ? 1 : 0);
      vgrad(s.c, s, bolt > 0.5 ? ['#8a8fb5', '#5a5f85', '#3b3f5a'] : ['#0e0b22', '#261f47', '#15122a']);
      const c = begin(s);
      // where the camera is for each shot: [zoom, x, y] in the graveyard's own coordinates. A sideways screen is short, so it stands further back.
      const k0 = Math.min(1.3, (2 * s.vw) / 900), far = s.vh > s.vw * 1.15 ? 1 : 0.72;
      const cam = shot === 1 ? [lerp(1, 1.45, eio(seg(t, 1500, 2300))), 0, lerp(-300, 250, eio(seg(t, 1300, 2200)))] : shot === 3 ? [lerp(1.9, 2.1, seg(t, 3700, 4700)), 110, 250] : shot === 4 ? [lerp(1.7, 1.95, seg(t, 4700, 6200)), 0, -130] : [lerp(1.95, 1.6, eio(seg(t, 6200, 7400))), 0, lerp(-130, -60, eio(seg(t, 6200, 7400)))];
      const z = k0 * cam[0] * (shot === 1 ? 1 : far); c.scale(z, z); c.translate(-cam[1], -cam[2]);
      // moon, drifting cloud, bats
      c.fillStyle = 'rgba(255,250,210,.12)'; c.beginPath(); c.arc(-300, -520, 150, 0, TAU); c.fill();
      c.fillStyle = '#f6efc0'; c.beginPath(); c.arc(-300, -520, 92, 0, TAU); c.fill();
      c.fillStyle = '#ddd4a0'; c.beginPath(); c.arc(-330, -540, 18, 0, TAU); c.arc(-270, -490, 26, 0, TAU); c.arc(-322, -480, 10, 0, TAU); c.fill();
      c.fillStyle = 'rgba(20,16,44,.72)'; for (let i = 0; i < 3; i++) { const cx = -520 + ((t * 0.02 + i * 260) % 760); c.beginPath(); c.ellipse(cx, -500 + i * 34, 150 - i * 30, 26, 0, 0, TAU); c.fill(); }
      c.fillStyle = '#07060f'; for (let i = 0; i < 4; i++) { const bx = -40 + i * 130 + Math.sin(t * 0.0012 + i * 2) * 90, by = -470 - i * 34 + Math.cos(t * 0.0017 + i) * 34, f = Math.sin(t * 0.022 + i * 1.7) * 13;
        c.beginPath(); c.moveTo(bx, by); c.quadraticCurveTo(bx - 14, by - 14 - f, bx - 30, by - f * 0.4); c.quadraticCurveTo(bx - 16, by - 2, bx, by + 7); c.quadraticCurveTo(bx + 16, by - 2, bx + 30, by - f * 0.4); c.quadraticCurveTo(bx + 14, by - 14 - f, bx, by); c.fill(); }
      // far hills, iron fence
      c.fillStyle = '#17142e'; c.beginPath(); c.moveTo(-2000, -30); for (let x = -2000; x <= 2000; x += 100) c.lineTo(x, -40 - 60 * Math.sin(x * 0.004) - 30 * Math.sin(x * 0.011)); c.lineTo(2000, 2000); c.lineTo(-2000, 2000); c.fill();
      c.strokeStyle = '#0c0a1c'; c.fillStyle = '#0c0a1c'; c.lineWidth = 6;
      for (let x = -1100; x <= 1100; x += 44) { const h = (x / 44) % 4 === 0 ? 128 : 104; c.beginPath(); c.moveTo(x, 44); c.lineTo(x, 44 - h); c.stroke(); c.beginPath(); c.moveTo(x - 8, 44 - h); c.lineTo(x, 26 - h); c.lineTo(x + 8, 44 - h); c.fill(); }
      c.lineWidth = 7; c.beginPath(); c.moveTo(-1100, -30); c.lineTo(1100, -30); c.moveTo(-1100, 16); c.lineTo(1100, 16); c.stroke();
      // gnarled trees
      deadTree(c, -480, -30, 1.25, 1, t); deadTree(c, 530, -22, 1.05, -1, t); deadTree(c, -820, -40, 0.8, -1, t);
      // ground with grass
      c.fillStyle = '#211c3d'; c.fillRect(-2000, 40, 4000, 2000);
      c.fillStyle = '#1a1632'; for (let i = 0; i < 9; i++) { c.beginPath(); c.ellipse((hash(i, 80) - 0.5) * 1500, 120 + hash(i, 81) * 360, 170, 22, 0, 0, TAU); c.fill(); }
      c.fillStyle = '#2c3a34'; for (let i = 0; i < 46; i++) { const gx = (hash(i, 82) - 0.5) * 1700, gy = 60 + hash(i, 83) * 420; if (Math.abs(gx) < 300 && gy > 60 && gy < 430) continue; for (let b = -1; b <= 1; b++) { c.beginPath(); c.moveTo(gx + b * 7 - 4, gy); c.lineTo(gx + b * 11 + Math.sin(t * 0.002 + i) * 3, gy - 20 - hash(i, b + 84) * 12); c.lineTo(gx + b * 7 + 4, gy); c.fill(); } }
      // older graves: a leaning slab, a cross, an obelisk
      const oldStone = (gx, gy, gs, rot, kind) => { c.save(); c.translate(gx, gy); c.rotate(rot); c.scale(gs, gs);
        const og = c.createLinearGradient(-50, 0, 50, 0); og.addColorStop(0, '#3f3d58'); og.addColorStop(0.5, '#62607c'); og.addColorStop(1, '#34324a'); c.fillStyle = og; c.strokeStyle = '#201e33'; c.lineWidth = 5;
        if (kind === 0) { rr(c, -50, -130, 100, 140, 46); c.fill(); c.stroke(); c.strokeStyle = 'rgba(20,18,36,.6)'; c.lineWidth = 3; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(-26, -80 + i * 20); c.lineTo(26, -80 + i * 20); c.stroke(); } }
        else if (kind === 1) { c.beginPath(); c.rect(-14, -150, 28, 160); c.rect(-48, -112, 96, 26); c.fill(); c.stroke(); }
        else { c.beginPath(); c.moveTo(-26, 10); c.lineTo(-18, -150); c.lineTo(0, -178); c.lineTo(18, -150); c.lineTo(26, 10); c.closePath(); c.fill(); c.stroke(); }
        c.fillStyle = 'rgba(70,120,80,.6)'; c.beginPath(); c.ellipse(-22, 4, 30, 9, 0, 0, TAU); c.fill(); c.restore(); };
      oldStone(-420, 80, 0.75, -0.09, 0); oldStone(440, 96, 0.8, 0.06, 1); oldStone(-650, 160, 0.95, 0.12, 2); oldStone(650, 190, 0.9, -0.05, 0); oldStone(-250, 62, 0.5, 0.04, 1);
      // the grave
      const fill = shot === 1 ? 0 : shot === 3 ? lerp(0.84, 1, seg(t, 3700, 4700)) : 1;
      c.fillStyle = '#0a0612'; c.beginPath(); c.moveTo(-175, 70); c.lineTo(175, 70); c.lineTo(275, 410); c.lineTo(-275, 410); c.closePath(); c.fill();
      c.fillStyle = '#2b1c10'; c.beginPath(); c.moveTo(-175, 70); c.lineTo(175, 70); c.lineTo(190, 120); c.lineTo(-190, 120); c.closePath(); c.fill();
      c.strokeStyle = '#3a2716'; c.lineWidth = 8; c.lineJoin = 'round'; c.beginPath(); c.moveTo(-175, 70); c.lineTo(175, 70); c.lineTo(275, 410); c.lineTo(-275, 410); c.closePath(); c.stroke();
      // casket with the engraved name
      const wood = c.createLinearGradient(-200, 0, 200, 0); wood.addColorStop(0, '#5a3418'); wood.addColorStop(0.5, '#8a5327'); wood.addColorStop(1, '#4e2c13');
      c.fillStyle = wood; c.beginPath(); c.moveTo(-120, 108); c.lineTo(120, 108); c.lineTo(168, 180); c.lineTo(212, 390); c.lineTo(-212, 390); c.lineTo(-168, 180); c.closePath(); c.fill();
      c.strokeStyle = '#d9a441'; c.lineWidth = 6; c.stroke();
      c.strokeStyle = 'rgba(40,20,5,.5)'; c.lineWidth = 3; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(-150 + i * 60, 120); c.lineTo(-190 + i * 76, 385); c.stroke(); }
      c.fillStyle = '#d9a441'; for (const [hx, hy] of [[-186, 230], [186, 230], [-200, 330], [200, 330]]) { rr(c, hx - 7, hy - 22, 14, 44, 6); c.fill(); }
      const g = ['L', 'U', 'C', 'K'], shown = Math.ceil(seg(t, 1700, 2400) * 4);   // what is being buried is their luck; the name waits for the stone
      if (shown > 0) {
        const txt = g.slice(0, shown).join('');
        c.save(); c.translate(0, 268); c.transform(1, 0, 0, 0.62, 0, 0);
        rr(c, -165, -60, 330, 120, 14); c.fillStyle = '#d9a441'; c.fill(); c.strokeStyle = '#7a5310'; c.lineWidth = 5; c.stroke();
        label(c, txt, 2, 5, { size: 86, font: FU, fill: '#f7e3a8', w: 300 });
        label(c, txt, 0, 2, { size: 86, font: FU, fill: '#4b2f05', w: 300 });
        c.restore();
        if (shown < g.length && t > 1500) for (let i = 0; i < 5; i++) sparkle(c, -130 + (shown / g.length) * 260 + (hash(i, shown) - 0.5) * 40, 262 + (hash(i, shown + 3) - 0.5) * 30, 12, i, '#ffe9a0');
      }
      // dirt going in
      if (fill > 0) {
        c.save(); c.beginPath(); c.moveTo(-175, 70); c.lineTo(175, 70); c.lineTo(275, 410); c.lineTo(-275, 410); c.closePath(); c.clip();
        c.fillStyle = `rgba(74,46,22,${fill * fill})`; c.fillRect(-300, 60, 600, 360);
        for (let i = 0; i < 64; i++) { const at = i / 64; if (fill < at) continue; const g2 = back(seg(fill, at, at + 0.06)); const y = 90 + hash(i, 1) * 310, w = 150 + (y - 70) * 0.3; c.fillStyle = ['#5c3a1c', '#4a2e16', '#6b4526'][i % 3]; c.beginPath(); c.ellipse((hash(i) - 0.5) * 2 * w, y, (50 + hash(i, 2) * 50) * g2, (24 + hash(i, 3) * 20) * g2, 0, 0, TAU); c.fill(); }
        c.restore();
      }
      // a skeleton arm bursts out of the dirt and twitches while the burial goes on
      const jerky = tt => (hash(Math.floor(tt / 360), 5) > 0.4 ? 1 : 0.12);
      const armOut = shot === 3 ? back(seg(t, 3780, 4080)) - eo(seg(t, 4390, 4540)) : 0;
      if (armOut > 0.01) {
        boneArm(c, 118, 352, 0.82, 0.3 + (hash(Math.floor(t / 85)) - 0.5) * 0.55 * jerky(t), 0.45 + 0.45 * Math.sin(t * 0.021) * jerky(t), armOut);
        c.fillStyle = '#5c3a1c'; c.beginPath(); c.ellipse(118, 356, 46, 16, 0, 0, TAU); c.fill(); c.fillStyle = '#6b4526'; c.beginPath(); c.ellipse(104, 352, 22, 9, 0, 0, TAU); c.fill();
      }
      if (fill >= 1) { c.fillStyle = '#5c3a1c'; c.beginPath(); c.moveTo(-190, 80); c.quadraticCurveTo(0, 20, 190, 80); c.lineTo(285, 415); c.quadraticCurveTo(0, 450, -285, 415); c.closePath(); c.fill(); c.fillStyle = '#6b4526'; for (let i = 0; i < 14; i++) { c.beginPath(); c.ellipse((hash(i, 20) - 0.5) * 380, 110 + hash(i, 21) * 280, 34, 14, 0, 0, TAU); c.fill(); } }
      // one shovel, one swing: the arm goes back where it came from
      if (shot === 3) {
        const sw = eio(seg(t, 4200, 4390)) - eo(seg(t, 4450, 4700)) * 0.5;
        c.save(); c.translate(430, 70); c.rotate(lerp(0.95, -0.42, sw)); c.strokeStyle = '#9a6a3a'; c.lineWidth = 16; c.lineCap = 'round'; c.beginPath(); c.moveTo(200, 0); c.lineTo(-250, 0); c.stroke();
        c.fillStyle = '#b9bccb'; c.strokeStyle = '#3a3d4d'; c.lineWidth = 5; c.beginPath(); c.moveTo(-250, -40); c.lineTo(-330, -34); c.quadraticCurveTo(-372, 0, -330, 34); c.lineTo(-250, 40); c.closePath(); c.fill(); c.stroke(); c.restore();
        const hit = seg(t, 4390, 4640); if (hit > 0 && hit < 1) { sparkle(c, 128, 196, 120 * Math.sin(hit * Math.PI), t * 0.01, '#fff'); c.save(); c.translate(-10, 120); c.rotate(-0.2); label(c, 'BONK', 0, 0, { size: 70 * back(Math.min(1, hit * 3)), font: FD, fill: '#ffd23f', stroke: '#07060f', lw: 10, weight: '400' }); c.restore(); }
      }
      // the gravestone rises: weathered, cracked, mossy
      const rise = shot >= 4 ? eo(seg(t, 4750, 5600)) : 0, carve = shot >= 5 ? 1 : seg(t, 5650, 6150);
      if (rise > 0) {
        c.save(); c.beginPath(); c.rect(-500, -900, 1000, 978); c.clip();
        c.translate(Math.sin(t * 0.08) * 5 * (1 - rise), (1 - rise) * 470);
        c.translate(0, 80); c.scale(1.4, 1.4); c.translate(0, -80);
        const slab = inset => { c.beginPath(); c.moveTo(-125 + inset, 62); c.lineTo(-125 + inset, -130); c.quadraticCurveTo(-125 + inset, -250 + inset, 0, -250 + inset); c.quadraticCurveTo(125 - inset, -250 + inset, 125 - inset, -130); c.lineTo(125 - inset, 62); c.closePath(); };
        const pl = c.createLinearGradient(0, 50, 0, 84); pl.addColorStop(0, '#7b7994'); pl.addColorStop(1, '#4a4862');
        rr(c, -152, 52, 304, 32, 6); c.fillStyle = pl; c.fill(); c.strokeStyle = '#2f2d45'; c.lineWidth = 6; c.stroke();
        const sg = c.createLinearGradient(-120, -250, 120, 60); sg.addColorStop(0, '#b6b4cc'); sg.addColorStop(0.45, '#8f8dab'); sg.addColorStop(1, '#5d5b78');
        slab(0); c.fillStyle = sg; c.fill(); c.strokeStyle = '#3b3954'; c.lineWidth = 8; c.stroke();
        c.save(); slab(0); c.clip();
        c.fillStyle = 'rgba(30,28,50,.16)'; for (let i = 0; i < 7; i++) c.fillRect(-110 + i * 36 + hash(i, 90) * 14, -250, 7 + hash(i, 91) * 10, 150 + hash(i, 92) * 160);   // rain stains
        c.fillStyle = 'rgba(255,255,255,.09)'; for (let i = 0; i < 40; i++) { c.beginPath(); c.arc((hash(i, 93) - 0.5) * 240, -240 + hash(i, 94) * 300, 2 + hash(i, 95) * 4, 0, TAU); c.fill(); }   // speckle
        c.fillStyle = 'rgba(74,130,82,.85)'; for (const [mx, my, mr] of [[-112, 40, 34], [-70, 56, 26], [104, 48, 30], [-104, -196, 22], [-80, -222, 16], [118, -60, 12]]) { c.beginPath(); c.ellipse(mx, my, mr, mr * 0.6, 0, 0, TAU); c.fill(); }
        c.fillStyle = 'rgba(120,180,110,.6)'; for (const [mx, my] of [[-116, 34], [-64, 50], [98, 42], [-100, -202]]) { c.beginPath(); c.ellipse(mx, my, 12, 7, 0, 0, TAU); c.fill(); }
        c.restore();
        slab(15); c.strokeStyle = 'rgba(40,38,64,.55)'; c.lineWidth = 3; c.stroke(); slab(19); c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 2; c.stroke();
        // carved skull
        c.fillStyle = '#3d3b58'; c.beginPath(); c.arc(0, -206, 19, 0, TAU); c.fill(); rr(c, -11, -196, 22, 17, 4); c.fill();
        c.fillStyle = '#9997b3'; c.beginPath(); c.arc(-7, -208, 5, 0, TAU); c.arc(7, -208, 5, 0, TAU); c.fill(); c.beginPath(); c.moveTo(0, -202); c.lineTo(-3, -196); c.lineTo(3, -196); c.fill();
        c.strokeStyle = '#9997b3'; c.lineWidth = 1.5; for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(i * 5, -190); c.lineTo(i * 5, -181); c.stroke(); }
        c.strokeStyle = '#3d3b58'; c.lineWidth = 3; for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(sx * 26, -206); c.quadraticCurveTo(sx * 52, -224, sx * 76, -200); c.quadraticCurveTo(sx * 54, -206, sx * 30, -196); c.stroke(); }
        label(c, 'R.I.P.', 0, -152, { size: 44, font: FD, fill: '#33314c', weight: '400' });
        c.strokeStyle = '#3d3b58'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(-70, -128); c.lineTo(-12, -128); c.moveTo(12, -128); c.lineTo(70, -128); c.stroke(); sparkle(c, 0, -128, 8, 0, '#3d3b58');
        if (carve > 0) {   // cut into the stone left to right, chips flying
          c.save(); c.beginPath(); c.rect(-108, -130, 216 * carve, 80); c.clip();
          label(c, d.name, 1.5, -85, { size: 68, font: FU, fill: 'rgba(255,255,255,.3)', w: 212 }); label(c, d.name, 0, -87, { size: 68, font: FU, fill: '#2c2a44', w: 212 }); c.restore();
          if (carve < 1) for (let i = 0; i < 5; i++) sparkle(c, -108 + 216 * carve + (hash(i, Math.floor(t / 40)) - 0.5) * 30, -87 + (hash(i, Math.floor(t / 40) + 3) - 0.5) * 50, 9, i, '#ffe9a0');
        }
        if (carve >= 1) label(c, 'ran out of luck', 0, -38, { size: 22, font: FU, fill: '#454363', w: 205, weight: '500' });
        // cracks and a chipped corner
        c.strokeStyle = 'rgba(30,28,50,.75)'; c.lineWidth = 3; c.lineJoin = 'round';
        c.beginPath(); c.moveTo(70, -238); c.lineTo(84, -196); c.lineTo(70, -168); c.lineTo(90, -128); c.lineTo(82, -104); c.moveTo(84, -196); c.lineTo(104, -184); c.stroke();
        c.beginPath(); c.moveTo(-124, -10); c.lineTo(-92, -22); c.lineTo(-100, -48); c.lineTo(-76, -58); c.stroke();
        c.fillStyle = '#211c3d'; c.beginPath(); c.moveTo(127, -150); c.lineTo(110, -166); c.lineTo(129, -190); c.fill();
        // ivy creeping up one side
        c.strokeStyle = '#2f6b3c'; c.lineWidth = 4; c.beginPath(); c.moveTo(124, 60); c.bezierCurveTo(96, 10, 136, -40, 108, -96); c.stroke();
        c.fillStyle = '#3f8f4f'; for (let i = 0; i < 7; i++) { const p = i / 6, lx = lerp(122, 108, p) + Math.sin(p * 9) * 10, ly = lerp(52, -96, p); c.save(); c.translate(lx, ly); c.rotate(i % 2 ? 0.8 : -0.9); heart(c, 15); c.fill(); c.restore(); }
        c.restore();
        for (let i = 0; i < 12; i++) { const a = seg(t, 4750 + i * 60, 5650 + i * 60); if (a > 0 && a < 1) { c.fillStyle = `rgba(150,130,110,${0.5 * (1 - a)})`; c.beginPath(); c.arc((hash(i, 40) - 0.5) * 320, 70 - a * 60, 20 + a * 36, 0, TAU); c.fill(); } }
      }
      // a crow lands on the stone; the ghost drifts off; the flower wilts; the arm gives one last wave
      const land = eo(seg(t, 6400, 6800)); if (land > 0) crow(c, lerp(520, 60, land), lerp(-700, -384, land) - Math.sin(land * Math.PI) * 40, 1.15, t);
      if (t > 6450) {
        const gp = seg(t, 6450, 9500); c.save(); c.globalAlpha = Math.sin(Math.min(1, gp * 1.2) * Math.PI) * 0.9 + 0.05;
        label(c, '👻', Math.sin(t * 0.003) * 28 + 232, 220 - gp * 560, { size: 100 }); c.restore();
        label(c, '🥀', -225, 60 - back(seg(t, 6550, 6950)) * 30, { size: 70 * back(seg(t, 6550, 6950)) });
        const wave = back(seg(t, 7050, 7400));
        if (wave > 0.01) { boneArm(c, -110, 300, 0.7, -0.25 + Math.sin(t * 0.013) * 0.4, 0.1, wave); c.fillStyle = '#6b4526'; c.beginPath(); c.ellipse(-110, 304, 40, 14, 0, 0, TAU); c.fill(); }
      }
      // fog + rain over everything
      for (let i = 0; i < 4; i++) { c.fillStyle = 'rgba(190,190,230,.07)'; c.beginPath(); c.ellipse(((t * 0.03 * (i % 2 ? 1 : -1) + i * 500) % 2400) - 1200, 120 + i * 90, 620, 60, 0, 0, TAU); c.fill(); }
      c.restore();
      const c2 = begin(s); c2.strokeStyle = 'rgba(190,200,255,.28)'; c2.lineWidth = 2.5;
      for (let i = 0; i < 70; i++) { const x = (hash(i, 50) - 0.5) * 2 * s.vw, y = ((hash(i, 51) * 2 * s.vh + T * (1.3 + hash(i, 52))) % (2 * s.vh)) - s.vh; c2.beginPath(); c2.moveTo(x, y); c2.lineTo(x - 10, y + 44); c2.stroke(); }
      if (bolt > 0) { c2.fillStyle = `rgba(255,255,255,${bolt * 0.45})`; c2.fillRect(-s.vw, -s.vh, s.vw * 2, s.vh * 2); }
      c2.restore();
    },
  };

  // =====================================================================
  // 5. THE CHAMPION — slow zoom on a jewelled throne, gold name slam
  // =====================================================================
  const GEMS = [[0, -372, '#ff3b5c', 26], [-92, -330, '#3bd0ff', 18], [92, -330, '#3bd0ff', 18], [-142, -240, '#4dff9a', 18], [142, -240, '#4dff9a', 18], [-150, -130, '#c77dff', 18], [150, -130, '#c77dff', 18], [-178, 40, '#ffd23f', 16], [178, 40, '#ffd23f', 16], [-178, 150, '#ff3b5c', 14], [178, 150, '#ff3b5c', 14], [0, -292, '#fff', 14]];
  // The crown, origin at the middle of its band. ang spins it about its vertical axis: the front
  // carries the jewels, the back carries a wide plaque with the winner's name.
  function drawCrown(c, name, ang, t, glow) {
    const cs = Math.cos(ang), front = cs >= 0, plaque = ang > 2.5 * Math.PI, sx = Math.max(0.03, Math.abs(cs));
    c.save(); c.scale(sx, 1);
    const g = c.createLinearGradient(-60, 0, 60, 0); g.addColorStop(0, '#b97800'); g.addColorStop(0.3, '#ffe27a'); g.addColorStop(0.62, '#ffc21a'); g.addColorStop(1, '#9a6200');
    c.fillStyle = g; c.strokeStyle = '#5a3200'; c.lineWidth = 3; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(-52, 12); c.lineTo(-56, -40); c.lineTo(-37, -14); c.lineTo(-27, -36); c.lineTo(-13, -14); c.lineTo(0, -50); c.lineTo(13, -14); c.lineTo(27, -36); c.lineTo(37, -14); c.lineTo(56, -40); c.lineTo(52, 12); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#8f0f2a'; c.beginPath(); c.moveTo(-44, -8); c.quadraticCurveTo(0, -24, 44, -8); c.lineTo(44, -6); c.lineTo(-44, -6); c.fill();   // velvet peeking through
    rr(c, -54, -6, 108, 20, 5); c.fillStyle = g; c.fill(); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.45)'; c.fillRect(-48, -3, 96, 3);
    for (const [px, py] of [[-56, -40], [-27, -36], [0, -50], [27, -36], [56, -40]]) { c.fillStyle = '#fff2a0'; c.beginPath(); c.arc(px, py - 3, 5, 0, TAU); c.fill(); c.stroke(); }
    if (front) {
      [[-34, '#3bd0ff'], [0, '#ff3b5c'], [34, '#4dff9a']].forEach(([gx, col], i) => { c.save(); c.translate(gx, 4); c.rotate(Math.PI / 4); c.fillStyle = col; rr(c, -6, -6, 12, 12, 2); c.fill(); c.stroke(); c.fillStyle = 'rgba(255,255,255,.8)'; c.fillRect(-4, -4, 4, 4); c.restore(); if (i === 1) sparkle(c, gx, 4, 9 + 3 * Math.sin(t * 0.008), t * 0.003, '#fff'); });
    } else if (plaque) {
      // the name plaque across the back of the crown (only on the last turn, as it comes to rest)
      const PW = 236;
      if (glow > 0) { c.save(); c.globalCompositeOperation = 'lighter'; const hg = c.createRadialGradient(0, 4, 4, 0, 4, 150); hg.addColorStop(0, `rgba(255,220,120,${0.5 * glow})`); hg.addColorStop(1, 'rgba(255,220,120,0)'); c.fillStyle = hg; c.fillRect(-160, -90, 320, 190); c.restore(); }
      rr(c, -PW / 2, -17, PW, 40, 9); c.fillStyle = '#2a0d47'; c.fill(); c.lineWidth = 4; c.strokeStyle = '#ffd23f'; c.stroke();
      rr(c, -PW / 2 + 5, -12, PW - 10, 30, 6); c.lineWidth = 1.2; c.strokeStyle = 'rgba(255,226,122,.7)'; c.stroke();
      const tg = c.createLinearGradient(0, -12, 0, 18); tg.addColorStop(0, '#fffbd0'); tg.addColorStop(0.4, '#ffd23f'); tg.addColorStop(0.6, '#f0a000'); tg.addColorStop(0.68, '#fff2a0'); tg.addColorStop(1, '#c97f00');
      label(c, name, 0, 4.5, { size: 28, font: FD, fill: tg, stroke: '#3a1c00', lw: 3, w: PW - 26, weight: '400' });
      sweep(c, name, 0, 4.5, 28, FD, PW - 26, ((t - 5600) % 1900) / 1100, '400');
      for (const ex of [-PW / 2, PW / 2]) { c.fillStyle = '#ffd23f'; c.strokeStyle = '#5a3200'; c.lineWidth = 2; c.beginPath(); c.arc(ex, 3, 6, 0, TAU); c.fill(); c.stroke(); }
    }
    if (sx < 0.5) { c.fillStyle = `rgba(40,20,0,${(0.5 - sx) * 0.9})`; c.fillRect(-60, -56, 120, 76); }   // edge-on shading
    c.restore();
  }

  // Timeline: 0-4 s the hall, with the throne's jewels lighting one by one; 4-7 s the walk up to the king;
  // from 7 s the crown spin, the name and the wink. u() maps real time onto the close-up's own clock.
  const LATE = 2800, GEM_AT = i => 1000 + i * 222;
  const champU = t => t < 4000 ? 0 : t < 7000 ? (t - 4000) * 1.4 : t - LATE;
  const champion = {
    title: 'THE CHAMPION', sub: 'All hail the winner', icon: '👑', reveal: 8500, thumb: 9750, dur: 10800,
    cues() {
      const q = [], L = [], MAJ = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19];
      const timp = (m, at, v) => s => { s.kick(at, v, { f: N(m) * 2.2, f2: N(m), dur: 0.9, rev: 0.45 }); };
      const tpt = (m, at, len, v, o) => s => { s.brass(N(m), at, len, v, Object.assign({ bright: 6, rev: 0.4 }, o)); };
      // 1. the throne room (0-4 s): a slow procession. Organ-like pedal, timpani on tonic and dominant,
      //    a dotted horn call answered a fifth up, and one bell per jewel as it lights.
      q.push([0, s => s.pad([N(36), N(48), N(55), N(60), N(64)], 0, 4.2, 0.06, { cut: 700, cut2: 1500, a: 0.5, rel: 0.5, rev: 0.6 })]);
      [[0, 36], [500, 36], [1000, 43], [1500, 43], [2000, 36], [2500, 36], [3000, 43], [3500, 43]].forEach(([t, m], i) => q.push([t, timp(m, 0, i % 2 ? 0.1 : 0.17)]));
      // horn call: long, short-short, long (C  C C  G), then the answer (E  E E  C')
      [[0, 60, 0.42], [500, 60, 0.12], [680, 60, 0.12], [1000, 67, 0.8], [2000, 64, 0.42], [2500, 64, 0.12], [2680, 64, 0.12], [3000, 72, 0.8]].forEach(([t, m, len]) => q.push([t, s => { tpt(m, 0, len, 0.075, { pan: -0.25, bright: 4 })(s); tpt(m - 12, 0, len, 0.06, { pan: 0.25, bright: 3 })(s); }]));
      GEMS.forEach(([gx], i) => q.push([GEM_AT(i), s => { const pan = cl(gx / 200, -0.8, 0.8); s.bell(N(72 + MAJ[i]), 0, 1.3, 0.11, { pan, rev: 0.7 }); s.pluck(N(60 + MAJ[i]), 0, 0.5, 0.07, { pan: -pan, rev: 0.5 }); s.noise(0, 0.05, 0.03, 7000, 'highpass', { pan, rev: 0.5 }); }]));
      // every jewel flares together
      q.push([3700, s => { [72, 76, 79, 84, 88, 91].forEach((m, i) => s.bell(N(m), i * 0.018, 1.8, 0.07, { pan: (i - 2.5) * 0.3, rev: 0.8 })); s.cym(0, 1.6, 0.07); }]);
      // 2. the walk up to the king (4-7 s): snare roll tightening, timpani quickening, brass climbing I - IV - V
      for (let t = 4000, gap = 120, k = 0; t < 7000; t += gap, gap = Math.max(38, gap * 0.94), k++) { const v = 0.05 + 0.15 * Math.pow((t - 4000) / 3000, 1.4); q.push([t, s => { s.noise(0, 0.05, v, 1900, 'bandpass', { q: 0.8, rev: 0.18, pan: k % 2 ? 0.12 : -0.12 }); if (k % 4 === 0) s.tone(185, 0, 0.04, 'triangle', v * 0.5, 150); }]); }
      [[4000, 36], [4700, 43], [5300, 36], [5800, 43], [6200, 36], [6500, 43], [6750, 43]].forEach(([t, m]) => q.push([t, timp(m, 0, 0.15)]));
      [[4000, [48, 55, 60, 64], 0.05], [5000, [53, 57, 60, 65], 0.065], [6000, [55, 59, 62, 67, 71], 0.08]].forEach(([t, ch, v]) => q.push([t, s => ch.forEach((m, i) => s.brass(N(m), 0, 0.95, v, { pan: (i - ch.length / 2) * 0.25, bright: 4 + (t - 4000) / 700, rev: 0.4 }))]));
      [[6000, 67], [6250, 67], [6500, 71], [6750, 74]].forEach(([t, m]) => q.push([t, tpt(m, 0, 0.2, 0.09, { pan: 0.2, bright: 7 })]));
      // face to face with the king: everything stops, one low note
      L.push([4200, s => { s.kick(0, 0.4, { f: 90, f2: 34, dur: 0.7, rev: 0.4 }); s.tone(N(36), 0, 1.2, 'sine', 0.1, null, { sus: true, a: 0.02, rel: 0.5, rev: 0.4 }); }]);
      // the crown spins: three whooshes getting faster and higher, with a shimmer rising under them
      [[4500, 0.3, 900], [4800, 0.25, 1400], [5060, 0.2, 2000]].forEach(([t, len, f], i) => L.push([t, s => { s.whoosh(0, len, 0.13, f, f * 3, { pan: i % 2 ? 0.5 : -0.5, q: 2 }); s.bell(N(84 + i * 4), len * 0.5, 0.3, 0.05, { rev: 0.6 }); }]));
      L.push([4500, s => s.riser(0, 0.88, 0.16)]);
      // it stops on the name: crash and fanfare
      L.push([5400, s => {
        s.boom(0, 0.55, 1.9); s.cym(0, 2.8, 0.28);
        [[67, 0, 0.12], [67, 0.15, 0.12], [67, 0.3, 0.12]].forEach(([m, at, len]) => { s.brass(N(m), at, len, 0.12, { pan: -0.2 }); s.brass(N(m - 12), at, len, 0.08, { pan: 0.2 }); });
        [[48, 0.1], [60, 0.1], [64, 0.09], [67, 0.1], [72, 0.15], [76, 0.09]].forEach(([m, v], i) => s.brass(N(m), 0.46, 1.1, v, { pan: (i - 2.5) * 0.22, bright: 7.5 }));
        s.kick(0.46, 0.6, { f: 110, f2: 35, dur: 0.8 }); s.kick(0.46, 0.3, { f: N(36) * 2.2, f2: N(36), dur: 1.2, rev: 0.4 });
        s.pad([N(48), N(55), N(60), N(64), N(67)], 0.46, 3.4, 0.05, { cut: 3000, a: 0.05, rel: 1.2, rev: 0.6 });
      }]);
      // the king looks up... and likes what he sees
      L.push([5560, s => { s.pluck(N(79), 0, 0.2, 0.09, { rev: 0.4 }); s.pluck(N(84), 0.12, 0.3, 0.1, { rev: 0.4 }); }]);
      L.push([6000, s => [72, 76, 79, 84].forEach((m, i) => s.pluck(N(m), i * 0.05, 0.6, 0.1, { pan: (i - 1.5) * 0.3, rev: 0.5 }))]);
      // the wink
      L.push([6620, s => { s.bell(N(103), 0, 0.7, 0.09, { pan: 0.25, rev: 0.7 }); s.bell(N(108), 0.05, 0.7, 0.06, { pan: 0.35, rev: 0.7 }); s.tone(700, 0, 0.06, 'sine', 0.08, 1500); }]);
      // closing cadence: IV, V, I
      L.push([7000, s => {
        [[[53, 60, 65, 69], 0, 0.26], [[55, 62, 67, 71], 0.28, 0.26], [[48, 60, 64, 67, 72, 79], 0.57, 1.5]].forEach(([ch, at, len]) => ch.forEach((m, i) => s.brass(N(m), at, len, i ? 0.09 : 0.1, { pan: (i - ch.length / 2) * 0.22, bright: 7.5 })));
        s.kick(0, 0.3, { f: N(41) * 2.2, f2: N(41), dur: 0.5 }); s.kick(0.28, 0.3, { f: N(43) * 2.2, f2: N(43), dur: 0.5 }); s.kick(0.57, 0.5, { f: N(36) * 2.2, f2: N(36), dur: 1.4, rev: 0.4 }); s.cym(0.57, 2.2, 0.16);
      }]);
      for (let t = 5900; t < 8300; t += 230) L.push([t, s => s.bell(N(96 + MAJ[Math.floor(hash(t) * 8)]), 0, 0.4, 0.026, { pan: hash(t, 1) * 2 - 1, rev: 0.6 })]);
      // after the crown lands: cathedral bells pealing down, and a trumpet flourish up to the wink
      [[8900, 84], [9080, 79], [9260, 76], [9440, 72]].forEach(([t, m], i) => q.push([t, s => { s.bell(N(m), 0, 1.6, 0.07, { pan: i % 2 ? 0.5 : -0.5, rev: 0.8 }); s.bell(N(m - 12), 0, 1.6, 0.05, { pan: i % 2 ? -0.3 : 0.3, rev: 0.8 }); }]));
      [[9200, 67], [9320, 72], [9440, 76]].forEach(([t, m]) => q.push([t, tpt(m, 0, 0.1, 0.07, { pan: -0.3, bright: 7 })]));
      // timpani roll into the last chord
      for (let t = 9800; t < 10360; t += 62) q.push([t, timp(t < 10080 ? 41 : 43, 0, 0.07 + (t - 9800) / 6000)]);
      q.push([10370, s => { s.bell(N(60), 0, 2.4, 0.09, { rev: 0.85 }); s.bell(N(67), 0, 2.4, 0.06, { pan: 0.4, rev: 0.85 }); s.bell(N(72), 0.02, 2.4, 0.06, { pan: -0.4, rev: 0.85 }); s.pad([N(36), N(48), N(55), N(60), N(64), N(72)], 0, 2.6, 0.05, { cut: 2600, a: 0.03, rel: 1.4, rev: 0.7 }); }]);
      for (const [t, f] of L) q.push([t + LATE, f]);
      return q;
    },
    draw(s, T, d) {
      const t = champU(T);
      const zoom = eio(seg(t, 0, 4200)), rev = t >= 5400, rp = seg(t, 5400, 6000), out = eio(seg(t, 4900, 5750));
      vgrad(s.c, s, ['#1a0633', '#3d0f66', '#12041f']);
      const c = begin(s);
      // The camera travels from the whole hall right up to the king's face, then eases back a touch for the name.
      // zf frames face + crown + name plaque; zc is the extreme close-up on his eyes and crown before that.
      const zf = Math.min(4.4, (2 * s.vw - 80) / 236), zc = zf * 1.6;
      const zg = Math.min((2 * s.vw - 50) / 470, (2 * s.vh - 70) / 760), zp = lerp(0.5, zg * 0.9, eio(seg(T, 0, 1100))) + zg * 0.1 * seg(T, 1100, 4000);   // the throne fills the view while its jewels light
      const z = lerp(lerp(zp, zc, zoom), zf, out);
      const camY = lerp(lerp(lerp(40, -85, eio(seg(T, 0, 1100))), -122, zoom), -106, out);
      const shake = rev ? Math.sin(t * 0.1) * 9 * (1 - seg(t, 5400, 6100)) : 0;
      // hall (moves slower than the throne: parallax)
      c.save(); c.translate(shake, 0); c.scale(lerp(1, z, 0.45), lerp(1, z, 0.45));
      for (const sx of [-1, 1]) for (let i = 1; i <= 3; i++) { const px = sx * (260 + i * 250); const pg = c.createLinearGradient(px - 50, 0, px + 50, 0); pg.addColorStop(0, '#2a0d47'); pg.addColorStop(0.5, '#5a2a8a'); pg.addColorStop(1, '#240a3d'); c.fillStyle = pg; c.fillRect(px - 46, -1400, 92, 2800); c.fillStyle = '#c9972a'; c.fillRect(px - 60, 330, 120, 30); c.fillRect(px - 60, -560, 120, 26);
        c.fillStyle = '#a3102e'; c.beginPath(); c.moveTo(px - 130 * sx - 40, -540); c.lineTo(px - 130 * sx + 40, -540); c.lineTo(px - 130 * sx + 40, -260); c.lineTo(px - 130 * sx, -310); c.lineTo(px - 130 * sx - 40, -260); c.fill(); }
      c.restore();
      c.save(); c.translate(shake, 0); c.scale(z, z); c.translate(0, -camY);
      if (rev) rays(c, 0, -140, 900, 18, t * 0.0004, '#ffe27a', 0.22 * rp);
      c.fillStyle = '#8f0f2a'; c.beginPath(); c.moveTo(-130, 250); c.lineTo(130, 250); c.lineTo(420, 1600); c.lineTo(-420, 1600); c.fill();
      c.strokeStyle = '#ffd23f'; c.lineWidth = 8; c.beginPath(); c.moveTo(-112, 250); c.lineTo(-380, 1600); c.moveTo(112, 250); c.lineTo(380, 1600); c.stroke();
      for (let i = 0; i < 3; i++) { c.fillStyle = ['#3a1560', '#4a1c78', '#5a2390'][i]; rr(c, -330 + i * 40, 250 + (2 - i) * 34, 660 - i * 80, 40, 8); c.fill(); }
      // throne
      const gold = c.createLinearGradient(-200, 0, 200, 0); gold.addColorStop(0, '#b97800'); gold.addColorStop(0.3, '#ffe27a'); gold.addColorStop(0.6, '#ffc21a'); gold.addColorStop(1, '#9a6200');
      c.fillStyle = gold; c.strokeStyle = '#5a3200'; c.lineWidth = 8; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(-170, 250); c.lineTo(-170, -230); c.quadraticCurveTo(-170, -330, -60, -340); c.lineTo(0, -420); c.lineTo(60, -340); c.quadraticCurveTo(170, -330, 170, -230); c.lineTo(170, 250); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#b3122a'; c.beginPath(); c.moveTo(-122, 120); c.lineTo(-122, -210); c.quadraticCurveTo(-122, -280, 0, -290); c.quadraticCurveTo(122, -280, 122, -210); c.lineTo(122, 120); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = 'rgba(0,0,0,.18)'; for (let yy = -220; yy < 100; yy += 70) for (let xx = -70; xx <= 70; xx += 70) { c.beginPath(); c.arc(xx + ((yy / 70) % 2 ? 35 : 0), yy, 6, 0, TAU); c.fill(); }
      c.fillStyle = gold; for (const sx of [-1, 1]) { rr(c, sx * 178 - 44, 10, 88, 240, 20); c.fill(); c.stroke(); c.beginPath(); c.arc(sx * 178, 8, 38, 0, TAU); c.fill(); c.stroke(); }
      rr(c, -150, 120, 300, 70, 16); c.fillStyle = '#d4183a'; c.fill(); c.stroke();
      // The jewels: dark at first, then each one catches fire in turn (a ring bursts out of it and its
      // colour washes over the gold), and finally they all flare together before the camera moves in.
      const all = seg(T, 3700, 3850) * (1 - seg(T, 3850, 4700));
      if (T > 600) { c.save(); c.globalCompositeOperation = 'lighter'; GEMS.forEach(([gx, gy, col, r], i) => { const on = seg(T, GEM_AT(i), GEM_AT(i) + 200); if (on <= 0) return; const a2 = 0.16 * on + 0.5 * (1 - seg(T, GEM_AT(i), GEM_AT(i) + 700)) * on + 0.4 * all; const wg = c.createRadialGradient(gx, gy, 2, gx, gy, 190); wg.addColorStop(0, col); wg.addColorStop(1, 'rgba(0,0,0,0)'); c.globalAlpha = Math.min(1, a2); c.fillStyle = wg; c.beginPath(); c.arc(gx, gy, 190, 0, TAU); c.fill(); }); c.restore(); }
      GEMS.forEach(([gx, gy, col, r], i) => {
        const at = GEM_AT(i), on = seg(T, at, at + 200), lit = on > 0, pop = lit ? 1 - seg(T, at, at + 650) : 0, pulse = 0.75 + 0.25 * Math.sin(T * 0.008 + i);
        if (lit) { c.save(); c.globalCompositeOperation = 'lighter'; const hg = c.createRadialGradient(gx, gy, 2, gx, gy, r * (3 + 3 * pop + 2 * all) * pulse); hg.addColorStop(0, col); hg.addColorStop(1, 'rgba(0,0,0,0)'); c.globalAlpha = 0.9 * on; c.fillStyle = hg; c.beginPath(); c.arc(gx, gy, r * 9, 0, TAU); c.fill(); c.restore(); }
        if (pop > 0 && pop < 1) { const k = 1 - pop; c.save(); c.globalAlpha = pop; c.strokeStyle = col; c.lineWidth = 5 * pop + 1; c.beginPath(); c.arc(gx, gy, r + k * 95, 0, TAU); c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = 3 * pop; for (let j = 0; j < 8; j++) { const a2 = j * TAU / 8 + i; c.beginPath(); c.moveTo(gx + Math.cos(a2) * (r + k * 30), gy + Math.sin(a2) * (r + k * 30)); c.lineTo(gx + Math.cos(a2) * (r + k * 80), gy + Math.sin(a2) * (r + k * 80)); c.stroke(); } c.restore(); }
        const sc2 = 1 + 0.55 * pop + 0.3 * all;
        c.save(); c.translate(gx, gy); c.rotate(Math.PI / 4); c.scale(sc2, sc2); c.fillStyle = lit ? col : '#3a2c45'; c.strokeStyle = '#2a1500'; c.lineWidth = 4; rr(c, -r, -r, r * 2, r * 2, 5); c.fill(); c.stroke(); c.fillStyle = `rgba(255,255,255,${lit ? 0.85 : 0.14})`; c.fillRect(-r * 0.55, -r * 0.55, r * 0.6, r * 0.6); if (pop > 0) { c.fillStyle = `rgba(255,255,255,${pop * 0.9})`; rr(c, -r, -r, r * 2, r * 2, 5); c.fill(); } c.restore();
        if (lit) sparkle(c, gx, gy, r * (1.6 + pop * 4 + all * 3) * pulse, T * 0.003 + i, '#fff');
      });
      // ----- the king: a stick figure with a cape, ermine collar, sceptre, moustache and crown -----
      const look = eio(seg(t, 5450, 5800)), happy = eio(seg(t, 5850, 6350)), wink = eo(seg(t, 6600, 6720)) - eo(seg(t, 7300, 7450));
      const bob = rev ? Math.sin(t * 0.012) * 2.5 * happy : 0, up = back(seg(t, 5900, 6400));
      c.save(); c.translate(0, bob);
      // cape
      const cg = c.createLinearGradient(-110, 0, 110, 0); cg.addColorStop(0, '#7c0a1e'); cg.addColorStop(0.5, '#c4163a'); cg.addColorStop(1, '#6a081a');
      c.fillStyle = cg; c.strokeStyle = '#4a0612'; c.lineWidth = 4; c.beginPath(); c.moveTo(-34, -30); c.quadraticCurveTo(-96, 40, -118, 196); c.quadraticCurveTo(0, 224, 118, 196); c.quadraticCurveTo(96, 40, 34, -30); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#fff8ea'; c.beginPath(); c.moveTo(-118, 196); c.quadraticCurveTo(0, 224, 118, 196); c.lineTo(122, 214); c.quadraticCurveTo(0, 244, -122, 214); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#1a0633'; for (let i = -4; i <= 4; i++) { c.beginPath(); c.ellipse(i * 24, 219 - Math.abs(i) * 1.6, 3, 5, 0, 0, TAU); c.fill(); }
      // body
      c.strokeStyle = '#fff'; c.lineWidth = 13; c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, -34); c.lineTo(0, 90); c.moveTo(0, 90); c.lineTo(-62, 124); c.lineTo(-62, 232); c.moveTo(0, 90); c.lineTo(62, 124); c.lineTo(62, 232); c.stroke();
      const hand = sx => [sx * lerp(172, 150, up), lerp(4, -150, up)];
      for (const sx of [-1, 1]) { const [hx, hy2] = hand(sx); c.beginPath(); c.moveTo(0, 6); c.lineTo(sx * lerp(96, 112, up), lerp(34, -60, up)); c.lineTo(hx, hy2); c.stroke(); }
      // sceptre in his right hand
      { const [hx, hy2] = hand(1); c.strokeStyle = '#5a3200'; c.lineWidth = 12; c.beginPath(); c.moveTo(hx, hy2 + 70); c.lineTo(hx, hy2 - 96); c.stroke(); c.strokeStyle = '#ffd23f'; c.lineWidth = 7; c.beginPath(); c.moveTo(hx, hy2 + 70); c.lineTo(hx, hy2 - 96); c.stroke();
        c.fillStyle = '#3bd0ff'; c.strokeStyle = '#5a3200'; c.lineWidth = 3; c.beginPath(); c.arc(hx, hy2 - 108, 15, 0, TAU); c.fill(); c.stroke(); c.fillStyle = 'rgba(255,255,255,.8)'; c.beginPath(); c.arc(hx - 5, hy2 - 113, 4, 0, TAU); c.fill(); }
      // ermine collar
      c.fillStyle = '#fff8ea'; c.strokeStyle = '#4a0612'; c.lineWidth = 3; c.beginPath(); c.ellipse(0, -28, 50, 17, 0, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = '#1a0633'; for (let i = -2; i <= 2; i++) { c.beginPath(); c.ellipse(i * 19, -24 + Math.abs(i) * -1.5, 2.6, 4.5, 0, 0, TAU); c.fill(); }
      // head
      const hy = -86;
      c.fillStyle = '#fff3da'; c.strokeStyle = '#2a1040'; c.lineWidth = 5; c.beginPath(); c.arc(0, hy, 52, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = `rgba(255,96,128,${0.5 * happy})`; c.beginPath(); c.ellipse(-33, hy + 13, 10, 7, 0, 0, TAU); c.ellipse(33, hy + 13, 10, 7, 0, 0, TAU); c.fill();
      // eyebrows: stern at first, lifting when he sees the name
      c.strokeStyle = '#4a3a55'; c.lineWidth = 4.5; c.lineCap = 'round';
      const by = hy - 27 - 6 * look - 2 * happy;
      for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(sx * 32, by - 2 * (1 - happy)); c.quadraticCurveTo(sx * 20, by - 6 * happy, sx * 9, by + 6 * (1 - happy)); c.stroke(); }
      // eyes: he looks up at the crown; the right one winks
      for (const sx of [-1, 1]) {
        const ex = sx * 20, ey = hy - 8, shut = sx > 0 ? cl(wink) : 0;
        if (shut > 0.6) { c.strokeStyle = '#2a1040'; c.lineWidth = 4.5; c.beginPath(); c.moveTo(ex - 11, ey + 3); c.quadraticCurveTo(ex, ey - 9, ex + 11, ey + 3); c.stroke(); }
        else {
          c.fillStyle = '#fff'; c.strokeStyle = '#2a1040'; c.lineWidth = 3; c.beginPath(); c.ellipse(ex, ey, 11, 13 * (1 - shut * 0.9) * (1 - 0.18 * happy), 0, 0, TAU); c.fill(); c.stroke();
          c.fillStyle = '#2a1040'; c.beginPath(); c.arc(ex, ey - 6.5 * look, 5.2, 0, TAU); c.fill();
          c.fillStyle = '#fff'; c.beginPath(); c.arc(ex - 1.8, ey - 6.5 * look - 2, 1.8, 0, TAU); c.fill();
        }
      }
      if (wink > 0.2) sparkle(c, 38, hy - 20, 14 * Math.sin(cl(seg(t, 6620, 7000)) * Math.PI), t * 0.006, '#fff7b0');
      // mouth: a regal straight line that breaks into a grin
      const my = hy + 27, mw = lerp(11, 21, happy);
      if (happy > 0.45) { c.fillStyle = '#7a1f2a'; c.strokeStyle = '#2a1040'; c.lineWidth = 3; c.beginPath(); c.moveTo(-mw, my - 2); c.lineTo(mw, my - 2); c.quadraticCurveTo(mw * 0.8, my + 16 * happy, 0, my + 17 * happy); c.quadraticCurveTo(-mw * 0.8, my + 16 * happy, -mw, my - 2); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.fillRect(-mw * 0.7, my - 1, mw * 1.4, 4); }
      else { c.strokeStyle = '#2a1040'; c.lineWidth = 4; c.beginPath(); c.moveTo(-mw, my); c.quadraticCurveTo(0, my - 3 + 14 * happy, mw, my); c.stroke(); }
      // moustache and little beard
      for (const sx of [-1, 1]) { c.strokeStyle = '#2a1040'; c.lineWidth = 10; c.beginPath(); c.moveTo(sx * 2, hy + 15); c.quadraticCurveTo(sx * 18, hy + 25, sx * 32, hy + 13 - 6 * happy); c.stroke(); c.strokeStyle = '#f2ece0'; c.lineWidth = 6; c.beginPath(); c.moveTo(sx * 2, hy + 15); c.quadraticCurveTo(sx * 18, hy + 25, sx * 32, hy + 13 - 6 * happy); c.stroke(); }
      c.fillStyle = '#f2ece0'; c.strokeStyle = '#2a1040'; c.lineWidth = 3; c.beginPath(); c.moveTo(-9, hy + 46); c.quadraticCurveTo(0, hy + 66, 9, hy + 46); c.quadraticCurveTo(0, hy + 50, -9, hy + 46); c.fill(); c.stroke();
      c.strokeStyle = '#d9b98a'; c.lineWidth = 3; c.beginPath(); c.moveTo(-2, hy + 2); c.quadraticCurveTo(5, hy + 9, -1, hy + 11); c.stroke();
      // the crown: a wobble of anticipation, then it lifts, spins round, and lands showing the name
      const spin = seg(t, 4500, 5400), ang = Math.sin(seg(t, 4250, 4500) * TAU) * 0.3 + 3 * Math.PI * eo(spin);
      c.save(); c.translate(0, hy - 56 - Math.sin(spin * Math.PI) * 16 - (rev ? 2 : 0)); c.rotate(Math.sin(spin * Math.PI) * 0.06);
      drawCrown(c, d.name, ang, t, rp);
      c.restore();
      c.restore();
      if (rev) for (let i = 0; i < 10; i++) { const a2 = t * 0.0014 + i * TAU / 10; sparkle(c, Math.cos(a2) * 150, -146 + Math.sin(a2) * 40, 5 + 4 * Math.sin(t * 0.006 + i), t * 0.003, i % 2 ? '#fff' : '#ffe27a'); }
      c.restore();
      if (rev) {   // gold confetti and the flash as the crown lands
        for (let i = 0; i < 60; i++) { const age = (t - 5400 - hash(i) * 900); if (age < 0) continue; const a2 = age % 2600; const x = (hash(i, 1) - 0.5) * 2 * s.vw + Math.sin(a2 * 0.004 + i) * 40, y = -s.vh - 30 + a2 * (0.35 + hash(i, 2) * 0.3); c.save(); c.translate(x, y); c.rotate(a2 * 0.006 + i); c.fillStyle = ['#ffd23f', '#fff2a0', '#ff5d8f', '#c77dff'][i % 4]; c.fillRect(-10, -5 * Math.cos(a2 * 0.01 + i), 20, 10 * Math.cos(a2 * 0.01 + i)); c.restore(); }
        const fl = 1 - seg(t, 5400, 5750); if (fl > 0) { c.fillStyle = `rgba(255,250,220,${fl * 0.85})`; c.fillRect(-s.vw, -s.vh, s.vw * 2, s.vh * 2); }
      }
      c.restore();
    },
  };

  // =====================================================================
  // 6. THE COMEBACK KID — fire climbs the ranking ladder
  // =====================================================================
  const GAP = 210;
  // The story: a tiny ember at the very bottom wakes up, climbs the ranking ladder head-butting every
  // rival off, slips when a burnt rung snaps, nearly goes out... then rockets past everyone.
  function ladder(d) {
    if (d._l) return d._l;
    const rivals = (d.ladder || []).filter(p => !p.me).map(p => p.name).reverse();   // lowest-ranked rival on the bottom rung
    const R = Math.max(4, rivals.length), names = Array(R - rivals.length).fill(null).concat(rivals);
    const ry = i => -(i + 1) * GAP, top = ry(R - 1) - 150;
    // hops up to the second-highest rung, each one quicker than the last
    const hops = R - 1, ratio = 0.9, total = 3000, first = total * (1 - ratio) / (1 - Math.pow(ratio, hops));
    const start = [], dur = [], land = []; let at = 1300;
    for (let k = 0; k < hops; k++) { const dd = first * Math.pow(ratio, k); start.push(at); dur.push(dd); at += dd; land.push(at); }
    const knock = names.map((n, i) => i < hops ? land[i] - dur[i] * 0.18 : 5560);
    return (d._l = { names, R, ry, top, start, dur, land, knock, hops });
  }
  function emberAt(L, t) {
    const R = L.R, y2 = L.ry(R - 2), y4 = L.ry(R - 4);
    if (t < 1300) return { x: 0, y: 0, sc: lerp(0.22, 0.7, eo(seg(t, 900, 1300))), st: 1 + 0.3 * Math.sin(seg(t, 900, 1300) * Math.PI), mood: t < 520 ? 'sleep' : 'up' };
    if (t < 4300) {
      let k = 0; while (k < L.hops - 1 && t >= L.land[k]) k++;
      const p = cl((t - L.start[k]) / L.dur[k]), y0 = k === 0 ? 0 : L.ry(k - 1), y1 = L.ry(k);
      const st = p < 0.15 ? lerp(0.72, 1.3, p / 0.15) : p > 0.86 ? lerp(1.25, 0.76, (p - 0.86) / 0.14) : 1.25;
      return { x: (k % 2 ? 1 : -1) * 26 * Math.sin(p * Math.PI), y: lerp(y0, y1, eio(p)) - Math.sin(p * Math.PI) * 64, sc: 0.7 + 0.45 * (k + p) / L.hops, st, mood: 'go' };
    }
    if (t < 4450) return { x: 0, y: y2, sc: 1.15, st: 1 - 0.1 * Math.sin(seg(t, 4300, 4450) * Math.PI * 3), mood: 'uhoh' };
    if (t < 4850) { const p = seg(t, 4450, 4850); return { x: Math.sin(p * 9) * 12, y: lerp(y2, y4, p * p), sc: lerp(1.15, 0.42, p), st: 1.3, mood: 'uhoh' }; }
    if (t < 5050) return { x: 0, y: y4, sc: 0.42, st: 0.8, mood: 'sad', dim: 1 };
    if (t < 5200) { const p = seg(t, 5050, 5200); return { x: (hash(Math.floor(t / 25)) - 0.5) * 10 * p, y: y4, sc: lerp(0.42, 0.95, p), st: lerp(0.8, 0.5, p), mood: 'go' }; }
    if (t < 5600) { const p = seg(t, 5200, 5600); return { x: 0, y: lerp(y4, L.top, p * p), sc: 1.25, st: 1.9, mood: 'go', rocket: 1 }; }
    return null;
  }
  // The ember itself: a flame with a face. Origin at its base.
  function drawEmber(c, e, t) {
    c.save(); c.translate(e.x, e.y); c.scale(e.sc, e.sc * e.st);
    const sway = Math.sin(t * 0.02) * 12, dim = e.dim ? 0.55 : 1;
    c.save(); c.globalCompositeOperation = 'lighter'; const hg = c.createRadialGradient(0, -70, 10, 0, -70, 210); hg.addColorStop(0, `rgba(255,150,40,${0.45 * dim})`); hg.addColorStop(1, 'rgba(255,150,40,0)'); c.fillStyle = hg; c.fillRect(-220, -290, 440, 440); c.restore();
    const body = (w, h, tip) => { c.beginPath(); c.moveTo(tip, -h); c.bezierCurveTo(w * 0.5, -h * 0.62, w, -h * 0.3, w * 0.86, -h * 0.1); c.bezierCurveTo(w * 0.72, h * 0.08, -w * 0.72, h * 0.08, -w * 0.86, -h * 0.1); c.bezierCurveTo(-w, -h * 0.3, -w * 0.5, -h * 0.62, tip, -h); c.closePath(); };
    const og = c.createLinearGradient(0, -180, 0, 10); og.addColorStop(0, e.dim ? '#b3401a' : '#ff3b1a'); og.addColorStop(0.55, e.dim ? '#c9661a' : '#ff8a1a'); og.addColorStop(1, e.dim ? '#d9a13a' : '#ffd23f');
    body(78, 180, sway); c.fillStyle = og; c.fill();
    body(46, 108, sway * 0.5); c.fillStyle = e.dim ? '#ffd98a' : '#fff3a0'; c.fill();
    // face
    const ey = -52; c.lineCap = 'round';
    const eye = (sx, open, px, py) => { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(sx * 22, ey, 13, 16 * open, 0, 0, TAU); c.fill(); c.fillStyle = '#3a1200'; c.beginPath(); c.arc(sx * 22 + px, ey + py, 6, 0, TAU); c.fill(); };
    c.strokeStyle = '#3a1200'; c.lineWidth = 5;
    if (e.mood === 'sleep') { for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(sx * 22 - 11, ey); c.lineTo(sx * 22 + 11, ey); c.stroke(); } }
    else if (e.mood === 'happy') { for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(sx * 22 - 12, ey + 4); c.quadraticCurveTo(sx * 22, ey - 12, sx * 22 + 12, ey + 4); c.stroke(); } c.beginPath(); c.moveTo(-16, ey + 22); c.quadraticCurveTo(0, ey + 40, 16, ey + 22); c.stroke(); }
    else if (e.mood === 'uhoh') { eye(-1, 1.15, 0, 5); eye(1, 1.15, 0, 5); c.fillStyle = '#3a1200'; c.beginPath(); c.ellipse(0, ey + 30, 8, 11, 0, 0, TAU); c.fill(); }
    else if (e.mood === 'sad') { eye(-1, 0.55, 0, 4); eye(1, 0.55, 0, 4); c.beginPath(); c.moveTo(-12, ey + 32); c.quadraticCurveTo(0, ey + 22, 12, ey + 32); c.stroke(); }
    else if (e.mood === 'up') { eye(-1, 1, 0, -7); eye(1, 1, 0, -7); }
    else { eye(-1, 0.9, 0, -2); eye(1, 0.9, 0, -2); for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(sx * 36, ey - 22); c.lineTo(sx * 9, ey - 12); c.stroke(); } c.beginPath(); c.moveTo(-11, ey + 28); c.lineTo(11, ey + 28); c.stroke(); }
    c.restore();
  }
  const comeback = {
    title: 'THE COMEBACK KID', sub: 'Rose from the ashes', icon: '🔥', reveal: 6300,
    cues(d) {
      const L = ladder(d), q = [], PENT = [0, 3, 5, 7, 10];
      // night, one ember
      q.push([0, s => s.whoosh(0, 1.6, 0.04, 300, 700, { peak: 0.5, rev: 0.5 })]);
      for (let t = 150; t < 900; t += 190) q.push([t, s => s.noise(0, 0.03, 0.05, 3000 + hash(t) * 3000, 'bandpass', { q: 3 })]);
      q.push([520, s => { s.pluck(N(76), 0, 0.2, 0.08); s.pluck(N(83), 0.11, 0.25, 0.08); }]);   // it opens its eyes
      q.push([900, s => { s.whoosh(0, 0.45, 0.16, 500, 3500, { peak: 0.85 }); s.tone(N(52), 0, 0.4, 'sawtooth', 0.07, N(64), { cut: 1800 }); }]);
      // the climb: each hop is the next note of a rising scale, each landing a drum and a rival sent flying
      q.push([1300, s => s.pad([N(40), N(47), N(52), N(55)], 0, 3.0, 0.05, { cut: 500, cut2: 2600, a: 2.6, rel: 0.05, rev: 0.4 })]);
      for (let k = 0; k < L.hops; k++) {
        const note = 64 + PENT[k % 5] + 12 * Math.floor(k / 5);
        q.push([L.start[k], s => { s.tone(N(note - 12), 0, 0.16, 'sine', 0.12, N(note)); s.pluck(N(note), 0.04, 0.3, 0.1, { rev: 0.3 }); }]);
        q.push([L.land[k] - 20, s => { s.kick(0, 0.36, { f: 130, f2: 46, dur: 0.16 }); s.noise(0, 0.05, 0.12, 2500, 'bandpass', { rev: 0.1 }); }]);
        if (L.names[k]) { const pan = (k % 2 ? 1 : -1) * 0.7; q.push([L.knock[k], s => { s.snare(0, 0.34, { pan: pan * 0.5 }); s.tone(N(52), 0, 0.1, 'square', 0.08, N(45), { pan: pan * 0.5 }); s.slide(1350, 210, 0.05, 0.8, 0.11, { pan, vib: [11, 25], rev: 0.35 }); }]); }
      }
      for (let t = 1300; t < 4300; t += 70) q.push([t, s => s.noise(0, 0.015 + hash(t) * 0.04, (0.05 + hash(t, 1) * 0.12) * (0.4 + 0.6 * (t - 1300) / 3000), 2000 + hash(t, 2) * 5000, 'bandpass', { q: 2, pan: hash(t, 3) * 2 - 1, rev: 0.1 })]);
      // the rung snaps: everything stops, and down it goes
      q.push([4300, s => { s.noise(0, 0.09, 0.4, 1800, 'bandpass', { q: 1 }); s.tone(220, 0, 0.12, 'square', 0.12, 90); s.noise(0.02, 0.2, 0.2, 400, 'lowpass'); }]);
      q.push([4450, s => s.slide(N(84), N(52), 0, 0.42, 0.11, { vib: [12, 30], rev: 0.4 })]);
      q.push([4850, s => { s.kick(0, 0.3, { f: 90, f2: 40, dur: 0.14 }); s.noise(0.02, 0.3, 0.07, 5000, 'highpass', { f2: 1500 }); s.pluck(N(52), 0.05, 0.3, 0.05); }]);
      // not done yet: it winds up and launches
      q.push([5050, s => { s.riser(0, 0.5, 0.2); s.tone(N(40), 0, 0.5, 'sawtooth', 0.08, N(64), { cut: 2500, sus: true, a: 0.3, rel: 0.02 }); }]);
      q.push([5200, s => { s.whoosh(0, 0.42, 0.26, 700, 7000, { peak: 0.9, q: 1 }); s.brass(N(52), 0, 0.4, 0.12, { fall: N(76), bright: 8 }); s.kick(0, 0.45, { f: 150, f2: 40, dur: 0.25 }); }]);
      if (L.names[L.R - 1]) q.push([5560, s => { s.snare(0, 0.36); s.slide(1500, 220, 0.03, 0.8, 0.1, { pan: 0.7, vib: [11, 25], rev: 0.35 }); }]);
      // the explosion and the fanfare
      q.push([5600, s => { s.boom(0, 0.75, 2.5); s.noise(0, 0.25, 0.4, 4000, 'highpass', { rev: 0.5 }); s.noise(0, 2.7, 0.3, 480, 'lowpass', { rev: 0.7 }); s.cym(0, 3.0, 0.18); }]);
      q.push([5950, s => {
        [[52, 0, 0.11], [56, 0.13, 0.11], [59, 0.26, 0.11]].forEach(([m, at, len]) => { s.brass(N(m), at, len, 0.12, { pan: -0.2 }); s.brass(N(m + 12), at, len, 0.07, { pan: 0.2 }); });
        [[40, 0.1], [52, 0.1], [56, 0.09], [59, 0.1], [64, 0.15], [68, 0.09]].forEach(([m, v], i) => s.brass(N(m), 0.4, 1.25, v, { pan: (i - 2.5) * 0.22, bright: 7.5 }));
        s.kick(0.4, 0.55, { f: 115, f2: 38, dur: 0.6 }); s.cym(0.4, 1.8, 0.13);
      }]);
      q.push([6680, s => { s.tone(N(64), 0, 0.14, 'sine', 0.1, N(76)); s.pluck(N(88), 0.08, 0.4, 0.09, { rev: 0.4 }); }]);   // it hops onto its name
      q.push([7350, s => { [[40, 0.1], [52, 0.09], [59, 0.08], [64, 0.1], [68, 0.07], [71, 0.07]].forEach(([m, v], i) => s.brass(N(m), 0, 0.9, v, { pan: (i - 2.5) * 0.22 })); s.boom(0, 0.4, 1.1); s.cym(0, 2.0, 0.14); }]);
      for (let t = 6200; t < 8300; t += 85) q.push([t, s => s.noise(0, 0.03, 0.03 + hash(t) * 0.05, 2500 + hash(t, 1) * 3500, 'bandpass', { q: 2, pan: hash(t, 2) * 2 - 1, rev: 0.15 })]);
      return q;
    },
    draw(s, t, d) {
      const L = ladder(d), R = L.R, e = emberAt(L, t), boom = t >= 5600, bp = seg(t, 5600, 6300), heat = seg(t, 1300, 5600) * (t > 4450 && t < 5200 ? 0.45 : 1);
      vgrad(s.c, s, ['#05061a', '#0d1036', '#1a0d2e']);
      const c0 = s.c; c0.save(); c0.globalAlpha = (boom ? 1 : heat) * 0.75; vgrad(c0, s, ['rgba(120,20,0,0)', '#5a1200', '#c23b00']); c0.restore();
      const c = begin(s);
      const fitZ = Math.min(1.35, s.vw / 340); c.scale(fitZ, fitZ);
      const vh = s.vh / fitZ, vw = s.vw / fitZ, revealY = L.top - 70;
      const follow = e ? e.y - 90 : L.top - 90;
      const camY = boom ? lerp(L.top - 90, revealY + 30, eio(bp)) : lerp(-150, follow, eio(seg(t, 1050, 1700)));
      const shake = boom ? (hash(Math.floor(t / 30)) - 0.5) * 40 * (1 - seg(t, 5600, 6400)) : (t > 4300 && t < 4450 ? (hash(Math.floor(t / 25)) - 0.5) * 12 : 0);
      for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(255,255,255,${0.2 + 0.5 * hash(i, 3)})`; c.beginPath(); c.arc((hash(i) - 0.5) * 2 * vw, (hash(i, 1) - 0.5) * 2 * vh, 2.5, 0, TAU); c.fill(); }
      c.save(); c.translate(shake, -camY + shake * 0.5);
      // ground + the ash pile it starts in
      c.fillStyle = '#0b0a18'; c.fillRect(-vw - 60, 0, vw * 2 + 120, 900);
      c.fillStyle = '#2a2530'; c.beginPath(); c.ellipse(0, 4, 120, 22, 0, 0, TAU); c.fill(); c.fillStyle = '#3a343f'; c.beginPath(); c.ellipse(-14, 0, 70, 12, 0, 0, TAU); c.fill();
      // how high the fire has got so far: everything below is charred
      const peakY = t < 1300 ? 1 : t < 4300 ? e.y : t < 5200 ? L.ry(R - 2) : e ? Math.min(L.ry(R - 2), e.y) : L.top;
      for (const sx of [-1, 1]) { c.lineWidth = 26; c.lineCap = 'butt'; c.strokeStyle = '#8a5a2b'; c.beginPath(); c.moveTo(sx * 190, L.top + 30); c.lineTo(sx * 190, Math.min(0, peakY)); c.stroke(); if (peakY < 0) { c.strokeStyle = '#1c120c'; c.beginPath(); c.moveTo(sx * 190, peakY); c.lineTo(sx * 190, 0); c.stroke(); } }
      for (let i = 0; i < R; i++) {
        const y = L.ry(i), burnt = y >= peakY - 4;
        if (i === R - 2 && t >= 4400) {   // the rung that gives way
          const dt = t - 4400; if (dt > 1400) continue;
          for (const sx of [-1, 1]) { c.save(); c.translate(sx * 95 + sx * dt * 0.05, y + dt * dt * 0.0009); c.rotate(sx * dt * 0.004); c.strokeStyle = '#1c120c'; c.lineWidth = 20; c.beginPath(); c.moveTo(-90, 0); c.lineTo(90, 0); c.stroke(); c.restore(); }
          continue;
        }
        c.strokeStyle = burnt ? '#1c120c' : '#a06a34'; c.lineWidth = 20; c.beginPath(); c.moveTo(-190, y); c.lineTo(190, y); c.stroke();
        if (burnt && !boom) for (let j = 0; j < 3; j++) { const ph = (t * 0.003 + hash(i * 7 + j)) % 1; c.fillStyle = `rgba(255,${130 + j * 40},30,${0.6 * (1 - ph)})`; c.beginPath(); c.arc(-110 + j * 110 + Math.sin(t * 0.01 + j) * 8, y - 14 - ph * 46, 16 * (1 - ph), 0, TAU); c.fill(); }
      }
      rr(c, -250, L.top + 120, 500, 30, 12); c.fillStyle = '#c9972a'; c.fill();
      // rivals' name plates: knocked off as the ember arrives
      const plate = (name, x, y, rot, burnt) => { c.save(); c.translate(x, y); c.rotate(rot); rr(c, -165, -44, 330, 88, 18); c.fillStyle = burnt ? '#2a1a12' : '#fff6dc'; c.fill(); c.lineWidth = 7; c.strokeStyle = burnt ? '#ff6a00' : '#6a431d'; c.stroke(); label(c, name, 0, 3, { size: 50, font: FU, fill: burnt ? '#ff9a3c' : '#3a2410', w: 290 }); c.restore(); };
      L.names.forEach((name, i) => {
        if (!name) return; const y = L.ry(i), dir = i % 2 ? 1 : -1;
        if (t < L.knock[i]) return plate(name, 0, y - 46, 0, false);
        const dt = t - L.knock[i]; if (dt > 2600) return;
        plate(name, dir * dt * (0.42 + hash(i) * 0.25), y - 46 - dt * 0.34 + dt * dt * 0.0011, dir * dt * 0.007, true);
      });
      // its trail, then the ember itself
      if (e && t >= 1250) {
        c.save(); c.globalCompositeOperation = 'lighter'; const n = e.rocket ? 90 : 40, len = e.rocket ? 900 : 260;
        for (let j = 0; j < n; j++) { const ph = (t * (0.0016 + hash(j, 4) * 0.0014) + hash(j)) % 1, yy = e.y + hash(j, 1) * len * ph + 10, x = e.x + (hash(j, 2) - 0.5) * 120 * e.sc * (1 - ph * 0.5);
          const r = (1 - ph) * (18 + hash(j, 3) * 26) * e.sc * (e.dim ? 0.4 : 1); c.fillStyle = ph < 0.3 ? `rgba(255,230,140,${0.45 * (1 - ph)})` : ph < 0.65 ? `rgba(255,140,20,${0.4 * (1 - ph)})` : `rgba(210,40,0,${0.3 * (1 - ph)})`; c.beginPath(); c.arc(x, yy, r, 0, TAU); c.fill(); }
        c.restore();
      }
      if (e) drawEmber(c, e, t);
      if (t > 520 && t < 1250) { const zz = seg(t, 520, 1250); label(c, '!', 46, -150 - zz * 20, { size: 60 * Math.sin(Math.min(1, zz * 3) * Math.PI / 2), font: FD, fill: '#ffd23f', stroke: '#3a1200', lw: 6, weight: '400' }); }
      // explosion + the name
      if (boom) {
        c.save(); c.translate(0, revealY);
        for (let k = 0; k < 3; k++) { const rp = seg(t, 5600 + k * 140, 6500 + k * 140); if (rp > 0 && rp < 1) { c.strokeStyle = `rgba(255,${200 - k * 50},80,${1 - rp})`; c.lineWidth = 30 * (1 - rp); c.beginPath(); c.arc(0, 0, rp * 900, 0, TAU); c.stroke(); } }
        const sk = seg(t, 5600, 6600); if (sk < 1) for (let i = 0; i < 46; i++) { const a = hash(i, 11) * TAU, r0 = sk * (500 + hash(i, 12) * 700); c.strokeStyle = `rgba(255,220,120,${1 - sk})`; c.lineWidth = 6; c.beginPath(); c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); c.lineTo(Math.cos(a) * (r0 + 70), Math.sin(a) * (r0 + 70)); c.stroke(); }
        rays(c, 0, 0, 1400, 14, t * 0.0005, '#ffb347', 0.16 * bp);
        c.save(); c.globalCompositeOperation = 'lighter';
        for (let j = 0; j < 50; j++) { const ph = (t * (0.0011 + hash(j, 14) * 0.001) + hash(j, 13)) % 1; c.fillStyle = ph < 0.4 ? `rgba(255,200,60,${0.4 * (1 - ph)})` : `rgba(230,60,0,${0.32 * (1 - ph)})`; c.beginPath(); c.arc((hash(j, 15) - 0.5) * 820, 90 - ph * 300, (1 - ph) * (40 + hash(j, 16) * 40) * bp, 0, TAU); c.fill(); }
        c.restore();
        const sc = lerp(0.1, 1, elastic(seg(t, 5750, 6500))), size = 170, maxW = Math.min(900, vw * 2 - 60);
        c.save(); c.scale(sc, sc);
        const g = c.createLinearGradient(0, -80, 0, 90); g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, '#fff27a'); g.addColorStop(0.65, '#ff9a1a'); g.addColorStop(1, '#e02a00');
        c.shadowColor = '#ff6a00'; c.shadowBlur = 50;
        label(c, d.name, 0, 0, { size, font: FD, fill: '#5a0d00', stroke: '#5a0d00', lw: 30, w: maxW, weight: '400' });
        c.shadowBlur = 0;
        label(c, d.name, 0, 0, { size, font: FD, fill: g, stroke: '#7a1500', lw: 8, w: maxW, weight: '400' });
        sweep(c, d.name, 0, 0, size, FD, maxW, ((t - 6400) % 1900) / 1000, '400');
        c.restore();
        // the ember, pleased with itself, hops onto its own name
        const hop = seg(t, 6400, 6750);
        if (hop > 0) drawEmber(c, { x: Math.sin(t * 0.004) * 30, y: -92 - (1 - back(hop)) * 420 - Math.abs(Math.sin(t * 0.008)) * 14 * (hop >= 1 ? 1 : 0), sc: 0.55, st: 1 + 0.08 * Math.sin(t * 0.016), mood: 'happy' }, t);
        c.restore();
      }
      c.restore();
      const fl = boom ? 1 - seg(t, 5600, 6050) : 0; if (fl > 0) { c.fillStyle = `rgba(255,245,220,${fl})`; c.fillRect(-vw, -vh, vw * 2, vh * 2); }
      c.restore();
    },
  };

  // =====================================================================================
  // Chaos mode awards. Each is a short story that ends on the winner's name.
  // =====================================================================================
  const goldName = (c, name, y, size, maxW, t, t0) => {   // the shared big gold name, popping in at t0
    const sc = lerp(0.1, 1, elastic(seg(t, t0, t0 + 750))); if (t < t0) return;
    c.save(); c.translate(0, y); c.scale(sc, sc);
    const g = c.createLinearGradient(0, -size * 0.5, 0, size * 0.5); g.addColorStop(0, '#fffbe0'); g.addColorStop(0.45, '#ffd23f'); g.addColorStop(1, '#d98a00');
    label(c, name, 0, 0, { size, font: FD, fill: '#1b1030', stroke: '#1b1030', lw: 28, w: maxW, weight: '400' });
    label(c, name, 0, 0, { size, font: FD, fill: g, stroke: '#5a3a00', lw: 7, w: maxW, weight: '400' });
    sweep(c, name, 0, 0, size, FD, maxW, ((t - t0 - 500) % 2200) / 1000, '400');
    c.restore();
  };
  const gameCard = (c, x, y, w, txt, hue, rot, fill) => { c.save(); c.translate(x, y); c.rotate(rot || 0); const h = w * 1.4; rr(c, -w / 2, -h / 2, w, h, w * 0.14); c.fillStyle = fill || `hsl(${hue} 80% 55%)`; c.fill(); c.lineWidth = w * 0.06; c.strokeStyle = 'rgba(255,255,255,.85)'; c.stroke(); if (txt) label(c, txt, 0, w * 0.04, { size: w * 0.62, font: FU, fill: '#fff', stroke: 'rgba(0,0,0,.35)', lw: w * 0.06, w: w * 0.8, weight: '700' }); c.restore(); };

  // ---------- THE SNIPER: the roof, the round, the scope, the trigger, the shot, the card, and the shell with the name on it ----------
  // The shooter, prone on a ledge and facing right, all shadow with a line of light along the top. Origin: the ledge under the chest.
  const sniperFig = (c, x, y, sc, t) => {
    c.save(); c.translate(x, y); c.scale(sc, sc); c.lineCap = 'round'; c.lineJoin = 'round'; const D = '#03050d', RIM = '#6f86e8';
    const limb = (pts, w) => { for (const [col, dy, ww] of [[RIM, -5, w + 5], [D, 0, w]]) { c.strokeStyle = col; c.lineWidth = ww; c.beginPath(); pts.forEach(([px, py], i) => i ? c.lineTo(px, py + dy) : c.moveTo(px, py + dy)); c.stroke(); } };
    limb([[-380, -18], [-250, -22], [-130, -30]], 34); limb([[-384, -20], [-394, -46]], 22); limb([[-360, -14], [-240, -16], [-120, -26]], 36);   // legs and a boot
    limb([[30, -84], [112, -80]], 22); limb([[112, -82], [236, -84]], 26); limb([[236, -86], [470, -88]], 9); limb([[470, -88], [566, -88]], 17);   // stock, receiver, barrel, suppressor
    limb([[330, -84], [314, -8]], 6); limb([[334, -84], [358, -8]], 6);   // bipod
    limb([[176, -102], [176, -92]], 9); limb([[226, -102], [226, -92]], 9); limb([[140, -118], [250, -118]], 22); limb([[250, -118], [270, -118]], 31);   // the scope
    limb([[-130, -34], [-30, -52], [50, -70]], 62);   // back
    limb([[40, -66], [72, -18]], 30); limb([[72, -18], [130, -70]], 26);   // an arm down to the elbow and up to the grip
    c.fillStyle = RIM; c.beginPath(); c.arc(86, -110, 37, 0, TAU); c.fill(); c.fillStyle = D; c.beginPath(); c.arc(86, -104, 35, 0, TAU); c.fill(); limb([[104, -120], [132, -118]], 11);   // head, eye to the glass
    const gl = Math.max(0, Math.sin(seg(t, 600, 1000) * Math.PI)); if (gl > 0) { sparkle(c, 274, -118, 90 * gl, t * 0.004, '#ff3b3b'); sparkle(c, 274, -118, 36 * gl, -t * 0.006, '#fff'); }
    c.restore();
  };
  const cartridge = (c, x, y, L, r, rot) => {   // base at the origin, bullet pointing right
    c.save(); c.translate(x, y); c.rotate(rot || 0); const g = c.createLinearGradient(0, -r, 0, r); g.addColorStop(0, '#fff3b8'); g.addColorStop(0.3, '#f1c452'); g.addColorStop(1, '#7c540f');
    c.fillStyle = '#c0672a'; c.beginPath(); c.moveTo(L * 0.55, -r * 0.72); c.quadraticCurveTo(L * 0.85, -r * 0.62, L, 0); c.quadraticCurveTo(L * 0.85, r * 0.62, L * 0.55, r * 0.72); c.closePath(); c.fill();
    c.fillStyle = g; rr(c, 0, -r, L * 0.5, r * 2, r * 0.2); c.fill(); c.beginPath(); c.moveTo(L * 0.5 - 3, -r); c.lineTo(L * 0.6, -r * 0.72); c.lineTo(L * 0.6, r * 0.72); c.lineTo(L * 0.5 - 3, r); c.closePath(); c.fill();
    c.fillStyle = '#7c540f'; c.fillRect(-r * 0.1, -r * 1.07, r * 0.3, r * 2.14); c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(r * 0.5, -r * 0.72, L * 0.42, r * 0.22);
    c.restore();
  };
  const GLOVE = ['#4a5cae', '#1a2248', '#03050d'];
  const sniper = {
    title: 'THE SNIPER', sub: 'One shot, one bust', icon: '🎯', reveal: 6700, thumb: 8100, dur: 9000,
    cues() {
      const q = [], beat = (t, v) => q.push([t, s => { s.kick(0, 0.3 * v, { f: 70, f2: 38, dur: 0.16 }); s.kick(0.17, 0.2 * v, { f: 62, f2: 36, dur: 0.14 }); }]);
      q.push([0, s => { s.whoosh(0, 4.3, 0.05, 250, 500, { peak: 0.5, rev: 0.6 }); s.pad([N(38), N(45)], 0, 4.3, 0.05, { cut: 400, a: 1.5, rel: 0.1 }); }]);
      [300, 2000, 2900, 3750].forEach(t => beat(t, 1)); [4320, 4520].forEach(t => beat(t, 1.5));
      q.push([640, s => s.bell(2637, 0, 0.7, 0.03, { pan: 0.4, rev: 0.7 })]);   // the glass catches the light
      // the bolt: back, a round up, forward, down
      q.push([1040, s => { s.noise(0, 0.03, 0.3, 2200, 'bandpass', { q: 2 }); s.kick(0, 0.3, { f: 150, f2: 70, dur: 0.07 }); s.noise(0.03, 0.14, 0.1, 1200, 'bandpass', { q: 1.5, f2: 500 }); }]);
      q.push([1210, s => { s.bell(N(98), 0, 0.2, 0.05); s.noise(0, 0.02, 0.14, 4000, 'bandpass', { q: 3 }); }]);
      q.push([1310, s => s.noise(0, 0.17, 0.12, 600, 'bandpass', { q: 1.5, f2: 1600 })]);
      q.push([1480, s => { s.noise(0, 0.03, 0.34, 2600, 'bandpass', { q: 2 }); s.kick(0, 0.4, { f: 170, f2: 60, dur: 0.08 }); }]); q.push([1580, s => { s.noise(0, 0.025, 0.24, 1800, 'bandpass', { q: 3 }); s.bell(N(74), 0, 0.2, 0.04); }]);
      for (let t = 1950; t < 3900; t += 110) q.push([t, s => s.noise(0, 0.012, 0.035, 5200, 'bandpass', { q: 6, pan: (t - 2900) / 1200, rev: 0.05 })]);   // scope servo
      [2500, 3200].forEach(t => q.push([t, s => s.tone(1200, 0, 0.06, 'sine', 0.05)]));
      for (let t = 3920, gap = 150; t < 4280; t += gap, gap *= 0.82) q.push([t, s => s.tone(1760, 0, 0.05, 'square', 0.05, 0, { rev: 0.05 })]);   // lock-on
      // the trigger: nothing but a breath held, and the click
      q.push([4300, s => s.noise(0, 0.3, 0.03, 900, 'lowpass', { sus: true, a: 0.2, rel: 0.08 })]);
      q.push([4625, s => { s.noise(0, 0.012, 0.3, 3600, 'bandpass', { q: 3 }); s.tone(2200, 0, 0.02, 'square', 0.06); }]);
      q.push([4650, s => { s.boom(0, 0.9, 1.6); s.noise(0, 0.07, 0.7, 2500, 'highpass', { rev: 0.5 }); s.noise(0.01, 0.5, 0.35, 900, 'bandpass', { q: 0.6, rev: 0.8, f2: 250 }); s.whoosh(0.15, 2.0, 0.1, 1800, 300, { peak: 0.05, rev: 0.9 }); }]);
      q.push([4790, s => { s.whoosh(0, 0.24, 0.2, 900, 5200, { peak: 0.5, pan: -0.8 }); s.whoosh(0.06, 0.2, 0.2, 5200, 1400, { peak: 0.3, pan: 0.8 }); }]);   // it goes past
      q.push([5080, s => { s.kick(0, 0.7, { f: 130, f2: 40, dur: 0.25 }); s.noise(0, 0.05, 0.5, 3200, 'bandpass', { q: 0.8 }); for (let i = 0; i < 9; i++) s.bell(N(96 + Math.floor(hash(i) * 12)), hash(i, 1) * 0.35, 0.5, 0.05, { pan: hash(i, 2) * 2 - 1 }); s.noise(0, 0.3, 0.2, 6500, 'highpass', { rev: 0.4 }); }]);
      q.push([5200, s => { s.tone(N(33), 0, 0.5, 'sine', 0.14, N(26), { sus: true, a: 0.05, rel: 0.1 }); s.riser(0.05, 0.45, 0.07); }]);   // everything slows
      q.push([6400, s => s.bell(2637, 0, 0.5, 0.12, { pan: 0.2 })]); q.push([6550, s => s.bell(2794, 0, 0.35, 0.08)]); q.push([6640, s => s.bell(2637, 0, 0.3, 0.05)]);
      q.push([6700, s => { [[38, 0.12], [45, 0.1], [50, 0.1], [57, 0.08], [62, 0.07]].forEach(([m, v], i) => s.brass(N(m), 0, 1.4, v, { pan: (i - 2) * 0.25, bright: 5 })); s.kick(0, 0.5, { f: 100, f2: 36, dur: 0.5 }); s.cym(0, 2.2, 0.1); }]);
      q.push([7500, s => { s.pluck(N(62), 0, 0.5, 0.08); s.pluck(N(69), 0.12, 0.6, 0.08); s.pluck(N(74), 0.24, 0.9, 0.08); }]);
      q.push([8150, s => { [[38, 0.1], [50, 0.09], [57, 0.08], [62, 0.08], [66, 0.07]].forEach(([m, v], i) => s.brass(N(m), 0, 0.8, v, { pan: (i - 2) * 0.25 })); s.cym(0, 1.4, 0.1); }]);
      return q;
    },
    draw(s, t, d) {
      // shots: 0 the roof: a shape on the ledge, and a red glint · 1 the round goes in · 2 through the scope: three cards, one choice
      //        3 the trigger · 4 the shot · 5 the card, dead centre · 6 the shell comes down with the name on it
      const CUTS = [1000, 1700, 4300, 4650, 5000, 5700]; let shot = 0; while (shot < 6 && t >= CUTS[shot]) shot++;
      vgrad(s.c, s, ['#050818', '#0e1a3d', '#1a2a55']);
      const c = begin(s), Z = Math.min(1, s.vw / 470); c.scale(Z, Z);
      const VW = s.vw / Z, VH = s.vh / Z, all = () => c.fillRect(-VW - 60, -VH - 60, VW * 2 + 120, VH * 2 + 120);
      const TG = [[-300, -330, '7', 150], [0, -235, '3', 320], [290, -280, '12', 205]];
      const sky = () => { for (let i = 0; i < 46; i++) { c.fillStyle = `rgba(255,255,255,${0.2 + 0.6 * hash(i, 3) * (0.6 + 0.4 * Math.sin(t * 0.002 + i))})`; c.beginPath(); c.arc((hash(i) - 0.5) * 2600, -1200 + hash(i, 1) * 1300, 2.2, 0, TAU); c.fill(); }
        c.fillStyle = '#f4f1d0'; c.beginPath(); c.arc(-330, -520, 64, 0, TAU); c.fill(); c.fillStyle = '#0b1532'; c.beginPath(); c.arc(-304, -534, 56, 0, TAU); c.fill(); };
      const city = () => { sky();
        for (let i = -12; i < 12; i++) { const h = 150 + hash(i, 5) * 330; c.fillStyle = i % 2 ? '#080d22' : '#0a1129'; c.fillRect(i * 130, 560 - h, 124, h + 1600); for (let k = 0; k < 6; k++) if (hash(i * 9 + k, 7) > 0.6) { c.fillStyle = 'rgba(255,214,120,.5)'; c.fillRect(i * 130 + 18 + (k % 3) * 34, 590 - h + Math.floor(k / 3) * 46, 16, 22); } }
        TG.forEach(([x, y, n, hue], i) => { c.fillStyle = '#060a1c'; c.fillRect(x - 100, y + 82, 200, 2000); c.fillStyle = '#16204a'; c.fillRect(x - 108, y + 76, 216, 14); gameCard(c, x, y, 108, n, hue, Math.sin(t * 0.002 + i) * 0.03); }); };
      const dusk = () => { const g = c.createRadialGradient(0, 0, 60, 0, 0, Math.max(VW, VH) * 1.1); g.addColorStop(0, '#16204a'); g.addColorStop(1, '#03050d'); c.fillStyle = g; all(); c.save(); c.globalCompositeOperation = 'lighter'; for (let i = 0; i < 12; i++) { c.fillStyle = `rgba(255,214,120,${0.05 + 0.04 * Math.sin(t * 0.003 + i * 2)})`; c.beginPath(); c.arc((hash(i, 60) - 0.5) * 2 * VW, -VH * (0.25 + hash(i, 61) * 0.6), 26 + hash(i, 62) * 50, 0, TAU); c.fill(); } c.restore(); };
      const beatV = (t0, per) => Math.pow(Math.max(0, Math.sin((t - t0) / per * TAU)), 6);
      if (shot === 0) {
        const LY = Math.min(VH * 0.34, 300), z = lerp(1, 1.1, seg(t, 0, 1000)), fs = Math.min(1.05, VW * 2 / 1010);
        c.save(); c.scale(z, z); c.save(); c.translate(VW * 0.25, LY - 500); c.scale(0.62, 0.62); city(); c.restore();
        const hz = c.createLinearGradient(0, LY - 420, 0, LY); hz.addColorStop(0, 'rgba(70,100,220,0)'); hz.addColorStop(1, 'rgba(90,120,235,.5)'); c.fillStyle = hz; c.fillRect(-VW - 80, LY - 420, VW * 2 + 160, 420);   // the glow of the city behind him
        c.fillStyle = '#03050d'; c.fillRect(-VW - 80, LY, VW * 2 + 160, VH * 2); c.fillStyle = '#6f86e8'; c.fillRect(-VW - 80, LY - 6, VW * 2 + 160, 7);   // the ledge
        for (let i = 0; i < 12; i++) { c.fillStyle = '#080d22'; c.fillRect(-VW - 40 + (i % 4) * VW * 0.56, LY + 70 + Math.floor(i / 4) * 150, VW * 0.5, 120); c.fillStyle = hash(i, 77) > 0.5 ? 'rgba(255,214,120,.35)' : '#0b1230'; c.fillRect(-VW + (i % 4) * VW * 0.56 + 40, LY + 100 + Math.floor(i / 4) * 150, 60, 60); }   // the wall below, a few windows lit
        sniperFig(c, -90 * fs, LY - 4, fs, t); c.restore();
      } else if (shot === 1) {
        dusk();
        const open = eio(seg(t, 1040, 1200)) - eio(seg(t, 1300, 1480)), lockd = eio(seg(t, 1500, 1620)), face = lerp(175, -250, open), feed = eo(seg(t, 1200, 1300)), jolt = t >= 1480 && t < 1600 ? Math.sin((t - 1480) * 0.25) * 7 * (1 - seg(t, 1480, 1600)) : 0;
        c.save(); c.translate(jolt, 0); if (VH > VW * 1.15) c.scale(1.28, 1.28);
        const rg = c.createLinearGradient(0, -120, 0, 140); rg.addColorStop(0, '#34428a'); rg.addColorStop(0.12, '#1a2248'); rg.addColorStop(1, '#070a18');
        rr(c, -VW - 120, -120, VW * 2 + 240, 260, 44); c.fillStyle = rg; c.fill(); c.lineWidth = 7; c.strokeStyle = '#03050d'; c.stroke();
        c.fillStyle = '#0b0f22'; for (let x = -Math.ceil(VW / 70) * 70; x < VW; x += 70) c.fillRect(x, -146, 44, 26);   // the rail
        rr(c, -240, -66, 420, 128, 24); c.fillStyle = '#02030a'; c.fill();
        c.save(); c.clip();
        if (t >= 1200) cartridge(c, Math.max(face + 6, -205), 44 - feed * 44, 270, 36, 0);   // up from the magazine, then carried home
        const bg2 = c.createLinearGradient(0, -52, 0, 46); bg2.addColorStop(0, '#e9ecf5'); bg2.addColorStop(0.3, '#9aa3bd'); bg2.addColorStop(1, '#3d4560'); c.fillStyle = bg2; c.fillRect(face - 900, -52, 900, 98); c.fillStyle = '#2a3048'; c.fillRect(face - 14, -52, 14, 98);
        c.restore(); rr(c, -240, -66, 420, 128, 24); c.lineWidth = 5; c.strokeStyle = '#3a4a8a'; c.stroke();
        const hx = face - 90, kx = hx + 26, ky = lerp(-176, -36, lockd);   // the handle: up while it travels, turned down to lock
        c.lineCap = 'round'; c.strokeStyle = '#03050d'; c.lineWidth = 34; c.beginPath(); c.moveTo(hx, -30); c.lineTo(kx, ky); c.stroke(); c.strokeStyle = '#9aa3bd'; c.lineWidth = 24; c.stroke();
        c.fillStyle = '#03050d'; c.beginPath(); c.arc(kx, ky, 44, 0, TAU); c.fill(); c.fillStyle = '#c9cfe0'; c.beginPath(); c.arc(kx, ky, 37, 0, TAU); c.fill();
        fistGrip(c, kx + 14, ky - 8, 0.72, -1.05 + lockd * 0.25, GLOVE);
        c.restore();
      } else if (shot === 2) {
        // through the glass: the reticle stays put and the city slides underneath
        const P = [[-460, 200], [-300, -330], [0, -235], [290, -280]], K = [1900, 2500, 3200, 3900], R = Math.min(VW * 0.95, VH * 0.6, 520), CY = -10;
        let sx = P[3][0], sy = P[3][1];
        if (t < K[0]) { sx = P[0][0]; sy = P[0][1]; } else if (t < K[3]) { const i = t < K[1] ? 0 : t < K[2] ? 1 : 2, p = eio(seg(t, K[i] + (i ? 130 : 0), K[i + 1])); sx = lerp(P[i][0], P[i + 1][0], p); sy = lerp(P[i][1], P[i + 1][1], p); }
        const sway = 1 - seg(t, 3900, 4250) * 0.9; sx += Math.sin(t * 0.0021) * 22 * sway; sy += Math.cos(t * 0.0017) * 17 * sway;
        const lock = seg(t, 3900, 4250), col = lock > 0 ? '#ff3b3b' : '#7dff9a';
        c.fillStyle = '#000'; all();
        c.save(); c.beginPath(); c.arc(0, CY, R, 0, TAU); c.clip(); c.fillStyle = '#0b1532'; all();
        c.save(); c.translate(0, CY); c.scale(1.6, 1.6); c.translate(-sx, -sy); city(); c.restore();
        c.fillStyle = 'rgba(40,255,140,.06)'; all(); c.fillStyle = 'rgba(0,0,0,.14)'; for (let y = CY - R; y < CY + R; y += 8) c.fillRect(-R, y, R * 2, 3);
        const eg = c.createRadialGradient(0, CY, R * 0.62, 0, CY, R); eg.addColorStop(0, 'rgba(0,0,0,0)'); eg.addColorStop(1, 'rgba(0,0,0,.75)'); c.fillStyle = eg; all();
        c.strokeStyle = col; c.lineWidth = 3; c.beginPath(); c.moveTo(-R, CY); c.lineTo(-46, CY); c.moveTo(46, CY); c.lineTo(R, CY); c.moveTo(0, CY - R); c.lineTo(0, CY - 46); c.moveTo(0, CY + 46); c.lineTo(0, CY + R); c.stroke();
        for (let k = 1; k * 60 < R - 20; k++) { c.beginPath(); c.moveTo(-12, CY + k * 60); c.lineTo(12, CY + k * 60); c.moveTo(k * 60, CY - 12); c.lineTo(k * 60, CY + 12); c.moveTo(-k * 60, CY - 12); c.lineTo(-k * 60, CY + 12); c.stroke(); }
        const br = lerp(190, 112, eo(lock)); c.lineWidth = 7; for (const [ax, ay] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.beginPath(); c.moveTo(ax * br, CY + ay * (br - 44)); c.lineTo(ax * br, CY + ay * br); c.lineTo(ax * (br - 44), CY + ay * br); c.stroke(); }
        if (lock > 0 && Math.floor(t / 90) % 2) { c.fillStyle = '#ff3b3b'; c.beginPath(); c.arc(0, CY, 9, 0, TAU); c.fill(); }
        c.textBaseline = 'middle'; c.font = `600 ${Math.round(R * 0.062)}px ${FU}`; c.fillStyle = col; c.textAlign = 'left'; c.fillText('RNG ' + Math.round(380 + sx * 0.12 + Math.sin(t * 0.004) * 2) + ' m', -R * 0.6, CY - R * 0.62); c.textAlign = 'right'; c.fillText('WIND ' + (2 + Math.round(Math.sin(t * 0.001) * 1)), R * 0.6, CY - R * 0.62);
        if (lock > 0.25 && Math.floor(t / 110) % 2) label(c, 'LOCKED', 0, CY + R * 0.56, { size: R * 0.13, font: FD, fill: '#ff3b3b', stroke: '#2a0606', lw: 6, weight: '400' });
        c.restore();
        c.strokeStyle = '#1d2a1d'; c.lineWidth = 30; c.beginPath(); c.arc(0, CY, R + 13, 0, TAU); c.stroke(); c.strokeStyle = '#3a4a3a'; c.lineWidth = 4; c.beginPath(); c.arc(0, CY, R - 1, 0, TAU); c.stroke();
      } else if (shot === 3) {
        dusk(); const pull = eio(seg(t, 4380, 4630)), bv = beatV(4320, 200);
        c.save(); c.scale((VH > VW * 1.15 ? 1.25 : 1) * (1 + bv * 0.02), (VH > VW * 1.15 ? 1.25 : 1) * (1 + bv * 0.02)); c.lineCap = 'round'; c.lineJoin = 'round';
        const rg = c.createLinearGradient(0, -VH, 0, -70); rg.addColorStop(0, '#141b3c'); rg.addColorStop(1, '#2a3670'); c.fillStyle = rg; c.fillRect(-VW - 80, -VH - 80, VW * 2 + 160, VH + 10); c.fillStyle = '#6f86e8'; c.fillRect(-VW - 80, -76, VW * 2 + 160, 7);
        c.fillStyle = '#1a2248'; c.strokeStyle = '#03050d'; c.lineWidth = 7; c.beginPath(); c.moveTo(170, -70); c.lineTo(390, -70); c.lineTo(560, VH + 80); c.lineTo(250, VH + 80); c.closePath(); c.fill(); c.stroke();   // the grip
        c.strokeStyle = '#03050d'; c.lineWidth = 40; c.beginPath(); c.moveTo(-230, -70); c.quadraticCurveTo(-250, 180, -60, 190); c.lineTo(120, 190); c.quadraticCurveTo(200, 180, 200, 40); c.stroke(); c.strokeStyle = '#4a5cae'; c.lineWidth = 28; c.stroke();   // the guard
        c.save(); c.translate(10, -70); c.rotate(pull * 0.36); c.fillStyle = '#e3e7f2'; c.strokeStyle = '#03050d'; c.lineWidth = 6; c.beginPath(); c.moveTo(-22, 0); c.quadraticCurveTo(-58, 96, 0, 176); c.lineTo(26, 164); c.quadraticCurveTo(-6, 90, 22, 0); c.closePath(); c.fill(); c.stroke(); c.restore();
        const tx = 62 + pull * 46, ty = 34 + pull * 8;   // the finger, across the blade, and it tightens
        for (const [col, w, dy] of [['#03050d', 104, 0], ['#8fa2f0', 92, -4], ['#2a3566', 88, 2]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(VW + 200, 150 + dy); c.lineTo(250 + pull * 30, 96 + dy); c.lineTo(tx - 80, ty + dy); c.stroke(); }
        c.strokeStyle = 'rgba(3,5,13,.7)'; c.lineWidth = 5; c.beginPath(); c.moveTo(236 + pull * 30, 58); c.lineTo(248 + pull * 30, 138); c.moveTo(tx - 30, ty - 36); c.lineTo(tx - 22, ty + 40); c.stroke();
        c.restore();
        const vg = c.createRadialGradient(0, 40, 200, 0, 40, Math.max(VW, VH)); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(${Math.round(bv * 70)},0,0,.6)`); c.fillStyle = vg; all();
      } else if (shot === 4) {
        const dt = t - 4650;
        if (dt < 60) { c.fillStyle = '#fffbe8'; all(); }
        else if (dt < 150) {   // one frame of nothing but the flash
          c.fillStyle = '#000'; all(); c.fillStyle = '#fff'; c.fillRect(-VW - 80, -22, VW * 0.55 + 80, 44); c.fillRect(-VW * 0.45 - 70, -34, 110, 68);
          c.beginPath(); for (let i = 0; i < 22; i++) { const a = i / 22 * TAU, r = (i % 2 ? 90 : 240 + hash(i, 33) * 420) * (i === 0 ? 2.2 : 1); c.lineTo(-VW * 0.45 + 60 + Math.cos(a) * r, Math.sin(a) * r * 0.62); } c.closePath(); c.fill();
        } else {   // and then it is already on its way
          c.fillStyle = '#060a1c'; all(); const p = seg(dt, 150, 350), bx = lerp(-VW * 0.5, VW * 0.42, eo(p));
          c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineCap = 'round'; for (let i = 0; i < 26; i++) { const y = (hash(i, 40) - 0.5) * 2 * VH, x0 = ((hash(i, 41) * 2600 - dt * (9 + hash(i, 42) * 9)) % 2600 + 2600) % 2600 - 1300, len = 200 + hash(i, 43) * 500; c.lineWidth = 2 + hash(i, 44) * 5; c.beginPath(); c.moveTo(x0, y); c.lineTo(x0 + len, y); c.stroke(); }
          const tg = c.createLinearGradient(bx - 900, 0, bx, 0); tg.addColorStop(0, 'rgba(255,255,255,0)'); tg.addColorStop(1, 'rgba(255,255,255,.5)'); c.fillStyle = tg; c.beginPath(); c.moveTo(bx - 900, -3); c.lineTo(bx, -20); c.lineTo(bx, 20); c.lineTo(bx - 900, 3); c.closePath(); c.fill();
          c.strokeStyle = 'rgba(255,255,255,.75)'; for (let k = 0; k < 3; k++) { c.lineWidth = 7 - k * 2; c.beginPath(); c.moveTo(bx + 150 - k * 170, 0); c.lineTo(bx - 60 - k * 250, -150 - k * 110); c.moveTo(bx + 150 - k * 170, 0); c.lineTo(bx - 60 - k * 250, 150 + k * 110); c.stroke(); }
          cartridge(c, bx - 190, 0, 300, 40, 0); c.fillStyle = '#060a1c'; c.fillRect(bx - 200, -50, 170, 100);   // only the bullet left the barrel
          c.fillStyle = '#c0672a'; c.beginPath(); c.moveTo(bx - 34, -29); c.lineTo(bx - 20, -29); c.lineTo(bx - 20, 29); c.lineTo(bx - 34, 29); c.closePath(); c.fill();
        }
      } else if (shot === 5) {
        dusk(); const hitT = 5080, dt = t - hitT, CW = Math.min(500, VW * 1.15), CHh = CW * 1.4, split = dt > 120 ? eo(seg(dt, 120, 620)) : 0, jolt = dt >= 0 ? Math.exp(-dt / 90) : 0;
        if (dt < 0) { const p = seg(t, 5000, hitT); c.strokeStyle = '#fff'; c.lineWidth = 12; c.lineCap = 'round'; c.beginPath(); c.moveTo(lerp(-VW - 300, -260, p), 0); c.lineTo(lerp(-VW, 0, p), 0); c.stroke(); }
        const half = side => {   // the card, in two pieces along a jagged line
          c.save(); c.translate(side * split * CW * 0.2 + jolt * 26, split * CHh * 0.1 * (side > 0 ? 1 : 0.5)); c.rotate(side * split * 0.3 + jolt * 0.05);
          c.beginPath(); const J = [[0.1, -0.72], [-0.06, -0.4], [0.07, -0.16], [0, 0], [-0.07, 0.16], [0.06, 0.42], [-0.08, 0.72]];
          c.moveTo(side * CW, -CHh); J.forEach(([jx, jy]) => c.lineTo(jx * CW, jy * CHh)); c.lineTo(side * CW, CHh); c.closePath(); c.clip();
          gameCard(c, 0, 0, CW, '12', 205, 0);
          if (dt >= 0) { c.fillStyle = '#03050d'; c.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, r = CW * (i % 2 ? 0.075 : 0.12 + hash(i, 50) * 0.05); c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); c.fill();
            c.strokeStyle = 'rgba(3,5,13,.85)'; c.lineWidth = 5; c.lineJoin = 'round'; for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + 0.4; c.beginPath(); c.moveTo(Math.cos(a) * CW * 0.1, Math.sin(a) * CW * 0.1); c.lineTo(Math.cos(a + 0.2) * CW * 0.28, Math.sin(a + 0.2) * CW * 0.28); c.lineTo(Math.cos(a - 0.1) * CW * (0.42 + hash(i, 51) * 0.2), Math.sin(a - 0.1) * CW * (0.42 + hash(i, 51) * 0.2)); c.stroke(); } }
          c.restore(); };
        c.save(); c.translate(0, 10); c.rotate(-0.04); half(-1); half(1); c.restore();
        if (dt >= 0) {
          for (let k = 0; k < 16; k++) { const a = hash(k, 21) * TAU, v = 0.3 + hash(k, 22) * 0.7, sl = dt < 120 ? dt : 120 + (dt - 120) * 0.22; c.save(); c.translate(Math.cos(a) * v * sl * 1.6, 10 + Math.sin(a) * v * sl * 1.6); c.rotate(sl * 0.012 * (hash(k, 23) - 0.5) * 4); c.fillStyle = k % 3 ? 'hsl(205 80% 55%)' : '#fff'; c.beginPath(); c.moveTo(-22, -14); c.lineTo(24, -5); c.lineTo(-8, 26); c.closePath(); c.fill(); c.restore(); }
          c.strokeStyle = `rgba(255,255,255,${0.9 * (1 - seg(dt, 0, 420))})`; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(30, 10); c.lineTo(VW + 200, 10 - 30); c.stroke();
          const ring = seg(dt, 0, 380); if (ring < 1) { c.strokeStyle = `rgba(255,255,255,${1 - ring})`; c.lineWidth = 10 * (1 - ring) + 2; c.beginPath(); c.arc(0, 10, 60 + ring * CW * 0.9, 0, TAU); c.stroke(); }
          const fl = 1 - seg(dt, 0, 110); if (fl > 0) { c.fillStyle = `rgba(255,250,235,${fl * 0.9})`; all(); }
        }
      } else {
        // the roof again, close: searchlights, what is left of the card coming down, and the shell
        dusk(); const GY = 40 + 95 + 12;
        c.save(); c.globalCompositeOperation = 'lighter'; for (const [bx, ph, w] of [[-VW * 0.7, 0, 0.16], [VW * 0.6, 2.1, 0.13]]) { const a = -Math.PI / 2 + Math.sin(t * 0.0007 + ph) * 0.5; c.fillStyle = 'rgba(140,170,255,.07)'; c.beginPath(); c.moveTo(bx, VH); c.lineTo(bx + Math.cos(a - w) * 2600, VH + Math.sin(a - w) * 2600); c.lineTo(bx + Math.cos(a + w) * 2600, VH + Math.sin(a + w) * 2600); c.closePath(); c.fill(); } c.restore();
        for (const side of [-1, 1]) { const ft = (t - 5700) / 1000, x = side * (150 + ft * 34) + Math.sin(ft * 2.2 + side) * 70, y = -VH * 0.75 + ft * 230; if (y < GY - 30) { c.save(); c.translate(x, y); c.rotate(side * (0.5 + ft * 0.9) + Math.sin(ft * 3) * 0.4); c.beginPath(); c.rect(side > 0 ? 0 : -80, -90, 80, 180); c.clip(); gameCard(c, 0, 0, 120, '12', 205, 0); c.restore(); } }
        c.fillStyle = '#03050d'; c.fillRect(-VW - 80, GY, VW * 2 + 160, VH * 2); c.fillStyle = '#2c3e86'; c.fillRect(-VW - 80, GY - 5, VW * 2 + 160, 6);
        const CW = Math.min(780, VW * 2 - 90), CH2 = 190, fp = seg(t, 5700, 6400);
        let x = lerp(VW * 0.7, 0, fp), y = lerp(-VH * 0.7, 40, fp * fp) - Math.sin(fp * Math.PI) * 120, rot = (1 - eo(fp)) * TAU * 2.5, sc = lerp(0.3, 1, eo(fp));
        if (t >= 6400) { const bp = seg(t, 6400, 6700); y = 40 - Math.abs(Math.sin(bp * Math.PI * 2)) * 46 * (1 - bp); rot = Math.sin(bp * Math.PI * 2) * 0.05 * (1 - bp); }
        if (t >= 6700) rays(c, 0, 40, 1500, 12, t * 0.0004, '#ffd23f', 0.13 * seg(t, 6700, 7300));
        c.fillStyle = 'rgba(0,0,0,.45)'; c.beginPath(); c.ellipse(x, GY + 4, CW * 0.48 * sc, 12, 0, 0, TAU); c.fill();
        c.save(); c.translate(x, y); c.rotate(rot); c.scale(sc, sc);
        const g = c.createLinearGradient(0, -CH2 / 2, 0, CH2 / 2); g.addColorStop(0, '#fff3b8'); g.addColorStop(0.18, '#f1c452'); g.addColorStop(0.6, '#c8922a'); g.addColorStop(1, '#7c540f');
        rr(c, -CW / 2 - 14, -CH2 / 2 - 9, 40, CH2 + 18, 9); c.fillStyle = '#b78325'; c.fill(); c.lineWidth = 6; c.strokeStyle = '#4a3206'; c.stroke();
        rr(c, -CW / 2, -CH2 / 2, CW, CH2, 22); c.fillStyle = g; c.fill(); c.stroke();
        c.fillStyle = '#2a1c04'; c.beginPath(); c.ellipse(CW / 2 - 8, 0, 20, CH2 / 2 - 14, 0, 0, TAU); c.fill();
        c.fillStyle = 'rgba(255,255,255,.55)'; rr(c, -CW / 2 + 40, -CH2 / 2 + 16, CW - 110, 12, 6); c.fill();
        const en = seg(t, 6700, 6950);
        if (en > 0) { c.globalAlpha = en; label(c, d.name, -6, 13, { size: 118, font: FD, fill: '#ffe9a0', w: CW * 0.76, weight: '400' }); label(c, d.name, -6, 8, { size: 118, font: FD, fill: '#5a3a06', w: CW * 0.76, weight: '400' }); c.globalAlpha = 1; sweep(c, d.name, -6, 8, 118, FD, CW * 0.76, ((t - 7100) % 2400) / 1000, '400'); }
        c.restore();
        for (const [bt, bxx] of [[6400, -CW * 0.3], [6550, CW * 0.25]]) { const sp = seg(t, bt, bt + 260); if (sp > 0 && sp < 1) for (let k = 0; k < 8; k++) { const a = -Math.PI * (0.15 + 0.7 * hash(k, bt)); c.strokeStyle = `rgba(255,220,120,${1 - sp})`; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(bxx + Math.cos(a) * sp * 60, GY + Math.sin(a) * sp * 60); c.lineTo(bxx + Math.cos(a) * sp * 130, GY + Math.sin(a) * sp * 130); c.stroke(); } }
        if (t >= 6400) for (let k = 0; k < 7; k++) { const ph = (t * 0.0004 + k / 7) % 1; c.fillStyle = `rgba(220,225,240,${0.2 * (1 - ph)})`; c.beginPath(); c.arc(CW / 2 + 10 + Math.sin(ph * 6 + k) * 22, 30 - ph * 260, 16 + ph * 40, 0, TAU); c.fill(); }
        if (t >= 6800) label(c, 'BULLSEYE', 0, 40 - 158, { size: 70 * back(seg(t, 6800, 7200)), font: FD, fill: '#ff5b5b', stroke: '#2a0606', lw: 10, weight: '400', w: 600 });
      }
      c.restore();
      const lastCut = shot ? CUTS[shot - 1] : -999, cf = 1 - seg(t, lastCut, lastCut + 70); if (cf > 0 && shot && shot !== 4 && shot !== 5) { s.c.fillStyle = `rgba(0,0,0,${0.8 * cf})`; s.c.fillRect(0, 0, s.W, s.H); }
    },
  };

  // ---------- THE KINGSLAYER: a pawn walks up to the king and knocks him flat ----------
  const crownS = (c, x, y, sc, rot) => { c.save(); c.translate(x, y); c.rotate(rot); c.scale(sc, sc); c.beginPath(); c.moveTo(-52, 0); c.lineTo(-62, -52); c.lineTo(-28, -22); c.lineTo(0, -66); c.lineTo(28, -22); c.lineTo(62, -52); c.lineTo(52, 0); c.closePath(); c.fillStyle = '#ffd23f'; c.fill(); c.lineWidth = 7; c.lineJoin = 'round'; c.strokeStyle = '#7a5a10'; c.stroke(); for (const [gx, col] of [[-30, '#ff3b5c'], [0, '#3bd0ff'], [30, '#4dff9a']]) { c.fillStyle = col; c.beginPath(); c.arc(gx, -12, 7, 0, TAU); c.fill(); } c.restore(); };
  // The king, origin at the middle of his base. P = { fill, edge, lw }; face: 'smug' | 'shock' | 'dead' | none.
  const ksKing = (c, P, face) => {
    c.lineJoin = 'round'; c.lineWidth = P.lw; c.strokeStyle = P.edge; c.fillStyle = P.fill;
    c.beginPath(); c.moveTo(-98, -52); c.lineTo(98, -52); c.lineTo(52, -400); c.lineTo(-52, -400); c.closePath(); c.fill(); c.stroke();
    rr(c, -125, -56, 250, 56, 14); c.fill(); c.stroke(); rr(c, -82, -446, 164, 50, 16); c.fill(); c.stroke(); rr(c, -66, -566, 132, 124, 34); c.fill(); c.stroke();
    if (!face) return; const ey = -508; c.lineCap = 'round';
    if (face === 'dead') { c.strokeStyle = '#fff'; c.lineWidth = 7; for (const ex of [-28, 28]) { c.beginPath(); c.moveTo(ex - 12, ey - 12); c.lineTo(ex + 12, ey + 12); c.moveTo(ex + 12, ey - 12); c.lineTo(ex - 12, ey + 12); c.stroke(); } return; }
    const wide = face === 'shock';
    for (const ex of [-28, 28]) { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(ex, ey, 15, wide ? 22 : 13, 0, 0, TAU); c.fill(); c.fillStyle = '#17101f'; c.beginPath(); c.arc(ex - 7, ey + (wide ? 0 : 4), wide ? 5 : 7, 0, TAU); c.fill(); }
    c.strokeStyle = '#fff'; c.lineWidth = 6; c.beginPath();
    if (wide) { c.ellipse(0, ey + 42, 10, 14, 0, 0, TAU); } else { c.moveTo(-44, ey - 22); c.lineTo(-12, ey - 24); c.moveTo(44, ey - 22); c.lineTo(12, ey - 24); c.moveTo(-22, ey + 36); c.quadraticCurveTo(4, ey + 46, 24, ey + 28); }
    c.stroke();
  };
  // The assassin, origin at the feet, drawn facing right. o: { face, crouch, sword:{x,y,ang,out}, raise, flat, scarf, blade, wind, t }
  const ksNinja = (c, x, G, o) => {
    const f = o.face || 1, cr = o.crouch || 0, col = o.flat, t = o.t || 0, hy = -200 + cr * 70;
    c.save(); c.translate(x, G); c.scale(f, 1); c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = o.scarf || '#e0142c'; c.lineWidth = 16; c.beginPath(); c.moveTo(-6, hy + 6);
    for (let k = 1; k <= 6; k++) c.lineTo(-6 - k * (24 + (o.wind || 0) * 16), hy + 4 + Math.sin(t * 0.012 + k * 0.9) * (5 + k * 3) - k * 3); c.stroke();
    c.strokeStyle = col || '#0d0b14'; c.lineWidth = 20; c.beginPath(); c.moveTo(0, hy + 100); c.lineTo(-52 - cr * 22, 0); c.moveTo(0, hy + 100); c.lineTo(58 + cr * 28, 0); c.stroke();
    c.fillStyle = col || '#14121c'; c.strokeStyle = col || '#57507a'; c.lineWidth = 6;
    c.beginPath(); c.moveTo(4, hy - 14); c.lineTo(58, hy + 112); c.lineTo(-60, hy + 122); c.closePath(); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(-22, hy - 50); c.lineTo(-62, hy - 20); c.lineTo(-12, hy - 6); c.closePath(); c.fill(); c.stroke();
    c.beginPath(); c.arc(10, hy - 34, 36, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.ellipse(26, hy - 36, 11, 4.5, -0.15, 0, TAU); c.fill();
    c.strokeStyle = col || '#2a2438'; c.lineWidth = 12; c.beginPath(); c.moveTo(6, hy + 78); c.lineTo(-98, hy + 112); c.stroke();
    if (o.raise) { c.strokeStyle = col || '#14121c'; c.lineWidth = 16; c.beginPath(); c.moveTo(-4, hy + 12); c.lineTo(-34, hy + 12 - 122 * o.raise); c.stroke(); }
    const sw = o.sword;
    if (sw) { c.strokeStyle = col || '#14121c'; c.lineWidth = 16; c.beginPath(); c.moveTo(14, hy + 14); c.lineTo(sw.x, hy + sw.y); c.stroke();
      c.save(); c.translate(sw.x, hy + sw.y); c.rotate(sw.ang); c.strokeStyle = col || '#7a1020'; c.lineWidth = 12; c.beginPath(); c.moveTo(-26, 0); c.lineTo(8, 0); c.stroke();
      if (sw.out > 0) { c.strokeStyle = o.blade || '#f2f6ff'; c.lineWidth = 7; c.beginPath(); c.moveTo(10, 0); c.lineTo(10 + 190 * sw.out, 0); c.stroke(); } c.restore(); }
    c.restore();
  };
  // The sword in close-up, drawn along the x axis: scabbard to the left, hilt to the right. gap = how much blade shows.
  const ksSword = (c, gap, t, grip) => {
    c.lineJoin = 'round';
    c.fillStyle = '#1c1830'; c.strokeStyle = '#4a4466'; c.lineWidth = 8; rr(c, -1400, -44, 1440, 88, 20); c.fill(); c.stroke(); c.fillStyle = '#c9a227'; c.fillRect(-10, -50, 50, 100); c.fillStyle = '#7a1020'; c.fillRect(-330, -44, 60, 88);
    if (gap > 0) { const g = c.createLinearGradient(0, -22, 0, 22); g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#c9d4ea'); g.addColorStop(1, '#8794b3'); c.fillStyle = g; c.fillRect(40, -22, gap, 44); c.fillStyle = 'rgba(255,255,255,.9)'; c.fillRect(40, -22, gap, 7); }
    c.save(); c.translate(40 + gap, 0);
    c.fillStyle = '#ffd23f'; c.strokeStyle = '#7a5a10'; c.lineWidth = 7; c.beginPath(); c.ellipse(14, 0, 22, 86, 0, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#7a1020'; c.strokeStyle = '#3a0610'; rr(c, 30, -36, 420, 72, 22); c.fill(); c.stroke(); c.strokeStyle = '#c9a227'; c.lineWidth = 5; for (let k = 0; k < 7; k++) { c.beginPath(); c.moveTo(60 + k * 54, -36); c.lineTo(104 + k * 54, 36); c.moveTo(104 + k * 54, -36); c.lineTo(60 + k * 54, 36); c.stroke(); }
    if (grip) { c.fillStyle = '#0f0d18'; c.strokeStyle = '#57507a'; c.lineWidth = 7; for (let k = 0; k < 4; k++) { rr(c, 120 + k * 76, -74 + (k % 2) * 6, 66, 150, 30); c.fill(); c.stroke(); } rr(c, 96, 60, 360, 150, 60); c.fill(); c.stroke(); c.save(); c.translate(70, 52); c.rotate(-0.5 - grip * 0.25); rr(c, -34, -110, 68, 150, 32); c.fill(); c.stroke(); c.restore(); }
    c.restore();
  };
  const kingslayer = {
    title: 'THE KINGSLAYER', sub: 'Took down the leader', icon: '🗡️', reveal: 7200, thumb: 8400, dur: 9600,
    cues() {
      const q = [], cut = (t, v) => q.push([t, s => s.kick(0, v || 0.45, { f: 85, f2: 34, dur: 0.4, rev: 0.45 })]);   // a drum on every cut
      q.push([0, s => { s.whoosh(0, 3.8, 0.05, 250, 500, { peak: 0.5, rev: 0.6 }); s.pad([N(38), N(45)], 0, 3.8, 0.05, { cut: 380, a: 1.2, rel: 0.1, rev: 0.5 }); }]);
      q.push([500, s => { s.tone(N(86), 0, 0.5, 'sine', 0.05, 0, { vib: [6, 18], rev: 0.7 }); s.tone(N(87), 0.2, 0.6, 'sine', 0.04, 0, { vib: [6, 18], rev: 0.7 }); }]);   // eyes in the dark
      cut(1100); q.push([1400, s => { s.pluck(N(69), 0, 0.2, 0.08); s.pluck(N(76), 0.1, 0.3, 0.08); }]); q.push([1650, s => s.tone(1300, 0, 0.07, 'sine', 0.06, 600)]);   // he notices; a drop of sweat
      cut(1900); q.push([1900, s => s.whoosh(0, 0.3, 0.12, 2500, 500, { peak: 0.3 })]); q.push([2190, s => { s.kick(0, 0.3, { f: 110, f2: 45, dur: 0.14 }); s.noise(0, 0.12, 0.06, 3000, 'highpass'); }]);
      // the eyes, then the hand on the hilt
      cut(2500, 0.55); q.push([2500, s => { s.riser(0, 1.3, 0.06); s.tone(N(38), 0, 1.3, 'sawtooth', 0.05, N(44), { cut: 600, sus: true, a: 0.6, rel: 0.02 }); }]);
      [2600, 2950].forEach(t => q.push([t, s => { s.kick(0, 0.4, { f: 75, f2: 36, dur: 0.2 }); s.kick(0.16, 0.25, { f: 65, f2: 34, dur: 0.16 }); }]));
      cut(3200, 0.55); q.push([3500, s => { s.bell(2960, 0, 0.22, 0.12, { rev: 0.3 }); s.noise(0, 0.02, 0.35, 5000, 'highpass'); s.bell(3520, 0.04, 0.8, 0.07, { rev: 0.6 }); s.bell(4699, 0.06, 0.6, 0.04, { rev: 0.6 }); }]);   // thumb on the guard: an inch of steel
      q.push([3800, s => s.whoosh(0, 0.16, 0.4, 1200, 9000, { peak: 0.9, q: 0.8 })]);
      // the cut: steel, then a stutter of frames
      q.push([3950, s => { s.boom(0, 1.0, 1.4); s.noise(0, 0.3, 0.6, 9000, 'highpass', { f2: 2200, rev: 0.6 }); s.snare(0, 0.5); [3136, 4186, 5274, 6272].forEach((f, i) => s.bell(f * (1 + i * 0.013), 0, 1.6, 0.06, { pan: (i - 1.5) * 0.5, rev: 0.8 })); }]);
      for (let k = 1; k < 6; k++) q.push([3950 + k * 75, s => { s.noise(0, 0.03, 0.3, k % 2 ? 1800 : 4200, 'bandpass', { q: 1, rev: 0.1 }); s.kick(0, 0.3, { f: 160 - k * 12, f2: 50, dur: 0.07 }); }]);
      q.push([4400, s => { s.tone(3300, 0, 0.8, 'sine', 0.025, 0, { sus: true, a: 0.01, rel: 0.6, rev: 0.4 }); s.whoosh(0, 0.8, 0.04, 400, 250, { peak: 0.2, rev: 0.7 }); }]);   // silence, ears ringing
      q.push([5200, s => { s.noise(0, 0.58, 0.1, 2200, 'bandpass', { q: 5, f2: 5200, sus: true, a: 0.05, rel: 0.05 }); s.tone(2400, 0, 0.58, 'sine', 0.018, 3600); }]);   // the blade slides home
      q.push([5800, s => { s.bell(2960, 0, 0.25, 0.14, { rev: 0.3 }); s.noise(0, 0.02, 0.4, 5000, 'highpass', { rev: 0.2 }); s.kick(0, 0.3, { f: 200, f2: 90, dur: 0.05 }); }]);   // click
      cut(5900); q.push([6050, s => { s.whoosh(0, 0.35, 0.3, 6000, 800, { peak: 0.1 }); s.noise(0.05, 0.85, 0.16, 260, 'lowpass', { sus: true, a: 0.1, rel: 0.2 }); s.slide(420, 110, 0.05, 0.85, 0.07, { vib: [13, 28] }); }]);   // the top half lets go
      cut(6600, 0.35); [6650, 6800, 6950, 7100].forEach((t, k) => q.push([t, s => s.bell(N(86 + k * 2), 0, 0.35, 0.05, { pan: k * 0.25 })]));
      q.push([6970, s => { s.boom(0, 0.8, 1.2); s.noise(0, 0.3, 0.25, 500, 'lowpass', { rev: 0.4 }); }]);
      q.push([7200, s => { s.bell(N(98), 0, 0.9, 0.1); [[38, 0.13], [45, 0.12], [50, 0.11], [57, 0.1], [62, 0.09]].forEach(([m, v], i) => s.brass(N(m), 0, 1.3, v, { pan: (i - 2) * 0.25, bright: 6 })); s.kick(0, 0.7, { f: 95, f2: 34, dur: 0.55, rev: 0.4 }); s.cym(0, 2.2, 0.12); }]);
      [[7550, 0.5], [7800, 0.35], [7925, 0.35], [8200, 0.6]].forEach(([t, v]) => q.push([t, s => s.kick(0, v, { f: 90, f2: 36, dur: 0.4, rev: 0.4 })]));
      [[7700, 62], [7820, 65], [7940, 67], [8060, 69], [8180, 72], [8350, 74]].forEach(([t, m]) => q.push([t, s => { s.pluck(N(m), 0, 0.35, 0.1, { rev: 0.3 }); s.pluck(N(m + 12), 0.01, 0.2, 0.04); }]));
      q.push([8800, s => { [[38, 0.12], [50, 0.1], [57, 0.09], [62, 0.09], [69, 0.07]].forEach(([m, v], i) => s.brass(N(m), 0, 0.7, v, { pan: (i - 2) * 0.25 })); s.kick(0, 0.7, { f: 95, f2: 34, dur: 0.5 }); s.cym(0, 1.6, 0.1); }]);
      return q;
    },
    draw(s, t, d) {
      // shots: 0 wide · 1 the king's face · 2 wide (the drop) · 3 the eyes · 4 the hilt · 5 wide (dash, impact frames, the held frame)
      //        6 the sheath · 7 the king, close, as he comes apart · 8 wide (the fall) · 9 the name
      const CUTS = [1100, 1900, 2500, 3200, 3800, 5100, 5900, 6600, 7200]; let shot = 0; while (shot < CUTS.length && t >= CUTS[shot]) shot++;
      const c0 = s.c, G = 380, KX = 40, AL = -270, AR = 285, Cx = KX, Cy = G - 320, ux = 0.894, uy = -0.447;
      const IMP = t >= 3950 && t < 4400, f = IMP ? Math.floor((t - 3950) / 75) : -1, HOLD = shot === 5 && t >= 4400, RED = HOLD || shot === 6;
      if (IMP) { c0.fillStyle = f % 2 ? '#050305' : '#ffffff'; c0.fillRect(0, 0, s.W, s.H); } else if (RED) vgrad(c0, s, ['#8a0c1c', '#5a0812', '#2a0308']); else if (shot === 3) { c0.fillStyle = '#000'; c0.fillRect(0, 0, s.W, s.H); } else vgrad(c0, s, ['#0a0818', '#1a1238', '#2e1d52']);
      const Z0 = Math.min(1, s.vw / 470) * cl(s.vh / 830, 1, 1.25); let c, VW, VH;
      const open = (z, rot, px, py) => { c = begin(s); const Z = Z0 * z; c.scale(Z, Z); if (rot) c.rotate(rot); c.translate(px || 0, py || 0); VW = s.vw / Z; VH = s.vh / Z; };
      const full = () => c.fillRect(-VW * 2 - 400, -VH * 2 - 400, VW * 4 + 800, VH * 4 + 800);
      const room = () => {
        c.fillStyle = '#f4f1d0'; c.globalAlpha = 0.9; c.beginPath(); c.arc(-250, -470, 120, 0, TAU); c.fill(); c.globalAlpha = 1;
        const mg = c.createRadialGradient(-250, -470, 60, -250, -470, 700); mg.addColorStop(0, 'rgba(244,241,208,.22)'); mg.addColorStop(1, 'rgba(244,241,208,0)'); c.fillStyle = mg; full();
        for (const px of [-470, 390]) { c.fillStyle = '#120c26'; c.fillRect(px, -3000, 80, 3000 + G); c.fillStyle = '#1d1440'; c.fillRect(px - 14, G - 40, 108, 40); }
        for (let i = -16; i < 16; i++) { c.fillStyle = (i & 1) ? '#1c1236' : '#2b1d50'; c.fillRect(i * 150, G, 150, 2400); }
      };
      const KP = { fill: '#17101f', edge: '#8a5cf0', lw: 9 };
      const half = upper => { c.beginPath(); const far = upper ? -5000 : 5000; c.moveTo(Cx - ux * 2500, Cy - uy * 2500); c.lineTo(Cx + ux * 2500, Cy + uy * 2500); c.lineTo(Cx + ux * 2500, Cy + uy * 2500 + far); c.lineTo(Cx - ux * 2500, Cy - uy * 2500 + far); c.closePath(); c.clip(); };
      // the king in two pieces: p is how far the top has gone
      const split = (p, withCrown) => {
        const sl = 330 * p * p, drop = 900 * Math.pow(Math.max(0, p - 0.7), 2), rot = -1.3 * Math.pow(Math.max(0, p - 0.6), 2);
        c.save(); half(false); c.translate(KX, G); ksKing(c, KP, null); c.restore();
        c.save(); c.translate(-ux * sl, -uy * sl + drop); c.translate(Cx, Cy); c.rotate(rot); c.translate(-Cx, -Cy); half(true); c.translate(KX, G); ksKing(c, KP, p < 0.35 ? 'shock' : 'dead'); if (withCrown) crownS(c, 0, -566, 1.15, 0); c.restore();
        const gl = 1 - seg(p, 0, 0.75); if (gl > 0) { c.save(); c.strokeStyle = `rgba(255,240,200,${gl})`; c.shadowColor = '#ffb347'; c.shadowBlur = 30; c.lineWidth = 7; c.beginPath(); c.moveTo(Cx - ux * 150, Cy - uy * 150); c.lineTo(Cx + ux * 150, Cy + uy * 150); c.stroke(); c.restore();
          for (let k = 0; k < 26; k++) { const along = (hash(k, 71) - 0.5) * 300, v = (hash(k, 72) - 0.3) * 520 * (1 - gl), sd = k % 2 ? 1 : -1; c.fillStyle = k % 3 ? `rgba(255,210,63,${gl})` : `rgba(255,255,255,${gl})`; c.beginPath(); c.arc(Cx + ux * along + uy * v * sd, Cy + uy * along - ux * v * sd + (1 - gl) * (1 - gl) * 160, 7 * gl + 2, 0, TAU); c.fill(); } }
      };
      const SP = seg(t, 6050, 6970);   // the split runs across two shots
      if (shot === 0) {
        open(lerp(1, 1.07, seg(t, 0, 1100)), 0, 0, 0); room();
        c.save(); c.translate(KX, G); ksKing(c, KP, 'smug'); crownS(c, 0, -566, 1.15, 0); c.restore();
        if (t >= 500) { const e = seg(t, 500, 700) * (Math.floor(t / 80) % 9 === 0 ? 0.2 : 1); c.fillStyle = '#fff'; for (const ex of [-22, 22]) { c.beginPath(); c.ellipse(AL + ex, -520, 13, 5 * e, ex < 0 ? 0.2 : -0.2, 0, TAU); c.fill(); } }
      } else if (shot === 1) {
        // close on the king: smug, then not
        const seen = t >= 1400, jolt = seen ? (hash(Math.floor(t / 30)) - 0.5) * 10 * (1 - seg(t, 1400, 1600)) : 0; open(lerp(1, 1.08, seg(t, 1100, 1900)), 0.06, jolt, 0);
        c.fillStyle = '#120c26'; c.fillRect(260, -3000, 300, 6000); const mg = c.createRadialGradient(-300, -300, 60, -300, -300, 900); mg.addColorStop(0, 'rgba(244,241,208,.2)'); mg.addColorStop(1, 'rgba(244,241,208,0)'); c.fillStyle = mg; full();
        c.save(); c.translate(0, -40); c.scale(3.1, 3.1); c.translate(0, 505); ksKing(c, { fill: '#17101f', edge: '#8a5cf0', lw: 4 }, seen ? 'shock' : 'smug'); crownS(c, 0, -566, 1.15, 0); c.restore();
        if (seen) { label(c, '?', -330, -330, { size: 200 * back(seg(t, 1400, 1620)), font: FD, fill: '#ffd23f', stroke: '#1b1030', lw: 16, weight: '400' }); const dp = seg(t, 1600, 1900); c.fillStyle = '#7fd8ff'; c.beginPath(); c.ellipse(170, lerp(-160, 60, dp * dp), 15, 22, 0, 0, TAU); c.fill(); }
      } else if (shot === 2) {
        // wide: something lands behind him
        const fall = seg(t, 1900, 2190), land = seg(t, 2190, 2500); open(1.05, 0, t >= 2190 && t < 2350 ? (hash(Math.floor(t / 26)) - 0.5) * 14 : 0, 0); room();
        c.save(); c.translate(KX, G); ksKing(c, KP, 'shock'); crownS(c, 0, -566, 1.15, 0); c.restore(); label(c, '?', KX - 120, G - 600, { size: 80, font: FD, fill: '#ffd23f', stroke: '#1b1030', lw: 8, weight: '400' });
        ksNinja(c, AL, G - (1 - fall * fall) * 900, { t, crouch: fall < 1 ? 0.3 : lerp(1, 0.3, eo(land)), wind: fall < 1 ? 1 : 0.2, sword: { x: 40, y: 70, ang: Math.PI - 0.32, out: 0 } });
        if (t >= 2190 && t < 2500) for (let k = 0; k < 8; k++) { const p = seg(t, 2190, 2500); c.fillStyle = `rgba(200,190,230,${0.4 * (1 - p)})`; c.beginPath(); c.arc(AL + (k - 3.5) * 30 * (1 + p * 2), G - 8 - p * 30, 14 + p * 20, 0, TAU); c.fill(); }
      } else if (shot === 3) {
        // a strip of light across the dark: the eyes under the hood
        const p = seg(t, 2500, 3200); open(lerp(1, 1.12, p), 0, 0, 0); const es = Math.min(1.9, VW / 270), bandH = 250 * es;
        c.save(); c.beginPath(); c.rect(-VW - 100, -60 - bandH / 2, VW * 2 + 200, bandH); c.clip();
        const hg = c.createLinearGradient(0, -200, 0, 80); hg.addColorStop(0, '#07060c'); hg.addColorStop(0.55, '#221d33'); hg.addColorStop(1, '#0c0a14'); c.fillStyle = hg; full();
        c.fillStyle = '#e0142c'; c.beginPath(); c.moveTo(-VW - 100, -60 + bandH * 0.36); c.quadraticCurveTo(0, -60 + bandH * 0.6 + Math.sin(t * 0.004) * 10, VW + 100, -60 + bandH * 0.32); c.lineTo(VW + 100, 900); c.lineTo(-VW - 100, 900); c.closePath(); c.fill();   // the scarf
        const nar = lerp(46, 20, eio(p)); for (const k of [-1, 1]) { c.save(); c.translate(k * 175 * es, -70); c.scale(k * es, es); c.shadowColor = '#fff'; c.shadowBlur = 26; c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-120, 10); c.quadraticCurveTo(-20, -nar * 1.5, 130, -nar * 0.9); c.quadraticCurveTo(30, nar * 0.9, -120, 10); c.closePath(); c.fill(); c.shadowBlur = 0; c.fillStyle = '#12101c'; c.beginPath(); c.arc(20 + k * 8, -nar * 0.25, Math.min(26, nar * 0.62), 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(10 + k * 8, -nar * 0.25 - 6, 5, 0, TAU); c.fill(); c.restore(); }
        const gx = lerp(-VW, VW, seg(t, 2750, 3100)); c.fillStyle = 'rgba(255,255,255,.14)'; c.beginPath(); c.moveTo(gx - 40, -300); c.lineTo(gx + 30, -300); c.lineTo(gx - 60, 300); c.lineTo(gx - 130, 300); c.closePath(); c.fill();
        c.restore(); c.fillStyle = '#fff'; c.fillRect(-VW - 100, -60 - bandH / 2 - 5, VW * 2 + 200, 5); c.fillRect(-VW - 100, -60 + bandH / 2, VW * 2 + 200, 5);
      } else if (shot === 4) {
        // the hand on the hilt: the thumb pushes, and an inch of steel shows
        const push = back(seg(t, 3480, 3620)); open(lerp(1, 1.1, seg(t, 3200, 3800)), -0.3, -150, -20);
        c.fillStyle = 'rgba(0,0,0,.35)'; full(); for (let k = 0; k < 14; k++) { c.strokeStyle = 'rgba(138,92,240,.14)'; c.lineWidth = 6; c.beginPath(); c.moveTo(-VW * 2, -500 + k * 80); c.lineTo(VW * 2, -500 + k * 80); c.stroke(); }
        ksSword(c, 58 * push, t, 0.2 + push);
        if (t >= 3500) { sparkle(c, 40 + 30 * push, -8, 120 * Math.sin(seg(t, 3500, 3800) * Math.PI), t * 0.006, '#ffffff'); c.fillStyle = `rgba(255,255,255,${0.5 * (1 - seg(t, 3500, 3640))})`; full(); }
      } else if (shot === 5) {
        // wide: the dash, six impact frames, and the frame that hangs
        const sh = IMP ? (hash(f, 3) - 0.5) * 50 : 0; open(HOLD ? 1 + 0.07 * seg(t, 4400, 5100) : IMP ? 1.06 + (f % 3) * 0.05 : 1, 0, sh, sh * 0.6);
        const fg = IMP ? (f % 2 ? '#ffffff' : '#050305') : HOLD ? '#050305' : null, P = fg ? { fill: fg, edge: fg, lw: 9 } : KP, base = { t, flat: fg, scarf: IMP ? '#ff1830' : HOLD ? '#ff3046' : '#e0142c' };
        if (!IMP && !HOLD) { room(); const dark = seg(t, 3800, 3950); c.fillStyle = `rgba(0,0,0,${0.3 * dark})`; full(); }
        else if (HOLD) { c.fillStyle = 'rgba(255,220,220,.16)'; c.beginPath(); c.arc(-250, -470, 120, 0, TAU); c.fill(); c.fillStyle = '#12020a'; c.fillRect(-VW - 100, G, VW * 2 + 200, 1400); }
        else { c.fillStyle = f % 2 ? '#fff' : '#050305'; c.fillRect(-VW - 100, G, VW * 2 + 200, 8);
          if (f % 2 === 0) { c.fillStyle = '#050305'; for (let k = 0; k < 30; k++) { const a = hash(k, f + 7) * TAU, r0 = 330 + hash(k, f + 8) * 200; c.beginPath(); c.moveTo(Cx + Math.cos(a) * r0, Cy + Math.sin(a) * r0); c.lineTo(Cx + Math.cos(a - 0.012) * 2400, Cy + Math.sin(a - 0.012) * 2400); c.lineTo(Cx + Math.cos(a + 0.012) * 2400, Cy + Math.sin(a + 0.012) * 2400); c.closePath(); c.fill(); } } }
        const nudge = HOLD ? 5 : 0;
        c.save(); half(false); c.translate(KX, G); ksKing(c, P, null); c.restore();
        c.save(); c.translate(-ux * nudge, -uy * nudge); half(true); c.translate(KX, G); ksKing(c, P, IMP ? null : 'shock'); if (!IMP) crownS(c, 0, -566, 1.15, 0); else { c.fillStyle = fg; c.beginPath(); c.moveTo(-60, -566); c.lineTo(-71, -626); c.lineTo(-32, -591); c.lineTo(0, -642); c.lineTo(32, -591); c.lineTo(71, -626); c.lineTo(60, -566); c.closePath(); c.fill(); } c.restore();
        if (t < 3950) { const p = seg(t, 3800, 3950), x = lerp(AL, KX - 110, p * p); for (let k = 3; k >= 0; k--) { c.globalAlpha = k ? 0.18 : 1; ksNinja(c, x - k * 70 * p, G, Object.assign({ crouch: 0.75, wind: 1, sword: { x: 60, y: 40, ang: -0.5, out: p } }, base)); } c.globalAlpha = 1; }
        else if (IMP) ksNinja(c, lerp(KX - 60, AR, Math.min(1, (f + 1) / 5)), G, Object.assign({ crouch: 0.6, wind: 1, blade: fg, sword: { x: 80, y: 30, ang: f < 2 ? -0.5 : 0.5, out: 1 } }, base));
        else ksNinja(c, AR, G, Object.assign({ crouch: 0.45, wind: 0.5, sword: { x: 74, y: 58, ang: 0.5, out: 1 } }, base));
        if (IMP) { const w = [150, 70, 200, 46, 90, 26][f] || 26, L = 1700, col = ['#050305', '#ff1830', '#ff1830', '#ffffff', '#050305', '#ffffff'][f] || '#fff';
          c.fillStyle = col; c.beginPath(); c.moveTo(Cx - ux * L, Cy - uy * L); c.lineTo(Cx + uy * w, Cy - ux * w); c.lineTo(Cx + ux * L, Cy + uy * L); c.lineTo(Cx - uy * w, Cy + ux * w); c.closePath(); c.fill();
          if (f === 1 || f === 3) for (let k = 0; k < 16; k++) { const al = (hash(k, 81) - 0.5) * 900, of = (hash(k, 82) - 0.5) * 300; c.beginPath(); c.arc(Cx + ux * al + uy * of, Cy + uy * al - ux * of, 8 + hash(k, 83) * 34, 0, TAU); c.fill(); } }
        if (HOLD) { const a = 0.75 + 0.25 * Math.sin(t * 0.02); c.save(); c.strokeStyle = `rgba(255,255,255,${a})`; c.shadowColor = '#fff'; c.shadowBlur = 24; c.lineWidth = 4; c.beginPath(); c.moveTo(Cx - ux * 760, Cy - uy * 760); c.lineTo(Cx + ux * 760, Cy + uy * 760); c.stroke(); c.restore(); }
      } else if (shot === 6) {
        // close on the scabbard: the blade goes home, and clicks
        const inn = eio(seg(t, 5200, 5780)), done = t >= 5800; open(lerp(1.1, 1, seg(t, 5100, 5900)), -0.3, -150, -20);
        for (let k = 0; k < 14; k++) { c.strokeStyle = 'rgba(0,0,0,.2)'; c.lineWidth = 6; c.beginPath(); c.moveTo(-VW * 2, -500 + k * 80); c.lineTo(VW * 2, -500 + k * 80); c.stroke(); }
        ksSword(c, lerp(640, 0, inn), t, 0.2);
        if (done) { sparkle(c, 44, -4, 150 * Math.sin(seg(t, 5800, 5900) * Math.PI * 0.5), t * 0.01, '#ffffff'); c.fillStyle = `rgba(255,255,255,${0.8 * (1 - seg(t, 5800, 5900))})`; full(); }
      } else if (shot === 7) {
        // close on the king as the line opens
        open(lerp(1.0, 1.06, seg(t, 5900, 6600)), 0, 0, 0); c.save(); c.translate(-40, 0); c.scale(2.1, 2.1); c.translate(-Cx, -Cy + 20);
        c.fillStyle = '#120c26'; c.fillRect(390, -3000, 80, 3000 + G); for (let i = -8; i < 8; i++) { c.fillStyle = (i & 1) ? '#1c1236' : '#2b1d50'; c.fillRect(i * 150, G, 150, 900); }
        split(SP, true);
        if (t < 6050) { c.save(); c.strokeStyle = '#fff'; c.shadowColor = '#fff'; c.shadowBlur = 20; c.lineWidth = 3; const lp = seg(t, 5900, 6000); c.beginPath(); c.moveTo(Cx - ux * 220, Cy - uy * 220); c.lineTo(Cx - ux * 220 + ux * 440 * lp, Cy - uy * 220 + uy * 440 * lp); c.stroke(); c.restore(); }
        c.restore();
      } else {
        // wide: he comes apart, the crown finds a new owner, and then the name
        const on = t >= 7200, sh = t >= 6970 && t < 7350 ? (hash(Math.floor(t / 30)) - 0.5) * 22 * (1 - seg(t, 6970, 7350)) : 0; open(1, 0, sh, sh * 0.6); room();
        split(SP, false);
        const up = eo(seg(t, 6750, 7150)), hx = AR - 34, hyy = G - 200 - 110;
        ksNinja(c, AR, G, { t, crouch: lerp(0.45, 0, up), wind: 0.25, raise: up, sword: { x: -8, y: 82, ang: Math.PI - 0.32, out: 0 } });
        if (!on) { const p = seg(t, 6600, 7200); crownS(c, lerp(KX - 120, hx, p), lerp(G - 600, hyy - 6, p) - Math.sin(p * Math.PI) * 300, lerp(1.15, 0.8, p), p * TAU * 3); }
        else {
          crownS(c, hx, hyy - 6 + Math.sin(t * 0.006) * 4, 0.8, Math.sin(t * 0.004) * 0.12);
          rays(c, 0, -320, 1500, 14, t * 0.0004, '#ff5a6a', 0.1 * seg(t, 7200, 7800));
          const BW = Math.min(940, VW * 2 - 40), wp = eo(seg(t, 7200, 7450)), y0 = -320;
          c.save(); c.beginPath(); c.rect(-BW / 2 - 40, y0 - 200, (BW + 80) * wp, 400); c.clip(); c.fillStyle = '#c40f24'; c.beginPath(); c.moveTo(-BW / 2, y0 - 70);
          for (let k = 0; k <= 10; k++) c.lineTo(-BW / 2 + BW * k / 10, y0 - 96 - hash(k, 91) * 22 + (k / 10) * 26);
          for (let k = 0; k <= 5; k++) c.lineTo(BW / 2 + 30 - hash(k, 92) * 60, y0 - 70 + k * 38);
          for (let k = 10; k >= 0; k--) c.lineTo(-BW / 2 + BW * k / 10, y0 + 100 + hash(k, 93) * 20 + (k / 10) * 20);
          c.closePath(); c.fill(); c.restore();
          const np = seg(t, 7300, 7550); if (np > 0) { c.save(); c.translate(0, y0 + 10); c.rotate(-0.03); const sc = lerp(1.6, 1, eo(np)); c.scale(sc, sc); c.globalAlpha = np; label(c, d.name, 0, 0, { size: 180, font: FD, fill: '#ffffff', stroke: '#12020a', lw: 14, w: BW * 0.86, weight: '400' }); c.globalAlpha = 1; sweep(c, d.name, 0, 0, 180, FD, BW * 0.86, ((t - 7700) % 2300) / 1000, '400'); c.restore(); }
          if (d.victim && t >= 7700) label(c, `${d.victim}'s reign is over`, 0, y0 + 150, { size: 46 * back(seg(t, 7700, 8000)), font: FU, fill: '#ffffff', stroke: '#12020a', lw: 8, w: BW * 0.8 });
          for (let k = 0; k < 18; k++) { const ph = (t * (0.0002 + hash(k, 95) * 0.0002) + hash(k, 94)) % 1; c.fillStyle = k % 2 ? `rgba(255,90,106,${0.7 * (1 - ph)})` : `rgba(255,210,63,${0.7 * (1 - ph)})`; c.beginPath(); c.arc((hash(k, 96) - 0.5) * VW * 2, G - ph * 900, 5, 0, TAU); c.fill(); }
        }
      }
      c.restore();
      const lastCut = shot ? CUTS[shot - 1] : -999, cf = 1 - seg(t, lastCut, lastCut + 80); if (cf > 0 && !IMP) { c0.fillStyle = `rgba(${shot === 6 || shot === 3 ? '0,0,0' : '255,255,255'},${0.7 * cf})`; c0.fillRect(0, 0, s.W, s.H); }
    },
  };

  // A pale hand reaching down out of the ink. curls: five numbers 0 (open) .. 1 (closed), thumb first.
  // Returns the five fingertips so threads can be tied to them.
  const ghostHand = (c, hx, hy, flip, curls, t, a, sc) => {
    const tips = [], sway = Math.sin(t * 0.0017 + flip) * 0.05, B = [[-58, 22, 0.55, 150], [-31, 44, 0.17, 205], [2, 50, -0.02, 225], [33, 44, -0.2, 200], [58, 24, -0.44, 150]];
    const SC = sc || 1.4; c.save(); c.translate(hx, hy); c.scale(flip * SC, SC); c.globalAlpha = a; c.lineCap = 'round'; c.lineJoin = 'round'; c.shadowColor = '#cfe8ff'; c.shadowBlur = 34;
    const fg = c.createLinearGradient(0, -520, 0, -40); fg.addColorStop(0, 'rgba(244,247,255,0)'); fg.addColorStop(0.6, 'rgba(244,247,255,.85)'); fg.addColorStop(1, '#f4f7ff');
    c.fillStyle = fg; c.beginPath(); c.moveTo(-40, -30); c.lineTo(-24 + Math.sin(t * 0.002) * 8, -520); c.lineTo(24 + Math.sin(t * 0.002) * 8, -520); c.lineTo(40, -30); c.closePath(); c.fill();
    c.fillStyle = '#f4f7ff'; c.strokeStyle = '#f4f7ff'; rr(c, -66, -52, 132, 104, 42); c.fill();
    B.forEach(([bx, by, splay, len], j) => {
      const cu = cl(curls[j]), dir = bx < 0 ? -1 : 1; let x = bx, y = by, ang = Math.PI / 2 + splay + sway * (j - 2) * 0.5;
      [0.44, 0.32, 0.24].forEach((fr, k) => { ang += dir * cu * (k ? 1.05 : 0.55); const nx = x + Math.cos(ang) * len * fr, ny = y + Math.sin(ang) * len * fr; c.lineWidth = [19, 15, 11][k]; c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke(); x = nx; y = ny; });
      c.beginPath(); c.moveTo(x + Math.cos(ang + 1.5) * 5, y + Math.sin(ang + 1.5) * 5); c.lineTo(x + Math.cos(ang) * 26, y + Math.sin(ang) * 26); c.lineTo(x + Math.cos(ang - 1.5) * 5, y + Math.sin(ang - 1.5) * 5); c.closePath(); c.fill();   // a pointed nail
      tips.push([hx + (x + Math.cos(ang) * 24) * flip * SC, hy + (y + Math.sin(ang) * 24) * SC]);
    });
    c.shadowBlur = 0; c.strokeStyle = 'rgba(120,140,170,.35)'; c.lineWidth = 3; for (const kx of [-30, 2, 33]) { c.beginPath(); c.moveTo(kx - 8, 38); c.lineTo(kx + 8, 38); c.stroke(); }
    c.restore(); return tips;
  };
  // ---- ink and hands for the Mastermind ----
  // An open hand seen from the palm side, wrist at the bottom. Built like a hand: a palm, four fingers of three straight
  // bones each, and a thumb. A finger never bends sideways. When it curls it folds toward the viewer, so on screen it gets
  // shorter and its tip comes back over the knuckle. curls: five numbers 0 (open) .. 1 (closed), thumb first.
  // Returns the five claw tips in scene coordinates.
  const clawHand = (c, x, y, sc, rot, flip, spread, curls, mid) => {
    const LT = '#eadfc9', MD = '#9c8ba3', LN = '#1b1426', tips = [];
    const cr = Math.cos(rot), sr = Math.sin(rot), world = (lx, ly) => [x + (lx * flip * cr - ly * sr) * sc, y + (lx * flip * sr + ly * cr) * sc];
    c.save(); c.translate(x, y); c.rotate(rot); c.scale(flip * sc, sc); c.lineJoin = 'round'; c.lineCap = 'round';
    // one bone: outline, skin, and a strip of shadow down its right side
    const bone = (x1, y1, x2, y2, w) => {
      let nx = y2 - y1, ny = -(x2 - x1); const l = Math.hypot(nx, ny); if (l < 0.5) { nx = 1; ny = 0; } else { nx /= l; ny /= l; } if (nx < 0) { nx = -nx; ny = -ny; }
      c.strokeStyle = LN; c.lineWidth = w + 7; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
      c.strokeStyle = LT; c.lineWidth = w; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
      c.strokeStyle = MD; c.lineWidth = w * 0.38; c.beginPath(); c.moveTo(x1 + nx * w * 0.28, y1 + ny * w * 0.28); c.lineTo(x2 + nx * w * 0.28, y2 + ny * w * 0.28); c.stroke();
    };
    const heal = (px, py, w, dx, dy) => {   // hide the seam at a straight joint and carry the shadow through it
      let nx = dy, ny = -dx; if (nx < 0) { nx = -nx; ny = -ny; } c.fillStyle = LT; c.beginPath(); c.arc(px, py, w / 2 - 0.5, 0, TAU); c.fill();
      c.strokeStyle = MD; c.lineWidth = w * 0.38; c.lineCap = 'butt'; c.beginPath(); c.moveTo(px + nx * w * 0.28 - dx * w * 0.55, py + ny * w * 0.28 - dy * w * 0.55); c.lineTo(px + nx * w * 0.28 + dx * w * 0.55, py + ny * w * 0.28 + dy * w * 0.55); c.stroke(); c.lineCap = 'round';
    };
    const claw = (px, py, dx, dy, w, len) => { const nx = dy, ny = -dx; c.fillStyle = '#4b2e6b'; c.strokeStyle = LN; c.lineWidth = 3; c.beginPath(); c.moveTo(px - nx * w * 0.3, py - ny * w * 0.3); c.quadraticCurveTo(px - nx * w * 0.2 + dx * len * 0.6, py - ny * w * 0.2 + dy * len * 0.6, px + dx * len, py + dy * len); c.quadraticCurveTo(px + nx * w * 0.2 + dx * len * 0.6, py + ny * w * 0.2 + dy * len * 0.6, px + nx * w * 0.3, py + ny * w * 0.3); c.closePath(); c.fill(); c.stroke(); };
    const digit = (j, bx, by, deg, lens, w, flex) => {
      const cu = cl(curls[j]), a = deg * Math.PI / 180, dx = Math.sin(a), dy = -Math.cos(a); let th = 0, px = bx, py = by, pw = w; const pts = [[bx, by]];
      lens.forEach((L, k) => { th += cu * flex[k]; const Lp = L * Math.cos(th), wk = w * (1 - k * 0.13) * (1 + 0.2 * Math.sin(Math.min(th, Math.PI / 2))), qx = px + dx * Lp, qy = py + dy * Lp;
        if (k === lens.length - 1) { const sgn = Lp >= 0 ? 1 : -1, cl2 = (48 + w * 0.4) * (0.45 + 0.55 * Math.abs(Math.cos(th))); claw(qx, qy, dx * sgn, dy * sgn, wk, cl2 + wk * 0.4); tips[j] = world(qx + dx * sgn * (cl2 + wk * 0.4), qy + dy * sgn * (cl2 + wk * 0.4)); }
        bone(px, py, qx, qy, wk); if (k && Lp > L * 0.25) { heal(px, py, Math.min(pw, wk), dx, dy); c.strokeStyle = 'rgba(27,20,38,.4)'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(px - dy * wk * 0.3, py + dx * wk * 0.3); c.lineTo(px + dy * wk * 0.3, py - dx * wk * 0.3); c.stroke(); }
        px = qx; py = qy; pw = wk; pts.push([qx, qy]); });
    };
    // forearm: gone into the dark almost at once
    const wg = c.createLinearGradient(0, 130, 0, 400); wg.addColorStop(0, LT); wg.addColorStop(1, 'rgba(234,223,201,0)'); c.fillStyle = wg; c.beginPath(); c.moveTo(-58, 120); c.lineTo(-52, 400); c.lineTo(52, 400); c.lineTo(58, 120); c.closePath(); c.fill();
    const wg2 = c.createLinearGradient(0, 130, 0, 400); wg2.addColorStop(0, MD); wg2.addColorStop(1, 'rgba(156,139,163,0)'); c.fillStyle = wg2; c.beginPath(); c.moveTo(18, 120); c.lineTo(14, 400); c.lineTo(52, 400); c.lineTo(58, 120); c.closePath(); c.fill();
    const edge = p => { p.moveTo(-58, 150); p.bezierCurveTo(-66, 112, -90, 84, -100, 34); p.bezierCurveTo(-106, -10, -96, -66, -86, -92); p.quadraticCurveTo(-50, -116, -18, -112); p.quadraticCurveTo(30, -112, 70, -94); p.bezierCurveTo(92, -70, 96, -20, 90, 40); p.bezierCurveTo(86, 90, 66, 116, 58, 150); };
    const rim = new Path2D(); edge(rim); const palm = new Path2D(); edge(palm); palm.closePath();
    c.strokeStyle = LN; c.lineWidth = 6; c.stroke(rim);
    // fingers first, so the palm can cover where they join it
    const sp = spread, conv = j => 1 - 0.35 * cl(curls[j]), FL = [0.35, 1.66, 1.22];
    digit(4, 64, -84, 30 * sp * conv(4), [70, 54, 44], 33, FL); digit(3, 24, -98, 10 * sp * conv(3), [88, 68, 54], 38, FL); digit(1, -62, -88, -26 * sp * conv(1), [86, 66, 54], 39, FL); digit(2, -20, -102, -7 * sp * conv(2), [96, 74, 60], 41, FL);
    c.fillStyle = LT; c.fill(palm); c.save(); c.clip(palm);
    c.fillStyle = MD; c.beginPath(); c.ellipse(96, 30, 44, 150, 0.08, 0, TAU); c.fill(); c.beginPath(); c.ellipse(8, 6, 46, 58, 0.25, 0, TAU); c.fill();
    c.fillStyle = LT; c.beginPath(); c.ellipse(-58, 44, 40, 62, 0.35, 0, TAU); c.fill();   // the pad at the base of the thumb
    c.strokeStyle = 'rgba(27,20,38,.42)'; c.lineWidth = 3; c.beginPath(); c.moveTo(-66, -54); c.quadraticCurveTo(0, -34, 80, -58); c.moveTo(-80, -20); c.quadraticCurveTo(-10, 4, 62, -6); c.moveTo(-58, -40); c.quadraticCurveTo(-14, 30, -24, 120); c.stroke(); c.restore();
    if (mid) mid(c);
    // the thumb comes off the side of the palm and swings across it when it closes
    const tc = cl(curls[0]); digit(0, -84, 26, lerp(-66 * Math.min(1.15, sp), -14, tc), [88 * (1 - 0.2 * tc), 70], 44, [0.25, 0.9]); c.fillStyle = LT; c.beginPath(); c.arc(-84, 26, 21, 0, TAU); c.fill();
    c.restore(); return tips;
  };
  // A spiky blot outline: n spikes of uneven length, different for every seed. Add it to the current path.
  const spikyPath = (c, cx, cy, R, seed, n, inner, outer, ys) => { for (let i = 0; i < n * 2; i++) { const a = (i + hash(i, seed) * 0.6) / (n * 2) * TAU, r = R * (i % 2 ? inner * (0.7 + 0.5 * hash(i, seed + 1)) : outer * (0.7 + 0.9 * Math.pow(hash(i, seed + 2), 2))), px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r * (ys || 0.9); if (i) c.lineTo(px, py); else c.moveTo(px, py); } c.closePath(); };
  const INKPAL = [['#06222e', '#1fb7c9', '#0d5d8a', '#d9fbff'], ['#2a0a02', '#ff7a1a', '#c22a0a', '#ffd9a0'], ['#04240f', '#2bd67a', '#0f7a6a', '#eaffb0'], ['#22042a', '#e13aa8', '#6a1ad6', '#ffd0f0']];
  const inkField = (c, VW, VH, seed, pal) => {
    c.fillStyle = pal[0]; c.fillRect(-VW * 2, -VH * 2, VW * 4, VH * 4);
    for (let k = 0; k < 7; k++) { const x = (hash(k, seed) - 0.5) * VW * 2.2, y = (hash(k, seed + 1) - 0.5) * VH * 2, r = 260 + hash(k, seed + 2) * 520, g = c.createRadialGradient(x, y, 10, x, y, r); g.addColorStop(0, pal[1 + k % 3]); g.addColorStop(1, 'rgba(0,0,0,0)'); c.globalAlpha = 0.75; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
    c.globalAlpha = 0.35; c.lineCap = 'round'; for (let k = 0; k < 12; k++) { c.strokeStyle = pal[1 + (k + seed) % 3]; c.lineWidth = 14 + hash(k, seed + 5) * 50; const r = 120 + hash(k, seed + 6) * 700, a = hash(k, seed + 7) * TAU; c.beginPath(); c.arc((hash(k, seed + 8) - 0.5) * 200, (hash(k, seed + 9) - 0.5) * 200, r, a, a + 0.5 + hash(k, seed + 10) * 1.6); c.stroke(); }
    c.globalAlpha = 1;
  };
  const inkEye = (c, x, y, r, seed, pal, look) => {
    const g = c.createRadialGradient(x, y, r * 0.15, x, y, r); g.addColorStop(0, pal[3]); g.addColorStop(0.45, pal[1]); g.addColorStop(1, pal[0]); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    c.lineCap = 'round'; for (let k = 0; k < 46; k++) { const a = k / 46 * TAU + hash(k, seed) * 0.1; c.strokeStyle = k % 2 ? 'rgba(0,0,0,.45)' : 'rgba(255,255,255,.3)'; c.lineWidth = r * 0.02 + hash(k, seed + 1) * r * 0.03; c.beginPath(); c.moveTo(x + Math.cos(a) * r * 0.24, y + Math.sin(a) * r * 0.24); c.lineTo(x + Math.cos(a) * r * (0.6 + hash(k, seed + 2) * 0.36), y + Math.sin(a) * r * (0.6 + hash(k, seed + 2) * 0.36)); c.stroke(); }
    c.strokeStyle = '#000'; c.lineWidth = r * 0.09; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
    c.fillStyle = '#000'; c.beginPath(); c.ellipse(x + (look || 0) * r * 0.12, y, r * 0.11, r * 0.52, 0, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.arc(x - r * 0.3, y - r * 0.34, r * 0.08, 0, TAU); c.fill();
  };
  const mastermind = {
    title: 'THE MASTERMIND', sub: 'Played everyone like puppets', icon: '🧠', reveal: 9240, thumb: 10400, dur: 11400,
    cues() {
      // The shape of it: a voice in the dark over one thin held note, then almost nothing, then a hit from underneath and
      // tremolo strings on an open fifth with streaks of high bow over the top.
      const q = [], H = 3600, R = to => Math.round(H + (to - 1000) / 1.1), RV = R(7200);   // scene time -> real time (the opening is held for the voice)
      const str = (t, m, dur, vol, o) => q.push([t, s => s.trem(N(m), 0, dur, vol, o)]);
      const line = (t, f, dur, vol, f2, o) => q.push([t, s => { const op = Object.assign({ sus: true, a: 0.2, rel: Math.min(0.4, dur * 0.4), vib: [5.4, 16], cut: 5200, rev: 0.7, pan: 0.3 }, o); s.tone(f, 0, dur, 'sawtooth', vol, f2 || 0, op); s.tone(f * 1.003, 0, dur, 'sawtooth', vol * 0.6, f2 ? f2 * 1.003 : 0, Object.assign({}, op, { pan: -op.pan })); }]);
      const streak = (t, f1, f2, dur, vol, pan) => q.push([t, s => { s.tone(f1, 0, dur, 'sawtooth', vol, f2, { sus: true, a: 0.015, rel: dur * 0.5, vib: [9, 40], cut: 7000, rev: 0.75, pan }); s.tone(f1 * 1.01, 0, dur, 'sawtooth', vol * 0.7, f2 * 1.012, { sus: true, a: 0.015, rel: dur * 0.5, vib: [8, 50], cut: 7000, rev: 0.75, pan: -pan }); s.noise(0, dur * 0.7, vol * 0.5, (f1 + f2) / 2, 'bandpass', { q: 7, rev: 0.6, pan }); }]);
      const sub = (t, v, f) => q.push([t, s => { s.kick(0, v, { f: f || 72, f2: 30, dur: 0.6, rev: 0.4 }); s.tone((f || 72) * 0.62, 0, 0.7, 'sine', v * 0.45, 30); }]);
      const crack = (t, v, pan) => q.push([t, s => { s.tone(1620, 0, 0.022, 'triangle', v || 0.09, 600, { pan }); s.noise(0, 0.014, (v || 0.09) * 1.3, 3200, 'bandpass', { q: 2, pan }); }]);   // a knuckle
      // the same line with no words, in case the recording cannot be decoded
      const murmur = s => { s.noise(0, 0.22, 0.012, 1600, 'bandpass', { q: 0.8, sus: true, a: 0.16, rel: 0.05, rev: 0.6 });   // a breath in
        s.utter(0.2, [[0, 'o', 0.14, 'ch', 104], [0.22, 'o', 0.16, 't', 108], [0.42, 'a', 0.16, 'm', 104], [0.66, 'e', 0.34, 't', 96],
          [1.2, 'e', 0.12, 'z', 102], [1.32, 'n', 0.09, '', 102], [1.44, 'u', 0.13, 'b', 98], [1.63, 'a', 0.12, 'w', 104], [1.77, 'a', 0.13, 't', 107], [1.93, 'i', 0.1, 'sh', 101], [2.06, 'a', 0.13, 'd', 96], [2.21, 'o', 0.3, 'y', 88]], { vol: 0.2, rev: 0.55 }); };
      // ---- 0 to 3.6 s: the voice, the held note, the gap
      q.push([0, s => s.pad([N(33), N(36)], 0, 3.6, 0.02, { cut: 250, a: 1.2, rel: 0.2 })]);
      line(200, 988, 3.3, 0.009, 0, { a: 0.8, rel: 0.25, vib: [5, 10], pan: 0.2 });
      q.push([150, s => s.clip('mastermind', 0, 0.18, murmur, { rev: 0.32 })]);   // "Hold on a minute. It was all me." 
      // ---- the hit, and the ink
      sub(H, 0.75); q.push([H, s => { s.boom(0, 0.6, 1.0); s.noise(0, 0.5, 0.26, 900, 'bandpass', { q: 0.4, rev: 0.5 }); s.noise(0, 0.12, 0.26, 5000, 'highpass'); s.tone(46, 0, 1.15, 'sine', 0.2, 38, { sus: true, a: 0.05, rel: 0.2, vib: [9.6, 60] }); s.noise(0, 1.15, 0.07, 140, 'lowpass', { sus: true, a: 0.1, rel: 0.2 }); }]);
      streak(H + 20, 700, 2300, 0.55, 0.035, 0.4);
      [0, 130, 280, 320, 410, 490, 520, 610, 680, 760, 830, 900, 980, 1060, 1130].forEach((dt, k) => q.push([H + dt, s => { s.noise(0, 0.05, 0.11 + (k % 3) * 0.03, 500 + hash(k, 5) * 3500, 'bandpass', { q: 1.5, pan: hash(k, 6) * 2 - 1, rev: 0.3 }); s.kick(0, 0.2, { f: 60 + hash(k, 7) * 30, f2: 32, dur: 0.12 }); }]));
      streak(R(1380), 2100, 1500, 0.4, 0.03, -0.4); sub(R(1380), 0.4, 60);   // the eye
      // ---- the hand: tremolo strings on C and G, one line in the middle, one very high
      sub(R(2300), 0.8, 64); q.push([R(2300) + 20, s => s.whoosh(0, 0.32, 0.2, 400, 4000, { peak: 0.9, q: 0.9 })]);
      str(R(2300), 36, 3.3, 0.075, { cut: 900, a: 0.05, rel: 0.6 }); str(R(2300), 48, 3.3, 0.055, { cut: 1400, pan: -0.3, rel: 0.6 }); str(R(2300), 55, 3.3, 0.05, { cut: 1800, pan: 0.3, rel: 0.6 });
      line(R(2300) + 70, 523, 1.7, 0.02, 0, { pan: -0.2 }); line(R(2300) + 120, 1614, 1.5, 0.012, 0, { a: 0.5, pan: 0.4, vib: [6, 12] });
      [0, 1, 2, 3, 4, 5].forEach(k => q.push([R(2650) + k * 450, s => s.kick(0, 0.3, { f: 70, f2: 44, dur: 0.3 })]));   // a pulse underneath
      [2720, 2860, 2950, 3040].forEach((t, k) => crack(R(t), 0.07, k % 2 ? 0.4 : -0.4));
      [0, 1, 2, 3, 4].forEach(j => { crack(R(3100 + j * 62), 0.13, (j - 2) * 0.35); q.push([R(3120 + j * 62), s => s.pluck(N(86 + j * 2), 0, 0.3, 0.05, { rev: 0.7, pan: (j - 2) * 0.35 })]); });
      // ---- the puppets: the strings keep shaking, and something screeches on every cut
      streak(R(3500), 2400, 1500, 0.35, 0.03, 0.5); sub(R(3500), 0.35, 64); line(R(3550), 622, 0.8, 0.02, 0, { pan: -0.2 }); line(R(4100), 494, 0.5, 0.02, 0, { pan: 0.2 });
      [3700, 3880, 4060, 4240, 4420].forEach((t, k) => crack(R(t), 0.05, k % 2 ? 0.5 : -0.5));
      streak(R(4700), 1300, 2500, 0.3, 0.028, -0.5); sub(R(4700), 0.4, 64);
      q.push([R(4950), s => { s.pluck(N(90), 0, 0.12, 0.14, { rev: 0.5 }); s.noise(0, 0.02, 0.35, 6000, 'highpass'); }]); streak(R(4950) + 30, 1900, 420, 0.8, 0.035, 0.3);   // snip
      sub(R(5300), 0.35, 64); [[0, 900, 2600, 0.4], [90, 1200, 3200, -0.4], [180, 1500, 3800, 0.1]].forEach(([dt, a, b, pan]) => streak(R(5350) + dt, a, b, 0.42, 0.024, pan)); q.push([R(5350), s => s.whoosh(0, 0.5, 0.14, 400, 4500, { peak: 0.85 })]);
      for (let k = 0; k < 5; k++) q.push([R(5500 + k * 95), s => { s.noise(0, 0.03, 0.1 + k * 0.02, 900 + hash(k, 15) * 3000, 'bandpass', { q: 2 }); s.kick(0, 0.2 + k * 0.05, { f: 80, f2: 36, dur: 0.1 }); }]);
      // ---- one blot: the strings come back in C minor and climb
      sub(R(6000), 0.9); q.push([R(6000), s => { s.boom(0, 0.7, 1.0); s.noise(0, 0.9, 0.14, 180, 'lowpass', { sus: true, a: 0.3, rel: 0.2, rev: 0.4 }); }]);
      [[36, 0.07, 900], [43, 0.055, 1200], [51, 0.05, 1600], [55, 0.045, 1900], [60, 0.04, 2400]].forEach(([m, v, cut], i) => str(R(6000), m, 1.05, v, { cut, a: 0.7, rel: 0.1, pan: (i - 2) * 0.25 }));
      [523, 587, 622, 740].forEach((f, k) => line(R(6100) + k * 230, f, 0.28, 0.018 + k * 0.006, 0, { a: 0.04, pan: 0.2 }));
      [6550, 6700, 6850].forEach((t, k) => crack(R(t), 0.06, k - 1));
      // ---- the name: everything lands, and holds
      sub(RV, 1.0); q.push([RV, s => { s.boom(0, 0.6, 1.4); s.cym(0, 2.2, 0.04); }]);
      [[36, 0.07, 900], [48, 0.055, 1300], [55, 0.05, 1700], [63, 0.045, 2200], [67, 0.04, 2600], [74, 0.03, 3200]].forEach(([m, v, cut], i) => str(RV, m, 1.9, v, { cut, depth: 0.28, a: 0.05, rel: 0.9, pan: (i - 2.5) * 0.22 }));
      streak(RV + 40, 2600, 1568, 0.9, 0.022, 0.3);
      [RV + 500, RV + 1000].forEach((t, k) => crack(t, 0.05, k ? 0.5 : -0.5)); q.push([RV + 700, s => s.tone(950, 0, 0.09, 'sine', 0.05, 280, { pan: -0.4, rev: 0.7 })]);
      streak(RV + 1150, 1700, 1500, 0.45, 0.014, -0.3);
      q.push([RV + 1600, s => { s.pluck(N(36), 0, 0.5, 0.15, { rev: 0.5 }); s.pluck(N(48), 0.01, 0.4, 0.07); }]); line(RV + 1600, 988, 0.55, 0.01, 0, { a: 0.15, rel: 0.3, vib: [5, 10], pan: 0.2 });
      return q;
    },
    draw(s, T, d) {
      // shots: 0 eyes in the dark (held while the voice speaks) · 1 the ink (a new image every 95 ms) · 2 the hand lunges at the camera and claws
      //        3 wide: the cards on their threads · 4 one thread, snipped · 5 wide: the rest hauled up as the ink closes · 6 one blot, and the name
      const t = T < 3600 ? T / 3.6 : 1000 + (T - 3600) * 1.1;   // scene time
      const CUTS = [1000, 2300, 3500, 4700, 5300, 6000]; let shot = 0; while (shot < CUTS.length && t >= CUTS[shot]) shot++;
      const c0 = s.c; c0.fillStyle = '#000'; c0.fillRect(0, 0, s.W, s.H);
      const c = begin(s), Z = Math.min(1, s.vw / 470); c.scale(Z, Z);
      const VW = s.vw / Z, VH = s.vh / Z, Ty = -0.887 * VH, Ye = Math.max(Ty + 170, -470), on = t >= 7200, tq = Math.floor(t / 84) * 84;   // the hands move on twos
      const bumpq = (a, w) => Math.sin(seg(tq, a, a + w) * Math.PI), creep = j => 0.12 + 0.08 * Math.sin(tq * 0.006 + j * 1.7) + 0.04 * Math.sin(tq * 0.013 + j);
      const all = () => c.fillRect(-VW * 2, -VH * 2, VW * 4, VH * 4);
      const red = () => { const g = c.createLinearGradient(0, -VH, 0, VH); g.addColorStop(0, '#8f1020'); g.addColorStop(0.5, '#4d0913'); g.addColorStop(1, '#1a0306'); c.fillStyle = g; all(); };
      const eyes = (ex, ey, k2, eop, narrow) => { for (const k of [-1, 1]) { c.save(); c.translate(k * ex, ey); c.scale(k * k2, k2); c.shadowColor = '#cfe8ff'; c.shadowBlur = 36; c.fillStyle = '#f4f7ff'; c.beginPath(); c.moveTo(-50, 16 * eop); c.quadraticCurveTo(-8, -30 * eop * narrow, 56, -34 * eop); c.quadraticCurveTo(16, 20 * eop, -50, 16 * eop); c.closePath(); c.fill(); c.shadowBlur = 0; c.fillStyle = '#000'; c.beginPath(); c.ellipse(6 + Math.sin(T * 0.0021) * 13 * k, -5 * eop + 4, 5, 15 * eop * narrow, 0, 0, TAU); c.fill(); c.restore(); } };
      const vign = () => { const vg = c.createRadialGradient(0, 0, 320, 0, 0, Math.max(VW, VH) * 1.15); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.6)'); c.fillStyle = vg; all(); };
      const aperture = (R, seed) => { c.fillStyle = '#000'; c.beginPath(); c.rect(-VW * 2, -VH * 2, VW * 4, VH * 4); if (R > 4) spikyPath(c, 0, 0, R, seed, 13, 0.62, 1.0, 1); c.fill('evenodd'); };
      if (shot === 0) {
        const talk = (T > 180 && T < 1500) || (T > 1880 && T < 3320) ? 0.45 + 0.55 * Math.abs(Math.sin(T * 0.0105)) : 0, k2 = Math.min(3.4, VW / 150) * lerp(1, 1.1, T / 3600) * (1 + talk * 0.025);   // they flicker while he speaks, and hold still in the pause
        eyes(92 * k2, -90, k2, seg(t, 150, 420) * (t > 700 && t < 760 ? 0.1 : 1), lerp(1, 0.6, seg(t, 800, 1000)) * (1 - talk * 0.12));
      } else if (shot === 1) {
        const st = Math.floor((t - 1000) / 95), pal = INKPAL[st % 4], p = seg(t, 1000, 2300), M = Math.max(VW, VH);
        c.save(); const z = 1 + p * 0.5 + (st % 2) * 0.06; c.scale(z, z); c.rotate((hash(st, 9) - 0.5) * 0.5);
        inkField(c, VW, VH, st * 7, pal);
        c.fillStyle = 'rgba(0,0,0,.6)'; c.beginPath(); spikyPath(c, (hash(st, 11) - 0.5) * 200, (hash(st, 12) - 0.5) * 200, M * 0.55, st * 3 + 1, 16, 0.3, 1.0, 1); c.fill();
        c.restore();
        if (t >= 1380) { const r = lerp(70, Math.min(250, VW * 0.5), eo(seg(t, 1380, 2150))) * (1 + (st % 2) * 0.05), ex = (hash(st, 13) - 0.5) * 14, ey = -40 + (hash(st, 14) - 0.5) * 14;
          c.fillStyle = '#000'; c.beginPath(); spikyPath(c, ex, ey, r * 1.75, st * 5 + 2, 18, 0.62, 1.0, 1); c.fill();
          inkEye(c, ex, ey, r, st, INKPAL[(st + 1) % 4], Math.sin(t * 0.01)); }
        const R = t < 1400 ? lerp(0, M * 0.95, eo(seg(t, 1000, 1400))) : lerp(M * 0.95, 0, Math.pow(seg(t, 2060, 2290), 2)); aperture(R * (0.9 + hash(st, 15) * 0.2), st * 11 + 3);
        if (st % 5 === 2) { c.fillStyle = 'rgba(255,255,255,.22)'; all(); }
      } else if (shot === 2) {
        // ----- out of the black, straight at the camera, until it fills the frame. It opens, it creeps, then the fingers hook toward you one at a time.
        const lunge = eo(seg(tq, 2300, 2620)), big = Math.min(VW / 165, VH / 330), g = c.createRadialGradient(0, 100, 40, 0, 100, 1000); g.addColorStop(0, '#190d28'); g.addColorStop(1, '#000'); c.fillStyle = g; all();
        const drift = seg(t, 2620, 3500), hook = j => 0.62 * eo(seg(tq, 3100 + (j ? 4 - j : 4) * 62, 3240 + (j ? 4 - j : 4) * 62));
        const cur = [0, 1, 2, 3, 4].map(j => lerp(0.72, creep(j) * 0.5, seg(tq, 2340, 2640)) + hook(j)), hy0 = lerp(60, 250, lunge) + drift * 24;
        const tips = clawHand(c, lerp(30, 0, lunge) + Math.sin(tq * 0.004) * 6, hy0, lerp(0.1, 1, lunge) * big * (1 + drift * 0.06), -0.16 + lunge * 0.1 + Math.sin(tq * 0.003) * 0.02, 1, lerp(0.55, 1.2, seg(tq, 2360, 2660)), cur);
        const dim = 1 - seg(t, 2300, 2640); if (dim > 0) { c.fillStyle = `rgba(4,2,8,${0.82 * dim})`; all(); }   // it starts in shadow
        tips.forEach(([x, y], j) => { const k = j ? 4 - j : 4, p = eo(seg(t, 3130 + k * 62, 3360 + k * 62)); if (p <= 0) return; const dx = x, dy = y - hy0, l = Math.hypot(dx, dy) || 1; c.strokeStyle = 'rgba(244,247,255,.9)'; c.shadowColor = '#cfe8ff'; c.shadowBlur = 14; c.lineWidth = 4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + dx / l * p * 1800, y + dy / l * p * 1800); c.stroke(); c.shadowBlur = 0; sparkle(c, x, y, 34 * (1 - p) + 6, t * 0.01, '#fff'); });
      } else if (shot === 4) {
        // ----- one thread, pulled tight. A claw comes in from the side.
        red(); const sn = t >= 4950, dt = t - 4950, tx = -60;
        const fx = lerp(VW + 300, tx + 150, eo(seg(t, 4700, 4920))) - (sn ? Math.min(1, dt / 90) * 190 : 0) + (sn ? seg(t, 5050, 5300) * 500 : 0);
        c.save(); c.shadowColor = '#cfe8ff'; c.shadowBlur = 20; c.strokeStyle = '#f4f7ff'; c.lineWidth = 9; c.lineCap = 'round';
        if (!sn) { c.beginPath(); c.moveTo(tx, -VH - 100); c.quadraticCurveTo(tx + Math.sin(t * 0.05) * 3 - seg(t, 4880, 4950) * 26, 0, tx, VH + 100); c.stroke(); }
        else { const cu = eo(Math.min(1, dt / 260)); c.beginPath(); c.moveTo(tx, -VH - 100); c.quadraticCurveTo(tx - 60 * cu, -260, tx + 90 * cu, -110 - 150 * cu); c.stroke(); c.beginPath(); c.moveTo(tx - 30 * cu, 60 + dt * dt * 0.004); c.quadraticCurveTo(tx + 50 * cu, 300 + dt * dt * 0.004, tx - 10, VH + 100 + dt * dt * 0.004); c.stroke(); }
        c.restore(); c.lineJoin = 'round';
        c.fillStyle = '#eadfc9'; c.strokeStyle = '#1b1426'; c.lineWidth = 6; c.beginPath(); c.moveTo(fx + 1500, -66); c.lineTo(fx + 60, -58); c.quadraticCurveTo(fx - 10, -40, fx + 30, 24); c.lineTo(fx + 1500, 66); c.closePath(); c.fill(); c.stroke();
        c.fillStyle = '#9c8ba3'; c.beginPath(); c.moveTo(fx + 1500, 66); c.lineTo(fx + 30, 24); c.quadraticCurveTo(fx + 20, 10, fx + 60, 12); c.lineTo(fx + 1500, 26); c.closePath(); c.fill();
        c.strokeStyle = 'rgba(27,20,38,.4)'; c.lineWidth = 4; c.beginPath(); c.moveTo(fx + 330, -52); c.lineTo(fx + 322, 26); c.stroke();
        c.strokeStyle = '#1b1426'; c.fillStyle = '#4b2e6b'; c.lineWidth = 4; c.beginPath(); c.moveTo(fx + 70, -56); c.quadraticCurveTo(fx - 70, -52, fx - 190, 0); c.quadraticCurveTo(fx - 60, 0, fx + 40, -8); c.closePath(); c.fill(); c.stroke();
        if (sn && dt < 350) { const p = dt / 350; for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; c.strokeStyle = `rgba(255,255,255,${1 - p})`; c.lineWidth = 7; c.beginPath(); c.moveTo(tx + Math.cos(a) * (30 + p * 120), -20 + Math.sin(a) * (30 + p * 120)); c.lineTo(tx + Math.cos(a) * (70 + p * 260), -20 + Math.sin(a) * (70 + p * 260)); c.stroke(); } c.fillStyle = `rgba(255,255,255,${0.6 * (1 - p)})`; all(); }
        if (sn) { const p = seg(t, 4950, 5300); gameCard(c, tx + 60 * p, 260 + p * p * 500, lerp(330, 90, p), '9', 150, p * 3.4); c.fillStyle = `rgba(10,0,3,${0.75 * p})`; c.fillRect(-VW - 60, 0, VW * 2 + 120, VH + 300); } else gameCard(c, tx, 300 + Math.sin(t * 0.01) * 6, 330, '9', 150, Math.sin(t * 0.006) * 0.05);
        vign();
      } else if (shot === 3 || shot === 5) {
        // ----- wide: two hands hanging out of the ink, five cards on threads
        red(); const edge = x => Ye + Math.sin(x * 0.012 + t * 0.0012) * 12 + Math.sin(x * 0.031 - t * 0.0008) * 7, late = shot === 5, haul = late ? eio(seg(t, 5350, 5750)) : 0;
        const LC = [0, 1, 2, 3, 4].map(j => creep(j) + 0.5 * haul), RC = [0, 1, 2, 3, 4].map(j => creep(j + 3) + 0.5 * haul);
        LC[2] += 0.5 * bumpq(3600, 800); RC[2] += 0.5 * bumpq(3600, 800); LC[1] += 0.4 * bumpq(3550, 400); LC[4] += 0.45 * bumpq(4250, 350); RC[4] += 0.45 * bumpq(4050, 350); RC[1] += 0.4 * bumpq(4300, 350);
        const hy = Ye + 6 - 260 * haul, hx = 200, hsc = 0.52;
        if (late) { c.save(); const z = lerp(1, 1.1, seg(t, 5300, 6000)); c.scale(z, z); }
        const LT = clawHand(c, -hx, hy, hsc, Math.PI + 0.1 + Math.sin(tq * 0.003) * 0.03, 1, 1.0, LC), RT = clawHand(c, hx, hy, hsc, Math.PI - 0.1 - Math.sin(tq * 0.003 + 1) * 0.03, -1, 1.0, RC);
        const TIP = [LT[4], LT[2], LT[1], RT[2], RT[4]], CUR = [LC[4], LC[2], LC[1], RC[2], RC[4]], NUM = ['9', '4', '11', '6', '12'], HUE = [150, 330, 200, 40, 265];
        for (let i = 0; i < 5; i++) {
          let slot = i, lift = 0; const sw = eio(seg(tq, 3600, 4400));
          if (i === 1) { slot = lerp(1, 3, sw); lift = -Math.sin(sw * Math.PI) * 130; } if (i === 3) { slot = lerp(3, 1, sw); lift = Math.sin(sw * Math.PI) * 130; }
          const x = (slot - 2) * Math.min(168, (VW * 2 - 130) / 4), yp = late ? seg(t, 5350 + i * 50, 5800 + i * 50) : 0;
          let y = 250 - 170 * (CUR[i] - 0.14) + lift + (hash(Math.floor(tq / 168), i + 30) - 0.5) * 26, rot = (hash(Math.floor(tq / 168), i + 40) - 0.5) * 0.3, tied = true;
          y = lerp(y, Ye - 200, yp * yp);
          if (i === 0 && t >= 4950) { const dt = t - 4950; y = 250 + dt * dt * 0.0012; rot = dt * 0.006; tied = false; if (y > VH + 200) continue; }
          if (tied) { c.strokeStyle = 'rgba(244,247,255,.7)'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(TIP[i][0], TIP[i][1]); c.lineTo(x, y - 76); c.stroke(); }
          gameCard(c, x, y, 112, NUM[i], HUE[i], rot);
        }
        if (late) c.restore();
        c.fillStyle = '#000'; c.beginPath(); c.moveTo(-VW - 60, Ty - 400); c.lineTo(-VW - 60, edge(-VW - 60)); for (let x = -VW - 20; x <= VW + 60; x += 40) c.lineTo(x, edge(x)); c.lineTo(VW + 60, Ty - 400); c.closePath(); c.fill();
        const es = Math.floor(t / 170); for (let k = 0; k < 9; k++) { const x = (k / 8 - 0.5) * VW * 2.1; c.beginPath(); spikyPath(c, x, edge(x) - 30, 70 + hash(k, es) * 50, es * 3 + k, 7, 0.45, 1.0, 1.25); c.fill(); }
        [-0.84, -0.5, -0.1, 0.24, 0.6, 0.86].forEach((fx, i) => { const x = fx * VW, e = edge(x), w = 20 + hash(i, 41) * 14, len = 50 + hash(i, 42) * 150 + Math.sin(t * 0.002 + i) * 8; c.fillStyle = '#000'; rr(c, x - w * 0.3, e - 10, w * 0.6, len, w * 0.3); c.fill(); c.beginPath(); c.arc(x, e + len - 10, w * 0.42, 0, TAU); c.fill(); const ph = (t * 0.00042 + hash(i, 43)) % 1, y0 = e + len; c.beginPath(); c.ellipse(x, y0 + ph * ph * (VH - y0), 6, 9, 0, 0, TAU); c.fill(); });
        eyes(84, Ye - 92, 1, Math.floor(t / 110) % 29 === 0 ? 0.12 : 1, 1);
        vign();
        if (late && t >= 5500) { const st = Math.floor((t - 5500) / 95), M = Math.max(VW, VH); aperture(lerp(M * 1.2, 0, Math.pow(seg(t, 5500, 5960), 1.6)) * (0.9 + hash(st, 15) * 0.2), st * 11 + 5); }
      } else {
        // ----- the black pulls in to a single blot. The hands come down over it, and the name is written on it.
        red(); const BW = Math.min(820, VW * 2 - 70), M = Math.max(VW, VH), set = eio(seg(t, 6000, 6750)), R = lerp(M * 2.4, BW * 0.5, set), ys = lerp(1, 0.46, set), seed = t < 7100 ? Math.floor(t / 110) : 64;
        const wob = t >= 7100 ? 1 + 0.015 * Math.sin(t * 0.004) : 1;
        c.fillStyle = '#000'; c.beginPath(); spikyPath(c, 0, 0, R * wob, seed, 17, 0.8, 1.02, ys); c.fill(); c.beginPath(); c.ellipse(0, 0, R * 0.82, R * 0.82 * ys, 0, 0, TAU); c.fill();
        if (set >= 1) { [-0.55, -0.15, 0.3, 0.62].forEach((fx, k) => { const len = (30 + hash(k, 54) * 70) * seg(t, 6900 + k * 150, 8600 + k * 150), x = fx * R * 0.9, y0 = R * ys * 0.8 * Math.sqrt(Math.max(0, 1 - fx * fx)) - 8; if (len > 2) { rr(c, x - 9, y0, 18, len, 9); c.fill(); c.beginPath(); c.arc(x, y0 + len, 11, 0, TAU); c.fill(); } });
          for (let k = 0; k < 9; k++) { const a = hash(k, 51) * TAU, dist = 1.2 + hash(k, 52) * 0.3; c.beginPath(); c.arc(Math.cos(a) * R * dist, Math.sin(a) * R * ys * dist * 1.2, 6 + hash(k, 53) * 14, 0, TAU); c.fill(); } }
        const down = eo(seg(tq, 6450, 6950)), hy = lerp(Ty - 500, -485, down), cur = j => 0.2 + 0.1 * Math.sin(tq * 0.007 + j * 1.6);
        clawHand(c, -225, hy, 0.46, Math.PI + 0.2, 1, 1.05, [0, 1, 2, 3, 4].map(cur)); clawHand(c, 225, hy, 0.46, Math.PI - 0.2, -1, 1.05, [0, 1, 2, 3, 4].map(j => cur(j + 2)));
        if (on) { const wp = eo(seg(t, 7200, 7650)), fl = 0.9 + 0.1 * Math.sin(t * 0.005);
          c.save(); c.beginPath(); c.rect(-BW / 2, -200, BW * wp, 400); c.clip(); c.globalAlpha = fl; c.shadowColor = '#cfe8ff'; c.shadowBlur = 36; label(c, d.name, 0, 6, { size: 215, font: FD, fill: '#f4f7ff', w: BW * 0.78, weight: '400' }); c.restore();
          if (wp >= 1) sweep(c, d.name, 0, 6, 215, FD, BW * 0.78, ((t - 7800) % 2400) / 1000, '400'); }
        vign();
      }
      c.restore();
      const lastCut = shot ? CUTS[shot - 1] : -999, cf = 1 - seg(t, lastCut, lastCut + 70); if (cf > 0 && shot !== 2 && shot !== 6) { c0.fillStyle = `rgba(0,0,0,${0.85 * cf})`; c0.fillRect(0, 0, s.W, s.H); }
    },
  };

  // ---------- THE WALL: a volleyball block, cut together like a highlight clip ----------
  const vbBall = (c, x, y, r, rot, ice) => {
    c.save(); c.translate(x, y); c.rotate(rot); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fillStyle = ice ? '#dff6ff' : '#ffffff'; c.fill(); c.save(); c.clip();
    c.strokeStyle = ice ? '#3d9be0' : '#f2a900'; c.lineWidth = r * 0.11; for (const k of [-1, 0, 1]) { c.beginPath(); c.arc(k * r * 1.15, -r * 1.5, r * 1.6, 0, TAU); c.stroke(); }
    c.fillStyle = 'rgba(0,30,80,.18)'; c.beginPath(); c.arc(r * 0.35, r * 0.4, r * 1.05, 0, TAU); c.fill(); c.restore();
    c.beginPath(); c.arc(0, 0, r, 0, TAU); c.lineWidth = Math.max(2.5, r * 0.07); c.strokeStyle = '#17325f'; c.stroke(); c.restore();
  };
  // side-on player, origin at the feet. Arm angles: 0 hangs down, PI is straight up, positive swings forward.
  const vbGuy = (c, o) => {
    const tk = o.tuck || 0; c.save(); c.translate(o.x, o.y); c.rotate(o.rot || 0); c.scale((o.face || 1) * o.sc, o.sc); c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = '#e8b98a'; c.lineWidth = 20; c.beginPath(); c.moveTo(-14, -70); c.lineTo(-20 - tk * 26, -34 + tk * 4); c.lineTo(-18 - tk * 10, -tk * 30); c.moveTo(14, -70); c.lineTo(22 + tk * 20, -36); c.lineTo(18 + tk * 34, -2 - tk * 18); c.stroke();
    c.fillStyle = '#1b2233'; rr(c, -34, -106, 68, 46, 12); c.fill(); c.fillStyle = o.col; rr(c, -36, -192, 72, 98, 22); c.fill();
    c.fillStyle = 'rgba(255,255,255,.9)'; c.fillRect(-36, -150, 72, 9);
    c.strokeStyle = '#e8b98a'; c.lineWidth = 18;
    for (const [sx, a] of [[-22, o.aL], [22, o.aR]]) { const ex = sx + Math.sin(a) * 62, ey = -176 + Math.cos(a) * 62, a2 = a + (o.bend || 0), hx = ex + Math.sin(a2) * 60, hy = ey + Math.cos(a2) * 60; c.beginPath(); c.moveTo(sx, -176); c.lineTo(ex, ey); c.lineTo(hx, hy); c.stroke(); c.fillStyle = '#e8b98a'; c.beginPath(); c.arc(hx, hy, 15, 0, TAU); c.fill(); }
    c.fillStyle = '#e8b98a'; c.beginPath(); c.arc(0, -224, 32, 0, TAU); c.fill(); c.strokeStyle = o.col; c.lineWidth = 9; c.beginPath(); c.arc(0, -224, 32, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
    c.fillStyle = '#1b2233'; if (o.mood === 'out') { c.strokeStyle = '#1b2233'; c.lineWidth = 4; c.beginPath(); c.moveTo(6, -232); c.lineTo(18, -220); c.moveTo(18, -232); c.lineTo(6, -220); c.stroke(); } else { c.beginPath(); c.arc(13, -226, 4.5, 0, TAU); c.fill(); }
    c.strokeStyle = '#1b2233'; c.lineWidth = 4; c.beginPath(); if (o.mood === 'happy') c.arc(12, -214, 9, 0.1 * Math.PI, 0.9 * Math.PI); else if (o.mood === 'out') c.arc(12, -204, 7, 0, TAU); else { c.moveTo(6, -208); c.lineTo(20, -210); } c.stroke();
    c.restore();
  };
  const vbPalm = (c, x, y, sc, flip, col, dark) => {
    c.save(); c.translate(x, y); c.scale(flip * sc, sc); c.fillStyle = dark || '#e8b98a'; c.strokeStyle = dark || '#8a5a2b'; c.lineWidth = 5; c.lineJoin = 'round';
    for (let k = 0; k < 4; k++) { rr(c, -62 + k * 32, -150 + Math.abs(k - 1.5) * 14, 28, 112, 14); c.fill(); c.stroke(); }
    c.save(); c.translate(-72, -6); c.rotate(-0.7); rr(c, -16, -62, 32, 78, 16); c.fill(); c.stroke(); c.restore();
    rr(c, -66, -70, 132, 130, 38); c.fill(); c.stroke(); c.fillStyle = dark || col; rr(c, -58, 64, 116, 40, 10); c.fill(); c.restore();
  };
  const nopeStamp = (c, x, y, rot, p, sc) => { if (p <= 0) return; c.save(); c.translate(x, y); c.rotate(rot); const k = lerp(2.6, 1, eo(p)) * sc; c.scale(k, k); c.globalAlpha = Math.min(1, p * 2); rr(c, -112, -48, 224, 96, 14); c.fillStyle = 'rgba(255,255,255,.92)'; c.fill(); c.lineWidth = 10; c.strokeStyle = '#e0142c'; c.stroke(); label(c, 'NOPE', 0, 6, { size: 82, font: FD, fill: '#e0142c', weight: '400', w: 200 }); c.restore(); };
  const vbBunting = (c, y, VW, t) => { const n = 18, pts = []; for (let k = 0; k <= n; k++) pts.push([-VW - 20 + (2 * VW + 40) * k / n, y + 44 * Math.abs(Math.sin(k / n * Math.PI * 3))]); c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 3; c.beginPath(); pts.forEach((p, k) => k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); pts.forEach(([x, yy], k) => { c.save(); c.translate(x, yy); c.rotate(Math.sin(t * 0.004 + k) * 0.18); c.fillStyle = ['#ff4d5e', '#ffd23f', '#22e0ff', '#2ee6c5', '#ff9d00', '#c77dff'][k % 6]; c.beginPath(); c.moveTo(-17, 0); c.lineTo(17, 0); c.lineTo(0, 40); c.closePath(); c.fill(); c.restore(); }); };
  const vbCrowd = (c, y, VW, t, hype) => { for (let r = 0; r < 3; r++) for (let x = -VW - 30 + (r % 2) * 30; x < VW + 60; x += 60) { const id = Math.round(x) * 3 + r, b = Math.abs(Math.sin(t * (0.006 + hype * 0.007) + hash(id) * 7)) * (8 + 34 * hype), yy = y + r * 40 - b; c.fillStyle = ['#2a2460', '#3a2a7a', '#4a2f6a', '#2f3a8a'][Math.floor(hash(id, 1) * 4)]; c.beginPath(); c.arc(x, yy, 25, 0, TAU); c.fill(); c.fillRect(x - 27, yy + 18, 54, 80); if (hype > 0.5 && hash(id, 2) > 0.45) { c.strokeStyle = c.fillStyle; c.lineWidth = 11; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - 20, yy + 26); c.lineTo(x - 34, yy - 34); c.moveTo(x + 20, yy + 26); c.lineTo(x + 34, yy - 34); c.stroke(); } } };
  const wallAward = {
    title: 'THE WALL', sub: 'Nothing gets through', icon: '🏐', reveal: 8000, thumb: 9500, dur: 10800,
    cues() {
      // Arena music at 120 bpm: stomp, stomp, clap; power chords; a ballpark organ; the crowd shouting on the claps.
      const q = [];
      const stomp = (t, v) => q.push([t, s => { s.kick(0, v || 0.5, { f: 95, f2: 38, dur: 0.3, rev: 0.35 }); s.noise(0, 0.08, 0.1, 300, 'lowpass', { rev: 0.4 }); }]);
      const clap = (t, v) => q.push([t, s => { [0, 0.012, 0.026].forEach(at => s.noise(at, 0.05, v || 0.17, 1500, 'bandpass', { q: 0.8, rev: 0.5 })); s.noise(0.03, 0.2, 0.045, 1800, 'bandpass', { q: 0.5, rev: 0.6 }); }]);
      const hat = (t, v) => q.push([t, s => s.noise(0, 0.03, v, 9000, 'highpass', { rev: 0.05 })]);
      const tom = (t, f, v) => q.push([t, s => s.kick(0, v || 0.35, { f, f2: f * 0.5, dur: 0.18, rev: 0.3 })]);
      // root, fifth, octave: thick and a bit rough, like a guitar through a stack
      const power = (t, root, len, v) => q.push([t, s => { [0, 7, 12].forEach((iv, i) => s.brass(N(root + iv), 0, len, (v || 0.1) * (i ? 0.8 : 1), { bright: 5, vibDepth: 2, pan: (i - 1) * 0.35, rev: 0.35 })); s.tone(N(root - 12), 0, len, 'square', (v || 0.1) * 0.5, 0, { sus: true, a: 0.005, rel: 0.05, cut: 420 }); }]);
      const chug = (t, root, v) => q.push([t, s => { s.tone(N(root), 0, 0.1, 'sawtooth', v || 0.07, 0, { cut: 750, rev: 0.05 }); s.tone(N(root + 7), 0, 0.1, 'sawtooth', (v || 0.07) * 0.6, 0, { cut: 750, rev: 0.05 }); }]);
      const organ = (t, m, len, v) => q.push([t, s => { const o = { sus: true, a: 0.005, rel: 0.03, vib: [6.5, 9], rev: 0.4, pan: 0.2 }; s.tone(N(m), 0, len, 'square', (v || 0.07) * 0.45, 0, Object.assign({ cut: 3200 }, o)); s.tone(N(m + 12), 0, len, 'sine', (v || 0.07) * 0.45, 0, o); s.tone(N(m + 19), 0, len, 'sine', (v || 0.07) * 0.16, 0, o); }]);
      const hey = (t, v) => q.push([t, s => { [57, 60, 64].forEach((m, i) => s.tone(N(m) * 1.03, 0, 0.14, 'sawtooth', v || 0.035, N(m) * 0.96, { cut: 1700, a: 0.01, pan: (i - 1) * 0.6, rev: 0.6 })); s.noise(0, 0.11, 0.05, 1200, 'bandpass', { q: 0.7, rev: 0.6 }); }]);
      q.push([100, s => s.tone(2400, 0, 0.3, 'sine', 0.05, 0, { vib: [30, 60], sus: true, a: 0.01, rel: 0.05 })]);   // the whistle
      // warm-up: stomp, stomp, clap, and the organ climbing toward the spike
      [0, 1000].forEach(t => { stomp(t); stomp(t + 250); clap(t + 500); });
      [[1000, 60], [1250, 64], [1500, 67], [1750, 72]].forEach(([t, m]) => organ(t, m, 0.2, 0.08));
      q.push([1700, s => s.riser(0, 0.3, 0.07)]);
      q.push([2000, s => { s.noise(0, 0.05, 0.5, 2400, 'bandpass', { q: 0.6 }); s.kick(0, 0.6, { f: 170, f2: 50, dur: 0.18 }); s.whoosh(0.03, 0.4, 0.2, 3000, 500, { peak: 0.1 }); }]);   // the spike
      power(2000, 43, 0.5, 0.1); [[2250, 200], [2330, 170], [2410, 140]].forEach(([t, f]) => tom(t, f));
      // slow motion: everything cuts out. A sub drop, a heartbeat, and the air rushing back in.
      q.push([2500, s => { s.tone(90, 0, 1.4, 'sine', 0.22, 34, { rev: 0.3 }); s.whoosh(0, 1.5, 0.07, 200, 1100, { peak: 0.97, q: 2 }); s.pad([N(36), N(43)], 0, 1.5, 0.05, { cut: 300, cut2: 1200, a: 0.4, rel: 0.05 }); }]);
      [2700, 3350].forEach(t => q.push([t, s => { s.kick(0, 0.4, { f: 70, f2: 36, dur: 0.2 }); s.kick(0.18, 0.25, { f: 62, f2: 34, dur: 0.16 }); }]));
      q.push([3600, s => s.riser(0, 0.4, 0.1)]);
      // the block: the whole arena comes in on one chord, then it drives. C, B flat, F, G.
      q.push([4000, s => { s.boom(0, 0.9, 0.9); s.noise(0, 0.06, 0.6, 1800, 'bandpass', { q: 0.5, rev: 0.4 }); s.cym(0, 1.6, 0.1); }]); power(4000, 36, 0.7, 0.12);
      q.push([4200, s => { s.tone(156, 0, 0.16, 'square', 0.04); s.tone(147, 0, 0.16, 'square', 0.04); }]);   // NOPE
      const drive = (a, b, roots) => { for (let t = a; t < b; t += 250) { const st = Math.round((t - a) / 250), beat = st % 4; if (st % 2 === 0) stomp(t, 0.42); if (beat === 2) { clap(t); hey(t); } hat(t, st % 2 ? 0.03 : 0.05); chug(t, roots[Math.floor(st / 4) % roots.length]); } };
      drive(4500, 6000, [36, 34, 41]);
      power(5000, 34, 0.4, 0.09); power(5500, 41, 0.22, 0.09); power(5750, 43, 0.22, 0.09);
      [[4500, 79], [4750, 82], [5000, 84], [5500, 82], [5750, 79]].forEach(([t, m]) => organ(t, m, 0.2, 0.07));
      q.push([5000, s => s.whoosh(0, 0.2, 0.2, 4000, 500, { peak: 0.2 })]);
      q.push([5200, s => { s.kick(0, 0.6, { f: 110, f2: 40, dur: 0.25 }); s.noise(0, 0.2, 0.15, 900, 'lowpass'); }]);
      q.push([5380, s => s.slide(620, 190, 0, 0.4, 0.04, { vib: [10, 30] })]);
      // three more blocks: stomp, stomp, BLOCK. Each chord a step higher, the crowd on every one.
      [36, 38, 40].forEach((root, k) => { const T = 6000 + k * 500; stomp(T); stomp(T + 125, 0.4); q.push([T, s => s.whoosh(0, 0.2, 0.12, 700, 3600, { peak: 0.8, pan: (k - 1) * 0.7 })]); q.push([T + 250, s => { s.noise(0, 0.05, 0.4, 2000, 'bandpass', { q: 0.6, pan: (k - 1) * 0.6 }); s.kick(0, 0.5, { f: 150, f2: 50, dur: 0.12 }); }]); clap(T + 250, 0.2); hey(T + 250, 0.045); power(T + 250, root + 12, 0.22, 0.1); organ(T + 250, root + 48, 0.15, 0.06); });
      q.push([7500, s => { s.boom(0, 0.8, 0.8); s.cym(0, 1.0, 0.09); s.tone(156, 0, 0.18, 'square', 0.04); s.tone(147, 0, 0.18, 'square', 0.04); }]); power(7500, 41, 0.24, 0.12); hey(7500, 0.05);
      [[7750, 220], [7812, 200], [7875, 170], [7937, 140]].forEach(([t, f], i) => tom(t, f, 0.3 + i * 0.05)); power(7750, 43, 0.24, 0.1); q.push([7800, s => s.whoosh(0, 0.2, 0.2, 500, 6000, { peak: 0.9 })]);
      // the big screen: the anthem. Long organ notes over power chords, the crowd on two and four, fireworks.
      q.push([8000, s => { s.boom(0, 0.7, 0.9); s.cym(0, 2.4, 0.12); }]);
      drive(8000, 10000, [36, 36, 41, 43]);
      power(8000, 36, 0.9, 0.12); power(9000, 41, 0.45, 0.1); power(9500, 43, 0.45, 0.1);
      [[8000, 84, 0.45], [8500, 79, 0.45], [9000, 81, 0.2], [9250, 82, 0.2], [9500, 83, 0.2], [9750, 86, 0.2]].forEach(([t, m, len]) => { organ(t, m, len, 0.09); q.push([t, s => s.brass(N(m - 12), 0, len, 0.07, { bright: 8, pan: -0.25 })]); });
      [8450, 9050, 9650].forEach((t, k) => q.push([t + 280, s => { s.boom(0, 0.2, 0.4); for (let i = 0; i < 8; i++) s.noise(0.03 + hash(i, k) * 0.45, 0.025, 0.045, 5000 + hash(i, k + 5) * 4000, 'bandpass', { q: 3, pan: (k - 1) * 0.7, rev: 0.5 }); }]));
      q.push([10000, s => { s.boom(0, 0.8, 1.2); s.cym(0, 2.4, 0.13); }]); power(10000, 36, 0.9, 0.13); organ(10000, 84, 0.85, 0.1); organ(10000, 88, 0.85, 0.06); hey(10000, 0.06); clap(10000, 0.2);
      return q;
    },
    draw(s, t, d) {
      const CUTS = [1500, 2500, 4000, 5000, 6000, 8000]; let shot = 0; while (shot < CUTS.length && t >= CUTS[shot]) shot++;
      const RED = '#ff4d5e', BLUE = '#22b8ff', G = 380, c0 = s.c;
      const Zb = Math.min(1, s.vw / 470); let c, VW, VH;
      const open = (z, rot, px, py) => { c = begin(s); const Z = Zb * z; c.scale(Z, Z); if (rot) c.rotate(rot); c.translate(px || 0, py || 0); VW = s.vw / Z; VH = s.vh / Z; };
      const lights = () => { for (const k of [-1, 1]) { const g = c.createRadialGradient(k * (VW - 40), -430, 10, k * (VW - 40), -430, 620); g.addColorStop(0, 'rgba(255,250,220,.5)'); g.addColorStop(1, 'rgba(255,250,220,0)'); c.fillStyle = g; c.fillRect(-VW - 100, -VH - 100, VW * 2 + 200, VH * 2 + 200); c.fillStyle = '#fffbe0'; c.beginPath(); c.arc(k * (VW - 40), -430, 22, 0, TAU); c.fill(); } };
      if (shot === 0 || shot === 4) {
        // ===== wide, from the side: the toss, and later the ball coming straight back down
        vgrad(c0, s, ['#141446', '#5a2a7a', '#ff8a4a']);
        const after = shot === 4, sh = after && t >= 5200 && t < 5550 ? (hash(Math.floor(t / 28)) - 0.5) * 30 * (1 - seg(t, 5200, 5550)) : 0;
        const wide = cl(s.vh / 830, 1, 1.3); open((after ? 1 : lerp(1, 1.07, seg(t, 0, 1500))) * wide, 0, sh, sh * 0.5 + 40 - (wide - 1) * 260);
        lights(); vbBunting(c, -330, VW, t); vbCrowd(c, G - 150, VW, t, after ? 1 : 0.25);
        c.fillStyle = '#f0d59a'; c.fillRect(-VW - 100, G, VW * 2 + 200, 1400); c.fillStyle = 'rgba(255,255,255,.8)'; c.fillRect(-VW - 100, G + 34, VW * 2 + 200, 8);
        c.fillStyle = '#d9dde8'; c.fillRect(-7, 40, 14, G - 40); c.fillStyle = '#fff'; c.fillRect(-4, 40, 8, 110); c.fillStyle = RED; c.fillRect(-3, -30, 6, 70);
        const ax = -190, bx = 78;
        if (!after) {
          const cr = bump01(t, 700, 1050), jp = eo(seg(t, 1050, 1500)), bj = eo(seg(t, 1150, 1500)), toss = eo(seg(t, 200, 1350));
          vbGuy(c, { x: ax, y: G - jp * 230, sc: 1, col: RED, aL: lerp(0.6, Math.PI - 0.5, toss), aR: lerp(0.3, Math.PI + 1.0, jp), tuck: jp * 0.6 + cr * 0.3 });
          vbGuy(c, { x: bx, y: G - Math.abs(Math.sin(t * 0.012)) * 14 * (1 - bj) - bj * 190, sc: 1, face: -1, col: BLUE, aL: lerp(0.5, Math.PI, bj), aR: lerp(0.5, Math.PI, bj), tuck: bj * 0.3 });
          vbBall(c, lerp(ax + 44, ax + 96, toss), lerp(G - 150, -250, toss) - Math.sin(toss * Math.PI) * 60, 34, t * 0.006, true);
        } else {
          const fl = seg(t, 5000, 5350), land = seg(t, 5000, 5400);
          vbGuy(c, { x: ax - 30 * fl, y: lerp(G - 230, G - 26, fl * fl), sc: 1, col: RED, rot: -1.5 * eo(fl), aL: 2.2, aR: 2.6, tuck: 0.3, mood: 'out' });
          if (t >= 5350) for (let k = 0; k < 3; k++) { const a = t * 0.006 + k * 2.1; sparkle(c, ax - 250 + Math.cos(a) * 44, G - 80 + Math.sin(a) * 14, 16, a, '#ffd23f'); }
          const hop = t >= 5400 ? Math.abs(Math.sin((t - 5400) * 0.011)) * 46 : 0;
          vbGuy(c, { x: bx, y: lerp(G - 190, G, land * land) - hop, sc: 1, face: -1, col: BLUE, aL: Math.PI * 0.8, aR: Math.PI * 0.8, bend: t >= 5400 ? -1.3 : 0, tuck: (1 - land) * 0.3, mood: 'happy' });
          const dn = seg(t, 5000, 5200);
          if (dn < 1) { for (let k = 4; k >= 0; k--) { c.globalAlpha = k ? 0.14 : 1; const p = Math.max(0, dn - k * 0.07); vbBall(c, lerp(14, -250, p), lerp(-10, G - 34, p), 34, t * 0.02, true); } c.globalAlpha = 1; }
          else { const p = seg(t, 5200, 6000); vbBall(c, lerp(-250, -470, p), G - 34 - Math.sin(p * Math.PI) * 270, 34, t * 0.01, true);
            const bp = seg(t, 5200, 5650); if (bp < 1) for (let k = 0; k < 14; k++) { const a = Math.PI + hash(k, 3) * Math.PI; c.fillStyle = `rgba(240,213,154,${1 - bp})`; c.beginPath(); c.arc(-250 + Math.cos(a) * bp * (60 + hash(k, 4) * 150), G - 10 + Math.sin(a) * bp * (40 + hash(k, 5) * 130) + bp * bp * 90, 12 * (1 - bp) + 4, 0, TAU); c.fill(); } }
          if (t >= 5300) { c.save(); c.translate(0, -260); c.rotate(-0.07); label(c, 'BLOCKED!', 0, 0, { size: 150 * back(seg(t, 5300, 5550)), font: FD, fill: '#ffd23f', stroke: '#1b1030', lw: 16, weight: '400', w: VW * 2 - 80 }); c.restore(); }
        }
        c.restore();
      } else if (shot === 1) {
        // ===== low and close on the attacker, camera tilted: the wind-up and the swing
        vgrad(c0, s, ['#0d0d3a', '#3a1f6a', '#b0486a']);
        const hit = t >= 2000, sw = seg(t, 1830, 2010); open(lerp(1.0, 1.12, seg(t, 1500, 2500)), -0.2, hit ? (hash(Math.floor(t / 26)) - 0.5) * 26 * (1 - seg(t, 2000, 2300)) : 0, 0);
        lights(); vbBunting(c, -520, VW * 1.3, t);
        vbGuy(c, { x: -70, y: 700, sc: 3.3, col: RED, aL: Math.PI - 0.5, aR: lerp(Math.PI + 1.15, Math.PI - 1.25, sw * sw), bend: lerp(-0.7, 0, sw), tuck: 0.5 });
        const bp = seg(t, 2000, 2450), bx = lerp(205, 820, bp * bp), by = lerp(-330, 60, bp * bp) + (hit ? 0 : Math.sin(t * 0.004) * 10), br = lerp(96, 300, bp);
        if (hit) { c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineCap = 'round'; for (let k = 0; k < 18; k++) { const a = -0.5 + (hash(k, 6) - 0.5) * 1.7 + Math.PI, r0 = 130 + hash(k, 7) * 120, len = 240 + hash(k, 8) * 420; c.lineWidth = 5 + hash(k, 9) * 9; c.beginPath(); c.moveTo(bx + Math.cos(a) * r0, by + Math.sin(a) * r0); c.lineTo(bx + Math.cos(a) * (r0 + len * (0.3 + bp)), by + Math.sin(a) * (r0 + len * (0.3 + bp))); c.stroke(); } }
        vbBall(c, bx, by, br, t * 0.004 + bp * 5, true);
        if (hit && bp < 0.5) { const q2 = bp / 0.5; c.strokeStyle = `rgba(255,240,170,${1 - q2})`; c.lineWidth = 16; for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; c.beginPath(); c.moveTo(205 + Math.cos(a) * (110 + q2 * 120), -330 + Math.sin(a) * (110 + q2 * 120)); c.lineTo(205 + Math.cos(a) * (170 + q2 * 240), -330 + Math.sin(a) * (170 + q2 * 240)); c.stroke(); } }
        c.restore();
      } else if (shot === 2) {
        // ===== from behind the ball, in slow motion: the hands come up over the tape
        vgrad(c0, s, ['#0d0d3a', '#3a1f6a', '#ff8a4a']);
        const p = seg(t, 2500, 4000), e = eo(p); open(lerp(1, 1.13, p), 0, 0, 0);
        lights(); vbBunting(c, -430, VW, t * 0.4); vbCrowd(c, 150, VW, t * 0.35, 0.3);
        const up = eo(seg(t, 2600, 3850)), by = lerp(620, 250, up);
        c.fillStyle = BLUE; rr(c, -112, by - 60, 224, 500, 50); c.fill(); c.fillStyle = 'rgba(255,255,255,.9)'; c.fillRect(-112, by + 20, 224, 16);
        c.strokeStyle = '#e8b98a'; c.lineWidth = 50; c.lineCap = 'round'; for (const k of [-1, 1]) { c.beginPath(); c.moveTo(k * 96, by - 20); c.lineTo(k * 104, by - 330); c.stroke(); }
        c.fillStyle = '#e8b98a'; c.beginPath(); c.arc(0, by - 120, 66, 0, TAU); c.fill(); c.strokeStyle = BLUE; c.lineWidth = 16; c.beginPath(); c.arc(0, by - 120, 66, Math.PI * 1.12, Math.PI * 1.88); c.stroke();
        c.fillStyle = '#1b2233'; for (const k of [-1, 1]) { c.beginPath(); c.arc(k * 24, by - 122, 8, 0, TAU); c.fill(); } c.strokeStyle = '#1b2233'; c.lineWidth = 7; c.beginPath(); c.moveTo(-44, by - 150); c.lineTo(-12, by - 140); c.moveTo(44, by - 150); c.lineTo(12, by - 140); c.moveTo(-16, by - 84); c.lineTo(16, by - 84); c.stroke();
        vbPalm(c, -104, by - 400, 1.15, 1, BLUE); vbPalm(c, 104, by - 400, 1.15, -1, BLUE);
        c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 3; for (let x = -VW - 40; x < VW + 60; x += 46) { c.beginPath(); c.moveTo(x, 150); c.lineTo(x, VH + 80); c.stroke(); } for (let y = 196; y < VH + 80; y += 46) { c.beginPath(); c.moveTo(-VW - 60, y); c.lineTo(VW + 60, y); c.stroke(); }
        c.fillStyle = '#fff'; c.fillRect(-VW - 60, 122, VW * 2 + 120, 30); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(-VW - 60, 148, VW * 2 + 120, 5);
        for (let k = 3; k >= 0; k--) { const pe = Math.max(0, e - k * 0.035); c.globalAlpha = k ? 0.12 : 1; vbBall(c, lerp(-190, 0, pe), lerp(620, -150, pe), lerp(300, 66, pe), t * 0.0016, true); } c.globalAlpha = 1;
        if (Math.floor(t / 300) % 2 === 0) label(c, '▶▶ SLOW-MO', -VW + 190, VH * 0.5, { size: 46, font: FU, fill: '#ffffff', stroke: 'rgba(0,0,0,.6)', lw: 8, w: 340 });
        c.restore();
      } else if (shot === 3) {
        // ===== head-on and huge: the ball meets the hands
        const p = seg(t, 4000, 5000), sh = (hash(Math.floor(t / 26), 2) - 0.5) * 44 * (1 - seg(t, 4000, 4500));
        c0.fillStyle = '#0a1a4a'; c0.fillRect(0, 0, s.W, s.H); open(lerp(1.12, 1, eo(p)), 0, sh, sh * 0.6);
        c.save(); c.translate(0, -70); c.rotate(t * 0.0002); c.fillStyle = '#12318a'; for (let k = 0; k < 28; k++) { const a = k / 28 * TAU; c.beginPath(); c.moveTo(Math.cos(a) * 200, Math.sin(a) * 200); c.lineTo(Math.cos(a - 0.05) * 2600, Math.sin(a - 0.05) * 2600); c.lineTo(Math.cos(a + 0.05) * 2600, Math.sin(a + 0.05) * 2600); c.closePath(); c.fill(); } c.restore();
        for (let k = 0; k < 3; k++) { const rp = seg(t, 4000 + k * 120, 4600 + k * 120); if (rp > 0 && rp < 1) { c.strokeStyle = `rgba(255,255,255,${1 - rp})`; c.lineWidth = 26 * (1 - rp); c.beginPath(); c.arc(0, -70, 150 + rp * 700, 0, TAU); c.stroke(); } }
        const sq = seg(t, 4000, 4160), rb = seg(t, 4160, 4800), push = Math.sin(sq * Math.PI) * 26;
        vbPalm(c, -150, 130 + push, 2.3, 1, BLUE); vbPalm(c, 150, 130 + push, 2.3, -1, BLUE);
        if (rb < 1) { c.save(); c.translate(0, -70 + rb * rb * 1300); c.scale(lerp(1.28, 1, sq) * (1 + rb * 1.6), lerp(0.74, 1, sq) * (1 + rb * 1.6)); c.globalAlpha = 1 - rb * 0.5; vbBall(c, 0, 0, 175, rb * 2, true); c.restore(); }
        nopeStamp(c, 0, -90, -0.12, seg(t, 4200, 4380), 2.2);
        c.restore();
      } else if (shot === 5) {
        // ===== three more, side by side. Each panel names the attack, the hands go up, and it is stamped out.
        c0.fillStyle = '#0b1030'; c0.fillRect(0, 0, s.W, s.H);
        const slam = t >= 7500, whip = seg(t, 7830, 8000), gsh = slam ? (hash(Math.floor(t / 26), 5) - 0.5) * 36 * (1 - seg(t, 7500, 7850)) : 0; open(1, 0, gsh, gsh * 0.5 + whip * whip * 2600);
        const PW = VW * 2 / 3, COL = [['#18a8e0', '#083a66'], ['#e01872', '#5a0832'], ['#f0a000', '#6a3c00']], NAME = ['FREEZE', 'FORCE', 'STEAL'];
        for (let k = 0; k < 3; k++) {
          const T = 6000 + k * 500, pin = eo(seg(t, T, T + 200)); if (pin <= 0) continue; const cx = -VW + PW * (k + 0.5), dir = k % 2 ? -1 : 1, H = T + 250;
          const psh = t >= H && t < H + 240 ? (hash(Math.floor(t / 24), k + 9) - 0.5) * 26 * (1 - seg(t, H, H + 240)) : 0;
          c.save(); c.translate(psh, dir * (1 - pin) * VH * 2.2 + psh * 0.5);
          c.beginPath(); c.moveTo(cx - PW / 2 + 34, -VH * 1.2); c.lineTo(cx + PW / 2 + 34, -VH * 1.2); c.lineTo(cx + PW / 2 - 34, VH * 1.2); c.lineTo(cx - PW / 2 - 34, VH * 1.2); c.closePath(); c.save(); c.clip();
          const g = c.createLinearGradient(0, -500, 0, 600); g.addColorStop(0, COL[k][0]); g.addColorStop(1, COL[k][1]); c.fillStyle = g; c.fillRect(cx - PW, -VH * 1.3, PW * 2, VH * 2.6);
          c.save(); c.translate(cx, -20); c.rotate(t * 0.0006 * dir); c.fillStyle = 'rgba(255,255,255,.1)'; for (let j = 0; j < 12; j++) { const a = j / 12 * TAU; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a - 0.08) * 1600, Math.sin(a - 0.08) * 1600); c.lineTo(Math.cos(a + 0.08) * 1600, Math.sin(a + 0.08) * 1600); c.closePath(); c.fill(); } c.restore();
          c.fillStyle = 'rgba(255,255,255,.16)'; for (let j = 0; j < 7; j++) { const ph = (t * 0.0022 + hash(j, k + 40)) % 1; c.fillRect(cx - PW / 2 + hash(j, k + 41) * PW, -VH + ph * VH * 2.2, 5, 150); }   // streaks rushing down
          const psc = Math.min(0.95, PW / 330), fall = seg(t, T + 60, H), out = seg(t, H, H + 600), hitNow = t >= H, sqz = hitNow ? 1 - seg(t, H, H + 90) : 0;
          // the hands: wait low, then drive up into it (and once more, all together, at the end)
          const drive = back(seg(t, T + 150, H + 60)), again = slam ? Math.sin(seg(t, 7500, 7800) * Math.PI) : 0, hy = lerp(330, 170, drive) - again * 70;
          // whatever is coming in
          const px = cx + (hitNow ? out * 190 * dir : k === 1 ? (1 - fall) * 150 : k === 2 ? Math.sin(fall * 9) * 22 * (1 - fall) : 0), py = hitNow ? -30 - eo(out) * 760 : lerp(-720, -30, k === 2 ? fall * fall * fall : fall * fall), prot = hitNow ? out * 7 * dir : k === 0 ? fall * 3 : 0;
          if (k === 0 && !hitNow) for (let j = 1; j < 4; j++) { c.globalAlpha = 0.16; vbBall(c, px, py - j * 60 * fall, 78 * psc, prot, true); } c.globalAlpha = hitNow ? 1 - out * 0.6 : 1;
          c.save(); c.translate(px, py); c.rotate(prot); c.scale(psc * (1 + sqz * 0.3) * (1 - out * 0.4), psc * (1 - sqz * 0.3) * (1 - out * 0.4)); c.lineJoin = 'round';
          if (k === 0) vbBall(c, 0, 0, 78, 0, true);
          else if (k === 1) { c.strokeStyle = '#d9dde8'; c.lineWidth = 9; c.beginPath(); c.moveTo(0, -60); for (let j = 1; j <= 7; j++) c.lineTo((j % 2 ? 26 : -26), -60 - j * 44); c.stroke(); c.fillStyle = '#e0142c'; c.strokeStyle = '#6e0a16'; c.lineWidth = 8; rr(c, -44, -66, 88, 50, 10); c.fillStyle = '#fff'; c.fill(); c.stroke(); c.fillStyle = '#e0142c'; c.beginPath(); c.arc(0, 14, 72, 0, TAU); c.fill(); c.stroke(); c.beginPath(); c.arc(-64, -6, 28, 0, TAU); c.fill(); c.stroke(); }
          else { c.fillStyle = hitNow ? '#ff8a7a' : '#ffd9a8'; c.strokeStyle = '#7a4a1c'; c.lineWidth = 7; const grab = hitNow ? 0 : Math.sin(t * 0.03) * 6; for (let j = 0; j < 4; j++) { rr(c, -52 + j * 27, 24 - Math.abs(j - 1.5) * 12 + grab, 24, 74, 12); c.fill(); c.stroke(); } rr(c, -56, -56, 112, 96, 30); c.fill(); c.stroke(); c.fillStyle = '#3a2a5a'; rr(c, -50, -110, 100, 62, 12); c.fill(); }
          c.restore(); c.globalAlpha = 1;
          vbPalm(c, cx - 64 * psc, hy, psc * 0.98, 1, BLUE); vbPalm(c, cx + 64 * psc, hy, psc * 0.98, -1, BLUE);
          if (hitNow) { const rp = seg(t, H, H + 450); if (rp < 1) { c.strokeStyle = `rgba(255,255,255,${1 - rp})`; c.lineWidth = 16 * (1 - rp) + 2; c.beginPath(); c.arc(cx, -20, 60 + rp * 260, 0, TAU); c.stroke(); for (let j = 0; j < 10; j++) { const a = hash(j, k + 50) * TAU, r = rp * (110 + hash(j, k + 51) * 190); c.fillStyle = k === 0 ? `rgba(223,246,255,${1 - rp})` : k === 1 ? `rgba(255,210,63,${1 - rp})` : `rgba(255,255,255,${1 - rp})`; c.beginPath(); if (k === 0) { c.moveTo(cx + Math.cos(a) * r, -20 + Math.sin(a) * r - 14); c.lineTo(cx + Math.cos(a) * r + 10, -20 + Math.sin(a) * r + 8); c.lineTo(cx + Math.cos(a) * r - 10, -20 + Math.sin(a) * r + 8); } else c.arc(cx + Math.cos(a) * r, -20 + Math.sin(a) * r, 8 * (1 - rp) + 3, 0, TAU); c.fill(); } }
            const fl = 1 - seg(t, H, H + 130); if (fl > 0) { c.fillStyle = `rgba(255,255,255,${0.8 * fl})`; c.fillRect(cx - PW, -VH * 1.3, PW * 2, VH * 2.6); } }
          nopeStamp(c, cx, -30, dir * -0.14, seg(t, H + 50, H + 210), psc * 0.98);
          // the attack's name up top, the count down below
          c.save(); c.translate(cx + 6, -400); rr(c, -PW * 0.36, -34, PW * 0.72, 68, 34); c.fillStyle = 'rgba(8,10,30,.72)'; c.fill(); label(c, NAME[k], 0, 3, { size: 44, font: FD, fill: hitNow ? 'rgba(255,255,255,.45)' : '#ffffff', weight: '400', w: PW * 0.6 }); if (hitNow) { c.strokeStyle = '#ff4d5e'; c.lineWidth = 7; c.lineCap = 'round'; const sp = seg(t, H + 50, H + 200); c.beginPath(); c.moveTo(-PW * 0.3, 4); c.lineTo(-PW * 0.3 + PW * 0.6 * sp, -2); c.stroke(); } c.restore();
          if (hitNow) label(c, '×' + (k + 2), cx - 6, 480, { size: 130 * back(seg(t, H, H + 220)), font: FD, fill: '#ffffff', stroke: '#0b1030', lw: 12, weight: '400', w: PW * 0.8 });
          c.restore(); c.strokeStyle = '#fff'; c.lineWidth = 9; c.stroke(); c.restore();
        }
        if (slam) { const sp = seg(t, 7500, 7680); c.save(); c.translate(0, -30); c.rotate(-0.07); const k2 = lerp(2.4, 1, eo(sp)); c.scale(k2, k2); c.globalAlpha = Math.min(1, sp * 2.5);
          const BWd = VW * 2 + 200; c.fillStyle = '#e0142c'; c.fillRect(-BWd / 2, -100, BWd, 200); c.fillStyle = '#fff'; c.fillRect(-BWd / 2, -100, BWd, 10); c.fillRect(-BWd / 2, 90, BWd, 10);
          label(c, 'NOPE  NOPE  NOPE  NOPE', 0, 8, { size: 130, font: FD, fill: '#ffffff', stroke: '#6e0a16', lw: 12, weight: '400', w: VW * 2 - 60 }); c.restore();
          const fl = 1 - seg(t, 7500, 7640); if (fl > 0) { c.fillStyle = `rgba(255,255,255,${0.7 * fl})`; c.fillRect(-VW - 100, -VH - 100, VW * 2 + 200, VH * 2 + 3000); } }
        c.restore();
        if (whip > 0) { c0.fillStyle = `rgba(255,255,255,${0.5 * whip})`; for (let k = 0; k < 26; k++) c0.fillRect(hash(k, 11) * s.W, 0, 3 + hash(k, 12) * 9, s.H); }
      } else {
        // ===== the big screen, from below
        vgrad(c0, s, ['#090a2a', '#2a1a5a', '#6a2a6a']);
        open(lerp(1, 1.05, seg(t, 8000, 10800)), Math.sin(t * 0.0006) * 0.012, 0, 0);
        for (const k of [-1, 1]) { c.save(); c.translate(k * (VW - 60), VH * 0.7); c.rotate(k * (-0.5 + Math.sin(t * 0.0016 + k) * 0.3)); const g = c.createLinearGradient(0, 0, 0, -1500); g.addColorStop(0, 'rgba(255,250,220,.34)'); g.addColorStop(1, 'rgba(255,250,220,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(-26, 0); c.lineTo(26, 0); c.lineTo(190, -1500); c.lineTo(-190, -1500); c.closePath(); c.fill(); c.restore(); }
        [[8730, -0.6, -470, '#ffd23f'], [9330, 0.62, -400, '#22e0ff'], [9930, -0.2, -520, '#ff5d8f']].forEach(([ft, fx, fy, col], k) => { const fp = seg(t, ft, ft + 1100); if (fp <= 0 || fp >= 1) return; for (let j = 0; j < 30; j++) { const a = j / 30 * TAU + k, r = eo(fp) * (150 + hash(j, k + 20) * 120); c.fillStyle = col; c.globalAlpha = 1 - fp; c.beginPath(); c.arc(fx * VW + Math.cos(a) * r, fy + Math.sin(a) * r + fp * fp * 90, 7 * (1 - fp) + 2, 0, TAU); c.fill(); } c.globalAlpha = 1; });
        vbBunting(c, -400, VW, t);
        const BW = Math.min(880, VW * 2 - 50), BH = 360, pop = elastic(seg(t, 8000, 8650)), flick = t < 8180 ? (hash(Math.floor(t / 40)) > 0.4 ? 1 : 0.25) : 1, cy = -150;
        c.strokeStyle = '#3a3f55'; c.lineWidth = 14; for (const k of [-1, 1]) { c.beginPath(); c.moveTo(k * BW * 0.34, cy - BH / 2); c.lineTo(k * BW * 0.3, -VH - 100); c.stroke(); }
        c.save(); c.translate(0, cy); c.scale(lerp(0.6, 1, pop), lerp(0.6, 1, pop));
        rr(c, -BW / 2 - 16, -BH / 2 - 16, BW + 32, BH + 32, 26); c.fillStyle = '#2a2f45'; c.fill(); c.lineWidth = 6; c.strokeStyle = '#555c7a'; c.stroke();
        rr(c, -BW / 2, -BH / 2, BW, BH, 14); c.fillStyle = '#05060f'; c.fill(); c.save(); c.clip(); c.globalAlpha = flick;
        const hg = c.createLinearGradient(0, -BH / 2, 0, BH / 2); hg.addColorStop(0, 'rgba(34,184,255,.34)'); hg.addColorStop(0.5, 'rgba(34,184,255,.08)'); hg.addColorStop(1, 'rgba(34,184,255,.3)'); c.fillStyle = hg; c.fillRect(-BW / 2, -BH / 2, BW, BH);
        c.fillStyle = '#ffd23f'; c.fillRect(-BW / 2, -BH / 2, BW, 70); label(c, 'BLOCK PARTY', 0, -BH / 2 + 38, { size: 54, font: FD, fill: '#1b1030', weight: '400', w: BW * 0.8 });
        c.save(); c.shadowColor = '#22e0ff'; c.shadowBlur = 40; label(c, d.name, 0, 14, { size: 190, font: FD, fill: '#ffffff', stroke: '#0a4f7a', lw: 8, w: BW * 0.86, weight: '400' }); c.restore();
        sweep(c, d.name, 0, 14, 190, FD, BW * 0.86, ((t - 8500) % 2300) / 1000, '400');
        c.fillStyle = '#0d1230'; c.fillRect(-BW / 2, BH / 2 - 64, BW, 64); const tick = 'NOPE  ·  NOTHING GETS THROUGH  ·  NOPE  ·  WHAT A BLOCK  ·  '; c.font = `700 40px ${FU}`; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = '#ffb400'; const tw = c.measureText(tick).width, off = (t * 0.16) % tw; for (let x = -BW / 2 - off; x < BW / 2; x += tw) c.fillText(tick, x, BH / 2 - 30);
        c.fillStyle = 'rgba(0,0,0,.22)'; for (let y = -BH / 2; y < BH / 2; y += 7) c.fillRect(-BW / 2, y, BW, 2);
        c.restore(); c.restore();
        for (let k = 0; k < 46; k++) { const ph = (t * (0.00018 + hash(k, 31) * 0.00016) + hash(k, 30)) % 1, x = (hash(k, 32) - 0.5) * VW * 2 + Math.sin(t * 0.002 + k) * 40; c.save(); c.translate(x, -VH * 0.9 + ph * VH * 1.9); c.rotate(t * 0.004 * (hash(k, 33) - 0.5) * 4 + k); c.fillStyle = ['#ff4d5e', '#ffd23f', '#22e0ff', '#2ee6c5', '#ff9d00', '#c77dff'][k % 6]; c.fillRect(-9, -5, 18, 10); c.restore(); }
        vbCrowd(c, 330, VW, t, 1);
        vbGuy(c, { x: 0, y: 470 - Math.abs(Math.sin(t * 0.009)) * 70, sc: 1.1, col: BLUE, aL: Math.PI * 0.82, aR: -Math.PI * 0.82, bend: 0, mood: 'happy' });
        c.restore();
      }
      const lastCut = shot ? CUTS[shot - 1] : -999, cf = 1 - seg(t, lastCut, lastCut + 90); if (cf > 0) { c0.fillStyle = `rgba(255,255,255,${0.75 * cf})`; c0.fillRect(0, 0, s.W, s.H); }
    },
  };

  // ---------- THE THIEF: down the rope, past the lasers, and away with the loot ----------
  const burglar = (c, x, y, sc, look, wink, card) => {
    c.save(); c.translate(x, y); c.scale(sc, sc); c.lineJoin = 'round';
    for (let k = 0; k < 4; k++) { c.fillStyle = k % 2 ? '#f2f2f2' : '#16161e'; c.fillRect(-44, 40 + k * 22, 88, 22); } c.lineWidth = 7; c.strokeStyle = '#0a0a10'; rr(c, -44, 40, 88, 88, 16); c.stroke();
    c.fillStyle = '#ffd9a8'; c.beginPath(); c.arc(0, 0, 56, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#16161e'; c.beginPath(); c.arc(0, -6, 57, Math.PI * 1.02, Math.PI * 1.98); c.closePath(); c.fill(); c.beginPath(); c.arc(0, -66, 12, 0, TAU); c.fill();
    rr(c, -58, -18, 116, 34, 15); c.fill();
    for (const ex of [-22, 22]) { if (wink && ex > 0) { c.strokeStyle = '#fff'; c.lineWidth = 5; c.beginPath(); c.arc(ex, -2, 9, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); } else { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(ex, -1, 11, 10, 0, 0, TAU); c.fill(); c.fillStyle = '#16161e'; c.beginPath(); c.arc(ex + look * 5, 0, 5, 0, TAU); c.fill(); } }
    c.strokeStyle = '#0a0a10'; c.lineWidth = 5; c.beginPath(); c.arc(0, 28, 12, 0.1 * Math.PI, 0.9 * Math.PI); c.stroke();
    if (card) { gameCard(c, 0, 150, 60, 'x2', 0, 0.1, '#ffb400'); }
    c.restore();
  };
  // A big gold coin, face-on at spin 0. Front: the thief's picture and name. Back: a 7.
  const lootCoin = (c, x, y, R, spin, d, t, shine) => {
    const cs = Math.cos(spin), sx = Math.max(0.05, Math.abs(cs));
    c.save(); c.translate(x, y);
    c.fillStyle = '#9a6a08'; c.beginPath(); c.ellipse(R * 0.05 * (1 - sx) * Math.sign(Math.sin(spin) || 1), 0, R * Math.max(sx, 0.09), R, 0, 0, TAU); c.fill();   // the edge, seen when it turns
    c.scale(sx, 1);
    const g = c.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R); g.addColorStop(0, '#fff6c2'); g.addColorStop(0.45, '#ffd23f'); g.addColorStop(1, '#d99a12');
    c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fillStyle = g; c.fill(); c.lineWidth = R * 0.035; c.strokeStyle = '#8a5a06'; c.stroke();
    c.beginPath(); c.arc(0, 0, R * 0.86, 0, TAU); c.lineWidth = R * 0.03; c.strokeStyle = '#b8800e'; c.stroke();
    c.fillStyle = '#b8800e'; for (let k = 0; k < 28; k++) { const a = k / 28 * TAU; c.beginPath(); c.arc(Math.cos(a) * R * 0.93, Math.sin(a) * R * 0.93, R * 0.018, 0, TAU); c.fill(); }
    if (cs >= 0) {
      label(c, '★ MOST WANTED ★', 0, -R * 0.68, { size: R * 0.105, font: FU, fill: '#8a5a06', w: R * 1.1 });
      c.beginPath(); c.arc(0, -R * 0.2, R * 0.38, 0, TAU); c.fillStyle = 'rgba(138,90,6,.22)'; c.fill(); c.lineWidth = R * 0.02; c.strokeStyle = '#b8800e'; c.stroke();
      c.font = `${R * 0.5}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#000'; c.fillText(d.emoji || '🦹', 0, -R * 0.18);
      // the name on a ribbon across the coin, so it reads from the back row
      c.fillStyle = '#4a0810'; c.beginPath(); c.moveTo(-R * 1.08, R * 0.3); c.lineTo(-R * 0.94, R * 0.5); c.lineTo(-R * 1.08, R * 0.7); c.lineTo(-R * 0.8, R * 0.7); c.lineTo(-R * 0.8, R * 0.3); c.closePath(); c.fill(); c.beginPath(); c.moveTo(R * 1.08, R * 0.3); c.lineTo(R * 0.94, R * 0.5); c.lineTo(R * 1.08, R * 0.7); c.lineTo(R * 0.8, R * 0.7); c.lineTo(R * 0.8, R * 0.3); c.closePath(); c.fill();
      rr(c, -R * 0.98, R * 0.24, R * 1.96, R * 0.42, R * 0.05); c.fillStyle = '#9a1428'; c.fill(); c.lineWidth = R * 0.02; c.strokeStyle = '#4a0810'; c.stroke();
      label(c, d.name, 0, R * 0.46, { size: R * 0.34, font: FD, fill: '#fff6c2', stroke: '#4a0810', lw: R * 0.03, w: R * 1.78, weight: '400' });
    } else label(c, '7', 0, R * 0.04, { size: R * 1.2, font: FD, fill: '#8a5a06', weight: '400', w: R });
    if (shine > 0 && shine < 1) { c.save(); c.beginPath(); c.arc(0, 0, R, 0, TAU); c.clip(); c.rotate(-0.5); const px = lerp(-R * 1.6, R * 1.6, shine); c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(px - R * 0.16, -R * 2, R * 0.32, R * 4); c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(px + R * 0.24, -R * 2, R * 0.08, R * 4); c.restore(); }
    c.restore();
  };
  const thief = {
    title: 'THE THIEF', sub: 'Took what was not theirs', icon: '🦹', reveal: 8200, thumb: 9400, dur: 10500,
    cues() {
      // Spy music in D minor at 125 bpm: a creeping bass line, finger snaps, a twangy low guitar, muted brass, bongos for the chase.
      const q = [], B = 240;   // one eighth note
      const bass = (t, m, v) => q.push([t, s => { s.pluck(N(m), 0, 0.24, v || 0.15, { rev: 0.1 }); s.tone(N(m), 0, 0.13, 'sine', 0.08); }]);
      const snap = t => q.push([t, s => { s.noise(0, 0.02, 0.17, 2600, 'bandpass', { q: 3, rev: 0.35, pan: 0.3 }); s.tone(1800, 0, 0.015, 'triangle', 0.05, 0, { pan: 0.3 }); }]);
      const hat = (t, v) => q.push([t, s => s.noise(0, 0.04, v || 0.03, 8000, 'highpass', { rev: 0.1, pan: -0.2 })]);
      // the guitar: a plucked low string that bends up into the note and shakes
      const twang = (t, m, len, v) => q.push([t, s => { s.pluck(N(m), 0, len, v || 0.12, { rev: 0.45, pan: -0.25 }); s.tone(N(m) * 0.972, 0, len, 'sawtooth', (v || 0.12) * 0.32, N(m), { cut: 1400, vib: [6.5, 24], a: 0.005, rev: 0.45, pan: -0.25 }); }]);
      const mute = (t, notes, len, v) => q.push([t, s => notes.forEach((m, i) => s.brass(N(m), 0, len || 0.09, v || 0.07, { bright: 3, pan: 0.15 + (i - 1.5) * 0.15, rev: 0.25 }))]);
      const bongo = (t, hi, v) => q.push([t, s => s.tone(hi ? 420 : 290, 0, 0.07, 'sine', v || 0.12, hi ? 300 : 200, { rev: 0.15, pan: hi ? 0.4 : -0.4 })]);
      const vibes = (t, m, v) => q.push([t, s => s.bell(N(m), 0, 1.0, v || 0.045, { rev: 0.6 })]);
      const bar = (t0, steps, v) => { [[0, 38], [3, 41], [4, 43], [6, 44], [7, 43]].forEach(([st, m]) => { if (st < steps) bass(t0 + st * B, m, v); }); for (let st = 0; st < steps; st++) { if (st === 2 || st === 6) snap(t0 + st * B); if (st % 2) hat(t0 + st * B); } };
      // ---- the museum: creeping
      q.push([0, s => s.pad([N(38), N(45)], 0, 4.1, 0.025, { cut: 380, a: 1.0, rel: 0.1 })]);
      bar(0, 8); bar(1920, 8); bar(3840, 2);
      [[960, 50, 0.5], [1440, 53, 0.2], [1680, 52, 0.2], [1920, 50, 0.4], [2400, 45, 0.9], [3360, 48, 0.2], [3600, 49, 0.2], [3840, 50, 0.3]].forEach(([t, m, len]) => twang(t, m, len));
      q.push([60, s => s.slide(2100, 2900, 0, 0.27, 0.025, { vib: [34, 18], pan: 0.2 })]); q.push([340, s => { s.tone(420, 0, 0.07, 'sine', 0.09, 900); s.noise(0.01, 0.03, 0.05, 5000, 'highpass'); }]); q.push([600, s => s.whoosh(0, 0.2, 0.07, 500, 1700, { peak: 0.85 })]);   // the cutter, the pane, the rope
      mute(1680, [65, 69, 71, 76]); mute(3120, [65, 69, 71, 76]);
      [1150, 2650].forEach(t => q.push([t, s => s.tone(110, 0, 0.3, 'sawtooth', 0.025, 95, { cut: 500, vib: [14, 40] })]));   // the rope creaks
      q.push([3400, s => { s.tone(300, 0, 0.14, 'sine', 0.08, 700); s.noise(0.02, 0.1, 0.05, 4000, 'highpass'); }]);   // the glass comes off
      [74, 77, 81, 85].forEach((m, i) => vibes(3700 + i * 55, m, 0.05));   // the prize
      q.push([4180, s => s.tone(1400, 0, 0.06, 'sine', 0.09, 700)]);   // one drop of sweat
      // ---- caught: the band hits a wrong chord and the alarm goes
      q.push([4200, s => { [[38, 0.12], [44, 0.1], [51, 0.1], [57, 0.09], [62, 0.09]].forEach(([m, v], i) => s.brass(N(m), 0, 0.45, v, { bright: 6, pan: (i - 2) * 0.25 })); s.cym(0, 0.8, 0.07); s.kick(0, 0.5, { f: 110, f2: 40, dur: 0.2 }); }]);
      for (let k = 0; k < 2; k++) q.push([4250 + k * 250, s => { s.tone(k % 2 ? 620 : 830, 0, 0.22, 'sine', 0.035, 0, { sus: true, rel: 0.02, rev: 0.5 }); for (let j = 0; j < 4; j++) s.bell(1900, j * 0.06, 0.08, 0.02, { pan: k % 2 ? 0.6 : -0.6, rev: 0.2 }); }]);
      q.push([4300, s => { s.slide(300, 2200, 0, 0.4, 0.08); s.whoosh(0, 0.45, 0.2, 500, 6000, { peak: 0.9 }); }]);
      // ---- the rooftops: double time. Bongos, the bass running up by half-steps, brass on the beat, the guitar hammering one note.
      for (let k = 0; k < 8; k++) { const t = 4700 + k * 125; bongo(t, k % 2 === 0, k % 4 === 0 ? 0.16 : 0.1); bongo(t + 62, k % 2 === 1, 0.06); bass(t, 38 + k, 0.13); twang(t, 62, 0.1, 0.05); }
      mute(4700, [62, 65, 69], 0.12, 0.09); mute(5200, [63, 66, 70], 0.12, 0.09);
      q.push([5120, s => { s.slide(320, 900, 0, 0.3, 0.05); s.whoosh(0, 0.35, 0.12, 600, 2600, { peak: 0.5 }); }]);
      // ---- the hideout: cool again
      q.push([5700, s => s.slide(1100, 160, 0, 0.42, 0.06, { vib: [9, 24] })]);
      q.push([6130, s => { s.kick(0, 0.7, { f: 110, f2: 36, dur: 0.4 }); s.noise(0, 0.2, 0.2, 500, 'lowpass'); for (let i = 0; i < 6; i++) s.bell(N(92 + Math.floor(hash(i, 51) * 14)), 0.03 + hash(i, 52) * 0.4, 0.3, 0.03, { pan: hash(i, 53) * 2 - 1 }); }]);
      bar(6240, 5, 0.12); twang(6480, 50, 0.3, 0.09); twang(6960, 53, 0.2, 0.09);
      for (let k = 0; k < 5; k++) q.push([6470 + k * 105, s => s.noise(0, 0.02, 0.04, 3000, 'bandpass', { q: 3 })]);   // working at the knot
      q.push([7000, s => { s.tone(260, 0, 0.12, 'sine', 0.12, 780); s.noise(0.01, 0.06, 0.08, 5000, 'highpass'); s.pad([N(50), N(57), N(62), N(65)], 0, 1.3, 0.04, { cut: 700, cut2: 3200, a: 1.0, rel: 0.1, rev: 0.6 }); }]);
      [62, 65, 69, 73].forEach((m, i) => vibes(7000 + i * 70, m, 0.05));
      // the coin comes up: the guitar climbs by half-steps with it
      [50, 51, 52, 53, 54, 55, 56].forEach((m, k) => twang(7400 + k * 110, m, 0.14, 0.08 + k * 0.006)); bass(7400, 38, 0.12); bass(7880, 45, 0.12);
      for (let k = 0, t = 7400, gap = 60; t < 8180; k++, t += gap, gap *= 1.12) q.push([t, s => s.bell(N(86 + Math.min(12, k)), 0, 0.14, 0.03, { pan: k % 2 ? 0.5 : -0.5, rev: 0.5 })]);
      q.push([7400, s => s.whoosh(0, 0.8, 0.08, 600, 5000, { peak: 0.9, rev: 0.5 })]);
      // ---- the reveal: the big spy chord (minor with a major seventh and a ninth), the guitar shaking on the low D
      q.push([8200, s => { [[38, 0.13], [45, 0.11], [50, 0.11], [53, 0.1], [57, 0.1], [61, 0.09], [64, 0.08]].forEach(([m, v], i) => s.brass(N(m), 0, 1.5, v, { pan: (i - 3) * 0.2, bright: 6, vibDepth: 14 })); s.kick(0, 0.6, { f: 100, f2: 36, dur: 0.5 }); s.cym(0, 2.2, 0.1); s.bell(N(97), 0, 1.4, 0.06, { rev: 0.6 }); s.bell(N(100), 0.03, 1.4, 0.05, { rev: 0.6, pan: 0.4 }); }]);
      twang(8200, 38, 1.4, 0.16);
      for (let k = 0; k < 7; k++) q.push([8350 + k * 190 + hash(k, 71) * 60, s => s.bell(N(93 + Math.floor(hash(k, 72) * 12)), 0, 0.2, 0.022, { pan: hash(k, 73) * 2 - 1, rev: 0.5 })]);   // loose change
      // and the creeping line again underneath, as if nothing happened
      bass(8640, 38); snap(9120); bass(9360, 41); mute(9360, [65, 69, 73, 76]); bass(9600, 43); snap(9600); hat(8880); hat(9360);
      twang(8880, 50, 0.3, 0.09); twang(9120, 53, 0.2, 0.09); twang(9240, 52, 0.2, 0.09);
      q.push([9150, s => s.bell(N(100), 0, 0.8, 0.07)]);   // the wink
      q.push([9900, s => { s.pluck(N(38), 0, 1.0, 0.16, { rev: 0.3 }); s.tone(N(62), 0, 0.5, 'sawtooth', 0.04, N(50), { cut: 1400, vib: [7, 26], rev: 0.5, pan: -0.25 }); s.cym(0, 1.2, 0.06); }]); mute(9900, [50, 57, 61, 65, 69], 0.16, 0.09);
      return q;
    },
    draw(s, t, d) {
      const shot = t < 4700 ? 0 : t < 5700 ? 1 : 2, c0 = s.c;
      if (shot === 0) vgrad(c0, s, ['#060a1e', '#0f1a42', '#17275c']); else if (shot === 1) vgrad(c0, s, ['#070a22', '#151c4a', '#3a2a6a']); else vgrad(c0, s, ['#080c1e', '#111a3a', '#1a2550']);
      const c = begin(s), Z = Math.min(1, s.vw / 470); c.scale(Z, Z);
      const VW = s.vw / Z, VH = s.vh / Z;
      if (shot === 0 && t < 800) {
        // ===== looking straight up: a round skylight, the moon behind it, a piece of glass lifted out, and a face looking in
        const R = Math.min(300, VW * 0.62), CY = -120, all = () => c.fillRect(-VW - 60, -VH - 60, VW * 2 + 120, VH * 2 + 120);
        c.fillStyle = '#060a1e'; all(); c.strokeStyle = 'rgba(40,60,130,.35)'; c.lineWidth = 6; for (let k = -6; k <= 6; k++) { c.beginPath(); c.moveTo(k * 190, -VH - 60); c.lineTo(k * 190, VH + 60); c.moveTo(-VW - 60, CY + k * 190); c.lineTo(VW + 60, CY + k * 190); c.stroke(); }
        c.fillStyle = '#c9a227'; c.beginPath(); c.arc(0, CY, R + 30, 0, TAU); c.fill(); c.fillStyle = '#1d2b63'; c.beginPath(); c.arc(0, CY, R + 16, 0, TAU); c.fill();
        c.save(); c.beginPath(); c.arc(0, CY, R, 0, TAU); c.clip();
        const sg = c.createLinearGradient(0, CY - R, 0, CY + R); sg.addColorStop(0, '#16245c'); sg.addColorStop(1, '#3a4ea0'); c.fillStyle = sg; all();
        for (let i = 0; i < 18; i++) { c.fillStyle = `rgba(255,255,255,${0.3 + 0.5 * hash(i, 3)})`; c.beginPath(); c.arc((hash(i) - 0.5) * 2 * R, CY + (hash(i, 1) - 0.5) * 2 * R, 2.4, 0, TAU); c.fill(); }
        c.fillStyle = 'rgba(244,241,208,.16)'; c.beginPath(); c.arc(R * 0.34, CY + R * 0.3, R * 0.5, 0, TAU); c.fill(); c.fillStyle = '#f4f1d0'; c.beginPath(); c.arc(R * 0.34, CY + R * 0.3, R * 0.34, 0, TAU); c.fill();
        c.fillStyle = 'rgba(200,235,255,.16)'; all(); c.strokeStyle = '#1d2b63'; c.lineWidth = 12; c.beginPath(); c.moveTo(-R, CY); c.lineTo(R, CY); c.moveTo(0, CY - R); c.lineTo(0, CY + R); c.stroke();   // the glass and its bars
        const cut = seg(t, 60, 330), lift = eo(seg(t, 330, 560)), hr = R * 0.5;
        if (lift > 0) { c.fillStyle = '#3a4ea0'; c.beginPath(); c.arc(0, CY, hr, 0, TAU); c.fill(); }   // the hole
        c.save(); c.translate(lift * R * 0.95, -lift * R * 0.5); c.scale(1 - lift * 0.35, 1 - lift * 0.35); c.strokeStyle = '#eaf6ff'; c.lineWidth = 5; c.beginPath(); c.arc(0, CY, hr, -Math.PI / 2, -Math.PI / 2 + TAU * cut); c.stroke();
        if (lift > 0) { c.fillStyle = 'rgba(200,235,255,.4)'; c.beginPath(); c.arc(0, CY, hr, 0, TAU); c.fill(); c.fillStyle = '#16161e'; c.beginPath(); c.arc(0, CY, 22, 0, TAU); c.fill(); } c.restore();
        if (cut > 0 && cut < 1) sparkle(c, Math.cos(-Math.PI / 2 + TAU * cut) * hr, CY + Math.sin(-Math.PI / 2 + TAU * cut) * hr, 26, t * 0.02, '#fff');
        const peek = back(seg(t, 440, 720)); if (peek > 0) { c.save(); c.translate(-hr * 0.1, CY - hr * 1.75 + peek * hr * 1.15); c.rotate(Math.PI); burglar(c, 0, 0, 1.5, Math.sin(t * 0.02), false, false); c.restore(); }   // upside-down, from where we are
        c.restore();
        const rp = seg(t, 600, 800); if (rp > 0) { c.strokeStyle = '#d9c9a0'; c.lineCap = 'round'; const ey = lerp(CY, VH + 120, rp * rp); c.lineWidth = 5 + rp * 14; c.beginPath(); c.moveTo(0, CY); c.lineTo(Math.sin(t * 0.03) * 10, ey); c.stroke(); c.fillStyle = '#d9c9a0'; c.beginPath(); c.arc(Math.sin(t * 0.03) * 10, ey, 12 + rp * 20, 0, TAU); c.fill(); }
      } else if (shot === 0) {
        // ===== the museum, cut six ways: down the rope past the lasers · his face between two beams · over the prize · hands on the glass · one drop of sweat · the alarm
        const G = 430, alarm = t >= 4200, took = t >= 3700;
        const STEP = [[800, -VH - 160], [1300, -360], [1800, -200], [2300, -90], [2800, 20]];
        let ty = STEP[4][1]; for (let i = 0; i < 4; i++) if (t >= STEP[i][0] && t < STEP[i + 1][0]) ty = lerp(STEP[i][1], STEP[i + 1][1], eio(seg(t, STEP[i][0], STEP[i][0] + 300))); if (t < 800) ty = STEP[0][1];
        const up = seg(t, 4300, 4700); ty = lerp(ty, -VH - 400, up * up);
        const tx = Math.sin(t * 0.0026) * 14 * (1 - up), look = t >= 2800 && t < 3400 ? (t < 3100 ? -1 : 1) : alarm ? 0 : Math.sin(t * 0.004);
        const m = t < 2300 ? 1 : t < 2800 ? 2 : t < 3400 ? 3 : t < 3900 ? 4 : t < 4200 ? 5 : 6, dropY = lerp(ty - 10, 300, Math.pow(seg(t, 3900, 4200), 2));
        const cam = m === 1 ? [lerp(1, 1.08, seg(t, 800, 2300)), 0, 0] : m === 2 ? [lerp(3.0, 3.3, seg(t, 2300, 2800)), tx, ty + 6] : m === 3 ? [lerp(1.45, 1.6, seg(t, 2800, 3400)), 0, 110] : m === 4 ? [lerp(2.1, 2.4, seg(t, 3400, 3900)), 0, 150] : m === 5 ? [3.1, tx - 66, dropY + 26] : [1, 0, 0];
        c.save(); c.scale(cam[0], cam[0]); c.translate(-cam[1], -cam[2]);
        c.fillStyle = '#0a1230'; c.fillRect(-VW - 60, G, VW * 2 + 120, 1400);
        for (const fx of [-330, 330]) { c.strokeStyle = '#c9a227'; c.lineWidth = 12; c.strokeRect(fx - 90, -330, 180, 230); c.fillStyle = '#1d2b63'; c.fillRect(fx - 84, -324, 168, 218); }
        c.fillStyle = '#8f98b3'; rr(c, -90, 280, 180, 150, 8); c.fill(); c.fillStyle = '#b9c1d9'; rr(c, -110, 262, 220, 28, 8); c.fill();
        if (!took) { const gl = c.createRadialGradient(0, 190, 10, 0, 190, 200); gl.addColorStop(0, 'rgba(255,210,63,.55)'); gl.addColorStop(1, 'rgba(255,210,63,0)'); c.fillStyle = gl; c.fillRect(-220, -30, 440, 440); gameCard(c, 0, 196 + Math.sin(t * 0.003) * 6, 78, 'x2', 0, Math.sin(t * 0.002) * 0.06, '#ffb400'); }
        const lid = seg(t, 3400, 3700) - seg(t, 4300, 4500);
        c.save(); c.translate(-88, 262); c.rotate(-lid * 0.9); c.strokeStyle = 'rgba(200,235,255,.8)'; c.fillStyle = 'rgba(200,235,255,.14)'; c.lineWidth = 5; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -80); c.arc(88, -80, 88, Math.PI, 0); c.lineTo(176, 0); c.closePath(); c.fill(); c.stroke(); c.restore();
        [[-260, -180], [-90, 60], [40, -230], [150, 110], [350, 300]].forEach(([y1, y2], i) => { const w = Math.sin(t * 0.0016 + i * 2) * (alarm ? 60 : 26), hot = alarm || (i === 4 && t >= 4180); c.strokeStyle = hot ? 'rgba(255,90,90,.35)' : 'rgba(255,40,40,.22)'; c.lineWidth = hot ? 18 : 12; c.beginPath(); c.moveTo(-VW - 60, y1 + w); c.lineTo(VW + 60, y2 - w); c.stroke(); c.strokeStyle = hot ? '#ffd0d0' : '#ff3b3b'; c.lineWidth = 3.5; c.stroke(); });
        c.strokeStyle = '#d9c9a0'; c.lineWidth = 6; c.beginPath(); c.moveTo(0, -VH - 80); c.lineTo(tx, ty - 60); c.stroke();
        if (t >= 3400 && !alarm) { c.strokeStyle = '#16161e'; c.lineWidth = 14; c.lineCap = 'round'; const r = seg(t, 3400, 3650) - seg(t, 3700, 3900); for (const k of [-1, 1]) { c.beginPath(); c.moveTo(tx + k * 40, ty + 60); c.lineTo(tx + k * 26, ty + 70 + r * 90); c.stroke(); } }
        burglar(c, tx, ty, 1 + up * 0.25, look, false, took);
        if (alarm && t < 4450) label(c, '!', tx + 86, ty - 70, { size: 90, font: FD, fill: '#ff3b3b', stroke: '#2a0606', lw: 8, weight: '400' });
        if (t >= 3900 && t < 4200) { const dx = tx - 74; c.fillStyle = '#7fd8ff'; c.strokeStyle = '#2a8fc0'; c.lineWidth = 2; c.beginPath(); c.moveTo(dx, dropY - 30); c.bezierCurveTo(dx + 4, dropY - 14, dx + 15, dropY - 6, dx + 15, dropY + 4); c.arc(dx, dropY + 4, 15, 0, Math.PI); c.bezierCurveTo(dx - 15, dropY - 6, dx - 4, dropY - 14, dx, dropY - 30); c.closePath(); c.fill(); c.stroke(); c.fillStyle = 'rgba(255,255,255,.8)'; c.beginPath(); c.ellipse(dx - 5, dropY + 1, 3.5, 6, 0.4, 0, TAU); c.fill(); }
        if (alarm) { c.fillStyle = `rgba(255,30,30,${0.22 * Math.abs(Math.sin((t - 4200) * 0.012))})`; c.fillRect(-VW - 60, -VH - 60, VW * 2 + 120, VH * 2 + 120);
          c.save(); c.translate(-VW + 90, -VH * 0.62); c.fillStyle = '#ff3b3b'; c.beginPath(); c.arc(0, 0, 34, Math.PI, 0); c.fill(); c.fillRect(-42, 0, 84, 14); c.rotate(t * 0.01); c.fillStyle = 'rgba(255,80,80,.3)'; c.beginPath(); c.moveTo(0, 0); c.lineTo(520, -90); c.lineTo(520, 90); c.closePath(); c.fill(); c.restore(); }
        c.restore();
      } else if (shot === 1) {
        // ===== over the rooftops with the sack, a searchlight a step behind
        const p = seg(t, 4700, 5700), R = 150;
        c.fillStyle = '#f4f1d0'; c.beginPath(); c.arc(170, -330, 150, 0, TAU); c.fill(); c.fillStyle = 'rgba(244,241,208,.12)'; c.beginPath(); c.arc(170, -330, 230, 0, TAU); c.fill();
        for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(255,255,255,${0.2 + 0.5 * hash(i, 3)})`; c.beginPath(); c.arc((hash(i) - 0.5) * 2 * VW, -VH + hash(i, 1) * VH * 1.2, 2.2, 0, TAU); c.fill(); }
        const scroll = p * 520;   // the far skyline drifts past
        for (let i = -6; i < 16; i++) { const h = 120 + hash(i, 5) * 260; c.fillStyle = '#0c1233'; c.fillRect(i * 150 - scroll * 0.4, 380 - h, 140, h + 900); }
        const pol = Math.floor(t / 130) % 2; c.fillStyle = pol ? 'rgba(255,40,60,.16)' : 'rgba(60,110,255,.16)'; c.fillRect(-VW - 60, 200, VW * 2 + 120, VH);
        // two rooftops with a gap between them
        const RY = 250, gapA = -40, gapB = 130; c.fillStyle = '#05081c'; c.fillRect(-VW - 60, RY, VW + 60 + gapA, 1400); c.fillRect(gapB, RY + 40, VW + 60, 1400); c.fillStyle = '#141c4a'; c.fillRect(-VW - 60, RY, VW + 60 + gapA, 12); c.fillRect(gapB, RY + 40, VW + 60, 12);
        c.fillStyle = '#05081c'; c.fillRect(-VW * 0.7, RY - 90, 60, 90); c.fillRect(VW * 0.55, RY - 60, 90, 100);
        c.save(); c.translate(lerp(-VW - 300, VW * 0.4, p), RY + 600); c.rotate(-0.25 + Math.sin(t * 0.004) * 0.1); const lg = c.createLinearGradient(0, 0, 0, -1500); lg.addColorStop(0, 'rgba(255,250,210,.4)'); lg.addColorStop(1, 'rgba(255,250,210,0)'); c.fillStyle = lg; c.beginPath(); c.moveTo(-30, 0); c.lineTo(30, 0); c.lineTo(230, -1500); c.lineTo(-230, -1500); c.closePath(); c.fill(); c.restore();
        const x = lerp(-VW - 80, VW + 120, p), jp = seg(t, 5120, 5420), air = Math.sin(jp * Math.PI), gy = x < gapB ? RY : RY + 40, y = gy - 196 - air * 170 - (jp > 0 && jp < 1 ? 0 : Math.abs(Math.sin(t * 0.03)) * 16), run = t * 0.03;
        c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 5; c.lineCap = 'round'; for (let k = 0; k < 5; k++) { c.beginPath(); c.moveTo(x - 90 - k * 26, y + 20 + k * 30); c.lineTo(x - 220 - k * 40, y + 20 + k * 30); c.stroke(); }
        c.strokeStyle = '#16161e'; c.lineWidth = 18; c.beginPath(); for (const ph of [0, Math.PI]) { const a = jp > 0 && jp < 1 ? (ph ? -0.9 : 0.9) : Math.sin(run + ph) * 0.9; c.moveTo(x, y + 124); c.lineTo(x + Math.sin(a) * 50, y + 124 + Math.cos(a) * 40); c.lineTo(x + Math.sin(a) * 50 - 14 + Math.sin(a - 0.8) * 30, y + 196 - Math.max(0, -Math.sin(run + ph)) * 26); } c.stroke();
        c.save(); c.translate(x - 62, y + 40 + Math.sin(run * 2) * 6); c.fillStyle = '#c9a66b'; c.strokeStyle = '#5a4020'; c.lineWidth = 7; c.beginPath(); c.arc(0, 10, 62, 0, TAU); c.fill(); c.stroke(); c.beginPath(); c.moveTo(-16, -48); c.lineTo(-26, -78); c.lineTo(0, -66); c.lineTo(26, -78); c.lineTo(16, -48); c.closePath(); c.fill(); c.stroke(); label(c, '$', 0, 14, { size: 60, font: FD, fill: '#5a4020', weight: '400' }); c.restore();
        burglar(c, x, y, 1, 1, false, false);
      } else {
        // ===== the hideout: the sack comes down, the knot comes off, and out comes one enormous coin
        const G = 470, SW = Math.min(520, VW * 2 - 220), SY = 250, on = t >= 8200;
        c.fillStyle = '#0a0f26'; c.fillRect(-VW - 60, G, VW * 2 + 120, 1400);
        const lamp = c.createLinearGradient(0, -VH, 0, G); lamp.addColorStop(0, 'rgba(255,236,170,.26)'); lamp.addColorStop(1, 'rgba(255,236,170,.03)'); c.fillStyle = lamp; c.beginPath(); c.moveTo(-40, -VH - 60); c.lineTo(40, -VH - 60); c.lineTo(SW * 0.95, G); c.lineTo(-SW * 0.95, G); c.closePath(); c.fill();
        c.fillStyle = 'rgba(255,236,170,.1)'; c.beginPath(); c.ellipse(0, G + 6, SW * 0.95, 40, 0, 0, TAU); c.fill();
        const dp = seg(t, 5700, 6130), bounce = t >= 6130 && t < 6450 ? Math.sin(seg(t, 6130, 6450) * Math.PI * 2) * 14 * (1 - seg(t, 6130, 6450)) : 0, sy = lerp(-VH - 500, SY, dp * dp) - bounce;
        const open = eo(seg(t, 7000, 7400)), glow = seg(t, 7000, 7500), RF = Math.min(270, VW - 70), cp = seg(t, 7400, 8200), work = t >= 6400 && t < 7000;
        // light pouring out of the sack once it is open
        if (glow > 0) { rays(c, 0, sy - 190, 1300, 14, t * 0.0005, '#ffd23f', 0.2 * glow); const bg = c.createLinearGradient(0, sy - 190, 0, sy - 1100); bg.addColorStop(0, `rgba(255,220,110,${0.5 * glow})`); bg.addColorStop(1, 'rgba(255,220,110,0)'); c.fillStyle = bg; c.beginPath(); c.moveTo(-90 * open, sy - 190); c.lineTo(90 * open, sy - 190); c.lineTo(260, sy - 1100); c.lineTo(-260, sy - 1100); c.closePath(); c.fill(); }
        // the thief: drops in beside it, works the knot loose, then celebrates
        const tdp = seg(t, 6000, 6320), thx = SW / 2 + 74, hopT = on ? Math.abs(Math.sin((t - 8200) * 0.009)) * 46 : 0, thy = lerp(-VH - 300, G - 128, tdp * tdp) - hopT;
        if (work) { c.strokeStyle = '#16161e'; c.lineWidth = 15; c.lineCap = 'round'; for (const k of [-1, 1]) { c.beginPath(); c.moveTo(thx - 30, thy + 64 + k * 8); c.quadraticCurveTo(thx - 120, thy - 40 + k * 30, 18 * k + Math.sin(t * 0.045 + k) * 12, sy - 232 + Math.cos(t * 0.045) * 8); c.stroke(); } }
        burglar(c, thx, thy, 1, on ? -0.6 : -1, t >= 9150 && t < 9800, false);
        // the sack
        c.save(); c.translate(0, sy); c.lineJoin = 'round'; c.fillStyle = '#c9a66b'; c.strokeStyle = '#5a4020'; c.lineWidth = 11;
        if (open > 0) { c.fillStyle = '#3a2810'; c.beginPath(); c.ellipse(0, -198, 78 + 44 * open, 14 + 22 * open, 0, 0, TAU); c.fill(); c.fillStyle = `rgba(255,220,110,${0.85 * glow})`; c.beginPath(); c.ellipse(0, -194, 60 + 40 * open, 8 + 16 * open, 0, 0, TAU); c.fill(); c.fillStyle = '#c9a66b'; }
        c.beginPath(); c.moveTo(-70 - 50 * open, -205); c.bezierCurveTo(-SW * 0.62, -120, -SW * 0.6, 235, 0, 225); c.bezierCurveTo(SW * 0.6, 235, SW * 0.62, -120, 70 + 50 * open, -205); c.quadraticCurveTo(0, -205 + 46 * open, -70 - 50 * open, -205); c.closePath(); c.fill(); c.stroke();
        if (open < 1) { c.save(); c.globalAlpha = 1 - open; c.beginPath(); c.moveTo(-70, -205); c.lineTo(-96, -252); c.lineTo(-30, -230); c.lineTo(0, -258); c.lineTo(30, -230); c.lineTo(96, -252); c.lineTo(70, -205); c.closePath(); c.fill(); c.stroke(); c.restore(); }
        c.fillStyle = 'rgba(0,0,0,.08)'; c.beginPath(); c.ellipse(SW * 0.2, 40, SW * 0.15, 150, 0.2, 0, TAU); c.fill(); label(c, '$', -SW * 0.06, 40, { size: 190, font: FD, fill: 'rgba(58,40,16,.5)', weight: '400' });
        const kp = seg(t, 7000, 7500);   // the cord: wiggles while it is worked on, then flies off
        if (kp < 1) { c.save(); c.translate(-kp * 420, -205 - Math.sin(kp * Math.PI) * 260 + kp * kp * 500); c.rotate(-kp * 5 + (work ? Math.sin(t * 0.045) * 0.12 : 0)); c.strokeStyle = '#8a6a35'; c.lineWidth = 13; c.lineCap = 'round'; c.beginPath(); c.moveTo(-76, 0); c.lineTo(76, 0); c.stroke(); c.lineWidth = 9; c.beginPath(); c.moveTo(-10, 0); c.quadraticCurveTo(-50, 40, -34, 70); c.moveTo(10, 0); c.quadraticCurveTo(50, 40, 30, 74); c.stroke(); c.restore(); }
        c.restore();
        // loose change jumping out
        if (t >= 7300) for (let k = 0; k < 16; k++) { const per = 1500 + hash(k, 81) * 700, ph = ((t - 7300 + hash(k, 82) * per) % per) / per, vx = (hash(k, 83) - 0.5) * 760, x = vx * ph, y = sy - 200 - 900 * ph + 1500 * ph * ph; if (y > G + 10) continue; c.save(); c.translate(x, y); c.scale(Math.max(0.15, Math.abs(Math.cos(t * 0.012 + k))), 1); c.fillStyle = '#ffd23f'; c.strokeStyle = '#8a5a06'; c.lineWidth = 4; c.beginPath(); c.arc(0, 0, 17, 0, TAU); c.fill(); c.stroke(); c.restore(); }
        // the coin
        if (cp > 0) { const e = eo(cp), cy = lerp(sy - 190, -230, e) + (on ? Math.sin(t * 0.003) * 8 : 0), R = lerp(50, RF, e), spin = (1 - eo(cp)) * TAU * 3.5;
          if (on) { rays(c, 0, cy, 1500, 16, -t * 0.0004, '#fff2a0', 0.14 * seg(t, 8200, 8700)); const rp = seg(t, 8200, 8900); if (rp < 1) { c.strokeStyle = `rgba(255,236,150,${1 - rp})`; c.lineWidth = 22 * (1 - rp); c.beginPath(); c.arc(0, cy, RF + rp * 520, 0, TAU); c.stroke(); } }
          lootCoin(c, 0, cy, R, spin, d, t, on ? ((t - 8300) % 2600) / 900 : 0);
          if (on) for (let k = 0; k < 9; k++) sparkle(c, Math.cos(k * 0.7 + t * 0.0004) * RF * 1.12, cy + Math.sin(k * 0.7 + t * 0.0004) * RF * 1.12, 16 + 14 * Math.sin(t * 0.006 + k * 2), t * 0.002 + k, '#fff6c2'); }
        const fl = on ? 1 - seg(t, 8200, 8420) : 0; if (fl > 0) { c.fillStyle = `rgba(255,246,200,${0.7 * fl})`; c.fillRect(-VW - 60, -VH - 60, VW * 2 + 120, VH * 2 + 120); }
      }
      c.restore();
      for (const ct of [4700, 5700]) { const cf = 1 - seg(t, ct, ct + 100); if (t >= ct && cf > 0) { c0.fillStyle = `rgba(0,0,0,${0.9 * cf})`; c0.fillRect(0, 0, s.W, s.H); } }
      for (const ct of [800, 2300, 2800, 3400, 3900]) { const cf = 1 - seg(t, ct, ct + 60); if (t >= ct && cf > 0) { c0.fillStyle = `rgba(0,0,0,${0.7 * cf})`; c0.fillRect(0, 0, s.W, s.H); } }
    },
  };

  const SCENES = { gambler, nerd, luckiest, unluckiest, champion, comeback, sniper, kingslayer, mastermind, wall: wallAward, thief };

  // ---------- stage + sound + player ----------
  function stage(cv) {
    // cv._fixed lets an off-screen canvas be drawn at a set size (used for the credits thumbnails)
    const dpr = cv._fixed ? (cv._fixed.dpr || 1) : Math.min(window.devicePixelRatio || 1, 2), r = cv._fixed || cv.getBoundingClientRect();
    const W = Math.max(1, r.width), H = Math.max(1, r.height);
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Design space is ~1000 units on the short side; on wide screens leave room for the title and controls.
    // The origin sits a little above centre, and vh is the taller half, so fills always cover the screen.
    const u = Math.min(W / 1000, H / 1240);
    return { c, W, H, u, vw: W / u / 2, vh: H / u * 0.53 };
  }
  // ---------- sound design ----------
  // A small synth: every sound is built from oscillators and filtered noise, sent through a
  // shared compressor and a generated-impulse reverb. No audio files.
  const N = m => 440 * Math.pow(2, (m - 69) / 12);   // MIDI note -> Hz
  const ENG = new WeakMap();
  function engineFor(ac) {
    let e = ENG.get(ac); if (e) return e;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 18; comp.ratio.value = 3.5; comp.attack.value = 0.006; comp.release.value = 0.25;
    const master = ac.createGain(); master.gain.value = 2.1;
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -4; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.09;
    const trim = ac.createGain(); trim.gain.value = 0.86;
    comp.connect(master); master.connect(lim); lim.connect(trim); trim.connect(ac.destination);
    const len = Math.floor(ac.sampleRate * 2.8), imp = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const dd = imp.getChannelData(ch); for (let i = 0; i < len; i++) { const x = i / len; dd[i] = (Math.random() * 2 - 1) * Math.pow(1 - x, 2.6) * (i < 400 ? i / 400 : 1); } }
    const conv = ac.createConvolver(); conv.buffer = imp;
    const wet = ac.createGain(); wet.gain.value = 0.55; conv.connect(wet); wet.connect(comp);
    const nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    e = { comp, conv, nb, master }; ENG.set(ac, e); return e;
  }
  // Spoken lines. Each is a short MP3 kept here as base64: an open neural voice (Kokoro, Apache-2.0) rendered once, slowed and lowered a little.
  // Nothing is fetched and nothing depends on the voices a phone happens to have, so every player hears the same thing.
  const VOICE = {
    mastermind: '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qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//N0xOohfAnYFnmGbaqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//N0xGQAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//N0xGQAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//N0xGQAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//N0xGQAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//N0xGQAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//N0xGQAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//N0xGQAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//N0xGQAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//N0xGQAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//N0xGQAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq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qampKWg+x2m5vt+k1S2sdPPYrvw5y0ItGJy1DqXTD4NJAUJQXoX41J9/9e7kMH3KgGMf/b+wCPGKSxjtHOUwiYjurkZmexew8SBzM6pGnwidNgFLi08pTDaTAJPYqj/RGsENT09TZOjECDSnDYpFFBADMsdLotTXAoUut5BkifCiLVkZ1zFhMsdie/ev//N0xLUh+lpURNqLYJxHtFUiuVyCfQWgXZTjDiJk8E8bqoIMXgNSdypE1hQbVtX/6V31RABAaOFWf/92agsIiAQGmWkxgBAoVJBVJVUlAi1MdV1SwGJrf8i7ZZrX/+4h2WMBGzREE5YpCHEwMfDFExgDSCL3vwHByeAvk47LYMce51ITaFGVrA2nDGrExWH6qxxjnmpZG9CWhYbVInDtuq2lmDYNAW4g//N0xMgfwbJMBNPKnMQBIk5onu/64nj672FjpVaiNuJuflco405lH3cnMPQyUAY06TWA0nYFGXWxlzIx/H+vo/7/+pUQNG4yiMcJKjivDlrjIIzCCgCXAzR71qpCMHUqfUsBghVDGTyWRKzdyb1yoo2X0J+9JScLOh0jEtq1DXAtxopKQ0UmoRNVahAzSyG2CosFwffXH/1x12zEiELxVys/Fw1zV3FD//N0xOQf0dZALNvQfFKAGFh7QbFs1jbhaQo5jw1wdERkDRKMeeRVt1VMUofste09mAMmg69NQoSQoUIlRia7rzj/fSpMQU1FqqqqE1ZhsbzGlSV6VBxsBtMmhpKlDVkT5ztNEoUpiJyQeZIn1ahKlcNZ6rhCAEdRWs9UKtgFEvjSYpwsGpsCqeb/KNaTLMyaykzOh5rKZGspa3PUBKcb+H9ClhhVLpe1//N0xP8mmfYkDNPQmCy5r+FKOs/2/pNS/yao2sPMp7GvY3twynDya/G7DL5yN6yq0OHsqAXtS41uZNYc2sOGsVYK+q2XwQMlApmwR+5huKwSdqqKwDD20fOQnztmo1rEakyHEVEIrmCuJ6s5msPxPHJWLpdOF7kfTm7l6e6uOUyE25H3rJUchQCGCgwjkerAwcdDVlBAnI/NZKhkasDBoZeTWxyNWUEC//N0xPgk7CoQDMJGuXI/ZQQJ0MjVrUP/a2ORqygo5H7LJUMmVrUP9WBg0cjJrJfyZQUdDJlls/NQwMGjkZf/5kyggQOGvMgs1UxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//N0xP8n4/WMIsMGnFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV',   // "Hold on a minute. It was all me."
  };
  const VBUF = new WeakMap();
  function prepVoices(ac) {   // decode once for each audio context; resolves when every line is ready (or has failed)
    if (!ac || !ac.decodeAudioData) return Promise.resolve(); let m = VBUF.get(ac); if (!m) VBUF.set(ac, m = {}); const all = [];
    for (const k of Object.keys(VOICE)) {
      if (m[k] && m[k].src === VOICE[k]) { all.push(m[k].ready); continue; }
      const e = m[k] = { src: VOICE[k], buf: null, bad: false };
      e.ready = new Promise(res => {
        const ok = b => { e.buf = b; if (e.wait) { const w = e.wait; e.wait = e.fail = null; w(); } res(); }, bad = () => { e.bad = true; if (e.fail) { const f = e.fail; e.wait = e.fail = null; f(); } res(); };
        try { const bin = atob(e.src), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const pr = ac.decodeAudioData(u.buffer, ok, bad); if (pr && pr.catch) pr.catch(bad); } catch (err) { bad(); }
      });
      all.push(e.ready);
    }
    return Promise.all(all);
  }
  function sound(ac, fixed) {
    const no = () => {};
    if (!ac) return { tone: no, noise: no, bell: no, pluck: no, brass: no, pad: no, kick: no, boom: no, cym: no, snare: no, whoosh: no, riser: no, slide: no, trem: no, vox: no, utter: no, clip: no, stop: no, at: no };
    const E = engineFor(ac);
    const out = ac.createGain(); out.connect(E.comp);
    const send = ac.createGain(); send.connect(E.conv);
    let origin = fixed == null ? null : fixed;
    const T = at => (origin == null ? ac.currentTime : origin) + Math.max(0, at);
    const guard = fn => function () { try { return fn.apply(null, arguments); } catch (e) {} };
    function route(node, o) {
      let n = node; const pan = o && o.pan || 0, rev = o && o.rev != null ? o.rev : 0.15;
      if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = cl(pan, -1, 1); n.connect(p); n = p; }
      n.connect(out);
      if (rev > 0) { const g = ac.createGain(); g.gain.value = rev; n.connect(g); g.connect(send); }
    }
    const hit = (g, t0, a, peak, dur) => { g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(peak, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(dur, a + 0.02)); };
    const hold = (g, t0, a, peak, dur, rel) => { g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(peak, t0 + a); g.gain.setValueAtTime(peak, t0 + Math.max(a, dur - rel)); g.gain.linearRampToValueAtTime(0.0001, t0 + dur); };
    const osc = (type, f, t0, dur, detune) => { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t0); if (detune) o.detune.value = detune; o.start(t0); o.stop(t0 + dur + 0.08); return o; };
    const vibrato = (o, t0, dur, rate, cents, delay) => { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = rate; lg.gain.setValueAtTime(0, t0); lg.gain.linearRampToValueAtTime(cents, t0 + (delay || 0.01)); l.connect(lg); lg.connect(o.detune); l.start(t0); l.stop(t0 + dur + 0.08); };
    let stopped = false; prepVoices(ac);
    const S = {
      // plain oscillator with a percussive envelope; f2 glides the pitch; o: {pan, rev, a, cut, vib:[rate, cents]}
      tone(f, at, dur, type, vol, f2, o) {
        o = o || {}; const t0 = T(at), os = osc(type || 'sine', f, t0, dur), g = ac.createGain();
        if (f2) os.frequency.exponentialRampToValueAtTime(Math.max(1, f2), t0 + dur);
        if (o.vib) vibrato(os, t0, dur, o.vib[0], o.vib[1]);
        if (o.sus) hold(g, t0, o.a || 0.02, vol == null ? 0.1 : vol, dur, o.rel || 0.1); else hit(g, t0, o.a || 0.008, vol == null ? 0.1 : vol, dur);
        let n = os; if (o.cut) { const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = o.cut; n.connect(lp); n = lp; }
        n.connect(g); route(g, o);
      },
      // filtered noise; o: {q, f2 (filter sweep), pan, rev, a, sus}
      noise(at, dur, vol, freq, type, o) {
        o = o || {}; const t0 = T(at), n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
        n.buffer = E.nb; n.loop = true; f.type = type || 'bandpass'; f.frequency.setValueAtTime(freq || 1000, t0); if (o.q) f.Q.value = o.q;
        if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t0 + dur);
        if (o.sus) hold(g, t0, o.a || 0.05, vol == null ? 0.1 : vol, dur, o.rel || 0.2); else hit(g, t0, o.a || 0.004, vol == null ? 0.1 : vol, dur);
        n.connect(f); f.connect(g); route(g, o); n.start(t0, Math.random() * 1.5); n.stop(t0 + dur + 0.08);
      },
      // struck metal: inharmonic partials that die at different rates
      bell(f, at, dur, vol, o) {
        o = o || {}; const t0 = T(at), bus = ac.createGain(); bus.gain.value = 1;
        [[1, 1], [2.0, 0.45], [2.76, 0.32], [5.4, 0.18], [8.93, 0.08]].forEach(([r, a], i) => {
          if (f * r > 16000) return; const os = osc('sine', f * r, t0, dur), g = ac.createGain(); hit(g, t0, 0.003, vol * a, dur / (1 + i * 0.55)); os.connect(g); g.connect(bus); });
        route(bus, Object.assign({ rev: 0.35 }, o));
      },
      // plucked string / mallet
      pluck(f, at, dur, vol, o) {
        o = o || {}; const t0 = T(at), bus = ac.createGain(), lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(Math.min(12000, f * 8), t0); lp.frequency.exponentialRampToValueAtTime(Math.max(300, f * 1.5), t0 + dur);
        [['triangle', 1, 1, 0], ['sine', 2, 0.35, 3], ['sine', 3, 0.12, -4]].forEach(([ty, r, a, det]) => { const os = osc(ty, f * r, t0, dur, det), g = ac.createGain(); hit(g, t0, 0.004, vol * a, dur / r); os.connect(g); g.connect(lp); });
        lp.connect(bus); route(bus, Object.assign({ rev: 0.3 }, o));
      },
      // brass: detuned saws through a filter that opens with the note; o.fall bends the pitch down at the end
      brass(f, at, dur, vol, o) {
        o = o || {}; const t0 = T(at), lp = ac.createBiquadFilter(), g = ac.createGain(); lp.type = 'lowpass'; lp.Q.value = 1.2;
        lp.frequency.setValueAtTime(f * 1.2, t0); lp.frequency.linearRampToValueAtTime(Math.min(9000, f * (o.bright || 6)), t0 + 0.07); lp.frequency.linearRampToValueAtTime(Math.min(7000, f * 3), t0 + dur);
        [-7, 0, 7].forEach((det, i) => { const os = osc(i === 1 ? 'square' : 'sawtooth', f, t0, dur, det); if (o.fall) { os.frequency.setValueAtTime(f, t0 + dur * 0.35); os.frequency.exponentialRampToValueAtTime(o.fall, t0 + dur); }
          vibrato(os, t0, dur, o.vibRate || 5.5, o.vibDepth || 9, 0.25); const og = ac.createGain(); og.gain.value = i === 1 ? 0.25 : 0.5; os.connect(og); og.connect(lp); });
        hold(g, t0, 0.035, vol, dur, Math.min(0.12, dur * 0.3)); lp.connect(g); route(g, Object.assign({ rev: 0.3 }, o));
      },
      // soft sustained chord: detuned saws, low-passed, slow attack
      pad(freqs, at, dur, vol, o) {
        o = o || {}; const t0 = T(at), lp = ac.createBiquadFilter(), g = ac.createGain(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(o.cut || 1200, t0); if (o.cut2) lp.frequency.linearRampToValueAtTime(o.cut2, t0 + dur);
        freqs.forEach(f => [-9, 8].forEach(det => { const os = osc('sawtooth', f, t0, dur, det), og = ac.createGain(); og.gain.value = 1 / Math.sqrt(freqs.length * 2); os.connect(og); og.connect(lp); }));
        hold(g, t0, o.a || dur * 0.35, vol, dur, o.rel || Math.min(1.2, dur * 0.3)); lp.connect(g); route(g, Object.assign({ rev: 0.4 }, o));
      },
      kick(at, vol, o) { o = o || {}; const d = o.dur || 0.24; S.tone(o.f || 150, at, d, 'sine', vol, o.f2 || 42, { pan: o.pan, rev: o.rev == null ? 0.08 : o.rev, a: 0.002 }); S.noise(at, 0.02, vol * 0.5, 2500, 'bandpass', { pan: o.pan, rev: 0 }); },
      boom(at, vol, dur) { S.tone(110, at, dur, 'sine', vol, 26, { rev: 0.3, a: 0.003 }); S.tone(55, at, dur * 0.8, 'triangle', vol * 0.5, 30, { rev: 0.2 }); S.noise(at, dur * 0.7, vol * 0.5, 320, 'lowpass', { rev: 0.5 }); S.noise(at, 0.09, vol * 0.5, 3500, 'highpass', { rev: 0.3 }); },
      cym(at, dur, vol, o) { S.noise(at, dur, vol, 7000, 'highpass', Object.assign({ rev: 0.4 }, o)); S.noise(at, dur * 0.5, vol * 0.6, 10500, 'bandpass', Object.assign({ q: 1.5, rev: 0.3 }, o)); },
      snare(at, vol, o) { S.noise(at, 0.11, vol, 1900, 'bandpass', Object.assign({ q: 0.8, rev: 0.2 }, o)); S.tone(190, at, 0.07, 'triangle', vol * 0.6, 150, o); },
      // air moving: noise whose filter sweeps, swelling to a peak (o.peak = where in the sound, 0..1)
      whoosh(at, dur, vol, f1, f2, o) {
        o = o || {}; const t0 = T(at), n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), pk = o.peak == null ? 0.7 : o.peak;
        n.buffer = E.nb; n.loop = true; f.type = 'bandpass'; f.Q.value = o.q || 1.4; f.frequency.setValueAtTime(f1, t0); f.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
        g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(vol, t0 + dur * pk); g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
        n.connect(f); f.connect(g); route(g, Object.assign({ rev: 0.3 }, o)); n.start(t0, Math.random() * 1.5); n.stop(t0 + dur + 0.08);
      },
      riser(at, dur, vol) { S.whoosh(at, dur, vol, 500, 9000, { peak: 0.95, rev: 0.25 }); const t0 = T(at), os = osc('sawtooth', 110, t0, dur), g = ac.createGain(), lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(300, t0); lp.frequency.exponentialRampToValueAtTime(5000, t0 + dur); os.frequency.exponentialRampToValueAtTime(880, t0 + dur); g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(vol * 0.45, t0 + dur * 0.95); g.gain.linearRampToValueAtTime(0.0001, t0 + dur); os.connect(lp); lp.connect(g); route(g, { rev: 0.2 }); },
      // slide whistle / voice-like glide
      slide(f1, f2, at, dur, vol, o) { o = o || {}; S.tone(f1, at, dur, 'sine', vol, f2, Object.assign({ sus: true, a: 0.03, rel: dur * 0.3, vib: o.vib || [7, 18] }, o)); S.tone(f1 * 2, at, dur, 'sine', vol * 0.18, f2 * 2, Object.assign({ sus: true, a: 0.03, rel: dur * 0.3 }, o)); },
      // bowed tremolo: a held string note chopped about ten times a second. o: {rate, depth, cut, a, rel, pan, rev}
      trem(f, at, dur, vol, o) {
        o = o || {}; const t0 = T(at), g = ac.createGain(), tg = ac.createGain(), lp = ac.createBiquadFilter(), dep = o.depth == null ? 0.6 : o.depth; lp.type = 'lowpass'; lp.frequency.value = o.cut || 2400;
        for (const det of [-7, 6]) osc('sawtooth', f, t0, dur, det).connect(lp);
        hold(g, t0, o.a || 0.08, vol == null ? 0.05 : vol, dur, o.rel || 0.2);
        const l = ac.createOscillator(), lg = ac.createGain(); l.type = 'triangle'; l.frequency.value = o.rate || 9.6; lg.gain.value = dep / 2; tg.gain.value = 1 - dep / 2; l.connect(lg); lg.connect(tg.gain); l.start(t0); l.stop(t0 + dur + 0.08);
        lp.connect(g); g.connect(tg); route(tg, Object.assign({ rev: 0.5 }, o));
      },
      // one sung or spoken vowel: a buzz through two formants. o: {fall, pan, rev}
      vox(f0, at, dur, vol, F1, F2, o) {
        o = o || {}; const t0 = T(at), os = osc('sawtooth', f0, t0, dur), g = ac.createGain(); os.frequency.linearRampToValueAtTime(f0 * (o.fall || 0.94), t0 + dur);
        for (const [F, q, gain] of [[F1, 5, 1], [F2, 8, 0.6], [2600, 6, 0.15]]) { const b = ac.createBiquadFilter(), gg = ac.createGain(); b.type = 'bandpass'; b.frequency.value = F; b.Q.value = q; gg.gain.value = gain; os.connect(b); b.connect(gg); gg.connect(g); }
        hold(g, t0, 0.03, vol == null ? 0.08 : vol, dur, Math.min(0.08, dur * 0.4)); route(g, o);
      },
      // A voice with no words in it, for when the device cannot speak the line. One unbroken sound: the mouth shape and the pitch slide
      // from each syllable into the next, and a consonant is the mouth half closing for a moment, so it reads as talking and not as notes.
      // syl: [[start s, vowel a|i|u|e|o|n, length s, consonant, pitch Hz], …]; o: {vol, breath, rev, pan}
      utter(at, syl, o) {
        o = o || {}; const t0 = T(at), V = { a: [730, 1150, 2500], i: [290, 2250, 3000], u: [320, 1250, 2300], e: [500, 1850, 2500], o: [520, 880, 2450], n: [260, 1300, 2300] };
        const CL = { '': [0.6, 0.03], m: [0.2, 0.055], n: [0.22, 0.05], w: [0.35, 0.055], y: [0.42, 0.045], d: [0.1, 0.04], b: [0.1, 0.045], z: [0.16, 0.055], t: [0.03, 0.055], k: [0.03, 0.055], ch: [0.03, 0.06], sh: [0.05, 0.07], s: [0.05, 0.07], h: [0.12, 0.05] };
        const lastS = syl[syl.length - 1], dur = lastS[0] + lastS[2] + 0.35, vol = o.vol == null ? 0.2 : o.vol;
        const o1 = osc('sawtooth', syl[0][4], t0, dur), o2 = osc('sawtooth', syl[0][4], t0, dur, 6), mix = ac.createGain(), tilt = ac.createBiquadFilter(), amp = ac.createGain(), nz = ac.createBufferSource(), ng = ac.createGain();
        mix.gain.value = 0.5; o1.connect(mix); o2.connect(mix); tilt.type = 'lowpass'; tilt.frequency.value = 1400; tilt.Q.value = 0.4; mix.connect(tilt);   // a soft voice, not a buzz
        nz.buffer = E.nb; nz.loop = true; nz.start(t0); nz.stop(t0 + dur + 0.08); ng.gain.value = o.breath == null ? 0.035 : o.breath; nz.connect(ng);   // breath through the same mouth
        vibrato(o1, t0, dur, 4.7, 8, 0.25); vibrato(o2, t0, dur, 4.7, 8, 0.25);
        const bank = [[4.5, 1], [8, 0.55], [7, 0.18]].map(([q, gn], k) => { const b = ac.createBiquadFilter(), g = ac.createGain(); b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(V[syl[0][1]][k], t0); g.gain.value = gn; tilt.connect(b); ng.connect(b); b.connect(g); g.connect(amp); return b; });
        const body = ac.createGain(); body.gain.value = 0.22; tilt.connect(body); body.connect(amp);   // a little of the chest under the vowels
        amp.gain.setValueAtTime(0.0001, t0);
        syl.forEach(([st, v, len, con, f0], i) => {
          const ts = t0 + st, C = CL[con] || CL[''], prev = syl[i - 1], fresh = !prev || st - (prev[0] + prev[2]) > 0.09, nx = syl[i + 1], lastOne = !nx || nx[0] - (st + len) > 0.09;
          if (!fresh) amp.gain.setTargetAtTime(vol * C[0], ts - C[1], 0.014);   // the mouth closes on the consonant…
          amp.gain.setTargetAtTime(vol * (v === 'n' ? 0.45 : 1), ts, fresh ? 0.04 : 0.028);   // …and opens on the vowel
          bank.forEach((b, k) => { if (fresh) b.frequency.setValueAtTime(V[v][k], Math.max(t0, ts - 0.05)); else b.frequency.setTargetAtTime(V[v][k], ts - 0.035, 0.032); });
          for (const os of [o1, o2]) { if (fresh) os.frequency.setValueAtTime(f0 * 1.04, Math.max(t0, ts - 0.05)); os.frequency.setTargetAtTime(f0, ts - 0.02, 0.05); if (lastOne) os.frequency.setTargetAtTime(f0 * 0.84, ts + len * 0.35, 0.14); }
          if (lastOne) amp.gain.setTargetAtTime(0.0001, ts + len, 0.075);   // the end of a phrase dies away
          const hiss = { t: [3600, 0.028, 0.1], k: [2200, 0.03, 0.1], ch: [3000, 0.06, 0.12], sh: [2800, 0.075, 0.1], s: [5200, 0.075, 0.09], h: [1500, 0.05, 0.06], z: [4500, 0.05, 0.045] }[con];
          if (hiss) S.noise(at + st - hiss[1] * 0.7, hiss[1], vol * hiss[2], hiss[0], 'bandpass', { q: 1.2, sus: true, a: 0.012, rel: hiss[1] * 0.5, rev: o.rev, pan: o.pan });
        });
        route(amp, o);
      },
      // play a stored spoken line (see VOICE); if it cannot be decoded here, run fallback(sound) instead
      clip(name, at, vol, fallback, o) {
        const e = (VBUF.get(ac) || {})[name], fb = () => { if (!stopped && fallback) { try { fallback(S); } catch (err) {} } };
        if (!e || e.bad || (fixed != null && !e.buf)) return fb();
        const go = late => { if (stopped) return; const src = ac.createBufferSource(), g = ac.createGain(); src.buffer = e.buf; g.gain.value = vol == null ? 1 : vol; src.connect(g); route(g, o || { rev: 0.3 }); src.start(late ? ac.currentTime : T(at)); };
        if (e.buf) go(false); else { e.wait = () => go(true); e.fail = fb; }   // still decoding: start the moment it is ready
      },
      at(sec) { origin = sec; },
      stop() { stopped = true; try { const t = ac.currentTime; out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0, t + 0.04); send.gain.setValueAtTime(0, t); setTimeout(() => { try { out.disconnect(); send.disconnect(); } catch (e) {} }, 120); } catch (e) {} },
    };
    for (const k of Object.keys(S)) if (k !== 'stop' && k !== 'at') S[k] = guard(S[k]);
    return S;
  }

  // ---------- end-credits music ----------
  // Three moods in 24 seconds: sneaky and teasing, then mock-menacing, then a silly happy ending
  // that signs off with "shave and a haircut, two bits". Loops while the credits are open.
  const CREDITS = (() => {
    const B = 0.46, at = (bar, beat) => (bar * 4 + beat) * B * 1000, BARS = 14;
    return {
      len: BARS * 4 * B * 1000,
      cues() {
        const q = [], add = (bar, beat, fn) => q.push([at(bar, beat), fn]);
        // ===== A. sneaky (D minor): tiptoe bass, finger snaps, a slithery tune, then the playground taunt =====
        for (let bar = 0; bar < 4; bar++) {
          const bass = bar === 3 ? [38, 45, 37, 36] : [38, 45, 38, 45];
          bass.forEach((m, i) => add(bar, i, s => { s.pluck(N(m), 0, 0.2, 0.16, { rev: 0.2 }); s.tone(N(m), 0, 0.12, 'sine', 0.1, null, { rev: 0.1 }); }));
          for (const beat of [1, 3]) add(bar, beat, s => s.noise(0, 0.035, 0.16, 3000, 'bandpass', { q: 3, pan: 0.3, rev: 0.35 }));
        }
        const sneak = [[74, null, 77, null, 76, null, 73, null], [74, null, 77, null, 81, 80, 79, 78], [77, null, 81, null, 80, null, 76, null]];
        sneak.forEach((notes, bar) => notes.forEach((m, i) => { if (m) add(bar, i / 2, s => s.pluck(N(m), 0, 0.16, 0.11, { pan: -0.25, rev: 0.3 })); }));
        add(1, 3.5, s => s.slide(N(84), N(93), 0, 0.2, 0.05, { vib: [14, 20], pan: 0.4, rev: 0.4 }));
        // "nyah nyah nyah-nyah nyah nyah" on a muted, wobbly trombone
        [[72, 0, 0.5], [72, 0.5, 0.5], [69, 1, 1], [74, 2, 0.5], [72, 2.5, 0.5], [69, 3, 1]].forEach(([m, beat, len]) => add(3, beat, s => s.brass(N(m - 12), 0, len * B * 0.9, 0.12, { bright: 3.2, vibDepth: 26, vibRate: 7, rev: 0.3, pan: 0.2 })));
        // ===== B. mock menace (still D minor): low stabs, timpani, a villain's theme, and a big scary run-up... =====
        const chords = [[38, 50, 57, 62], [38, 50, 57, 62], [34, 46, 53, 58], [33, 45, 52, 57]];
        for (let bar = 4; bar < 8; bar++) {
          const ch = chords[bar - 4];
          for (const beat of [0, 1.5, 2.5]) add(bar, beat, s => { ch.forEach((m, i) => s.brass(N(m), 0, 0.2, i ? 0.05 : 0.09, { bright: 4, pan: (i - 1.5) * 0.25, rev: 0.35 })); s.kick(0, 0.3, { f: N(ch[0]) * 2.4, f2: N(ch[0]), dur: 0.5, rev: 0.3 }); });
          for (const beat of [1, 3]) add(bar, beat, s => s.snare(0, 0.1, { pan: -0.1 }));
        }
        [[4, 0, 62, 2], [4, 2, 65, 1], [4, 3, 69, 1], [5, 0, 68, 1.5], [5, 1.5, 65, 0.5], [5, 2, 64, 2], [6, 0, 70, 2], [6, 2, 69, 1], [6, 3, 65, 1], [7, 0, 64, 1], [7, 1, 61, 1]]
          .forEach(([bar, beat, m, len]) => add(bar, beat, s => { s.brass(N(m), 0, len * B * 0.92, 0.11, { bright: 5, rev: 0.4 }); s.brass(N(m - 12), 0, len * B * 0.92, 0.07, { bright: 4, rev: 0.4, pan: -0.2 }); }));
        [69, 70, 71, 72, 73, 74, 75, 76].forEach((m, i) => add(7, 2 + i * 0.1875, s => { s.brass(N(m - 12), 0, 0.08, 0.06 + i * 0.008, { bright: 6 }); s.noise(0, 0.04, 0.04 + i * 0.012, 1900, 'bandpass', { q: 0.8 }); }));
        add(7, 2, s => s.riser(0, 1.5 * B, 0.13));
        // ...that turns out to be nothing: a beat of silence and a little "boing"
        add(7, 3.6, s => s.tone(N(57), 0, 0.16, 'sine', 0.12, N(69), { vib: [22, 40] }));
        // ===== C. the happy ending (D major): oom-pah, a bouncy tune with a whistle on top =====
        const oom = [[38, [62, 66, 69]], [43, [62, 67, 71]], [45, [61, 67, 69]]];
        for (let bar = 8; bar < 11; bar++) {
          const [root, tri] = oom[bar - 8];
          for (const beat of [0, 2]) add(bar, beat, s => { s.brass(N(beat ? root + 7 : root), 0, 0.22, 0.11, { bright: 3, rev: 0.2 }); s.kick(0, 0.2, { f: 110, f2: 44, dur: 0.14 }); });
          for (const beat of [1, 3]) add(bar, beat, s => { tri.forEach((m, i) => s.pluck(N(m), 0, 0.18, 0.1, { pan: (i - 1) * 0.4, rev: 0.25 })); s.noise(0, 0.03, 0.1, 6500, 'highpass', { rev: 0.1 }); });
        }
        [[74, 78, 81, 78, 86, 81, 78, 81], [79, 83, 86, 83, 91, 86, 83, 86], [81, 85, 88, 85, 91, 88, 85, 79]]
          .forEach((notes, k) => notes.forEach((m, i) => add(8 + k, i / 2, s => { s.pluck(N(m), 0, 0.22, 0.13, { pan: 0.2, rev: 0.35 }); s.bell(N(m + 12), 0, 0.18, 0.03, { pan: 0.35, rev: 0.4 }); if (i % 2 === 0) s.tone(N(m + 12), 0, B * 0.9, 'sine', 0.055, null, { sus: true, a: 0.02, rel: 0.1, vib: [6, 14], pan: -0.3, rev: 0.4 }); })));
        // "shave and a haircut..." everyone in unison
        [[11, 0, 74, 1], [11, 1, 69, 0.5], [11, 1.5, 69, 0.5], [11, 2, 71, 1], [11, 3, 69, 1]].forEach(([bar, beat, m, len]) => add(bar, beat, s => { s.brass(N(m), 0, len * B * 0.8, 0.12, { bright: 6, rev: 0.3 }); s.brass(N(m - 12), 0, len * B * 0.8, 0.09, { bright: 4, pan: -0.2 }); s.pluck(N(m + 12), 0, 0.2, 0.08, { pan: 0.3 }); s.kick(0, 0.22, { f: 110, f2: 44, dur: 0.12 }); }));
        // "...two bits!"
        add(12, 1, s => { [45, 57, 61, 64, 67, 73].forEach((m, i) => s.brass(N(m), 0, B * 0.7, i ? 0.07 : 0.1, { bright: 7, pan: (i - 2.5) * 0.2 })); s.kick(0, 0.4, { f: 120, f2: 40, dur: 0.2 }); s.snare(0, 0.2); });
        add(12, 2, s => { [38, 50, 62, 66, 69, 74].forEach((m, i) => s.brass(N(m), 0, B * 2.2, i ? 0.08 : 0.11, { bright: 7.5, pan: (i - 2.5) * 0.2, rev: 0.45 })); s.boom(0, 0.35, 1.0); s.cym(0, 2.0, 0.14); s.bell(N(98), 0.02, 1.4, 0.06, { rev: 0.6 }); s.slide(N(74), N(98), 0.05, 0.3, 0.05, { vib: [16, 20], pan: 0.4, rev: 0.4 }); });
        return q;
      },
    };
  })();
  // Start the credits tune; it repeats until stopped. audio: () => AudioContext | null
  function music(audio) {
    const cues = CREDITS.cues(); let snd = null, timer = null, dead = false, muted = false;
    const go = () => {
      if (dead) return;
      if (snd) { snd.stop(); snd = null; }
      const ac = muted ? null : audio();
      if (ac) { const t0 = ac.currentTime + 0.1; snd = sound(ac, t0); for (const [ms, fn] of cues) { snd.at(t0 + ms / 1000); try { fn(snd); } catch (e) {} } }
      timer = setTimeout(go, CREDITS.len);
    };
    go();
    return { stop() { dead = true; clearTimeout(timer); if (snd) snd.stop(); }, setMuted(m) { muted = !!m; clearTimeout(timer); go(); } };
  }

  // Render a scene's whole soundtrack offline (used to measure levels; nothing is played).
  async function renderAudio(key, data, seconds) {
    const sr = 44100, oc = new OfflineAudioContext(2, Math.floor(sr * (seconds || 10)), sr); await prepVoices(oc); const s = sound(oc, 0);
    for (const [ms, fn] of (key === 'credits' ? CREDITS : SCENES[key]).cues(data)) { s.at(ms / 1000); try { fn(s); } catch (e) {} }
    return oc.startRendering();
  }

  // ---------- end credits: one picture of the whole night, ready to save or share ----------
  // opts: { awards: [{key, name, stat}], players: [{name, emoji, total}] (best first), sub, foot }
  async function poster(opts) {
    try { await Promise.all([document.fonts.load('400 40px Bangers'), document.fonts.load('700 40px Fredoka')]); } catch (e) {}
    const awards = opts.awards || [], players = opts.players || [];
    const W = 1080, pad = 48, gap = 26, cw = (W - pad * 2 - gap) / 2, th = Math.round(cw * 0.64), cardH = th + 156;
    const headH = 262, rows = Math.ceil(awards.length / 2), standY = headH + rows * (cardH + gap) + 20, rowH = 84;
    const H = standY + 86 + players.length * rowH + 110;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    const left = (text, x, y, o) => { c.save(); c.textAlign = 'left'; c.textBaseline = 'middle'; fit(c, text, o.w, o.size, o.font || FU, o.weight || '700'); c.fillStyle = o.fill || '#fff'; c.fillText(text, x, y); c.restore(); };
    // backdrop
    const bg = c.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#1b2a7a'); bg.addColorStop(0.25, '#0f1a4d'); bg.addColorStop(1, '#0a0f2c'); c.fillStyle = bg; c.fillRect(0, 0, W, H);
    rays(c, W / 2, 110, 1500, 22, 0.07, '#ffd23f', 0.05);
    for (let i = 0; i < 120; i++) { c.fillStyle = `rgba(255,255,255,${0.08 + 0.25 * hash(i, 3)})`; c.beginPath(); c.arc(hash(i) * W, hash(i, 1) * H, 1 + hash(i, 2) * 2.2, 0, TAU); c.fill(); }
    // header
    const gg = c.createLinearGradient(0, 30, 0, 140); gg.addColorStop(0, '#fff6b0'); gg.addColorStop(0.5, '#ffd23f'); gg.addColorStop(1, '#e08a00');
    label(c, 'FLIP 7', W / 2, 92, { size: 128, font: FD, weight: '400', fill: gg, stroke: '#3a1c00', lw: 14 });
    label(c, 'THE AWARDS', W / 2, 178, { size: 56, font: FD, weight: '400', fill: '#fff', stroke: '#0a0f2c', lw: 8 });
    if (opts.sub) label(c, opts.sub, W / 2, 228, { size: 27, font: FU, weight: '500', fill: '#aab6f0', w: W - 120 });
    // award cards, each with a still from its own reveal
    const ladder = players.map(p => ({ name: p.name }));
    cv._cards = [];
    awards.forEach((a, i) => {
      const sc = SCENES[a.key], x = pad + (i % 2) * (cw + gap), y = headH + Math.floor(i / 2) * (cardH + gap);
      cv._cards.push({ i, x: x / W, y: y / H, w: cw / W, h: cardH / H });
      c.save(); c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 24; c.shadowOffsetY = 8; rr(c, x, y, cw, cardH, 26); c.fillStyle = '#17245c'; c.fill(); c.restore();
      const tmp = document.createElement('canvas'), tw = cw - 20; tmp._fixed = { width: tw, height: th, dpr: 1.5 };
      try { sc.draw(stage(tmp), sc.thumb || 7600, { name: a.name, stat: a.stat, ladder: ladder.map(p => ({ name: p.name, me: p.name === a.name })) }); } catch (e) {}
      c.save(); rr(c, x + 10, y + 10, tw, th, 18); c.clip(); c.drawImage(tmp, x + 10, y + 10, tw, th); c.restore();
      rr(c, x, y, cw, cardH, 26); c.lineWidth = 3; c.strokeStyle = '#ffd23f'; c.stroke();
      left(sc.icon + '  ' + sc.title, x + 24, y + th + 46, { size: 33, font: FD, weight: '400', fill: '#ffd23f', w: cw - 48 });
      left(a.name, x + 24, y + th + 90, { size: 40, w: cw - 48 });
      left(a.stat, x + 24, y + th + 130, { size: 23, weight: '500', fill: '#aab6f0', w: cw - 48 });
    });
    // everyone, in finishing order, with the awards they took home
    label(c, 'FINAL STANDINGS', W / 2, standY + 34, { size: 46, font: FD, weight: '400', fill: '#ffd23f', stroke: '#0a0f2c', lw: 8 });
    players.forEach((p, i) => {
      const y = standY + 86 + i * rowH, won = awards.filter(a => a.name === p.name).map(a => SCENES[a.key].icon).join(' ');
      rr(c, pad, y, W - pad * 2, rowH - 12, 18); c.fillStyle = i === 0 ? 'rgba(255,210,63,.22)' : 'rgba(23,36,92,.9)'; c.fill(); if (i === 0) { c.lineWidth = 3; c.strokeStyle = '#ffd23f'; c.stroke(); }
      const cy = y + (rowH - 12) / 2;
      label(c, ['🥇', '🥈', '🥉'][i] || String(i + 1), pad + 44, cy + 2, { size: i < 3 ? 40 : 32, font: FU, fill: '#aab6f0' });
      c.fillStyle = `hsl(${(i * 67 + 200) % 360} 70% 60%)`; c.beginPath(); c.arc(pad + 118, cy, 27, 0, TAU); c.fill();
      label(c, p.emoji || '🙂', pad + 118, cy + 3, { size: 32 });
      c.save(); c.font = `700 36px ${FU}`; const nameW = Math.min(W - pad * 2 - 420, c.measureText(p.name).width); c.restore();
      left(p.name, pad + 164, cy + 2, { size: 36, w: W - pad * 2 - 420 });
      if (won) left(won, pad + 164 + nameW + 18, cy + 3, { size: 30, w: 230 });
      c.save(); c.textAlign = 'right'; c.textBaseline = 'middle'; c.font = `700 40px ${FU}`; c.fillStyle = '#fff'; c.fillText(String(p.total), W - pad - 26, cy + 2); c.restore();
    });
    label(c, opts.foot || 'Flip 7 online', W / 2, H - 56, { size: 26, font: FU, weight: '500', fill: '#7f8bd0', w: W - 120 });
    return cv;
  }

  // Draw one still frame (used for reduced motion and for tests).
  function frame(cv, key, data, t) { SCENES[key].draw(stage(cv), t, data); }

  // Play a scene. opts: { canvas, key, data, offset, audio: () => AudioContext|null, onReveal, onEnd, still }
  function play(opts) {
    const sc = SCENES[opts.key], data = opts.data, DUR = sc.dur || 8000;
    let t0 = performance.now() - (opts.offset || 0), raf = 0, dead = false, revealed = false, ended = false;
    let snd = sound(opts.audio ? opts.audio() : null);
    const cues = sc.cues(data).sort((a, b) => a[0] - b[0]);
    let ci = 0; while (ci < cues.length && cues[ci][0] < (opts.offset || 0) - 60) ci++;
    const reveal = () => { if (!revealed) { revealed = true; if (opts.onReveal) opts.onReveal(); } };
    if (opts.still) {   // reduced motion: the finished picture, no movement, one soft chime
      sc.draw(stage(opts.canvas), DUR, data); reveal(); snd.tone(784, 0, 0.5, 'sine', 0.08); snd.tone(1175, 0.08, 0.6, 'sine', 0.06);
      const onR = () => { if (!dead) sc.draw(stage(opts.canvas), DUR, data); }; addEventListener('resize', onR);
      const timer = setTimeout(() => { if (opts.onEnd) opts.onEnd(); }, 4000);
      return { skip() {}, stop() { dead = true; clearTimeout(timer); removeEventListener('resize', onR); snd.stop(); } };
    }
    const loop = now => {
      if (dead) return;
      const t = now - t0;
      while (ci < cues.length && cues[ci][0] <= t) { try { cues[ci][1](snd); } catch (e) {} ci++; }
      try { sc.draw(stage(opts.canvas), t, data); } catch (e) { if (!loop.err) { loop.err = 1; console.error('award scene', opts.key, e); } }
      if (t >= sc.reveal) reveal();
      if (t >= DUR + 1300 && !ended) { ended = true; if (opts.onEnd) opts.onEnd(); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return {
      skip() {   // jump straight to the finished reveal, silently
        const now = performance.now(); if (now - t0 >= DUR - 600) return;
        t0 = now - (DUR - 600); while (ci < cues.length && cues[ci][0] < DUR - 600) ci++;
        snd.stop(); snd = sound(opts.audio ? opts.audio() : null); snd.tone(880, 0, 0.3, 'sine', 0.07);
      },
      setMuted(m) { snd.stop(); snd = sound(m ? null : (opts.audio ? opts.audio() : null)); },
      stop() { dead = true; cancelAnimationFrame(raf); snd.stop(); },
    };
  }

  return { SCENES, DUR, play, frame, poster, music, renderAudio, VOICE, ORDER: ['gambler', 'nerd', 'luckiest', 'unluckiest', 'comeback', 'champion'], CHAOS_ORDER: ['sniper', 'kingslayer', 'mastermind', 'wall', 'thief', 'champion'] };
})();
