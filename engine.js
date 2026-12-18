'use strict';
// Flip 7 rules engine. Pure game logic, no networking.
// Deck (94): numbers 0-12 (one 0, then N copies of each N), +2 +4 +6 +8 +10, x2,
// 3x Freeze, 3x Flip Three, 3x Second Chance.
// Chaos mode adds 28 Chaos cards, a fixed number of each. They go to a hidden hand (two at most, for the round) instead of the table:
// Peek, Burn, Shuffle and Alter leave it your move; Dodge, Swap, Steal, Force, Reverse and Bottom use your turn; Nope answers a Freeze,
// Flip Three, Swap, Steal or Force that another player aims at you.
// The deck is one pile in one order. It is shuffled when the game starts, when it runs out (the discards come back) and when someone
// plays Shuffle, and at no other time: the next card is the same card whoever takes it.
const CHAOS = { peek: 3, dodge: 3, swap: 3, burn: 2, steal: 3, force: 3, nope: 3, shuffle: 2, reverse: 2, bottom: 2, alter: 2 };
const CHAOS_NAME = { peek: 'Peek', dodge: 'Dodge', swap: 'Swap', burn: 'Burn', steal: 'Steal', force: 'Force', nope: 'Nope', shuffle: 'Shuffle', reverse: 'Reverse', bottom: 'Bottom', alter: 'Alter', freeze: 'Freeze', flip3: 'Flip Three' };

function buildDeck(chaos) {
  const d = [];
  let id = 1;
  d.push({ id: id++, k: 'num', v: 0 });
  for (let v = 1; v <= 12; v++) for (let i = 0; i < v; i++) d.push({ id: id++, k: 'num', v });
  for (const v of [2, 4, 6, 8, 10]) d.push({ id: id++, k: 'mod', v });
  d.push({ id: id++, k: 'x2' });
  for (const a of ['freeze', 'flip3', 'second']) for (let i = 0; i < 3; i++) d.push({ id: id++, k: a });
  if (chaos) for (const v of Object.keys(CHAOS)) for (let i = 0; i < CHAOS[v]; i++) d.push({ id: id++, k: 'chaos', v });
  return d;
}

function shuffle(a, rng) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function cardName(c) {
  if (c.k === 'num') return String(c.v);
  if (c.k === 'mod') return '+' + c.v;
  if (c.k === 'x2') return 'x2';
  if (c.k === 'chaos') return CHAOS_NAME[c.v];
  if (c.k === 'freeze') return 'Freeze';
  if (c.k === 'flip3') return 'Flip Three';
  return 'Second Chance';
}

function scoreOf(p) {
  if (p.status === 'busted') return 0;
  let s = p.nums.reduce((a, c) => a + c.v, 0);
  if (p.mods.some(c => c.k === 'x2')) s *= 2;
  s += p.mods.reduce((a, c) => a + (c.k === 'mod' ? c.v : 0), 0);
  if (p.flip7) s += 15;
  return s;
}

class Game {
  constructor(players, opts = {}) {
    this.rng = opts.rng || Math.random;
    this.target = opts.target || 200;
    this.chaos = !!opts.chaos;
    this.players = players.map(p => ({
      id: p.id, name: p.name, total: 0,
      nums: [], mods: [], acts: [], hand: [], bustCard: null, status: 'active', flip7: false, roundScore: null,
      // Tracked all game long; the end-of-game awards are chosen from these.
      stats: { hits: 0, stays: 0, riskyHits: 0, riskySurvived: 0, busts: 0, earlyBusts: 0, lost: 0, saves: 0, flip7s: 0, mods: 0, frozen: 0, ranks: [], gaps: [], rounds: [], chaos: 0, nopes: 0, steals: 0, snipes: 0, kings: 0, shots: 0 },
    }));
    this.deck = opts.deck || shuffle(buildDeck(this.chaos), this.rng);
    this.discard = [];
    this.round = 0;
    this.dealer = -1;
    this.turn = 0;
    this.needNext = false;
    this.stack = [];
    this.phase = 'idle';
    this.flip7By = null;
    this.outOfCards = false;
    this.winner = null;
    this.awards = null;
    this.hitBy = null;
    this.uid = 0;
    this.lastDraw = null;
    this.peek = null;      // who is looking at the top card of the deck (Chaos)
    this.cast = null;      // the last Chaos card played, for the clients' banner
    this.forced = null;    // a Force in flight: who made whom hit
    this.dir = 1;          // which way the turn goes round the table; Reverse flips it for the rest of the round
    this.alter = null;     // who is rearranging the top cards of the deck (Alter)
    this.seq = 0;
    this.log = [];
  }

