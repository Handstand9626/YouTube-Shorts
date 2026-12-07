import { defineConfig } from "vite";

const proxy = {
  "/api/v1": { target: "http://127.0.0.1:3001" },
  "/ws": { target: "ws://127.0.0.1:3001", ws: true },
};

export default defineConfig({
  server: { host: "0.0.0.0", port: 5173, strictPort: true, proxy },
  preview: { proxy },
});
