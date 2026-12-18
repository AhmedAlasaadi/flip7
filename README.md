# Flip 7 Online

Online multiplayer version of the card game Flip 7. Create a private room, share the link, play in the browser on desktop or mobile.

- **Rules:** `engine.js`. **Rooms, lobby, turns, reconnects:** `room.js`. Both are shared by two interchangeable servers:
  - `worker/index.js` — Cloudflare Workers + Durable Objects (one object per room; rooms are saved, so they survive restarts).
  - `server.js` — plain Node.js + WebSockets (`ws`), for Render, a laptop or any Node host.
- **Client:** plain HTML/CSS/JS in `public/`, no build step. The game table is `public/table.js` with `public/table.css`: a no-scroll phone layout (upright and sideways) with the frozen, busted and banked looks, drawn inside a shadow root from a model that `app.js` builds out of the server's state. Phones without container-query units fall back to the earlier table in `app.js`.

## Chaos mode

The host can switch a room to Chaos mode in the lobby. Chaos cards join the deck, a set number of each (28 in all: three each of Peek, Dodge, Swap, Steal, Force and Nope, two each of Burn, Shuffle, Reverse, Bottom and Alter), and go to a hidden hand (two at most, for the round): Peek, Burn, Shuffle and Alter leave it your move; Dodge, Swap, Steal, Force, Reverse and Bottom use your turn; Nope answers a Freeze, Flip Three, Swap, Steal or Force aimed at you (eight seconds to answer). In the lobby the host can also set a turn timer (10 or 15 seconds, or none): a player who lets it run out stays with what they have and is marked as away. Without a timer, a player who sits on their move for 20 seconds is marked as away. The host can remove anyone in the lobby and, in a game, anyone who is away or disconnected; a removed player's turns are skipped and they cannot rejoin that game (`watchAway` and `kick` in `room.js`). The deck is one pile in one order: it is shuffled at the start of a game, when it runs out and when someone plays Shuffle, and the next card is the same card whoever takes it. The rules are in `engine.js` (`play`, `reorder`, `answerNope`); each player gets their own view of the game, so hands and peeks stay private. A Chaos game wears a violet theme and ends with its own awards (Sniper, Kingslayer, Mastermind, Wall, Thief, then the Champion); a slot nobody earned falls back to a classic award.

## Tutorial

The home screen links to `public/tutorial.html`, a story-style tutorial on its own page: a robot host ("???") on a 3D carnival stage teaches the Normal Edition or the Chaos Edition, and you press the buttons as he deals. The scene, the lessons and the synthesised sound are in `public/tutorial.js`; it draws with three.js r128 (`public/three.min.js`, MIT licence, served from this site). The page talks to no server and keeps an invite link's room code for the way back.

## Awards ceremony and end credits

When a game ends, the server picks six awards from statistics it tracked during play (`computeAwards` in `engine.js`) and runs the ceremony on one shared timeline (`room.js`), so every player sees the same award at the same moment and late joiners drop in mid-scene. The six scenes, their synthesised sound, the credits picture and the credits tune all live in `public/awards.js`; nothing is loaded from audio or image files.

After the ceremony everyone lands on the end credits: one picture with a still from each award and the final standings, which can be saved or shared. Play again marks a player as waiting; the room reopens when the host presses it.

## Run locally

```
npm install
npm start        # http://localhost:3000
npm test         # rules tests + a full game played over real WebSockets
```

## Deploy (free) on Cloudflare

Either connect the repo in the Cloudflare dashboard (Workers & Pages → Create → import this repository; deploy command `npx wrangler deploy`), or from a terminal in this folder:

```
npx wrangler deploy
```

`wrangler.jsonc` holds the whole configuration. Test locally with `npx wrangler dev`.

## Deploy (free) on Render

1. Sign in at https://render.com with GitHub.
2. New → Web Service → pick this repo. Render reads `render.yaml`; otherwise set build `npm install`, start `npm start`, plan Free.
3. Open the `https://<name>.onrender.com` URL and share it.

The free plan sleeps after ~15 minutes without visitors; the first visit afterwards takes up to a minute to wake it, and rooms in progress are lost when it sleeps. Any host that runs a Node process with WebSockets works too (a `Dockerfile` is included).

## Rules implemented

94-card deck (0–12, with N copies of each N and one 0; +2 +4 +6 +8 +10; ×2; 3 each of Freeze, Flip Three, Second Chance). Bust on a duplicate number, Flip 7 ends the round with +15, score = numbers (×2) + modifiers + bonus, first to 200 at the end of a round wins, ties play on. Deck is not reshuffled between rounds; discards are reshuffled when it runs out.

Flip 7 is designed by Eric Olsen and published by The Op Games. This is an unofficial fan implementation with original artwork.
