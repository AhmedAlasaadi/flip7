// The game table. Its look, card faces and status looks (ice, skull, vault) come from the Chaos play test; app.js feeds it the game from the
// server. It lives in a shadow root, so its styles (table.css) and the rest of the site's never touch.
window.Table = (() => {
  'use strict';
  let root = null, phone = null, g = null, logp = null, hooks = {}, M = null, seenSay = '', seenStatus = {};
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
      : cf(`<rect width="50" height="70" rx="8.5" fill="url(#g-${k}) ${CH[k].c}"/><rect x="3" y="3" width="44" height="64" rx="5.5" fill="url(#p-chs) none"/><path d="M3 48h44v13.500a5.500 5.500 0 0 1-5.500 5.500h-33a5.500 5.500 0 0 1-5.500-5.500z" fill="#150d2f"/>${RIM}<svg x="11.500" y="11" width="27" height="27" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round" style="color:#fff">${ICON[k].replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg>${tx(60.800, 9.200, '#fff', CH[k].n.toUpperCase(), 0.5)}`),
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
  function mount(el, h) {
    hooks = h || {}; M = null; seenSay = ''; seenStatus = {};
    root = el.attachShadow({ mode: 'open' });
    root.innerHTML = `<link rel="stylesheet" href="table.css"><style>${vipCSS()}</style>${DEFS}<div id="phone" style="visibility:hidden"><div id="scroll"><div id="g"></div><div id="logp"></div></div></div>`;
    phone = root.querySelector('#phone'); g = root.querySelector('#g'); logp = root.querySelector('#logp');
    // nothing is shown until the table's styles are in, so it never appears unstyled
    const show = () => { if (phone) { phone.style.visibility = ''; fit(); } };
    root.querySelector('link').addEventListener('load', show); root.querySelector('link').addEventListener('error', show); setTimeout(show, 2500);
    phone.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.act) return hooks[b.dataset.act] && hooks[b.dataset.act]();
      if (b.dataset.hc) return hooks.card && hooks.card(b.dataset.hc);
      if (b.dataset.a) return hooks[b.dataset.a] && hooks[b.dataset.a]();
      if (b.classList.contains('pick')) return hooks.target && hooks.target(b.dataset.pid);
    });
    if (!mount.wired) { mount.wired = true; addEventListener('resize', fit); }
    fit();
  }
  function render(m) {
    if (!phone) return; M = m;
    const land = phone.classList.contains('land'), me = m.players[0], others = m.players.slice(1), n = others.length;
    const cols = land ? (n <= 3 ? 1 : n <= 6 ? 2 : 3) : (n <= 1 ? 1 : n <= 4 ? 2 : 3);
    phone.classList.toggle('mine', !!m.mine); phone.classList.toggle('chaos', !!m.chaos); phone.dataset.env = m.over || me.status === 'active' ? '' : me.status;
    const sayKey = m.say.join('|'), fresh = sayKey !== seenSay; seenSay = sayKey;
    const cls = p => { const was = seenStatus[p.id]; seenStatus[p.id] = p.status; return `${p.status} s-${p.raw}${was && was !== p.status && p.status !== 'active' ? ' enter' : ''}${p.box || ''}${p.off ? ' off' : ''}`; };
    const hd = (p, big) => `<div class="hd"><span class="avw">${p.av}</span>${p.nm}${p.dealer ? '<span class="dl" title="Dealer">D</span>' : ''}<span class="tot">${big ? `Total <b>${p.total}</b>` : p.total}</span></div>`;
    const hand = !m.over && m.hand.length ? `<div class="hand${m.hand.length > 1 ? ' two' : ''}">${land ? '<small>Your Chaos cards<br>Tap one to play it</small>' : ''}${m.hand.map(k => `<button class="hk" data-hc="${k}" style="--c:${CH[k].c}" aria-label="${CH[k].n}">${chCard(k)}</button>`).join('')}</div>` : '';
    const acts = m.canAct ? `<button data-act="hit">HIT</button>${land ? '' : hand}<button class="stay" data-act="stay">STAY</button>` : `<div class="wait">${esc(m.wait)}</div>${land ? '' : hand}`;
    g.innerHTML = `
      <div class="top"><span class="brand">FLIP<span>7</span></span><span class="chip">Round <b>${m.round}</b></span><span class="chip">Goal <b>${m.goal}</b></span><span class="sp"></span><button class="snd q" data-a="rules" aria-label="How to play">?</button><button class="snd${m.sound ? '' : ' off'}" data-a="snd" aria-label="Sound"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4Z" fill="#fff"/><path class="w" d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/><path class="x" d="M17 9l5 6M22 9l-5 6"/></svg></button><button class="snd q" data-a="leave" aria-label="Leave the game">✕</button></div>
      <div class="me seat ${cls(me)}" data-pi="0"><div class="in">${hd(me, true)}
        <div class="nums">${row(me) || '<span class="hint">No cards yet</span>'}</div>
        <div class="ft"><span class="rs"><small>This round</small>${me.score}</span></div>
      </div>${fx(me)}</div>
      <div class="mid"><div class="deck"><span class="cd back">${FACE.back}</span><span class="cd back">${FACE.back}</span><span class="cd back">${FACE.back}</span><b class="cnt${m.deck <= 10 ? ' low' : ''}">${m.deck}<small>left</small></b>${m.peek && !m.over ? `<div class="pk${m.peek.mine ? ' mine' : ''}">${m.peek.mine && m.peek.c ? other(m.peek.c).replace(' new', '') : ''}<em>${ICON.peek}</em></div>` : ''}</div>
        ${m.last ? `<div class="last">${other(m.last)}</div>` : ''}
        <div class="say${fresh ? ' pop' : ''}"><b>${esc(m.say[0])}</b>${esc(m.say[1])}</div></div>
      <div class="others" style="--cols:${cols}">${others.map((p, i) => `<button class="tile seat ${cls(p)}${p.turn ? ' turn' : ''}${p.pick ? ' pick' : ''}" data-pid="${esc(p.id)}" data-pi="${i + 1}"><div class="in">${hd(p)}
        <div class="nums">${row(p)}</div>
        <div class="ft"><span class="pips">${'<i></i>'.repeat(p.handN)}</span><span class="rs">${p.status === 'active' ? p.score : ''}</span></div>
      </div>${fx(p)}</button>`).join('')}</div>
      <div class="more">Log ⌄</div>
      <div class="acts">${acts}</div>${land ? hand : ''}`;
    g.classList.toggle('hashand', land && !!hand);
    const kind = t => t === 'bust' ? 'r' : t === 'freeze' ? 'b' : t === 'stay' || t === 'flip7' || t === 'win' ? 'g' : t === 'chaos' || t === 'nope' ? 'p' : '';
    logp.innerHTML = `<h3>Log</h3>${[...m.log].reverse().map(e => e.type === 'round' ? `<div class="sep">${esc(e.text)}</div>` : `<div class="ln ${kind(e.type)}">${esc(e.text)}</div>`).join('')}`;
    fitAll();
  }
  function unmount() { root = phone = g = logp = null; M = null; }
  return { mount, update: render, unmount, mounted: () => !!phone };
})();
