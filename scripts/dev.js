import { spawn } from "node:child_process";

const commands = [
  [process.execPath, ["server/index.js"]],
  [process.execPath, ["node_modules/vite/bin/vite.js", "--host", "0.0.0.0"]],
];
const children = commands.map(([command, args]) =>
  spawn(command, args, { stdio: "inherit", env: process.env }),
);
let shuttingDown = false;

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) child.kill("SIGTERM");
}

for (const child of children) {
  child.on("exit", (code) => {
    if (!shuttingDown && code !== 0) {
      shutdown();
      process.exitCode = code ?? 1;
    }
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
