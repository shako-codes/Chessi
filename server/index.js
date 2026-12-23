import path from "node:path";
import { fileURLToPath } from "node:url";
import { createChessiServer } from "./create-server.js";
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const isProduction = process.env.NODE_ENV === "production";
const { httpServer, close } = createChessiServer({
  staticDirectory: isProduction ? path.join(projectRoot, "dist") : undefined,
  serveStatic: isProduction,
});

const port = Number(process.env.PORT ?? 3000);
httpServer.listen(port, "0.0.0.0", () => {
  console.log(`Chessi 2.0.0 listening on http://localhost:${port}`);
});

function shutdown() {
  close().then(() => process.exit(0));
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
