// npm run server: the rooms and the ledger on this computer, on a port that nobody else uses.
import { spawn } from "node:child_process"; import { free } from "./port.mjs";
const port = Number(process.env.PORT ?? 18780); await free(port); await free(port + 100);
spawn(process.execPath, ["node_modules/wrangler/bin/wrangler.js", "dev", "--ip", "127.0.0.1", "--port", String(port), "--inspector-port", String(port + 100), "--log-level", "warn"], { stdio: "inherit" }).on("exit", (c) => process.exit(c ?? 0));
