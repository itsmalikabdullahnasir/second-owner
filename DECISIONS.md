# Decisions

1. **Name:** "Second Owner". No game with that name on Steam or in a web search on 31 December 2026.
2. **One Cloudflare Worker** serves the website and the online part from one address. Static files are free without a cap there, so Vercel is not needed.
3. **Money, cars and trades live in Durable Objects with SQLite.** One ledger object handles all of them one after the other, so a trade is one local transaction. Two databases or two objects would need a two-step commit, which is where cars get copied.
4. **The career is one pure function** `apply(state, action)`. The browser uses it at once, so the garage feels instant; the server repeats it and keeps the result that counts. Tests and bots use the same function.
5. **WebGL2 through three.js `WebGLRenderer`.** WebGPU is left out: it would mean writing and testing the paint shader twice.
6. **Cars are modelled by our own script** (`art/cars`), not downloaded. Free car models are either copies of real cars or not split into parts. The bodies are smooth mathematical solids, cut along their shut lines, so doors, bonnet and glass fit like on a real car, and every part has exact normals.
7. **Blender 5.2 LTS** bakes light and prepares the scenery. **Poly Haven** (CC0) provides sky light, ground and wall materials and workshop props.
8. **TypeScript, Vite, three.js, Rapier.** No interface framework: the paper interface is plain DOM and small.
9. **How driving should feel:** heavy, honest and forgiving at the limit. The car tells you with its tyres before it lets go. With all helpers on a beginner finishes a lap on the first try; without them a good driver is clearly faster and earns 4% more for each helper left off.
10. **No sign-up, and nothing is sent before somebody opens the letters** (or has played for a long time). The first letter makes a garage on the server and brings back a recovery code. Opening the code elsewhere closes the old door.
11. **The server repeats every action by the same rules** instead of believing a saved file. What it refuses is left out, and the browser takes the server's state. A made-up purse of 24,000 came back as the honest 260.
12. **Real time limits what one can claim.** Each action costs the seconds it takes at least, and lap times below what any car can drive are refused.
13. **Stakes leave both garages before a bet race begins** and wait in the ledger under a deadline. The winner gets them once; if nobody finishes, or the room is lost, everybody gets their own back.
14. **A race between friends without a bet pays no money**, only a line in the log book. Otherwise two friends could print money.
15. **Friends' cars push softly.** Under delay nobody is exactly where they seem to be, so their cars have no hard walls.
16. **A friend without a running car may borrow a Minnow**, but not for a bet.
17. **Hidden faults never leave the server.** The table only says that somebody should look more closely, and values count only what is known.
18. **Own port range (5180, 18780, 18801 to 18805, and 100 above), checked before use.** Windows lets two programs listen on the same port; a server of this project once sat on a port of another project.
19. **The view through the garage gate is a photograph** of our own island, taken by `art/tools/view.mjs`. Loading the island twice would cost 6 MB for a small gap in a wall.
20. **Models, sky light and the hall are packed with gzip inside the files** (`art/tools/squeeze.mjs`), and the page unpacks them itself, because Cloudflare does not pack these file types.
21. **Car pieces that can not come off are joined** when a car is built (`src/client/weld.ts`): from about 250 drawing orders for two cars to about 60. The single pieces stay in memory, because dents and dirt are worked out on them.
22. **Rapier's bookkeeping after each step is switched off.** It walks through every wall on the island in case a soft body tore apart. There are no soft bodies, and it took 40 ms of a 92 ms picture.
23. **Automatic quality makes the 3D picture smaller first** and sharpens it again; the writing always stays sharp. Changed by 27.
24. **The main address is on Vercel, the rooms stay at Cloudflare** (changes decision 2). Cloudflare's free addresses announce an encrypted hello, and some networks cut every browser connection that uses it: here 0 of 8 over TCP came through, against 8 of 8 without it. Vercel's address does not announce it. The page tries the straight way to a room first and remembers the relay if that fails.
25. **The town is drawn in two layers.** Walls and roofs are always there; window frames, flower boxes, signs, flags and garden things only within 55, 95 or 170 metres (low, medium, high). The fine layer costs a weak chip under half a millisecond. Shop signs and painted adverts are our own, drawn by `src/client/scene/signs.ts` while the page loads.
26. **On a clear day the sun stands over the harbour**, not behind the town, so that the coloured fronts are lit.
27. **Automatic quality gives up size, never edge smoothing** (changes 23). Measured: half of each race picture on a weak chip was fixed cost. Copying the depth nobody reads took a millisecond, so that is switched off. Later steps now also shrink the last picture and the reach of small things.
28. **On the road everything on a car that is only colour and shine is one piece** (`src/client/weld.ts`): a rival is 17 pieces and not 43, and a race needs 149 drawing orders and not 243.
29. **The server works out the best possible lap of every single car** (`src/shared/online/best.ts`) from the numbers that move it on the road, and refuses times below it. The game's best drivers need at least 1.13 times as long. In races against friends it also watches push, grip, top speed and the clock (`watch.ts`). One odd moment means nothing, because a knock from behind looks like one; four that lie apart put a driver out.
30. **Every grid goes from cars that have just entered the class to cars that will soon leave it.** Measured before: with a car fresh in class A even the best computer driver came sixth of eight, and in class B some rivals were over the limit that the player has to keep. Now an average driver with a fresh car ends up in the middle, and nobody is over the limit. Tested for 40 days of every race.
