// Applies Polpi's avatar and profile banner to the bot account (run once, or after changing the images).
//   cd bot && npm run brand
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error("DISCORD_TOKEN is not set (bot/.env).");
  process.exit(1);
}

const dataUri = (file) => `data:image/png;base64,${readFileSync(path.join(dir, "assets", file)).toString("base64")}`;

const res = await fetch("https://discord.com/api/v10/users/@me", {
  method: "PATCH",
  headers: { Authorization: `Bot ${token}`, "Content-Type": "application/json" },
  body: JSON.stringify({ avatar: dataUri("avatar.png"), banner: dataUri("banner.png") }),
});
if (res.ok) {
  const me = await res.json();
  console.log(`Avatar and banner applied to ${me.username}. Discord may take a few minutes to show them everywhere.`);
} else {
  console.error(`Discord refused the change (${res.status}):`, await res.text());
  console.error("Changing the avatar too often is rate-limited: wait a bit and try again.");
  process.exit(1);
}
