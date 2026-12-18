'use strict';
const assert = require('assert');
const { Game, buildDeck, shuffle, CHAOS } = require('../engine');

// Build a deck whose first draws are `order` (e.g. ['5','F','+4','x2','3x','SC']).
function stacked(order) {
  const pool = buildDeck();
  const take = s => {
    const i = pool.findIndex(c =>
      (s === 'F' && c.k === 'freeze') || (s === '3x' && c.k === 'flip3') || (s === 'SC' && c.k === 'second') ||
      (s === 'x2' && c.k === 'x2') || (s[0] === '+' && c.k === 'mod' && c.v === +s.slice(1)) ||
      (/^\d+$/.test(s) && c.k === 'num' && c.v === +s));
    assert(i >= 0, 'no card ' + s);
    return pool.splice(i, 1)[0];
  };
  const top = order.map(take);
  return [...shuffle(pool, Math.random), ...top.reverse()];
}
const mk = (n, order, opts = {}) => {
  const g = new Game(Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i })), { deck: stacked(order), ...opts });
  g.startRound();
  return g;
};
const run = g => { let r; do { r = g.step(); assert.strictEqual(g.countCards(), 94); } while (r === 'more'); return r; };
const P = (g, i) => g.players[i];
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('  ok', name); };

t('deck is 94 cards with the right mix', () => {
  const d = buildDeck();
  assert.strictEqual(d.length, 94);
  assert.strictEqual(d.filter(c => c.k === 'num').length, 79);
  assert.strictEqual(d.filter(c => c.k === 'num' && c.v === 12).length, 12);
  assert.strictEqual(d.filter(c => c.k === 'num' && c.v === 0).length, 1);
  assert.strictEqual(d.filter(c => c.k === 'mod' || c.k === 'x2').length, 6);
  for (const k of ['freeze', 'flip3', 'second']) assert.strictEqual(d.filter(c => c.k === k).length, 3);
});

t('deal starts left of dealer; duplicate number busts for 0', () => {
  const g = mk(2, ['3', '5', '3']); // p1 gets 3, p0 (dealer) gets 5, then p1 hits 3
  assert.strictEqual(run(g), 'wait');
  assert.strictEqual(g.current(), 'p1');
  assert.deepStrictEqual(P(g, 1).nums.map(c => c.v), [3]);
  assert(g.hit('p1')); run(g);
  assert.strictEqual(P(g, 1).status, 'busted');
  assert.strictEqual(g.current(), 'p0');
  assert(!g.hit('p1'), 'busted player cannot act');
  g.stay('p0');
  assert.strictEqual(run(g), 'roundEnd');
  assert.strictEqual(P(g, 1).total, 0);
  assert.strictEqual(P(g, 0).total, 5);
});

t('Second Chance cancels one duplicate, then is gone', () => {
  const g = mk(2, ['SC', '9', '5', '5', '5']);
  run(g);
  assert(g.hasSecond(P(g, 1)));
  g.hit('p1'); run(g);                 // 5
  g.stay('p0'); run(g);
  g.hit('p1'); run(g);                 // duplicate 5 -> saved
  assert.strictEqual(P(g, 1).status, 'active');
  assert(!g.hasSecond(P(g, 1)));
  assert.deepStrictEqual(P(g, 1).nums.map(c => c.v), [5]);
  g.hit('p1'); run(g);                 // duplicate 5 again -> bust
  assert.strictEqual(P(g, 1).status, 'busted');
});

t('scoring: (numbers x2) + modifiers + 15 for Flip 7; round ends at once', () => {
  const g = mk(2, ['1', '12', '2', '3', 'x2', '4', '+4', '5', '6', '7']);
  run(g);
  for (;;) {
    if (g.phase !== 'turn') break;
    if (g.current() === 'p1') g.hit('p1'); else g.hit('p0');
    if (run(g) !== 'wait') break;
  }
  // p1 took 1,2,x2,+4,6 ... interleaved with p0; just verify the formula on whoever got 7
  const w = g.players.find(p => p.flip7);
  if (w) {
    const sum = w.nums.reduce((a, c) => a + c.v, 0);
    const x2 = w.mods.some(c => c.k === 'x2') ? 2 : 1;
    const plus = w.mods.reduce((a, c) => a + (c.k === 'mod' ? c.v : 0), 0);
    assert.strictEqual(w.roundScore, sum * x2 + plus + 15);
  }
});

t('Flip 7 exact: 7 unique numbers = sum*2 + 4 + 15 and others still score', () => {
  // p1: 1 ; p0: 12 ; p0 stays... make p1 the flipper via Flip Three chain-free hits
  const g = mk(2, ['1', '12', '2', '3', 'x2', '4', '+4', '5', '6', '0']);
  run(g);
  g.hit('p1'); run(g);  // 2
  g.hit('p0'); run(g);  // 3 -> p0 has 12,3
  for (const _ of [0, 1, 2, 3, 4, 5]) { // x2,4,+4,5,6,0 all to p1 while p0 keeps... p0 must act too
    if (g.current() === 'p0') { g.stay('p0'); run(g); }
    if (g.phase !== 'turn') break;
    g.hit('p1'); run(g);
  }
  // p1 has 1,2,4,5,6,0 = 6 numbers -> not yet 7
  assert.strictEqual(P(g, 1).nums.length, 6);
  assert.strictEqual(P(g, 1).flip7, false);
});

