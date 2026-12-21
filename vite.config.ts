import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@shared": path.resolve(__dirname, "src/shared"),
      "@client": path.resolve(__dirname, "src/client"),
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:3100",
      "/webhooks": "http://127.0.0.1:3100",
      "/uploads": "http://127.0.0.1:3100",
    },
  },
  build: {
    outDir: "dist/client",
    emptyOutDir: true,
  },
});