  say(type, text, pid) {
    this.log.push({ n: ++this.seq, type, text, pid: pid == null ? null : pid, round: this.round });
    if (this.log.length > 60) this.log.shift();
  }

  startRound() {
    if (this.phase !== 'idle' && this.phase !== 'roundEnd') return false;
    const n = this.players.length;
    for (const p of this.players) {
      this.discard.push(...p.nums, ...p.mods, ...p.acts, ...p.hand);
      if (p.bustCard) this.discard.push(p.bustCard);
      p.nums = []; p.mods = []; p.acts = []; p.hand = []; p.bustCard = null;
      p.status = 'active'; p.flip7 = false; p.roundScore = null;
    }
    this.round++;
    this.dealer = (this.dealer + 1) % n;
    this.stack = [];
    // Dealer deals one card to each player, starting on their left, themselves last.
    for (let i = n; i >= 1; i--) this.stack.push({ t: 'deal', pi: (this.dealer + i) % n });
    this.turn = this.dealer;
    this.needNext = true;
    this.flip7By = null;
    this.outOfCards = false;
    this.lastDraw = null;
    this.peek = null; this.forced = null; this.dir = 1; this.alter = null;
    this.phase = 'auto';
    this.say('round', `Round ${this.round} — ${this.players[this.dealer].name} deals`, this.players[this.dealer].id);
    return true;
  }

  // Make sure there is a card to take: when the deck is empty the discards are shuffled back in.
  refill() {
    if (this.deck.length) return true;
    if (!this.discard.length) return false;
    this.deck = shuffle(this.discard, this.rng);
    this.discard = [];
    this.peek = null; this.alter = null;
    this.say('reshuffle', 'Deck ran out — discards reshuffled');
    return true;
  }

  // The top card of the deck, or the bottom one (the Bottom card). The top is the end of the list.
  draw(bottom) {
    if (!this.refill()) return null;
    this.alter = null;
    const c = bottom ? this.deck.shift() : this.deck.pop();
    if (!bottom || !this.deck.length) this.peek = null;   // a peeked top card is still the top card after a pull from the bottom
    c.uid = ++this.uid;
    return c;
  }

  isActive(i) { return this.players[i].status === 'active'; }
  hasSecond(p) { return p.acts.some(c => c.k === 'second'); }
  hasNope(p) { return p.hand.some(c => c.v === 'nope'); }

  nextActive(from) {
    const n = this.players.length;
    for (let i = 1; i <= n; i++) {
      const idx = ((from + i * this.dir) % n + n) % n;
      if (this.isActive(idx)) return idx;
    }
    return -1;
  }

  legalTargets(task) {
    const out = [];
    this.players.forEach((p, i) => {
      if (p.status !== 'active') return;
      if (task.card.k === 'second' && (i === task.pi || this.hasSecond(p))) return;
      out.push(i);
    });
    return out;
  }

