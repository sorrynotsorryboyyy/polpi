/** Every text the bot writes, in French (default) and English. Chosen per server with /langue. */
export type Lang = "fr" | "en";
export const LANGS: { value: Lang; label: string }[] = [
  { value: "fr", label: "Français" },
  { value: "en", label: "English" },
];
export const asLang = (v: string | null | undefined): Lang => (v === "en" ? "en" : "fr");

const fr = {
  ad: { sponsored: "Sponsorisé · diffusé par Polpi", button: "Découvrir", about: "Diffuser ma pub" },
  help: {
    title: "Salut, moi c'est Polpi 🐙",
    intro:
      "Je diffuse des campagnes (vidéos, produits, serveurs…) du thème de ton serveur, " +
      "et ton serveur touche une part des gains et des points pour se faire connaître.",
    fields: [
      ["1. Configure-moi", "`/setup` : le salon, la fréquence et le thème de ton serveur."],
      ["2. Teste", "`/publier` : j'affiche une campagne tout de suite."],
      ["3. Suis tes résultats", "`/stats` : affichages et clics sur ton serveur. `/pause` pour m'arrêter."],
      ["Langue", "`/langue` : je parle français ou anglais."],
      ["Sans spam", "Un seul message à la fréquence que tu choisis, toujours marqué « Sponsorisé ». Je ne récompense jamais les membres."],
    ],
  },
  missingRights: {
    title: "Il me manque des droits",
    text: (channel: string) => `Dans ${channel}, il me faut **Voir le salon**, **Envoyer des messages** et **Intégrer des liens**.`,
  },
  setupDone: {
    title: "C'est réglé !",
    channel: "Salon",
    frequency: "Fréquence",
    theme: "Thème",
    next: "Et maintenant ?",
    nextText: "`/publier` pour afficher une campagne tout de suite, `/pause` pour arrêter.",
  },
  notSetUp: { title: "Pas encore configuré", text: "Lance d'abord `/setup`." },
  published: { title: "Campagne publiée", text: (title: string, channel: string) => `**${title}** dans ${channel}.` },
  notPublished: {
    title: "Rien n'a été publié",
    "no-campaign": "Aucune campagne disponible pour ton thème en ce moment.",
    "no-channel": "Le salon configuré n'existe plus : relance `/setup`.",
    "no-permission": "Je n'ai plus les droits pour publier dans le salon configuré (Voir le salon, Envoyer des messages, Intégrer des liens).",
  },
  resumed: { title: "C'est reparti", text: "Les campagnes vont reprendre à la fréquence choisie." },
  paused: { title: "Polpi est en pause", text: "Reprends avec `/pause reprendre:Vrai`." },
  language: { title: "Langue mise à jour", text: "Je parlerai désormais **français** sur ce serveur (annonces, messages et réponses)." },
  stats: {
    title: (server: string) => `Résultats sur ${server}`,
    networkTitle: "Résultats sur le réseau",
    none: "Aucune campagne affichée pour l'instant.",
    total: (posts: string, clicks: string) => `**${posts}** · **${clicks}** au total`,
    display: ["affichage", "affichages"],
    click: ["clic", "clics"],
    server: ["serveur", "serveurs"],
    visitor: ["visiteur unique", "visiteurs uniques"],
    on: "sur",
  },
  guildOnly: "Utilise Polpi depuis un serveur.",
  error: "Oups, une erreur est survenue. Réessaie dans un instant.",
};

type Dict = typeof fr;

const en: Dict = {
  ad: { sponsored: "Sponsored · delivered by Polpi", button: "Learn more", about: "Advertise here" },
  help: {
    title: "Hi, I'm Polpi 🐙",
    intro:
      "I show campaigns (videos, products, servers…) that match your server's niche, " +
      "and your server earns a share of the revenue plus points to grow its own audience.",
    fields: [
      ["1. Set me up", "`/setup`: your server's channel, frequency and niche."],
      ["2. Try it", "`/publier`: I post a campaign right away."],
      ["3. Track your results", "`/stats`: impressions and clicks on your server. `/pause` to stop me."],
      ["Language", "`/langue`: I speak French or English."],
      ["No spam", "One message at the frequency you choose, always marked \"Sponsored\". I never reward members."],
    ],
  },
  missingRights: {
    title: "I'm missing permissions",
    text: (channel: string) => `In ${channel}, I need **View Channel**, **Send Messages** and **Embed Links**.`,
  },
  setupDone: {
    title: "All set!",
    channel: "Channel",
    frequency: "Frequency",
    theme: "Niche",
    next: "What's next?",
    nextText: "`/publier` to post a campaign right away, `/pause` to stop.",
  },
  notSetUp: { title: "Not set up yet", text: "Run `/setup` first." },
  published: { title: "Campaign posted", text: (title: string, channel: string) => `**${title}** in ${channel}.` },
  notPublished: {
    title: "Nothing was posted",
    "no-campaign": "No campaign available for your niche right now.",
    "no-channel": "The configured channel no longer exists: run `/setup` again.",
    "no-permission": "I can no longer post in the configured channel (View Channel, Send Messages, Embed Links).",
  },
  resumed: { title: "We're back", text: "Campaigns will resume at the chosen frequency." },
  paused: { title: "Polpi is paused", text: "Resume with `/pause reprendre:True`." },
  language: { title: "Language updated", text: "I'll now speak **English** on this server (ads, messages and replies)." },
  stats: {
    title: (server: string) => `Results on ${server}`,
    networkTitle: "Network results",
    none: "No campaign shown yet.",
    total: (posts: string, clicks: string) => `**${posts}** · **${clicks}** in total`,
    display: ["impression", "impressions"],
    click: ["click", "clicks"],
    server: ["server", "servers"],
    visitor: ["unique visitor", "unique visitors"],
    on: "on",
  },
  guildOnly: "Use Polpi from a server.",
  error: "Oops, something went wrong. Please try again in a moment.",
};

export const texts: Record<Lang, Dict> = { fr, en };

/** "1 clic", "3 clics", with the language's number format. */
export const count = (lang: Lang, n: number, [one, many]: string[]) =>
  `${n.toLocaleString(lang === "fr" ? "fr-FR" : "en-US")} ${n > 1 ? many : one}`;
