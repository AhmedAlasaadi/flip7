'use strict';
// One game room: lobby, players, turn pump, reconnects. Transport-agnostic so the
// same logic runs on the Node server (server.js) and on Cloudflare (worker/index.js).
// A "conn" is any object with send(string) and close().
const { Game } = require('./engine');

const MAX_PLAYERS = 12;
const rid = n => {
  const a = new Uint8Array(n);
  globalThis.crypto.getRandomValues(a);
  return [...a].map(b => b.toString(16).padStart(2, '0')).join('');
};
const cleanName = s => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16) || 'Player';
const AVATARS = 12;
const cleanAvatar = v => { const n = Math.floor(Number(v)); return n >= 0 && n < AVATARS ? n : 0; };
const tx = (conn, msg) => { try { if (conn) conn.send(JSON.stringify(msg)); } catch (e) {} };

// Running time of the award scenes that are longer than the usual 8 seconds, in ms. Keep in step with `dur` in public/awards.js.
const AWARD_RUN = { gambler: 9000, nerd: 9000, unluckiest: 12600, champion: 10800, sniper: 9000, kingslayer: 9600, mastermind: 11400, wall: 10800, thief: 10500 };

class Room {
  constructor(code, opts = {}) {
    this.code = code;
    this.opts = opts;
    this.stepMs = opts.stepMs == null ? 950 : opts.stepMs;   // pause between automatic flips
    this.awayMs = opts.awayMs == null ? 20000 : opts.awayMs; // grace before a disconnected player is auto-played
    this.nopeMs = opts.nopeMs == null ? 8000 : opts.nopeMs;   // how long a player has to answer with a Nope (Chaos)
    this.leftMs = opts.leftMs == null ? 1200 : opts.leftMs;   // how soon a player who left, or was removed, is played for
    this.idleMs = opts.idleMs == null ? 20000 : opts.idleMs;  // a connected player who sits on their move this long is marked as away
    this.secMs = opts.secMs == null ? 1000 : opts.secMs;      // the length of a second of the turn timer (tests shorten it)
    this.players = [];
    this.hostId = null;
    this.target = 200;
    this.chaos = false;      // Chaos mode, chosen by the host in the lobby
    this.turnSec = 0;        // the turn timer, chosen by the host in the lobby: 0 (no timer), 10 or 15 seconds
    this.game = null;
    this.stepTimer = null;
    this.awayTimer = null;
    this.idleTimer = null;
    this.waitKey = '';       // which wait the timers belong to
    this.waitPid = null; this.turnEnds = 0;   // whose turn timer is running, and when it runs out
    this.leadMs = opts.leadMs == null ? 2800 : opts.leadMs;     // pause between the last card and the awards
    this.awardMs = opts.awardMs == null ? 9500 : opts.awardMs;  // how long each award is on screen
    this.ceremony = null;
    this.cerTimer = null;
    this.touched = Date.now();
  }

  snapshot() {
    return {
      code: this.code, hostId: this.hostId, target: this.target, chaos: this.chaos, turnSec: this.turnSec,
      players: this.players.map(p => ({ id: p.id, token: p.token, name: p.name, avatar: p.avatar || 0, ready: p.ready, left: !!p.left, kicked: !!p.kicked })),
      game: this.game ? this.game.dump() : null,
      ceremony: this.ceremony,
    };
  }

  static restore(d, opts) {
    const r = new Room(d.code, opts);
    r.hostId = d.hostId; r.target = d.target; r.chaos = !!d.chaos; r.turnSec = [10, 15].includes(d.turnSec) ? d.turnSec : 0;
    r.players = d.players.map(p => ({ ...p, connected: false, conn: null }));
    r.game = d.game ? Game.load(d.game) : null;
    r.ceremony = d.ceremony || null;
    return r;
  }

  anyConnected() { return this.players.some(p => p.connected); }

  broadcast() {
    const base = {
      t: 'state',
      room: { code: this.code, hostId: this.hostId, target: this.target, chaos: this.chaos, timer: this.turnSec,
        // the turn timer that is running: whose it is, how long it is and how much of it is left
        wait: this.turnEnds ? { pid: this.waitPid, ms: this.turnSec * this.secMs, left: Math.max(0, this.turnEnds - Date.now()) } : null,
        players: this.players.map(p => ({ id: p.id, name: p.name, avatar: p.avatar || 0, ready: p.ready, again: !!p.again, connected: p.connected, afk: !!p.afk, left: !!p.left })),
        ceremony: this.ceremony ? { idx: this.ceremony.idx, n: this.ceremony.n, done: this.ceremony.done, elapsed: Date.now() - this.ceremony.at } : null },
    };
    // In a Chaos game every player gets their own view (their hand and their Peek are private). Views are built first, then sent together,
    // so everyone hears at the same moment.
    const g = this.game, shared = g && !g.chaos ? g.view(null) : null;
    const out = this.players.filter(p => p.conn).map(p => [p.conn, { ...base, game: g ? shared || g.view(p.id) : null, you: p.id }]);
    for (const [conn, msg] of out) tx(conn, msg);
    this.touched = Date.now();
    if (this.opts.onSave) this.opts.onSave(this.snapshot());
  }