  give(pi, card, f3) {
    const p = this.players[pi];
    const viaHit = this.hitBy; 
    this.lastDraw = { uid: card.uid, k: card.k, v: card.v, pi };   // so every client can show the pull
    if (card.k === 'num') {
      if (p.nums.some(c => c.v === card.v)) {
        const sc = p.acts.findIndex(c => c.k === 'second');
        if (sc >= 0) {
          p.stats.saves++;
          this.discard.push(p.acts.splice(sc, 1)[0], card);
          this.say('saved', `${p.name} flipped a second ${card.v} — Second Chance saves them`, p.id);
        } else {
          p.stats.busts++;
          p.stats.lost += scoreOf(p);
          if (p.nums.length <= 3) p.stats.earlyBusts++;
          p.bustCard = card;
          p.status = 'busted';
          if (this.forced && this.forced.to === pi) this.players[this.forced.by].stats.snipes++;
          this.say('bust', `${p.name} flipped a second ${card.v} and BUSTS`, p.id);
        }
      } else {
        p.nums.push(card);
        if (this.hitBy && this.hitBy.pi === pi && this.hitBy.risky) p.stats.riskySurvived++;
        if (p.nums.length === 7) {
          p.stats.flip7s++;
          p.flip7 = true;
          this.flip7By = pi;
          this.say('flip7', `FLIP 7! ${p.name} flipped seven different numbers (+15)`, p.id);
        } else {
          this.say('deal', `${p.name} flipped ${card.v}`, p.id);
        }
      }
    } else if (card.k === 'mod' || card.k === 'x2') {
      p.mods.push(card);
      p.stats.mods += card.k === 'x2' ? 2 : 1;
      this.say('deal', `${p.name} flipped ${cardName(card)}`, p.id);
    } else if (card.k === 'second') {
      if (!this.hasSecond(p)) {
        p.acts.push(card);
        this.say('second', `${p.name} flipped a Second Chance and keeps it`, p.id);
      } else {
        this.say('deal', `${p.name} flipped another Second Chance — must give it away`, p.id);
        this.stack.push({ t: 'action', card, pi });
      }
    } else if (card.k === 'chaos') {   // into the hand; the others only learn that it was a Chaos card
      if (p.hand.length < 2) {
        p.hand.push(card);
        this.say('chaos', `${p.name} picked up a Chaos card`, p.id);
      } else {
        this.discard.push(card);
        this.say('info', `${p.name} already holds two Chaos cards — this one is discarded`, p.id);
      }
    } else if (f3) {
      f3.pending.push(card);
      this.say('deal', `${p.name} flipped ${cardName(card)} — set aside until Flip Three is done`, p.id);
    } else {
      this.say('deal', `${p.name} flipped ${cardName(card)}`, p.id);
      this.stack.push({ t: 'action', card, pi });
    }
    if (viaHit) this.hitBy = null;
    if (this.forced && this.forced.to === pi) this.forced = null;
  }

  // An effect pointed at a player. If it comes from someone else and they hold a Nope, they answer first.
  aim(eff) {
    const t = this.players[eff.to];
    if (this.chaos && eff.kind !== 'second' && eff.to !== eff.by && t.status === 'active' && this.hasNope(t)) this.stack.push({ t: 'nope', eff });
    else this.resolve(eff);
  }

  // The one player ahead of everyone on banked points (nobody, while it is level).
  isLeader(i) {
    const max = Math.max(...this.players.map(p => p.total));
    return max > 0 && this.players[i].total === max && this.players.filter(p => p.total === max).length === 1;
  }

  resolve(eff) {
    const o = this.players[eff.by], t = this.players[eff.to];
    if (this.chaos && eff.to !== eff.by && eff.kind !== 'second' && this.isLeader(eff.to)) o.stats.kings++;
    if (eff.to !== eff.by && (eff.kind === 'force' || eff.kind === 'freeze')) o.stats.shots++;   // the Sniper counts Forces and Freezes that land on someone else
    if (eff.card) return this.apply(eff.card, eff.by, eff.to);
    if (eff.kind === 'swap') {
      if (!this.canSwap(o, t, eff.take, eff.give)) { this.say('info', 'The swap is no longer possible'); return; }
      const a = t.nums.findIndex(c => c.v === eff.take), b = o.nums.findIndex(c => c.v === eff.give);
      [o.nums[b], t.nums[a]] = [t.nums[a], o.nums[b]];
      this.say('chaos', `${o.name} swaps their ${eff.give} for ${t.name}'s ${eff.take}`, t.id);
    } else if (eff.kind === 'steal') {
      if (!this.canSteal(o, t, eff.item)) { this.say('info', 'There is nothing left to steal'); return; }
      const from = eff.item === 'second' ? t.acts : t.mods, to = eff.item === 'second' ? o.acts : o.mods;
      const i = from.findIndex(c => eff.item === 'second' ? c.k === 'second' : c.uid === eff.item), card = from.splice(i, 1)[0];
      to.push(card); o.stats.steals++;
      this.say('chaos', `${o.name} steals ${card.k === 'second' ? 'a Second Chance' : cardName(card)} from ${t.name}`, t.id);
    } else if (eff.kind === 'force') {
      this.forced = { by: eff.by, to: eff.to };
      this.stack.push({ t: 'deal', pi: eff.to });
      this.say('chaos', `${o.name} forces ${t.name} to hit`, t.id);
    }
  }

