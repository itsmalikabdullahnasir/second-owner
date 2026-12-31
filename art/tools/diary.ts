import { HABITS, live } from "../../tests/bots.ts";
live(Number(process.argv[3] ?? 1), HABITS[Number(process.argv[2] ?? 4)], 45, (l) => console.log(l));
