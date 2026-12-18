'use strict';
// End-to-end test: real server process, real WebSocket clients playing a full game.
const assert = require('assert');
const { spawn } = require('child_process');
const path = require('path');
const WebSocket = require('ws');

// TEST_URL=host:port runs the same checks against an already-running server (e.g. wrangler dev).
const EXT = process.env.TEST_URL;
const PORT = 4100 + Math.floor(Math.random() * 500);
const HOST = EXT || `127.0.0.1:${PORT}`;
const srv = EXT ? { kill() {}, stdout: { once(_, r) { r(); } } } : spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, STEP_MS: 3, AWAY_MS: 150, NOPE_MS: 120, LEAD_MS: 40, AWARD_MS: 250, SEC_MS: 30, AFK_MS: 250 }, stdio: ['ignore', 'pipe', 'inherit'] });
const sleep = ms => new Promise(r => setTimeout(r, ms));

function client(name) {
  const c = { name, state: null, you: null, token: null, errors: [], bot: true };
  c.connect = code => new Promise(res => {
    c.ws = new WebSocket(`ws://${HOST}/ws?room=${code}`);
    c.ws.on('open', res);
    c.ws.on('message', raw => {
      const m = JSON.parse(raw);
      if (m.t === 'joined') { c.you = m.you; c.token = m.token; c.code = m.code; }
      if (m.t === 'error') c.errors.push(m);
      if (m.t === 'kicked') c.kicked = true;
      if (m.t === 'state') { c.state = m; if (c.bot) play(c); }
    });
  });
  c.send = m => c.ws.send(JSON.stringify(m));
  return c;
}
function play(c) {
  const g = c.state.game;
  if (!g) return;
  if (g.phase === 'turn' && g.turnId === c.you) {
    const me = g.players.find(p => p.id === c.you);
    c.send({ t: me.nums.length < 4 ? 'hit' : (Math.random() < 0.5 ? 'hit' : 'stay') });
  } else if (g.phase === 'choose' && g.chooser.ownerId === c.you) {
    const others = g.chooser.targets.filter(t => t !== c.you);
    c.send({ t: 'target', pid: g.chooser.card.k === 'freeze' && others.length ? others[0] : g.chooser.targets[0] });
  } else if (g.phase === 'roundEnd' && c.state.room.hostId === c.you) {
    c.send({ t: 'next' });
  }
}
const until = async (fn, what, ms = 20000) => {
  const t0 = Date.now();
  while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timeout: ' + what); await sleep(10); }
};

