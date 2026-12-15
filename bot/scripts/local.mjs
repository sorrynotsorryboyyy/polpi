// Runs everything on this computer for testing: a local database, the website and the bot.
//   cd bot && npm run local
// The database is saved in bot/.localdb (delete that folder to start from scratch).
// Ad buttons point to http://localhost:3000/c/<code>, so clicks are counted by the local site.
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const bot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const web = path.resolve(bot, "../web");
const DB_PORT = 5433;
const DATABASE_URL = `postgresql://postgres:postgres@127.0.0.1:${DB_PORT}/postgres`;
const SITE_URL = "http://localhost:3000";

if (!existsSync(path.join(bot, ".env"))) {
  console.error("bot/.env is missing: copy bot/.env.example to bot/.env and fill in DISCORD_TOKEN, OWNER_ID and ADMIN_GUILD_ID.");
  process.exit(1);
}
if (!existsSync(path.join(web, "node_modules"))) {
  console.log("Installing the website's dependencies (first run only)…");
  spawnSync("npm install", { cwd: web, shell: true, stdio: "inherit" });
}

const children = [];
const colors = { db: 90, site: 36, bot: 35 };

function run(name, command, cwd, env = {}) {
  const child = spawn(command, { cwd, shell: true, env: { ...process.env, ...env } });
  const prefix = `\x1b[${colors[name]}m[${name}]\x1b[0m `;
  const print = (stream) => (chunk) =>
    chunk.toString().split(/\r?\n/).filter(Boolean).forEach((line) => stream.write(prefix + line + "\n"));
  child.stdout.on("data", print(process.stdout));
  child.stderr.on("data", print(process.stderr));
  child.on("exit", (code) => {
    console.log(`${prefix}stopped (code ${code})`);
    shutdown();
  });
  children.push(child);
}

let stopping = false;
function shutdown() {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode !== null) continue;
    // On Windows, kill the whole process tree (npm → node → next/tsx).
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    else child.kill("SIGTERM");
  }
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

const waitForPort = (port) =>
  new Promise((resolve) => {
    const attempt = () => {
      const socket = net.connect(port, "127.0.0.1");
      socket.once("connect", () => { socket.end(); resolve(); });
      socket.once("error", () => setTimeout(attempt, 300));
    };
    attempt();
  });

run("db", `npx pglite-server --db=.localdb --port=${DB_PORT} --max-connections=20`, bot);
await waitForPort(DB_PORT);
run("site", "npm run dev", web, { DATABASE_URL, ADMIN_TOKEN: "local", NEXT_PUBLIC_STATS_MIN: "1" });
// Variables set here take precedence over the ones in bot/.env.
run("bot", "npx tsx watch --env-file=.env src/index.ts", bot, { DATABASE_URL, SITE_URL, DATABASE_SSL: "false" });

console.log(`\nEverything is starting. Site: ${SITE_URL}  ·  Ctrl+C stops everything.\n`);
