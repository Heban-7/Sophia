import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/** Sophia talks to Open Library when you search for a book, and to nobody else. The built app is held to that. */
const OPEN_LIBRARY = "https://openlibrary.org https://covers.openlibrary.org https://archive.org https://*.archive.org";
const RULES = [
  "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'", "font-src 'self' data:", `img-src 'self' blob: data: ${OPEN_LIBRARY}`,
  `connect-src 'self' ${OPEN_LIBRARY}`, "worker-src 'self' blob:", "object-src 'none'", "base-uri 'none'", "form-action 'none'",
].join("; ");
const rules: Plugin = {
  name: "content-rules",
  apply: "build",
  transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: RULES }, injectTo: "head-prepend" }],
};

export default defineConfig({
  root: "app",
  plugins: [react(), rules],
  // Everything ships inside the app, so one file is quicker than several.
  build: { outDir: "../www", emptyOutDir: true, chunkSizeWarningLimit: 900 },
  worker: { format: "es" },
  optimizeDeps: { exclude: ["@sqlite.org/sqlite-wasm"] },
  server: { host: "127.0.0.1", port: 5180, strictPort: true },
  preview: { host: "127.0.0.1", port: 5181, strictPort: true },
});
