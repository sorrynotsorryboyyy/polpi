/**
 * Builds Polpi's official Discord server (ADMIN_GUILD_ID): roles, categories, channels,
 * permissions, server settings and the welcome / rules / FAQ / announcement messages (FR + EN).
 *
 *   npm run server-setup                         build or update everything
 *   npm run server-setup -- --delete test,setup  also delete these old channels (by name)
 *
 * Safe to run again: existing roles and channels (same name) are reused, the bot's own
 * messages are edited in place. The bot needs Administrator on that server while it runs:
 * the script prints the link to grant it, then you can remove it.
 */
import { readFile } from "node:fs/promises";

const TOKEN = process.env.DISCORD_TOKEN;
const GUILD = process.env.ADMIN_GUILD_ID;
const OWNER = process.env.OWNER_ID;
const SITE = (process.env.PUBLIC_URL ?? "https://polpibot.com").replace(/\/$/, "");
if (!TOKEN || !GUILD) throw new Error("DISCORD_TOKEN and ADMIN_GUILD_ID must be set in bot/.env");
const APP_ID = Buffer.from(TOKEN.split(".")[0], "base64").toString();
const INVITE = `https://discord.com/oauth2/authorize?client_id=${APP_ID}&scope=bot+applications.commands&permissions=19456`;
const toDelete = (process.argv.find((a, i) => process.argv[i - 1] === "--delete") ?? "").split(",").filter(Boolean);

// ---- Discord REST ----