  canSwap(p, t, take, give) {
    const has = (q, v) => q.nums.some(c => c.v === v);
    return take !== give && has(t, take) && !has(p, take) && has(p, give) && !has(t, give);
  }
  canSteal(p, t, item) {
    return item === 'second' ? this.hasSecond(t) && !this.hasSecond(p) : t.mods.some(c => c.uid === item);
  }

  // Play a Chaos card from the hand on your own turn. Returns false when the play is not legal.
  play(pid, k, a = {}) {
    if (!this.chaos || this.phase !== 'turn' || this.players[this.turn].id !== pid) return false;
    const pi = this.turn, p = this.players[pi], hi = p.hand.findIndex(c => c.v === k);
    if (hi < 0 || k === 'nope') return false;
    const ti = a.pid == null ? -1 : this.players.findIndex(q => q.id === a.pid), t = this.players[ti];
    const other = ti >= 0 && ti !== pi && t.status === 'active';
    let eff = null;
    if (k === 'peek' || k === 'shuffle' || k === 'alter' || k === 'bottom') { if (!this.refill()) return false; }
    else if (k === 'burn') { if (!p.nums.some(c => c.v === a.v)) return false; }
    else if (k === 'swap') { if (!other || !this.canSwap(p, t, a.take, a.give)) return false; eff = { kind: 'swap', by: pi, to: ti, take: a.take, give: a.give }; }
    else if (k === 'steal') { if (!other || !this.canSteal(p, t, a.item)) return false; eff = { kind: 'steal', by: pi, to: ti, item: a.item }; }
    else if (k === 'force') { if (!other) return false; eff = { kind: 'force', by: pi, to: ti }; }
    else if (k !== 'dodge' && k !== 'reverse') return false;
    this.discard.push(p.hand.splice(hi, 1)[0]);
    p.stats.chaos++;
    this.alter = null;
    this.cast = { n: ++this.seq, k, byId: p.id, toId: eff ? t.id : null };
    if (k === 'peek') {
      this.peek = { pi };
      this.say('chaos', `${p.name} plays Peek and looks at the top card`, p.id);
      return true;            // still their move
    }
    if (k === 'burn') {
      this.discard.push(p.nums.splice(p.nums.findIndex(c => c.v === a.v), 1)[0]);
      this.say('chaos', `${p.name} plays Burn and destroys their ${a.v}`, p.id);
      return true;            // still their move
    }
    if (k === 'shuffle') {
      shuffle(this.deck, this.rng);
      this.peek = null;       // whatever anyone knew about the top card is gone
      this.say('chaos', `${p.name} plays Shuffle and the deck is shuffled`, p.id);
      return true;            // still their move
    }
    if (k === 'alter') {
      this.alter = { pi, n: Math.min(3, this.deck.length) };
      this.say('chaos', `${p.name} plays Alter and looks at the top ${this.alter.n === 1 ? 'card' : this.alter.n + ' cards'}`, p.id);
      return true;            // still their move
    }
    this.needNext = true;
    this.phase = 'auto';
    if (k === 'bottom') {     // a hit like any other, from the other end of the deck
      p.stats.hits++;
      if (p.nums.length >= 4) p.stats.riskyHits++;
      this.hitBy = { pi, risky: p.nums.length >= 4 };
      this.stack.push({ t: 'deal', pi, bottom: true });
      this.say('chaos', `${p.name} plays Bottom and takes the bottom card`, p.id);
    } else if (k === 'reverse') {
      this.dir = -this.dir;
      this.say('chaos', `${p.name} plays Reverse and the turn goes the other way`, p.id);
    } else if (k === 'dodge') this.say('chaos', `${p.name} plays Dodge and skips this turn`, p.id);
    else { this.say('chaos', `${p.name} plays ${CHAOS_NAME[k]} on ${t.name}`, t.id); this.aim(eff); }
    return true;
  }