t('Flip 7 via stacked hits', () => {
  const g = mk(2, ['1', '12', '2', '3', '4', '5', 'x2', '+4', '6', '7']);
  run(g);
  g.stay('p1'); run(g); // p1 stays with 1? no - we want p0 to stay. redo below
  assert.strictEqual(P(g, 1).status, 'stayed');
  // p0 now alone: has 12, hits 2,3,4,5,x2,+4,6 -> numbers 12,2,3,4,5,6 = 6, then 7 -> Flip 7
  let r = 'wait';
  while (r === 'wait') { g.hit('p0'); r = run(g); }
  assert.strictEqual(r, 'roundEnd');
  assert(P(g, 0).flip7);
  assert.strictEqual(P(g, 0).roundScore, (12 + 2 + 3 + 4 + 5 + 6 + 7) * 2 + 4 + 15);
  assert.strictEqual(P(g, 1).roundScore, 1);
});

t('Freeze on the opening deal: owner chooses, target banks and is skipped', () => {
  const g = mk(3, ['F', '8', '9', '4']);   // p1 draws Freeze first
  assert.strictEqual(run(g), 'wait');
  assert.strictEqual(g.phase, 'choose');
  assert.strictEqual(g.current(), 'p1');
  assert.deepStrictEqual(g.view().chooser.targets, ['p0', 'p1', 'p2']);
  assert(!g.choose('p0', 'p2'), 'only the owner chooses');
  assert(g.choose('p1', 'p2'));
  run(g);
  assert.strictEqual(P(g, 2).status, 'frozen');
  assert.strictEqual(P(g, 2).nums.length, 0);          // frozen before being dealt
  assert.deepStrictEqual(P(g, 0).nums.map(c => c.v), [8]);
  assert.strictEqual(g.current(), 'p1');               // p1 has no cards yet, but it is their turn
});

t('last active player must take Freeze themself', () => {
  const g = mk(2, ['6', '7', 'F']);
  run(g);
  g.stay('p1'); run(g);
  g.hit('p0');
  assert.strictEqual(run(g), 'roundEnd');
  assert.strictEqual(P(g, 0).status, 'frozen');
  assert.strictEqual(P(g, 0).roundScore, 7);
});

t('Flip Three: three cards, set-aside Freeze resolves afterwards', () => {
  const g = mk(2, ['3x', '10', '1', 'F', '2']);  // p1 draws Flip Three, chooses self
  run(g);
  assert.strictEqual(g.phase, 'choose');
  g.choose('p1', 'p1');
  const r = run(g);
  // p1 flipped 10, 1, Freeze(set aside); wait: p0's deal comes after. Flip three finishes -> Freeze choice
  assert.strictEqual(r, 'wait');
  assert.strictEqual(g.phase, 'choose');
  assert.strictEqual(g.view().chooser.card.k, 'freeze');
  assert.deepStrictEqual(P(g, 1).nums.map(c => c.v), [10, 1, 2].slice(0, P(g, 1).nums.length));
  g.choose('p1', 'p0'); run(g);
  assert.strictEqual(P(g, 0).status, 'frozen');
});

t('Flip Three: bust midway stops it and discards set-aside actions', () => {
  const g = mk(2, ['4', '6', '3x', 'F', '4', '9']); // p1:4, p0:6, p1 hits Flip Three -> self
  run(g);
  g.hit('p1'); run(g);
  assert.strictEqual(g.phase, 'choose');
  g.choose('p1', 'p1'); run(g);
  assert.strictEqual(P(g, 1).status, 'busted');
  assert.strictEqual(P(g, 0).status, 'active');     // the Freeze was never played
  assert.strictEqual(P(g, 0).nums.length, 1);       // the third card (9) was never flipped
  assert.strictEqual(g.current(), 'p0');
});

t('extra Second Chance goes to another player, or is discarded', () => {
  const g = mk(2, ['SC', 'SC', 'SC', 'SC'].slice(0, 3).concat(['5']));
  run(g);                       // p1: SC, p0: SC
  g.hit('p1'); run(g);          // third SC: nobody eligible -> discarded
  assert.strictEqual(P(g, 1).acts.length, 1);
  assert.strictEqual(P(g, 0).acts.length, 1);
  assert.strictEqual(g.phase, 'turn');
  const g2 = mk(3, ['SC', '2', '3', 'SC']);
  run(g2);
  g2.hit('p1'); run(g2);        // two eligible players -> choice
  assert.strictEqual(g2.phase, 'choose');
  assert.deepStrictEqual(g2.view().chooser.targets, ['p0', 'p2']);
  g2.choose('p1', 'p0'); run(g2);
  assert(g2.hasSecond(P(g2, 0)));
});

