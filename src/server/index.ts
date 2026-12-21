import path from "node:path";
import { serve } from "@hono/node-server";
import { createApp } from "./app.js";

const port = Number(process.env.PORT || 3100);
const hostname = process.env.HOST || "127.0.0.1";
const staticDir = path.resolve(process.cwd(), "dist/client");

const { app } = createApp({
  dbPath: process.env.DATABASE_PATH || "./data/ostiva.db",
  uploadsDir: process.env.UPLOADS_DIR || "./data/uploads",
  staticDir,
});

serve({ fetch: app.fetch, port, hostname }, (info) => {
  console.log(`Ostiva API rodando em http://${info.address}:${info.port}`);
});