(async () => {
  await new Promise(r => srv.stdout.once('data', r));
  const res = await fetch(`http://${HOST}/`);
  assert.strictEqual(res.status, 200);
  assert((await res.text()).includes('Flip 7'));
  assert.strictEqual((await fetch(`http://${HOST}/server.js`)).status, 404);
  assert.strictEqual((await fetch(`http://${HOST}/healthz`)).status, 200);

  const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const pick = () => Array.from({ length: 4 }, () => L[Math.floor(Math.random() * L.length)]).join('');
  const CODE = pick(), NOPE = pick();
  const [a, b, c, late] = ['Abu', 'Sara', 'Omar', 'Late'].map(client);
  const ghost = client('Ghost');
  await ghost.connect(NOPE);
  ghost.send({ t: 'join', name: 'Ghost' });
  await until(() => ghost.errors.length === 1, 'bad room error');
  assert.strictEqual(ghost.errors[0].code, 'noroom');

  await a.connect(CODE);
  a.send({ t: 'create', name: 'Abu' });
  await until(() => a.code, 'room created');
  assert.strictEqual(a.code, CODE);
  await Promise.all([b.connect(CODE.toLowerCase()), c.connect(CODE), late.connect(CODE)]);
  late.send({ t: 'create', name: 'Late' });
  await until(() => late.errors.length === 1, 'code already taken');
  assert.strictEqual(late.errors[0].code, 'taken');
  b.send({ t: 'join', name: 'Sara' });
  await until(() => a.state && a.state.room.players.length === 2, 'second player in');
  c.send({ t: 'join', name: '<b>Omar</b>' });
  await until(() => a.state && a.state.room.players.length === 3, 'lobby has 3');
  assert.strictEqual(a.state.room.players[2].name, 'bOmar/b');   // markup stripped
  assert.strictEqual(a.state.room.hostId, a.you);

  a.send({ t: 'start' });                                        // not everyone ready
  await until(() => a.errors.length === 1, 'not-ready error');
  b.send({ t: 'start' });                                        // non-host cannot start
  b.send({ t: 'ready', ready: true }); c.send({ t: 'ready', ready: true });
  await until(() => a.state.room.players.filter(p => p.ready).length === 2, 'ready flags sync');
  assert.strictEqual(a.state.game, null);
  a.send({ t: 'config', target: 100 });
  await until(() => c.state.room.target === 100, 'target synced');
  a.send({ t: 'start' });
  await until(() => c.state.game, 'game started for everyone');
  console.log('  ok lobby, ready states, host-only start');

  late.send({ t: 'join', name: 'Late' });
  await until(() => late.errors.length === 2, 'late join refused');
  assert.strictEqual(late.errors[1].code, 'started');

  // Sara drops mid-game and comes back on a new socket with her token.
  await until(() => a.state.game.round >= 2, 'reach round 2');
  b.ws.terminate();
  await until(() => a.state.room.players.find(p => p.id === b.you).connected === false, 'others see the disconnect');
  const r3 = a.state.game.round;
  await until(() => a.state.game.round > r3 || a.state.game.phase === 'gameOver', 'game keeps moving while she is away');
  const b2 = client('Sara');
  await b2.connect(CODE);
  b2.send({ t: 'join', token: b.token, name: 'x' });
  await until(() => b2.you === b.you && b2.state && b2.state.game, 'rejoined with same identity');
  console.log('  ok disconnect is auto-played, reconnect restores the seat');

  await until(() => a.state.game.phase === 'gameOver', 'game over', 60000);
  await sleep(100);
  const views = [a, b2, c].map(x => JSON.stringify({ ...x.state, you: 0 }));
  assert(views[0] === views[1] && views[1] === views[2], 'all clients hold the same state');
  const g = a.state.game;
  const win = g.players.find(p => p.id === g.winnerId);
  assert(win.total >= 100 && g.players.every(p => p === win || p.total < win.total));
  console.log(`  ok full game played over the network (${g.round} rounds, winner ${win.total})`);

  // Awards: six, from real stats, and the ceremony advances on a shared timeline.
  assert.deepStrictEqual(g.awards.map(x => x.key), ['gambler', 'nerd', 'luckiest', 'unluckiest', 'comeback', 'champion']);
  for (const aw of g.awards) assert(g.players.some(p => p.id === aw.pid) && aw.stat.length > 3, 'award has a real recipient and stat');
  assert.strictEqual(g.awards[5].pid, g.winnerId);
  const seenIdx = new Set();
  const watch = setInterval(() => { for (const x of [a, b2, c]) if (x.state.room.ceremony) seenIdx.add(x.state.room.ceremony.idx); }, 5);
  await until(() => a.state.room.ceremony && a.state.room.ceremony.idx >= 1, 'ceremony advances by itself');
  await until(() => a.state.room.ceremony.idx === c.state.room.ceremony.idx, 'every client is on the same award', 200);   // the same message reaches each client a moment apart
  for (const x of [a, b2, c]) x.send({ t: 'cskipall' });                 // everyone skips -> finishes at once
  await until(() => [a, b2, c].every(x => x.state.room.ceremony.done), 'ceremony ends when all skip', 1500);
  clearInterval(watch);
  console.log('  ok awards chosen from stats; ceremony synchronised, skippable (' + g.awards.map(x => x.stat).join(' | ') + ')');

  // Play again: a player asking only marks them as waiting; the room reopens when the host asks.
  c.send({ t: 'again' });
  await until(() => a.state.room.players.find(p => p.id === c.you).again === true, 'player is marked as waiting');
  assert(a.state.game && a.state.game.phase === 'gameOver', 'room stays on the credits until the host acts');
  a.send({ t: 'again' });
  await until(() => c.state.game === null && c.state.room.players.every(p => !p.ready && !p.again), 'host reopens the room for everyone');
  console.log('  ok play again waits for the host');
  c.send({ t: 'leave' });
  await until(() => a.state.room.players.length === 2, 'leave removes from lobby');
  a.ws.close();
  await until(() => b2.state.room.players.find(p => p.id === a.you).connected === false, 'host drop seen');
  console.log('  ok play again, leave');

  // ----- Chaos mode: the host switches it on in the lobby; hands and peeks stay private; an unanswered Nope lets the card happen -----
  const CH = pick(), seen = { plays: 0, nopeAsked: 0, peeks: 0, leaks: 0 };
  const [x, y, z] = ['Xena', 'Yara', 'Zaid'].map(client);
  for (const cl of [x, y, z]) cl.bot = false;
  const chaosPlay = cl => {
    const g = cl.state && cl.state.game; if (!g || cl.busy === g.log.length + g.phase + g.turnId + (g.cast ? g.cast.n : 0)) return; cl.busy = g.log.length + g.phase + g.turnId + (g.cast ? g.cast.n : 0);
    const me = g.players.find(p => p.id === cl.you), others = g.players.filter(p => p.id !== cl.you && p.status === 'active');
    for (const p of g.players) if (p.id !== cl.you && p.hand !== null) seen.leaks++;
    if (g.peek) { seen.peeks++; if (g.peekBy !== cl.you) seen.leaks++; }
    if (g.alter) { if (g.alterBy !== cl.you) seen.leaks++; else { seen.alters = (seen.alters || 0) + 1; cl.busy = null; return cl.send({ t: 'alter', order: g.alter.map((_, i) => i).reverse() }); } }
    if (g.phase === 'nope' && g.nope.pid === cl.you) { seen.nopeAsked++; if (cl !== z) cl.send({ t: 'nope', yes: Math.random() < .7 }); return; }   // Zaid never answers: the timer does
    if (g.phase === 'choose' && g.chooser.ownerId === cl.you) return cl.send({ t: 'target', pid: g.chooser.targets[Math.floor(Math.random() * g.chooser.targets.length)] });
    if (g.phase === 'roundEnd' && cl.state.room.hostId === cl.you) return cl.send({ t: 'next' });
    if (g.phase !== 'turn' || g.turnId !== cl.you) return;
    const k = me.hand.map(h => h.v).find(v => ['peek', 'dodge', 'shuffle', 'reverse', 'bottom', 'alter'].includes(v) || (v === 'force' && others.length) || (v === 'burn' && me.nums.length > 2));
    if (k && Math.random() < .8) { seen.plays++; cl.busy = null; return cl.send({ t: 'play', k, pid: others.length ? others[0].id : null, v: me.nums.length ? me.nums[0].v : null }); }
    cl.send({ t: me.nums.length < 4 ? 'hit' : (Math.random() < 0.5 ? 'hit' : 'stay') });
  };
  for (const cl of [x, y, z]) { await cl.connect(CH); cl.ws.on('message', () => chaosPlay(cl)); }
  x.send({ t: 'create', name: 'Xena' }); await until(() => x.state && x.state.room, 'chaos room created');
  y.send({ t: 'join', name: 'Yara' }); z.send({ t: 'join', name: 'Zaid' });
  await until(() => x.state.room.players.length === 3, 'chaos room filled');
  y.send({ t: 'config', mode: 'chaos' }); await sleep(60); assert.strictEqual(x.state.room.chaos, false, 'only the host picks the mode');
  x.send({ t: 'config', mode: 'chaos', target: 150 }); await until(() => z.state.room.chaos === true && z.state.room.target === 150, 'mode reaches everyone');
  y.send({ t: 'ready', ready: true }); z.send({ t: 'ready', ready: true });
  await until(() => x.state.room.players.every(p => p.id === x.you || p.ready), 'chaos players ready');
  x.send({ t: 'start' });
  const nudge = setInterval(() => { for (const cl of [x, y, z]) { cl.busy = null; chaosPlay(cl); } }, 400);
  await until(() => x.state.game && x.state.game.phase === 'gameOver', 'chaos game finished', 90000);
  clearInterval(nudge);
  assert.strictEqual(x.state.game.chaos, true); assert.strictEqual(seen.leaks, 0, 'no client was ever shown another hand or peek');
  assert(seen.plays > 0, 'Chaos cards were played');
  console.log(`  ok Chaos game over the network (${x.state.game.round} rounds, ${seen.plays} Chaos cards played, ${seen.nopeAsked} Nope prompts, ${seen.peeks} peeks seen by their owner)`);
  if (!EXT) {
    // ----- The turn timer, players who are away, and the host removing them (a "second" of the timer is 30 ms here) -----
    const KC = pick(), [h, p1, p2, p3] = ['Host', 'Idle', 'Busy', 'Extra'].map(client), who = (cl, of = h) => of.state.room.players.find(p => p.id === cl.you);
    for (const cl of [h, p1, p2, p3]) { cl.bot = false; await cl.connect(KC); }
    h.send({ t: 'create', name: 'Host' }); await until(() => h.state && h.state.room, 'kick room created');
    for (const cl of [p1, p2, p3]) cl.send({ t: 'join', name: cl.name });
    await until(() => h.state.room.players.length === 4, 'kick room filled');
    assert.strictEqual(h.state.room.timer, 0, 'no turn timer unless the host sets one');
    p1.send({ t: 'config', timer: 10 }); p1.send({ t: 'kick', pid: p3.you }); await sleep(60);
    assert.strictEqual(h.state.room.timer, 0); assert.strictEqual(h.state.room.players.length, 4, 'only the host sets the timer or removes a player');
    h.send({ t: 'config', timer: 7 }); await sleep(40); assert.strictEqual(h.state.room.timer, 0, 'only 10 seconds, 15 seconds or no timer');
    h.send({ t: 'config', timer: 15 }); await until(() => p2.state.room.timer === 15, 'timer reaches everyone');
    h.send({ t: 'config', timer: 0 }); await until(() => p2.state.room.timer === 0, 'timer off again');
    h.send({ t: 'config', timer: 10 }); await until(() => p2.state.room.timer === 10 && p2.state.room.target === 200, 'ten seconds, and the other settings are untouched');
    h.send({ t: 'kick', pid: p3.you }); await until(() => p3.kicked && h.state.room.players.length === 3, 'the host removes a player in the lobby');
    for (const cl of [p1, p2]) cl.send({ t: 'ready', ready: true });
    await until(() => h.state.room.players.every(p => p.id === h.you || p.ready), 'kick room ready');
    let sawWait = null; h.ws.on('message', () => { const w = h.state.room.wait; if (w && !sawWait) sawWait = { ...w }; });
    h.send({ t: 'start' }); await until(() => h.state.game, 'timer game started');
    h.send({ t: 'kick', pid: p1.you }); await sleep(40);
    assert(!who(p1).left && who(p1).connected, 'a player who is not away cannot be removed from a game');
    // nobody plays: the turn runs out, the player banks what they have and is marked as away
    await until(() => who(p1).afk, 'the timer plays for a player who lets it run out and marks them as away');
    assert.strictEqual(h.state.game.players.find(p => p.id === p1.you).status, 'stayed');
    assert(sawWait && sawWait.pid === p1.you && sawWait.ms === 300 && sawWait.left > 0 && sawWait.left <= 300, 'everyone is told whose timer runs and how much of it is left');
    h.send({ t: 'kick', pid: p1.you }); await until(() => p1.kicked, 'the host removes the away player');
    await until(() => who(p1).left && !who(p1).connected, 'the others see them gone');
    const back = client('Idle'); back.bot = false; await back.connect(KC); back.send({ t: 'join', name: 'Idle', token: p1.token });
    await until(() => back.errors.some(e => e.code === 'kicked'), 'a removed player cannot come back into that game');
    await until(() => who(p2).afk, 'the next player runs out of time too');
    p2.send({ t: 'ready', ready: true }); await until(() => !who(p2).afk, 'a tap from them clears the away mark');
    // from here the two who are left play, and the removed player is played for at once every round
    for (const cl of [h, p2]) { cl.bot = true; play(cl); cl.ws.on('message', () => {}); }
    await until(() => h.state.game.round >= 3 || h.state.game.phase === 'gameOver', 'the game goes on without the removed player', 30000);
    assert(who(p1).left, 'still out');
    console.log('  ok turn timer (10, 15 or none), away marks, the host removes a player in the lobby and in a game');

    // without a timer nobody is played for, but a player who sits on their move is marked as away and can be removed
    const NC = pick(), [h2, q1] = ['Host2', 'Sleepy'].map(client);
    for (const cl of [h2, q1]) { cl.bot = false; await cl.connect(NC); }
    h2.send({ t: 'create', name: 'Host2' }); await until(() => h2.state && h2.state.room, 'second kick room');
    q1.send({ t: 'join', name: 'Sleepy' }); await until(() => h2.state.room.players.length === 2, 'second kick room filled');
    q1.send({ t: 'ready', ready: true }); await until(() => h2.state.room.players[1].ready, 'sleepy ready');
    h2.send({ t: 'start' }); await until(() => h2.state.game && h2.state.game.phase === 'turn', 'no-timer game started');
    assert.strictEqual(h2.state.game.turnId, q1.you); assert.strictEqual(h2.state.room.wait, null, 'no timer is running');
    await until(() => who(q1, h2).afk, 'marked as away after sitting on the move');
    assert.strictEqual(h2.state.game.turnId, q1.you, 'but nothing was played for them');
    h2.send({ t: 'kick', pid: q1.you }); await until(() => q1.kicked, 'removed');
    await until(() => h2.state.game.players.find(p => p.id === q1.you).status === 'stayed', 'and their move is made for them', 5000);
    console.log('  ok no timer: an idle player is marked as away and the host can remove them');
  }
  console.log('network: all passed');
  srv.kill(); process.exit(0);
})().catch(e => { console.error(e); srv.kill(); process.exit(1); });
