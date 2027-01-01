# Progress

A new session continues from the first open line. Rules that always apply: commit after every working phase, no AI attribution in commits, free services only, never fake a feature.

- [x] 0 Check: tools, limits, assets, plan
- [x] 1 Prove the look and the drive
- [x] 2 Garage: restore, parts, paint, tune, four cars
- [x] 3 Money: customers, auctions, business, prices, saving
- [x] 4 World and races, computer drivers, damage
- [x] 5 Weather, night, rivals, story
- [x] 6 Online: rooms, visits, races, auctions, trades, bets
- [ ] 7 First ten minutes
- [ ] 8 Polish, publish, test live

## Running it here
- `npm run dev` for the pages (5180 with `--port 5180`), `npm run server` for the rooms (port 18780)
- `npx vitest run tests/online` starts its own servers on 18801 to 18805; `SITE=https://… npx vitest run tests/online` tests the public address
- Never use 3100, 8787, 8788, 8790 or 8798: other projects on this computer use them

## Tools
- Blender 5.2.6 LTS, portable: `D:/tools/blender/blender-5.2.6-windows-x64/blender.exe`
- Python 3.14 with numpy, scipy, scikit-image, Pillow for the car models
- Wrangler is signed in to Cloudflare (free plan), `gh` to GitHub

## Free limits (checked 31 December 2026)
| What | Free a day | One use costs |
|---|---|---|
| Requests to the Worker and Durable Objects | 100,000 each | 20 incoming WebSocket messages count as 1 |
| Durable Object time | 13,000 GB-s, about 28 hours of one awake object | a room is asleep when nobody sends |
| Rows written | 100,000 | one save is 1 to 3 rows |
| Static files | no cap | |