  // The answer to Alter: the top cards go back in the order asked for. `order` lists them by where they were, the top card being 0.
  reorder(pid, order) {
    if (this.phase !== 'turn' || !this.alter || this.alter.pi !== this.turn || this.players[this.turn].id !== pid) return false;
    const n = this.alter.n, top = this.deck.slice(-n).reverse();
    if (!Array.isArray(order) || order.length !== n || [...order].sort().join() !== top.map((_, i) => i).join()) return false;
    this.deck.splice(this.deck.length - n, n, ...order.map(i => top[i]).reverse());
    this.alter = null;
    this.peek = { pi: this.turn };   // they know what is on top now
    this.say('chaos', `${this.players[this.turn].name} puts the top ${n === 1 ? 'card' : 'cards'} back`, pid);
    return true;
  }

  // The answer to "use your Nope?".
  answerNope(pid, yes) {
    if (this.phase !== 'nope') return false;
    const top = this.stack[this.stack.length - 1], eff = top.eff, t = this.players[eff.to], o = this.players[eff.by];
    if (t.id !== pid) return false;
    this.stack.pop();
    this.phase = 'auto';
    if (yes) {
      this.discard.push(t.hand.splice(t.hand.findIndex(c => c.v === 'nope'), 1)[0]);
      if (eff.card) this.discard.push(eff.card);
      t.stats.nopes++;
      this.cast = { n: ++this.seq, k: 'nope', byId: t.id, toId: o.id };
      this.say('nope', `${t.name} says NOPE to ${o.name}'s ${CHAOS_NAME[eff.kind]}`, t.id);
    } else this.resolve(eff);
    return true;
  }

  apply(card, ownerIdx, targetIdx) {
    const o = this.players[ownerIdx], t = this.players[targetIdx];
    const who = ownerIdx === targetIdx ? 'themself' : t.name;
    t.acts.push(card);
    if (card.k === 'freeze') {
      if (ownerIdx !== targetIdx) t.stats.frozen++;
      t.status = 'frozen';
      this.say('freeze', ownerIdx === targetIdx
        ? `${o.name} is frozen and banks ${scoreOf(t)}`
        : `${o.name} freezes ${t.name} — they bank ${scoreOf(t)}`, t.id);
    } else if (card.k === 'flip3') {
      this.stack.push({ t: 'flip3', pi: targetIdx, left: 3, pending: [] });
      this.say('flip3', `${o.name} plays Flip Three on ${who}`, t.id);
    } else {
      this.say('second', `${o.name} gives a Second Chance to ${t.name}`, t.id);
    }
  }

  // Performs one visible step. Returns 'more' (call again), 'wait' (needs player
  // input), 'roundEnd' or 'gameOver'.
  step() {
    for (;;) {
      if (this.phase === 'roundEnd' || this.phase === 'gameOver' || this.phase === 'idle') return this.phase;
      if (this.flip7By != null || this.outOfCards || !this.players.some(p => p.status === 'active')) return this.endRound();
      const top = this.stack[this.stack.length - 1];
      if (!top) {
        if (this.needNext) { this.turn = this.nextActive(this.turn); this.needNext = false; }
        this.phase = 'turn';
        return 'wait';
      }
      this.phase = 'auto';
      if (top.t === 'nope') {   // someone may answer with a Nope
        const t = this.players[top.eff.to];
        if (t.status !== 'active' || !this.hasNope(t)) { this.stack.pop(); this.resolve(top.eff); return 'more'; }
        this.phase = 'nope';
        return 'wait';
      }
      if (top.t === 'deal') {
        this.stack.pop();
        if (!this.isActive(top.pi)) continue;
        const c = this.draw(top.bottom);
        if (!c) { this.outOfCards = true; continue; }
        this.give(top.pi, c, null);
        return 'more';
      }
      if (top.t === 'flip3') {
        if (!this.isActive(top.pi)) {
          this.stack.pop();
          if (top.pending.length) {
            this.discard.push(...top.pending);
            this.say('info', `Set-aside action cards are discarded`);
          }
          continue;
        }
        if (top.left > 0) {
          top.left--;
          const c = this.draw();
          if (!c) { this.outOfCards = true; continue; }
          this.give(top.pi, c, top);
          return 'more';
        }
        this.stack.pop();
        for (let i = top.pending.length - 1; i >= 0; i--) this.stack.push({ t: 'action', card: top.pending[i], pi: top.pi });
        continue;
      }
      // action card waiting to be played
      const owner = this.players[top.pi];
      if (owner.status !== 'active') {
        this.stack.pop();
        this.discard.push(top.card);
        this.say('info', `${cardName(top.card)} is discarded`);
        continue;
      }
      const targets = this.legalTargets(top);
      if (targets.length === 0) {
        this.stack.pop();
        this.discard.push(top.card);
        this.say('info', `Nobody can take the ${cardName(top.card)} — discarded`);
        return 'more';
      }
      if (targets.length === 1) {
        this.stack.pop();
        this.aim({ kind: top.card.k, by: top.pi, to: targets[0], card: top.card });
        return 'more';
      }
      this.phase = 'choose';
      return 'wait';
    }
  }

