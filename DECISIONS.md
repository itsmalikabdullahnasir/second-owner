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
