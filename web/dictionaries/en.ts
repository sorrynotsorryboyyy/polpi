import type { Dictionary } from "./fr";

export const en: Dictionary = {
  meta: {
    title: "Polpi — Ads that reach Discord communities",
    description:
      "Polpi runs your campaign (video, product, server…) on partner Discord servers in your niche. Server owners: add the bot, earn money and points to grow your own server. Join early access.",
  },
  nav: {
    advertisers: "Advertisers",
    partners: "Servers",
    faq: "FAQ",
    cta: "Early access",
  },
  hero: {
    badge: "Coming soon — sign-ups open",
    title: "Ads that reach",
    titleAccent: "Discord communities.",
    subtitle:
      "YouTubers, brands, creators: run your campaign on Discord servers in your niche. Server admins: add Polpi, earn money from every campaign and points to grow your own server.",
    primary: "Launch a campaign",
    secondary: "Add Polpi to my server",
    preview: {
      channel: "#announcements",
      sponsored: "Sponsored",
      author: "PixelCraft · Minecraft YouTuber",
      title: "🎬 New video: I survived 100 days in hardcore",
      desc: "A 40-minute adventure, crazy builds and an ending nobody saw coming.",
      cta: "Watch the video",
      footer: "Campaign delivered by Polpi · moderated listings",
    },
  },
  how: {
    title: "How it works",
    subtitle: "A network that works for both sides.",
    advertisers: {
      title: "You have something to promote",
      steps: [
        { title: "Create your campaign", text: "A video, a product, a website or your server: a message, a link, a visual." },
        { title: "Pick your audience", text: "Your campaign only runs on servers in your niche, in front of people who already care." },
        { title: "Track your results", text: "Impressions and clicks, server by server: you know exactly what your campaign brought you." },
      ],
    },
    partners: {
      title: "You run a Discord server",
      steps: [
        { title: "Add Polpi", text: "Invite the bot, pick the channel and the frequency. You stay in control." },
        { title: "Show campaigns from your niche", text: "Moderated listings that are useful to your community, never spam." },
        { title: "Earn money and points", text: "You get a share of every campaign shown, plus Polpi points." },
      ],
    },
  },
  points: {
    title: "Polpi points",
    subtitle: "Your server deserves to be discovered too.",
    list: [
      { title: "Earn points", text: "Every campaign shown on your server earns you points, on top of your share of the revenue." },
      { title: "Run your free campaign", text: "Spend your points to promote your server without paying a cent." },
      { title: "Visibility exchange", text: "Your server is shown on other servers like yours: communities, games, creators…" },
    ],
    note: "Points have no cash value: they're only used to promote your server in the Polpi network.",
  },
  themes: {
    title: "For every community",
    subtitle: "Each campaign is only shown to servers in its niche.",
    list: ["Gaming", "Minecraft", "Development", "Sports", "Music", "Art & design", "Anime & manga", "Study", "Crypto & finance", "Roleplay", "Tech", "Languages", "Content creators", "And many more…"],
  },
  features: {
    title: "Why Polpi",
    list: [
      { title: "Niche targeting", text: "Ads reach communities already into the topic. More clicks, less waste." },
      { title: "Zero spam", text: "One message clearly marked \"Sponsored\", as often as the admin decides. Members stay happy." },
      { title: "Moderated campaigns", text: "Every campaign and every server is reviewed. No scams, no shady content." },
      { title: "Measured results", text: "One tracking link per campaign and per server: impressions and clicks counted precisely." },
    ],
  },
  advertisers: {
    title: "Launch your first campaign",
    subtitle:
      "Tell us what you want to promote. We'll get back to you to launch your campaign as soon as we open, with the first partner servers.",
    name: "Your name or company",
    namePlaceholder: "PixelCraft, My Shop…",
    kind: "You are…",
    kindOptions: [
      { value: "youtuber", label: "YouTuber / streamer / creator" },
      { value: "brand", label: "Brand, product or shop" },
      { value: "server", label: "Discord server" },
      { value: "other", label: "Other" },
    ],
    link: "What you want to promote",
    linkPlaceholder: "https://…",
    budget: "Planned monthly budget",
    budgetOptions: [
      { value: "lt50", label: "Under €50" },
      { value: "50-200", label: "€50 to €200" },
      { value: "200-1k", label: "€200 to €1,000" },
      { value: "gt1k", label: "Over €1,000" },
      { value: "unknown", label: "Not sure yet" },
    ],
    message: "A word about your campaign",
    messagePlaceholder: "Your audience, goals, dates…",
    consent: "I agree to be contacted by email about my Polpi campaign. I can unsubscribe at any time.",
    submit: "Get in touch",
    success: "Thanks! We'll get back to you very soon to set up your campaign. 🐙",
  },
  waitlist: {
    title: "Become a partner server",
    subtitle:
      "Register your server to be among the first partners. You'll be the first to know when the bot launches, and early sign-ups get bonus points.",
    email: "Your email",
    emailPlaceholder: "you@example.com",
    discord: "Your Discord username",
    discordPlaceholder: "username",
    optional: "optional",
    serverName: "Server name",
    serverNamePlaceholder: "My awesome server",
    invite: "Server invite link",
    invitePlaceholder: "https://discord.gg/…",
    inviteHint: "Pick a link that never expires. We use it to show your server and its member count.",
    theme: "Main niche",
    themeOptions: [
      { value: "gaming", label: "Gaming" },
      { value: "minecraft", label: "Minecraft" },
      { value: "dev", label: "Development / Tech" },
      { value: "sport", label: "Sports" },
      { value: "music", label: "Music" },
      { value: "art", label: "Art & design" },
      { value: "anime", label: "Anime & manga" },
      { value: "study", label: "Study" },
      { value: "finance", label: "Crypto & finance" },
      { value: "roleplay", label: "Roleplay" },
      { value: "creator", label: "Content creator" },
      { value: "other", label: "Other" },
    ],
    choose: "Choose…",
    consent: "I agree to be contacted by email about the Polpi launch. I can unsubscribe at any time.",
    privacyLink: "Privacy policy",
    submit: "Register my server",
    submitting: "Sending…",
    success: "You're on the list! We'll let you know as soon as Polpi is live. 🐙",
    errors: {
      generic: "Something went wrong. Please try again in a moment.",
      invalid: "Please check the form fields.",
      invite: "This invite link doesn't work: check that it hasn't expired.",
    },
  },
  stats: {
    servers: { one: "partner server", other: "partner servers" },
    members: { one: "member reached", other: "members reached" },
    caption: "The audience your campaign can reach today.",
  },
  faq: {
    title: "FAQ",
    list: [
      {
        q: "How much does a partner server earn?",
        a: "A share of what advertisers pay for every campaign shown on your server, based on measured impressions and clicks, plus Polpi points. Exact terms will be announced at launch.",
      },
      {
        q: "How much does a campaign cost?",
        a: "You set your own budget. Pricing will be announced at launch: leave your details to run one of the first campaigns.",
      },
      {
        q: "Does it follow Discord's rules?",
        a: "Yes. The admin installs the bot and picks the channel and frequency, and every listing is clearly marked \"Sponsored\". Polpi never rewards members for clicking, watching a video or joining a server.",
      },
      {
        q: "Will my members get spammed?",
        a: "No. Polpi posts a single message, as often as you choose (for example once a day or once a week), in the channel of your choice. You can also opt out of some ad categories.",
      },
      {
        q: "Do Polpi points have any cash value?",
        a: "No. Points are only used to promote your server in the Polpi network. They can't be withdrawn or exchanged for money.",
      },
      {
        q: "When will Polpi be available?",
        a: "Very soon: the bot is first being tested with a few partner servers. Sign up to be the first to know.",
      },
    ],
  },
  footer: {
    tagline: "The ad network for Discord communities.",
    legal: "Legal notice",
    privacy: "Privacy",
    disclaimer: "Polpi is not affiliated with Discord Inc. Discord is a trademark of Discord Inc.",
    language: "Language",
  },
  notFound: {
    title: "Oops, this page swam away!",
    text: "The page you're looking for doesn't exist or has moved.",
    home: "Back to home",
  },
  legal: {
    back: "← Back to home",
    legalTitle: "Legal notice",
    legalBody: [
      ["Publisher", "[Full name or company name] — [Legal status] — Registration no.: [to be completed] — Address: [to be completed]."],
      ["Contact", "Email: {email}"],
      ["Publication director", "[Full name]"],
      ["Hosting", "Website hosted by Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, USA. Data hosted by Railway Corporation."],
      ["Trademarks", "Polpi is not affiliated with Discord Inc. Discord is a registered trademark of Discord Inc."],
    ],
    privacyTitle: "Privacy policy",
    privacyBody: [
      ["Data collected", "Partner servers: your email, your server's name, invite link and niche, your Discord username if provided, plus the site language. From the invite link, we fetch the server's public information from Discord (ID and member count) to display network statistics. Advertisers: your email, your name or company name, your type of activity, your planned budget and, if provided, the link to promote and your message."],
      ["Purpose", "To notify you when Polpi launches, to prepare the network (adjusting available niches) and, for advertisers, to get back to you to set up your campaign. Your data is never sold or shared with third parties for marketing purposes."],
      ["Legal basis", "Your consent, given by ticking the form checkbox, which you can withdraw at any time."],
      ["Retention", "Until the service launches, then at most 12 months if you don't follow up, or until you ask for deletion."],
      ["Audience measurement", "The site uses Vercel Analytics to count visits anonymously, without cookies and without tracking anyone across sites."],
      ["Hosting", "Data is stored with Railway Corporation (database) and the site is served by Vercel Inc."],
      ["Your rights", "You can request access to, correction or deletion of your data at any time by writing to {email}. You may also contact your data protection authority."],
    ],
  },
};