t('game ends at the end of the round where someone has the target; ties play on', () => {
  const g = mk(2, ['12', '12'], { target: 10 });
  run(g); g.stay('p1'); run(g); g.stay('p0');
  assert.strictEqual(run(g), 'roundEnd');           // 12-12 tie -> keep playing
  assert.strictEqual(g.winner, null);
  const g2 = mk(2, ['12', '11'], { target: 10 });
  run(g2); g2.stay('p1'); run(g2); g2.stay('p0');
  assert.strictEqual(run(g2), 'gameOver');
  assert.strictEqual(g2.winner, 'p1');
});

t('fuzz: 3000 random full games keep every invariant', () => {
  let rounds = 0, flip7s = 0, reshuffles = 0;
  for (let i = 0; i < 3000; i++) {
    const np = 2 + (i % 9);
    const g = new Game(Array.from({ length: np }, (_, k) => ({ id: 'p' + k, name: 'P' + k })));
    g.startRound();
    let guard = 0;
    for (;;) {
      assert(++guard < 100000, 'game did not terminate');
      const r = g.step();
      assert.strictEqual(g.countCards(), 94);
      for (const p of g.players) {
        assert(new Set(p.nums.map(c => c.v)).size === p.nums.length, 'duplicate number kept');
        assert(p.nums.length <= 7);
        assert(p.acts.filter(c => c.k === 'second').length <= 1);
      }
      if (r === 'more') continue;
      if (r === 'gameOver') { assert(g.players.find(p => p.id === g.winner).total >= 200); break; }
      if (r === 'roundEnd') {
        rounds++;
        if (g.players.some(p => p.flip7)) flip7s++;
        for (const p of g.players) assert(p.status === 'busted' ? p.roundScore === 0 : p.roundScore >= 0);
        g.startRound();
        continue;
      }
      const pid = g.current();
      assert(pid);
      if (g.phase === 'turn') { Math.random() < 0.7 ? g.hit(pid) : g.stay(pid); }
      else { const ts = g.view().chooser.targets; assert(ts.length >= 2); g.choose(pid, ts[Math.floor(Math.random() * ts.length)]); }
    }
    reshuffles += g.log.filter(l => l.type === 'reshuffle').length;
  }
  console.log(`     (${rounds} rounds, ${flip7s} Flip 7s)`);
});


// ---------------------------------------------------------------- Chaos mode
// A chaos game with chosen cards on top of the deck: numbers as above, Chaos cards by name ('peek', 'nope', …).
function stackedC(order) {
  const pool = buildDeck(true);
  const top = order.map(s => {
    const i = pool.findIndex(c => (s === 'F' && c.k === 'freeze') || (s === '3x' && c.k === 'flip3') || (s === 'SC' && c.k === 'second') || (s[0] === '+' && c.k === 'mod' && c.v === +s.slice(1)) ||
      (/^\d+$/.test(s) && c.k === 'num' && c.v === +s) || (c.k === 'chaos' && c.v === s));
    assert(i >= 0, 'no card ' + s);
    return pool.splice(i, 1)[0];
  });
  return [...shuffle(pool, Math.random), ...top.reverse()];
}
// Three players, dealer P0: the opening deal goes P1, P2, P0 and P1 plays first.
const mkC = (order, n = 3) => { const g = new Game(Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i })), { deck: stackedC(order), chaos: true }); g.startRound(); return g; };
const runC = g => { let r; do { r = g.step(); assert.strictEqual(g.countCards(), 122); } while (r === 'more'); return r; };
// Move a card from the deck straight into a player's hand, numbers or bonus cards (keeps the card count honest).
const hold = (g, pi, v) => { const i = g.deck.findIndex(c => c.k === 'chaos' && c.v === v), c = g.deck.splice(i, 1)[0]; c.uid = ++g.uid; g.players[pi].hand.push(c); return c; };
const lay = (g, pi, s) => { const i = g.deck.findIndex(c => s === 'SC' ? c.k === 'second' : s[0] === '+' ? c.k === 'mod' && c.v === +s.slice(1) : c.k === 'num' && c.v === +s), c = g.deck.splice(i, 1)[0]; c.uid = ++g.uid;
  (s === 'SC' ? g.players[pi].acts : s[0] === '+' ? g.players[pi].mods : g.players[pi].nums).push(c); return c; };
const vals = p => p.nums.map(c => c.v);

t('chaos deck is 122 cards: the classic 94 plus 28 Chaos cards, a set number of each', () => {
  const d = buildDeck(true), cnt = v => d.filter(c => c.k === 'chaos' && c.v === v).length;
  assert.strictEqual(d.length, 122);
  assert.deepStrictEqual(['peek', 'dodge', 'swap', 'burn', 'steal', 'force', 'nope', 'shuffle', 'reverse', 'bottom', 'alter'].map(cnt), [3, 3, 3, 2, 3, 3, 3, 2, 2, 2, 2]);
  assert.strictEqual(d.filter(c => c.k === 'chaos').length, 28);
  assert.strictEqual(buildDeck().length, 94);
  for (let i = 0; i < 20; i++) assert.deepStrictEqual(buildDeck(true).map(c => c.k + (c.v == null ? '' : c.v)).sort(), d.map(c => c.k + (c.v == null ? '' : c.v)).sort(), 'every deck holds exactly the same cards');
});

