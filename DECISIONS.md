# Decisions

1. **Name:** "Second Owner". No game with that name on Steam or in a web search on 31 December 2026.
2. **One Cloudflare Worker** serves the website and the online part from one address. Static files are free without a cap there, so Vercel is not needed.
3. **Money, cars and trades live in Durable Objects with SQLite.** One ledger object handles all of them one after the other, so a trade is one local transaction. Two databases or two objects would need a two-step commit, which is where cars get copied.
4. **The career is one pure function** `apply(state, action)`. The browser uses it at once, so the garage feels instant; the server repeats it and keeps the result that counts. Tests and bots use the same function.
5. **WebGL2 through three.js `WebGLRenderer`.** WebGPU is left out: it would mean writing and testing the paint shader twice.
6. **Cars are modelled by our own script** (`art/cars`), not downloaded. Free car models are either copies of real cars or not split into parts. The bodies are smooth mathematical solids, cut along their shut lines, so doors, bonnet and glass fit like on a real car, and every part has exact normals.
7. **Blender 5.2 LTS** bakes light and prepares the scenery. **Poly Haven** (CC0) provides sky light, ground and wall materials and workshop props.
8. **TypeScript, Vite, three.js, Rapier.** No interface framework: the paper interface is plain DOM and small.
