/** Every text the bot writes, in French (default) and English. Chosen per server with /langue. */
export type Lang = "fr" | "en";
export const LANGS: { value: Lang; label: string }[] = [
  { value: "fr", label: "Français" },
  { value: "en", label: "English" },
];
export const asLang = (v: string | null | undefined): Lang => (v === "en" ? "en" : "fr");

/** Point rules shown on /points (values from points.ts). */
export type Rules = { visitor: number; view: number; post: number; postCap: number; minMembers: number; audienceCap: number };

const fr = {
  ad: { sponsored: "Sponsorisé · diffusé par Polpi", button: "Découvrir", watch: "Regarder la vidéo", live: "Regarder le live", about: "Diffuser ma pub" },
  help: {
    title: "Salut, moi c'est Polpi 🐙",
    intro:
      "Je diffuse des campagnes (vidéos, produits, serveurs…) du thème de ton serveur, " +
      "et ton serveur touche une part des gains et des points pour se faire connaître.",
    fields: [
      ["1. Configure-moi", "`/setup` : le salon, la fréquence et le thème de ton serveur."],
      ["2. Teste", "`/publier` : j'affiche une campagne tout de suite."],
      ["3. Suis tes résultats", "`/stats` : affichages et clics sur ton serveur. `/pause` pour m'arrêter."],
      ["Points Polpi", "Ton serveur gagne des points selon l'audience réelle qu'il apporte : chaque visiteur unique et chaque vue vidéo qualifiée. `/points` pour ton solde, `/promouvoir` pour les dépenser et faire connaître ton serveur sur d'autres serveurs de ton thème."],
      ["Tu gardes le contrôle", "`/controle validation` : tu acceptes ou refuses chaque campagne avant qu'elle soit affichée. `/controle campagnes` pour voir et changer tes choix."],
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
    nextText: "`/publier` pour afficher une campagne tout de suite, `/controle validation` pour approuver chaque campagne avant diffusion, `/pause` pour arrêter.",
    bonus: "🎁 Cadeau de bienvenue",
    bonusText: (n: number) => `**${n} points Polpi** offerts : utilise \`/promouvoir\` pour faire connaître ton serveur.`,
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
    qualified: ["vue qualifiée", "vues qualifiées"],
    watch: (min: number, avg: number) => `(≥ ${min} s) · ${avg} s regardées en moyenne`,
    flagged: (n: number) => `${n} vue(s) suspecte(s) écartée(s)`,
    on: "sur",
  },
  points: {
    title: (server: string) => `Points Polpi de ${server}`,
    balance: "Solde",
    earned: "Gagnés au total",
    recent: "Derniers mouvements",
    none: "Aucun mouvement pour l'instant.",
    how: (r: Rules) =>
      `**Comment gagner des points**\n` +
      `👤 **+${r.visitor}** par visiteur unique envoyé vers une campagne\n` +
      `▶️ **+${r.view}** de plus par vue vidéo qualifiée\n` +
      `📣 **+${r.post}** par campagne publiée automatiquement, si ton serveur a au moins ${r.minMembers} membres (${r.postCap} par jour maximum)\n` +
      `Points d'audience : ${r.audienceCap} par jour maximum. Les clics de robots et les vues suspectes ne comptent pas.\n\n` +
      `Dépense-les avec \`/promouvoir\` : 1 point = 1 affichage de ta campagne sur un autre serveur de ton thème.`,
    unit: ["point", "points"],
    visitors: ["visiteur", "visiteurs"],
    views: ["vue qualifiée", "vues qualifiées"],
    reasons: { welcome: "Cadeau de bienvenue", post: "Campagne publiée", audience: "Audience", promo: "Campagne /promouvoir", refund: "Campagne refusée, points rendus", admin: "Ajustement de l'équipe Polpi" },
  },
  promo: {
    notEnough: (balance: string, min: number) => `Ton serveur a **${balance}**. Il en faut au moins ${min} pour une campagne.`,
    notEnoughTitle: "Pas assez de points",
    modal: "Ta campagne Polpi",
    title: "Titre de l'annonce",
    description: "Texte de l'annonce",
    url: "Lien à promouvoir (https://…)",
    image: "Lien d'une image (facultatif)",
    badUrl: "Le lien doit commencer par `https://`.",
    badImage: "Le lien de l'image ne mène pas à une image. Fais un clic droit sur l'image → **Copier l'adresse de l'image**.",
    invalidTitle: "Campagne non envoyée",
    sentTitle: "Campagne envoyée",
    sent: (points: number) =>
      `L'équipe Polpi la vérifie avant diffusion. **${points} points** sont réservés : ils te seront rendus si elle est refusée.`,
    approved: (title: string, points: number, server: string) =>
      `✅ Ta campagne **${title}** pour **${server}** est acceptée : elle va être diffusée ${points} fois sur d'autres serveurs de ton thème.`,
    report: "Suis ses résultats en direct :",
    rejected: (title: string, points: number, server: string) =>
      `Ta campagne **${title}** pour **${server}** n'a pas été acceptée. Tes ${points} points ont été rendus.`,
  },
  review: {
    header: (id: number) => `📬 **Nouvelle campagne proposée** (n°${id}) : elle ne sera affichée sur ton serveur que si tu l'acceptes.`,
    pending: "⏳ En attente de ta décision.",
    approvedBy: (by: string | null) => `✅ **Acceptée**${by ? ` par <@${by}>` : ""} : elle peut être affichée sur ton serveur.`,
    rejectedBy: (by: string | null) => `✖️ **Refusée**${by ? ` par <@${by}>` : ""} : elle ne sera jamais affichée sur ton serveur.`,
    accept: "Accepter",
    refuse: "Refuser",
    notAllowed: "Seuls les membres qui peuvent gérer le serveur décident des campagnes.",
    gone: "Cette campagne n'existe plus.",
  },
  control: {
    reviewOn: "Validation activée",
    reviewOnText: (channel: string, n: number) =>
      `Chaque nouvelle campagne arrive dans ${channel} avec les boutons **Accepter** et **Refuser**. Rien n'est affiché sur ton serveur sans ton accord.` +
      (n ? `\n\n${n} campagne(s) déjà disponible(s) viennent d'y être envoyée(s).` : ""),
    reviewTip: "Choisis un salon que seuls les admins voient.",
    reviewOff: "Mode automatique",
    reviewOffText: "Les campagnes de ton thème sont affichées sans validation. Celles que tu as refusées ne reviendront jamais : `/controle campagnes` pour revoir tes choix.",
    listTitle: "Campagnes pour ton serveur",
    listMode: (review: boolean): string => review ? "🛡️ Mode validation : seules les campagnes acceptées sont affichées." : "⚡ Mode automatique : tout est affiché sauf ce que tu refuses.",
    listNone: "Aucune campagne disponible pour ton thème en ce moment.",
    listHelp: "`/controle refuser numero:…` ou `/controle accepter numero:…` pour changer d'avis.",
    status: { approved: "✅ acceptée", rejected: "✖️ refusée", pending: "⏳ en attente", none: "⚡ automatique" },
    done: (id: number, status: "approved" | "rejected") => status === "approved" ? `Campagne n°${id} acceptée` : `Campagne n°${id} refusée`,
    doneText: (status: "approved" | "rejected"): string => status === "approved" ? "Elle peut être affichée sur ton serveur." : "Elle ne sera plus jamais affichée sur ton serveur.",
    unknown: (id: number) => `Pas de campagne n°${id}`,
  },
  guildOnly: "Utilise Polpi depuis un serveur.",
  error: "Oups, une erreur est survenue. Réessaie dans un instant.",
};

type Dict = typeof fr;

const en: Dict = {
  ad: { sponsored: "Sponsored · delivered by Polpi", button: "Learn more", watch: "Watch the video", live: "Watch the stream", about: "Advertise here" },
  help: {
    title: "Hi, I'm Polpi 🐙",
    intro:
      "I show campaigns (videos, products, servers…) that match your server's niche, " +
      "and your server earns a share of the revenue plus points to grow its own audience.",
    fields: [
      ["1. Set me up", "`/setup`: your server's channel, frequency and niche."],
      ["2. Try it", "`/publier`: I post a campaign right away."],
      ["3. Track your results", "`/stats`: impressions and clicks on your server. `/pause` to stop me."],
      ["Polpi points", "Your server earns points for the real audience it brings: every unique visitor and every qualified video view. `/points` for your balance, `/promouvoir` to spend them and promote your server on other servers in your niche."],
      ["You stay in control", "`/controle validation`: accept or refuse each campaign before it is shown. `/controle campagnes` to see and change your choices."],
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
    nextText: "`/publier` to post a campaign right away, `/controle validation` to approve each campaign before it is shown, `/pause` to stop.",
    bonus: "🎁 Welcome gift",
    bonusText: (n: number) => `**${n} Polpi points** for you: use \`/promouvoir\` to promote your server.`,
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
    qualified: ["qualified view", "qualified views"],
    watch: (min: number, avg: number) => `(≥ ${min} s) · ${avg} s watched on average`,
    flagged: (n: number) => `${n} suspicious view(s) set aside`,
    on: "on",
  },
  points: {
    title: (server: string) => `${server}'s Polpi points`,
    balance: "Balance",
    earned: "Earned in total",
    recent: "Latest activity",
    none: "No activity yet.",
    how: (r: Rules) =>
      `**How to earn points**\n` +
      `👤 **+${r.visitor}** per unique visitor sent to a campaign\n` +
      `▶️ **+${r.view}** more per qualified video view\n` +
      `📣 **+${r.post}** per campaign posted automatically, if your server has at least ${r.minMembers} members (up to ${r.postCap} a day)\n` +
      `Audience points: up to ${r.audienceCap} a day. Bot clicks and suspicious views don't count.\n\n` +
      `Spend them with \`/promouvoir\`: 1 point = 1 post of your campaign on another server in your niche.`,
    unit: ["point", "points"],
    visitors: ["visitor", "visitors"],
    views: ["qualified view", "qualified views"],
    reasons: { welcome: "Welcome gift", post: "Campaign posted", audience: "Audience", promo: "/promouvoir campaign", refund: "Campaign rejected, points returned", admin: "Adjustment by the Polpi team" },
  },
  promo: {
    notEnough: (balance: string, min: number) => `Your server has **${balance}**. A campaign needs at least ${min}.`,
    notEnoughTitle: "Not enough points",
    modal: "Your Polpi campaign",
    title: "Ad title",
    description: "Ad text",
    url: "Link to promote (https://…)",
    image: "Image link (optional)",
    badUrl: "The link must start with `https://`.",
    badImage: "The image link doesn't lead to an image. Right-click the image → **Copy image address**.",
    invalidTitle: "Campaign not sent",
    sentTitle: "Campaign sent",
    sent: (points: number) =>
      `The Polpi team reviews it before it goes live. **${points} points** are set aside: you'll get them back if it's rejected.`,
    approved: (title: string, points: number, server: string) =>
      `✅ Your campaign **${title}** for **${server}** was accepted: it will be posted ${points} times on other servers in your niche.`,
    report: "Follow its results live:",
    rejected: (title: string, points: number, server: string) =>
      `Your campaign **${title}** for **${server}** wasn't accepted. Your ${points} points were returned.`,
  },
  review: {
    header: (id: number) => `📬 **New campaign proposed** (#${id}): it will only be shown on your server if you accept it.`,
    pending: "⏳ Waiting for your decision.",
    approvedBy: (by: string | null) => `✅ **Accepted**${by ? ` by <@${by}>` : ""}: it can be shown on your server.`,
    rejectedBy: (by: string | null) => `✖️ **Refused**${by ? ` by <@${by}>` : ""}: it will never be shown on your server.`,
    accept: "Accept",
    refuse: "Refuse",
    notAllowed: "Only members who can manage the server decide on campaigns.",
    gone: "This campaign no longer exists.",
  },
  control: {
    reviewOn: "Review mode on",
    reviewOnText: (channel: string, n: number) =>
      `Every new campaign arrives in ${channel} with **Accept** and **Refuse** buttons. Nothing is shown on your server without your approval.` +
      (n ? `\n\n${n} campaign(s) already available were just sent there.` : ""),
    reviewTip: "Pick a channel only admins can see.",
    reviewOff: "Automatic mode",
    reviewOffText: "Campaigns in your niche are shown without review. The ones you refused will never come back: `/controle campagnes` to review your choices.",
    listTitle: "Campaigns for your server",
    listMode: (review: boolean): string => review ? "🛡️ Review mode: only accepted campaigns are shown." : "⚡ Automatic mode: everything is shown except what you refuse.",
    listNone: "No campaign available for your niche right now.",
    listHelp: "`/controle refuser numero:…` or `/controle accepter numero:…` to change your mind.",
    status: { approved: "✅ accepted", rejected: "✖️ refused", pending: "⏳ pending", none: "⚡ automatic" },
    done: (id: number, status: "approved" | "rejected") => status === "approved" ? `Campaign #${id} accepted` : `Campaign #${id} refused`,
    doneText: (status: "approved" | "rejected"): string => status === "approved" ? "It can be shown on your server." : "It will never be shown on your server again.",
    unknown: (id: number) => `No campaign #${id}`,
  },
  guildOnly: "Use Polpi from a server.",
  error: "Oops, something went wrong. Please try again in a moment.",
};

export const texts: Record<Lang, Dict> = { fr, en };

/** "1 clic", "3 clics", with the language's number format. */
export const count = (lang: Lang, n: number, [one, many]: string[]) =>
  `${n.toLocaleString(lang === "fr" ? "fr-FR" : "en-US")} ${n > 1 ? many : one}`;