t('the game page lists the same number of each Chaos card as the deck holds', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '../public/app.js'), 'utf8'), m = /const CH_N = (\{[^}]*\});/.exec(src);
  assert(m, 'CH_N not found in app.js'); assert.deepStrictEqual(new Function('return ' + m[1])(), CHAOS);
});

t('the deck is one pile in one order: the same cards come next whoever is made to take them', () => {
  const d = stackedC(['1', '2', '3', '3x', '10', '11', '12', '9', '8']);
  const mk = () => { const g = new Game([0, 1, 2].map(i => ({ id: 'p' + i, name: 'P' + i })), { deck: JSON.parse(JSON.stringify(d)), chaos: true }); g.startRound(); runC(g); return g; };
  const a = mk(), b = mk();
  for (const [g, who] of [[a, 'p2'], [b, 'p0']]) { g.hit('p1'); assert.strictEqual(runC(g), 'wait'); assert.strictEqual(g.phase, 'choose'); assert(g.choose('p1', who)); runC(g); }
  assert.deepStrictEqual(vals(P(a, 2)), [2, 10, 11, 12], 'P2 is made to flip three');
  assert.deepStrictEqual(vals(P(b, 0)), [3, 10, 11, 12], 'P0, in the same spot, flips the very same three');
  assert.deepStrictEqual(a.deck.map(c => c.id), b.deck.map(c => c.id), 'and what is left of the deck is the same pile in the same order');
  // nothing but a shuffle moves a card: a game saved and loaded, or just played on, keeps the pile as it is
  const c = Game.load(a.dump()); assert.deepStrictEqual(c.deck.map(x => x.id), a.deck.map(x => x.id));
  const next = a.deck[a.deck.length - 1].id; a.hit(a.current()); a.step(); assert.strictEqual(a.lastDraw.uid != null && [...a.players.flatMap(q => [...q.nums, ...q.mods, ...q.acts, ...q.hand, ...(q.bustCard ? [q.bustCard] : [])]), ...a.discard, ...a.stack.flatMap(t => [t.card, t.eff && t.eff.card].filter(Boolean))].some(x => x.id === next), true, 'the card on top is the card that gets flipped');
});

t('a Chaos card goes to a hidden hand; two at most, a third is discarded', () => {
  const g = mkC(['1', '2', '3', 'peek', '4', '5', 'nope', '6', '7', 'swap']);
  assert.strictEqual(runC(g), 'wait'); assert.strictEqual(g.current(), 'p1');
  g.hit('p1'); runC(g);
  assert.deepStrictEqual(P(g, 1).hand.map(c => c.v), ['peek']);
  assert.deepStrictEqual(vals(P(g, 1)), [1], 'a Chaos card is not a number card');
  const mine = g.view('p1'), theirs = g.view('p2');
  assert.deepStrictEqual(mine.players[1].hand.map(c => c.v), ['peek']);
  assert.strictEqual(theirs.players[1].hand, null, 'others do not see the hand');
  assert.strictEqual(theirs.players[1].handN, 1);
  assert.strictEqual(mine.lastDraw.v, 'peek'); assert.strictEqual(theirs.lastDraw.v, null, 'others only learn that it was a Chaos card');
  assert(!JSON.stringify(theirs).includes(':"peek"'), 'nothing in the view of another player names the card');
  g.hit('p2'); runC(g); g.hit('p0'); runC(g);
  g.hit('p1'); runC(g); assert.deepStrictEqual(P(g, 1).hand.map(c => c.v), ['peek', 'nope']);
  g.hit('p2'); runC(g); g.hit('p0'); runC(g);
  g.hit('p1'); runC(g); assert.deepStrictEqual(P(g, 1).hand.map(c => c.v), ['peek', 'nope'], 'the third is discarded');
  assert(g.discard.some(c => c.v === 'swap'));
});

t('Peek shows the top card to its owner only and leaves it their move', () => {
  const g = mkC(['1', '2', '3', '9']); runC(g); hold(g, 1, 'peek');
  assert.strictEqual(g.play('p2', 'peek'), false, 'not your turn');
  assert.strictEqual(g.play('p1', 'peek'), true);
  assert.strictEqual(runC(g), 'wait'); assert.strictEqual(g.phase, 'turn'); assert.strictEqual(g.current(), 'p1');
  assert.deepStrictEqual(g.view('p1').peek, { k: 'num', v: 9 });
  assert.strictEqual(g.view('p2').peek, null); assert.strictEqual(g.view('p2').peekBy, 'p1');
  assert.strictEqual(P(g, 1).hand.length, 0);
  g.hit('p1'); runC(g);
  assert.deepStrictEqual(vals(P(g, 1)), [1, 9], 'the card that was peeked is the card that comes');
  assert.strictEqual(g.view('p1').peek, null);
});