  current() {
    if (this.phase === 'turn') return this.players[this.turn].id;
    if (this.phase === 'choose') return this.players[this.stack[this.stack.length - 1].pi].id;
    if (this.phase === 'nope') return this.players[this.stack[this.stack.length - 1].eff.to].id;
    return null;
  }

  hit(pid) {
    if (this.phase !== 'turn' || this.players[this.turn].id !== pid) return false;
    this.needNext = true;
    this.alter = null;
    const hp = this.players[this.turn];
    hp.stats.hits++;
    if (hp.nums.length >= 4) hp.stats.riskyHits++;
    this.hitBy = { pi: this.turn, risky: hp.nums.length >= 4 };
    this.stack.push({ t: 'deal', pi: this.turn });
    this.phase = 'auto';
    return true;
  }

  stay(pid) {
    if (this.phase !== 'turn' || this.players[this.turn].id !== pid) return false;
    const p = this.players[this.turn];
    p.status = 'stayed';
    p.stats.stays++;
    this.alter = null;
    this.needNext = true;
    this.phase = 'auto';
    this.say('stay', `${p.name} stays and banks ${scoreOf(p)}`, p.id);
    return true;
  }

  choose(pid, targetId) {
    if (this.phase !== 'choose') return false;
    const top = this.stack[this.stack.length - 1];
    if (this.players[top.pi].id !== pid) return false;
    const ti = this.players.findIndex(p => p.id === targetId);
    if (!this.legalTargets(top).includes(ti)) return false;
    this.stack.pop();
    this.phase = 'auto';
    this.aim({ kind: top.card.k, by: top.pi, to: ti, card: top.card });
    return true;
  }

  endRound() {
    for (const t of this.stack) {
      if (t.card) this.discard.push(t.card);
      if (t.eff && t.eff.card) this.discard.push(t.eff.card);
      if (t.pending) this.discard.push(...t.pending);
    }
    this.stack = [];
    this.peek = null; this.forced = null; this.alter = null;
    for (const p of this.players) {
      p.roundScore = scoreOf(p);
      p.total += p.roundScore;
    }
    const max = Math.max(...this.players.map(p => p.total));
    const leaders = this.players.filter(p => p.total === max);
    for (const p of this.players) {
      p.stats.ranks.push(1 + this.players.filter(q => q.total > p.total).length);
      p.stats.gaps.push(max - p.total);
      p.stats.rounds.push(p.roundScore);
    }
    if (max >= this.target && leaders.length === 1) {
      this.winner = leaders[0].id;
      this.awards = this.computeAwards();
      this.phase = 'gameOver';
      this.say('win', `${leaders[0].name} wins with ${max} points!`, leaders[0].id);
    } else {
      this.phase = 'roundEnd';
      this.say('roundEnd', max >= this.target ? `Tied at ${max} — play another round to break it` : `Round ${this.round} is over`);
    }
    return this.phase;
  }

  // Plain-data copy of the whole game, and its inverse (used to persist rooms).
  dump() {
    const o = {};
    for (const k of Object.keys(this)) if (k !== 'rng') o[k] = this[k];
    return JSON.parse(JSON.stringify(o));
  }

