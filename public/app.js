'use strict';
(() => {
  const $ = s => document.querySelector(s);
  const app = $('#app');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem('flip7.' + k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem('flip7.' + k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem('flip7.' + k); } catch (e) {} },
  };
  const HUES = [200, 30, 95, 330, 175, 265, 12, 215, 140, 290, 50, 350, 235];
  // Chaos mode: the cards, their colours and what they do (the first seven in the same words as the tutorial).
  const CH = {
    peek: ['Peek', '#22e0ff', 'Look at the top card of the deck before you decide. Only you see it. Does not use your turn.'],
    dodge: ['Dodge', '#2ee6c5', 'Skip this turn without staying. You are still in the round.'],
    swap: ['Swap', '#ff9d00', "Trade one of your number cards for another player's."],
    burn: ['Burn', '#ff6a3d', 'Destroy one of your own number cards. Less risk, fewer points. Does not use your turn.'],
    steal: ['Steal', '#c77dff', "Take another player's Second Chance or bonus card."],
    force: ['Force', '#ff5d8f', 'Make another player hit right now.'],
    shuffle: ['Shuffle', '#4f8cff', 'Shuffle the deck, so nobody knows what comes next. Does not use your turn.'],
    reverse: ['Reverse', '#43c463', 'The turn goes the other way for the rest of the round. You skip this turn.'],
    bottom: ['Bottom', '#e0aa1e', 'Hit, but take the bottom card of the deck instead of the top one.'],
    alter: ['Alter', '#df58d6', 'Look at the top three cards and put them back in any order. Only you see them. Does not use your turn.'],
    nope: ['Nope', '#ff4d5e', 'Cancels a Freeze, Flip Three, Swap, Steal or Force aimed at you. It offers itself when you need it.'],
  };
  // How many of each are in the deck (the server's deck is built from the same numbers; a test keeps the two lists equal).
  const CH_N = { peek: 3, dodge: 3, swap: 3, burn: 2, steal: 3, force: 3, nope: 3, shuffle: 2, reverse: 2, bottom: 2, alter: 2 };
  const CH_TOTAL = Object.values(CH_N).reduce((a, b) => a + b, 0);
  const NOARG = new Set(['peek', 'dodge', 'shuffle', 'reverse', 'bottom', 'alter']);   // played as they are: nothing to pick first
  const CH_ICON = {
    peek: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3" fill="currentColor" stroke="none"/>',
    dodge: '<path d="M3 18c5 0 4-11 10-11h7"/><path d="M16 3l4 4-4 4"/><path d="M3 7h4M3 12h3" opacity=".6"/>',
    swap: '<path d="M7 4 3 8l4 4M3 8h15M17 12l4 4-4 4M21 16H6"/>',
    burn: '<path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2 4 4 0-3-1-6 0-9Z" fill="currentColor" fill-opacity=".25"/><path d="M12 21a3 3 0 0 1-3-3c0-2 3-3 3-6 2 2 3 4 3 6a3 3 0 0 1-3 3Z" fill="currentColor" stroke="none"/>',
    steal: '<path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V11m0-6a1.5 1.5 0 0 1 3 0V11m0-4.5a1.5 1.5 0 0 1 3 0V14c0 4-2 7.5-6 7.5S6 19 4.5 16L3 13a1.5 1.5 0 0 1 2.6-1.5L8 14.5"/>',
    force: '<path d="M12 2v13M6 9l6 6 6-6"/><path d="M4 21h16" stroke-width="3"/>',
    nope: '<circle cx="12" cy="12" r="9"/><path d="M5.7 5.7l12.6 12.6" stroke-width="2.8"/>',
    shuffle: '<path d="M3 7h3c5 0 7 10 12 10h3M3 17h3c1.8 0 3.2-1.3 4.4-3M13.6 10c1.2-1.7 2.6-3 4.4-3h3"/><path d="M18 4l3 3-3 3M18 14l3 3-3 3"/>',
    reverse: '<path d="M4 9h11a5 5 0 0 1 0 10H9"/><path d="M8 5 4 9l4 4"/>',
    bottom: '<rect x="5" y="3.5" width="14" height="3.6" rx="1.2" opacity=".55"/><rect x="5" y="9.3" width="14" height="3.6" rx="1.2" opacity=".55"/><rect x="4" y="15.1" width="16" height="5.4" rx="1.4" fill="currentColor"/>',
    alter: '<rect x="2.5" y="9" width="5" height="10" rx="1.2"/><rect x="9.5" y="9" width="5" height="10" rx="1.2"/><rect x="16.5" y="9" width="5" height="10" rx="1.2"/><path d="M6 5.5c3.5-2.5 8.5-2.5 12 0M15.2 3.2l2.800 2.3-3.4 1.2"/>',
  };
  const chIcon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${CH_ICON[k]}</svg>`;
  const EFFECT = { freeze: 'Freeze', flip3: 'Flip Three', swap: 'Swap', steal: 'Steal', force: 'Force' };
  const AVATARS = [['🦊', 22], ['🐼', 210], ['🦁', 42], ['🐸', 120], ['🐙', 335], ['🦉', 28], ['🐯', 32], ['🐵', 18], ['🦄', 290], ['🐲', 150], ['🐧', 200], ['🤖', 185]];
  const urlRoom = () => (new URLSearchParams(location.search).get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Special players: a custom name font and avatar frame.
  // The uncles. The name has to say so: "Uncle Ali", "uncle yousef", "عمي علي", "خالي محمد". Plain "Ali" is just Ali.
  // Abdulsalam is tried before Abdulla, and "Mohamed Badi" never gets here: he is matched above.
  const UNC = '(?:uncle|عمي|العم|عم|خالي|الخال|خال)[\\s._-]*';
  const UNCLES = [
    ['abdulsalam', 'abd[aeu]?l?[\\s-]*s+alam|عبد\\s*السلام'],
    ['abdulla', 'abd[aeu]ll?ah?(?![a-z])|عبد\\s*الله'],
    ['yousif', 'y(?:ou|u|o)s{1,2}[eiu]f|يوسف'],
    ['unclemo', 'm[ou]h?am+[ae]d|mohd|محمد'],   // Mohamed, Mohammed, Mohamad, Muhammad…
    ['ali', 'ali(?![a-z])|علي(?![\u0600-\u06ff])'],
  ].map(([key, nm]) => [key, new RegExp(UNC + '(?:' + nm + ')', 'i')]);
  const uncleOf = name => { const u = UNCLES.find(([, re]) => re.test(name)); return u ? u[0] : ''; };
  const VIP_BADGE = { feras: '👑', supa: '⚡', sultan: '🦅', bader: '🎮', mohd: '💬', mrmr: '🎀', srsr: '💅', naz: '🫡', abdul: '🚨', yousif: '☕', unclemo: '🦖', abdulla: '😴', abdulsalam: '🐢', ali: '🧐' };
  const vipKey = name => /feras/i.test(name || '') ? 'feras' : /supa\s*ahmed/i.test(name || '') ? 'supa' : /sultan|سلطان/i.test(name || '') ? 'sultan' : /(m[ou]h?am+[ae]d|mohd|محمد)\s*(badi|بادي)/i.test(name || '') ? 'mohd' : /bader|بدر/i.test(name || '') ? 'bader' : /m[ae]?rm[ae]?r|مرمر/i.test(name || '') ? 'mrmr' : /s[ae]?rs[ae]?r|سرسر/i.test(name || '') ? 'srsr' : /(captain|capt|cpt|cap|كابتن|القبطان)\.?[\s._-]*(naz|ناز)/i.test(name || '') ? 'naz' : uncleOf(name || '') || (/^\s*(abdul|عبدول)\s*$/i.test(name || '') ? 'abdul' : '');   // Abdul means just "Abdul", nothing before or after it
  // Who always has their frame, and who has to be lucky. The seven here are permanent. Anyone else with a special name gets it in about
  // half the rooms they join. The roll is worked out from the room code and the name, so every phone in the room agrees, and with no frame there is no message.
  const ALWAYS = new Set(['supa', 'feras', 'bader', 'sultan', 'mohd', 'abdul', 'naz']), LUCK = 0.5;
  const roll = (code, name) => { let h = 2166136261; for (const ch of code + '|' + name.trim().toLowerCase()) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const vipOf = name => { const v = vipKey(name || ''); return !v || ALWAYS.has(v) || roll(S.invite || '', name || '') < LUCK ? v : ''; };
  const boxCls = name => vipOf(name) === 'supa' ? ' vipbox vipbox-supa' : '';   // the main character gets his own box, not just a frame
  const FERAS_NOTES = [
    'Hey, I made this game because of you LMAOO. Thanks a lot, broski. Have fun!',
    "Good luck in this game! And just because you're a pro, I'm lowering your chances of getting good cards. (I'm joking.)",
    'Damnnn, who are you playing this with other than me? Or are you playing with me? Either way, good luck!',
  ];

  const EGG_NOTE = "Btw, you found the easter egg! If your name is Feras or Ahmed, you get a special message and a custom frame and font for your name, because we're tuff like that.";

  const S = {
    room: null, game: null, you: null, err: '',
    screen: '', modal: null, note: '', overlayAt: 0, fresh: true, lastSeq: 0, sound: store.get('sound') !== false,
    invite: urlRoom(), creating: null, freshJoin: false, sent: false,
    avatar: Math.min(AVATARS.length - 1, Math.max(0, store.get('avatar') == null ? Math.floor(Math.random() * AVATARS.length) : store.get('avatar'))),
    deckRot: 0, renderAt: 0, lastDrawUid: 0, pendingLog: [], wasMine: false,
  };
  const arriving = new Map();   // card uid -> time it lands in the player's row
  const bustSeen = new Set();

  // ---------- networking ----------
  // One socket per room: /ws?room=CODE. Opened when creating/joining, kept alive
  // with automatic reconnects (the saved token restores the seat).
  const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const randomCode = () => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
  let ws = null, retry = 0, pingTimer = null, wantCode = null, firstMsg = null, retryTimer = null;
  const send = m => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };

  function hangUp() {
    wantCode = null; firstMsg = null;
    clearTimeout(retryTimer); clearInterval(pingTimer);
    if (ws) { const old = ws; ws = null; old.onclose = null; try { old.close(); } catch (e) {} }
    $('#net').hidden = true;
  }
  function openRoom(code, msg) {
    hangUp();
    wantCode = code; firstMsg = msg; retry = 0;
    dial();
  }
  function dial() {
    const my = ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws?room=' + wantCode);
    my.onopen = () => {
      retry = 0; S.fresh = true;
      $('#net').hidden = true;
      const sess = store.get('session');
      if (firstMsg) send(firstMsg);
      else if (sess && sess.code === wantCode) send({ t: 'join', token: sess.token, name: sess.name });
      firstMsg = null;
      clearInterval(pingTimer);
      pingTimer = setInterval(() => send({ t: 'ping' }), 20000);
    };
    my.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } onMsg(m); };
    my.onclose = () => {
      if (ws !== my || !wantCode) return;
      clearInterval(pingTimer);
      if (S.room) $('#net').hidden = false;
      retryTimer = setTimeout(dial, Math.min(5000, 500 * ++retry));
    };
  }

  function onMsg(m) {
    if (m.t === 'joined') {
      S.you = m.you; S.err = ''; S.creating = null;
      store.set('session', { code: m.code, token: m.token, name: store.get('name') || '' });
      S.invite = m.code;
      try { history.replaceState(null, '', '?room=' + m.code); } catch (e) {}
      if (S.freshJoin) { S.freshJoin = false; ferasNote(); }
    } else if (m.t === 'state') {
      const prev = S.game;
      S.room = m.room; S.game = m.game; S.you = m.you; S.sent = false;
      // the turn timer: the server says how much is left; from here on our own clock counts it down
      S.wait = m.room.wait ? { pid: m.room.wait.pid, ms: m.room.wait.ms, end: performance.now() + m.room.wait.left } : null;
      if (m.room.ceremony) S.cerT0 = performance.now() - m.room.ceremony.elapsed;
      if (S.game) onGame(prev, S.game); else { S.renderAt = 0; S.pendingLog = []; }
      S.fresh = false;
      scheduleRender();
    } else if (m.t === 'error') {
      if (m.code === 'taken' && S.creating) { openRoom(randomCode(), { t: 'create', name: S.creating, avatar: S.avatar }); return; }
      if (!S.room) {
        if (m.code === 'noroom' || m.code === 'started' || m.code === 'kicked') store.del('session');
        hangUp();
        S.err = m.msg; S.screen = ''; render();
      } else callout(m.msg, 'info');
    } else if (m.t === 'left') {
      goHome();
    } else if (m.t === 'kicked') {
      goHome(); S.err = 'The host removed you from the room.'; render();
    }
  }

  function goHome() {
    hangUp();
    store.del('session');
    S.room = null; S.game = null; S.invite = ''; S.modal = null; S.screen = ''; S.wait = null;
    cerHide(); credClose();
    document.body.classList.remove('my-turn');
    try { history.replaceState(null, '', location.pathname); } catch (e) {}
    render();
  }

  // Welcome notes for certain names when they enter a room; each note is shown only once on this device.
  const NOTES = {
    feras: FERAS_NOTES.map(t => t + ' ' + EGG_NOTE),
    sultan: [
      'يا هلا! بالتوفيق يا خوي، وترى برمجتها عشان تخسر 😂 أمزح',
      'السلطان وصل! وسّعوا الطريق 🦅',
      'يا سلطان لا تسحب واجد، الطمع يضيّع ما جمع 😂',
      'هلا والله بالسلطان، اليوم يومك إن شاء الله',
      'ترى الكروت تحبك اليوم… أو يمكن لا 😏',
      'نصيحة من المبرمج: إذا شفت رقم مكرر، سوّ روحك ما شفته',
      'يا هلا وسهلا، القهوة عليك إذا خسرت ☕',
      'سلطان الطاولة وصل، الباقي يلعبون على المركز الثاني 👑',
    ],
    mohd: [
      'hi msg 310 😉',
      'badi is in the building, everyone else is playing for second 💬',
      'msg 310 called, it said hit one more time 😉',
      'yo badi, the deck told me it likes you today. the deck lies sometimes',
      'reminder: staying is free, busting is embarrassing',
      'badi pulling a flip 7 today? msg 310 says maybe 😏',
      'welcome back badi, try not to bust in the first three cards this time',
      'the red frame is yours only. dont let it go to your head 💬',
    ],
    mrmr: [
      'mrmr has entered the chat. everyone act normal 💖',
      'welcome queen! the cards have been told to behave 🎀',
      'slay first, bank later. actually no, bank first 😂',
      'the pink heart is yours only. its giving princess ✨',
      'mrmr, if you bust we blame the boys',
      'reminder: flipping one more card is not self care 💅',
    ],
    srsr: [
      'srsr is here. the vibe just got better 🦋',
      'welcome bestie! may your cards be cute and your points be high 💅',
      'srsr, a flip 7 would look so good on you ✨',
      'the butterfly says hi. it also says dont bust 🦋',
      'girl. bank your points. we talked about this 😂',
      'if the boys win tonight, it was rigged 💅',
    ],
    naz: [
      'captain on deck! everybody stand up 🫡',
      'welcome captain naz. please steer us away from busting',
      'this is your captain speaking: expect turbulence after card five',
      'captain naz is in command. the cards did not get the memo 😂',
      'a good captain knows when to bank. no pressure 🫡',
      'all hands ready. the captain wants a flip 7 tonight',
    ],
    abdul: [
      'warning: abdul has entered the game 🚨',
      'abdul is here. keep a safe distance from his luck',
      'caution: abdul flips cards like the brakes dont work',
      'the hazard frame is not decoration, abdul. its a public service 🚨',
      'everyone stay calm. abdul says he has a plan',
      'welcome abdul! try to bank at least once tonight 😂',
    ],
    // the uncles: a little trolling from their nephew
    yousif: [
      'welcome uncle yousif! rule one: if you lose, blame the wifi 😂',
      'uncle yousif is here. hide the karak before he finishes it ☕',
      'uncle, a number you already have is NOT your friend. read that twice.',
      'make the font bigger if you cant see the cards. no excuses later 👓',
      'if you win we call it luck. if you lose we call it experience 😏',
      'the kids are winning tonight, uncle yousif. but try, its cute',
      'one more karak, one more card, one more bust. the uncle yousif special ☕',
      'special frame, same old luck. welcome back 😂',
    ],
    unclemo: [
      'welcome uncle mohamed! this is a card game, not whatsapp. no good morning roses here 🌹',
      'uncle mohamed joined. someone show him where the flip button is 😂',
      'back in your day there was no flip 7. and it shows 🦖',
      'uncle, every time you say one more card, you bust. every. time. 💥',
      'its not your turn yet. were just reminding you early so youre ready',
      'the cards dont respect age, uncle. sorry in advance 😅',
      'the dinosaur frame is not a coincidence 🦖',
      'please do not forward this game to 40 groups. just play',
    ],
    abdulla: [
      'welcome uncle abdulla! try not to fall asleep on your turn this time 😴',
      'uncle abdulla is here. somebody wake him when its his turn ⏰',
      'playing after lunch is dangerous for you, uncle. the nap is calling',
      'tip: stop at five cards. yes, we know you wont',
      'tonight we find out who is smarter, the uncle or the kids 😏',
      'winning needs focus, uncle. and focus needs tea ☕',
      'if the screen goes dark its not the game. you fell asleep again',
      'good news: banking your points works even with your eyes closed 😴',
    ],
    abdulsalam: [
      'welcome uncle abdulsalam! take your time. we always wait for you anyway 🐢',
      'uncle abdulsalam joined. everyone get your patience ready 😂',
      'uncle, press the button once. not ten times.',
      'the turtle only won that race once. dont count on it 🐢',
      'today you win inshallah. we said that last week too',
      'if you get lost in the game, call any kid in the house for help 😂',
      'your frame spins slower than the others. we matched it to your turns 🐢',
      'no rush uncle. the round only ends when you finally press something',
    ],
    ali: [
      'welcome uncle ali! the expert has arrived. expert at busting 😂',
      'uncle ali is here. everybody hold your cards tight 🧐',
      'uncle, dont teach us how to play from last place 😏',
      'advice from your nephew: stop BEFORE you bust, not after',
      'reminder: whoever loses pays for dinner 🍽️',
      'your luck today is excellent, uncle ali. for everyone else 😂',
      'yes uncle, we know you had a strategy. it didnt work last time either',
      'the gold frame is for decoration. it does not add points 🧐',
    ],
  };
  const noteKey = name => { const v = vipOf(name); return NOTES[v] ? v : ''; };
  function ferasNote() {
    const who = noteKey(store.get('name'));
    if (!who) return;
    const seenNotes = store.get(who + 'Notes') || [];
    const left = NOTES[who].map((_, i) => i).filter(i => !seenNotes.includes(i));
    if (!left.length) return;
    const pick = left[Math.floor(Math.random() * left.length)];
    store.set(who + 'Notes', [...seenNotes, pick]);
    S.note = NOTES[who][pick]; S.noteWho = who;
    S.modal = 'note';
  }

  // ---------- reactions to game updates ----------
  const isMine = g => !!g && ((g.phase === 'turn' && g.turnId === S.you) || (g.phase === 'choose' && g.chooser.ownerId === S.you) || (g.phase === 'nope' && g.nope.pid === S.you));
  const focusPid = g => g.phase === 'turn' ? g.turnId : g.phase === 'nope' ? g.nope.pid : g.phase === 'choose' ? g.chooser.ownerId : g.phase === 'auto' ? (g.flip3 ? g.flip3.pid : g.lastDraw ? g.lastDraw.pid : null) : null;

  function onGame(prev, g) {
    const now = performance.now();
    const drawUid = g.lastDraw ? g.lastDraw.uid : 0;
    if (S.fresh) {
      for (const p of g.players) if (p.status === 'busted') bustSeen.add(g.round + ':' + p.id);
      S.lastSeq = g.log.length ? g.log[g.log.length - 1].n : 0;
      S.lastDrawUid = drawUid; S.pendingLog = []; S.renderAt = 0;
      if (g.phase === 'roundEnd' || g.phase === 'gameOver') S.overlayAt = now;
      return;
    }
    if (g.phase !== 'nope') { S.nopeSent = false; S.nopeAt = 0; } else if (!S.nopeAt) S.nopeAt = now;
    if ((S.modal === 'chaos' || S.modal === 'hand') && (g.phase === 'roundEnd' || g.phase === 'gameOver')) S.modal = null;
    const fresh = g.log.filter(l => l.n > S.lastSeq);
    if (fresh.length) S.lastSeq = fresh[fresh.length - 1].n;
    S.pendingLog.push(...fresh);
    // A new card was pulled: show it face-up at the deck to everyone, then update the table.
    if (drawUid && drawUid !== S.lastDrawUid && !reduced() && $('#deck')) {
      aimDeck(g);
      reveal(g.lastDraw);
      S.renderAt = Math.max(S.renderAt, now + 430);
    }
    S.lastDrawUid = drawUid;
    const ended = g.phase === 'roundEnd' || g.phase === 'gameOver';
    const was = prev && (prev.phase === 'roundEnd' || prev.phase === 'gameOver') && prev.round === g.round;
    if (ended && !was) { S.overlayAt = Math.max(S.renderAt, now) + 1900; setTimeout(render, S.overlayAt - now + 30); }
  }

  let renderTimer = null;
  function scheduleRender() {
    clearTimeout(renderTimer);
    const wait = S.renderAt - performance.now();
    if (wait <= 5) flush(); else renderTimer = setTimeout(flush, wait);
  }
  function flush() {
    const g = S.game;
    for (const l of S.pendingLog.splice(0)) {
      if (tableOK) { tableEvent(g, l); if (l.type === 'win') { sfx('win'); confetti(); } continue; }   // the table makes its own sounds and announcements
      if (l.type !== 'deal') sfx(l.type);
      if (['bust', 'flip7', 'freeze', 'flip3', 'saved', 'win', 'reshuffle'].includes(l.type)) callout(l.text, l.type);
      if (l.type === 'second' && /gives/.test(l.text)) callout(l.text, l.type);
      if (l.type === 'nope' || (l.type === 'chaos' && !/picked up/.test(l.text) && !(g && g.phase === 'nope' && g.nope.pid === S.you))) callout(l.text, l.type);   // the player being asked reads it in the prompt
      if (l.type === 'flip7' || l.type === 'win') confetti();
    }
    const mine = isMine(g);
    if (mine && !S.wasMine) { if (!tableOK) sfx('turn'); else if (g.phase === 'turn') (S.tableEvs || (S.tableEvs = [])).push({ t: 'myturn' }); try { navigator.vibrate && navigator.vibrate(60); } catch (e) {} }
    S.wasMine = mine;
    document.title = mine ? '▶ Your turn — Flip 7' : 'Flip 7 — play online with friends';
    render();
    syncCeremony();
    syncCredits();
  }

  // ---------- awards ceremony ----------
  // The server owns the timeline (which award, and when it started); this just plays the
  // matching scene at the right offset, so everyone watches the same thing together.
  const cer = { el: null, run: null, idx: -9, replay: null };
  const cerOver = () => { const g = S.game, c = S.room && S.room.ceremony; return !g || !g.awards || !g.awards.length || !c || c.done || S.cerDismissed; };
  const audioFor = () => (S.sound && ac && ac.state === 'running') ? ac : null;
  function cerEl() {
    if (cer.el) return cer.el;
    const el = document.createElement('div');
    el.id = 'cer'; el.hidden = true;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Awards ceremony');
    el.innerHTML = '<canvas aria-hidden="true"></canvas><div class="cer-top"></div><div class="cer-stat" aria-live="polite"></div>'
      + '<div class="cer-ctl"><button class="btn ghost small" data-c="skip">Skip animation</button><button class="btn ghost small" data-c="all">Skip all</button><button class="btn ghost small" data-c="mute" aria-label="Mute"></button></div>';
    document.body.appendChild(el);
    el.addEventListener('click', ev => {
      const b = ev.target.closest('[data-c]'); if (!b) return;
      if (b.dataset.c === 'skip') { if (cer.run) cer.run.skip(); if (!cer.replay) send({ t: 'cskip', idx: cer.idx }); }
      else if (b.dataset.c === 'all') { if (cer.replay) cerHide(); else { S.cerDismissed = true; send({ t: 'cskipall' }); cerHide(); } render(); syncCredits(); }
      else { S.sound = !S.sound; store.set('sound', S.sound); b.textContent = S.sound ? '🔊' : '🔇'; if (cer.run && cer.run.setMuted) cer.run.setMuted(!S.sound); }
    });
    return (cer.el = el);
  }
  function cerShow(i, offset) {
    const g = S.game, a = g.awards[i], sc = Awards.SCENES[a.key], info = pInfo(a.pid), el = cerEl();
    el.hidden = false; document.body.classList.add('in-cer');
    const top = el.querySelector('.cer-top'), stat = el.querySelector('.cer-stat');
    top.innerHTML = `<div class="cer-count">Award ${i + 1} of ${g.awards.length}</div><div class="cer-rare" aria-hidden="true">★ ★ ★ ★ ★</div><h2 class="cer-title">${sc.title}</h2><p class="cer-sub">${sc.sub}</p>`;
    top.classList.remove('go'); void top.offsetWidth; top.classList.add('go');
    stat.classList.remove('on');
    stat.innerHTML = `<span class="cer-icon">${sc.icon}</span><span class="cer-who">${nameHTML(info.name, a.pid === S.you ? ' (you)' : '')}<span class="cer-line">${esc(a.stat)}</span></span>`;
    el.querySelector('[data-c=all]').textContent = cer.replay ? 'Close' : 'Skip all';
    el.querySelector('[data-c=mute]').textContent = S.sound ? '🔊' : '🔇';
    if (cer.run) cer.run.stop();
    cer.idx = i;
    const ranked = [...g.players].sort((x, y) => y.total - x.total).map(p => ({ name: pInfo(p.id).name, me: p.id === a.pid }));
    cer.run = Awards.play({
      canvas: el.querySelector('canvas'), key: a.key, data: { name: info.name, stat: a.stat, ladder: ranked }, offset: Math.max(0, offset), still: reduced(), audio: audioFor,
      onReveal: () => stat.classList.add('on'),
      onEnd: () => { if (!cer.replay) return; const next = cer.replay.shift(); if (next == null) { cerHide(); render(); syncCredits(); } else cerShow(next, 0); },
    });
  }
  function cerHide() {
    if (cer.run) { cer.run.stop(); cer.run = null; }
    if (cer.el) cer.el.hidden = true;
    cer.idx = -9; cer.replay = null;
    if (!cred.open) document.body.classList.remove('in-cer');
  }
  function syncCeremony() {
    const g = S.game, c = S.room && S.room.ceremony;
    if (!g || g.phase !== 'gameOver') { S.cerDismissed = false; cerHide(); return; }
    if (cer.replay) return;
    if (cerOver() || c.idx < 0 || !g.awards[c.idx]) { cerHide(); return; }
    if (cer.idx !== c.idx) cerShow(c.idx, performance.now() - S.cerT0);
  }
  function replayAwards(list) { if (!S.game || !S.game.awards) return; if (cred.tune) { cred.tune.stop(); cred.tune = null; } cer.replay = list.slice(1); cerShow(list[0], 0); }

  // ---------- end credits ----------
  // After the ceremony: one picture of the whole night (awards + standings) that can be saved or
  // shared, with its own music, and Play again. The room only reopens when the host asks for it.
  const cred = { el: null, open: false, key: '', blob: null, cards: [], tune: null, pressed: false, linger: false, said: '' };
  function credEl() {
    if (cred.el) return cred.el;
    const el = document.createElement('div');
    el.id = 'credits'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'End credits');
    el.innerHTML = '<div class="cr-scroll"><img id="crimg" alt=""><p class="cr-hint">Tap an award to watch it again</p></div>'
      + '<div class="cr-bar"><p id="crmsg" aria-live="polite"></p><div class="cr-row">'
      + '<button class="btn ghost small" data-k="save">⬇ Save picture</button><button class="btn ghost small" data-k="share">Share</button>'
      + '<button class="btn primary small" data-k="again">Play again</button></div><div class="cr-row">'
      + '<button class="btn ghost small" data-k="replay">▶ Ceremony</button><button class="btn ghost small" data-k="mute" aria-label="Music"></button><button class="btn ghost small" data-k="leave">Leave</button></div></div>';
    document.body.appendChild(el);
    const say = m => { el.querySelector('#crmsg').textContent = m; };
    el.addEventListener('click', async ev => {
      const img = ev.target.closest('#crimg');
      if (img && S.game && S.game.awards) {   // which award card was tapped?
        const r = img.getBoundingClientRect(), fx = (ev.clientX - r.left) / r.width, fy = (ev.clientY - r.top) / r.height;
        const hit = cred.cards.find(k => fx >= k.x && fx <= k.x + k.w && fy >= k.y && fy <= k.y + k.h);
        if (hit) replayAwards([hit.i]);
        return;
      }
      const b = ev.target.closest('[data-k]'); if (!b || b.disabled) return;
      const k = b.dataset.k;
      if (k === 'save' && cred.blob) {
        try { const a = document.createElement('a'); a.href = URL.createObjectURL(cred.blob); a.download = 'flip7-awards.png'; document.body.appendChild(a); a.click(); a.remove(); say('Saved to your downloads. On a phone you can also press and hold the picture.'); }
        catch (e) { say('Press and hold the picture to save it.'); }
      } else if (k === 'share' && cred.blob) {
        try {
          const file = new File([cred.blob], 'flip7-awards.png', { type: 'image/png' });
          if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Flip 7 awards', text: 'Our Flip 7 awards' }); return; }
        } catch (e) { if (e && e.name === 'AbortError') return; }
        say('Sharing is not available in this browser. Use Save picture and send it yourself.');
      } else if (k === 'again') {
        if (!S.game) { credClose(); return; }          // the room is already open: just walk in
        cred.pressed = true; send({ t: 'again' }); credSync();
      } else if (k === 'replay') { if (S.game && S.game.awards) replayAwards(S.game.awards.map((_, i) => i)); }
      else if (k === 'mute') { S.sound = !S.sound; store.set('sound', S.sound); b.textContent = S.sound ? '🔊' : '🔇'; if (cred.tune) cred.tune.setMuted(!S.sound); }
      else if (k === 'leave') { credClose(); if (ws && ws.readyState === 1) send({ t: 'leave' }); else goHome(); }
    });
    return (cred.el = el);
  }
  function credSync() {   // the Play again button and the line above it follow the room
    if (!cred.open || !S.room) return;
    const el = credEl(), btn = el.querySelector('[data-k=again]'), msg = el.querySelector('#crmsg'), r = S.room;
    const me = r.players.find(p => p.id === S.you) || {}, host = r.hostId === S.you, hostName = (r.players.find(p => p.id === r.hostId) || {}).name || 'the host';
    const waiting = r.players.filter(p => p.again && p.connected).length;
    el.querySelector('[data-k=replay]').hidden = !S.game;
    el.querySelector('.cr-hint').hidden = !S.game;
    let text = '';
    if (!S.game) { btn.disabled = false; btn.textContent = 'Join the room'; text = `${hostName} has reopened the room.`; }
    else if (host) { btn.disabled = false; btn.textContent = 'Play again'; text = waiting ? `${waiting} ${waiting === 1 ? 'player is' : 'players are'} waiting for you to reopen the room.` : 'You are the host: Play again reopens the room for everyone.'; }
    else if (me.again) { btn.disabled = true; btn.textContent = 'Waiting for host…'; text = `You're in. Waiting for ${hostName} to reopen the room (${waiting} ready).`; }
    else { btn.disabled = false; btn.textContent = 'Play again'; text = waiting ? `${waiting} ready for another game.` : ''; }
    msg.textContent = text;
  }
  async function credOpen() {
    const g = S.game, r = S.room, el = credEl();
    el.hidden = false; cred.open = true; cred.linger = false; document.body.classList.add('in-cer');
    el.querySelector('[data-k=mute]').textContent = S.sound ? '🔊' : '🔇';
    if (!cred.tune) cred.tune = Awards.music(audioFor);
    const key = r.code + ':' + g.round + ':' + g.winnerId;
    credSync();
    if (cred.key === key) return;
    cred.key = key; cred.pressed = false; cred.blob = null;
    const img = el.querySelector('#crimg'); img.removeAttribute('src');
    const players = [...g.players].sort((a, b) => b.total - a.total).map(p => { const i = pInfo(p.id); return { name: i.name, emoji: (AVATARS[i.avatar] || AVATARS[0])[0], total: p.total }; });
    const awards = g.awards.map(a => ({ key: a.key, name: pInfo(a.pid).name, stat: a.stat }));
    try {
      const cv = await Awards.poster({ awards, players, sub: `Room ${r.code} · ${g.round} ${g.round === 1 ? 'round' : 'rounds'} · ${new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`, foot: location.host + ' · Flip 7 with friends' });
      if (cred.key !== key) return;
      cred.cards = cv._cards || [];
      img.alt = 'Flip 7 awards. ' + awards.map(a => Awards.SCENES[a.key].title + ': ' + a.name).join('; ') + '. Final standings: ' + players.map((p, i) => (i + 1) + '. ' + p.name + ' ' + p.total).join(', ');
      cred.blob = await new Promise(res => cv.toBlob(res, 'image/png'));
      if (cred.key === key && cred.blob) img.src = URL.createObjectURL(cred.blob);
    } catch (e) { console.error('credits poster', e); }
  }
  function credClose() {
    if (cred.tune) { cred.tune.stop(); cred.tune = null; }
    if (cred.el) cred.el.hidden = true;
    cred.open = false; cred.linger = false;
    if (!cer.el || cer.el.hidden) document.body.classList.remove('in-cer');
  }
  function syncCredits() {
    const g = S.game;
    if (cer.replay) return;
    if (g && g.phase === 'gameOver' && g.awards && cerOver()) { if (!cred.open) credOpen(); else { if (!cred.tune) cred.tune = Awards.music(audioFor); credSync(); } return; }
    if (!cred.open) return;
    // The host reopened the room. Whoever asked to play again walks straight in; anyone still
    // looking at the credits stays there until they tap "Join the room".
    if (S.room && !g && !cred.pressed && S.room.hostId !== S.you) { cred.linger = true; credSync(); return; }
    credClose();
  }


  // The pulled card flips face-up over the deck (big, for everyone), then flies to its owner.
  function reveal(d) {
    const spot = $('.deckspot');
    if (!spot) return;
    const r = spot.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'flyer';
    el.style.left = (r.left + r.width / 2) + 'px';
    el.style.top = (r.top + r.height / 2) + 'px';
    el.innerHTML = cardHTML(d, '', true);
    document.body.appendChild(el);
    sfx('deal');
    const T_FLY = 620, T_LAND = 940;
    arriving.set(d.uid, performance.now() + T_LAND);
    setTimeout(() => {
      const target = document.querySelector(`#app [data-uid="${d.uid}"]`) || document.querySelector(`[data-seat="${d.pid}"] .av`);
      if (!target || !el.animate) return;
      const a = el.getBoundingClientRect(), b = target.getBoundingClientRect();
      const gone = !target.hasAttribute('data-uid');   // discarded straight away (e.g. Second Chance used)
      const s = gone ? 0.3 : b.width / a.width;
      const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
      el.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${dx}px,${dy}px) scale(${s})`, opacity: gone ? 0 : 1 }],
        { duration: T_LAND - T_FLY, easing: 'cubic-bezier(.5,0,.25,1)', fill: 'forwards' });
    }, T_FLY);
    setTimeout(() => {
      el.remove();
      arriving.delete(d.uid);
      document.querySelectorAll(`#app [data-uid="${d.uid}"]`).forEach(c => { c.classList.remove('arriving'); c.classList.add('landed'); });
    }, T_LAND);
  }

  // The deck turns to face whoever is being dealt to or is deciding.
  function aimDeck(g) {
    const deck = $('#deck');
    if (!g || !deck) return;
    const pid = focusPid(g);
    const seat = pid && document.querySelector(`[data-seat="${pid}"]`);
    let a;
    if (seat) {
      const s = deck.parentElement.getBoundingClientRect(), r = seat.getBoundingClientRect();
      a = Math.atan2((r.top + r.height / 2) - (s.top + s.height / 2), (r.left + r.width / 2) - (s.left + s.width / 2)) * 180 / Math.PI + 90;
      a = S.deckRot + ((((a - S.deckRot + 180) % 360) + 360) % 360 - 180);   // shortest way round
    } else a = Math.round(S.deckRot / 360) * 360;
    S.deckRot = a;
    deck.style.rotate = a + 'deg';
    deck.classList.toggle('live', !!seat);
    deck.classList.toggle('mine', pid === S.you);
  }

  let calloutTimer = null;
  function callout(text, type) {
    const el = $('#callout');
    el.innerHTML = `<div class="${esc(type)}">${esc(text)}</div>`;
    clearTimeout(calloutTimer);
    calloutTimer = setTimeout(() => { el.innerHTML = ''; }, 2100);
  }

  // ---------- sound ----------
  let ac = null;
  function tone(f, t0, dur, type = 'triangle', vol = 0.12, f2) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, ac.currentTime + t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, ac.currentTime + t0 + dur);
    g.gain.setValueAtTime(vol, ac.currentTime + t0);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + t0 + dur);
    o.connect(g).connect(ac.destination); o.start(ac.currentTime + t0); o.stop(ac.currentTime + t0 + dur + 0.02);
  }
  function sfx(type) {
    if (!S.sound || !ac || ac.state !== 'running') return;
    try {
      if (type === 'deal' || type === 'second') tone(520, 0, 0.09, 'triangle', 0.1, 880);
      else if (type === 'bust') { tone(220, 0, 0.25, 'sawtooth', 0.12, 70); tone(160, 0.12, 0.3, 'sawtooth', 0.1, 50); }
      else if (type === 'stay') { tone(660, 0, 0.1); tone(880, 0.09, 0.16); }
      else if (type === 'freeze') { tone(1400, 0, 0.3, 'sine', 0.1, 500); tone(1900, 0.05, 0.3, 'sine', 0.06, 700); }
      else if (type === 'flip3') { [0, 0.09, 0.18].forEach((t, i) => tone(440 + i * 140, t, 0.09, 'square', 0.06)); }
      else if (type === 'saved') { tone(400, 0, 0.12, 'sine', 0.12, 800); tone(1000, 0.12, 0.22, 'sine', 0.1); }
      else if (type === 'flip7' || type === 'win') { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.09, 0.28, 'triangle', 0.13)); }
      else if (type === 'turn') { tone(784, 0, 0.1, 'sine', 0.1); tone(1047, 0.1, 0.14, 'sine', 0.1); }
      else if (type === 'chaos') { tone(300, 0, 0.16, 'sawtooth', 0.07, 900); tone(900, 0.12, 0.18, 'triangle', 0.09, 1400); }
      else if (type === 'nope') { tone(240, 0, 0.14, 'square', 0.1, 180); tone(170, 0.14, 0.28, 'square', 0.1, 110); }
    } catch (e) {}
  }
  document.addEventListener('pointerdown', () => {
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
    } catch (e) {}
  });

  // ---------- confetti ----------
  const fx = $('#fx'), fctx = fx.getContext('2d');
  let parts = [], raf = 0;
  function confetti() {
    if (reduced()) return;
    fx.width = innerWidth; fx.height = innerHeight;
    const cols = ['#ffd23f', '#ff5d8f', '#2ee6c5', '#7fd8ff', '#b06bff', '#ffffff'];
    for (let i = 0; i < 160; i++) parts.push({ x: innerWidth / 2, y: innerHeight * 0.35, vx: (Math.random() - 0.5) * 16, vy: -Math.random() * 14 - 3, r: Math.random() * 6 + 3, c: cols[i % cols.length], a: Math.random() * 6, life: 0 });
    if (!raf) raf = requestAnimationFrame(tickFx);
  }
  function tickFx() {
    fctx.clearRect(0, 0, fx.width, fx.height);
    parts = parts.filter(p => p.life < 170 && p.y < fx.height + 20);
    for (const p of parts) {
      p.vy += 0.32; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += 0.2; p.life++;
      fctx.save(); fctx.translate(p.x, p.y); fctx.rotate(p.a); fctx.fillStyle = p.c; fctx.globalAlpha = Math.max(0, 1 - p.life / 170);
      fctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); fctx.restore();
    }
    raf = parts.length ? requestAnimationFrame(tickFx) : 0;
    if (!raf) fctx.clearRect(0, 0, fx.width, fx.height);
  }

  // ---------- helpers ----------
  const pInfo = id => (S.room && S.room.players.find(p => p.id === id)) || { name: '—', avatar: 0, connected: true };
  function avatarHTML(name, idx) {
    const a = AVATARS[idx] || AVATARS[0], v = vipOf(name);
    return `<span class="av ${v ? 'vip vip-' + v : ''}" style="--h:${a[1]}">${v === 'supa' ? '<span class="sp-star2"></span><span class="sp-ring"></span><span class="sp-orb"></span>' : ''}<span class="face">${a[0]}</span>${v ? `<span class="badge">${VIP_BADGE[v] || '⭐'}</span>` : ''}</span>`;
  }
  const nameHTML = (name, suffix = '') => { const v = vipOf(name); return `<span class="nm ${v ? 'vipname vipname-' + v : ''}">${esc(name)}${suffix}</span>`; };

  function cardHTML(c, extra = '', loose) {
    let cls = 'card ' + extra, inner = '', style = '';
    if (c.k === 'num') { cls += ' num'; inner = `<b>${c.v}</b>`; style = `--h:${HUES[c.v]};`; }
    else if (c.k === 'mod') { cls += ' mod'; inner = `<b>+${c.v}</b>`; }
    else if (c.k === 'x2') { cls += ' mod x2'; inner = '<b>×2</b>'; }
    else if (c.k === 'freeze') { cls += ' act freeze'; inner = '<i>❄</i><small>FREEZE</small>'; }
    else if (c.k === 'flip3') { cls += ' act flip3'; inner = '<i>×3</i><small>FLIP<br>THREE</small>'; }
    else if (c.k === 'chaos') { cls += ' act chaos' + (c.v ? '' : ' hidden'); inner = c.v ? `<i>${chIcon(c.v)}</i><small>${CH[c.v][0].toUpperCase()}</small>` : '<i>?</i><small>CHAOS</small>'; style = `--c:${c.v ? CH[c.v][1] : '#c77dff'};`; }
    else { cls += ' act second'; inner = '<i>♥</i><small>SECOND<br>CHANCE</small>'; }
    if (!loose && arriving.has(c.uid)) cls += ' arriving';
    const label = c.k === 'num' ? c.v : c.k === 'mod' ? '+' + c.v : c.k === 'x2' ? 'times 2' : c.k === 'freeze' ? 'Freeze' : c.k === 'flip3' ? 'Flip Three' : c.k === 'chaos' ? (c.v ? CH[c.v][0] : 'a Chaos card') : 'Second Chance';
    return `<div class="${cls}" ${loose ? '' : `data-uid="${c.uid}"`} style="${style}" role="img" aria-label="${label}"><div class="ci"><div class="cf">${inner}</div><div class="cb"></div></div></div>`;
  }

  function seatHTML(p, g, me, pos) {
    const info = pInfo(p.id);
    const isTurn = focusPid(g) === p.id;
    const pick = g.phase === 'choose' && g.chooser.ownerId === S.you && g.chooser.targets.includes(p.id);
    const key = g.round + ':' + p.id;
    let cls = `seat s-${p.status}` + boxCls(info.name);
    if (isTurn) cls += ' turn';
    if (pick) cls += ' pick';
    if (!info.connected) cls += ' off';
    if (p.status === 'busted' && !bustSeen.has(key)) { cls += ' just-bust'; bustSeen.add(key); }
    let cards = p.nums.map(c => cardHTML(c)).join('');
    if (p.bustCard) cards += cardHTML(p.bustCard, 'bust');
    const extras = [...p.mods, ...p.acts];
    if (extras.length) cards += (cards ? '<span class="sep"></span>' : '') + extras.map(c => cardHTML(c)).join('');
    if (!cards) cards = '<span class="empty">No cards yet</span>';
    const st = p.flip7 ? ['flip7', 'Flip 7!'] : p.status === 'busted' ? ['busted', 'Busted'] : p.status === 'stayed' ? ['stayed', 'Banked'] : p.status === 'frozen' ? ['frozen', 'Frozen'] : ['active', `${p.nums.length}/7`];
    const tag = pick ? 'button' : 'div';
    return `<${tag} class="${cls}" data-seat="${p.id}" ${pos ? `style="--x:${pos[0]}%;--y:${pos[1]}%"` : ''} ${pick ? `data-act="target" data-pid="${p.id}" aria-label="Choose ${esc(info.name)}"` : ''}>
      <div class="seat-head">${avatarHTML(info.name, info.avatar)}${nameHTML(info.name, me ? ' (you)' : '')}${g.dealerId === p.id ? '<span class="dealer" title="Dealer">D</span>' : ''}<span class="tot">${p.total}<small>pts</small></span></div>
      <div class="cards">${cards}</div>
      <div class="seat-foot"><span class="st ${st[0]}">${st[1]}</span>${g.chaos && !me && p.handN ? `<span class="pips" title="Chaos cards held" aria-label="${p.handN} Chaos card${p.handN > 1 ? 's' : ''} held">${'<i></i>'.repeat(p.handN)}</span>` : ''}<span class="pts">${p.status === 'busted' ? '0' : '+' + p.score}</span></div>
    </${tag}>`;
  }

  function bannerHTML(g) {
    const me = S.you, nm = id => esc(pInfo(id).name);
    const kind = { freeze: 'Freeze', flip3: 'Flip Three', second: 'Second Chance' };
    if (g.phase === 'choose') {
      const c = g.chooser, k = kind[c.card.k];
      const side = `<div class="aside-cards">${cardHTML(c.card)}</div>`;
      if (c.ownerId === me) {
        const what = c.card.k === 'freeze' ? 'They bank their points and are out of the round.' : c.card.k === 'flip3' ? 'They must flip the next three cards.' : 'You already hold one, so it goes to someone else.';
        return `${side}<div class="banner mine"><h2>You drew ${k} — who gets it?</h2><p>${what}</p><div class="targets">${c.targets.map(id => `<button class="btn pink small" data-act="target" data-pid="${id}">${id === me ? 'Myself' : nm(id)}</button>`).join('')}</div></div>`;
      }
      return `${side}<div class="banner"><h2>${nm(c.ownerId)} drew ${k}</h2><p>Choosing who gets it…</p></div>`;
    }
    if (g.phase === 'nope') {
      const what = EFFECT[g.nope.kind];
      if (g.nope.pid === me) return `<div class="banner mine"><h2>${nm(g.nope.byId)} plays ${what} on you</h2><p>${S.nopeSent ? 'Answer sent…' : 'Use your Nope?'}</p></div>`;
      return `<div class="banner"><h2>${g.nope.byId === me ? 'You play' : nm(g.nope.byId) + ' plays'} ${what} on ${nm(g.nope.pid)}</h2><p>They can answer with a Nope…</p></div>`;
    }
    if (g.phase === 'turn' && g.peek && g.turnId === me) {
      const c = g.peek, nmc = c.k === 'num' ? c.v : c.k === 'mod' ? '+' + c.v : c.k === 'x2' ? '×2' : c.k === 'chaos' ? CH[c.v][0] : EFFECT[c.k] || 'Second Chance';
      return `<div class="aside-cards">${cardHTML(c, '', true)}</div><div class="banner mine"><h2>Next card: ${nmc}</h2><p>Only you can see it. Flip it, or stay.</p></div>`;
    }
    if (g.phase === 'turn') {
      if (g.turnId === me) return `<div class="banner mine"><h2>Your turn</h2><p>Flip another card, or stay and bank your points.</p></div>`;
      return `<div class="banner"><h2>${nm(g.turnId)}'s turn</h2><p>${g.peekBy === g.turnId ? 'They peeked at the top card…' : 'Waiting for them to flip or stay…'}</p></div>`;
    }
    if (g.phase === 'auto') {
      if (g.flip3) {
        const side = g.flip3.pending.length ? `<div class="aside-cards">${g.flip3.pending.map(c => cardHTML(c)).join('')}</div>` : '';
        return `${side}<div class="banner ${g.flip3.pid === me ? 'mine' : ''}"><h2>${g.flip3.pid === me ? 'You are' : nm(g.flip3.pid) + ' is'} flipping three</h2><p>${g.flip3.left} more to go${g.flip3.pending.length ? ' · set-aside cards play afterwards' : ''}</p></div>`;
      }
      return `<div class="banner"><h2>Dealing…</h2><p>Round ${g.round}</p></div>`;
    }
    if (g.phase === 'gameOver') return `<div class="banner mine"><h2>${nm(g.winnerId)} wins!</h2></div>`;
    return `<div class="banner"><h2>Round ${g.round} is over</h2></div>`;
  }

  const rivals = g => g.players.filter(p => p.id !== S.you && p.status === 'active');
  const hasV = (p, v) => p.nums.some(c => c.v === v);
  const swapOpts = (g, me) => rivals(g).map(q => ({ q, take: q.nums.filter(c => !hasV(me, c.v) && me.nums.some(m => m.v !== c.v && !hasV(q, m.v))) })).filter(o => o.take.length);
  const stealOpts = (g, me) => rivals(g).map(q => ({ q, items: [...q.acts.filter(c => c.k === 'second' && !me.acts.some(m => m.k === 'second')), ...q.mods] })).filter(o => o.items.length);
  // Why a held card cannot be played right now ('' means it can).
  function cant(g, me, k) {
    if (k === 'nope') return 'It offers itself when someone plays a card on you.';
    if (g.phase !== 'turn' || g.turnId !== S.you || S.sent) return 'Wait for your turn.';
    if (k === 'swap') return me.nums.length && swapOpts(g, me).length ? '' : 'No legal trade right now.';
    if (k === 'steal') return stealOpts(g, me).length ? '' : 'Nobody has anything to steal.';
    if (k === 'force') return rivals(g).length ? '' : 'Nobody left to force.';
    if (k === 'burn') return me.nums.length ? '' : 'You have no number cards.';
    return '';
  }
  function handHTML(g, me) {
    if (!g.chaos || !me.hand || !me.hand.length) return '';
    return `<div class="hand"><span class="hl">Your Chaos cards<small>Tap one to play it</small></span>${me.hand.map(c => `<button class="hk ${cant(g, me, c.v) ? 'wait' : ''}" data-act="chaos" data-k="${c.v}" aria-label="${CH[c.v][0]}">${cardHTML({ k: 'chaos', v: c.v }, '', true)}</button>`).join('')}</div>`;
  }
  // Where a player stands, for the dialogs that cover the table: their total, this round's points and how many numbers they hold.
  function standHTML(g, id) {
    const p = g.players.find(q => q.id === id); if (!p) return '';
    const top = Math.max(...g.players.map(q => q.total)), lead = top > 0 && p.total === top && g.players.filter(q => q.total === top).length === 1;
    return `<span class="chsc">${lead ? '<i class="lead">1st</i>' : ''}<b>${p.total}</b> total<em>+${p.score} this round · ${p.nums.length} card${p.nums.length === 1 ? '' : 's'}</em></span>`;
  }
  // My Chaos cards come out of the purple card in my panel: side by side, each with what it does and a Use button.
  function handSheetHTML(g) {
    const me = g.players.find(p => p.id === S.you);
    return `<div class="overlay hand" data-act="close"><div class="fan" data-stop>${me.hand.map((c, i) => {
      const [name, col, text] = CH[c.v], no = me.status !== 'active' ? 'You are out of this round.' : c.v === 'nope' ? 'Nothing to press. It will ask you.' : cant(g, me, c.v);
      return `<div class="fc" style="--i:${i};--c:${col}">${cardHTML({ k: 'chaos', v: c.v }, '', true)}<h3>${name}</h3><p>${text}</p>${no ? `<p class="fno">${no}</p>` : `<button class="btn primary" data-act="ch-play" data-k="${c.v}">Use</button>`}</div>`;
    }).join('')}</div><button class="btn ghost fclose" data-act="close">Close</button></div>`;
  }
  function chaosHTML(g) {
    const x = S.cx, me = g.players.find(p => p.id === S.you), [name, col, text] = CH[x.k], no = me.status !== 'active' ? 'You are out of this round.' : cant(g, me, x.k);
    const who = q => `<span class="chwho">${avatarHTML(pInfo(q.id).name, pInfo(q.id).avatar)}${nameHTML(pInfo(q.id).name)}</span>${standHTML(g, q.id)}`, grp = q => `<div class="chhd">${who(q)}</div>`;
    const pickC = (c, attrs) => `<button class="chpick" ${attrs}>${cardHTML(c, '', true)}</button>`;
    let body;
    if (no) body = `<p class="chq">${no}</p>`;
    else if (NOARG.has(x.k)) body = `<button class="btn primary" style="width:100%" data-act="ch-go">Play ${name}</button>`;
    else if (x.k === 'burn') body = `<p class="chq">Pick the card to destroy</p><div class="chrow">${me.nums.map(c => pickC(c, `data-act="ch-go" data-v="${c.v}"`)).join('')}</div>`;
    else if (x.k === 'force') body = `<p class="chq">Who has to hit?</p><div class="chlist">${rivals(g).map(q => `<button class="btn ghost" data-act="ch-go" data-pid="${q.id}">${who(q)}</button>`).join('')}</div>`;
    else if (x.k === 'steal') body = `<p class="chq">Pick what you take</p>${stealOpts(g, me).map(o => `<div class="chgrp">${grp(o.q)}<div class="chrow">${o.items.map(c => pickC(c, `data-act="ch-go" data-pid="${o.q.id}" data-item="${c.k === 'second' ? 'second' : c.uid}"`)).join('')}</div></div>`).join('')}`;
    else if (x.take == null) body = `<p class="chq">Pick the card you want</p>${swapOpts(g, me).map(o => `<div class="chgrp">${grp(o.q)}<div class="chrow">${o.take.map(c => pickC(c, `data-act="ch-take" data-pid="${o.q.id}" data-v="${c.v}"`)).join('')}</div></div>`).join('')}`;
    else { const t = g.players.find(p => p.id === x.pid); body = `<p class="chq">Pick the card you give ${esc(pInfo(t.id).name)} for their ${x.take}</p><div class="chrow">${me.nums.filter(c => c.v !== x.take && !hasV(t, c.v)).map(c => pickC(c, `data-act="ch-go" data-v="${c.v}"`)).join('')}</div>`; }
    return `<div class="overlay" data-act="close"><div class="modal chaosm" data-stop><div class="chhead">${cardHTML({ k: 'chaos', v: x.k }, '', true)}<div><h2 style="color:${col}">${name}</h2><p class="sub">${text}</p></div></div>${body}<button class="btn ghost" style="width:100%;margin-top:14px" data-act="close">${no ? 'Close' : 'Cancel'}</button></div></div>`;
  }
  // Alter: the next cards of the deck, mine to put in order. Under them, what everyone holds, in the order they play, since the table is covered.
  function alterHTML(g) {
    if (!S.alt || S.alt.order.length !== g.alter.length) S.alt = { order: g.alter.map((_, i) => i), sel: null };
    const a = S.alt, [name, col] = CH.alter, lab = ['Next', '2nd', '3rd'], n = g.alter.length, N = g.players.length, mi = g.players.findIndex(p => p.id === S.you), dir = g.dir === -1 ? -1 : 1;
    const seats = [g.players[mi], ...g.players.map((_, i) => g.players[((mi + (i + 1) * dir) % N + N) % N]).slice(0, N - 1).filter(p => p.status === 'active')];
    const chip = c => c.k === 'num' ? `<b class="n" style="--h:${HUES[c.v]}">${c.v}</b>` : c.k === 'second' ? '<b class="s">♥</b>' : `<b class="m">${c.k === 'x2' ? '×2' : '+' + c.v}</b>`;
    const row = (p, i) => `<li class="${i ? '' : 'me'}"><span class="altn">${i ? nameHTML(pInfo(p.id).name) : 'You'}<small>${i === 1 ? 'plays after you · ' : ''}${p.total} total</small></span><span class="altc">${[...p.nums].sort((x, y) => x.v - y.v).concat(p.mods, p.acts.filter(c => c.k === 'second')).map(chip).join('') || '<i>no cards</i>'}</span></li>`;
    return `<div class="overlay"><div class="modal chaosm alterm"><div class="chhead">${cardHTML({ k: 'chaos', v: 'alter' }, '', true)}<div><h2 style="color:${col}">${name}</h2><p class="sub">${n > 1 ? 'These come off the deck next. Tap two cards to swap them.' : 'This is the only card left in the deck.'}</p></div></div>
      <div class="altbody"><div><div class="chrow altrow">${a.order.map((ci, j) => `<button class="chpick${a.sel === j ? ' sel' : ''}" data-act="alt-pick" data-i="${j}" aria-pressed="${a.sel === j}" ${n > 1 ? '' : 'disabled'}>${cardHTML(g.alter[ci], '', true)}<small>${lab[j]}</small></button>`).join('')}</div>
      <button class="btn primary altgo" data-act="alt-go">Done</button></div>
      <div class="altwho"><h3>What everyone holds</h3><ul>${seats.map(row).join('')}</ul></div></div></div></div>`;
  }
  function kickHTML() {
    const p = pInfo(S.kickPid);
    return `<div class="overlay" data-act="close"><div class="modal" data-stop><h2>Remove ${esc(p.name)}?</h2><p class="sub">${S.game ? 'Their turns are skipped for the rest of this game, and they cannot come back into it.' : 'They leave the room. They can join again with the code.'}</p><div class="row"><button class="btn ghost" data-act="close">Keep</button><button class="btn pink" data-act="kick-yes">Remove</button></div></div></div>`;
  }
  function nopeHTML(g) {
    const gone = Math.max(0, performance.now() - (S.nopeAt || performance.now()));
    return `<div class="overlay"><div class="modal chaosm nopem">${cardHTML({ k: 'chaos', v: 'nope' }, '', true)}<h2>${esc(pInfo(g.nope.byId).name)} plays ${EFFECT[g.nope.kind]} on you</h2><p class="sub">Use your Nope to cancel it?</p><div class="nopebar"><i style="animation-delay:-${Math.round(gone)}ms"></i></div><div class="row"><button class="btn ghost" data-act="nope-no">Let it happen</button><button class="btn pink" data-act="nope-yes">NOPE!</button></div></div></div>`;
  }

  function noteHTML() {
    const who = S.noteWho, ar = who === 'sultan';
    const title = { feras: 'Yo Feras', sultan: 'يا هلا سلطان', mohd: 'Yo Badi', mrmr: 'Hiii Mrmr', srsr: 'Hiii Srsr', naz: 'Aye Aye, Captain Naz', abdul: 'Yo Abdul', yousif: 'Yo Uncle Yousif', unclemo: 'Yo Uncle Mohamed', abdulla: 'Yo Uncle Abdulla', abdulsalam: 'Yo Uncle Abdulsalam', ali: 'Yo Uncle Ali' }[who];
    const icon = VIP_BADGE[who];
    return `<div class="overlay"><div class="modal note"><div class="trophy">${icon}</div><h2 class="vipname vipname-${who}" ${ar ? 'lang="ar" dir="rtl"' : ''}>${title}</h2><p class="notetext" ${ar ? 'lang="ar" dir="rtl"' : ''}>${esc(S.note)}</p><button class="btn primary" style="width:100%" data-act="close">${ar ? 'يلا نلعب' : "Let's play"}</button></div></div>`;
  }

  function overlayHTML(g) {
    if (S.modal === 'note') return noteHTML();
    if (S.modal === 'rules') return rulesHTML();
    if (S.modal === 'kick' && S.room.players.some(p => p.id === S.kickPid && !p.left)) return kickHTML();
    if (S.modal === 'leave') return `<div class="overlay"><div class="modal"><h2>Leave the game?</h2><p class="sub">Your turns will be skipped for the rest of the game.</p><div class="row"><button class="btn ghost" data-act="close">Keep playing</button><button class="btn pink" data-act="leave-yes">Leave</button></div></div></div>`;
    if (g && g.phase === 'nope' && g.nope.pid === S.you && !S.nopeSent) return nopeHTML(g);
    if (!g || !g.alter) { S.alt = null; S.altSent = false; }
    else if (g.phase === 'turn' && g.turnId === S.you && !S.altSent) return alterHTML(g);
    if (g && g.phase === 'choose' && g.chooser.ownerId === S.you && !S.sent && window.Table && $('#tablehost')) return chooseHTML(g);
    if (S.modal === 'hand' && g && g.players.some(p => p.id === S.you && p.hand && p.hand.length)) return handSheetHTML(g);
    if (S.modal === 'chaos' && g && S.cx && g.players.some(p => p.id === S.you && p.hand && p.hand.some(c => c.v === S.cx.k))) return chaosHTML(g);
    if (!g || performance.now() < S.overlayAt) return '';
    if (g.phase !== 'roundEnd' && g.phase !== 'gameOver') return '';
    const over = g.phase === 'gameOver';
    if (over) return '';   // game over is handled by the awards ceremony and then the end credits
    const rows = [...g.players].sort((a, b) => b.total - a.total).map((p, i) => {
      const info = pInfo(p.id);
      const how = p.status === 'busted' ? 'Busted' : (p.flip7 ? 'Flip 7! ' : '') + (p.nums.map(c => c.v).join(' + ') || 'no numbers') + (p.mods.some(c => c.k === 'x2') ? ' ×2' : '') + p.mods.filter(c => c.k === 'mod').map(c => ' +' + c.v).join('') + (p.flip7 ? ' +15' : '');
      return `<div class="rrow ${over && p.id === g.winnerId ? 'win' : ''}"><span>${i + 1}</span><span class="who">${nameHTML(info.name, p.id === S.you ? ' (you)' : '')}<small>${esc(how)}</small></span><span class="gain ${p.roundScore ? '' : 'zero'}">+${p.roundScore}</span><span class="tt">${p.total}</span></div>`;
    }).join('');
    if (over) {
      return `<div class="overlay"><div class="modal"><div class="trophy">🏆</div><h2>${g.winnerId === S.you ? 'You win!' : esc(pInfo(g.winnerId).name) + ' wins!'}</h2><p class="sub">Final scores after ${g.round} rounds</p><div class="res">${rows}</div>${awardsHTML(g)}<div class="row"><button class="btn ghost" data-act="leave-yes">Leave</button><button class="btn primary" data-act="again">Play again</button></div></div></div>`;
    }
    const max = Math.max(...g.players.map(p => p.total));
    return `<div class="overlay"><div class="modal"><h2>Round ${g.round} results</h2><p class="sub">${max >= g.target ? 'Tied at the top — one more round decides it' : `First to ${g.target} wins`}</p><div class="res">${rows}</div><button class="btn primary" style="width:100%" data-act="next">Deal round ${g.round + 1}</button></div></div>`;
  }

  function awardsHTML(g) {
    if (!g.awards || !g.awards.length) return '';
    return `<div class="aw-head"><h3>Awards</h3><button class="linkish" data-act="aw-all">▶ Watch the ceremony again</button></div><div class="awards">${g.awards.map((a, i) => {
      const sc = Awards.SCENES[a.key];
      return `<button class="award ${a.pid === S.you ? 'mine' : ''}" data-act="aw-replay" data-i="${i}" aria-label="Replay ${sc.title}"><span class="aw-ic">${sc.icon}</span><span class="aw-tx"><b>${sc.title}${a.pid === S.you ? ' · you' : ''}</b>${nameHTML(pInfo(a.pid).name)}<small>${esc(a.stat)}</small></span><span class="aw-play" aria-hidden="true">▶</span></button>`;
    }).join('')}</div>`;
  }

  function rulesHTML() {
    return `<div class="overlay" data-act="close"><div class="modal rules" data-stop><h2>How to play</h2>
      <p class="sub">Push your luck — don't flip the same number twice.</p>
      <h3>Your turn</h3><p><b>Hit</b> to take another card, or <b>Stay</b> to bank your points and sit out the rest of the round. Flip a number you already have and you <b>bust</b>: zero for the round.</p>
      <h3>Flip 7</h3><p>Collect 7 different numbers and the round ends on the spot — you get a 15-point bonus.</p>
      <h3>The deck (94 cards)</h3><p>Numbers 0–12. There are twelve 12s, eleven 11s … one 1, and a single 0, so high cards are worth more but riskier.</p>
      <h3>Special cards</h3><ul>
      <li><b>❄ Freeze</b> — the player you choose banks their points and is out of the round.</li>
      <li><b>×3 Flip Three</b> — the player you choose must flip three cards in a row. It stops early on a bust or Flip 7. Freeze or Flip Three found on the way are played afterwards.</li>
      <li><b>♥ Second Chance</b> — cancels your next duplicate (both cards are discarded). You can hold only one; a spare must be given away.</li>
      <li><b>+2 … +10</b> add to your score. <b>×2</b> doubles your number cards. Neither can bust you.</li></ul>
      <h3>Scoring</h3><p>Add your numbers, double them if you hold ×2, add the + cards, then +15 for a Flip 7.</p>
      <h3>Winning</h3><p>When someone reaches the target (200 by default) at the end of a round, the highest total wins.</p>
      <h3>Chaos mode</h3><p>The host can switch it on in the lobby. ${CH_TOTAL} Chaos cards join the deck, a set number of each. Flip one and it goes to your hand, not your score: you can hold two, and they last the round. Tap a card on your turn to play it.</p><ul>
      ${Object.keys(CH).map(k => `<li><b style="color:${CH[k][1]}">${CH[k][0]}</b> <small class="chn">×${CH_N[k]}</small> — ${CH[k][2]}</li>`).join('')}</ul>
      <button class="btn primary" style="width:100%;margin-top:16px" data-act="close">Got it</button></div></div>`;
  }

  const pickerHTML = () => `<div class="avpick" role="radiogroup" aria-label="Choose your picture">${AVATARS.map((a, i) => `<button class="avopt ${i === S.avatar ? 'on' : ''}" data-act="avatar" data-v="${i}" role="radio" aria-checked="${i === S.avatar}" aria-label="Picture ${i + 1}"><span class="av" style="--h:${a[1]}"><span class="face">${a[0]}</span></span></button>`).join('')}</div>`;

  // ---------- screens ----------
  function renderHome() {
    const name = esc(S.nameDraft != null ? S.nameDraft : (store.get('name') || ''));
    const inv = S.invite;
    app.innerHTML = `<div class="center-wrap"><div class="sheet">
      <h1 class="logo">FLIP<span>7</span></h1>
      <p class="tag">${inv ? `You're invited to room <b>${esc(inv)}</b>` : 'The push-your-luck card game, online with friends'}</p>
      <div class="err" id="err">${esc(S.err)}</div>
      <label class="field"><span>Your name</span><input type="text" id="name" maxlength="16" placeholder="e.g. Ahmed" value="${name}" autocomplete="nickname"></label>
      <div class="field"><span>Your picture</span>${pickerHTML()}</div>
      ${inv ? `<button class="btn primary" style="width:100%" data-act="join">Join room ${esc(inv)}</button>
        <div class="foot"><button class="linkish" data-act="noinvite">Create my own room instead</button></div>`
      : `<button class="btn primary" style="width:100%" data-act="create">Create a room</button>
        <div class="or">or join a friend</div>
        <div class="row"><input type="text" id="code" class="code" maxlength="4" placeholder="CODE" value="${esc(S.codeDraft || '')}" autocomplete="off" autocapitalize="characters" aria-label="Room code"><button class="btn teal" data-act="join">Join</button></div>`}
      <button class="btn ghost tutbtn" data-act="tutorial"><span class="tutface" aria-hidden="true"><i></i><i></i></span><span><b>New here? Play the tutorial</b><small>Normal Edition or Chaos Edition</small></span></button>
      <div class="foot"><button class="linkish" data-act="rules">How to play</button></div>
    </div></div>${S.modal === 'rules' ? rulesHTML() : ''}`;
  }

  function renderLobby() {
    const r = S.room, host = r.hostId === S.you, me = r.players.find(p => p.id === S.you) || {};
    const allReady = r.players.length >= 2 && r.players.every(p => p.id === r.hostId || p.ready);
    if (me.avatar != null) S.avatar = me.avatar;
    app.innerHTML = `<div class="center-wrap"><div class="sheet">
      <h1 class="logo" style="font-size:2.2rem">FLIP<span>7</span></h1>
      <p class="tag" style="margin-bottom:14px">Invite your friends, then start when everyone is ready</p>
      <div class="codebox"><small>Room code</small><b>${esc(r.code)}</b></div>
      <div class="row"><button class="btn teal" data-act="copy">Copy invite link</button>${navigator.share ? '<button class="btn ghost" data-act="share">Share…</button>' : ''}</div>
      <ul class="plist">${r.players.map(p => `<li class="${boxCls(p.name).trim()}">${avatarHTML(p.name, p.avatar)}${nameHTML(p.name, p.id === S.you ? ' (you)' : '')}${!p.connected ? '<span class="pill off">Away</span>' : ''}${p.id === r.hostId ? '<span class="pill host">Host</span>' : `<span class="pill ${p.ready ? 'ok' : ''}">${p.ready ? 'Ready' : 'Not ready'}</span>`}${host && p.id !== S.you ? `<button class="kickx" data-act="kick" data-pid="${p.id}" aria-label="Remove ${esc(p.name)} from the room">✕</button>` : ''}</li>`).join('')}</ul>
      <div class="field"><span>Your picture</span>${pickerHTML()}</div>
      <div class="opts"><span>Mode</span><span class="seg">${[['classic', 'Classic'], ['chaos', 'Chaos']].map(([v, l]) => `<button class="${(r.chaos ? 'chaos' : 'classic') === v ? 'on' : ''}" ${host ? `data-act="mode" data-v="${v}"` : 'disabled'}>${l}</button>`).join('')}</span></div>
      ${r.chaos ? `<p class="chnote">Chaos adds ${CH_TOTAL} Chaos cards to the deck, ${Object.keys(CH).length} kinds. <button class="linkish" data-act="rules">What they do</button></p>` : ''}
      <div class="opts"><span>Play to</span><span class="seg">${[100, 150, 200, 300].map(t => `<button class="${r.target === t ? 'on' : ''}" ${host ? `data-act="target-score" data-v="${t}"` : 'disabled'}>${t}</button>`).join('')}</span></div>
      <div class="opts"><span>Turn timer</span><span class="seg">${[[0, 'Off'], [10, '10s'], [15, '15s']].map(([v, l]) => `<button class="${(r.timer || 0) === v ? 'on' : ''}" ${host ? `data-act="timer" data-v="${v}"` : 'disabled'}>${l}</button>`).join('')}</span></div>
      ${r.timer ? `<p class="chnote">Everyone gets ${r.timer} seconds for a move. Run out and you stay with what you have.</p>` : ''}
      ${host ? `<button class="btn primary" style="width:100%" data-act="start" ${allReady ? '' : 'disabled'}>Start game</button>
        <p class="hint">${r.players.length < 2 ? 'Waiting for at least one more player…' : allReady ? 'Everyone is ready!' : 'Waiting for everyone to be ready…'}</p>`
      : `<button class="btn ${me.ready ? 'ghost' : 'primary'}" style="width:100%" data-act="ready">${me.ready ? 'Not ready after all' : "I'm ready"}</button>
        <p class="hint">${me.ready ? 'Waiting for the host to start…' : 'Tap when you are ready to play'}</p>`}
      <div class="foot"><button class="linkish" data-act="rules">How to play</button> · <button class="linkish" data-act="leave-yes">Leave room</button></div>
    </div></div>${S.modal === 'note' ? noteHTML() : S.modal === 'rules' ? rulesHTML() : S.modal === 'kick' && r.players.some(p => p.id === S.kickPid) ? kickHTML() : ''}`;
  }

  // ---------- the table: the no-scroll phone layout, drawn by table.js from this model ----------
  const ptCard = c => c.k === 'num' ? { k: 'n', v: c.v } : c.k === 'mod' ? { k: 'm', v: '+' + c.v } : c.k === 'x2' ? { k: 'm', v: 'x2' } : c.k === 'chaos' ? { k: 'c', v: c.v || '?' } : { k: 'a', v: c.k };
  function tableModel(g) {
    const myIdx = Math.max(0, g.players.findIndex(p => p.id === S.you)), order = g.players.map((_, i) => g.players[(myIdx + i) % g.players.length]);
    const focus = focusPid(g), myTurn = g.phase === 'turn' && g.turnId === S.you, over = g.phase === 'roundEnd' || g.phase === 'gameOver', host = S.room.hostId === S.you;
    const nm = id => pInfo(id).name, lastLog = g.log.length ? g.log[g.log.length - 1].text : '', kind = { freeze: 'Freeze', flip3: 'Flip Three', second: 'Second Chance' };
    // what just happened, for the table's animations and sounds: the card pulled, the Chaos card played, and what flush() read from the log
    const draw = g.lastDraw, evs = S.tableEvs ? S.tableEvs.splice(0) : [], pix = id => order.findIndex(p => p.id === id);
    let freshUid = 0;
    if (!S.tableInit) { S.tableInit = true; S.tableDrawUid = draw ? draw.uid : 0; S.tableCastN = g.cast ? g.cast.n : 0; evs.length = 0; }
    else {
      if (draw && draw.uid !== S.tableDrawUid) {
        S.tableDrawUid = freshUid = draw.uid; const p = order[pix(draw.pid)], bc = p && p.bustCard ? 1 : 0, at = (list, off) => { const i = list.findIndex(c => c.uid === draw.uid); return i < 0 ? -1 : off + i; };
        const idx = !p ? -1 : p.bustCard && p.bustCard.uid === draw.uid ? p.nums.length : draw.k === 'num' ? at(p.nums, 0) : draw.k === 'mod' || draw.k === 'x2' ? at(p.mods, p.nums.length + bc) : draw.k === 'second' && p.acts.some(c => c.uid === draw.uid) ? p.nums.length + bc + p.mods.length : -1;
        evs.unshift({ t: 'card', pi: pix(draw.pid), c: ptCard(draw), idx });
      }
      if (g.cast && g.cast.n !== S.tableCastN) { S.tableCastN = g.cast.n; const c = g.cast; if (c.k === 'nope') evs.push({ t: 'nope', pi: pix(c.byId) }); else { evs.push({ t: 'cast', k: c.k, pi: pix(c.byId) }); if (c.k === 'peek' || c.k === 'dodge') evs.push({ t: c.k, pi: pix(c.byId) }); } }
    }
    const players = order.map((p, i) => {
      const info = pInfo(p.id), nums = p.nums.map(c => c.v); if (p.bustCard) nums.push(p.bustCard.v);
      return { id: p.id, name: info.name, av: avatarHTML(info.name, info.avatar), nm: nameHTML(info.name, i === 0 ? ' (you)' : ''), box: boxCls(info.name), total: p.total, nums, fresh: p.nums.findIndex(c => c.uid === freshUid),
        mods: p.mods.map(c => c.k === 'x2' ? 'x2' : '+' + c.v), sc: p.acts.some(c => c.k === 'second'), status: p.status === 'stayed' ? 'banked' : p.status, raw: p.status, banked: p.score, score: p.score, flip7: p.flip7,
        dealer: g.dealerId === p.id, turn: !over && focus === p.id, pick: g.phase === 'choose' && g.chooser.ownerId === S.you && !S.sent && g.chooser.targets.includes(p.id) && p.id !== S.you, handN: p.handN || 0, off: !info.connected,
        tag: over ? '' : info.left ? 'OUT' : info.afk || !info.connected ? 'AFK' : '', kick: !over && host && i > 0 && !info.left && (info.afk || !info.connected) };
    });
    let say;
    if (g.phase === 'turn') say = myTurn ? ['Your turn', g.alter ? 'Put the top cards in order' : g.peek ? 'You know the next card. Hit or stay?' : 'Hit or stay?'] : [nm(g.turnId), g.alterBy === g.turnId ? 'is rearranging the top cards…' : g.peekBy === g.turnId ? 'knows the next card…' : 'is playing…'];
    else if (g.phase === 'choose') say = g.chooser.ownerId === S.you ? ['You drew ' + kind[g.chooser.card.k], 'Pick who gets it'] : [nm(g.chooser.ownerId), `drew ${kind[g.chooser.card.k]} and is choosing…`];
    else if (g.phase === 'nope') say = [g.nope.byId === S.you ? 'You' : nm(g.nope.byId), `${g.nope.byId === S.you ? 'play' : 'plays'} ${EFFECT[g.nope.kind]} on ${g.nope.pid === S.you ? 'you' : nm(g.nope.pid)}`];
    else if (over) say = g.phase === 'gameOver' ? [nm(g.winnerId) + ' wins!', ''] : ['Round over', 'Scores are banked'];
    else if (g.flip3) say = [g.flip3.pid === S.you ? 'You are flipping three' : nm(g.flip3.pid) + ' is flipping three', `${g.flip3.left} more to go`];
    else say = ['Round ' + g.round, lastLog];
    const me = order[0], hand = g.chaos && me.hand && me.status === 'active' ? me.hand.map(c => c.v) : [];
    const wait = over ? '' : me.status !== 'active' ? 'You are out this round. Watching…' : myTurn ? '…' : g.phase === 'turn' ? nm(g.turnId) + ' is playing…' : g.phase === 'choose' || g.phase === 'nope' ? say[0] + ' ' + say[1] : 'Dealing…';
    return { chaos: !!g.chaos, round: g.round, goal: g.target, mine: isMine(g), over, deck: g.deck, players, hand, say, wait, canAct: myTurn && !S.sent && me.status === 'active', sound: S.sound, rev: g.dir === -1,
      // the turn timer that is running, and for the host the away player the game is waiting on
      timer: S.wait && !over ? { left: Math.max(0, S.wait.end - performance.now()), mine: S.wait.pid === S.you } : null,
      kick: (() => { const id = g.phase === 'turn' ? g.turnId : g.phase === 'choose' ? g.chooser.ownerId : null, p = players.find(q => q.id === id && q.kick); return p ? { pid: p.id, name: p.name } : null; })(),
      evs, peek: g.peekBy && !over ? { mine: g.peekBy === S.you, c: g.peek ? ptCard(g.peek) : null } : null, log: g.log };
  }
  // the new table needs container-query units and a shadow root; a phone without them gets the earlier table
  const tableOK = !!(window.Table && window.CSS && CSS.supports && CSS.supports('width', '1cqw') && HTMLElement.prototype.attachShadow);
  // A line of the game log, turned into something the table can animate.
  function tableEvent(g, l) {
    const E = S.tableEvs || (S.tableEvs = []), my = Math.max(0, g.players.findIndex(p => p.id === S.you)), n = g.players.length;
    const pix = id => { const i = g.players.findIndex(p => p.id === id); return i < 0 ? -1 : (i - my + n) % n; };
    const by = () => { let best = -1, len = 0; for (const p of g.players) { const nm = pInfo(p.id).name; if (l.text.startsWith(nm + ' ') && nm.length > len) { len = nm.length; best = pix(p.id); } } return best; };
    let m;
    if (l.type === 'flip7') E.push({ t: 'flip7', pi: pix(l.pid) });
    else if (l.type === 'reshuffle') E.push({ t: 'shuffle' });
    else if (l.type === 'second' && / gives a Second Chance to /.test(l.text)) E.push({ t: 'give', a: pix(l.pid), b: by(), item: 'second' });
    else if (l.type !== 'chaos') return;
    else if (/ plays Shuffle and the deck is shuffled$/.test(l.text)) E.push({ t: 'shuffle' });
    else if (/picked up a Chaos card$/.test(l.text)) E.push({ t: 'chaosget', pi: pix(l.pid) });
    else if ((m = /swaps their (\d+) for .*'s (\d+)$/.exec(l.text))) E.push({ t: 'swap', a: by(), b: pix(l.pid), va: +m[2], vb: +m[1] });
    else if ((m = /steals (a Second Chance|\+\d+|x2) from /.exec(l.text))) E.push({ t: 'steal', a: by(), b: pix(l.pid), item: m[1] === 'a Second Chance' ? 'second' : m[1] });
    else if (/forces .* to hit$/.test(l.text)) E.push({ t: 'force', a: by(), b: pix(l.pid) });
    else if ((m = /destroys their (\d+)$/.exec(l.text))) E.push({ t: 'burn', pi: pix(l.pid), v: +m[1] });
  }
  const tableHooks = {
    kick(pid) { acts.kick({ dataset: { pid } }); },
    hit() { acts.hit(); render(); }, stay() { acts.stay(); render(); }, card(k) { acts.chaos({ dataset: { k } }); }, tray() { S.modal = 'hand'; render(); },
    rules() { acts.rules(); }, snd() { acts.sound(); }, leave() { acts.leave(); }, target(pid) { acts.target({ dataset: { pid } }); render(); },
  };
  // You drew Freeze, Flip Three or a spare Second Chance: who gets it?
  function chooseHTML(g) {
    const c = g.chooser, k = { freeze: 'Freeze', flip3: 'Flip Three', second: 'Second Chance' }[c.card.k];
    const what = c.card.k === 'freeze' ? 'They bank their points and are out of the round.' : c.card.k === 'flip3' ? 'They must flip the next three cards.' : 'You already hold one, so it goes to someone else.';
    return `<div class="overlay"><div class="modal chaosm"><div class="chhead">${cardHTML(c.card, '', true)}<div><h2>You drew ${k}</h2><p class="sub">${what}</p></div></div><p class="chq">Who gets it?</p><div class="chlist">${c.targets.map(id => `<button class="btn ghost" data-act="target" data-pid="${id}"><span class="chwho">${avatarHTML(pInfo(id).name, pInfo(id).avatar)}${id === S.you ? '<span class="nm">Myself</span>' : nameHTML(pInfo(id).name)}</span>${standHTML(g, id)}</button>`).join('')}</div></div></div>`;
  }
  function renderGame() {
    const g = S.game;
    if (!tableOK) return renderGameOld();   // older phones keep the earlier table
    document.body.classList.toggle('my-turn', isMine(g));
    if (!$('#tablehost')) { app.innerHTML = '<div id="tablehost"></div><div id="ov"></div>'; Table.mount($('#tablehost'), tableHooks); S.ovHTML = null; S.tableInit = false; S.tableEvs = []; }
    Table.update(tableModel(g));
    const ov = overlayHTML(g);   // dialogs are only redrawn when they change, so they do not flicker on every update
    if (ov !== S.ovHTML) { S.ovHTML = ov; $('#ov').innerHTML = ov; }
  }

  function renderGameOld() {
    const g = S.game, r = S.room;
    const myIdx = g.players.findIndex(p => p.id === S.you);
    const order = g.players.map((_, i) => g.players[(myIdx + 1 + i) % g.players.length]);
    const me = order.pop();
    const myTurn = g.phase === 'turn' && g.turnId === S.you && !S.sent;
    const ranked = [...g.players].sort((a, b) => b.total - a.total);
    const logScroll = ($('.log') || {}).scrollTop || 0;
    // Up to 6 opponents sit around the table (next player on your left, going clockwise); more use a grid.
    const n = order.length, ring = n <= 6;
    const pos = i => { const f = (i + 1) * Math.PI / (n + 1); return [(50 - 41 * Math.cos(f)).toFixed(1), (66 - 52 * Math.sin(f)).toFixed(1)]; };
    const focus = focusPid(g);
    document.body.classList.toggle('my-turn', isMine(g));
    app.innerHTML = `
      <header class="top"><div class="brand">FLIP<span>7</span></div>
        <div class="meta"><span class="chip">Room <b>${esc(r.code)}</b></span><span class="chip">Round <b>${g.round}</b></span><span class="chip">First to <b>${g.target}</b></span>${g.chaos ? '<span class="chip chaoschip">Chaos</span>' : ''}</div>
        <div class="tools"><button class="btn ghost small" data-act="rules" aria-label="How to play">?</button><button class="btn ghost small" data-act="sound" aria-label="Toggle sound">${S.sound ? '🔊' : '🔇'}</button><button class="btn ghost small" data-act="leave">Leave</button></div></header>
      <div class="game"><main class="table">
        <section class="arena ${ring ? 'ring' : 'crowd'} n${n}">
          <div class="opps">${order.map((p, i) => seatHTML(p, g, false, ring ? pos(i) : null)).join('')}</div>
          <div class="felt"><div class="feltin">
            <div class="deckspot" title="${g.deck} cards left"><div class="deck ${focus ? 'live' : ''} ${focus === S.you ? 'mine' : ''}" id="deck" style="rotate:${S.deckRot}deg"><span class="beam"></span><i></i><i></i><i></i></div><b class="count">${g.deck}</b></div>
            ${bannerHTML(g)}
          </div></div>
        </section>
        <section class="me">${seatHTML(me, g, true)}
          ${me.status === 'active'
            ? `${handHTML(g, me)}<div class="actions"><button class="btn pink big" data-act="hit" ${myTurn ? '' : 'disabled'}>Flip a card</button><button class="btn teal big" data-act="stay" ${myTurn ? '' : 'disabled'}>Stay · bank ${me.score}</button></div>`
            : `<p class="waitnote">${me.status === 'busted' ? 'You busted — nothing this round.' : me.flip7 ? 'Flip 7!' : `You banked ${me.score} this round.`}</p>`}
        </section></main>
        <aside class="side">
          <div class="box"><h3>Scoreboard</h3><div class="score">${ranked.map((p, i) => `<div class="srow ${p.id === S.you ? 'you' : ''}"><span class="rk">${i + 1}</span>${nameHTML(pInfo(p.id).name)}<b>${p.total}</b><span class="bar"><i style="width:${Math.min(100, p.total / g.target * 100)}%"></i></span></div>`).join('')}</div></div>
          <div class="box"><h3>Play by play</h3><ul class="log">${[...g.log].reverse().slice(0, 25).map(l => `<li class="${esc(l.type)}">${esc(l.text)}</li>`).join('')}</ul></div>
        </aside></div>${overlayHTML(g)}`;
    const lg = $('.log'); if (lg) lg.scrollTop = logScroll;
    requestAnimationFrame(() => aimDeck(S.game));
  }

  // The turn timer: a bar along the top edge that runs out, above the table and any dialog. It is restarted from where the clock stands
  // each time, so redrawing never makes it jump.
  function timerBar(on) {
    let el = $('#tbar');
    const g = S.game, w = on && g && S.wait && g.phase !== 'roundEnd' && g.phase !== 'gameOver' ? S.wait : null;
    if (!w) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'tbar'; el.innerHTML = '<i></i>'; document.body.appendChild(el); }
    el.classList.toggle('mine', w.pid === S.you);
    const bar = el.firstChild, gone = Math.max(0, Math.min(w.ms, w.ms - (w.end - performance.now())));
    bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = `tbar ${w.ms}ms linear -${Math.round(gone)}ms forwards`;
  }

  function render() {
    const screen = !S.room ? 'home' : !S.game ? 'lobby' : 'game';
    timerBar(screen === 'game');
    document.body.classList.toggle('chaos', !!(S.room && (S.game ? S.game.chaos : S.room.chaos)));
    if (screen !== 'game') document.body.classList.remove('my-turn');
    if (screen === 'home') {
      // keep typed text: only rebuild the home screen when we arrive on it
      if (S.screen !== 'home') { S.screen = 'home'; renderHome(); }
      else { const e = $('#err'); if (e) e.textContent = S.err; }
      return;
    }
    S.screen = screen;
    if (screen === 'lobby') renderLobby(); else renderGame();
  }

  // ---------- input ----------
  function readName() {
    const el = $('#name');
    const n = (el ? el.value : store.get('name') || '').trim().slice(0, 16);
    if (!n) { S.err = 'Please enter your name first.'; render(); if (el) el.focus(); return null; }
    store.set('name', n);
    return n;
  }
  const inviteLink = () => location.origin + location.pathname + '?room=' + S.room.code;
  const lockActions = () => { S.sent = true; document.querySelectorAll('.actions .btn').forEach(b => { b.disabled = true; }); };

  const acts = {
    create() { const n = readName(); if (!n) return; store.del('session'); S.err = ''; S.creating = n; S.freshJoin = true; openRoom(randomCode(), { t: 'create', name: n, avatar: S.avatar }); },
    join() {
      const n = readName(); if (!n) return;
      const code = S.invite || (($('#code') || {}).value || '').toUpperCase().trim();
      if (code.length !== 4) { S.err = 'Enter the 4-letter room code.'; render(); return; }
      if (!/^[A-HJ-NP-Z]{4}$/.test(code)) { S.err = 'Room not found. Check the code and try again.'; render(); return; }
      store.del('session'); S.err = ''; S.creating = null; S.freshJoin = true;
      openRoom(code, { t: 'join', name: n, avatar: S.avatar });
    },
    noinvite() { S.invite = ''; S.err = ''; S.screen = ''; try { history.replaceState(null, '', location.pathname); } catch (e) {} render(); },
    // the tutorial is its own page; keep what was typed and any invite code for the way back
    tutorial() { const n = (($('#name') || {}).value || '').trim().slice(0, 16); if (n) store.set('name', n); try { sessionStorage.setItem('flip7.back', location.search); } catch (e) {} location.href = 'tutorial.html' + location.search; },
    avatar(el) {
      S.avatar = Number(el.dataset.v); store.set('avatar', S.avatar);
      document.querySelectorAll('.avopt').forEach(b => { const on = b === el; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
      if (S.room) send({ t: 'avatar', avatar: S.avatar });
    },
    ready() { const me = S.room.players.find(p => p.id === S.you); send({ t: 'ready', ready: !me.ready }); },
    start() { send({ t: 'start' }); },
    'target-score'(el) { send({ t: 'config', target: Number(el.dataset.v) }); },
    mode(el) { send({ t: 'config', mode: el.dataset.v }); },
    timer(el) { send({ t: 'config', timer: Number(el.dataset.v) }); },
    // the host removes a player: anyone in the lobby, someone who is away in a game
    kick(el) { S.kickPid = el.dataset.pid; S.modal = 'kick'; render(); },
    'kick-yes'() { send({ t: 'kick', pid: S.kickPid }); S.modal = null; render(); },
    // Chaos cards: tap one in your hand, answer what it needs, and it is played
    chaos(el) { S.cx = { k: el.dataset.k }; S.modal = 'chaos'; render(); },
    // from the opened hand: some cards need nothing more, the others go on to ask what they need
    'ch-play'(el) { const k = el.dataset.k; S.cx = { k }; if (NOARG.has(k)) return acts['ch-go'](el); S.modal = 'chaos'; render(); },
    'ch-take'(el) { S.cx.pid = el.dataset.pid; S.cx.take = Number(el.dataset.v); render(); },
    'ch-go'(el) {
      const x = S.cx, d = el.dataset, m = { t: 'play', k: x.k };
      if (x.k === 'burn') m.v = Number(d.v);
      else if (x.k === 'force') m.pid = d.pid;
      else if (x.k === 'steal') { m.pid = d.pid; m.item = d.item === 'second' ? 'second' : Number(d.item); }
      else if (x.k === 'swap') { m.pid = x.pid; m.take = x.take; m.give = Number(d.v); }
      S.modal = null; S.cx = null; send(m); lockActions(); render();
    },
    // Alter: tap two of the cards and they change places; Done sends the order
    'alt-pick'(el) { const a = S.alt, i = Number(el.dataset.i); if (!a) return; if (a.sel == null) a.sel = i; else { if (a.sel !== i) [a.order[a.sel], a.order[i]] = [a.order[i], a.order[a.sel]]; a.sel = null; } render(); },
    'alt-go'() { if (!S.alt) return; S.altSent = true; send({ t: 'alter', order: S.alt.order }); render(); },
    'nope-yes'() { S.nopeSent = true; send({ t: 'nope', yes: true }); render(); },
    'nope-no'() { S.nopeSent = true; send({ t: 'nope', yes: false }); render(); },
    async copy(el) {
      const link = inviteLink();
      try { await navigator.clipboard.writeText(link); el.textContent = 'Link copied!'; }
      catch (e) { el.textContent = link; }
      setTimeout(() => { if (S.screen === 'lobby') render(); }, 2500);
    },
    share() { try { navigator.share({ title: 'Flip 7', text: 'Join my Flip 7 game!', url: inviteLink() }).catch(() => {}); } catch (e) {} },
    hit() { send({ t: 'hit' }); lockActions(); },
    stay() { send({ t: 'stay' }); lockActions(); },
    target(el) { send({ t: 'target', pid: el.dataset.pid }); if (window.Table && $('#tablehost')) { S.sent = true; render(); } },
    next() { send({ t: 'next' }); },
    'aw-replay'(el) { replayAwards([Number(el.dataset.i)]); },
    'aw-all'() { replayAwards(S.game.awards.map((_, i) => i)); },
    again() { send({ t: 'again' }); },
    rules() { S.modal = 'rules'; S.screen = ''; render(); },
    leave() { S.modal = 'leave'; render(); },
    close() { S.modal = null; S.screen = ''; render(); },
    'leave-yes'() { S.modal = null; if (ws && ws.readyState === 1) send({ t: 'leave' }); else goHome(); },
    sound() { S.sound = !S.sound; store.set('sound', S.sound); render(); },
  };

  app.addEventListener('click', ev => {
    const el = ev.target.closest('[data-act]');
    if (!el || el.disabled) return;
    if (el.dataset.act === 'close' && el.classList.contains('overlay') && ev.target.closest('[data-stop]') && !ev.target.closest('button')) return;
    const fn = acts[el.dataset.act];
    if (fn) fn(el);
  });
  app.addEventListener('keydown', ev => {
    if (ev.key !== 'Enter' || ev.target.tagName !== 'INPUT') return;
    if (ev.target.id === 'code' || S.invite) acts.join(); else acts.create();
  });
  app.addEventListener('input', ev => {
    if (ev.target.id === 'code') S.codeDraft = ev.target.value = ev.target.value.toUpperCase().replace(/[^A-Z]/g, '');
    if (ev.target.id === 'name') S.nameDraft = ev.target.value;
  });
  document.addEventListener('keydown', ev => { if (ev.key !== 'Escape') return; if (cer.replay) { cerHide(); render(); syncCredits(); } else if (S.modal) acts.close(); });
  addEventListener('resize', () => aimDeck(S.game));

  render();
  const saved = store.get('session');
  if (saved && saved.code && (!S.invite || S.invite === saved.code)) openRoom(saved.code, null);
})();
