import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import path from "node:path";
import express from "express";
import { Server } from "socket.io";
import { createMatchmaker } from "./matchmaking.js";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function createChessiServer({
  reconnectGraceMs,
  staticDirectory,
  serveStatic = true,
} = {}) {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    maxHttpBufferSize: 64 * 1024,
    serveClient: true,
  });
  const matchmaker = createMatchmaker(io, { reconnectGraceMs });
  const webRoot = staticDirectory ?? projectRoot;

  app.disable("x-powered-by");
  app.get("/health", (_request, response) => {
    response.json({ status: "ok", version: "2.0.0" });
  });
  if (serveStatic) {
    app.use(express.static(webRoot, { index: false }));
    app.get("/", (_request, response) => {
      response.sendFile(path.join(webRoot, "index.html"));
    });
  }

  return {
    app,
    httpServer,
    io,
    close() {
      matchmaker.close();
      return new Promise((resolve) => {
        io.close(() => resolve());
      });
    },
  };
}