async function api(method, path, body, files) {
  for (;;) {
    const init = { method, headers: { Authorization: `Bot ${TOKEN}` } };
    if (files) {
      const form = new FormData();
      form.append("payload_json", JSON.stringify(body));
      files.forEach((f, i) => form.append(`files[${i}]`, new Blob([f.data], { type: "image/png" }), f.name));
      init.body = form;
    } else if (body !== undefined) {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(body);
    }
    const res = await fetch(`https://discord.com/api/v10${path}`, init);
    if (res.status === 429) {
      const { retry_after } = await res.json();
      await new Promise((r) => setTimeout(r, (retry_after ?? 1) * 1000 + 100));
      continue;
    }
    if (res.status === 204) return null;
    const data = await res.json();
    if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${JSON.stringify(data)}`);
    return data;
  }
}

// ---- Permissions ----

const P = {
  CREATE_INVITE: 1n << 0n, KICK: 1n << 1n, BAN: 1n << 2n, ADMIN: 1n << 3n, ADD_REACTIONS: 1n << 6n,
  STREAM: 1n << 9n, VIEW: 1n << 10n, SEND: 1n << 11n, MANAGE_MESSAGES: 1n << 13n, EMBED: 1n << 14n,
  ATTACH: 1n << 15n, HISTORY: 1n << 16n, MENTION_EVERYONE: 1n << 17n, EXTERNAL_EMOJIS: 1n << 18n,
  CONNECT: 1n << 20n, SPEAK: 1n << 21n, VOICE_ACTIVITY: 1n << 25n, CHANGE_NICKNAME: 1n << 26n,
  MANAGE_NICKNAMES: 1n << 27n, APP_COMMANDS: 1n << 31n, MANAGE_THREADS: 1n << 34n,
  PUBLIC_THREADS: 1n << 35n, PRIVATE_THREADS: 1n << 36n, SEND_IN_THREADS: 1n << 38n, TIMEOUT: 1n << 40n,
};
const bits = (...names) => names.reduce((s, n) => s | P[n], 0n).toString();

const MEMBER = bits("CREATE_INVITE", "ADD_REACTIONS", "STREAM", "VIEW", "SEND", "EMBED", "ATTACH", "HISTORY",
  "EXTERNAL_EMOJIS", "CONNECT", "SPEAK", "VOICE_ACTIVITY", "CHANGE_NICKNAME", "APP_COMMANDS", "PUBLIC_THREADS", "SEND_IN_THREADS");
const STAFF = (BigInt(MEMBER) | BigInt(bits("KICK", "BAN", "MANAGE_MESSAGES", "MENTION_EVERYONE", "MANAGE_NICKNAMES",
  "MANAGE_THREADS", "TIMEOUT"))).toString();

const ROLES = [
  { key: "staff", name: "🐙 Équipe Polpi", color: 0x8b5cf6, permissions: STAFF },
  { key: "partner", name: "🏰 Serveur partenaire", color: 0x2dd4bf, permissions: "0" },
  { key: "advertiser", name: "📣 Annonceur", color: 0xff7a59, permissions: "0" },
  { key: "creator", name: "🎬 Créateur", color: 0xf472b6, permissions: "0" },
];

// ---- Structure ----
// mode: "read" = members read only (staff and the bot write), "staff" = team only, "chat" = everyone writes.

const STRUCTURE = [
  { category: "📌 BIENVENUE", channels: [
    { key: "welcome", name: "👋・bienvenue", mode: "read", topic: "Polpi en deux minutes : ce que fait le bot et par où commencer." },
    { key: "rules", name: "📜・règles", mode: "read", topic: "Les règles du serveur · Server rules (FR / EN)." },
    { key: "news", name: "📢・annonces", mode: "read", topic: "Nouveautés de Polpi : fonctionnalités, campagnes, réseau." },
    { key: "faq", name: "❓・faq", mode: "read", topic: "Les questions qu'on nous pose le plus." },
  ] },
  { category: "🐙 POLPI", channels: [
    { key: "ads", name: "📣・pubs-polpi", mode: "read", topic: "Le bot en action : les campagnes Polpi diffusées ici, comme sur les serveurs partenaires." },
    { key: "partners", name: "🏆・serveurs-partenaires", mode: "read", topic: "Les serveurs qui diffusent Polpi." },
  ] },
  { category: "💬 COMMUNAUTÉ", channels: [
    { key: "chat", name: "💬・discussion", mode: "chat", topic: "Parle de tout : Discord, communautés, création de contenu." },
    { key: "showServer", name: "🤝・présente-ton-serveur", mode: "chat", slowmode: 21600, topic: "Présente ton serveur Discord : 1 message toutes les 6 h." },
    { key: "showChannel", name: "📺・présente-ta-chaîne", mode: "chat", slowmode: 21600, topic: "Youtubeurs, streamers, créateurs : présente ta chaîne. 1 message toutes les 6 h." },
    { key: "ideas", name: "💡・suggestions", mode: "chat", topic: "Une idée pour améliorer Polpi ? On lit tout." },
  ] },
  { category: "🆘 SUPPORT", channels: [
    { key: "help", name: "🆘・aide", mode: "chat", topic: "Une question sur le bot, une campagne, les points ? Demande ici." },
    { key: "bugs", name: "🐛・bugs", mode: "chat", topic: "Un souci avec Polpi ? Décris ce que tu as fait, ce qui s'est passé, et une capture si possible." },
  ] },
  { category: "🌍 ENGLISH", channels: [
    { key: "welcomeEn", name: "👋・welcome", mode: "read", topic: "Polpi in two minutes, in English." },
    { key: "chatEn", name: "💬・general", mode: "chat", topic: "English-speaking chat and support." },
  ] },
  { category: "🔊 VOCAL", channels: [
    { key: "voice", name: "🔊 Salon vocal", type: 2, mode: "chat" },
  ] },
  { category: "🔒 ÉQUIPE", staff: true, channels: [
    { key: "staff", name: "🔒・staff", mode: "staff", topic: "Discussions de l'équipe." },
    { key: "followup", name: "📋・suivi-campagnes", mode: "staff", topic: "Suivi des campagnes, des annonceurs et des serveurs partenaires." },
  ] },
];

function overwrites(mode, everyone, roles) {
  const BOT = { id: APP_ID, type: 1, allow: bits("VIEW", "SEND", "EMBED", "ATTACH", "HISTORY"), deny: "0" };
  const WRITE = bits("SEND", "PUBLIC_THREADS", "PRIVATE_THREADS", "SEND_IN_THREADS");
  if (mode === "staff") {
    return [
      { id: everyone, type: 0, allow: "0", deny: bits("VIEW") },
      { id: roles.staff, type: 0, allow: (BigInt(bits("VIEW", "HISTORY")) | BigInt(WRITE)).toString(), deny: "0" },
      BOT,
    ];
  }
  if (mode === "read") {
    return [
      { id: everyone, type: 0, allow: "0", deny: WRITE },
      { id: roles.staff, type: 0, allow: WRITE, deny: "0" },
      BOT,
    ];
  }
  return [BOT];
}

// ---- Messages ----

const ch = (ids, key) => `<#${ids[key]}>`;
const link = (label, url, emoji) => ({ type: 2, style: 5, label, url, ...(emoji ? { emoji: { name: emoji } } : {}) });
const row = (...buttons) => ({ type: 1, components: buttons });
const VIOLET = 0x8b5cf6;

function messages(ids, roles) {
  const r = (key) => `<@&${roles[key]}>`;
  return {
    welcome: {
      banner: true,
      embeds: [
        {
          color: VIOLET,
          title: "Bienvenue sur Polpi 🐙",
          description:
            "**Polpi est la régie pub des communautés Discord.**\n" +
            "Youtubeurs, streamers, marques et serveurs diffusent leurs campagnes sur des serveurs Discord de leur thème. " +
            "Les serveurs qui les affichent gagnent des points (et bientôt de l'argent) pour se faire connaître à leur tour.",
          image: { url: "attachment://banner.png" },
          fields: [
            { name: "🏰 Tu gères un serveur ?", value: `Ajoute Polpi, lance \`/setup\` (salon, fréquence, thème) et gagne des points à chaque campagne affichée. Dépense-les avec \`/promouvoir\` pour faire connaître ton serveur.` },
            { name: "📣 Tu as quelque chose à promouvoir ?", value: "Vidéo, live, produit, serveur : les **50 premières campagnes sont offertes**. Pour une vidéo YouTube ou un live Twitch, on mesure les vraies vues (30 s regardées minimum), et tu suis tout sur ta page de résultats." },
            { name: "🧭 Par où commencer", value: `${ch(ids, "rules")} les règles · ${ch(ids, "faq")} les questions fréquentes · ${ch(ids, "ads")} le bot en action · ${ch(ids, "help")} pour toute question.` },
            { name: "🇬🇧 English", value: `Head to ${ch(ids, "welcomeEn")}.` },
          ],
          footer: { text: "Polpi · polpibot.com" },
        },
      ],
      components: [row(link("Ajouter Polpi à mon serveur", INVITE, "🐙"), link("Lancer ma campagne gratuite", `${SITE}/fr#advertisers`, "🎁"), link("Site", `${SITE}/fr`, "🌐"))],
    },
    welcomeEn: {
      embeds: [
        {
          color: VIOLET,
          title: "Welcome to Polpi 🐙",
          description:
            "**Polpi is the ad network for Discord communities.**\n" +
            "YouTubers, streamers, brands and servers run campaigns on Discord servers in their niche. " +
            "Servers that show them earn points (and soon money) to grow their own audience.",
          fields: [
            { name: "🏰 You run a server?", value: "Add Polpi, run `/setup` (channel, frequency, niche) and earn points for every campaign shown. Spend them with `/promouvoir` to promote your server. Switch the bot to English with `/langue`." },
            { name: "📣 Something to promote?", value: "Video, stream, product, server: **the first 50 campaigns are free**. For a YouTube video or a Twitch stream we measure real views (30 s watched at least), and you follow everything on your results page." },
            { name: "🧭 Where to start", value: `${ch(ids, "rules")} rules (English below the French) · ${ch(ids, "chatEn")} English chat and support.` },
          ],
          footer: { text: "Polpi · polpibot.com" },
        },
      ],
      components: [row(link("Add Polpi to my server", INVITE, "🐙"), link("Launch my free campaign", `${SITE}/en#advertisers`, "🎁"), link("Website", `${SITE}/en`, "🌐"))],
    },
    rules: {
      embeds: [
        {
          color: VIOLET,
          title: "📜 Règles du serveur",
          description: [
            "**1. Respect.** Pas d'insultes, de harcèlement, de discrimination ni de propos haineux.",
            `**2. Pas de pub sauvage.** L'autopromo, c'est seulement dans ${ch(ids, "showServer")} et ${ch(ids, "showChannel")} (1 message toutes les 6 h). Pas de pub en message privé.`,
            "**3. Pas d'arnaques.** Pas de liens douteux, de contenu NSFW, choquant ou illégal.",
            "**4. Pas de faux engagement.** Pas d'achat, de vente ou d'échange de vues, d'abonnés, de membres ou de likes : c'est interdit par YouTube, Twitch et Discord, et Polpi ne le fera jamais.",
            "**5. Règles de Discord.** Respecte les [Conditions d'utilisation](https://discord.com/terms) et les [Règles de la communauté](https://discord.com/guidelines) de Discord.",
            `**6. Support au bon endroit.** Pose tes questions dans ${ch(ids, "help")}, pas en message privé à l'équipe.`,
            "**7. Modération.** L'équipe peut supprimer un message, rendre muet ou exclure en cas d'abus.",
          ].join("\n\n"),
        },
        {
          color: VIOLET,
          title: "📜 Server rules (English)",
          description: [
            "**1. Be respectful.** No insults, harassment, discrimination or hate speech.",
            `**2. No unsolicited ads.** Self-promotion only in ${ch(ids, "showServer")} and ${ch(ids, "showChannel")} (1 message every 6 h). No ads in DMs.`,
            "**3. No scams.** No shady links, NSFW, shocking or illegal content.",
            "**4. No fake engagement.** No buying, selling or trading views, subscribers, members or likes: YouTube, Twitch and Discord forbid it, and Polpi never does it.",
            "**5. Discord's rules.** Follow Discord's [Terms of Service](https://discord.com/terms) and [Community Guidelines](https://discord.com/guidelines).",
            `**6. Support in the right place.** Ask in ${ch(ids, "help")} or ${ch(ids, "chatEn")}, not in DMs to the team.`,
            "**7. Moderation.** The team may delete messages, time out or remove members who break the rules.",
          ].join("\n\n"),
        },
      ],
    },
    news: {
      embeds: [
        {
          color: VIOLET,
          title: "🚀 Polpi est lancé !",
          description:
            "Le bot est disponible pour tous les serveurs, et les **50 premières campagnes sont offertes** aux annonceurs.\n\n" +
            "**Ce qui est déjà là :**\n" +
            "• Campagnes ciblées par thème, à la fréquence choisie par chaque serveur\n" +
            "• Vues vérifiées pour les vidéos YouTube et les lives Twitch (30 s regardées minimum)\n" +
            "• Points Polpi : chaque campagne affichée en rapporte, `/promouvoir` pour les dépenser\n" +
            "• Une page de résultats en direct pour chaque annonceur\n" +
            "• Bot en français et en anglais (`/langue`)\n\n" +
            "Les campagnes payantes et la rémunération des serveurs arrivent ensuite. Merci d'être là dès le début 🐙",
        },
      ],
      components: [row(link("Ajouter Polpi", INVITE, "🐙"), link("Lancer ma campagne", `${SITE}/fr#advertisers`, "🎁"))],
    },
    faq: {
      embeds: [
        {
          color: VIOLET,
          title: "❓ Questions fréquentes",
          fields: [
            { name: "Combien ça coûte ?", value: "Rien pendant le lancement : les 50 premières campagnes sont offertes. Pour les serveurs, le bot est gratuit." },
            { name: "Qu'est-ce que mon serveur y gagne ?", value: "Des points Polpi selon l'audience réelle que ton serveur apporte : 2 points par visiteur unique, 3 de plus par vue vidéo qualifiée, et 1 point par campagne publiée à partir de 30 membres. 20 points offerts à l'installation. Ils servent à diffuser ta propre campagne sur d'autres serveurs de ton thème avec `/promouvoir`. Plus tard, les serveurs toucheront aussi une part de ce que paient les annonceurs." },
            { name: "Mes membres vont-ils être spammés ?", value: "Non : un seul message, dans le salon et à la fréquence que tu choisis, toujours marqué « Sponsorisé ». `/pause` arrête tout." },
            { name: "Est-ce que ça respecte les règles de Discord ?", value: "Oui. C'est l'admin qui installe le bot et règle tout, et Polpi ne récompense jamais les membres pour cliquer ou regarder." },
            { name: "C'est quoi une vue qualifiée ?", value: "Pour une vidéo YouTube ou un live Twitch, la personne regarde sur polpibot.com : la vue compte après 30 s réellement regardées (lecture en cours, onglet ouvert). Les robots et les doublons sont écartés." },
            { name: "Les points ont-ils une valeur en argent ?", value: "Non, ils servent uniquement à promouvoir ton serveur dans le réseau Polpi." },
            { name: "Comment avoir un rôle ?", value: `${r("partner")} quand ton serveur diffuse Polpi, ${r("advertiser")} ou ${r("creator")} quand tu lances une campagne : demande-le dans ${ch(ids, "help")}.` },
          ],
        },
      ],
    },
    partners: {
      embeds: [
        {
          color: 0x2dd4bf,
          title: "🏆 Serveurs partenaires",
          description:
            "Les serveurs qui diffusent Polpi apparaîtront ici.\n\n" +
            `**Ton serveur ici ?** Ajoute Polpi, lance \`/setup\`, puis demande le rôle ${r("partner")} dans ${ch(ids, "help")}.`,
        },
      ],
      components: [row(link("Ajouter Polpi à mon serveur", INVITE, "🐙"))],
    },
  };
}

// ---- Run ----

async function main() {
  // The bot needs Administrator here while the script runs.
  const me = await api("GET", `/guilds/${GUILD}/members/${APP_ID}`);
  const allRoles = await api("GET", `/guilds/${GUILD}/roles`);
  const myPerms = me.roles.reduce((s, id) => s | BigInt(allRoles.find((r) => r.id === id)?.permissions ?? 0), 0n);
  if (!(myPerms & P.ADMIN)) {
    console.log("\n⚠️  Le bot doit être administrateur de ton serveur le temps du script. Ouvre ce lien et valide :\n");
    console.log(`   https://discord.com/oauth2/authorize?client_id=${APP_ID}&scope=bot+applications.commands&permissions=8&guild_id=${GUILD}&disable_guild_select=true\n`);
    console.log("Puis relance : npm run server-setup -- --delete test,setup\n");
    process.exitCode = 1;
    return;
  }

  // Server settings and icon.
  const icon = await readFile(new URL("../assets/avatar.png", import.meta.url));
  await api("PATCH", `/guilds/${GUILD}`, {
    icon: `data:image/png;base64,${icon.toString("base64")}`,
    verification_level: 1, // verified email
    explicit_content_filter: 2, // scan media from everyone
    default_message_notifications: 1, // only @mentions
  });
  await api("PATCH", `/guilds/${GUILD}/roles/${GUILD}`, { permissions: MEMBER }); // @everyone
  console.log("✓ Réglages du serveur et icône");

  // Roles (created top to bottom: each new role lands at the bottom).
  const roles = {};
  for (const def of ROLES) {
    const found = allRoles.find((r) => r.name === def.name);
    const body = { name: def.name, color: def.color, hoist: true, mentionable: false, permissions: def.permissions };
    roles[def.key] = (found ? await api("PATCH", `/guilds/${GUILD}/roles/${found.id}`, body) : await api("POST", `/guilds/${GUILD}/roles`, body)).id;
  }
  if (OWNER) await api("PUT", `/guilds/${GUILD}/members/${OWNER}/roles/${roles.staff}`).catch(() => {});
  console.log("✓ Rôles");

  // Categories and channels.
  const existing = await api("GET", `/guilds/${GUILD}/channels`);
  const ids = {};
  let position = 0;
  for (const group of STRUCTURE) {
    const catOverwrites = group.staff ? overwrites("staff", GUILD, roles) : [];
    let cat = existing.find((c) => c.type === 4 && c.name === group.category);
    const catBody = { name: group.category, type: 4, position: position++, permission_overwrites: catOverwrites };
    cat = cat ? await api("PATCH", `/channels/${cat.id}`, catBody) : await api("POST", `/guilds/${GUILD}/channels`, catBody);
    for (const def of group.channels) {
      const type = def.type ?? 0;
      const body = {
        name: def.name,
        type,
        parent_id: cat.id,
        position: position++,
        permission_overwrites: overwrites(def.mode, GUILD, roles),
        ...(type === 0 ? { topic: def.topic ?? "", rate_limit_per_user: def.slowmode ?? 0 } : {}),
      };
      const found = existing.find((c) => c.type === type && c.name === def.name.toLowerCase().replace(/ /g, type === 0 ? "-" : " "))
        ?? existing.find((c) => c.type === type && c.name === def.name);
      const { type: _t, ...patch } = body;
      ids[def.key] = (found ? await api("PATCH", `/channels/${found.id}`, patch) : await api("POST", `/guilds/${GUILD}/channels`, body)).id;
    }
  }
  await api("PATCH", `/guilds/${GUILD}`, { system_channel_id: ids.chat, system_channel_flags: 0 });
  console.log("✓ Catégories et salons");

  // Messages: the bot's own messages are edited in place when the script runs again.
  const banner = await readFile(new URL("../assets/banner.png", import.meta.url));
  for (const [key, msg] of Object.entries(messages(ids, roles))) {
    const { banner: withBanner, ...payload } = msg;
    const files = withBanner ? [{ name: "banner.png", data: banner }] : undefined;
    const history = await api("GET", `/channels/${ids[key]}/messages?limit=20`);
    const mine = history.filter((m) => m.author.id === APP_ID);
    if (mine.length === 1) {
      await api("PATCH", `/channels/${ids[key]}/messages/${mine[0].id}`, { ...payload, ...(files ? { attachments: [] } : {}) }, files);
    } else {
      for (const m of mine) await api("DELETE", `/channels/${ids[key]}/messages/${m.id}`);
      await api("POST", `/channels/${ids[key]}/messages`, payload, files);
    }
  }
  console.log("✓ Messages (bienvenue, règles, annonces, FAQ, partenaires, welcome)");

  // Old channels asked to be removed.
  for (const name of toDelete) {
    for (const c of existing.filter((c) => c.name === name && !Object.values(ids).includes(c.id))) {
      await api("DELETE", `/channels/${c.id}`);
      console.log(`✓ Salon #${name} supprimé`);
    }
  }

  console.log(`\nC'est prêt. Dans ${"#📣・pubs-polpi"}, relance /setup pour que le bot y publie les campagnes.`);
  console.log("Pense ensuite à retirer le droit Administrateur du rôle PolpiBot (Paramètres du serveur → Rôles → PolpiBot).");
}

await main();
