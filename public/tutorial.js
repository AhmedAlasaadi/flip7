(() => {
  const $ = s => document.querySelector(s), glc = $('#gl'), cv = $('#fx'), c = cv.getContext('2d'), T3 = window.THREE;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rnd = (a = 1, b) => b == null ? Math.random() * a : a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];
  const lerp = (a, b, k) => a + (b - a) * k, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const eio = x => x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, k) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * k)).join(',')})`; };
  const rgba = (h, a) => `rgba(${hex(h).join(',')},${a})`;
  const esc = s => s.replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));
  const FONT = 'Fredoka, ui-rounded, "Segoe UI", system-ui, sans-serif', DARK = '#0d0919', LINE = '#140f26';
  // the way back to the game keeps an invite link's room code: from this page's address, or as the game noted it on the way here
  const homeQ = location.search || (() => { try { return sessionStorage.getItem('flip7.back') || ''; } catch (e) { return ''; } })();
  for (const a of document.querySelectorAll('a[data-home]')) a.href = './' + homeQ;
  const fail = msg => { const s = $('#start'); if (s) s.remove(); document.body.insertAdjacentHTML('beforeend', `<div style="position:fixed;inset:0;z-index:9;display:grid;place-content:center;gap:16px;padding:24px;text-align:center;background:#05081c"><p>${msg}</p><p><a href="./${homeQ}" style="color:#ffd23f">Back to the game</a></p></div>`); };
  if (!T3) { fail('The tutorial could not load. Check your connection and try again.'); return; }

  // ---------- the script: the first two lines are the brief, the lines after the choice are placeholders ----------
  const LINES = {
    hello: { text: 'Welcome to Flip 7!', next: 'pick' },
    pick: { text: 'First, pick the tutorial you want.', pick: true },
    n1: { text: 'Normal Edition. A classic.', next: 'n2' },
    n2: { text: "Step right up. I'll deal you in.", next: 'lesson' },
    c1: { text: 'Ohhh… you picked CHAOS.', next: 'c2' },
    c2: { text: 'I was hoping you would.', next: 'lesson' },
  };

  // ---------- live values: most glide toward a target, a few are set outright ----------
  let W = 0, H = 0, DPR = 1, land = false, SW = 1; const L = { cx: 0, cy: 0, sy: 0, sh: 1, base: 0 };
  const V = { open: 0, chaos: 0, tilt: 0, nod: 0, yaw: 0, lookX: 0, lookY: 0, brow: .5, grin: .6, mouth: 0, blink: 0, lx: -.72, ly: .52, lz: .3, rx: 1, ry: .62, rz: .38, hat: 0, spread: .38, lean: 0, groove: 1,
    crouch: 0, turn: 0, y: 0, sq: 0, air: 0, tuck: 0, shake: 0, flash: 0, happy: 0, spiral: 0, swing: 0, signFlash: 0, hole: 0, show: 0, curt: 0 };
  const T = Object.assign({}, V);
  let scene = 'start', sceneT = 0, now = 0, talk = 0, blinkT = 0, nextBlink = 2, twitchT = 0, twitchDir = 1, nextTwitch = 5, surgeAcc = 0, ambAcc = 0, nextArc = 0, held = { L: null, R: null }, signText = 'FLIP 7', locked = true;
  let cutNext = false, ONCE = {}, TRAIL = [], jumpT = -1;
  const first = key => !ONCE[key] && (ONCE[key] = true);
  function setScene(s, cut) { scene = s; sceneT = 0; surgeAcc = 0; ONCE = {}; jumpT = -1; if (cut) cutNext = true; }

  // ---------- sound: everything is synthesised, there are no files ----------
  const A = { ctx: null, out: null, music: null, on: true, mode: 'normal', bar: 0, next: 0 };
  const hz = n => 440 * 2 ** ((n - 69) / 12);
  function audioStart() {
    if (A.ctx) { A.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; A.ctx = new AC(); const comp = A.ctx.createDynamicsCompressor(); comp.threshold.value = -8; comp.knee.value = 6; comp.ratio.value = 12;
      A.out = A.ctx.createGain(); A.out.gain.value = A.on ? .9 : 0; A.out.connect(comp); comp.connect(A.ctx.destination);
      A.music = A.ctx.createGain(); A.music.gain.value = 0; A.music.connect(A.out);
      const len = A.ctx.sampleRate, buf = A.ctx.createBuffer(1, len, len), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; A.noise = buf;
      A.next = A.ctx.currentTime + .1; setInterval(() => { if (!A.ctx || A.ctx.state !== 'running') return; while (A.next < A.ctx.currentTime + .4) { bar(A.bar++, A.next); A.next += 4 * beat(); } }, 100);
    } catch (e) { A.ctx = null; }
  }
  function toneAt(f, t0, dur, o = {}) {
    const x = A.ctx; if (!x) return; const os = x.createOscillator(), g = x.createGain(), v = o.vol == null ? .1 : o.vol;
    os.type = o.type || 'sine'; os.frequency.setValueAtTime(f, t0); if (o.to) os.frequency.exponentialRampToValueAtTime(o.to, t0 + dur); if (o.det) os.detune.value = o.det;
    g.gain.setValueAtTime(.0001, t0); g.gain.linearRampToValueAtTime(v, t0 + (o.a || .006)); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    let node = os; if (o.lp) { const f2 = x.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = o.lp; os.connect(f2); node = f2; }
    node.connect(g); g.connect(o.dest || A.out); os.start(t0); os.stop(t0 + dur + .03);
  }
  const tone = (f, at, dur, o) => A.ctx && toneAt(f, A.ctx.currentTime + at, dur, o);
  function noise(at, dur, o = {}) {
    const x = A.ctx; if (!x) return; const t0 = x.currentTime + at, src = x.createBufferSource(), fl = x.createBiquadFilter(), g = x.createGain(); src.buffer = A.noise; src.loop = true;
    fl.type = o.type || 'bandpass'; fl.frequency.setValueAtTime(o.f || 1200, t0); if (o.to) fl.frequency.exponentialRampToValueAtTime(o.to, t0 + dur); fl.Q.value = o.q || 1;
    g.gain.setValueAtTime(.0001, t0); g.gain.linearRampToValueAtTime(o.vol == null ? .1 : o.vol, t0 + (o.a || .005)); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    src.connect(fl); fl.connect(g); g.connect(o.dest || A.out); src.start(t0, Math.random() * .5); src.stop(t0 + dur + .03);
  }
  // Two tunes, both in 4/4. Normal: a circus march in D minor, an oom-pah bass with a calliope on top, sixteen bars. Chaos has a tune of its own:
  // A minor, faster, a running bass, a held pad and a heartbeat, eight bars. Each bar is [chord (or two half-bar chords), melody as [beat, note, length]].
  const CHORD = { Dm: [38, 45, [62, 65, 69]], A7: [45, 40, [61, 64, 67]], Gm: [43, 38, [62, 67, 70]], Bb: [46, 41, [62, 65, 70]], Am: [45, 40, [57, 60, 64]], F: [41, 48, [57, 60, 65]], Dn: [38, 45, [57, 62, 65]], E7: [40, 47, [56, 62, 64]] };
  const TUNE = [
    ['Dm', [[0, 74, 1], [1, 77, .5], [1.5, 76, .5], [2, 74, 1], [3, 69, 1]]], ['Dm', [[0, 74, .5], [.5, 76, .5], [1, 77, 1], [2, 81, 2]]],
    ['A7', [[0, 79, 1], [1, 76, .5], [1.5, 73, .5], [2, 69, 1], [3, 73, 1]]], ['A7', [[0, 76, .5], [.5, 77, .5], [1, 76, 1], [2, 73, 2]]],
    ['A7', [[0, 69, 1], [1, 73, .5], [1.5, 76, .5], [2, 79, 1], [3, 76, 1]]], ['A7', [[0, 79, .5], [.5, 77, .5], [1, 76, 1], [2, 73, 1], [3, 69, 1]]],
    ['Dm', [[0, 74, 1], [1, 77, .5], [1.5, 81, .5], [2, 86, 1], [3, 81, 1]]], ['Dm', [[0, 77, 1], [1, 74, 1], [2, 74, 1.5]]],
    ['Gm', [[0, 82, 1], [1, 81, .5], [1.5, 79, .5], [2, 82, 1], [3, 79, 1]]], ['Gm', [[0, 74, .5], [.5, 79, .5], [1, 82, 1], [2, 86, 2]]],
    ['Dm', [[0, 81, 1], [1, 79, .5], [1.5, 77, .5], [2, 81, 1], [3, 77, 1]]], ['Dm', [[0, 74, .5], [.5, 77, .5], [1, 81, 1], [2, 74, 2]]],
    ['Bb', [[0, 77, 1], [1, 74, .5], [1.5, 70, .5], [2, 74, 1], [3, 77, 1]]], ['A7', [[0, 76, 1], [1, 73, .5], [1.5, 69, .5], [2, 73, 1], [3, 76, 1]]],
    ['Dm', [[0, 74, .5], [.5, 73, .5], [1, 74, .5], [1.5, 76, .5], [2, 77, 1], [3, 76, 1]]], [['A7', 'Dm'], [[0, 73, 1], [1, 76, 1], [2, 74, 2]]]];
  const TUNE2 = [
    ['Am', [[0, 69, 1.5], [1.5, 72, .5], [2, 76, 1], [3, 75, 1]]], ['Am', [[0, 76, .5], [.5, 75, .5], [1, 76, .5], [1.5, 72, .5], [2, 69, 2]]],
    ['F', [[0, 77, 1.5], [1.5, 72, .5], [2, 69, 1], [3, 65, 1]]], ['F', [[0, 65, .5], [.5, 69, .5], [1, 72, .5], [1.5, 77, .5], [2, 76, 2]]],
    ['Dn', [[0, 74, 1.5], [1.5, 77, .5], [2, 81, 1], [3, 80, 1]]], ['Dn', [[0, 81, .5], [.5, 80, .5], [1, 81, .5], [1.5, 77, .5], [2, 74, 2]]],
    ['E7', [[0, 76, 1], [1, 80, 1], [2, 83, 1], [3, 86, 1]]], ['E7', [[0, 88, .5], [.5, 87, .5], [1, 86, .5], [1.5, 83, .5], [2, 80, 1], [3, 76, 1]]]];
  const beat = () => 60 / (A.mode === 'chaos' ? 152 : 126);
  function bar(i, at) {
    const ch = A.mode === 'chaos', bt = beat(), M = { dest: A.music }, song = ch ? TUNE2 : TUNE, hit = (t, dur, o) => noise(t - A.ctx.currentTime, dur, Object.assign(o, M));
    if (A.tune !== A.mode) { A.tune = A.mode; A.bar0 = i; }   // a change of tune starts from its first bar
    const [cn, mel] = song[(((i - A.bar0) % song.length) + song.length) % song.length];
    if (!ch) {
      const halves = Array.isArray(cn) ? cn : [cn, cn];
      halves.forEach((nm, h) => { const [root, fifth, chord] = CHORD[nm], t = at + h * 2 * bt, low = h && halves[0] === halves[1] ? fifth : root;
        toneAt(hz(low), t, bt * .9, { type: 'triangle', vol: .17, ...M }); toneAt(hz(low + 12), t, bt * .5, { vol: .05, ...M }); toneAt(105, t, .13, { to: 48, vol: .08, ...M });   // oom
        for (const n of chord) toneAt(hz(n), t + bt, bt * .32, { type: 'square', vol: .028, lp: 1400, ...M }); hit(t + bt, .05, { type: 'highpass', f: 5200, vol: .022 }); });   // pah
      for (const [b, n, len] of mel) { const f = hz(n), d = (Math.random() - .5) * 10;
        toneAt(f, at + b * bt, len * bt * .82, { type: 'square', vol: .06, lp: 2200, det: d, a: .012, ...M }); toneAt(f * 2, at + b * bt, len * bt * .6, { type: 'triangle', vol: .03, det: -d, a: .012, ...M }); }
    } else {
      const [root, , chord] = CHORD[cn];
      [0, 12, 0, 12, 0, 12, 7, 12].forEach((o, k) => { toneAt(hz(root + o), at + k * bt / 2, bt * .42, { type: 'triangle', vol: k % 2 ? .1 : .17, ...M }); if (k % 2) hit(at + k * bt / 2, .03, { type: 'highpass', f: 6000, vol: .018 }); });
      for (const n of chord) toneAt(hz(n), at, bt * 3.8, { type: 'sawtooth', vol: .026, lp: 900, det: (Math.random() - .5) * 16, a: .06, ...M });
      for (const [b, n, len] of mel) { const f = hz(n - 12); toneAt(f, at + b * bt, len * bt * .9, { type: 'sawtooth', vol: .07, lp: 1600, a: .015, ...M }); toneAt(f, at + b * bt, len * bt * .9, { type: 'square', vol: .028, lp: 1200, det: 9, a: .015, ...M }); }
      toneAt(95, at, .22, { to: 38, vol: .3, ...M }); toneAt(95, at + 2 * bt, .2, { to: 38, vol: .18, ...M });   // the heartbeat
    }
  }
  const musicTo = (v, s = .3) => { if (A.ctx) A.music.gain.setTargetAtTime(v, A.ctx.currentTime, s); };
  const sfx = {
    tap: () => tone(700, 0, .05, { type: 'triangle', vol: .07 }),
    blip: () => { const ch = V.chaos > .5, f = (ch ? 135 : 240) * (1 + rnd(.25)); tone(f, 0, .055, { type: 'square', vol: .055, lp: 2400 }); if (ch) tone(f * 1.5, 0, .05, { type: 'sawtooth', vol: .025 }); },
    tick: () => noise(0, .03, { type: 'highpass', f: 4000, vol: .025 }),
    curtain: () => { noise(0, 1.1, { f: 400, to: 1500, q: .7, vol: .1, a: .2 }); },
    land: () => { tone(110, 0, .2, { to: 44, vol: .22 }); noise(0, .09, { type: 'lowpass', f: 320, vol: .12 }); },
    boing: () => { tone(150, 0, .16, { to: 520, vol: .13 }); tone(520, .14, .3, { to: 260, vol: .1 }); tone(300, .4, .22, { to: 380, vol: .06 }); },
    opts: () => { tone(880, 0, .09, { type: 'triangle', vol: .06 }); tone(1175, .1, .12, { type: 'triangle', vol: .06 }); },
    normal: () => { [72, 76, 79, 84].forEach((n, i) => { tone(hz(n), i * .085, .32, { type: 'triangle', vol: .1 }); tone(hz(n) * 2, i * .085, .2, { vol: .03 }); }); noise(.3, .5, { type: 'highpass', f: 6000, vol: .03 }); },
    chaos: () => {
      noise(0, .2, { type: 'highpass', f: 2400, vol: .26 }); tone(55, 0, .75, { to: 880, type: 'sawtooth', vol: .13, lp: 2600 }); tone(130, .04, 1.6, { to: 31, vol: .42 });
      for (let i = 0; i < 15; i++) noise(.1 + i * .1 + rnd(.05), .05, { f: rnd(1500, 5200), q: 2.5, vol: .2 });
      for (const [n, d] of [[45, -14], [51, 9], [57, 12], [63, -8]]) tone(hz(n), .55, 1.3, { type: 'sawtooth', vol: .07, lp: 1300, det: d, a: .03 });
      for (let i = 0; i < 6; i++) tone(310 - i * 22, 1.02 + i * .13, .1, { to: 230 - i * 22, type: 'sawtooth', vol: .1, lp: 1700 });
    },
    arc: () => noise(0, .06, { f: rnd(2200, 4500), q: 3, vol: .035 }),
    card: () => { noise(0, .07, { type: 'highpass', f: 2600, vol: .1 }); tone(520, .02, .06, { type: 'triangle', vol: .05 }); },
    bust: () => { tone(230, 0, .55, { to: 55, type: 'sawtooth', vol: .15, lp: 1400 }); noise(0, .25, { f: 300, q: .8, vol: .17 }); },
    bank: () => { [76, 81, 88].forEach((n, i) => tone(hz(n), i * .07, .32, { type: 'triangle', vol: .1 })); },
    jump: () => { tone(210, 0, .2, { to: 120, vol: .08 }); tone(240, .2, .24, { to: 980, vol: .1 }); noise(.2, .22, { f: 900, to: 3200, q: 1, vol: .09, a: .03 }); },
    hatch: () => { noise(0, .16, { type: 'lowpass', f: 500, vol: .24 }); tone(120, 0, .22, { to: 58, vol: .22 }); tone(250, .16, .85, { to: 780, vol: .07 }); },
    swish: () => noise(0, .32, { f: 650, to: 3800, q: 1.2, vol: .18, a: .05 }),
    tada: () => { for (const [n, d] of [[72, 0], [76, 0], [79, 0], [84, .1]]) tone(hz(n), d, .55, { type: 'sawtooth', vol: .05, lp: 2600, a: .012 }); tone(hz(48), 0, .5, { type: 'triangle', vol: .13 }); },
    swoosh: () => noise(0, .45, { f: 3000, to: 240, q: .9, vol: .16, a: .05 }),
    zoom: () => tone(170, 0, .36, { to: 1500, vol: .09 }),
    spin: () => { for (let i = 0; i < 3; i++) noise(.02 + i * .31, .28, { f: 450, to: 2700, q: 1.5, vol: .11, a: .08 }); },
  };


  // ---------- effects: lightning, rings, embers, confetti ----------
  const FX = { bolts: [], rings: [], parts: [] };
  function jag(x0, y0, x1, y1, disp) { let p = [[x0, y0], [x1, y1]]; for (let i = 0; i < 5; i++) { const n = []; for (let j = 0; j < p.length - 1; j++) { const [ax, ay] = p[j], [bx, by] = p[j + 1]; n.push(p[j], [(ax + bx) / 2 + (Math.random() - .5) * disp, (ay + by) / 2 + (Math.random() - .5) * disp]); } n.push(p[p.length - 1]); p = n; disp *= .55; } return p; }
  const bolt = (x0, y0, x1, y1, w = 1, life = .17) => FX.bolts.push({ pts: jag(x0, y0, x1, y1, Math.hypot(x1 - x0, y1 - y0) * .3), life, max: life, w });
  const ring = (x, y) => FX.rings.push({ x, y, r: 12, life: .75, max: .75 });
  const ember = (x, y, fast) => FX.parts.push({ k: 'e', x, y, vx: rnd(-34, 34), vy: -rnd(70, fast ? 420 : 170), r: rnd(1.4, 4), life: rnd(.8, 2.2), max: 2.2, col: pick(['#c77dff', '#e7c2ff', '#7a5cff', '#22e0ff', '#ff5dd0']) });
  const confetti = (x, y) => FX.parts.push({ k: 'c', x, y, vx: rnd(-300, 300), vy: -rnd(240, 680), w: rnd(5, 10), h: rnd(8, 14), a: rnd(7), va: rnd(-10, 10), life: rnd(1.4, 2.5), max: 2.5, col: pick(['#ffd23f', '#ff5d8f', '#2ee6c5', '#fff3c2', '#22e0ff']) });

  // ================= the 3D world =================
  const v3 = (x = 0, y = 0, z = 0) => new T3.Vector3(x, y, z), UP = v3(0, 1, 0);
  let renderer; try { renderer = new T3.WebGLRenderer({ canvas: glc, antialias: true, powerPreference: 'high-performance' }); } catch (e) { fail('This device could not start the 3D scene. The rules are under How to play.'); return; }
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T3.PCFSoftShadowMap;
  const world = new T3.Scene(), cam = new T3.PerspectiveCamera(28, 1, .5, 260);
  const ramp = new T3.DataTexture(new Uint8Array([118, 118, 118, 255, 196, 196, 196, 255, 255, 255, 255, 255]), 3, 1, T3.RGBAFormat); ramp.minFilter = ramp.magFilter = T3.NearestFilter; ramp.needsUpdate = true;
  const TINT = [];   // every colour that changes when Chaos takes over: [material, normal, chaos]
  const tint = (m, a, b) => { TINT.push([m, new T3.Color(a), new T3.Color(b == null ? a : b)]); return m; };
  const toon = (a, b, o = {}) => tint(new T3.MeshToonMaterial(Object.assign({ color: a, gradientMap: ramp }, o)), a, b);
  const flat = (a, b, o = {}) => tint(new T3.MeshBasicMaterial(Object.assign({ color: a }, o)), a, b);
  // the cartoon outline: every solid part gets a dark shell, pushed out along its normals and drawn inside-out
  const HULL = new T3.MeshBasicMaterial({ color: 0x140f26, side: T3.BackSide });
  HULL.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed += normalize(normal) * 0.042;'); };
  function smooth(geo) {   // a copy whose normals are averaged at each corner, so the shell has no cracks
    const g = geo.index ? geo.toNonIndexed() : geo.clone(), p = g.attributes.position, n = g.attributes.normal, map = new Map(), key = i => Math.round(p.getX(i) * 500) + ',' + Math.round(p.getY(i) * 500) + ',' + Math.round(p.getZ(i) * 500);
    for (let i = 0; i < p.count; i++) { const k = key(i), a = map.get(k) || [0, 0, 0]; a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); map.set(k, a); }
    for (let i = 0; i < p.count; i++) { const a = map.get(key(i)), l = Math.hypot(a[0], a[1], a[2]) || 1; n.setXYZ(i, a[0] / l, a[1] / l, a[2] / l); } return g;
  }
  const part = (geo, mat, parent, outline = true) => { const m = new T3.Mesh(geo, mat); m.castShadow = true; if (outline) m.add(new T3.Mesh(smooth(geo), HULL)); if (parent) parent.add(m); return m; };
  function rrShape(w, h, r) { const s = new T3.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; }
  const polyShape = pts => { const s = new T3.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); return s; };
  const slab = (shape, depth, bevel, seg = 4) => { const g = new T3.ExtrudeGeometry(shape, { depth: Math.max(.001, depth - 2 * bevel), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: seg, curveSegments: 12 }); g.translate(0, 0, -Math.max(.001, depth - 2 * bevel) / 2); return g; };
  const canvasTex = (w, h, draw) => { const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h; const x = cvs.getContext('2d'); draw(x, w, h); const t = new T3.CanvasTexture(cvs); t.anisotropy = 4; t.userData = { cvs, x }; return t; };

  // ----- sky, the fair in the distance, the stage -----
  const skyTex = cols => canvasTex(4, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); cols.forEach(([p, col]) => g.addColorStop(p, col)); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  const skyGeo = new T3.SphereGeometry(120, 24, 16);
  world.add(new T3.Mesh(skyGeo, new T3.MeshBasicMaterial({ map: skyTex([[0, '#04061a'], [.34, '#070b28'], [.44, '#11164e'], [.5, '#2a2488'], [1, '#2a2488']]), side: T3.BackSide, fog: false, depthWrite: false })));
  const sky2 = new T3.Mesh(skyGeo, new T3.MeshBasicMaterial({ map: skyTex([[0, '#0b0322'], [.34, '#170640'], [.44, '#3b1186'], [.5, '#6a1fc4'], [1, '#6a1fc4']]), side: T3.BackSide, fog: false, depthWrite: false, transparent: true, opacity: 0 })); sky2.scale.setScalar(.99); world.add(sky2);
  { const n = 220, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, e = Math.random() * 1.1 + .03, r = 105; pos[i * 3] = Math.cos(a) * Math.cos(e) * r; pos[i * 3 + 1] = Math.sin(e) * r; pos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r; }
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(pos, 3)); world.add(new T3.Points(g, new T3.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: .7, fog: false }))); }
  world.fog = new T3.Fog(0x2b2590, 40, 150);
  const SIL = flat(0x10174a, 0x200c52, { fog: false }), SIL2 = flat(0x1a2468, 0x33177c, { fog: false }), WARM = flat(0xe9bd6a, 0xc79cf0, { fog: false }), BULBS = [], BULBGEO = new T3.SphereGeometry(1, 10, 8);
  const bulbAt = (parent, x, y, z, r, i, kind = 'c') => { const m = new T3.Mesh(BULBGEO, new T3.MeshBasicMaterial({ color: 0xffffff, fog: false })); m.position.set(x, y, z); m.scale.setScalar(r); parent.add(m); BULBS.push({ m, i, kind }); return m; };
  const far = new T3.Group(); world.add(far);
  { const g = new T3.Mesh(new T3.PlaneGeometry(520, 260), flat(0x0b1036, 0x1a0b44, { fog: false })); g.rotation.x = -Math.PI / 2; g.position.set(0, -1.5, -139); far.add(g); }   // the ground beyond the stage
  { const hz = new T3.Mesh(new T3.PlaneGeometry(300, 80), flat(0x0b1036, 0x1a0b44, { fog: false, transparent: true, opacity: .34, depthWrite: false })); hz.position.set(0, 30, -9.7); hz.renderOrder = 2; world.add(hz); }   // night air between the stage and the fair
  // the moon, a few clouds, hills on the skyline
  const moon = new T3.Group(); moon.position.set(-10.6, 8.5, -110); far.add(moon); moon.add(new T3.Mesh(new T3.CircleGeometry(1.75, 40), flat(0xf6efd2, 0xead2ff, { fog: false })));
  { for (const [r, o] of [[2.5, .1], [3.5, .05]]) { const gl = new T3.Mesh(new T3.CircleGeometry(r, 40), flat(0xf6efd2, 0xc77dff, { fog: false, transparent: true, opacity: o, depthWrite: false })); gl.position.z = -.3; moon.add(gl); }
    for (const [x, y, r] of [[-.55, .4, .34], [.5, -.35, .46], [.12, .75, .19], [-.75, -.6, .23]]) { const cr = new T3.Mesh(new T3.CircleGeometry(r, 20), flat(0xdcd3b2, 0xcdb2ee, { fog: false })); cr.position.set(x, y, .05); moon.add(cr); } }
  const CLOUDS = [[-15, 10.5, -104, 7], [9.5, 15.5, -108, 9], [25, 9.5, -106, 8], [-33, 15, -108, 9], [3.2, 9.2, -103, 5]].map(([x, y, z, w]) => { const g = new T3.Group(), m = flat(0x1b2470, 0x3a1a86, { fog: false, transparent: true, opacity: .82, depthWrite: false });
    for (const [dx, dy, r] of [[0, 0, .5], [-.34, -.07, .36], [.36, -.05, .4], [.12, .13, .34]]) { const c0 = new T3.Mesh(new T3.CircleGeometry(r * w, 24), m); c0.position.set(dx * w, dy * w, 0); c0.scale.y = .4; g.add(c0); } g.position.set(x, y, z); g.userData.x = x; far.add(g); return g; });
  for (const [x, r] of [[-62, 26], [-24, 17], [17, 21], [56, 27], [96, 21], [-104, 23]]) { const h = new T3.Mesh(new T3.SphereGeometry(r, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), SIL); h.scale.y = .26; h.position.set(x, -1.5, -96); far.add(h); }
  // a roller coaster along the skyline
  { const curve = new T3.CatmullRomCurve3([[-64, 3], [-52, 9], [-43, 4], [-34, 13], [-25, 5], [-16, 8.5], [-8, 3.5], [0, 6.5], [9, 3], [18, 12], [27, 4.5], [36, 9.5], [46, 3.5], [58, 12.5], [70, 4]].map(([x, y]) => v3(x, y, -80)));
    for (const dy of [0, -.75]) { const tube = new T3.Mesh(new T3.TubeGeometry(curve, 170, dy ? .07 : .13, 5), SIL2); tube.position.y = dy; far.add(tube); }
    for (let i = 0; i <= 64; i++) { const q = curve.getPoint(i / 64), h = q.y + 1.5, sp = new T3.Mesh(new T3.CylinderGeometry(.05, .05, h, 4), SIL2); sp.position.set(q.x, q.y - h / 2, -80); far.add(sp); } }
  // the big wheel
  const wheel = new T3.Group(); wheel.position.set(4.1, 3.9, -41); wheel.scale.setScalar(.66); far.add(wheel);
  wheel.add(new T3.Mesh(new T3.TorusGeometry(5.2, .1, 6, 48), SIL2), new T3.Mesh(new T3.TorusGeometry(3.6, .07, 6, 40), SIL2), new T3.Mesh(new T3.TorusGeometry(1.5, .06, 6, 24), SIL2)); bulbAt(wheel, 0, 0, .3, .34, 0);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, sp = new T3.Mesh(new T3.CylinderGeometry(.05, .05, 5.2, 5), SIL2); sp.position.set(Math.cos(a) * 2.6, Math.sin(a) * 2.6, 0); sp.rotation.z = a - Math.PI / 2; wheel.add(sp);
    const cab = new T3.Mesh(new T3.BoxGeometry(.9, .7, .5), SIL2); cab.position.set(Math.cos(a) * 5.2, Math.sin(a) * 5.2 - .45, 0); cab.userData.a = a; wheel.add(cab); bulbAt(wheel, Math.cos(a) * 5.2, Math.sin(a) * 5.2, .3, .17, i); bulbAt(wheel, Math.cos(a + .26) * 3.6, Math.sin(a + .26) * 3.6, .3, .11, i + 2); }
  for (const s of [-1, 1]) { const leg = new T3.Mesh(new T3.CylinderGeometry(.09, .09, 8.6, 5), SIL2); leg.position.set(4.1 + s * 1.45, 1.2, -41); leg.rotation.z = -s * .5; leg.scale.setScalar(.66); far.add(leg); }
  // striped tents with flags, and stalls with lit windows
  const stripes = (a, b, n) => { const t = canvasTex(n * 8, 8, (x, w, h) => { for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? a : b; x.fillRect(i * 8, 0, 8, h); } }); t.magFilter = T3.NearestFilter; return t; };
  const tentMat = tint(new T3.MeshBasicMaterial({ map: stripes('#6a1e33', '#8a8196', 12), fog: false }), 0xffffff, 0xb08cff), awnMat = tint(new T3.MeshBasicMaterial({ map: stripes('#7a2338', '#9a90a6', 6), fog: false }), 0xffffff, 0xb08cff);
  const flagMat = flat(0xffd23f, 0xc77dff, { fog: false, side: T3.DoubleSide }), FLAGS = [], FLAGGEO = new T3.BufferGeometry().setFromPoints([v3(0, .45, 0), v3(.95, .2, 0), v3(0, -.05, 0)]);
  const flagAt = (x, y, z, sc) => { const f = new T3.Mesh(FLAGGEO, flagMat); f.position.set(x, y, z); f.scale.setScalar(sc); far.add(f); FLAGS.push(f); const pole = new T3.Mesh(new T3.CylinderGeometry(.03 * sc, .03 * sc, 1.2 * sc, 4), SIL2); pole.position.set(x, y - .15 * sc, z); far.add(pole); };
  for (const [x, z, r, h, bh] of [[-3.9, -41, 2.5, 2.5, 2], [10.4, -47, 3.4, 3, 2.4], [-13.5, -50, 3.8, 3.3, 2.5], [21, -44, 2.8, 2.6, 2], [-24, -46, 3, 2.8, 2.2], [32, -49, 3.3, 3, 2.3], [43, -45, 2.8, 2.6, 2], [-36, -50, 3.4, 3, 2.4]]) {
    const base = new T3.Mesh(new T3.CylinderGeometry(r, r, bh, 24, 1, true), tentMat); base.position.set(x, -1.5 + bh / 2, z); const roof = new T3.Mesh(new T3.ConeGeometry(r * 1.13, h, 24, 1, true), tentMat); roof.position.set(x, -1.5 + bh + h / 2, z);
    const door = new T3.Mesh(new T3.PlaneGeometry(r * .42, bh * .78), WARM); door.position.set(x, -1.5 + bh * .39, z + r + .03); far.add(base, roof, door); flagAt(x, -1.5 + bh + h + .55, z, 1.5); }
  for (const [x, z, w] of [[-2.95, -29, 2.3], [2.8, -27, 2.2], [-10.5, -33, 2.8], [8.8, -34, 2.6], [15, -31, 2.6], [-18, -36, 3], [25, -34, 2.6], [35, -37, 2.8], [-28, -36, 2.8]]) { const g = new T3.Group(); g.position.set(x, -1.5, z); far.add(g);
    const body = new T3.Mesh(new T3.BoxGeometry(w, 2.1, 1.6), SIL2); body.position.y = 1.05; const win = new T3.Mesh(new T3.PlaneGeometry(w * .72, .95), WARM); win.position.set(0, 1.3, .81);
    const awn = new T3.Mesh(new T3.BoxGeometry(w * 1.14, .12, 1.3), awnMat); awn.position.set(0, 2.25, .78); awn.rotation.x = .38; g.add(body, win, awn); for (let i = 0; i < 5; i++) bulbAt(g, (i - 2) * w * .23, 2.72, .25, .09, i); }
  // a striped slide tower and a drop tower, further out
  { const tw = new T3.Mesh(new T3.CylinderGeometry(.85, 1.35, 8.5, 20, 1, true), tentMat); tw.position.set(15.5, 2.75, -52); const cap = new T3.Mesh(new T3.ConeGeometry(1.25, 1.7, 20, 1, true), tentMat); cap.position.set(15.5, 7.85, -52); far.add(tw, cap); flagAt(15.5, 9.2, -52, 1.5);
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; bulbAt(far, 15.5 + Math.cos(a) * 1.0, 7, -52 + Math.sin(a) * 1.0, .1, i); }
    const mast = new T3.Mesh(new T3.BoxGeometry(.55, 12, .55), SIL2); mast.position.set(-17.5, 4.5, -54); const car = new T3.Mesh(new T3.BoxGeometry(2.3, .7, .9), SIL2); car.position.set(-17.5, 6, -53.6); far.add(mast, car); far.userData.car = car; for (let i = 0; i < 8; i++) bulbAt(far, -17.5, -.6 + i * 1.5, -53.6, .11, i); bulbAt(far, -17.5, 10.9, -53.6, .22, 0); }
  // a carousel that turns
  const carousel = new T3.Group(); carousel.position.set(-9.2, -1.5, -39); far.add(carousel);
  { const top = new T3.Mesh(new T3.ConeGeometry(2.7, 1.5, 20, 1, true), tentMat); top.position.y = 3.55; const deck = new T3.Mesh(new T3.CylinderGeometry(2.4, 2.4, .35, 20), SIL2); deck.position.y = .18; const mast = new T3.Mesh(new T3.CylinderGeometry(.35, .35, 2.7, 8), SIL2); mast.position.y = 1.55; carousel.add(top, deck, mast);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, po = new T3.Mesh(new T3.CylinderGeometry(.04, .04, 2.5, 4), WARM); po.position.set(Math.cos(a) * 1.9, 1.55, Math.sin(a) * 1.9); const ho = new T3.Mesh(new T3.BoxGeometry(.5, .34, .2), SIL); ho.position.set(Math.cos(a) * 1.9, 1.2, Math.sin(a) * 1.9); ho.userData.ph = i; carousel.add(po, ho); bulbAt(carousel, Math.cos(a) * 2.65, 2.85, Math.sin(a) * 2.65, .1, i); } }
  // balloons tied near the stage, and pennants strung out from behind the sign
  const BALLOONS = [[-3.4, 7.7, -14], [2.9, 7.1, -15], [-6.8, 6.4, -16], [7.2, 5.6, -15]].map(([x, y, z], n) => { const g = new T3.Group(); g.position.set(x, y, z); g.userData.y = y; far.add(g);
    [[0xd8343f, 0x8a3df0], [0xffd23f, 0xd58cff], [0x2ee6c5, 0x22e0ff], [0xff5d8f, 0xff5dd0]].forEach(([a, b], i) => { const bl = new T3.Mesh(BULBGEO, flat(a, b, { fog: false })); bl.scale.set(.29, .35, .29); bl.position.set((i - 1.5) * .42 + (i % 2) * .08, (i % 2) * .46 + (n % 2) * .1, (i % 3) * .12); g.add(bl);
      g.add(new T3.Line(new T3.BufferGeometry().setFromPoints([bl.position.clone().add(v3(0, -.4, 0)), v3(0, -1.5, 0)]), new T3.LineBasicMaterial({ color: 0x1b2470 }))); }); return g; });
  { const A1 = flat(0xd8343f, 0x8a3df0, { fog: false, side: T3.DoubleSide }), A2 = flat(0xfff3c2, 0xe6d6ff, { fog: false, side: T3.DoubleSide }), A3 = flat(0x2ee6c5, 0x22e0ff, { fog: false, side: T3.DoubleSide }), tri = new T3.BufferGeometry().setFromPoints([v3(-.17, 0, 0), v3(.17, 0, 0), v3(0, -.44, 0)]);
    for (const s of [-1, 1]) for (const [ex, ey, z] of [[4.2, 4.6, -5], [8.5, 6.4, -9]]) { const pts = []; for (let i = 0; i <= 22; i++) { const q = i / 22, x = s * q * ex, y = lerp(9.9, ey, q) - Math.sin(q * Math.PI) * .9; pts.push(v3(x, y, z)); if (i > 1) { const f = new T3.Mesh(tri, [A1, A2, A3][i % 3]); f.position.set(x, y, z); far.add(f); } }
      far.add(new T3.Line(new T3.BufferGeometry().setFromPoints(pts), new T3.LineBasicMaterial({ color: 0x0a0d28 }))); } }
  // the stage: a wooden floor with a round hatch in the middle
  const wood = canvasTex(512, 512, (x, w, h) => { for (let i = 0; i < 4; i++) { x.fillStyle = ['#8a5632', '#7c4c2b', '#855230', '#77482a'][i]; x.fillRect(i * 128, 0, 128, h); x.fillStyle = 'rgba(30,14,6,.55)'; x.fillRect(i * 128, 0, 3, h); x.fillRect(i * 128, (i * 173 + 90) % 512, 128, 3);
    x.strokeStyle = 'rgba(40,20,8,.16)'; for (let j = 0; j < 5; j++) { x.beginPath(); const gx = i * 128 + 20 + j * 22; x.moveTo(gx, 0); x.bezierCurveTo(gx + 8, 170, gx - 8, 340, gx + 3, 512); x.stroke(); } } });
  wood.wrapS = wood.wrapT = T3.RepeatWrapping; wood.repeat.set(27, 14);
  const floorMat = tint(new T3.MeshLambertMaterial({ map: wood }), 0xffffff, 0x9a78ee), floorSide = tint(new T3.MeshLambertMaterial({ color: 0x4a2a18 }), 0x4a2a18, 0x2b1750);
  const stage = new T3.Mesh(new T3.BoxGeometry(110, 1, 140), [floorSide, floorSide, floorMat, floorSide, floorSide, floorSide]); stage.position.set(0, -.5, 60.5); stage.receiveShadow = true; world.add(stage);
  { const kick = new T3.Mesh(new T3.BoxGeometry(110, .42, .16), toon(0x8f1d2b, 0x43179c)); kick.position.set(0, .21, -9.42); world.add(kick); for (let i = -17; i <= 17; i++) bulbAt(world, i * .95, .5, -9.42, .085, i + 40, 'edge'); }
  const hatchRing = new T3.Mesh(new T3.RingGeometry(1.46, 1.56, 56), new T3.MeshBasicMaterial({ color: 0x1d0f08, transparent: true, opacity: .55 })); hatchRing.rotation.x = -Math.PI / 2; hatchRing.position.y = .012; world.add(hatchRing);
  const hole = new T3.Mesh(new T3.CircleGeometry(1.46, 56), new T3.MeshBasicMaterial({ color: 0x040208 })); hole.rotation.x = -Math.PI / 2; hole.position.y = .02; world.add(hole);
  const seam = new T3.Mesh(new T3.RingGeometry(1.4, 1.5, 56), new T3.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0, blending: T3.AdditiveBlending, depthWrite: false })); seam.rotation.x = -Math.PI / 2; seam.position.y = .03; world.add(seam);
  const shaft = new T3.Mesh(new T3.CylinderGeometry(1.2, 1.5, 9, 32, 1, true), new T3.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0, blending: T3.AdditiveBlending, depthWrite: false, side: T3.DoubleSide, fog: false })); shaft.position.y = 4.5; world.add(shaft);
  const beam = new T3.Mesh(new T3.ConeGeometry(4.6, 17, 32, 1, true), tint(new T3.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: .06, blending: T3.AdditiveBlending, depthWrite: false, side: T3.DoubleSide, fog: false }), 0xffe9a8, 0xb85cff)); beam.position.y = 8.5; world.add(beam);
  // the sign, the strings of bulbs, the curtains
  const signG = new T3.Group(); signG.position.set(0, 7.6, -.6); world.add(signG); const signHang = new T3.Group(); signHang.position.y = -1; signG.add(signHang);
  part(slab(rrShape(3.7, 1.12, .26), .2, .05), toon(0xffd23f, 0xc77dff), signHang).position.z = -.03;
  const signTex = canvasTex(768, 224, () => {}), signFace = new T3.Mesh(new T3.PlaneGeometry(3.5, 1.02), new T3.MeshBasicMaterial({ map: signTex, fog: false })); signFace.position.z = .09; signHang.add(signFace);
  for (const s of [-1, 1]) { const ch = new T3.Mesh(new T3.CylinderGeometry(.025, .025, 2.2, 5), new T3.MeshBasicMaterial({ color: 0x0a0d28 })); ch.position.set(s * 1.3, 1.6, -.03); signHang.add(ch); }
  { let i = 0; for (let x = -1.56; x <= 1.57; x += .312) { bulbAt(signHang, x, .56, .1, .055, i++, 'sign'); bulbAt(signHang, x, -.56, .1, .055, i++, 'sign'); } for (const y of [-.19, .19]) { bulbAt(signHang, -1.85, y, .1, .055, i++, 'sign'); bulbAt(signHang, 1.85, y, .1, .055, i++, 'sign'); } }
  function drawSign(k) {
    const { x } = signTex.userData, w = 768, h = 224; x.fillStyle = mix('#7c1526', '#1d0b45', k); x.fillRect(0, 0, w, h); x.textBaseline = 'middle'; x.shadowBlur = 0;
    if (signText === 'FLIP 7') { x.font = `700 150px ${FONT}`; x.textAlign = 'left'; x.fillStyle = '#fff6d8'; x.shadowColor = '#ffd23f'; x.shadowBlur = 26 + V.signFlash * 30; x.fillText('FLIP', 96, 120); x.shadowBlur = 0; x.save(); x.translate(566, 112); x.rotate(.1); x.fillStyle = '#ffd23f'; x.beginPath(); x.roundRect ? x.roundRect(-70, -82, 140, 164, 32) : x.rect(-70, -82, 140, 164); x.fill(); x.fillStyle = '#1b1640'; x.textAlign = 'center'; x.fillText('7', 0, 10); x.restore(); }
    else { x.font = `700 160px ${FONT}`; x.textAlign = 'center'; x.globalAlpha = signText === 'CHAOS' && Math.sin(now * 31) < -.9 ? .35 : 1; x.fillStyle = '#f3dcff'; x.shadowColor = '#c77dff'; x.shadowBlur = 44; x.fillText(signText, w / 2, 122); x.fillText(signText, w / 2, 122); x.globalAlpha = 1; x.shadowBlur = 0; }
    signTex.needsUpdate = true;
  }
  for (const [y0, y1, z, sag, ph] of [[7.3, 7.9, -4, 1.1, 0], [8.1, 7.4, -8, 1.0, 2]]) { const pts = []; for (let i = 0; i <= 40; i++) { const p = i / 40, x = lerp(-17, 17, p), y = lerp(y0, y1, p) - Math.sin(p * Math.PI) * sag; pts.push(v3(x, y, z)); if (i % 2 === 1) bulbAt(world, x, y - .12, z, .1, (i >> 1) + ph); }
    world.add(new T3.Line(new T3.BufferGeometry().setFromPoints(pts), new T3.LineBasicMaterial({ color: 0x0a0d28 }))); }
  // ----- the curtains: real drapes that gather to the sides and tie back, under a swagged valance with a gold fringe -----
  const CG = { cols: 46, rows: 24, top: 22, bot: -.05, z: 7.2, tie: 3.3, off: 3 }, curtMat = new T3.MeshLambertMaterial({ vertexColors: true, side: T3.DoubleSide, emissive: 0x3a0a14 }), goldMat = toon(0xffd23f, 0xd9b3ff);
  const CURT = [-1, 1].map(s => { const g = new T3.PlaneGeometry(1, 1, CG.cols, CG.rows); g.setAttribute('color', new T3.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)); const m = new T3.Mesh(g, curtMat); m.frustumCulled = false; world.add(m);
    const tie = new T3.Group(), ring = new T3.Mesh(new T3.TorusGeometry(.17, .05, 8, 18), goldMat), tas = new T3.Mesh(new T3.ConeGeometry(.1, .44, 10), goldMat); ring.rotation.x = Math.PI / 2; tas.position.set(0, -.36, .05); tie.add(ring, tas); m.add(tie); return { s, m, g, tie, key: '' }; });
  const openW = () => land ? .8 : .44;
  function drape(C, o, k) {   // lay the cloth out again: closed it hangs straight across; open it is gathered to one side and pinched in at the tie
    const { cols, rows, top, bot, z, tie, off } = CG, pos = C.g.attributes.position, col = C.g.attributes.color, closed = (L.x1 - L.x0) / 2 + .35, wo = openW(), outer = C.s < 0 ? L.x0 - off : L.x1 + off, dir = -C.s;
    curtMat.emissive.set(0x3a0a14).lerp(new T3.Color(0x1d0a4a), k); const red = new T3.Color(0xb7243a).lerp(new T3.Color(0x6a2bd9), k), gold = new T3.Color(0xffd23f).lerp(new T3.Color(0xd9b3ff), k); let i = 0;
    for (let r = 0; r <= rows; r++) { const v = r / rows, y = lerp(top, bot, v), prof = y > tie ? lerp(.5, 2, ((y - tie) / (top - tie)) ** 1.7) : lerp(.5, .95, Math.sin((tie - y) / (tie - bot) * Math.PI / 2)), wd = off + lerp(closed, wo * prof, o), amp = lerp(.1, .17, o) * (1 + o * .9 * Math.exp(-((y - tie) ** 2) / 2.5));
      for (let ci = 0; ci <= cols; ci++, i++) { const u = ci / cols, fold = Math.sin(u * 27 * Math.PI * 2 + v * 1.4), trim = (1 - u) * wd < .11 || v > .984, cc = trim ? gold : red, sh = trim ? 1 : lerp(.72, 1, v) * (.86 + .14 * fold);
        pos.setXYZ(i, outer + dir * u * wd, y, z + fold * amp); col.setXYZ(i, cc.r * sh, cc.g * sh, cc.b * sh); } }
    pos.needsUpdate = col.needsUpdate = true; C.g.computeVertexNormals(); C.tie.position.set(outer + dir * (off + wo * .5 - .04), tie, z + .26); C.tie.scale.setScalar(Math.max(.001, clamp((o - .55) / .45))); C.tie.visible = o > .56;
  }
  const SWAG = 1.6, VALH = 1.05, pelmet = new T3.Group(); pelmet.position.set(SWAG / 2, 0, 7.4); world.add(pelmet);
  { const velvet = canvasTex(256, 256, x => { x.clearRect(0, 0, 256, 256); const sw = new Path2D(); sw.moveTo(0, 0); sw.lineTo(256, 0); sw.lineTo(256, 96); sw.quadraticCurveTo(128, 262, 0, 96); sw.closePath(); const g = x.createLinearGradient(0, 0, 0, 200); g.addColorStop(0, '#8c8c8c'); g.addColorStop(1, '#f4f4f4'); x.fillStyle = g; x.fill(sw);
        x.save(); x.clip(sw); for (let i = 1; i < 7; i++) { x.strokeStyle = `rgba(0,0,0,${.24 - i * .02})`; x.lineWidth = 6; x.beginPath(); x.moveTo(-10, 96 - i * 15); x.quadraticCurveTo(128, 262 - i * 31, 266, 96 - i * 15); x.stroke(); x.strokeStyle = 'rgba(255,255,255,.2)'; x.lineWidth = 3; x.beginPath(); x.moveTo(-10, 104 - i * 15); x.quadraticCurveTo(128, 270 - i * 31, 266, 104 - i * 15); x.stroke(); } x.restore();
        for (const cx of [0, 256]) for (let j = -2; j <= 2; j++) { const x0 = cx + j * 13; x.fillStyle = j % 2 ? '#9c9c9c' : '#e2e2e2'; x.beginPath(); x.moveTo(x0 - 7, 0); x.lineTo(x0 + 7, 0); x.lineTo(x0 + 7, 204 - Math.abs(j) * 38); x.lineTo(x0 - 7, 212 - Math.abs(j) * 38); x.closePath(); x.fill(); } }),
      trim = canvasTex(256, 256, x => { x.clearRect(0, 0, 256, 256); x.strokeStyle = '#fff'; x.lineWidth = 11; x.setLineDash([3, 4]); x.beginPath(); x.moveTo(0, 101); x.quadraticCurveTo(128, 267, 256, 101); x.stroke(); x.setLineDash([]); x.lineWidth = 4; x.beginPath(); x.moveTo(0, 93); x.quadraticCurveTo(128, 259, 256, 93); x.stroke();
        x.fillStyle = '#fff'; for (const cx of [0, 256]) { x.beginPath(); x.arc(cx, 213, 7, 0, 7); x.fill(); x.fillRect(cx - 5, 217, 10, 17); x.fillRect(cx - 1.5, 196, 3, 14); } });
    for (const t of [velvet, trim]) { t.wrapS = T3.RepeatWrapping; t.repeat.x = 40; }
    const va = new T3.Mesh(new T3.PlaneGeometry(SWAG * 40, VALH), tint(new T3.MeshBasicMaterial({ map: velvet, alphaTest: .5, fog: false }), 0xc0283a, 0x6a2bd9)), tr = new T3.Mesh(new T3.PlaneGeometry(SWAG * 40, VALH), tint(new T3.MeshBasicMaterial({ map: trim, alphaTest: .4, fog: false }), 0xffd23f, 0xd9b3ff)), band = new T3.Mesh(new T3.PlaneGeometry(SWAG * 40, 16), flat(0x5c1121, 0x2a0d66, { fog: false }));
    va.position.y = .42 - VALH / 2; tr.position.set(0, .42 - VALH / 2, .02); band.position.y = .42 + 8 - .02; pelmet.add(band, va, tr); }
  // lights: soft sky light, a warm key from the front, the spotlight from above, a cold rim from behind, and a low light under his face
  const hemi = new T3.HemisphereLight(0xc4c8f4, 0x40304f, .43), key = new T3.DirectionalLight(0xfff1d6, .38), rim = new T3.DirectionalLight(0x7aa2ff, .3), under = new T3.PointLight(0xffc56b, .45, 11), pit = new T3.PointLight(0xffe9a8, 0, 12);
  const spot = new T3.SpotLight(0xfff0c8, .55, 60, .4, .55, 1); spot.position.set(0, 17, 4.5); spot.target.position.set(0, 1.5, 0); spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.camera.near = 6; spot.shadow.camera.far = 30; spot.shadow.bias = -.0015;
  key.position.set(-5, 9, 14); rim.position.set(6, 7, -9); under.position.set(0, .5, 3); pit.position.set(0, -.2, 0); world.add(hemi, key, rim, under, pit, spot, spot.target);
  const LIGHTS = [[hemi.color, 0xc4c8f4, 0x9484cc], [hemi.groundColor, 0x3a2a55, 0x3a1466], [key.color, 0xfff1d6, 0xb39be0], [rim.color, 0x7aa2ff, 0xff5dd0], [under.color, 0xffc56b, 0xb85cff], [spot.color, 0xfff0c8, 0xc79cff]].map(([c0, a, b]) => [c0, new T3.Color(a), new T3.Color(b)]);

  // ----- the robot -----
  const M = { suit: toon(0x27223f, 0x1b1433), lapel: toon(0x39325c, 0x2c2152), white: toon(0xffffff), trim: toon(0xd8343f, 0x8a3df0), ivory: toon(0xf3ead7, 0xe4dcf7), straw: toon(0xf2d98f, 0xeadcff), gold: toon(0xffd23f, 0xd58cff), dark: flat(0x0d0919) };
  const rob = new T3.Group(), upper = new T3.Group(), headG = new T3.Group(), hatG = new T3.Group(); world.add(rob); rob.add(upper); upper.add(headG); headG.add(hatG);
  const cyl = (rt, rb, seg = 16) => new T3.CylinderGeometry(rt, rb, 1, seg), ball = (r, seg = 16) => new T3.SphereGeometry(r, seg, Math.round(seg * .75));
  // legs: baggy trousers with a knee that gives, and shoes
  const LEG = [-1, 1].map(s => ({ s, thigh: part(cyl(.27, .27), M.suit, rob), knee: part(ball(.27), M.suit, rob, false), shin: part(cyl(.31, .265), M.suit, rob), shoe: (() => { const m = part(ball(.2), M.trim, rob); m.scale.set(1.1, .64, 1.95); m.rotation.y = s * .22; return m; })() }));
  // the jacket: its front outline pushed back into a rounded slab, with shirt, lapels, tie, buttons and a pin on the front
  const jacket = polyShape([[-.44, 1.72], [.44, 1.72]]); jacket.quadraticCurveTo(.82, 1.72, .8, 1.34); jacket.lineTo(.52, .04); jacket.quadraticCurveTo(.5, -.12, .37, -.12); jacket.lineTo(-.37, -.12); jacket.quadraticCurveTo(-.5, -.12, -.52, .04); jacket.lineTo(-.8, 1.34); jacket.quadraticCurveTo(-.82, 1.72, -.44, 1.72);
  part(slab(jacket, .68, .14, 5), M.suit, upper);
  const front = (pts, mat, z, d, outline = true) => { const m = part(slab(polyShape(pts), d, 0), mat, upper, outline); m.position.z = z; return m; };
  front([[-.2, 1.72], [.2, 1.72], [0, 1.1]], M.white, .345, .02, false);
  for (const s of [-1, 1]) front([[s * .2, 1.725], [s * .5, 1.6], [s * .05, 1.0]], M.lapel, .365, .05);
  front([[-.08, 1.7], [.08, 1.7], [.05, 1.56], [.1, 1.17], [0, 1.05], [-.1, 1.17], [-.05, 1.56]], M.trim, .375, .05);
  for (const y of [.74, .44]) { const b = part(ball(.058, 12), M.gold, upper); b.position.set(0, y, .345); b.scale.z = .5; }
  const pin = part(new T3.CylinderGeometry(.13, .13, .04, 24), M.gold, upper); pin.rotation.x = Math.PI / 2; pin.position.set(.42, 1.1, .36);
  const pinTex = [canvasTex(96, 96, x => { x.fillStyle = '#ffd23f'; x.fillRect(0, 0, 96, 96); x.fillStyle = LINE; x.font = `700 76px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('7', 48, 54); }),
    canvasTex(96, 96, x => { x.fillStyle = '#d58cff'; x.fillRect(0, 0, 96, 96); x.strokeStyle = LINE; x.lineWidth = 9; x.lineCap = 'round'; x.beginPath(); for (let i = 0; i <= 40; i++) { const a = i * .42, r = 3 + i * .95; i ? x.lineTo(48 + Math.cos(a) * r, 48 + Math.sin(a) * r) : x.moveTo(48 + Math.cos(a) * r, 48 + Math.sin(a) * r); } x.stroke(); })];
  const pinFace = new T3.Mesh(new T3.CircleGeometry(.105, 24), new T3.MeshBasicMaterial({ map: pinTex[0] })); pinFace.position.set(.42, 1.1, .385); upper.add(pinFace);
  { const sm = new T3.Mesh(new T3.BoxGeometry(.03, 1.5, .02), M.dark); sm.position.set(0, .75, -.345); upper.add(sm); }
  part(cyl(.12, .12, 12), M.dark, upper, false).position.set(0, 1.8, 0); upper.children[upper.children.length - 1].scale.y = .3;
  // head: a chunky box with a dark glass screen; the face is painted onto the screen every frame
  headG.position.set(0, 2.52, 0); part(slab(rrShape(1.72, 1.4, .42), 1.2, .16, 5), M.ivory, headG);
  const scr = rrShape(1.4, 1.04, .3), faceGeo = new T3.ShapeGeometry(scr, 12); { const p = faceGeo.attributes.position, uv = faceGeo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 1.4 + .5, p.getY(i) / 1.04 + .5); }
  const faceTex = canvasTex(512, 384, () => {}), face = new T3.Mesh(faceGeo, new T3.MeshBasicMaterial({ map: faceTex, fog: false })); face.position.z = .605; headG.add(face);
  { const bez = new T3.Mesh(new T3.ShapeGeometry(rrShape(1.5, 1.14, .34), 12), M.dark); bez.position.z = .602; headG.add(bez);
    const gl = new T3.Mesh(new T3.ShapeGeometry(polyShape([[-.7, .52], [-.18, .52], [-.48, -.52], [-.7, -.52]])), new T3.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .06, depthWrite: false })); gl.position.z = .61; headG.add(gl);
    for (const y of [-.2, .02, .24]) { const v = new T3.Mesh(new T3.BoxGeometry(.72, .075, .02), M.dark); v.position.set(0, y, -.605); headG.add(v); } }
  // the straw hat
  part(new T3.CylinderGeometry(.86, .86, .075, 40), M.straw, hatG).position.y = .04; part(new T3.CylinderGeometry(.5, .5, .46, 32), M.straw, hatG).position.y = .3; part(new T3.CylinderGeometry(.515, .515, .17, 32), M.trim, hatG, false).position.y = .17;
  // arms: jacket sleeves with an elbow, a shirt cuff and a white glove
  const ARM = [-1, 1].map(s => { const a = { s, up: part(cyl(.185, .185), M.suit, upper), el: part(ball(.185), M.suit, upper, false), fore: part(cyl(.17, .185), M.suit, upper), sh: part(ball(.215), M.suit, upper, false), hand: new T3.Group(), fingers: [] }; upper.add(a.hand);
    part(new T3.CylinderGeometry(.19, .19, .13, 16), M.white, a.hand).position.y = -.14; part(ball(.215), M.white, a.hand);
    for (const i of [-1, 0, 1]) a.fingers.push(part(ball(.1, 12), M.white, a.hand)); a.thumb = part(ball(.09, 12), M.white, a.hand); return a; });
  // the cards he holds
  const cardTex = { num: canvasTex(128, 180, x => { x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 180); x.fillStyle = '#fffdf5'; x.fillRect(8, 8, 112, 164); x.fillStyle = 'hsl(215,90%,92%)'; x.beginPath(); x.arc(64, 90, 44, 0, 7); x.fill(); x.fillStyle = 'hsl(215,75%,42%)'; x.font = `700 84px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('7', 64, 96); }),
    chaos: canvasTex(128, 180, x => { const g = x.createLinearGradient(0, 0, 128, 180); g.addColorStop(0, '#b06bff'); g.addColorStop(1, '#3d1596'); x.fillStyle = g; x.fillRect(0, 0, 128, 180); x.strokeStyle = '#ecd6ff'; x.lineWidth = 7; x.strokeRect(7, 7, 114, 166); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(76, 30); x.lineTo(36, 98); x.lineTo(62, 98); x.lineTo(50, 152); x.lineTo(94, 76); x.lineTo(70, 76); x.closePath(); x.fill(); }),
    back: canvasTex(128, 180, x => { x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 180); x.fillStyle = '#5a3fd6'; x.fillRect(9, 9, 110, 162); x.strokeStyle = '#6b50ea'; x.lineWidth = 12; for (let i = -180; i < 180; i += 26) { x.beginPath(); x.moveTo(i, 180); x.lineTo(i + 180, 0); x.stroke(); } x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 9); x.fillRect(0, 171, 128, 9); x.fillRect(0, 0, 9, 180); x.fillRect(119, 0, 9, 180); }) };
  const cardGeo = new T3.BoxGeometry(.46, .64, .025), edge = new T3.MeshBasicMaterial({ color: 0xffffff }), mkCard = kind => { const f = new T3.MeshBasicMaterial({ map: cardTex[kind] }), b = new T3.MeshBasicMaterial({ map: cardTex.back }), m = new T3.Mesh(cardGeo, [edge, edge, edge, edge, f, b]); m.add(new T3.Mesh(smooth(cardGeo), HULL)); m.castShadow = true; upper.add(m); return m; };
  const CARD = { num: mkCard('num'), chaos: mkCard('chaos'), fanN: [0, 1, 2].map(() => mkCard('back')), fanC: [0, 1, 2].map(() => mkCard('chaos')) };

  // ----- his face, painted on the screen -----
  function eyeF(f, s, glow, glitch) {
    f.save(); f.translate(s * 36 + V.lookX * 3, -12 + V.lookY * 2);
    if (V.happy > .5) { f.strokeStyle = glow; f.lineWidth = 9; f.lineCap = 'round'; f.beginPath(); f.arc(0, 12, 19, Math.PI * 1.15, Math.PI * 1.85); f.stroke(); f.restore(); return; }
    f.scale(1, 1 - V.blink * .9); const br = V.brow, yi = -29 + br * 26, yo = -29 - br * 3;
    f.beginPath(); f.moveTo(-s * 32, yi); f.lineTo(s * 32, yo); f.lineTo(s * 32, 40); f.lineTo(-s * 32, 40); f.closePath(); f.clip();
    f.globalAlpha = glitch ? .5 : 1; f.fillStyle = glow; f.beginPath(); f.ellipse(0, 0, 23, 26, 0, 0, 7); f.fill(); f.globalAlpha = 1; f.shadowBlur = 0;
    if (V.spiral > .5) { f.strokeStyle = DARK; f.lineWidth = 4.5; f.lineCap = 'round'; f.beginPath(); for (let i = 0; i <= 40; i++) { const a = i * .36 - now * 7 * s, r = 1.5 + i * .5; i ? f.lineTo(Math.cos(a) * r, Math.sin(a) * r + br * 5) : f.moveTo(Math.cos(a) * r, Math.sin(a) * r + br * 5); } f.stroke(); }
    else { const px = V.lookX * 9, py = V.lookY * 8 + br * 6; f.fillStyle = DARK; f.beginPath(); f.arc(px, py, 10, 0, 7); f.fill(); f.fillStyle = glow; f.beginPath(); f.moveTo(px, py); f.arc(px, py, 11, -1.1, -.45); f.closePath(); f.fill(); }
    f.restore();
  }
  function drawFace(k, glitch) {
    const f = faceTex.userData.x, glow = mix('#ffd23f', '#d58cff', k); f.setTransform(1, 0, 0, 1, 0, 0); f.shadowBlur = 0; f.fillStyle = DARK; f.fillRect(0, 0, 512, 384);
    const g = f.createRadialGradient(256, 230, 10, 256, 230, 300); g.addColorStop(0, glow.replace('rgb', 'rgba').replace(')', ',.16)')); g.addColorStop(1, 'rgba(0,0,0,0)'); f.fillStyle = g; f.fillRect(0, 0, 512, 384);
    f.setTransform(3.37, 0, 0, 3.37, 256 + (glitch ? rnd(-24, 24) : 0), 192 + (glitch ? rnd(-6, 6) : 0));
    for (const s of [-1, 1]) { f.shadowColor = glow; f.shadowBlur = 30; eyeF(f, s, glow, glitch); }
    const gr = V.grin, o = V.mouth, yc = 25 - gr * 7; f.beginPath(); f.moveTo(-56, yc); f.quadraticCurveTo(0, yc + 9 + gr * 5, 56, yc); f.quadraticCurveTo(0, yc + 34 + gr * 15 + o * 22, -56, yc); f.closePath();
    f.shadowColor = glow; f.shadowBlur = 30; f.fillStyle = glow; f.fill(); f.shadowBlur = 0; f.save(); f.clip(); f.strokeStyle = DARK; f.lineWidth = 3.5; for (const x of [-36, -12, 12, 36]) { f.beginPath(); f.moveTo(x, yc - 4); f.lineTo(x, yc + 64); f.stroke(); }
    if (o > .1) { f.fillStyle = DARK; f.beginPath(); f.ellipse(0, yc + 20 + gr * 8 + o * 7, 42, 2 + o * 15, 0, 0, 7); f.fill(); } f.restore();
    f.fillStyle = 'rgba(0,0,0,.13)'; for (let y = -56; y < 58; y += 4.5) f.fillRect(-78, y, 156, 1.3);
    faceTex.needsUpdate = true;
  }

  // ----- putting his body where the pose says: legs and arms are two bones each, bent toward a hint direction -----
  const _d = v3(), _p = v3(), _q = new T3.Quaternion();
  function span(m, a, b) { _d.subVectors(b, a); const len = _d.length() || .001; m.position.copy(a).addScaledVector(_d, .5); m.quaternion.setFromUnitVectors(UP, _d.multiplyScalar(1 / len)); m.scale.set(1, len, 1); }
  function bend(S, Tg, l1, l2, pole, out) { _d.subVectors(Tg, S); const len = _d.length(), max = l1 + l2; if (len >= max - .002) return out.copy(S).addScaledVector(_d, .5);   // past full reach the limb just stretches, like rubber
    const a = (l1 * l1 - l2 * l2 + len * len) / (2 * len), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)); _d.multiplyScalar(1 / len); _p.copy(pole).addScaledVector(_d, -pole.dot(_d)); if (_p.lengthSq() < 1e-6) _p.set(0, 0, 1); _p.normalize(); return out.copy(S).addScaledVector(_d, a).addScaledVector(_p, h); }
  const hipP = v3(), footP = v3(), kneeP = v3(), shP = v3(), elP = v3(), haP = v3(), pole = v3();
  function rig(t) {
    const k = V.chaos, w = k > .5 ? 4.4 : 3, sway = Math.sin(t * w) * V.groove, dip = (1 - Math.cos(t * w * 2)) * .5 * V.groove, glitch = twitchT > 0;
    rob.visible = V.show > .5; rob.position.set(0, V.y, 0); rob.rotation.y = V.turn; rob.scale.set(1 + V.sq * .55, 1 - V.sq, 1 + V.sq * .55);
    upper.position.set(sway * .06, 1.84 - V.crouch - dip * .04, V.crouch * .12); upper.rotation.set(V.lean + V.crouch * .32, sway * .035, -sway * .03);
    headG.rotation.set(V.nod + Math.sin(t * w * 2 - .8) * .02 * V.groove - V.crouch * .3, V.yaw, V.tilt - sway * .02 + (glitch ? twitchDir * .16 : 0));
    hatG.position.set(.07, .7 + V.hat * .55, V.hat * .1); hatG.rotation.set(-V.hat * .35, 0, -.09 - V.hat * .32 + Math.sin(t * w * 2 - 1.5) * .02 * V.groove);
    for (const Lg of LEG) { const s = Lg.s; hipP.set(upper.position.x + s * .3, upper.position.y, upper.position.z * .5);
      if (V.air > .01) footP.set(hipP.x + s * .06, hipP.y - lerp(1.66, 1.15, V.tuck), lerp(.03, .42, V.tuck)); else footP.set(s * .4, .17, .04);
      bend(hipP, footP, .84, .84, pole.set(s * .3, 0, 1), kneeP); span(Lg.thigh, hipP, kneeP); Lg.knee.position.copy(kneeP); span(Lg.shin, kneeP, footP); Lg.shoe.position.set(footP.x, footP.y - .042, footP.z + .15); Lg.shoe.rotation.x = V.air * .5; }
    for (const A of ARM) { const s = A.s; shP.set(s * .7, 1.42, 0); haP.set(s < 0 ? V.lx : V.rx, s < 0 ? V.ly : V.ry, s < 0 ? V.lz : V.rz);
      bend(shP, haP, .9, .9, pole.set(s * 1, -.45, -.75), elP); span(A.up, shP, elP); A.el.position.copy(elP); span(A.fore, elP, haP); A.sh.position.copy(shP);
      A.hand.position.copy(haP); A.hand.quaternion.setFromUnitVectors(UP, _d.subVectors(haP, elP).normalize());
      A.fingers.forEach((f, i) => { const a = (i - 1) * V.spread * 1.5; f.position.set(Math.sin(a) * .22, Math.cos(a) * .22, .02); }); A.thumb.position.set(-s * .2, .04, .08); }
    // what he holds sits just above the hand, facing out
    const L1 = ARM[0].hand.position, R1 = ARM[1].hand.position, bob = Math.sin(t * 2) * .04;
    CARD.num.visible = held.L === 'num'; CARD.num.position.set(L1.x - .02, L1.y + .44, L1.z + .08); CARD.num.rotation.set(0, .12, .14 - bob);
    CARD.chaos.visible = held.R === 'chaos'; CARD.chaos.position.set(R1.x + .02, R1.y + .44, R1.z + .08); CARD.chaos.rotation.set(0, -.12, -.14 + bob);
    for (const [nm, arr] of [['fanN', CARD.fanN], ['fanC', CARD.fanC]]) arr.forEach((m, i) => { m.visible = held.R === nm; const d = i - 1; m.position.set(R1.x + d * .19, R1.y + .46 - Math.abs(d) * .04, R1.z + .08 + i * .012); m.rotation.set(0, 0, -d * .34); });
    DECK.visible = held.L === 'deck'; DECK.position.set(L1.x + .04, L1.y + .3, L1.z + .2); DECK.rotation.set(-.3, .3, .1);
    pinFace.material.map = pinTex[V.spiral > .5 ? 1 : 0]; pinFace.rotation.z = V.spiral > .5 ? -t * 6 : 0;
    drawFace(k, glitch);
  }

  // ----- the camera: where it is, what it looks at, its lens and its tilt. CT is where it is heading -----
  const CAM = { pos: v3(0, 4, 24), look: v3(0, 3.4, 0), fov: 28, roll: 0 }, CT = { pos: v3(0, 4, 24), look: v3(0, 3.4, 0), fov: 28, roll: 0, rate: 6 };
  // how far back the camera must be for a box of this width and height (in his units) to fill the part of the screen above the story box
  const fit = (w, h, fov) => Math.max(h / L.sh, w / SW) * H / (2 * Math.tan(fov * Math.PI / 360));
  function shot(lx, ly, lz, dx, dy, dz, w, h, o = {}) { const fov = o.fov || 28, d = fit(w, h, fov), n = Math.hypot(dx, dy, dz); CT.look.set(lx, ly, lz); CT.pos.set(lx + dx / n * d, ly + dy / n * d, lz + dz / n * d); CT.fov = fov; CT.roll = o.roll || 0; CT.rate = o.rate || 6; CT.wide = !!o.wide; }
  const wideShot = (o = {}) => shot(0, 3.55, 0, o.dx || 0, .04, 1, 4.3, 7.9, Object.assign({ wide: true }, o));
  function aim(cm, S) { cm.position.copy(S.pos); cm.fov = S.fov; cm.up.set(0, 1, 0); cm.lookAt(S.look); cm.rotateZ(S.roll); cm.updateProjectionMatrix(); cm.updateMatrixWorld(); }
  const proj = (x, y, z) => { _d.set(x, y, z).project(cam); return [(_d.x * .5 + .5) * W, (-_d.y * .5 + .5) * H]; };
  const RP = (x, y) => { _d.set(x / 100, -y / 100, 0); rob.localToWorld(_d); _d.project(cam); return [(_d.x * .5 + .5) * W, (-_d.y * .5 + .5) * H]; };   // a point on him (old flat units) → screen
  function layout() {
    W = innerWidth; H = innerHeight; DPR = Math.min(devicePixelRatio || 1, 2); land = W > H * 1.05; document.body.classList.toggle('land', land);
    const top = land ? 30 : 48, keep = land ? 0 : clamp(H * 0.33, 200, 272); SW = land ? W * 0.48 : W; L.sy = top; L.sh = H - top - keep; L.cx = SW / 2 + (land ? W * 0.015 : 0); L.cy = L.sy + L.sh / 2;
    renderer.setPixelRatio(DPR); renderer.setSize(W, H, false); cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    cam.aspect = W / H; cam.setViewOffset(W, H, W / 2 - L.cx, H / 2 - L.cy, W, H);   // every shot is composed around the middle of the stage area, not the middle of the screen
    // hang the curtains and the pelmet at the edges of the wide shot
    wideShot(); aim(cam, CT); const at = (sx, sy, z) => { _d.set(sx / W * 2 - 1, -sy / H * 2 + 1, .5).unproject(cam).sub(cam.position).normalize(); return cam.position.clone().addScaledVector(_d, (z - cam.position.z) / _d.z); };
    L.x0 = at(0, H / 2, 7.2).x; L.x1 = at(W, H / 2, 7.2).x; L.py = at(L.cx, L.sy - (land ? 8 : 4), 7.4).y; L.inL = L.x0 + openW() * 2; L.inR = L.x1 - openW() * 2; for (const C of CURT) C.key = '';
  }
  addEventListener('resize', layout);

  function fx(t) {
    c.save(); c.globalCompositeOperation = 'lighter'; c.lineJoin = 'bevel'; c.lineCap = 'round';
    if (scene === 'surge' && sceneT < .7) { const y = H - sceneT / .6 * (H + 320), g = c.createLinearGradient(0, y, 0, y + 320); g.addColorStop(0, 'rgba(199,125,255,0)'); g.addColorStop(.5, 'rgba(199,125,255,.5)'); g.addColorStop(1, 'rgba(120,60,255,0)'); c.fillStyle = g; c.fillRect(0, y, W, 320); }
    for (const r of FX.rings) { const a = r.life / r.max; c.strokeStyle = `rgba(199,125,255,${a * .8})`; c.lineWidth = 10 * a + 2; c.beginPath(); c.arc(r.x, r.y, r.r, 0, 7); c.stroke(); }
    for (const b of FX.bolts) { const a = b.life / b.max, path = () => { c.beginPath(); b.pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); }; c.strokeStyle = `rgba(150,70,255,${a * .3})`; c.lineWidth = 14 * b.w; path(); c.strokeStyle = `rgba(199,125,255,${a * .7})`; c.lineWidth = 6 * b.w; path(); c.strokeStyle = `rgba(255,255,255,${a})`; c.lineWidth = 2.2 * b.w; path(); }
    for (const p of FX.parts) if (p.k === 'e') { c.fillStyle = rgba(p.col, clamp(p.life / .7) * .9); c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill(); }
    c.restore();
    for (const p of FX.parts) if (p.k === 'c') { c.save(); c.translate(p.x, p.y); c.rotate(p.a); c.globalAlpha = clamp(p.life / .5); c.fillStyle = p.col; c.fillRect(-p.w / 2, -p.h / 2 * Math.cos(p.a * 1.7), p.w, p.h * Math.cos(p.a * 1.7)); c.restore(); }
  }
  function frameFx(k) {
    const g = c.createRadialGradient(W / 2, H * .42, Math.min(W, H) * .32, W / 2, H * .42, Math.max(W, H) * .78); g.addColorStop(0, 'rgba(4,2,18,0)'); g.addColorStop(1, `rgba(${lerp(4, 22, k)},2,${lerp(18, 44, k)},.66)`); c.fillStyle = g; c.fillRect(-20, -20, W + 40, H + 40);
    if (V.flash > .01) { c.fillStyle = `rgba(226,190,255,${V.flash * (still ? .25 : .85)})`; c.fillRect(-20, -20, W + 40, H + 40); }
  }


  // ---------- what he is doing, and where the camera is, in each scene ----------
  const B2 = (e, a, b, d) => (1 - e) ** 2 * a + 2 * e * (1 - e) * b + e * e * d;
  function pose(t) {
    const set = o => Object.assign(T, o), sc = scene, s = sceneT;
    set({ tilt: Math.sin(t * .9) * .05, nod: 0, yaw: 0, lookX: 0, lookY: .1, brow: .5, grin: .65, hat: 0, spread: .38, lean: 0, groove: 1, lx: -.74, ly: .5, lz: .3, rx: 1.3, ry: .95, rz: .45 });   // one hand on his hip, the other out to the side
    held = { L: null, R: null }; Object.assign(V, { y: 0, sq: 0, turn: 0, air: 0, tuck: 0, crouch: 0, happy: 0, hole: 0, show: sc === 'start' || sc === 'enter' ? 0 : 1 }); wideShot();
    if (sc === 'enter') { V.open = clamp(s / 1.05); shot(0, 3.5, 0, 0, .04, 1, lerp(4.3, 4.05, clamp(s / 1.2)), 7.9, { rate: 20, wide: true }); }
    else if (sc === 'rise') {   // the hatch opens and a lift brings him up; he looks up at the camera and lifts his hat; then he crouches and leaps
      const up = eio(clamp((s - .22) / 1.15)), arrive = s - 1.37; V.hole = clamp(s / .25); V.turn = lerp(-1.7, .5, 1 - (1 - clamp((s - .22) / 1.35)) ** 3); V.y = lerp(-6.1, -1.5, up) + (arrive > 0 ? .1 * Math.exp(-arrive * 5) * Math.sin(arrive * 17) : 0); V.sq = arrive > 0 ? .05 * Math.exp(-arrive * 6) * Math.cos(arrive * 17) : -.03 * Math.sin(up * Math.PI);
      set({ nod: -.5, yaw: .12, tilt: .04, lookX: .3, lookY: -.7, brow: .3, grin: 1, groove: .4, lx: -1.25, ly: 1.0, lz: .45, rx: .84, ry: 3.26, rz: -.28, hat: Math.max(Math.sin(clamp((s - .95) / .8) * Math.PI) * .6, arrive > 0 ? .5 * Math.exp(-arrive * 7) * Math.abs(Math.cos(arrive * 13)) : 0) });
      if (jumpT >= 0) { const j = s - jumpT; if (j < .2) { V.crouch = .7 * Math.sin(j / .2 * Math.PI / 2); V.sq = .12 * Math.sin(j / .2 * Math.PI / 2); Object.assign(V, { lx: -1.0, ly: .1, lz: -.55, rx: 1.0, ry: .1, rz: -.55 }); set({ lx: -1.0, ly: .1, lz: -.55, rx: 1.0, ry: .1, rz: -.55, hat: 0, nod: -.2 }); }
        else { const q = (j - .2) / .24; V.y += (q * .35 + q * q * .65) * 6.4; V.sq = -.22 * Math.min(1, q * 3); V.air = clamp(q * 3); V.tuck = clamp(q * 1.5) * .5; V.crouch = 0; const a = { lx: -.95, ly: 3.7, lz: .2, rx: .95, ry: 3.7, rz: .2 }; Object.assign(V, a); set(Object.assign(a, { hat: .5, nod: -.6 })); } }
      shot(0, 2.3 + Math.max(-1.6, V.y) * .45 + (jumpT >= 0 && s - jumpT > .2 ? (s - jumpT - .2) * 6 : 0), 0, .55, .85, .62, 5.4, 6.4, { fov: 36, roll: -.1, rate: 7 }); }
    else if (sc === 'flip') {   // he drops into the close-up, lands, and swishes his arm across the lens
      const fall = clamp(s / .24), down = s - .24, q = clamp((s - .5) / .4), e = 1 - (1 - q) ** 3;
      V.y = 3.2 * (1 - fall * fall); V.air = s < .24 ? 1 : 0; V.tuck = .35 * (1 - fall); V.sq = s < .24 ? -.14 : .24 * Math.exp(-down * 8) * Math.cos(down * 22); V.crouch = down > 0 ? .45 * Math.exp(-down * 7) : 0; V.turn = .5 * (1 - eio(clamp(s / .3)));
      const a = s < .34 ? { rx: 1.0, ry: 3.4, rz: .2, lx: -1.0, ly: 3.4, lz: .2 } : { rx: B2(e, -.5, .5, 1.22), ry: B2(e, 1.25, .5, 2.5), rz: B2(e, .8, 1.25, .6) }; set(Object.assign(a, { spread: lerp(.38, .62, e), brow: .62, grin: 1, tilt: T.tilt - .06 + e * .12, lookX: .15, lookY: -.05 })); V.hat = T.hat = s < .24 ? .45 : .45 * Math.exp(-down * 9) * Math.abs(Math.cos(down * 12));
      if (s < .34 || (q > 0 && q < 1)) Object.assign(V, a);
      if (q > 0 && q < 1) { const p = ARM[1].hand.getWorldPosition(v3()); TRAIL.push(proj(p.x, p.y, p.z)); if (TRAIL.length > 9) TRAIL.shift(); }
      if (s < 1.7) shot(.14, 3.95, 0, .05, .03, 1, 3.7, 3.4, { roll: -.05, rate: 30 }); else wideShot({ rate: 7.5 }); }
    else if (sc === 'hello') set({ rx: 1.3 + Math.sin(t * 2.2) * .05, ry: .98 + Math.cos(t * 2.2) * .05, brow: .6, grin: .85, tilt: T.tilt + .05 });
    else if (sc === 'pick') { const side = Math.floor(s / 1.15) % 2 ? 1 : -1; held = { L: 'num', R: 'chaos' };
      set({ lx: -1.2, ly: 1.62 + (side < 0 ? .18 : 0) + Math.sin(t * 2) * .04, lz: .55, rx: 1.2, ry: 1.62 + (side > 0 ? .18 : 0) + Math.sin(t * 2 + 2) * .04, rz: .55, lookX: side * .85, lookY: .05, yaw: side * .16, brow: .7, grin: .9, tilt: T.tilt - side * .04 }); wideShot({ dx: side * .07, rate: 2 }); }
    else if (sc === 'cheer') { V.happy = s < 1.1 ? 1 : 0; set({ rx: .78, ry: 3.24, rz: .34, hat: Math.sin(clamp(s / .9) * Math.PI) * .9, grin: 1, brow: .1, tilt: .06, nod: .12 }); if (s < .95) shot(0, 4.45, 0, .22, .06, 1, 3.4, 3.4, { rate: 9 }); }
    else if (sc === 'normal' || (sc === 'end' && V.chaos < .5)) { held.R = 'fanN'; set({ rx: 1.12, ry: 1.12, rz: .62, brow: .62, grin: .85, tilt: T.tilt + .04 });
      if (sc === 'normal') D.id === 'n2' ? shot(.4, 3.8, 0, .3, .03, 1, 3.5, 3.3, { roll: -.03, rate: 4 }) : shot(0, 3.3, 0, -.14, .04, 1, 4, 6.8, { rate: 4 }); }
    else if (sc === 'lesson') {   // he holds the deck up in one hand and deals with the other; the story script picks his gesture and the shot
      const ch = V.chaos > .5, P = LES.pose, dq = clamp((now - LES.dealT) / .34), r = ch ? .04 : 0; held.L = 'deck';
      set({ lx: -1.02, ly: 1.0, lz: .8, brow: ch ? .9 : .6, grin: ch ? 1 : .85, tilt: T.tilt + (ch ? -.06 : .04), lookY: .25, nod: .07 });
      if (dq < 1) set({ rx: B2(dq, -.7, 0, .55), ry: B2(dq, 1.15, 1.5, 1), rz: B2(dq, .95, 1.5, 1.25), spread: .5 });
      else if (P === 'present') set({ rx: 1.15, ry: .85, rz: .95, spread: .6 });
      else if (P === 'laugh') { V.happy = 1; V.crouch = (Math.sin(t * 16) * .5 + .5) * .08; set({ rx: .35, ry: .75, rz: .55, nod: -.28 + Math.sin(t * 16) * .05, grin: 1, brow: .2 }); }
      else if (P === 'up') set({ rx: 1.25, ry: 2.7, rz: .5, spread: .62, grin: 1 });
      else if (P === 'point') set({ rx: .7, ry: 1.55, rz: 1.35, spread: .2 });
      else set({ rx: .74, ry: .5, rz: .3 });
      LES.shot === 'face' ? shot(0, 4.25, 0, .1, ch ? -.1 : -.02, 1, 2.9, 2.7, { fov: 30, rate: 5, roll: r * 1.5 }) : LES.shot === 'big' ? shot(0, 3.05, 1.2, .06, .05, 1, 3.7, 4.9, { rate: 5, roll: r }) : shot(0, 3.05, .6, 0, .07, 1, 4.5, 6.6, { rate: 5, roll: r }); }
    else if (sc === 'surge') {   // straight into his eyes as they change; then low and wide while he lifts off the floor and turns right round
      const p = clamp((s - .45) / 1.1); V.turn = eio(p) * Math.PI * 2; V.y = Math.sin(p * Math.PI) * .75; V.air = clamp(Math.sin(p * Math.PI) * 3); V.tuck = .25; V.sq = Math.sin(t * 42) * .025;
      set({ lx: -1.2 + rnd(-.04, .04), ly: 3.55, lz: .15, rx: 1.2 + rnd(-.04, .04), ry: 3.55, rz: .15, spread: .62, brow: 1, grin: 1, lookY: -.3, nod: -.18, groove: 0, hat: s > .45 && s < 1.3 ? Math.sin((s - .45) / .85 * Math.PI) * .8 : 0, tilt: Math.sin(t * 30) * .03 });
      if (s < .42) shot(0, 4.34, .6, 0, 0, 1, 2.0, 1.4, { roll: .04, rate: 26 }); else shot(0, 3.5, 0, Math.sin((s - .42) * 1.5) * .4, -.2, 1, 4.7, 7.4, { fov: 50, roll: Math.sin((s - .42) * 5.2) * .08, rate: 13 }); }
    else if (sc === 'chaos' || sc === 'end') { held.R = 'fanC'; set({ rx: 1.12, ry: 1.12, rz: .62, brow: .92, grin: 1, tilt: T.tilt - .07, lookY: .2, nod: .08 });
      if (sc === 'end') wideShot({ roll: .025 }); else D.id === 'c2' ? shot(0, 4.22, 0, .12, -.15, 1, 2.7, 2.5, { fov: 32, roll: .07, rate: 1.5 }) : shot(0, 3.4, 0, -.22, -.1, 1, 4.3, 7.1, { fov: 40, roll: .045, rate: 4 }); }
    if (sc !== 'flip' || s > .92) TRAIL.shift();
    V.spiral = V.chaos > .5 && (sc !== 'surge' || s > .2) ? 1 : 0;
    if (cutNext) { CAM.pos.copy(CT.pos); CAM.look.copy(CT.look); CAM.fov = CT.fov; CAM.roll = CT.roll; V.curt = CT.wide ? 0 : 1; cutNext = false; }
  }

  function update(dt, t) {
    sceneT += dt; pose(t);
    const k1 = 1 - Math.exp(-dt * 11), k2 = 1 - Math.exp(-dt * 16), kc = 1 - Math.exp(-dt * CT.rate);
    for (const key of ['lx', 'ly', 'lz', 'rx', 'ry', 'rz', 'hat', 'spread', 'lean', 'groove']) V[key] += (T[key] - V[key]) * k1;
    for (const key of ['tilt', 'nod', 'yaw', 'lookX', 'lookY', 'brow', 'grin']) V[key] += (T[key] - V[key]) * k2;
    V.curt += ((CT.wide ? 0 : 1) - V.curt) * (1 - Math.exp(-dt * 9)); CAM.pos.lerp(CT.pos, kc); CAM.look.lerp(CT.look, kc); CAM.fov += (CT.fov - CAM.fov) * kc; CAM.roll += (CT.roll - CAM.roll) * kc;
    V.chaos += ((A.mode === 'chaos' ? 1 : 0) - V.chaos) * (1 - Math.exp(-dt * 3.2));
    talk = Math.max(0, talk - dt * 7); const hold = scene === 'surge' && sceneT > .25 ? .85 + .15 * Math.sin(t * 26) : 0; V.mouth += (Math.max(hold, talk * (.55 + .45 * Math.sin(t * 34))) - V.mouth) * (1 - Math.exp(-dt * 30));
    if (t > nextBlink) { blinkT = .16; nextBlink = t + rnd(2.2, 5); } blinkT = Math.max(0, blinkT - dt); V.blink = blinkT > 0 ? Math.sin(Math.PI * (1 - blinkT / .16)) : 0;
    if (t > nextTwitch && ['hello', 'pick', 'normal', 'chaos', 'end', 'lesson'].includes(scene)) { twitchT = .13; twitchDir = Math.random() < .5 ? -1 : 1; nextTwitch = t + (V.chaos > .5 ? rnd(1.6, 3.4) : rnd(4, 8)); sfx.tick(); } twitchT = Math.max(0, twitchT - dt);
    V.shake *= Math.exp(-dt * 2.6); V.flash *= Math.exp(-dt * 7); V.swing *= Math.exp(-dt * 1.6); V.signFlash *= Math.exp(-dt * 2.6);
    // the opening runs itself: curtains, the high shot as the lift brings him up, the leap, the landing in close-up, the swish, the pull back
    if (scene === 'enter' && sceneT > 1.15) { setScene('rise', true); sfx.hatch(); }
    else if (scene === 'rise') { if (!D.id && sceneT > .8) say('hello', 10); if (jumpT < 0 && sceneT > 2.0 && D.id && D.heldT > .4) { jumpT = sceneT; sfx.jump(); } if (jumpT >= 0 && sceneT - jumpT > .44) { setScene('flip', true); D.limit = 0; D.wait = .42; } }
    else if (scene === 'flip') {
      if (sceneT > .24 && first('land')) { sfx.land(); V.shake = .4; }
      if (sceneT > .5 && first('sw')) sfx.swish();
      if (sceneT > .8 && first('ta')) { sfx.tada(); V.signFlash = 1; const p = ARM[1].hand.getWorldPosition(v3()), [x, y] = proj(p.x, p.y, p.z); if (!still) for (let i = 0; i < 16; i++) confetti(x, y); }
      if (sceneT > 1.7 && first('back')) sfx.swoosh(); if (sceneT > 2.35) setScene('hello');
    }
    // the surge itself: lightning all over him for a second and a half
    if (scene === 'surge') {
      if (sceneT > .42 && first('spin')) sfx.spin(); surgeAcc += dt; while (surgeAcc > .07 && sceneT > .4 && sceneT < 1.65) { surgeAcc -= .07; const tg = pick([[8, -556], [-120, -530], [120, -530], [0, -432], [-70, -330], [70, -330], [0, -270]]), [x, y] = RP(tg[0] + rnd(-12, 12), tg[1]);
        Math.random() < .6 ? bolt(rnd(W), -10, x, y, rnd(.7, 1.3)) : bolt(x + rnd(-200, 200), L.base + 6, x, y, rnd(.6, 1)); for (let i = 0; i < 4; i++) ember(rnd(W), L.base + rnd(0, 40), true); }
      if (sceneT > .45 && sceneT < 1.15 && signText !== 'CHAOS') signText = Array.from({ length: 5 }, () => pick('CHAOS7#?!XZ$%&'.split(''))).join(''); if (sceneT >= 1.15) signText = 'CHAOS';
      if (sceneT > 2.15) afterPick();
    } else if (scene === 'cheer' && sceneT > 1.35) afterPick();
    // Chaos never quite settles: embers keep rising and he arcs now and then
    if (V.chaos > .6 && scene !== 'surge') { ambAcc += dt; while (ambAcc > .16) { ambAcc -= .16; ember(rnd(W), L.base + rnd(-4, 30)); }
      if (t > nextArc) { nextArc = t + rnd(1.3, 2.8); const a = RP(-88, -432), b = RP(88, -432), h = RP(8, -556), sg = proj(rnd(-1.4, 1.4), 6.4, -.6); Math.random() < .5 ? bolt(a[0], a[1], b[0], b[1], .5, .14) : bolt(h[0], h[1], sg[0], sg[1], .5, .14); sfx.arc(); } }
    for (const b of FX.bolts) b.life -= dt; FX.bolts = FX.bolts.filter(b => b.life > 0);
    for (const r of FX.rings) { r.life -= dt; r.r += dt * Math.max(W, H) * 1.25; } FX.rings = FX.rings.filter(r => r.life > 0);
    for (const p of FX.parts) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.k === 'c') { p.vy += 900 * dt; p.a += p.va * dt; p.vx *= 1 - dt * .8; } else p.vx += Math.sin(t * 5 + p.y * .05) * 40 * dt; } FX.parts = FX.parts.filter(p => p.life > 0 && p.y < H + 30);
    typeTick(dt);
    for (let i = TIMERS.length - 1; i >= 0; i--) if (now >= TIMERS[i].t) TIMERS.splice(i, 1)[0].res(); lcUpdate(dt, t);
  }

  // ---------- one frame: move everything in the 3D world, render it, then draw the flat effects over the top ----------
  let wheelA = 0, signKey = '';
  function render(t, dt) {
    const k = V.chaos; rig(t);
    for (const [m, a, b] of TINT) m.color.copy(a).lerp(b, k); for (const [col, a, b] of LIGHTS) col.copy(a).lerp(b, k);
    sky2.material.opacity = k; world.fog.color.set(0x2b2590).lerp(new T3.Color(0x6a1fc4), k);
    const fl = k > .5 ? .8 + .2 * Math.sin(t * 23) * Math.sin(t * 7.1) : 1; spot.intensity = .55 * fl; beam.material.opacity = (.06 + k * .05) * fl; under.intensity = .45 + k * .15;
    wheelA += dt * (.1 + k * 1.3); wheel.rotation.z = wheelA; for (const ch of wheel.children) if (ch.userData.a != null) ch.rotation.z = -wheelA;
    far.userData.car.position.y = 5.4 + Math.sin(t * .7) * 4 * (.5 + .5 * Math.sin(t * .7 + 1));
    carousel.rotation.y = wheelA * 2.2; for (const ch of carousel.children) if (ch.userData.ph != null) ch.position.y = 1.2 + Math.sin(t * 2.4 + ch.userData.ph * 1.7) * .22;
    FLAGS.forEach((f, i) => { f.rotation.y = Math.sin(t * 2.6 + i * 1.3) * .5; }); BALLOONS.forEach((g, i) => { g.position.y = g.userData.y + Math.sin(t * .8 + i * 2) * .16; g.rotation.z = Math.sin(t * .6 + i) * .05; }); CLOUDS.forEach((g, i) => { g.position.x = g.userData.x + Math.sin(t * .03 + i) * 4; });
    for (const b of BULBS) { const pal = k > .5 ? [0xc77dff, 0x7a5cff, 0x22e0ff, 0xff5dd0] : b.kind === 'c' ? [0xffd23f, 0xff5d8f, 0x2ee6c5, 0xfff3c2] : [0xffe9a8, 0xffe9a8, 0xffe9a8, 0xffe9a8];
      const on = b.kind === 'sign' ? V.signFlash > .15 || (k > .5 ? Math.sin(t * 19 + b.i * 2.3) > -.6 : (b.i + Math.floor(t * 5)) % 3 !== 0) : k > .5 ? Math.sin(t * 17 + b.i * 2.7) > -.55 : (b.i + Math.floor(t * 2.2)) % 4 !== 0;
      b.m.material.color.setHex(on ? pal[b.i % 4] : 0x2c2850); }
    hoist += ((scene === 'lesson' ? 1 : 0) - hoist) * (1 - Math.exp(-dt * 3.5)); signG.position.y = 7.6 + eio(clamp(hoist)) * 2.8;
    signG.rotation.z = Math.sin(t * .8) * .018 + V.swing * Math.sin(t * 9) * .13; const sk = signText + '|' + Math.round(k * 20) + '|' + Math.round(V.signFlash * 8) + '|' + (signText === 'CHAOS' && Math.sin(t * 31) < -.9); if (sk !== signKey) { signKey = sk; drawSign(k); }
    // the hatch: closed it is a faint ring; before he comes up light leaks round it; open, it is a black hole with light pouring out
    const pre = scene === 'start' || scene === 'enter'; hole.scale.setScalar(Math.max(.001, V.hole)); hole.visible = V.hole > .01; seam.material.opacity = pre ? .55 + .35 * Math.sin(t * 9) : V.hole * .5; shaft.material.opacity = V.hole * .055; pit.intensity = V.hole * .65 + (pre ? .25 : 0);
    // curtains part from the middle to the edges of the wide shot; in any other shot they keep just outside the frame
    { const o = eio(V.open), key = o.toFixed(3) + '|' + Math.round(k * 16) + '|' + L.x0.toFixed(2) + '|' + L.x1.toFixed(2); for (const C of CURT) if (C.key !== key) { C.key = key; drape(C, o, k); } }
    // camera, with shake
    aim(cam, CAM);
    { let aL = 0, aR = 0, aT = 0; if (V.curt > .002) { if (cam.position.z > 8) { const hit = (sx, sy) => { _d.set(sx / W * 2 - 1, -sy / H * 2 + 1, .5).unproject(cam).sub(cam.position).normalize(); const q = (7.3 - cam.position.z) / Math.min(-1e-4, _d.z); return [cam.position.x + _d.x * q, cam.position.y + _d.y * q]; }, a = hit(0, 0), b = hit(0, H), e = hit(W, 0), f = hit(W, H);
          aL = Math.max(0, L.inL + .25 - Math.min(a[0], b[0])); aR = Math.max(0, Math.max(e[0], f[0]) + .25 - L.inR); aT = Math.max(0, Math.max(a[1], e[1]) + .3 - (L.py - .75)); } else aL = aR = aT = 40; }
      CURT[0].m.position.x = -aL * V.curt; CURT[1].m.position.x = aR * V.curt; pelmet.position.y = L.py + aT * V.curt; }
    const sh = still ? 0 : V.shake; if (sh > .02) { cam.position.x += rnd(-1, 1) * sh * .16; cam.position.y += rnd(-1, 1) * sh * .12; cam.updateMatrixWorld(); }
    renderer.render(world, cam);
    { const fp = proj(0, 0, 0); L.base = clamp(fp[1], H * .3, H); }
    c.setTransform(DPR, 0, 0, DPR, 0, 0); c.clearRect(0, 0, W, H); fx(t);
    c.lineCap = 'round'; for (let i = 1; i < TRAIL.length; i++) { const a = i / TRAIL.length; c.strokeStyle = `rgba(255,255,255,${a * .7})`; c.lineWidth = (3 + a * 26) * Math.min(1, W / 390 + .2); c.beginPath(); c.moveTo(TRAIL[i - 1][0], TRAIL[i - 1][1]); c.lineTo(TRAIL[i][0], TRAIL[i][1]); c.stroke(); }
    frameFx(k);
  }
  let last = performance.now();
  function frame(ms) { const dt = Math.min(.05, (ms - last) / 1000); last = ms; if (!(window.__tut && window.__tut.pause)) { now += dt; update(dt, now); render(now, dt); } requestAnimationFrame(frame); }

  // ---------- the story box ----------
  const dlg = $('#dlg'), txt = dlg.querySelector('.txt'), opts = dlg.querySelector('.opts'), go = dlg.querySelector('.go'), end = $('#end');
  const D = { id: null, text: '', n: 0, acc: 0, wait: 0, done: true, limit: 0, heldT: 0, cb: null, askSet: null, ask: false };
  const acts = dlg.querySelector('.acts'), hud = $('#hud'), hRound = $('#hRound'), hBank = $('#hBank');
  const show = el => { el.hidden = false; void el.offsetWidth; el.classList.add('in'); }, hide = el => { el.classList.remove('in'); el.hidden = true; };
  const paint = () => { txt.innerHTML = esc(D.text.slice(0, D.n)) + `<span class="ghost">${esc(D.text.slice(D.n))}</span>`; };
  function say(id, limit) { const ln = LINES[id]; Object.assign(D, { id, text: ln.text, n: 0, acc: 0, wait: .3, done: false, limit: limit || 0, heldT: 0, cb: null, askSet: null, ask: false }); opts.hidden = true; go.hidden = true; acts.hidden = true;  paint(); show(dlg); locked = false; }
  function typeTick(dt) {
    if (D.done || !D.id) return; if (D.limit && D.n >= D.limit) { D.heldT += dt; return; } if (D.wait > 0) { D.wait -= dt; return; } D.acc += dt * 30;
    while (D.acc >= 1 && D.n < D.text.length && !(D.limit && D.n >= D.limit)) { D.acc -= 1; const ch = D.text[D.n++]; if (ch !== ' ') { talk = 1; if (D.n % 2) sfx.blip(); } if ('.!?,…'.includes(ch) && D.n < D.text.length) { D.wait = ch === ',' ? .12 : .3; break; } }
    paint(); if (D.n >= D.text.length) lineDone();
  }
  function lineDone() { D.done = true; D.n = D.text.length; paint(); if ((LINES[D.id] || {}).pick) { for (const b of opts.children) b.classList.remove('won', 'lost'); opts.hidden = false; sfx.opts(); }
    else if (D.askSet) { D.ask = true; acts.hidden = false; const use = D.askSet.includes('use'); for (const b of acts.children) { const ok = D.askSet.includes(b.dataset.act); b.hidden = (b.dataset.act === 'use') !== use; b.disabled = !ok; b.classList.toggle('need', ok); } sfx.opts(); } else go.hidden = false; }
  function advance() {
    if (scene === 'rise' || scene === 'flip') { if (!D.id) say('hello'); D.limit = 0; if (!D.done) lineDone(); setScene('hello', true); return; }   // a tap skips the rest of the opening
    if (locked || !D.id || dlg.hidden || D.ask) return; if (!D.done) { lineDone(); return; }
    if (D.cb) { const cb = D.cb; D.cb = null; D.id = null; go.hidden = true; sfx.tap(); cb(); return; }
    const ln = LINES[D.id]; if (!ln || ln.pick) return; sfx.tap(); if (ln.next === 'lesson') { lesson(picked); return; }
    if (ln.next === 'end') { hide(dlg); D.id = null; setScene('end'); show(end); } else { if (ln.next === 'pick') setScene('pick'); say(ln.next); }
  }
  let picked = null, RUN = 0;
  function choose(which) {
    if (locked || picked) return; picked = which; locked = true; const run = RUN, later = (fn, ms) => setTimeout(() => run === RUN && fn(), ms); for (const b of opts.children) b.classList.add(b.dataset.pick === which ? 'won' : 'lost'); later(() => hide(dlg), 420); D.id = null;
    if (which === 'chaos') {
      A.mode = 'chaos'; document.body.classList.add('chaos'); setScene('surge'); V.flash = 1; V.shake = 1; V.swing = 1; sfx.chaos(); sfx.zoom(); musicTo(0, .05); if (A.ctx) { A.bar = 0; A.next = A.ctx.currentTime + 1.7; } later(() => musicTo(.8, .4), 1700);
      const [x, y] = RP(0, -300); ring(x, y); later(() => ring(x, y), 260); later(() => ring(x, y), 560); bolt(0, H, x, y, 1.8, .3); bolt(W, H, x, y, 1.8, .3); for (let i = 0; i < 60; i++) ember(rnd(W), L.base + rnd(0, 60), true);
      try { navigator.vibrate && navigator.vibrate([40, 50, 160]); } catch (e) {}
    } else { setScene('cheer'); sfx.normal(); const [x, y] = RP(0, -470); if (!still) for (let i = 0; i < 70; i++) confetti(x + rnd(-40, 40), y); }
  }
  function afterPick() { if (picked === 'chaos') { setScene('chaos'); say('c1'); } else { setScene('normal'); say('n1'); } }

  // ---------- the lessons: he deals, you play, and the cards hang in the air in front of him ----------
  const HUES = [200, 30, 95, 330, 175, 265, 12, 215, 140, 290, 50, 350, 235];
  const CHAOS = { peek: ['Peek', '#22e0ff'], dodge: ['Dodge', '#2ee6c5'], swap: ['Swap', '#ff9d00'], burn: ['Burn', '#ff6a3d'], steal: ['Steal', '#c77dff'], force: ['Force', '#ff5d8f'], nope: ['Nope', '#ff4d5e'] };
  const ICONS = { peek: [['M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z'], ['M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6Z', 'f']], dodge: [['M3 18c5 0 4-11 10-11h7'], ['M16 3l4 4-4 4'], ['M3 7h4M3 12h3', 's', .6]], swap: [['M7 4 3 8l4 4M3 8h15M17 12l4 4-4 4M21 16H6']],
    burn: [['M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2 4 4 0-3-1-6 0-9Z', 'fs', .25], ['M12 21a3 3 0 0 1-3-3c0-2 3-3 3-6 2 2 3 4 3 6a3 3 0 0 1-3 3Z', 'f']],
    steal: [['M8 13V6.5a1.5 1.5 0 0 1 3 0V11m0-6a1.5 1.5 0 0 1 3 0V11m0-4.5a1.5 1.5 0 0 1 3 0V14c0 4-2 7.5-6 7.5S6 19 4.5 16L3 13a1.5 1.5 0 0 1 2.6-1.5L8 14.5']], force: [['M12 2v13M6 9l6 6 6-6'], ['M4 21h16', 's', 1, 3]], nope: [['M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18Z'], ['M5.7 5.7l12.6 12.6', 's', 1, 2.8]] };
  const FACES = {};
  function cardFace(kind, v) {   // the game's own card faces, painted at card size
    const key = kind + ':' + v; return FACES[key] || (FACES[key] = canvasTex(256, 358, x => { x.scale(5.12, 5.114); x.textAlign = 'center'; x.textBaseline = 'alphabetic';
      const text = (str, y, size, col) => { x.font = `700 ${size}px ${FONT}`; x.fillStyle = col; x.fillText(str, 25, y); }, rim = col => { x.strokeStyle = col; x.lineWidth = 3; x.strokeRect(1.5, 1.5, 47, 67); };
      if (kind === 'n') { x.fillStyle = '#fff'; x.fillRect(0, 0, 50, 70); x.fillStyle = '#fffdf5'; x.fillRect(3, 3, 44, 64); x.fillStyle = `hsl(${HUES[v]},90%,92%)`; x.beginPath(); x.arc(25, 35, 17.8, 0, 7); x.fill(); text(v, 46, 31, `hsl(${HUES[v]},75%,42%)`); }
      else if (kind === 'm') { x.fillStyle = '#fff3c2'; x.fillRect(0, 0, 50, 70); x.fillStyle = v === 'x2' ? '#ff9f1c' : '#ffd23f'; x.fillRect(3, 3, 44, 64); text(v === 'x2' ? '×2' : v, 43, 23, v === 'x2' ? '#4a2300' : '#5b3b00'); }
      else if (kind === 'a') { const G = { freeze: ['#37b6ff', '#1565d8'], flip3: ['#ff7a59', '#e02d6f'], second: ['#b06bff', '#6a2be0'] }[v], g = x.createLinearGradient(8, 0, 42, 70); g.addColorStop(0, G[0]); g.addColorStop(1, G[1]); x.fillStyle = g; x.fillRect(0, 0, 50, 70); rim('rgba(255,255,255,.8)');
        if (v === 'freeze') { text('❄', 37.5, 22, '#fff'); text('FREEZE', 49.6, 6.75, '#fff'); } else { text(v === 'flip3' ? '×3' : '♥', 34, 22, '#fff'); text(v === 'flip3' ? 'FLIP' : 'SECOND', 46.2, 6.75, '#fff'); text(v === 'flip3' ? 'THREE' : 'CHANCE', 53.3, 6.75, '#fff'); } }
      else if (v === '?') { const g = x.createLinearGradient(8, 0, 42, 70); g.addColorStop(0, '#3a2470'); g.addColorStop(1, '#150d2f'); x.fillStyle = g; x.fillRect(0, 0, 50, 70); rim('#c77dff'); text('?', 46, 31, '#c77dff'); }
      else { const [nm, col] = CHAOS[v], g = x.createLinearGradient(8, 0, 42, 70); x.fillStyle = col; x.fillRect(0, 0, 50, 70); g.addColorStop(0, 'rgba(255,255,255,.2)'); g.addColorStop(1, 'rgba(0,0,0,.32)'); x.fillStyle = g; x.fillRect(0, 0, 50, 70);
        x.save(); x.beginPath(); x.rect(3, 3, 44, 64); x.clip(); x.strokeStyle = 'rgba(255,255,255,.13)'; x.lineWidth = 3; for (let i = -70; i < 60; i += 9) { x.beginPath(); x.moveTo(i, 72); x.lineTo(i + 70, -2); x.stroke(); } x.restore();
        x.fillStyle = '#150d2f'; x.fillRect(3, 48, 44, 19); rim('rgba(255,255,255,.85)');
        x.save(); x.translate(11.5, 11); x.scale(27 / 24, 27 / 24); x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#fff'; for (const [d, mode = 's', a = 1, lw = 2.4] of ICONS[v]) { const pth = new Path2D(d); x.lineWidth = lw; if (mode !== 's') { x.fillStyle = `rgba(255,255,255,${a})`; x.fill(pth); } if (mode !== 'f') { x.globalAlpha = mode === 's' ? a : 1; x.stroke(pth); x.globalAlpha = 1; } } x.restore();
        text(nm.toUpperCase(), 60.8, 9.2, '#fff'); } }));
  }
  let hoist = 0; const CS = () => land ? 1.35 : 1;
  const LC = [], TIMERS = [], lcGeo = new T3.BoxGeometry(.7, .98, .03), lcHull = smooth(lcGeo), LES = { pose: 'idle', shot: 'play', dealT: -9, round: 0, bank: 0, bust: false };
  const DECK = (() => { const g = new T3.BoxGeometry(.7, .98, .22), b = new T3.MeshBasicMaterial({ map: cardTex.back }), m = new T3.Mesh(g, [edge, edge, edge, edge, b, b]); m.add(new T3.Mesh(smooth(g), HULL)); m.castShadow = true; m.visible = false; upper.add(m); return m; })();
  const after = sec => new Promise(res => TIMERS.push({ t: now + sec, res }));
  function lcMake(kind, v) { const f = new T3.MeshBasicMaterial({ map: cardFace(kind, v) }), b = new T3.MeshBasicMaterial({ map: kind === 'c' ? cardFace('c', '?') : cardTex.back }), m = new T3.Mesh(lcGeo, [edge, edge, edge, edge, f, b]); m.add(new T3.Mesh(lcHull, HULL)); m.castShadow = true; world.add(m); return m; }
  function lcLayout() { for (const row of [0, 1]) { const cs = LC.filter(q => q.row === row && q.mode === 'in' && !q.big), n = cs.length, k = CS(), span = Math.min(4.6 * k, SW / Math.min(L.sh / 6.6, SW / 4.5) / 1.08 * .96 - .7 * k), sp = n > 1 ? Math.min(.8 * k, span / (n - 1)) : 0, y0 = land ? 2.5 : 2.3; cs.forEach((q, i) => q.tgt.set((i - (n - 1) / 2) * sp, row ? y0 - .98 * k - .12 : y0, 1.9 + i * .014)); } }
  function lcUpdate(dt, t) {
    for (const q of LC) { q.age += dt; let lift = 0;
      if (q.mode === 'bust') { q.pos.addScaledVector(q.vel, dt); q.vel.y -= 9 * dt; q.sc = Math.max(0, q.sc - dt * 1.5); q.m.rotation.z += q.spin * dt; q.m.rotation.x += q.spin * .6 * dt; }
      else if (q.mode === 'bank') { q.pos.lerp(q.tgt, 1 - Math.exp(-dt * 7)); q.sc = Math.max(0, q.sc - dt * 2.1); }
      else { q.pos.lerp(q.tgt, 1 - Math.exp(-dt * 9)); const f = clamp(q.age / .42), hp = t - (q.hopAt || -9); q.m.rotation.set(0, Math.PI * (1 - eio(f)), (1 - f) * .5 + Math.sin(t * 1.7 + q.ph) * .025); lift = Math.sin(f * Math.PI) * .45 + Math.sin(t * 1.5 + q.ph) * .03 + (hp > 0 && hp < .4 ? Math.sin(hp / .4 * Math.PI) * .4 : 0) + (q.shake ? Math.sin(t * 60 + q.ph) * .04 : 0); }
      q.m.position.copy(q.pos); q.m.position.y += lift; q.m.scale.setScalar(Math.max(.001, q.sc * (q.big ? 1.9 : CS()))); }
    for (let i = LC.length - 1; i >= 0; i--) if (LC[i].sc <= 0) { world.remove(LC[i].m); LC.splice(i, 1); }
  }
  const lcScore = () => { const ns = LC.filter(q => q.kind === 'n' && q.mode === 'in' && !q.big && !q.ghost), ms = LC.filter(q => q.kind === 'm' && q.mode === 'in' && !q.big); let sum = ns.reduce((a, q) => a + q.v, 0); if (ms.some(q => q.v === 'x2')) sum *= 2; for (const q of ms) if (q.v !== 'x2') sum += +q.v.slice(1); return sum; };
  function setHud(pop) { hRound.textContent = LES.bust ? 'BUST' : LES.round; hRound.parentNode.classList.toggle('bust', LES.bust); hBank.textContent = LES.bank; if (pop) { const el = (pop === 'bank' ? hBank : hRound).parentNode; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); } }
  function tell(text, o = {}) { return new Promise(res => { Object.assign(D, { id: '*', text, n: 0, acc: 0, wait: .2, done: false, limit: 0, heldT: 0, cb: res, askSet: o.ask || null, ask: false }); opts.hidden = true; go.hidden = true; acts.hidden = true;  paint(); show(dlg); locked = false; }); }
  acts.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b || b.disabled || !D.ask) return; D.ask = false; acts.hidden = true; const cb = D.cb; D.cb = null; D.id = null; sfx.tap(); if (cb) cb(b.dataset.act); });
  const STALE = {};
  function lesson(kind) {
    const run = RUN, live = async pr => { const v = await pr; if (run !== RUN) throw STALE; return v; };
    const q = { say: (text, o) => live(tell(text, o)), wait: sec => live(after(sec)), pose: p => { LES.pose = p; }, shot: sh => { LES.shot = sh; },
      async deal(kd, v, o = {}) { LES.dealT = now; sfx.card(); const c0 = { m: lcMake(kd, v), kind: kd, v, row: o.row != null ? o.row : kd === 'n' ? 0 : 1, big: !!o.big, ghost: !!o.ghost, pos: DECK.getWorldPosition(v3()), tgt: v3(0, 2.4, 2.45), age: 0, mode: 'in', sc: 1, ph: rnd(7) }; LC.push(c0); lcLayout(); LES.round = lcScore(); if (!o.quiet) setHud(); await live(after(o.fast ? .2 : .55)); return c0; },
      drop(c0) { c0.mode = 'bank'; c0.tgt.copy(c0.pos); lcLayout(); LES.round = lcScore(); setHud(); },
      async clear(how) { for (const c0 of LC) if (c0.mode === 'in') { if (how === 'bust') { c0.mode = 'bust'; c0.vel = v3(rnd(-2.4, 2.4), rnd(1.5, 4), rnd(-.5, 1)); c0.spin = rnd(-9, 9); const sp = proj(c0.pos.x, c0.pos.y, c0.pos.z); if (!still) for (let i = 0; i < 9; i++) FX.parts.push({ k: 'c', x: sp[0], y: sp[1], vx: rnd(-220, 220), vy: -rnd(120, 420), w: rnd(5, 9), h: rnd(7, 12), a: rnd(7), va: rnd(-10, 10), life: rnd(.7, 1.3), max: 1.3, col: pick(['#ff4d5e', '#8a1c2c', '#2a2140']) }); }
          else { c0.mode = 'bank'; if (how === 'bank') c0.tgt.set(0, 7.2, 1.9); else c0.tgt.copy(c0.pos); } } await live(after(.55)); } };
    setScene('lesson'); Object.assign(LES, { pose: 'idle', shot: 'play', dealT: -9, round: 0, bank: 0, bust: false }); hud.hidden = kind === 'chaos'; setHud();
    (kind === 'chaos' ? chaosLesson(q) : normalLesson(q)).then(() => { if (run === RUN) endLesson(kind); }).catch(e => { if (e !== STALE) throw e; });
  }
  async function normalLesson(q) {   // the rules are the game's own (see How to play)
    await q.say('The goal is simple. Be the first to 200 points.');
    await q.say('On your turn you choose: HIT or STAY.');
    q.pose('present'); await q.say('HIT takes a card. Go on, hit.', { ask: ['hit'] }); q.pose('idle');
    await q.deal('n', 8); await q.say('An 8. That is 8 points, for now.');
    await q.say('Again.', { ask: ['hit'] }); await q.deal('n', 5); await q.say('Thirteen. Feeling lucky?');
    await q.say('One more.', { ask: ['hit'] }); const dup = await q.deal('n', 8);
    for (const c0 of LC) if (c0.kind === 'n' && c0.v === 8) c0.shake = true; LES.bust = true; setHud('round'); sfx.bust(); V.shake = .5; q.pose('laugh'); await q.wait(.45); await q.clear('bust'); q.shot('face');
    await q.say('BUST! Flip the same number twice and the round is worth nothing.');
    LES.bust = false; LES.round = 0; setHud(); q.shot('play'); q.pose('idle'); await q.say('Let me deal you back in.'); await q.deal('n', 9); await q.deal('n', 4);
    q.pose('point'); await q.say('Thirteen again. This time be smart. STAY.', { ask: ['stay'] }); sfx.bank(); q.pose('up'); await q.clear('bank'); LES.bank += LES.round; LES.round = 0; setHud('bank');
    await q.say('Banked. Those points are safe, and you sit out the rest of the round.'); q.pose('idle');
    await q.say('Some cards make a round worth more.'); await q.deal('n', 7); await q.deal('m', '+4'); await q.deal('m', 'x2'); q.pose('present');
    await q.say('×2 doubles your numbers, then the plus cards go on top. 7 doubled is 14, plus 4 makes 18.'); await q.clear('gone'); LES.round = 0; setHud(); q.pose('idle');
    await q.say('Three cards have attitude.'); q.shot('big'); q.pose('present');
    await q.deal('a', 'freeze', { big: true, quiet: true }); await q.say('FREEZE. Pick a player. They bank on the spot and they are out of the round.'); await q.clear('gone');
    await q.deal('a', 'flip3', { big: true, quiet: true }); await q.say('FLIP THREE. Pick a player. They must flip three cards in a row.'); await q.clear('gone');
    await q.deal('a', 'second', { big: true, quiet: true }); await q.say('SECOND CHANCE. Keep it. It saves you from one bust.'); await q.clear('gone');
    q.shot('play'); q.pose('idle'); await q.say('And the big one. Flip seven different numbers…');
    for (const v of [3, 11, 6, 0, 9, 12, 5]) await q.deal('n', v, { fast: true });
    LC.forEach((c0, i) => { c0.hopAt = now + i * .07; }); sfx.tada(); sfx.normal(); V.signFlash = 1; LES.round += 15; setHud('round'); q.pose('up'); if (!still) { const [x, y] = proj(0, 3.6, 1.9); for (let i = 0; i < 60; i++) confetti(x + rnd(-60, 60), y); }
    await q.say('FLIP 7! Fifteen extra points, and the round ends right there.'); sfx.bank(); await q.clear('bank'); LES.bank += LES.round; LES.round = 0; setHud('bank'); q.pose('idle');
    await q.say('First to 200 wins. That is the whole game.'); q.shot('face'); await q.say('Try not to get greedy.');
  }
  async function chaosLesson(q) {   // each card's rule is its description in Chaos mode
    await q.say('Underneath, it is the same game. Hit, stay, do not bust.');
    q.pose('present'); q.shot('big'); await q.deal('c', '?', { big: true, quiet: true }); await q.say('But I slipped eleven kinds of Chaos card into the deck.');
    await q.say('Flip one and it goes to your hand, not your score. You can hold two, and they last the round.'); await q.clear('gone');
    for (const [k, line] of [['peek', 'PEEK. Look at the top card of the deck before you decide. Only you see it.'], ['dodge', 'DODGE. Skip your turn without staying. You are still in the round.'], ['swap', 'SWAP. Trade one of your number cards for another player’s.'], ['burn', 'BURN. Destroy one of your own number cards. Less risk, fewer points.'],
      ['steal', 'STEAL. Take another player’s Second Chance or bonus card.'], ['force', 'FORCE. Make another player hit, right now.'], ['nope', 'NOPE. Cancels a Freeze, Flip Three, Swap, Steal or Force aimed at you.']]) { await q.deal('c', k, { big: true, quiet: true }); await q.say(line); await q.clear('gone'); }
    q.shot('play'); q.pose('idle'); await q.say('Let me show you one.'); hud.hidden = false; setHud();
    await q.deal('n', 6); await q.deal('n', 10); const pk = await q.deal('c', 'peek'); q.pose('point');
    await q.say('Sixteen points, and a Peek in your hand. Use it.', { ask: ['use'] }); q.drop(pk); await q.wait(.3); q.pose('present'); const top = await q.deal('n', 10, { row: 1, ghost: true, quiet: true }); for (const c0 of LC) if (c0.kind === 'n' && c0.v === 10) c0.hopAt = now;
    await q.say('The next card is a 10. You already have one. Hit now and you bust.'); q.drop(top); await q.wait(.35); q.pose('point');
    await q.say('Peek did not use your turn. It is still your move. Stay.', { ask: ['stay'] }); sfx.bank(); q.pose('up'); await q.clear('bank'); LES.bank += LES.round; LES.round = 0; setHud('bank');
    await q.say('Sixteen, safe. Let someone else find that 10.'); q.pose('idle'); await q.say('Burn does not use your turn either. Dodge, Swap, Steal and Force do.');
    await q.say('Eleven ways to lose a friend.'); q.shot('face'); await q.say('Trust no one.');
  }
  function endLesson(kind) { hide(dlg); D.id = null; hud.hidden = true; for (const c0 of LC) { c0.mode = 'bank'; c0.tgt.copy(c0.pos); } end.querySelector('b').textContent = kind === 'chaos' ? 'End of the Chaos Edition tutorial' : 'End of the Normal Edition tutorial'; setScene('end'); show(end); }

  // ---------- start, restart, taps ----------
  function reset() { RUN++; hide(dlg); hide(end); D.id = null; picked = null; locked = true; A.mode = 'normal'; document.body.classList.remove('chaos'); signText = 'FLIP 7'; FX.bolts = []; FX.rings = []; FX.parts = []; TRAIL = []; D.limit = 0; D.cb = null; D.ask = false; D.askSet = null; acts.hidden = true; hud.hidden = true; TIMERS.length = 0; for (const q of LC) world.remove(q.m); LC.length = 0; }
  function begin() { reset(); V.open = 0; V.chaos = 0; setScene('enter', true); audioStart(); musicTo(.8, 1.2); sfx.curtain(); }
  $('#go').onclick = () => { $('#start').classList.add('off'); begin(); };
  $('#again').onclick = e => { e.stopPropagation(); $('#start').classList.add('off'); begin(); };
  $('#snd').onclick = e => { e.stopPropagation(); A.on = !A.on; e.currentTarget.classList.toggle('off', !A.on); if (A.ctx) A.out.gain.value = A.on ? .9 : 0; };
  opts.addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (b) choose(b.dataset.pick); });
  end.addEventListener('click', e => { const b = e.target.closest('[data-end]'); if (!b) return; if (b.dataset.end === 'again') begin(); else { reset(); V.chaos = 0; musicTo(.8, .3); setScene('pick', true); say('pick'); } });
  addEventListener('pointerdown', e => { if (!e.target.closest('button')) advance(); });
  addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') advance(); });

  layout(); pose(0); CAM.pos.copy(CT.pos); CAM.look.copy(CT.look); drawSign(0); requestAnimationFrame(frame);
  window.__tut = { info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures }), V, A, CAM, pause: false, tick: dt => { now += dt; update(dt, now); render(now, dt); }, state: () => ({ scene, sceneT, jumpT, line: D.id, done: D.done, picked, text: D.text, ask: D.ask, cards: LC.length, round: LES.round, bank: LES.bank }) };
})();
