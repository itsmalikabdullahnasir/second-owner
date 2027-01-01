import { connect } from "node:net";
/** Windows lets two programs listen on the same port. So we ask first, and never sit down on somebody else's chair. */
export const free = (port) => new Promise((ok, no) => { const s = connect({ port, host: "127.0.0.1", timeout: 1500 }); const quiet = () => { s.destroy(); ok(); }; s.on("connect", () => { s.destroy(); no(new Error(`Port ${port} is used by another program. Nothing was started.`)); }); s.on("error", quiet); s.on("timeout", quiet); });