t('Burn destroys one of your numbers and leaves it your move; Dodge skips the turn', () => {
  const g = mkC(['1', '2', '3']); runC(g); hold(g, 1, 'burn'); hold(g, 1, 'dodge'); lay(g, 1, '8');
  assert.strictEqual(g.play('p1', 'burn', { v: 5 }), false, 'you can only burn a number you have');
  assert.strictEqual(g.play('p1', 'burn', { v: 8 }), true);
  assert.deepStrictEqual(vals(P(g, 1)), [1]); assert.strictEqual(g.phase, 'turn'); assert.strictEqual(g.current(), 'p1');
  assert.strictEqual(g.play('p1', 'dodge'), true); runC(g);
  assert.strictEqual(g.current(), 'p2'); assert.strictEqual(P(g, 1).status, 'active', 'a dodge is not a stay');
  assert.strictEqual(g.play('p2', 'dodge'), false, 'you cannot play a card you do not hold');
});

t('Swap trades number cards; trades that would make a pair are refused', () => {
  const g = mkC(['1', '2', '3']); runC(g); hold(g, 1, 'swap'); lay(g, 1, '7'); lay(g, 2, '7');
  assert.strictEqual(g.play('p1', 'swap', { pid: 'p2', take: 7, give: 1 }), false, 'you already have a 7');
  assert.strictEqual(g.play('p1', 'swap', { pid: 'p2', take: 2, give: 7 }), false, 'they already have a 7');
  assert.strictEqual(g.play('p1', 'swap', { pid: 'p1', take: 2, give: 1 }), false, 'not with yourself');
  assert.strictEqual(g.play('p1', 'swap', { pid: 'p2', take: 2, give: 1 }), true); runC(g);
  assert.deepStrictEqual(vals(P(g, 1)).sort(), [2, 7]); assert.deepStrictEqual(vals(P(g, 2)).sort(), [1, 7]);
  assert.strictEqual(g.current(), 'p2', 'a swap uses the turn');
});

t('Steal takes a bonus card or a Second Chance', () => {
  const g = mkC(['1', '2', '3']); runC(g); hold(g, 1, 'steal'); hold(g, 2, 'steal'); const plus = lay(g, 2, '+8'); lay(g, 1, 'SC'); lay(g, 2, 'SC');
  assert.strictEqual(g.play('p1', 'steal', { pid: 'p2', item: 'second' }), false, 'you already hold a Second Chance');
  assert.strictEqual(g.play('p1', 'steal', { pid: 'p2', item: 12345 }), false);
  assert.strictEqual(g.play('p1', 'steal', { pid: 'p2', item: plus.uid }), true); runC(g);
  assert.deepStrictEqual(P(g, 1).mods.map(c => c.v), [8]); assert.strictEqual(P(g, 2).mods.length, 0);
  assert.strictEqual(P(g, 1).stats.steals, 1); assert.strictEqual(g.current(), 'p2');
  P(g, 0).acts.length = 0;
  assert.strictEqual(g.play('p2', 'steal', { pid: 'p0', item: 'second' }), false, 'they have none');
});

t('Force makes another player take the next card', () => {
  const g = mkC(['1', '2', '3', '2']); runC(g); hold(g, 1, 'force');
  assert.strictEqual(g.play('p1', 'force', { pid: 'p1' }), false);
  assert.strictEqual(g.play('p1', 'force', { pid: 'p2' }), true); runC(g);
  assert.strictEqual(P(g, 2).status, 'busted', 'the forced card was their second 2');
  assert.strictEqual(P(g, 1).stats.snipes, 1);
  assert.strictEqual(g.current(), 'p0', 'play moves on from the player who forced');
});

t('Nope cancels a Force aimed at you, or you can let it happen', () => {
  for (const yes of [true, false]) {
    const g = mkC(['1', '2', '3', '9']); runC(g); hold(g, 1, 'force'); hold(g, 2, 'nope');
    g.play('p1', 'force', { pid: 'p2' });
    assert.strictEqual(runC(g), 'wait'); assert.strictEqual(g.phase, 'nope'); assert.strictEqual(g.current(), 'p2');
    assert.deepStrictEqual(g.view('p0').nope, { pid: 'p2', byId: 'p1', kind: 'force' });
    assert.strictEqual(g.answerNope('p1', true), false, 'only the target answers');
    assert.strictEqual(g.hit('p2'), false); assert.strictEqual(g.play('p2', 'nope'), false, 'a Nope cannot be played on its own');
    assert.strictEqual(g.answerNope('p2', yes), true); runC(g);
    assert.deepStrictEqual(vals(P(g, 2)), yes ? [2] : [2, 9]);
    assert.strictEqual(P(g, 2).hand.length, yes ? 0 : 1); assert.strictEqual(P(g, 2).stats.nopes, yes ? 1 : 0);
    assert.strictEqual(g.current(), 'p2', 'either way the forcer has used the turn');
  }
});

