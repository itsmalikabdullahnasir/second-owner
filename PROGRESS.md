# Progress

A new session continues from the first open line. Rules that always apply: commit after every working phase, free services only, never fake a feature.

- [x] 0 Check: tools, limits, assets, plan
- [x] 1 Prove the look and the drive
- [x] 2 Garage: restore, parts, paint, tune, four cars
- [x] 3 Money: customers, auctions, business, prices, saving
- [x] 4 World and races, computer drivers, damage
- [x] 5 Weather, night, rivals, story
- [x] 6 Online: rooms, visits, races, auctions, trades, bets
- [x] 7 First ten minutes
- [x] 8 Polish, publish, test live
- [x] 9 A town worth looking at, lighter races, a server that knows every car, a robot that plays the story
- [x] 10 Three more cars, stars, skill chains, talents, ramps, turning back time, people in the streets, lighter steps for slow processors, a second look at cheaters

## Known to be weak
- The people in the streets walk, talk and jump aside, and that is all they do. They have no faces
- The star limits of the drift bends were worked out from length and angle; nobody has slid through them for three stars yet
- The lighter steps for slow processors are tested with a made-up clock and a slowed browser, not on a laptop in a silent battery plan
- Real phones and real gamepads were never in the test, only their signals in a browser
- No person has played the story through. A robot has (`art/tools/story.mjs`, 1 January 2027): 27 game days, all five pages, the last race, about 6 hours of playing time, no errors. It presses most buttons, but some shopping it does by calling the game directly, and it skips nothing and enjoys nothing. After phase 10 it played 10 days again, to page three of five, without errors; not to the end

## Running it here
- `npm run dev` for the pages (5180 with `--port 5180`), `npm run server` for the rooms (port 18780)
- `node art/tools/story.mjs out.json 9` plays the story by the real buttons for 9 minutes; `LIFE=out.json` goes on from there. Do not edit files under `src` meanwhile, the page would load again
- `npx vitest run tests/online` starts its own servers on 18801 to 18805; `SITE=https://… npx vitest run tests/online` tests the public address (`https://second-owner.vercel.app`, with `TEST_KEY` from `.env.live`)
- Never use 3100, 8787, 8788, 8790 or 8798: other projects on this computer use them

## Phase 11: a quick start
- [x] "Drive now" on the first page; "Drive out" fits the battery and puts a car in pieces together by itself
- [x] "Do it fast" for one step (F), "Do it all fast" for all that is left, with one colour and the price shown before
- [x] "Drive out" right after the first turn of the key
- [x] Played at 1280x720 and 390x760: holes, too little money, stopping halfway, a car in pieces

## Tools
- Blender 5.2 LTS for baking light and preparing scenery
- Python 3.14 with numpy, scipy, scikit-image, Pillow for the car models
- Wrangler is signed in to Cloudflare (free plan), `gh` to GitHub

## Free limits (checked 31 December 2026)
| What | Free a day | One use costs |
|---|---|---|
| Requests to the Worker and Durable Objects | 100,000 each | 20 incoming WebSocket messages count as 1 |
| Durable Object time | 13,000 GB-s, about 28 hours of one awake object | a room is asleep when nobody sends |
| Rows written | 100,000 | one save is 1 to 3 rows |
| Static files | no cap | |
