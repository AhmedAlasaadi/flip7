// The game table. Its look, card faces and status looks (ice, skull, vault) come from the Chaos play test; app.js feeds it the game from the
// server. It lives in a shadow root, so its styles (table.css) and the rest of the site's never touch.
window.Table = (() => {
  'use strict';
  let root = null, phone = null, g = null, logp = null, hooks = {}, M = null, seenSay = '', seenStatus = {}, logOpen = false, tmEnd = 0, tmIv = 0;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // ---------- Chaos mode cards ----------
  const CH = {
    peek: { n: 'Peek', c: '#22e0ff', d: 'Look at the top card of the deck before you decide. Only you see it. Does not use your turn.' },
    dodge: { n: 'Dodge', c: '#2ee6c5', d: 'Skip this turn without staying. You are still in the round.' },
    swap: { n: 'Swap', c: '#ff9d00', d: "Trade one of your number cards for another player's." },
    burn: { n: 'Burn', c: '#ff6a3d', d: 'Destroy one of your own number cards. Less risk, fewer points. Does not use your turn.' },
    steal: { n: 'Steal', c: '#c77dff', d: "Take another player's Second Chance or bonus card." },
    force: { n: 'Force', c: '#ff5d8f', d: 'Make another player hit right now.' },
    nope: { n: 'Nope', c: '#ff4d5e', d: 'Cancels a Freeze, Flip Three, Swap, Steal or Force aimed at you. It offers itself when you need it.', react: true },
  };
  Object.assign(CH, {
    shuffle: { n: 'Shuffle', c: '#4f8cff' }, reverse: { n: 'Reverse', c: '#43c463' }, bottom: { n: 'Bottom', c: '#e0aa1e' }, alter: { n: 'Alter', c: '#df58d6' },
  });
  const ic = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICON = {
    peek: ic('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3" fill="currentColor"/>'),
    dodge: ic('<path d="M3 18c5 0 4-11 10-11h7"/><path d="M16 3l4 4-4 4"/><path d="M3 7h4M3 12h3" opacity=".6"/>'),
    swap: ic('<path d="M7 4 3 8l4 4M3 8h15M17 12l4 4-4 4M21 16H6"/>'),
    burn: ic('<path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2 4 4 0-3-1-6 0-9Z" fill="currentColor" fill-opacity=".25"/><path d="M12 21a3 3 0 0 1-3-3c0-2 3-3 3-6 2 2 3 4 3 6a3 3 0 0 1-3 3Z" fill="currentColor"/>'),
    steal: ic('<path d="M8 13V6.500a1.500 1.500 0 0 1 3 0V11m0-6a1.500 1.500 0 0 1 3 0V11m0-4.500a1.500 1.500 0 0 1 3 0V14c0 4-2 7.500-6 7.500S6 19 4.500 16L3 13a1.500 1.500 0 0 1 2.600-1.500L8 14.500"/>'),
    force: ic('<path d="M12 2v13M6 9l6 6 6-6"/><path d="M4 21h16" stroke-width="3"/>'),
    nope: ic('<circle cx="12" cy="12" r="9"/><path d="M5.700 5.700l12.600 12.600" stroke-width="2.800"/>'),
  };
  Object.assign(ICON, {
    shuffle: ic('<path d="M3 7h3c5 0 7 10 12 10h3M3 17h3c1.8 0 3.2-1.3 4.4-3M13.6 10c1.2-1.7 2.6-3 4.4-3h3"/><path d="M18 4l3 3-3 3M18 14l3 3-3 3"/>'),
    reverse: ic('<path d="M4 9h11a5 5 0 0 1 0 10H9"/><path d="M8 5 4 9l4 4"/>'),
    bottom: ic('<rect x="5" y="3.5" width="14" height="3.6" rx="1.2" opacity=".55"/><rect x="5" y="9.3" width="14" height="3.6" rx="1.2" opacity=".55"/><rect x="4" y="15.1" width="16" height="5.4" rx="1.4" fill="currentColor"/>'),
    alter: ic('<rect x="2.5" y="9" width="5" height="10" rx="1.2"/><rect x="9.5" y="9" width="5" height="10" rx="1.2"/><rect x="16.5" y="9" width="5" height="10" rx="1.2"/><path d="M6 5.5c3.5-2.5 8.5-2.5 12 0M15.2 3.2l2.8 2.3-3.4 1.2"/>'),
  });
  // ---------- card faces, drawn as the live game draws them ----------
  const HUES = [200, 30, 95, 330, 175, 265, 12, 215, 140, 290, 50, 350, 235];
  const mixc = (hex, to, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - t) + to * t).toString(16).padStart(2, '0')).join('');
  const grad = (id, a, b) => `<linearGradient id="${id}" x1=".15" y1="0" x2=".85" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  const DEFS = (`<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    ${grad('g-freeze', '#37b6ff', '#1565d8')}${grad('g-flip3', '#ff7a59', '#e02d6f')}${grad('g-second', '#b06bff', '#6a2be0')}${grad('g-q', '#3a2470', '#150d2f')}
    ${Object.keys(CH).map(k => grad('g-' + k, mixc(CH[k].c, 255, 0.18), mixc(CH[k].c, 0, 0.3))).join('')}
    <pattern id="p-back" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="10" height="10" fill="#5a3fd6"/><rect width="5" height="10" fill="#6b50ea"/></pattern>
    <pattern id="p-chs" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4.5" height="9" fill="#fff" fill-opacity=".13"/></pattern>
  </defs></svg>`);
  const cf = body => `<svg class="cf" viewBox="0 0 50 70" aria-hidden="true"><rect y="3" width="50" height="70" rx="8.5" fill="#000" fill-opacity=".45"/>${body}</svg>`;
  const tx = (y, size, fill, str, ls) => `<text x="25" y="${y}" font-size="${size}" fill="${fill}"${ls ? ` letter-spacing="${ls}"` : ''}>${str}</text>`;
  const RIM = '<rect x="1.5" y="1.5" width="47" height="67" rx="7" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="3"/>';
  const FACE = {
    n: v => cf(`<rect width="50" height="70" rx="8.5" fill="#fff"/><rect x="3" y="3" width="44" height="64" rx="5.5" fill="#fffdf5"/><circle cx="25" cy="35" r="17.8" fill="hsl(${HUES[v]}, 90%, 92%)"/>${tx(46, 31, `hsl(${HUES[v]}, 75%, 42%)`, v, -0.9)}`),
    m: v => cf(`<rect width="50" height="70" rx="8.5" fill="#fff3c2"/><rect x="3" y="3" width="44" height="64" rx="5.5" fill="${v === 'x2' ? '#ff9f1c' : '#ffd23f'}"/>${tx(43, 23, v === 'x2' ? '#4a2300' : '#5b3b00', v === 'x2' ? '×2' : v)}`),
    a: v => cf(`<rect width="50" height="70" rx="8.5" fill="url(#g-${v}) ${{ freeze: '#2a8eeb', flip3: '#f0536a', second: '#8d4bf0' }[v]}"/>${RIM}` + (v === 'freeze' ? tx(37.5, 22, '#fff', '❄') + tx(49.6, 6.75, '#fff', 'FREEZE', 0.14)
      : tx(34, 22, '#fff', v === 'flip3' ? '×3' : '♥') + tx(46.2, 6.75, '#fff', v === 'flip3' ? 'FLIP' : 'SECOND', 0.14) + tx(53.3, 6.75, '#fff', v === 'flip3' ? 'THREE' : 'CHANCE', 0.14))),
    // A Chaos card: the same card as Freeze and friends, in its own colour, with a dark name plate so the family is easy to tell apart.
    c: k => k === '?' ? cf(`<rect width="50" height="70" rx="8.5" fill="url(#g-q) #2c1b52"/><rect x="3" y="3" width="44" height="64" rx="5.5" fill="url(#p-chs) none"/><rect x="1.5" y="1.5" width="47" height="67" rx="7" fill="none" stroke="#c77dff" stroke-width="3"/>${tx(46, 31, '#c77dff', '?')}`)
      : cf(`<rect width="50" height="70" rx="8.5" fill="url(#g-${k}) ${CH[k].c}"/><rect x="3" y="3" width="44" height="64" rx="5.5" fill="url(#p-chs) none"/><path d="M3 48h44v13.500a5.500 5.500 0 0 1-5.500 5.500h-33a5.500 5.500 0 0 1-5.500-5.500z" fill="#150d2f"/>${RIM}<svg x="11.500" y="11" width="27" height="27" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round" style="color:#fff">${ICON[k].replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg>${tx(60.800, CH[k].n.length > 5 ? 7.6 : 9.200, '#fff', CH[k].n.toUpperCase(), CH[k].n.length > 5 ? 0.3 : 0.5)}`),
    back: cf('<rect width="50" height="70" rx="8.5" fill="#fff"/><rect x="3.5" y="3.5" width="43" height="63" rx="5" fill="url(#p-back) #5a3fd6"/>'),
  };
  const chCard = (k, cls = '', i = 0) => `<span class="cd ch ${cls}" style="--c:${k === '?' ? '#c77dff' : CH[k].c};${lay(i)}">${FACE.c(k)}</span>`;
  const lay = i => `--i:${i};--r:${(i * 37 + 11) % 27 - 13}deg;--y:${(i * 13) % 9 + 2}%`;   // where a card lands when its owner busts
  const num = (v, fresh, i = 0) => `<span class="cd${fresh ? ' new' : ''}" style="${lay(i)}">${FACE.n(v)}</span>`;
  const modc = (v, cls = '', i = 0) => `<span class="cd mod ${cls}" style="${lay(i)}">${FACE.m(v)}</span>`;
  const actc = (v, cls = '', i = 0) => `<span class="cd act ${cls}" style="${lay(i)}">${FACE.a(v)}</span>`;
  // Everything a player has on the table, in one row as in the live game: numbers, then a divider, then bonus cards and Second Chance.
  const row = p => { const a = p.nums.map((v, i) => num(v, i === p.fresh, i)), b = [...p.mods.map((m, i) => modc(m, '', a.length + i)), ...(p.sc ? [actc('second', '', a.length + p.mods.length)] : [])]; return a.join('') + (a.length && b.length ? '<i class="sep"></i>' : '') + b.join(''); };
  // The card size for a row: the biggest that fits its box in one, two or three lines.
  function fitRow(el, minPer, centred) {
    const kids = [...el.children], si = kids.findIndex(k => k.classList.contains('sep')), n = kids.filter(k => k.classList.contains('cd')).length; el.style.padding = ''; if (!n) return;
    const a = si < 0 ? n : si, b = n - a, sep = si < 0 ? null : kids[si]; if (sep) sep.classList.remove('brk');
    const W = el.clientWidth - 1, H = el.clientHeight, G = 0.12, cap = centred ? el.closest('.me').clientHeight * 0.36 : 1e9; let w = 0, cols = n, lines = 1;
    for (let r = 1; r <= 3; r++) {   // another line only when it buys clearly bigger cards; with two kinds of card the line breaks between them
      let per = Math.ceil(n / r), brk = r > 1 && b > 0; if (brk) { per = 1; while (Math.ceil(a / per) + Math.ceil(b / per) > r) per++; }
      const fit = Math.max(minPer, per), x = Math.min(cap, W / (fit + (fit - 1) * G + (sep && r === 1 ? 0.4 : 0)), H / (1.46 * r + G * (brk ? r : r - 1)));
      if (x > w * 1.18) { w = x; cols = per; lines = r; }
    }
    w = Math.max(8, Math.floor(w * 10) / 10); el.style.setProperty('--w', w + 'px'); if (sep && lines > 1) sep.classList.add('brk');
    // keep the lines even: no room for one more card than its share on any line
    const spare = Math.floor(W - (cols + (cols - 1) * G) * w - 0.6 * w); if (lines > 1 && spare > 0) el.style.padding = centred ? `0 ${spare / 2}px` : `0 ${spare}px 0 0`;
  }
  const fitRows = () => { for (const el of g.querySelectorAll('.me .nums')) fitRow(el, 2, true); for (const el of g.querySelectorAll('.tile .nums')) fitRow(el, 3, false); };
  const other = c => c.k === 'c' ? chCard(c.v, 'new') : c.k === 'n' ? num(c.v, true) : c.k === 'm' ? modc(c.v, 'new') : actc(c.v, 'new');
  // Snow lying on the top edge with icicles hanging from it: long at the corners, short over the name.
  const ICICLES = (() => {
    const tips = [[2, 26], [7, 12], [12, 20], [18, 8], [24, 13], [31, 6], [38, 10], [45, 5], [52, 9], [59, 15], [66, 7], [73, 11], [80, 6], [87, 17], [93, 11], [98, 27]];
    let d = 'M0 5', hl = '';
    tips.forEach(([x, len], i) => { const w = 2.6 + (i % 3) * 0.5; d += ` L${x - w} 6 Q${x - w * 0.35} ${6 + len * 0.55} ${x} ${6 + len} Q${x + w * 0.35} ${6 + len * 0.55} ${x + w} 6`; hl += `M${x - w * 0.4} 8 L${x - 0.2} ${4 + len * 0.8} `; });
    d += ' L100 5 Q100 0 96 0 Q90 -2.5 82 0 Q72 -3 62 -.5 Q50 -3.5 38 -.5 Q28 -3 18 0 Q10 -2.5 4 0 Q0 0 0 5Z';
    return `<svg viewBox="0 0 100 36" preserveAspectRatio="none"><defs><linearGradient id="icg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".25" stop-color="#e3f6ff"/><stop offset="1" stop-color="#6fc3f7"/></linearGradient></defs><path d="${d}" fill="url(#icg)" stroke="#bfe9ff" stroke-width=".5" vector-effect="non-scaling-stroke"/><path d="${hl}" stroke="#fff" stroke-width="1.2" stroke-linecap="round" fill="none" opacity=".9" vector-effect="non-scaling-stroke"/></svg>`;
  })();
  // An emoji-style skull: round, pale, big dark eyes, little nose, a few teeth. Drawn here so it looks the same on every phone.
  const SKULL = `<svg viewBox="0 0 100 100" stroke-linejoin="round" stroke-linecap="round"><defs><radialGradient id="skg" cx=".38" cy=".28" r=".85"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#eceef1"/><stop offset="1" stop-color="#b9bfc8"/></radialGradient><radialGradient id="ske" cx=".5" cy=".4" r=".7"><stop offset="0" stop-color="#3a3d46"/><stop offset="1" stop-color="#121318"/></radialGradient></defs>
    ${[[13, 26, 87, 90], [87, 26, 13, 90]].map(([x1, y1, x2, y2]) => { const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy), nx = -dy / l * 4.8, ny = dx / l * 4.8; const k = [[x1, y1], [x2, y2]].map(([x, y]) => `<circle cx="${x + nx}" cy="${y + ny}" r="6"/><circle cx="${x - nx}" cy="${y - ny}" r="6"/>`).join(''); return `<g fill="#7d838d" stroke="#7d838d" stroke-width="5">${k}<path d="M${x1} ${y1}L${x2} ${y2}" stroke-width="13"/></g><g fill="#dfe2e7">${k}</g><path d="M${x1} ${y1}L${x2} ${y2}" stroke="#dfe2e7" stroke-width="8.5"/>`; }).join('')}
    <path d="M50 7 C25 7 9 24 9 46 C9 58 14 67 23 72 L23 80 Q23 93 36 93 L64 93 Q77 93 77 80 L77 72 C86 67 91 58 91 46 C91 24 75 7 50 7Z" fill="url(#skg)" stroke="#7d838d" stroke-width="2.5"/>
    <path d="M22 30 Q29 15 46 12" stroke="#fff" stroke-width="4" fill="none" opacity=".9"/>
    <ellipse cx="32.500" cy="48" rx="12.500" ry="14.500" fill="url(#ske)"/><ellipse cx="67.500" cy="48" rx="12.500" ry="14.500" fill="url(#ske)"/>
    <circle class="eye" cx="32.5" cy="49" r="5" fill="#ff2b3d"/><circle class="eye" cx="67.5" cy="49" r="5" fill="#ff2b3d"/><circle cx="30.8" cy="47.2" r="1.4" fill="#ffd0d4"/><circle cx="65.8" cy="47.2" r="1.4" fill="#ffd0d4"/>
    <path d="M50 60 C47 65 43.500 68 44.500 71 C45.500 73.500 49 73.500 50 70.500 C51 73.500 54.500 73.500 55.500 71 C56.500 68 53 65 50 60Z" fill="#1c1d24"/>
    <path d="M38 81 V93 M46 81 V93 M54 81 V93 M62 81 V93" stroke="#7d838d" stroke-width="2.600" fill="none"/></svg>`;
  function fx(p) {
    if (p.status === 'frozen') return `<div class="fx ice"><span class="lab">FROZEN +${p.banked}</span></div><div class="icicles">${ICICLES}</div>`;
    if (p.status === 'busted') return `<div class="fx dead"><div class="skull">${SKULL}</div><span class="lab">BUSTED</span></div>`;
    if (p.status === 'banked') return `<div class="fx vault"><i></i><i></i><div class="wheel"></div><span class="lab">+${p.banked}<small>${p.flip7 ? 'FLIP 7' : 'BANKED'}</small></span></div>`;
    return '';
  }
  // what the play test's effects read from its game state
  const S = { over: false, turn: -1, players: [], deck: { length: 0 }, say: ['', ''], seen: null, log: [] }, drawLog = () => {};   // the play test redrew its own log after a reshuffle; here the log is drawn from the server's
  const A = { on: true, ctx: null, last: {} };
  function unlock() {
    if (!A.ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; A.ctx = new C(); const cp = A.ctx.createDynamicsCompressor(); A.g = A.ctx.createGain(); A.g.gain.value = A.on ? 0.9 : 0; A.g.connect(cp); cp.connect(A.ctx.destination);
      const len = A.ctx.sampleRate; A.nb = A.ctx.createBuffer(1, len, len); const d = A.nb.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; }
    if (A.ctx.state === 'suspended') A.ctx.resume();
    return A.ctx;
  }
  addEventListener('pointerdown', unlock, { passive: true });
  function tone(f, at, dur, type, vol, f2, atk) { const c = A.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (atk || 0.006)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(A.g); o.start(t); o.stop(t + dur + 0.05); }
  function noise(at, dur, vol, freq, type, q, f2) { const c = A.ctx, t = c.currentTime + at, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = A.nb; s.loop = true; fl.type = type || 'bandpass'; fl.frequency.setValueAtTime(freq, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur); fl.Q.value = q || 1; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(fl); fl.connect(g); g.connect(A.g); s.start(t, Math.random()); s.stop(t + dur + 0.05); }
  // struck metal: partials that are not in tune with each other, so it clangs instead of singing
  function metal(f, at, dur, vol) { [[1, 1, 'square'], [2.76, 0.6, 'triangle'], [5.4, 0.4, 'triangle'], [8.93, 0.22, 'sine'], [11.3, 0.12, 'sine']].forEach(([m, v, type], i) => tone(f * m, at, dur / (1 + i * 0.55), type, vol * v * (type === 'square' ? 0.35 : 1))); }
  const SFX = {
    card(d) { noise(d, 0.22, 0.16, 900, 'bandpass', 0.8, 4200); noise(d + 0.3, 0.05, 0.3, 2600, 'highpass'); tone(520, d + 0.3, 0.09, 'triangle', 0.12, 260); },
    myturn(d) { tone(784, d, 0.3, 'sine', 0.16); tone(1175, d + 0.11, 0.45, 'sine', 0.16); },
    // ice: a cold rush, a spray of sharp crackles, then glassy chimes ringing out
    frozen(d) { noise(d, 0.55, 0.2, 5200, 'bandpass', 1.2, 900); for (let i = 0; i < 16; i++) noise(d + 0.06 + Math.random() * 0.5, 0.025, 0.2 + Math.random() * 0.15, 3500 + Math.random() * 4500, 'highpass');
      [2093, 2637, 3136, 3951, 2794].forEach((f, i) => { tone(f, d + 0.18 + i * 0.07, 0.9, 'sine', 0.07); tone(f * 1.005, d + 0.18 + i * 0.07, 0.7, 'triangle', 0.03); }); tone(190, d + 0.1, 0.5, 'sine', 0.22, 70); },
    // bust: a heavy thud, bones rattling, and a sagging two-note "wah waaah"
    busted(d) { d += 0.3; tone(150, d, 0.4, 'sine', 0.5, 38); noise(d, 0.16, 0.35, 320, 'lowpass');
      [0.16, 0.23, 0.29, 0.37, 0.43].forEach((t, i) => tone(1100 - i * 120 + Math.random() * 80, d + t, 0.05, 'triangle', 0.16, 600));
      tone(233, d + 0.5, 0.3, 'sawtooth', 0.11, 220); tone(117, d + 0.5, 0.3, 'square', 0.05, 110); tone(196, d + 0.85, 0.75, 'sawtooth', 0.12, 138); tone(98, d + 0.85, 0.75, 'square', 0.05, 69); },
    // bank: two steel doors clang shut, the wheel grinds round on metal teeth, then two heavy bolts go ka-CHUNK
    banked(d) { d += 0.28;
      metal(92, d, 0.9, 0.3); metal(141, d + 0.035, 0.7, 0.22); tone(70, d, 0.35, 'sine', 0.55, 34); noise(d, 0.12, 0.45, 900, 'lowpass'); noise(d, 0.3, 0.12, 3200, 'bandpass', 6);
      for (let i = 0, t = 0.14; i < 8; i++, t += 0.07) { metal(520 + (i % 3) * 90, d + t, 0.07, 0.07); noise(d + t, 0.018, 0.16, 2600, 'bandpass', 4); tone(180, d + t, 0.03, 'square', 0.06, 120); }
      noise(d + 0.14, 0.55, 0.05, 700, 'bandpass', 3, 400);
      [0.74, 0.9].forEach((t, i) => { tone(i ? 82 : 110, d + t, 0.22, 'square', 0.16, 45); tone(60, d + t, 0.3, 'sine', 0.5, 30); noise(d + t, 0.07, 0.4, 500, 'lowpass'); metal(i ? 210 : 260, d + t, 0.5, 0.12); }); },
    flip7(d) { [523, 659, 784, 1047, 1319, 1568, 2093].forEach((f, i) => { tone(f, d + 0.3 + i * 0.07, 0.4, 'triangle', 0.14); tone(f * 2, d + 0.3 + i * 0.07, 0.3, 'sine', 0.05); }); noise(d + 0.8, 0.9, 0.1, 6000, 'highpass'); },
    tap() { tone(660, 0, 0.06, 'triangle', 0.1, 440); },
    // a riffle shuffle: a run of card ticks speeding up, twice, then the deck squared off on the table
    shuffle(d) { for (let r = 0; r < 2; r++) for (let i = 0, t = 0; i < 16; i++, t += 0.03 - i * 0.001) noise(d + r * 0.42 + t, 0.02, 0.14 + i * 0.006, 2200 + i * 150, 'bandpass', 2); tone(140, d + 0.86, 0.12, 'sine', 0.3, 70); noise(d + 0.86, 0.05, 0.25, 1200, 'lowpass'); },
    chaosget(d) { [440, 554, 740, 988].forEach((f, i) => tone(f, d + i * 0.06, 0.25, 'triangle', 0.1)); noise(d + 0.1, 0.4, 0.05, 7000, 'highpass'); },
    // a card is played: a dark swell and a three-note sting
    cast(d) { noise(d, 0.4, 0.2, 300, 'bandpass', 1.5, 3200); tone(110, d, 0.5, 'sawtooth', 0.08, 220); [466, 587, 698].forEach((f, i) => { tone(f, d + 0.3 + i * 0.03, 0.5, 'triangle', 0.11); tone(f * 2, d + 0.3 + i * 0.03, 0.3, 'sine', 0.04); }); },
    peek(d) { tone(620, d, 0.14, 'sine', 0.14, 930); tone(930, d + 0.16, 0.2, 'sine', 0.14, 1400); tone(1865, d + 0.34, 0.6, 'sine', 0.06); tone(2794, d + 0.38, 0.5, 'sine', 0.03); },
    dodge(d) { noise(d, 0.28, 0.3, 3200, 'bandpass', 1.4, 500); tone(880, d, 0.22, 'triangle', 0.1, 260); noise(d + 0.24, 0.22, 0.2, 600, 'bandpass', 1.4, 2800); },
    swap(d) { noise(d, 0.3, 0.22, 600, 'bandpass', 1.2, 3000); noise(d + 0.08, 0.3, 0.22, 3000, 'bandpass', 1.2, 600); tone(392, d + 0.42, 0.1, 'triangle', 0.16, 784); tone(523, d + 0.52, 0.12, 'triangle', 0.16, 1047); },
    // fire: a whoosh of flame, crackling, a low roar
    burn(d) { noise(d, 0.7, 0.3, 300, 'lowpass', 0.7, 2600); tone(80, d, 0.7, 'sawtooth', 0.12, 50); for (let i = 0; i < 18; i++) noise(d + 0.05 + Math.random() * 0.8, 0.02, 0.15 + Math.random() * 0.15, 1500 + Math.random() * 3000, 'bandpass', 3); noise(d + 0.6, 0.5, 0.08, 5000, 'highpass'); },
    // sneaking up on tiptoe, then the snatch
    steal(d) { [311, 349, 392, 466].forEach((f, i) => { tone(f, d + i * 0.11, 0.07, 'triangle', 0.16); tone(f / 2, d + i * 0.11, 0.06, 'sine', 0.1); }); noise(d + 0.5, 0.14, 0.35, 6500, 'bandpass', 1.5, 1200); tone(1245, d + 0.62, 0.4, 'sine', 0.12); tone(1661, d + 0.68, 0.4, 'sine', 0.08); },
    // a shove: wind-up, heavy hit, and a slide whistle of protest
    force(d) { noise(d, 0.14, 0.15, 500, 'bandpass', 1, 2500); tone(210, d + 0.14, 0.28, 'sine', 0.55, 45); noise(d + 0.14, 0.09, 0.45, 900, 'lowpass'); metal(160, d + 0.14, 0.25, 0.08); tone(620, d + 0.3, 0.3, 'sawtooth', 0.06, 230); },
    // a game-show buzzer and a rubber stamp
    nope(d) { tone(156, d, 0.42, 'square', 0.14); tone(147, d, 0.42, 'square', 0.14); tone(78, d, 0.42, 'sawtooth', 0.12); tone(120, d + 0.46, 0.25, 'sine', 0.5, 42); noise(d + 0.46, 0.08, 0.4, 700, 'lowpass'); },
  };
  function sfx(name, d = 0) { if (!A.on || !unlock()) return; const now = performance.now(); if (now - (A.last[name] || 0) < 140) return; A.last[name] = now; try { SFX[name](d); } catch (e) {} }

  // ---------- motion: things that fly between places on the screen ----------
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const box = el => { const r = el.getBoundingClientRect(), o = phone.getBoundingClientRect(); return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height, cx: r.left - o.left + r.width / 2, cy: r.top - o.top + r.height / 2 }; };
  // The deck leans toward whoever is playing.
  function aim() {
    const dk = g.querySelector('.deck'), t = !S.over && g.querySelector(`[data-pi="${S.turn}"]`); if (!dk) return;
    if (!t) { dk.style.rotate = ''; dk.style.translate = ''; return; }
    const a = box(dk), b = box(t), dx = b.cx - a.cx, dy = b.cy - a.cy, len = Math.hypot(dx, dy) || 1;
    dk.style.translate = `${dx / len * 7}px ${dy / len * 7}px`; dk.style.rotate = `${Math.max(-14, Math.min(14, dx / len * 14 * (dy > 0 ? -1 : 1)))}deg`;
  }
  function burst(el, kind, n) {
    if (still || !el) return; const b = box(el);
    const pal = { snow: ['#fff', '#d9f3ff', '#9fe2ff'], bone: ['#f4eedd', '#ff4d5e', '#8a8794'], gold: ['#ffd23f', '#fff2a0', '#ffb400'], fire: ['#ffd23f', '#ff9d00', '#ff4d1e', '#ffe9a8'], chaos: ['#c77dff', '#22e0ff', '#ff5d8f'], party: ['#ffd23f', '#ff5d8f', '#2ee6c5', '#22e0ff', '#fff'] }[kind];
    for (let i = 0; i < n; i++) { const d = document.createElement('i'); d.className = 'pt'; const sz = 4 + Math.random() * 6, ang = Math.random() * Math.PI * 2, dist = (0.5 + Math.random()) * Math.max(b.w, b.h) * (kind === 'party' ? 1.4 : 0.7);
      d.style.cssText = `width:${sz}px;height:${kind === 'snow' ? sz : sz * 0.6}px;background:${pal[i % pal.length]};${kind === 'snow' ? 'border-radius:50%;' : ''}`; phone.appendChild(d);
      const x0 = b.cx + (Math.random() - 0.5) * b.w * 0.5, y0 = b.cy + (Math.random() - 0.5) * b.h * 0.4;
      d.animate([{ transform: `translate(${x0}px,${y0}px) rotate(0deg) scale(0)`, opacity: 1 }, { transform: `translate(${x0 + Math.cos(ang) * dist * 0.6}px,${y0 + Math.sin(ang) * dist * 0.6}px) rotate(200deg) scale(1)`, opacity: 1, offset: 0.35 }, { transform: `translate(${x0 + Math.cos(ang) * dist}px,${y0 + Math.sin(ang) * dist + (kind === 'fire' ? -70 : kind === 'snow' ? 26 : 46)}px) rotate(520deg) scale(.6)`, opacity: 0 }], { duration: 700 + Math.random() * 600, delay: kind === 'party' ? 250 : 320, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'backwards' }).onfinish = () => d.remove(); }
  }
  const BITS = {
    cash: i => `<svg viewBox="0 0 30 16" width="${22 + i % 3 * 5}"><rect x=".8" y=".8" width="28.400" height="14.400" rx="2" fill="#2fbf71" stroke="#0c6b3a" stroke-width="1.6"/><rect x="3.500" y="3.500" width="23" height="9" rx="1" fill="none" stroke="#b9f5d2" stroke-width="1"/><circle cx="15" cy="8" r="3.600" fill="#b9f5d2"/><path d="M15 5.500v5M16.500 6.700q-1.500-1-2.800 0t1.300 1.300 1.300 1.300-2.800 0" stroke="#0c6b3a" stroke-width=".9" fill="none"/></svg>`,
    rose: i => i % 5 === 0 ? `<svg viewBox="0 0 24 24" width="20"><path d="M12 21C6 21 3 16 4 11c1-4 5-7 8-7s7 3 8 7c1 5-2 10-8 10Z" fill="#c2123c" stroke="#6e0a22" stroke-width="1.200"/><path d="M12 6c-3 2-4 5-2 8 2 2 5 1 5-2s-3-3-4-1 1 3 2 2" fill="none" stroke="#ff8fa8" stroke-width="1.300" stroke-linecap="round"/></svg>` : `<svg viewBox="0 0 20 24" width="${11 + i % 4 * 3}"><path d="M10 1C3 7 1 14 4 19c3 5 9 5 12 0 3-5 1-12-6-18Z" fill="${['#e11d48', '#be123c', '#fb7185', '#9f1239'][i % 4]}" stroke="#6e0a22" stroke-width=".8"/><path d="M10 4q-2 8 0 17" stroke="#ffb3c1" stroke-width=".8" fill="none" opacity=".7"/></svg>`,
    snow: i => `<svg viewBox="-12 -12 24 24" width="${12 + i % 4 * 5}" stroke="#fff" stroke-width="1.700" stroke-linecap="round" fill="none"><g id="a"><path d="M0-10V10M-3.500-7.500L0-4.500l3.500-3M-3.500 7.500L0 4.500l3.500 3"/></g><use href="#a" transform="rotate(60)"/><use href="#a" transform="rotate(120)"/></svg>`,
  };
  // A shower over the whole screen, falling from the top.
  function shower(kind, n, slow) {
    if (still) return; const W = phone.clientWidth, H = phone.clientHeight;
    for (let i = 0; i < n; i++) { const d = document.createElement('i'); d.className = 'pt bit'; d.innerHTML = BITS[kind](i + (slow ? Math.floor(Math.random() * 9) : 0)); phone.appendChild(d);
      const x = Math.random() * W, sway = (Math.random() - 0.5) * W * 0.3, r0 = Math.random() * 360, spin = (Math.random() - 0.5) * (kind === 'snow' ? 240 : 900), dur = (slow ? 4200 : 1700) + Math.random() * 1500;
      d.animate([{ transform: `translate(${x}px,-40px) rotate(${r0}deg)`, opacity: 1 }, { transform: `translate(${x + sway}px,${H * 0.5}px) rotate(${r0 + spin * 0.5}deg)`, opacity: 1, offset: 0.5 }, { transform: `translate(${x - sway * 0.4}px,${H + 40}px) rotate(${r0 + spin}deg)`, opacity: slow ? 0.6 : 0.9 }], { duration: dur, delay: slow ? 0 : 300 + Math.random() * 500, easing: 'linear', fill: 'backwards' }).onfinish = () => d.remove(); }
  }
  // While I am out of the round, my surroundings keep the mood going.
  setInterval(() => { if (document.hidden || !phone) return; const e = phone.dataset.env; if (e === 'frozen') shower('snow', 2, true); else if (e === 'banked' && Math.random() < 0.5) shower('cash', 1, true); else if (e === 'busted' && Math.random() < 0.4) shower('rose', 1, true); }, 450);
  function call(text, col) { if (still) return; const d = document.createElement('div'); d.className = 'call'; d.textContent = text; d.style.fontSize = Math.min(13, 125 / text.length) + 'cqmin'; if (col) d.style.color = col; phone.appendChild(d); setTimeout(() => d.remove(), 1150); }
  function flash(col) { if (still) return; const d = document.createElement('div'); d.className = 'flash'; d.style.background = `radial-gradient(circle, transparent 35%, ${col} 100%)`; phone.appendChild(d); setTimeout(() => d.remove(), 1100); }
  const hostOf = i => g.querySelector(`[data-pi="${i}"]`);
  // A face-up card (or any bit of HTML) flies in an arc from one player to another.
  function flyFace(html, from, to, dur = 560) {
    if (still || !from || !to) return; const a = box(from), b = box(to), f = document.createElement('span'); f.className = 'fly ff'; f.innerHTML = html; phone.appendChild(f);
    const mx = (a.cx + b.cx) / 2, my = Math.min(a.cy, b.cy) - 50;
    f.animate([{ transform: `translate(${a.cx - 20}px,${a.cy - 28}px) rotate(0deg) scale(.7)` }, { transform: `translate(${mx - 20}px,${my - 28}px) rotate(200deg) scale(1.5)`, offset: 0.5 }, { transform: `translate(${b.cx - 20}px,${b.cy - 28}px) rotate(360deg) scale(.7)` }], { duration: dur, easing: 'cubic-bezier(.4,0,.5,1)' }).onfinish = () => f.remove();
  }
  function jolt(el, hard) { if (still || !el) return; el.animate([{ transform: 'none' }, { transform: hard ? 'translateY(12%) rotate(5deg) scale(.9)' : 'translateX(-7%) rotate(-5deg)' }, { transform: hard ? 'translateY(-4%) rotate(-2deg)' : 'translateX(5%) rotate(3deg)' }, { transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.3,1.6,.5,1)' }); }
  // The played card takes the middle of the screen for a moment.
  function cast(k, who) { if (still) return; const d = document.createElement('div'); d.className = 'cast'; d.style.setProperty('--c', CH[k].c); d.innerHTML = `${chCard(k)}<b>${CH[k].n.toUpperCase()}</b><small>${esc(who)}</small>`; phone.appendChild(d); setTimeout(() => d.remove(), 1100); }
  function play(evs) {
    for (const e of evs) {
      const host = e.pi != null ? g.querySelector(`[data-pi="${e.pi}"]`) : null;
      if (e.t === 'card') {   // a card leaves the deck, flies to the player and turns over there
        sfx('card'); const dk = g.querySelector('.deck'), to = host && (host.querySelector('.cd.new') || host.querySelector('.nums') || host); if (still || !dk || !to) continue;
        const a = box(dk), b = box(to), f = document.createElement('span'); f.className = 'cd back fly'; f.innerHTML = FACE.back; f.style.width = a.w + 'px'; phone.appendChild(f);
        const sc = Math.max(0.2, Math.min(1.4, (to.classList.contains('cd') ? b.w : a.w * 0.4) / a.w));
        f.animate([{ transform: `translate(${a.x}px,${a.y}px) rotate(0deg) scale(1)` }, { transform: `translate(${(a.x + b.cx - a.w / 2) / 2}px,${Math.min(a.y, b.cy - a.h / 2) - 26}px) rotate(-14deg) scale(${(1 + sc) / 2 + 0.15})`, offset: 0.55 }, { transform: `translate(${b.cx - a.w / 2}px,${b.cy - a.h / 2}px) rotate(8deg) scale(${sc})` }], { duration: 300, easing: 'cubic-bezier(.4,0,.6,1)' }).onfinish = () => f.remove();
      } else if (e.t === 'frozen') { sfx('frozen'); burst(host, 'snow', 16); shower('snow', e.pi === 0 ? 46 : 22); if (e.pi === 0) { flash('#9fe2ffcc'); call('FROZEN!'); } }
      else if (e.t === 'busted') { sfx('busted'); burst(host, 'bone', 12); shower('rose', e.pi === 0 ? 46 : 22); if (e.pi === 0) { flash('#ff2b3dcc'); call('BUSTED!'); g.classList.remove('rumble'); void g.offsetWidth; g.classList.add('rumble'); } }
      else if (e.t === 'banked') { if (!evs.some(x => x.t === 'flip7')) sfx('banked'); burst(host, 'gold', e.pi === 0 ? 22 : 12); if (!evs.some(x => x.t === 'flip7') || e.f7) shower('cash', e.pi === 0 ? 46 : 22); }
      else if (e.t === 'flip7') { sfx('flip7'); burst(g, 'party', 70); call('FLIP 7!'); }
      else if (e.t === 'shuffle') { sfx('shuffle'); call('DECK SHUFFLED', '#22e0ff'); const dk = g.querySelector('.deck'); if (dk && !still) dk.animate([{ transform: 'none' }, { transform: 'rotate(-14deg) scale(1.15)' }, { transform: 'rotate(12deg) scale(1.15)' }, { transform: 'rotate(-8deg) scale(1.1)' }, { transform: 'rotate(6deg)' }, { transform: 'none' }], { duration: 800 }); S.say = ['Deck shuffled', `${S.deck.length} cards in the deck`]; S.seen = S.say; S.log.push({ a: 'Deck shuffled', b: `${S.deck.length} cards in the deck` }); const sy = g.querySelector('.say'); if (sy) sy.innerHTML = `<b>Deck shuffled</b>${S.deck.length} cards in the deck`; drawLog(); }
      else if (e.t === 'myturn') { sfx('myturn', 0.2); call('YOUR TURN'); }
      else if (e.t === 'cast') { sfx('cast'); cast(e.k, S.players[e.pi].name); burst(host, 'chaos', 12); }
      else if (e.t === 'chaosget') { sfx('chaosget', 0.3); burst(host, 'chaos', 10); }
      else if (e.t === 'peek') { sfx('peek'); }
      else if (e.t === 'dodge') { sfx('dodge'); if (host && !still) host.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateX(-30%) skewX(16deg)', opacity: 0.45, offset: 0.3 }, { transform: 'translateX(26%) skewX(-14deg)', opacity: 0.45, offset: 0.62 }, { transform: 'none', opacity: 1 }], { duration: 560, easing: 'ease-in-out' }); }
      else if (e.t === 'swap') { sfx('swap'); flyFace(num(e.va), hostOf(e.b), hostOf(e.a)); flyFace(num(e.vb), hostOf(e.a), hostOf(e.b)); burst(hostOf(e.a), 'gold', 8); burst(hostOf(e.b), 'gold', 8); }
      else if (e.t === 'burn') { sfx('burn'); burst(host, 'fire', 34); if (host && !still) { const b = box(host), f = document.createElement('span'); f.className = 'fly ff'; f.innerHTML = num(e.v); phone.appendChild(f); f.animate([{ transform: `translate(${b.cx - 20}px,${b.cy - 28}px) scale(1.6)`, filter: 'brightness(1.8) sepia(1) saturate(4) hue-rotate(-20deg)', opacity: 1 }, { transform: `translate(${b.cx - 20}px,${b.cy - 40}px) scale(1.5) rotate(-6deg)`, filter: 'brightness(.25)', opacity: 1, offset: 0.55 }, { transform: `translate(${b.cx - 14}px,${b.cy + 30}px) scale(.5) rotate(25deg)`, filter: 'brightness(0)', opacity: 0 }], { duration: 950, easing: 'ease-in' }).onfinish = () => f.remove(); } }
      else if (e.t === 'steal') { sfx('steal'); setTimeout(() => { flyFace(e.html, hostOf(e.b), hostOf(e.a), 420); jolt(hostOf(e.b)); }, 480); }
      else if (e.t === 'give') { sfx('chaosget'); setTimeout(() => flyFace(e.html, hostOf(e.b), hostOf(e.a), 420), 200); }
      else if (e.t === 'force') { sfx('force'); setTimeout(() => jolt(hostOf(e.b), true), 140); }
      else if (e.t === 'nope') { sfx('nope'); call('NOPE!', '#ff4d5e'); flash('#ff2b3dcc'); jolt(host); }
    }
  }


  // The special avatars, names and boxes are styled by the site's own stylesheet: copy those rules (and every animation) inside.
  function vipCSS() {
    let out = '';
    for (const sheet of document.styleSheets) {
      let rules; try { rules = sheet.cssRules; } catch (e) { continue; }
      for (const r of rules) {
        if (r.type === CSSRule.KEYFRAMES_RULE) out += r.cssText + '\n';
        else if (r.type === CSSRule.STYLE_RULE && /vip|(^|[\s,>+~])\.av\b|\.face\b|\.sp-/.test(r.selectorText)) out += r.cssText + '\n';
        else if (r.type === CSSRule.MEDIA_RULE && /vip/.test(r.cssText)) out += r.cssText + '\n';
      }
    }
    return out;
  }
  function fit() {
    if (!phone) return;
    const r = phone.getBoundingClientRect(), land = r.width > r.height;
    if (land !== phone.classList.contains('land')) { phone.classList.toggle('land', land); if (M) render(M); } else fitAll();
  }
  function fitAll() {
    fitRows();
    for (const w of g.querySelectorAll('.avw')) w.style.setProperty('--z', (parseFloat(getComputedStyle(w).fontSize) * 1.7 / 32).toFixed(3));
  }
  // A card that was just pulled: it turns up over the deck for a moment, then flies to whoever pulled it. The real card in their box stays
  // hidden until the copy lands, so it is never in two places.
  const flights = [];
  function hideFlights() {
    const now = performance.now();
    for (let i = flights.length - 1; i >= 0; i--) { const f = flights[i]; if (now >= f.until) { flights.splice(i, 1); continue; } const host = hostOf(f.pi), el = host && host.querySelectorAll('.nums .cd')[f.idx]; if (el) el.style.visibility = 'hidden'; }
  }
  function drawCard(e) {
    sfx('card'); const host = hostOf(e.pi), dk = g.querySelector('.deck'); if (still || !host || !dk) return;
    const HOLD = 520, FLY = 380, a = box(dk), real = e.idx >= 0 ? host.querySelectorAll('.nums .cd')[e.idx] : null, t = box(real || host);
    if (real) { flights.push({ pi: e.pi, idx: e.idx, until: performance.now() + HOLD + FLY }); real.style.visibility = 'hidden'; }
    const f = document.createElement('span'); f.className = 'fly'; f.style.width = a.w + 'px'; f.innerHTML = other(e.c).replace(' new', ''); if (f.firstElementChild) f.firstElementChild.style.width = '100%'; phone.appendChild(f);
    const x0 = a.x, y0 = a.y - a.h * 0.12, sc = real ? Math.max(0.2, t.w / a.w) : 0.4, x1 = t.cx - a.w / 2, y1 = t.cy - a.h / 2;
    f.animate([{ transform: `translate(${a.x}px,${a.y}px) scale(.7)`, opacity: 0 }, { transform: `translate(${x0}px,${y0}px) scale(1.34)`, opacity: 1, offset: 0.14 }, { transform: `translate(${x0}px,${y0}px) scale(1.28)`, opacity: 1, offset: HOLD / (HOLD + FLY) },
      { transform: `translate(${x1}px,${y1}px) scale(${sc})`, opacity: real ? 1 : 0 }], { duration: HOLD + FLY, easing: 'cubic-bezier(.4,0,.5,1)' }).onfinish = () => {
      f.remove(); const h2 = hostOf(e.pi), el = h2 && e.idx >= 0 ? h2.querySelectorAll('.nums .cd')[e.idx] : null;
      if (el) { el.style.visibility = ''; el.animate([{ transform: 'scale(1.2)' }, { transform: 'none' }], { duration: 220, easing: 'ease-out' }); } };
  }
  function setLog(on) { logOpen = on; if (phone) phone.classList.toggle('logopen', on); if (on && logp) logp.scrollTop = 0; }
  function mount(el, h) {
    hooks = h || {}; M = null; seenSay = ''; seenStatus = {}; flights.length = 0; logOpen = false;
    root = el.attachShadow({ mode: 'open' });
    root.innerHTML = `<link rel="stylesheet" href="table.css"><style>${vipCSS()}</style>${DEFS}<div id="phone" style="visibility:hidden"><div id="scroll"><div id="g"></div><div id="logp"></div></div></div>`;
    phone = root.querySelector('#phone'); g = root.querySelector('#g'); logp = root.querySelector('#logp');
    // nothing is shown until the table's styles are in, so it never appears unstyled
    const show = () => { if (phone) { phone.style.visibility = ''; fit(); } };
    root.querySelector('link').addEventListener('load', show); root.querySelector('link').addEventListener('error', show); setTimeout(show, 2500);
    phone.addEventListener('click', e => {
      const b = e.target.closest('button');
      // the log is a drawer: the narration in the middle opens it, a tap anywhere outside closes it
      if (logOpen && !(e.target.closest('#logp') && !(b && b.dataset.a === 'log'))) { setLog(false); return; }
      if (!b) return;
      if (b.dataset.a === 'log') return setLog(!logOpen);
      if (b.dataset.act) return hooks[b.dataset.act] && hooks[b.dataset.act]();
      if (b.dataset.hc) return hooks.card && hooks.card(b.dataset.hc);
      if (b.dataset.a) return hooks[b.dataset.a] && hooks[b.dataset.a](b.dataset.pid);
      if (b.classList.contains('kick') && !b.classList.contains('pick')) return hooks.kick && hooks.kick(b.dataset.pid);
      if (b.classList.contains('pick')) return hooks.target && hooks.target(b.dataset.pid);
    });
    if (!mount.wired) { mount.wired = true; addEventListener('resize', fit); }
    clearInterval(tmIv); tmIv = setInterval(() => { const e = tmEnd && g && g.querySelector('.tm'); if (e) e.textContent = Math.max(0, Math.ceil((tmEnd - performance.now()) / 1000)) + 's'; }, 250);   // the seconds left on the turn timer
    fit();
  }
  function render(m) {
    if (!phone) return; M = m;
    const land = phone.classList.contains('land'), me = m.players[0], others = m.players.slice(1), n = others.length;
    const cols = land ? (n <= 3 ? 1 : n <= 6 ? 2 : 3) : (n <= 1 ? 1 : n <= 4 ? 2 : 3);
    phone.classList.toggle('mine', !!m.mine); phone.classList.toggle('chaos', !!m.chaos); phone.dataset.env = m.over || me.status === 'active' ? '' : me.status;
    const sayKey = m.say.join('|'), fresh = sayKey !== seenSay; seenSay = sayKey;
    A.on = !!m.sound; if (A.g) A.g.gain.value = A.on ? 0.9 : 0;
    S.over = m.over; S.turn = m.players.findIndex(p => p.turn); S.players = m.players; S.deck.length = m.deck;
    const evs = [];   // a player who has just been frozen, busted or banked gets the full treatment: sound, a burst, a shower
    const cls = (p, pi) => { const was = seenStatus[p.id]; seenStatus[p.id] = p.status; const ch = was && was !== p.status && p.status !== 'active'; if (ch) evs.push({ t: p.status, pi, f7: p.flip7 }); return `${p.status} s-${p.raw}${ch ? ' enter' : ''}${p.box || ''}${p.off ? ' off' : ''}`; };
    const hd = (p, big) => `<div class="hd"><span class="avw">${p.av}</span>${p.nm}${p.dealer ? '<span class="dl" title="Dealer">D</span>' : ''}<span class="tot">${big ? `Total <b>${p.total}</b>` : p.total}</span></div>`;
    // my Chaos cards are a small stack in my panel; tapping it opens them with what each one does
    const tray = !m.over && m.hand.length ? `<button class="tray" data-a="tray" aria-label="You hold ${m.hand.length} Chaos card${m.hand.length > 1 ? 's' : ''}. Tap to bring ${m.hand.length > 1 ? 'them' : 'it'} out">${m.hand.length > 1 ? `<span class="tc under">${chCard('?')}</span>` : ''}<span class="tc">${chCard('?')}</span><b class="tn">${m.hand.length}</b></button>` : '';
    // while the game waits on a player who is away, the host is offered the way to remove them
    const acts = m.canAct ? `<button data-act="hit">HIT</button><button class="stay" data-act="stay">STAY</button>` : m.kick ? `<div class="wait"><span>${esc(m.kick.name)} is away</span><button class="kb" data-a="kick" data-pid="${esc(m.kick.pid)}">Kick</button></div>` : `<div class="wait">${esc(m.wait)}</div>`;
    tmEnd = m.timer ? performance.now() + m.timer.left : 0;
    const tm = m.timer ? `<em class="tm${m.timer.mine ? ' mine' : ''}">${Math.ceil(m.timer.left / 1000)}s</em>` : '';
    g.innerHTML = `
      <div class="top"><span class="brand">FLIP<span>7</span></span><span class="chip">Round <b>${m.round}</b>${m.rev ? `<i class="rv" title="The turn goes the other way">${ICON.reverse}</i>` : ''}</span><span class="chip">Goal <b>${m.goal}</b></span><span class="sp"></span><button class="snd q" data-a="rules" aria-label="How to play">?</button><button class="snd${m.sound ? '' : ' off'}" data-a="snd" aria-label="Sound"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4Z" fill="#fff"/><path class="w" d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/><path class="x" d="M17 9l5 6M22 9l-5 6"/></svg></button><button class="snd q" data-a="leave" aria-label="Leave the game">✕</button></div>
      <div class="me seat ${cls(me, 0)}" data-pi="0"><div class="in">${hd(me, true)}
        <div class="nums">${row(me) || '<span class="hint">No cards yet</span>'}</div>
        <div class="ft">${tray}<span class="rs"><small>This round</small>${me.score}</span></div>
      </div>${fx(me)}</div>
      <div class="mid"><div class="deck"><span class="cd back">${FACE.back}</span><span class="cd back">${FACE.back}</span><span class="cd back">${FACE.back}</span><b class="cnt${m.deck <= 10 ? ' low' : ''}">${m.deck}<small>left</small></b>${m.peek && !m.over ? `<div class="pk${m.peek.mine ? ' mine' : ''}">${m.peek.mine && m.peek.c ? other(m.peek.c).replace(' new', '') : ''}<em>${ICON.peek}</em></div>` : ''}</div>
        <button class="say${fresh ? ' pop' : ''}" data-a="log" aria-label="Open the log"><b>${esc(m.say[0])}${tm}</b>${esc(m.say[1])}<i class="lg">Log ▾</i></button></div>
      <div class="others" style="--cols:${cols}">${others.map((p, i) => `<button class="tile seat ${cls(p, i + 1)}${p.turn ? ' turn' : ''}${p.pick ? ' pick' : ''}${p.kick ? ' kick' : ''}" data-pid="${esc(p.id)}" data-pi="${i + 1}"><div class="in">${hd(p)}
        <div class="nums">${row(p)}</div>
        <div class="ft"><span class="pips">${'<i></i>'.repeat(p.handN)}</span><span class="rs">${p.status === 'active' ? p.score : ''}</span></div>
      </div>${fx(p)}${p.tag ? `<span class="afkb">${p.tag}${p.kick ? ' · tap to kick' : ''}</span>` : ''}</button>`).join('')}</div>
      <div class="acts">${acts}</div>`;
    const kind = t => t === 'bust' ? 'r' : t === 'freeze' ? 'b' : t === 'stay' || t === 'flip7' || t === 'win' ? 'g' : t === 'chaos' || t === 'nope' ? 'p' : '';
    logp.innerHTML = `<button class="lh" data-a="log"><b>Log</b><span>Close ▾</span></button>${[...m.log].reverse().map(e => e.type === 'round' ? `<div class="sep">${esc(e.text)}</div>` : `<div class="ln ${kind(e.type)}">${esc(e.text)}</div>`).join('')}`;
    fitAll(); aim(); hideFlights();
    for (const e of m.evs || []) { if (e.t === 'steal' || e.t === 'give') e.html = e.item === 'second' ? actc('second') : modc(e.item); evs.push(e); }
    for (const e of evs) if (e.t === 'card') drawCard(e);
    try { play(evs.filter(e => e.t !== 'card' && (e.pi == null || e.pi >= 0) && (e.a == null || (e.a >= 0 && e.b >= 0)))); } catch (err) { console.error('table effect', err); }   // an effect must never stop the table from updating
  }
  function unmount() { root = phone = g = logp = null; M = null; clearInterval(tmIv); tmEnd = 0; }
  return { mount, update: render, unmount, mounted: () => !!phone };
})();