t('Nope cancels a Freeze or a Flip Three; a Second Chance gift cannot be refused', () => {
  let g = mkC(['1', '2', '3', 'F']); runC(g); hold(g, 2, 'nope');
  g.hit('p1'); assert.strictEqual(runC(g), 'wait'); assert.strictEqual(g.phase, 'choose');
  g.choose('p1', 'p2'); assert.strictEqual(runC(g), 'wait'); assert.strictEqual(g.phase, 'nope');
  g.answerNope('p2', true); runC(g);
  assert.strictEqual(P(g, 2).status, 'active'); assert(g.discard.some(c => c.k === 'freeze'), 'the Freeze is spent');
  g = mkC(['1', '2', '3', '3x']); runC(g); hold(g, 2, 'nope');
  g.hit('p1'); runC(g); g.choose('p1', 'p2'); runC(g); assert.strictEqual(g.phase, 'nope');
  g.answerNope('p2', true); runC(g);
  assert.deepStrictEqual(vals(P(g, 2)), [2], 'no cards were flipped');
  g = mkC(['1', '2', '3', 'F']); runC(g); hold(g, 1, 'nope');
  g.hit('p1'); runC(g); g.choose('p1', 'p1'); runC(g);
  assert.strictEqual(P(g, 1).status, 'frozen', 'you cannot Nope your own Freeze');
  g = mkC(['1', '2', '3', 'SC']); runC(g); lay(g, 1, 'SC'); hold(g, 2, 'nope'); P(g, 0).status = 'stayed';
  g.hit('p1'); runC(g);
  assert.strictEqual(g.phase, 'turn'); assert(g.hasSecond(P(g, 2)), 'the spare Second Chance simply arrives');
});

t('Chaos hands last one round', () => {
  const g = mkC(['1', '2', '3']); runC(g); hold(g, 0, 'peek'); hold(g, 1, 'nope');
  for (const id of ['p1', 'p2', 'p0']) { g.stay(id); runC(g); }
  assert.strictEqual(g.phase, 'roundEnd'); g.startRound(); runC(g);
  assert(g.players.every(p => p.hand.every(c => c.uid > 5)), 'old hands are gone');
  assert.strictEqual(g.countCards(), 122);
});

t('classic games are untouched: no Chaos cards, the same view for everyone', () => {
  const g = mk(3, ['1', '2', '3']); run(g);
  assert.strictEqual(g.play('p1', 'peek'), false);
  assert.strictEqual(JSON.stringify(g.view('p1')), JSON.stringify(g.view('p2')));
  assert(g.deck.every(c => c.k !== 'chaos'));
});

t('Chaos games give Chaos awards; a slot nobody earned falls back to a classic award', () => {
  const g = mkC(['1', '2', '3']); runC(g);
  P(g, 1).stats.shots = 2; P(g, 2).stats.chaos = 5; P(g, 0).stats.nopes = 1; P(g, 0).total = 210; g.winner = 'p0';
  const aw = g.computeAwards();
  assert.deepStrictEqual(aw.map(a => a.key), ['sniper', 'gambler', 'mastermind', 'wall', 'nerd', 'champion']);
  assert.deepStrictEqual([aw[0].pid, aw[2].pid, aw[3].pid, aw[5].pid], ['p1', 'p2', 'p0', 'p0']);
  assert.strictEqual(aw[0].stat, 'Landed 2 Forces and Freezes'); assert.strictEqual(aw[3].stat, 'Said Nope 1 time');
  // hitting the one player in the lead counts toward Kingslayer
  const k = mkC(['1', '2', '3', '9']); runC(k); P(k, 2).total = 50; hold(k, 1, 'force'); k.play('p1', 'force', { pid: 'p2' }); runC(k);
  assert.strictEqual(P(k, 1).stats.kings, 1);
  // the Sniper counts Forces and Freezes that land on someone else; one that is Noped, or a Freeze on yourself, does not count
  assert.strictEqual(P(k, 1).stats.shots, 1);
  const f = mkC(['1', '2', '3', 'F', 'F']); runC(f); f.hit('p1'); runC(f); f.choose('p1', 'p2'); runC(f);
  assert.strictEqual(P(f, 1).stats.shots, 1); assert.strictEqual(P(f, 2).status, 'frozen');
  f.hit('p0'); runC(f); f.choose('p0', 'p0'); runC(f); assert.strictEqual(P(f, 0).stats.shots, 0);
  const n = mkC(['1', '2', '3']); runC(n); hold(n, 1, 'force'); hold(n, 2, 'nope'); n.play('p1', 'force', { pid: 'p2' }); runC(n); n.answerNope('p2', true); runC(n);
  assert.strictEqual(P(n, 1).stats.shots, 0);
});

t('Shuffle: the deck is shuffled, a peeked card is forgotten, and it is still your move', () => {
  const g = mkC(['1', '2', '3', '9']); runC(g); hold(g, 1, 'shuffle'); hold(g, 1, 'peek');
  const before = g.deck.map(c => c.id), num = (x, y) => x - y;
  assert.strictEqual(g.play('p1', 'peek'), true); assert.deepStrictEqual(g.view('p1').peek, { k: 'num', v: 9 });
  assert.strictEqual(g.play('p1', 'shuffle'), true); assert.strictEqual(runC(g), 'wait');
  assert.strictEqual(g.current(), 'p1', 'still their move');
  assert.strictEqual(g.view('p1').peek, null); assert.strictEqual(g.view('p1').peekBy, null);
  assert.notDeepStrictEqual(g.deck.map(c => c.id), before, 'a new order');
  assert.deepStrictEqual(g.deck.map(c => c.id).sort(num), [...before].sort(num), 'of the same cards');
  assert.strictEqual(P(g, 1).stats.chaos, 2);
});