  static load(d) {
    const g = Object.create(Game.prototype);
    Object.assign(g, JSON.parse(JSON.stringify(d)));
    g.rng = Math.random;
    // games saved before Chaos mode existed
    g.chaos = !!g.chaos; g.peek = g.peek || null; g.cast = g.cast || null; g.forced = g.forced || null;
    g.dir = g.dir === -1 ? -1 : 1; g.alter = g.alter || null;
    for (const p of g.players) { p.hand = p.hand || []; for (const k of ['chaos', 'nopes', 'steals', 'snipes', 'kings', 'shots']) p.stats[k] = p.stats[k] || 0; }
    return g;
  }

  // The six end-of-game awards, chosen from the tracked statistics. Ties go to the
  // listed tie-breakers, then to seating order, so every client agrees.
  computeAwards() {
    const P = this.players;
    const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 >> 3 ^ 1) && n % 10] || 'th');
    const plural = (n, w) => `${n} ${w}${n === 1 ? '' : (w.endsWith('s') ? 'es' : 's')}`;
    const best = (...keys) => [...P].sort((a, b) => { for (const k of keys) { const d = k(b) - k(a); if (d) return d; } return 0; })[0];
    const dec = p => p.stats.hits + p.stats.stays;
    const luck = p => p.stats.saves * 3 + p.stats.flip7s * 4 + p.stats.riskySurvived + p.stats.mods;
    const woe = p => p.stats.busts * 2 + p.stats.earlyBusts * 2 + p.stats.frozen * 2 + p.stats.lost / 10;
    const last = a => a[a.length - 1];
    const climb = p => Math.max(...p.stats.ranks) - last(p.stats.ranks);
    const closed = p => Math.max(...p.stats.gaps) - last(p.stats.gaps);
    const out = [];
    const add = (key, p, stat) => out.push({ key, pid: p.id, stat });

    let p = best(q => q.stats.riskyHits, q => dec(q) ? q.stats.hits / dec(q) : 0, q => q.stats.busts);
    add('gambler', p, p.stats.riskyHits ? `${plural(p.stats.riskyHits, 'flip')} with 4 or more numbers already showing` : `Chose to flip ${dec(p) ? Math.round(100 * p.stats.hits / dec(p)) : 0}% of the time`);

    p = best(q => dec(q) ? q.stats.stays / dec(q) : 0, q => -q.stats.busts, q => -q.stats.riskyHits);
    add('nerd', p, `Stayed on ${dec(p) ? Math.round(100 * p.stats.stays / dec(p)) : 0}% of decisions · ${plural(p.stats.busts, 'bust')}`);

    p = best(luck, q => -q.stats.busts, q => q.total);
    const lucky = [p.stats.flip7s && plural(p.stats.flip7s, 'Flip 7'), p.stats.saves && plural(p.stats.saves, 'Second Chance save'), p.stats.riskySurvived && plural(p.stats.riskySurvived, 'risky flip') + ' survived', p.stats.mods && plural(p.stats.mods, 'bonus card')].filter(Boolean);
    add('luckiest', p, lucky.length ? lucky.slice(0, 3).join(' · ') : 'Nobody got lucky — this was the least unlucky');

    p = best(woe, q => -q.total);
    const sad = [plural(p.stats.busts, 'bust'), p.stats.lost && `${p.stats.lost} points lost`, p.stats.frozen && `frozen ${plural(p.stats.frozen, 'time')}`].filter(Boolean);
    add('unluckiest', p, sad.join(' · '));

    p = best(climb, closed, q => last(q.stats.rounds), q => q.total);
    add('comeback', p, climb(p) > 0 ? `Climbed from ${ord(Math.max(...p.stats.ranks))} place to ${ord(last(p.stats.ranks))}`
      : closed(p) > 0 ? `Closed a ${closed(p)}-point gap on the leader` : `Best closing round: +${last(p.stats.rounds)}`);

    p = P.find(q => q.id === this.winner);
    add('champion', p, `Won with ${p.total} points in ${plural(this.round, 'round')}`);
    if (!this.chaos) return out;
    // A Chaos game hands out its own five, then the Champion. A slot nobody earned goes to the next classic award instead.
    const classic = out.slice(0, 5), res = [];
    const slot = (key, f, stat) => { const q = best(f, r => r.total); if (f(q) > 0) res.push({ key, pid: q.id, stat: stat(f(q)) }); else res.push(classic.shift()); };
    slot('sniper', q => q.stats.shots, n => n === 1 ? 'Landed 1 Force or Freeze' : `Landed ${n} Forces and Freezes`);
    slot('kingslayer', q => q.stats.kings, n => `Hit the leader ${plural(n, 'time')}`);
    slot('mastermind', q => q.stats.chaos, n => `Played ${plural(n, 'Chaos card')}`);
    slot('wall', q => q.stats.nopes, n => `Said Nope ${plural(n, 'time')}`);
    slot('thief', q => q.stats.steals, n => `Stole ${plural(n, 'card')}`);
    res.push(out[5]);
    return res;
  }

  countCards() {
    let n = this.deck.length + this.discard.length;
    for (const p of this.players) n += p.nums.length + p.mods.length + p.acts.length + p.hand.length + (p.bustCard ? 1 : 0);
    for (const t of this.stack) n += (t.card ? 1 : 0) + (t.eff && t.eff.card ? 1 : 0) + (t.pending ? t.pending.length : 0);
    return n;
  }

  // What one player is shown. Their own Chaos hand, their own Peek and their own Alter are private; of the others they see only how many cards are held.
  view(viewerId) {
    const top = this.stack[this.stack.length - 1];
    const pub = c => ({ uid: c.uid, k: c.k, v: c.v });
    const ld = this.lastDraw, ldPid = ld ? this.players[ld.pi].id : null;
    const peeker = this.peek ? this.players[this.peek.pi].id : null, deckTop = this.deck[this.deck.length - 1];
    const alterer = this.alter ? this.players[this.alter.pi].id : null;
    let chooser = null;
    let nope = null;
    if (this.phase === 'nope') nope = { pid: this.players[top.eff.to].id, byId: this.players[top.eff.by].id, kind: top.eff.kind };
    if (this.phase === 'choose') {
      chooser = { ownerId: this.players[top.pi].id, card: pub(top.card), targets: this.legalTargets(top).map(i => this.players[i].id) };
    }
    const f3 = [...this.stack].reverse().find(t => t.t === 'flip3');
    return {
      phase: this.phase, round: this.round, target: this.target, chaos: this.chaos,
      dealerId: this.players[this.dealer] ? this.players[this.dealer].id : null,
      turnId: this.phase === 'turn' ? this.players[this.turn].id : null,
      chooser, nope, cast: this.cast,
      peekBy: peeker, peek: peeker && peeker === viewerId && deckTop ? { k: deckTop.k, v: deckTop.v } : null,
      // Alter: the top cards, the next one first, for the player rearranging them and nobody else
      alterBy: alterer, alter: alterer && alterer === viewerId ? this.deck.slice(-this.alter.n).reverse().map(c => ({ k: c.k, v: c.v })) : null,
      dir: this.dir,
      flip3: f3 ? { pid: this.players[f3.pi].id, left: f3.left, pending: f3.pending.map(pub) } : null,
      deck: this.deck.length, discard: this.discard.length,
      lastDraw: ld ? { uid: ld.uid, k: ld.k, v: ld.k === 'chaos' && ldPid !== viewerId ? null : ld.v, pid: ldPid } : null,
      winnerId: this.winner,
      awards: this.awards,
      players: this.players.map(p => ({
        id: p.id, total: p.total, status: p.status, flip7: p.flip7,
        nums: p.nums.map(pub), mods: p.mods.map(pub), acts: p.acts.map(pub),
        handN: p.hand.length, hand: this.chaos && p.id === viewerId ? p.hand.map(c => ({ uid: c.uid, v: c.v })) : null,
        bustCard: p.bustCard ? pub(p.bustCard) : null,
        score: scoreOf(p), roundScore: p.roundScore,
      })),
      log: this.log.slice(-40),
    };
  }
}

module.exports = { Game, buildDeck, scoreOf, cardName, shuffle, CHAOS };