  pump() {
    if (this.stepTimer) return;
    const tick = () => {
      this.stepTimer = null;
      if (!this.game) return;
      const r = this.game.step();
      if (r === 'more' || r === 'gameOver') this.clearWait(); else this.watchAway();   // the timer is set before everyone is told, so the message carries it
      this.broadcast();
      if (r === 'more') this.stepTimer = setTimeout(tick, this.stepMs);
      else if (r === 'gameOver') this.startCeremony();
    };
    tick();
  }

  // ----- awards ceremony: one shared timeline, so every player sees the same award at the same time -----
  startCeremony() {
    if (this.ceremony) return;
    const n = (this.game.awards || []).length;
    this.ceremony = { idx: -1, n, done: n === 0, at: Date.now(), skips: [], skipAll: [] };
    this.broadcast();
    if (n) this.cerTimer = setTimeout(() => this.nextAward(), this.leadMs);
  }

  // Each award stays up for as long as its scene runs, plus a moment to read the result. Most scenes run 8 seconds; the ones listed in
  // AWARD_RUN run longer. Scaled by awardMs, so a test that shortens the ceremony shortens every award by the same amount.
  awardLen() {
    const a = (this.game.awards || [])[this.ceremony.idx];
    return Math.round(this.awardMs * ((AWARD_RUN[a && a.key] || 8000) + 1500) / 9500);
  }

  nextAward() {
    clearTimeout(this.cerTimer); this.cerTimer = null;
    const c = this.ceremony;
    if (!c || c.done) return;
    c.idx++; c.at = Date.now(); c.skips = [];
    if (c.idx >= c.n) { c.done = true; this.broadcast(); return; }
    this.broadcast();
    this.cerTimer = setTimeout(() => this.nextAward(), this.awardLen());
    this.checkSkips();
  }

  // Move on early once every connected player has skipped the current award.
  checkSkips() {
    const c = this.ceremony;
    if (!c || c.done || c.idx < 0) return;
    const live = this.players.filter(p => p.connected);
    if (live.length && live.every(p => c.skipAll.includes(p.id) || c.skips.includes(p.id))) this.nextAward();
  }

  resumeCeremony() {
    const c = this.ceremony;
    if (!c || c.done || this.cerTimer) return;
    const left = (c.idx < 0 ? this.leadMs : this.awardLen()) - (Date.now() - c.at);
    this.cerTimer = setTimeout(() => this.nextAward(), Math.max(0, left));
  }

  clearWait() {
    clearTimeout(this.awayTimer); clearTimeout(this.idleTimer);
    this.awayTimer = this.idleTimer = null; this.waitKey = ''; this.waitPid = null; this.turnEnds = 0;
  }