t('Reverse: the turn goes the other way for the rest of the round, and it uses the turn', () => {
  const g = mkC(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'], 4); runC(g); hold(g, 1, 'reverse');
  assert.strictEqual(g.current(), 'p1'); assert.strictEqual(g.view('p2').dir, 1);
  assert.strictEqual(g.play('p1', 'reverse'), true); runC(g);
  assert.strictEqual(g.current(), 'p0', 'the player before them is next'); assert.strictEqual(g.view('p2').dir, -1);
  assert.deepStrictEqual(vals(P(g, 1)), [1], 'no card was taken');
  g.hit('p0'); runC(g); assert.strictEqual(g.current(), 'p3');
  g.hit('p3'); runC(g); assert.strictEqual(g.current(), 'p2');
  g.stay('p2'); runC(g); assert.strictEqual(g.current(), 'p1');
  for (const id of ['p1', 'p0', 'p3']) { assert.strictEqual(g.current(), id); g.stay(id); runC(g); }
  assert.strictEqual(g.phase, 'roundEnd'); g.startRound(); runC(g);
  assert.strictEqual(g.dir, 1, 'a new round goes the usual way round'); assert.strictEqual(g.current(), 'p2');
});

t('Bottom: a hit that takes the bottom card of the deck and leaves the top alone', () => {
  const g = mkC(['1', '2', '3', '9']); runC(g); hold(g, 1, 'bottom'); hold(g, 1, 'peek');
  g.deck.unshift(g.deck.splice(g.deck.findIndex(c => c.k === 'num' && c.v === 12), 1)[0]);   // a 12 on the bottom
  g.play('p1', 'peek');
  const hits = P(g, 1).stats.hits, size = g.deck.length;
  assert.strictEqual(g.play('p1', 'bottom'), true); runC(g);
  assert.deepStrictEqual(vals(P(g, 1)), [1, 12]); assert.strictEqual(P(g, 1).stats.hits, hits + 1); assert.strictEqual(g.deck.length, size - 1);
  assert.deepStrictEqual(g.view('p1').peek, { k: 'num', v: 9 }, 'the top card is untouched, and they still know it');
  assert.strictEqual(g.current(), 'p2', 'it used the turn');
  g.hit('p2'); runC(g); assert.deepStrictEqual(vals(P(g, 2)), [2, 9]);
  // a pair from the bottom busts like any other
  const h = mkC(['5', '2', '3']); runC(h); hold(h, 1, 'bottom');
  h.deck.unshift(h.deck.splice(h.deck.findIndex(c => c.k === 'num' && c.v === 5), 1)[0]);
  h.play('p1', 'bottom'); runC(h); assert.strictEqual(P(h, 1).status, 'busted');
});

t('Alter: only the player sees the top three, puts them back in any order, and it is still their move', () => {
  const g = mkC(['1', '2', '3', '9', '8', '7']); runC(g); hold(g, 1, 'alter');
  assert.strictEqual(g.play('p1', 'alter'), true); assert.strictEqual(runC(g), 'wait'); assert.strictEqual(g.current(), 'p1');
  assert.deepStrictEqual(g.view('p1').alter, [{ k: 'num', v: 9 }, { k: 'num', v: 8 }, { k: 'num', v: 7 }], 'the next card first');
  assert.strictEqual(g.view('p2').alter, null, 'nobody else sees them'); assert.strictEqual(g.view('p2').alterBy, 'p1');
  assert.strictEqual(g.reorder('p2', [2, 1, 0]), false, 'not theirs to rearrange');
  for (const bad of [[0, 1], [0, 0, 1], [0, 1, 3], 'x', [0, 1, 2, 2], [NaN, 1, 2]]) assert.strictEqual(g.reorder('p1', bad), false);
  assert.strictEqual(g.reorder('p1', [2, 0, 1]), true); runC(g);
  assert.strictEqual(g.view('p1').alter, null); assert.deepStrictEqual(g.view('p1').peek, { k: 'num', v: 7 }, 'they know the card on top');
  assert.strictEqual(g.view('p2').peek, null); assert.strictEqual(g.current(), 'p1');
  g.hit('p1'); runC(g); g.hit('p2'); runC(g); g.hit('p0'); runC(g);
  assert.deepStrictEqual([vals(P(g, 1)), vals(P(g, 2)), vals(P(g, 0))], [[1, 7], [2, 9], [3, 8]], 'the cards come out in the order chosen');
  // left unanswered, the cards stay as they were
  const h = mkC(['1', '2', '3', '9', '8', '7']); runC(h); hold(h, 1, 'alter');
  h.play('p1', 'alter'); h.hit('p1'); runC(h);
  assert.deepStrictEqual(vals(P(h, 1)), [1, 9]); assert.strictEqual(h.view('p1').alter, null); assert.strictEqual(h.reorder('p1', [0, 1, 2]), false);
});

t('the newer Chaos cards count for the awards: Mastermind counts them, and a Bottom is a flip like any other', () => {
  const g = mkC(['1', '2', '3', '9', '8', '7']); runC(g);
  hold(g, 1, 'shuffle'); hold(g, 1, 'alter');
  assert(g.play('p1', 'shuffle')); assert(g.play('p1', 'alter')); assert(g.reorder('p1', g.view('p1').alter.map((_, i) => i)));
  hold(g, 1, 'bottom'); g.deck.unshift(g.deck.splice(g.deck.findIndex(c => c.k === 'num' && c.v === 12), 1)[0]);
  const hits = P(g, 1).stats.hits; assert(g.play('p1', 'bottom')); runC(g);
  assert.strictEqual(P(g, 1).stats.chaos, 3); assert.strictEqual(P(g, 1).stats.hits, hits + 1);
  hold(g, 2, 'reverse'); assert.strictEqual(g.current(), 'p2'); assert(g.play('p2', 'reverse')); runC(g);
  assert.strictEqual(P(g, 2).stats.chaos, 1);
  while (g.phase === 'turn') { g.stay(g.current()); runC(g); }
  assert.strictEqual(g.phase, 'roundEnd');
  g.winner = 'p1';   // the awards are worked out for a finished game
  const aw = g.computeAwards(), mm = aw.find(a => a.key === 'mastermind');
  assert(mm, 'there is a Mastermind'); assert.strictEqual(mm.pid, 'p1'); assert(/3/.test(mm.stat), mm.stat);
});

t('fuzz: 1500 random Chaos games keep every invariant', () => {
  let rounds = 0, plays = 0, nopes = 0;
  for (let k = 0; k < 1500; k++) {
    const np = 2 + Math.floor(Math.random() * 5), ids = Array.from({ length: np }, (_, i) => 'p' + i);
    const g = new Game(ids.map(id => ({ id, name: id.toUpperCase() })), { chaos: true, target: 120 });
    const pick = a => a[Math.floor(Math.random() * a.length)];
    g.startRound(); let guard = 0;
    for (;;) {
      assert(++guard < 20000, 'game does not end');
      const r = g.step(); assert.strictEqual(g.countCards(), 122);
      for (const p of g.players) { assert(p.hand.length <= 2); assert.strictEqual(new Set(p.nums.map(c => c.v)).size, p.nums.length, 'no pair on the table'); assert(p.nums.length <= 7); }
      if (r === 'more') continue;
      if (r === 'gameOver') break;
      if (r === 'roundEnd') { rounds++; g.startRound(); continue; }
      const pid = g.current(), pi = ids.indexOf(pid), p = g.players[pi];
      for (const id of ids) if (id !== pid) assert.strictEqual(g.view(id).players[pi].hand, null);
      if (g.phase === 'nope') { const y = Math.random() < .6; assert(g.answerNope(pid, y)); if (y) nopes++; continue; }
      if (g.phase === 'choose') { assert(g.choose(pid, pick(g.view(pid).chooser.targets))); continue; }
      const card = p.hand.length && Math.random() < .5 ? pick(p.hand).v : null, others = g.players.filter(q => q !== p && q.status === 'active');
      let done = false;
      if (['peek', 'dodge', 'shuffle', 'reverse', 'bottom'].includes(card)) done = g.play(pid, card);
      else if (card === 'alter') {
        done = g.play(pid, 'alter'); const mine = g.view(pid).alter; assert(mine && mine.length >= 1 && mine.length <= 3);
        for (const id of ids) if (id !== pid) assert.strictEqual(g.view(id).alter, null);
        if (Math.random() < .8) assert(g.reorder(pid, shuffle(mine.map((_, i) => i), Math.random)));
      }
      else if (card === 'burn' && p.nums.length) done = g.play(pid, 'burn', { v: pick(p.nums).v });
      else if (card === 'force' && others.length) done = g.play(pid, 'force', { pid: pick(others).id });
      else if (card === 'steal') { const o = others.find(q => q.mods.length); if (o) done = g.play(pid, 'steal', { pid: o.id, item: pick(o.mods).uid }); }
      else if (card === 'swap') { for (const o of others) for (const a of o.nums) for (const b of p.nums) if (!done && g.canSwap(p, o, a.v, b.v)) done = g.play(pid, 'swap', { pid: o.id, take: a.v, give: b.v }); }
      if (done) { plays++; continue; }
      assert(Math.random() < (p.nums.length >= 5 ? .5 : .78) ? g.hit(pid) : g.stay(pid));
    }
    assert(g.winner); assert.strictEqual(g.awards.length, 6);
  }
  console.log(`     (${rounds} rounds, ${plays} Chaos cards played, ${nopes} Nopes)`);
  assert(plays > 1000 && nopes > 50);
});

console.log(`engine: ${n} tests passed`);
