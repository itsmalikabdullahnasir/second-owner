import { defineConfig } from "vite";

/** In development the pages come from Vite and the rooms from `npm run server`. */
const api = { "/api": { target: process.env.API ?? "http://127.0.0.1:18780", ws: true, changeOrigin: false } };
export default defineConfig({ server: { proxy: api }, preview: { proxy: api }, build: { target: "es2022", chunkSizeWarningLimit: 3000 } });