  // The game is waiting on a player. Someone who is disconnected is played for after a grace period; with a turn timer set, so is
  // someone who is connected and lets it run out. Without a timer, a connected player who sits on their move is marked as away,
  // which lets the host remove them. Call this before broadcast(), so the message carries the timer.
  watchAway() {
    const g = this.game, pid = g ? g.current() : null;
    if (!pid) return this.clearWait();
    const pl = this.players.find(p => p.id === pid), live = !!(pl && pl.connected), limit = this.turnSec * this.secMs;
    const key = [pid, g.phase, g.seq, g.uid, live, !!(pl && pl.left), limit].join('|');
    if (key === this.waitKey && (this.awayTimer || this.idleTimer)) return;   // the same wait: its clock keeps running
    this.clearWait(); this.waitKey = key;
    const mine = () => this.game === g && g.current() === pid;
    const play = () => {   // the safe move on their behalf: bank what they have, or take the card themselves
      if (!mine()) return false;
      if (g.phase === 'turn') return g.stay(pid);
      if (g.phase !== 'choose') return false;
      const v = g.view().chooser;
      return g.choose(pid, v.targets.includes(pid) ? pid : v.targets[0]);
    };
    if (g.phase === 'nope') {   // a Nope has to be answered quickly, whoever it is; no answer lets the card happen
      this.awayTimer = setTimeout(() => {
        this.awayTimer = null;
        if (mine() && g.phase === 'nope' && g.answerNope(pid, false)) this.pump();
      }, live ? this.nopeMs : this.leftMs);
      return;
    }
    if (!live) {
      this.awayTimer = setTimeout(() => {
        this.awayTimer = null;
        const still = this.players.find(p => p.id === pid);
        if (still && still.connected) return;
        if (play()) this.pump();
      }, pl && pl.left ? this.leftMs : limit ? Math.min(this.awayMs, limit) : this.awayMs);
      return;
    }
    if (limit) {
      this.waitPid = pid; this.turnEnds = Date.now() + limit;
      this.awayTimer = setTimeout(() => {
        this.awayTimer = null;
        if (!play()) return;
        const p = this.players.find(q => q.id === pid);
        if (p) p.afk = true;
        this.pump();
      }, limit);
      return;
    }
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      const p = this.players.find(q => q.id === pid);
      if (mine() && p && p.connected && !p.afk) { p.afk = true; this.broadcast(); }
    }, this.idleMs);
  }

  removeFromLobby(pl) {
    this.players = this.players.filter(p => p !== pl);
    if (!this.players.length) { this.destroy(); return; }
    if (this.hostId === pl.id) this.hostId = this.players[0].id;
    this.broadcast();
  }

  destroy() {
    clearTimeout(this.stepTimer); clearTimeout(this.awayTimer); clearTimeout(this.idleTimer); clearTimeout(this.cerTimer);
    for (const p of this.players) clearTimeout(p.dropTimer);
    if (this.opts.onEmpty) this.opts.onEmpty(this);
  }

  // In the lobby, a player who stays disconnected for a few seconds loses the seat.
  armLobbyDrops() {
    if (this.game) return;
    for (const p of this.players) {
      if (p.connected || p.dropTimer) continue;
      p.dropTimer = setTimeout(() => { p.dropTimer = null; if (!p.connected && !this.game) this.removeFromLobby(p); }, 8000);
    }
  }

  attach(conn, pl) {
    if (pl.conn && pl.conn !== conn) { pl.conn.player = null; pl.conn.room = null; try { pl.conn.close(); } catch (e) {} }
    clearTimeout(pl.dropTimer); pl.dropTimer = null;
    pl.conn = conn; pl.connected = true; pl.left = false; pl.afk = false;
    conn.room = this; conn.player = pl;
    tx(conn, { t: 'joined', code: this.code, you: pl.id, token: pl.token });
    const resume = this.game && this.game.phase === 'auto' && !this.stepTimer;   // after a restore
    if (!resume) this.watchAway();
    this.broadcast();
    this.armLobbyDrops();
    if (resume) this.pump();
    this.resumeCeremony();
  }

  join(conn, m, creating) {
    if (m.token) {
      const old = this.players.find(p => p.token === m.token);
      if (old && old.kicked) return tx(conn, { t: 'error', code: 'kicked', msg: 'The host removed you from this game.' });
      if (old) return this.attach(conn, old);
    }
    if (this.game) return tx(conn, { t: 'error', code: 'started', msg: 'That game has already started.' });
    if (this.players.length >= MAX_PLAYERS) return tx(conn, { t: 'error', code: 'full', msg: 'That room is full.' });
    const pl = { id: rid(4), token: rid(12), name: cleanName(m.name), avatar: cleanAvatar(m.avatar), ready: false, connected: true, conn: null };
    this.players.push(pl);
    if (creating || !this.hostId) this.hostId = pl.id;
    this.attach(conn, pl);
  }

  drop(conn) {
    const pl = conn.player;
    if (!pl || pl.conn !== conn) return;
    pl.conn = null; pl.connected = false;
    if (this.game) this.watchAway();
    this.broadcast();
    if (!this.game) this.armLobbyDrops();
    this.checkSkips();
  }

  handle(conn, m) {
    const pl = conn.player, g = this.game;
    if (pl.afk && m.t !== 'leave') { pl.afk = false; this.broadcast(); }   // they are back: anything a player sends is a tap of theirs
    switch (m.t) {
      case 'avatar':
        pl.avatar = cleanAvatar(m.avatar);
        return this.broadcast();
      case 'ready':
        if (g) return;
        pl.ready = !!m.ready;
        return this.broadcast();
      case 'config': {
        if (g || this.hostId !== pl.id) return;
        const t = Number(m.target);
        if ([100, 150, 200, 300].includes(t)) this.target = t;
        if (m.mode === 'chaos' || m.mode === 'classic') this.chaos = m.mode === 'chaos';
        if (m.timer != null && [0, 10, 15].includes(Number(m.timer))) this.turnSec = Number(m.timer);
        return this.broadcast();
      }
      case 'kick': {   // the host removes a player: anyone in the lobby; in a game, only someone who is away
        if (this.hostId !== pl.id) return;
        const t = this.players.find(p => p.id === String(m.pid));
        if (!t || t === pl || t.left) return;
        if (g && (g.phase === 'gameOver' || (t.connected && !t.afk))) return;
        if (t.conn) { tx(t.conn, { t: 'kicked' }); t.conn.room = null; t.conn.player = null; }
        t.conn = null; t.connected = false; t.left = true; t.kicked = true; t.afk = false;
        if (!g) return this.removeFromLobby(t);
        g.say('info', `${t.name} was removed by the host`, t.id);
        this.watchAway(); this.broadcast(); this.checkSkips();
        return;
      }
      case 'start':
        if (g || this.hostId !== pl.id) return;
        if (this.players.length < 2) return tx(conn, { t: 'error', msg: 'You need at least 2 players.' });
        if (this.players.some(p => p.id !== this.hostId && !p.ready)) return tx(conn, { t: 'error', msg: 'Everyone needs to be ready first.' });
        this.game = new Game(this.players.map(p => ({ id: p.id, name: p.name })), { target: this.target, chaos: this.chaos });
        this.game.startRound();
        return this.pump();
      case 'play': {   // a Chaos card from the hand
        if (!g) return;
        const num = v => (Number.isInteger(v) ? v : null);
        if (g.play(pl.id, String(m.k), { pid: m.pid == null ? null : String(m.pid), take: num(m.take), give: num(m.give), v: num(m.v), item: m.item === 'second' ? 'second' : num(m.item) })) this.pump();
        return;
      }
      case 'alter': if (g && Array.isArray(m.order) && g.reorder(pl.id, m.order.slice(0, 3).map(Number))) this.pump(); return;   // the new order of the top cards
      case 'nope': if (g && g.answerNope(pl.id, !!m.yes)) this.pump(); return;
      case 'hit': if (g && g.hit(pl.id)) this.pump(); return;
      case 'stay': if (g && g.stay(pl.id)) this.pump(); return;
      case 'target': if (g && g.choose(pl.id, String(m.pid))) this.pump(); return;
      case 'next': if (g && g.phase === 'roundEnd' && g.startRound()) this.pump(); return;
      case 'again':
        if (!g || g.phase !== 'gameOver') return;
        // Players say they want another game; the room only reopens when the host does.
        // (If the host has gone, the first player to ask becomes the host.)
        if (!this.players.some(p => p.id === this.hostId && p.connected)) this.hostId = pl.id;
        if (pl.id !== this.hostId) { pl.again = true; return this.broadcast(); }
        clearTimeout(this.cerTimer); this.cerTimer = null; this.ceremony = null;
        this.game = null;
        this.players = this.players.filter(p => p.connected);
        for (const p of this.players) { p.ready = false; p.again = false; }
        if (!this.players.some(p => p.id === this.hostId)) this.hostId = this.players[0].id;
        return this.broadcast();
      case 'cskip': {
        const c = this.ceremony;
        if (!c || c.done || Number(m.idx) !== c.idx) return;
        if (!c.skips.includes(pl.id)) c.skips.push(pl.id);
        return this.checkSkips();
      }
      case 'cskipall': {
        const c = this.ceremony;
        if (!c || c.done) return;
        if (!c.skipAll.includes(pl.id)) c.skipAll.push(pl.id);
        return this.checkSkips();
      }
      case 'leave':
        conn.room = null; conn.player = null;
        pl.conn = null; pl.connected = false; pl.left = true;
        tx(conn, { t: 'left' });
        if (!g) this.removeFromLobby(pl);
        else { this.watchAway(); this.broadcast(); }
        return;
    }
  }
}

// Routes one client message. reg = { get(): Room|null, set(room), opts }.
function dispatch(conn, m, code, reg) {
  if (!m || typeof m.t !== 'string') return;
  if (m.t === 'ping') return tx(conn, { t: 'pong' });
  if (!conn.player) {
    if (m.t === 'create') {
      if (reg.get()) return tx(conn, { t: 'error', code: 'taken', msg: 'That room code is already in use.' });
      const room = new Room(code, reg.opts);
      reg.set(room);
      return room.join(conn, m, true);
    }
    if (m.t === 'join') {
      const room = reg.get();
      if (!room) return tx(conn, { t: 'error', code: 'noroom', msg: 'Room not found. Check the code and try again.' });
      return room.join(conn, m);
    }
    return;
  }
  try { conn.room.handle(conn, m); } catch (e) { console.error('handler error', m.t, e); }
}

const validCode = c => /^[A-HJ-NP-Z]{4}$/.test(c || '');

module.exports = { Room, dispatch, validCode };
