# Fiche Polpi pour les annuaires de bots (top.gg, discordbotlist.com…)

Tout ce qu'il faut copier-coller dans le formulaire d'ajout du bot.

## Champs simples

| Champ | Valeur |
|---|---|
| Bot / Client ID | `1582253010384461957` |
| Prefix | `/` (commandes slash uniquement) |
| Invite link | `https://discord.com/oauth2/authorize?client_id=1582253010384461957&scope=bot+applications.commands&permissions=19456` |
| Support server | `https://discord.gg/WrPNDX5c6B` |
| Website | `https://polpibot.com` |
| Tags | Advertising / Promotion (si disponible), Social, Utility, Economy |
| Langue | Français et anglais |

## Short description (moins de 140 caractères)

Anglais (recommandé, top.gg est surtout en anglais) :

> Ad network for Discord communities: show campaigns from your niche, earn points from real audience, promote your server. FR/EN

Français :

> Régie pub des serveurs Discord : affiche des campagnes de ton thème, gagne des points et fais connaître ton serveur.

## Long description (Markdown)

```markdown
# 🐙 Polpi: the ad network for Discord communities

**Polpi connects Discord servers with YouTubers, streamers, brands and other servers.**
Server admins show sponsored campaigns from their niche, at the frequency they choose, and earn **Polpi points** for the real audience they bring. Points are spent to promote their own server across the network.

> 🇫🇷 Polpi parle français et anglais. Version française plus bas.

## ✨ Why server admins use Polpi
- **Grow your server for free**: every visitor you send to a campaign earns points, spend them with `/promouvoir` to show your server on other servers of your niche.
- **You stay in control**: review mode lets you accept or refuse each campaign before it is shown (`/controle validation`). A refused campaign never comes back.
- **No spam**: one message, in the channel you pick, at the frequency you pick (from every hour to once a week). Always marked "Sponsored". `/pause` stops everything.
- **Real numbers**: impressions, unique visitors and qualified video views for your server, in Discord (`/stats`) and on your web dashboard.
- **Niche targeting**: Gaming, Minecraft, Tech, Music, Anime, Politics & news, Study, Roleplay and more.

## 📣 For advertisers
YouTube videos, Twitch streams, products or servers: campaigns are shown on servers of the same niche. Video views are **measured, never rewarded**: a view counts after 30 seconds really watched, bots and duplicates are filtered out. Each advertiser gets a private live results page.
**Launch offer: the first 50 campaigns are free** on https://polpibot.com

## ⚙️ Commands
| Command | What it does |
|---|---|
| `/setup` | Channel, frequency and niche of your server |
| `/publier` | Post a campaign right away (test) |
| `/stats` | Impressions, clicks, visitors and views on your server |
| `/controle` | Review mode, automatic mode, accept or refuse campaigns |
| `/points` | Your Polpi points and how to earn them |
| `/promouvoir` | Spend points to promote your server |
| `/pause` | Pause or resume campaigns |
| `/langue` | Français or English |
| `/aide` | How Polpi works |

## 🔒 Permissions and privacy
Polpi only asks for **View Channel, Send Messages and Embed Links**. It does not read your members' messages (no message content intent) and never rewards members for clicking or watching.

**Website & dashboard:** https://polpibot.com · **Support:** https://discord.gg/WrPNDX5c6B

---

# 🐙 Polpi : la régie pub des communautés Discord

Polpi relie les serveurs Discord aux youtubeurs, streamers, marques et autres serveurs. Les admins affichent des campagnes de leur thème, à la fréquence de leur choix, et gagnent des **points Polpi** selon l'audience réelle qu'ils apportent. Les points servent à faire connaître leur propre serveur sur le réseau.

- **Fais grandir ton serveur gratuitement** : 2 points par visiteur unique, 3 de plus par vue vidéo qualifiée, dépensés avec `/promouvoir`.
- **Tu gardes le contrôle** : `/controle validation` pour accepter ou refuser chaque campagne avant diffusion.
- **Sans spam** : un seul message, dans le salon et à la fréquence que tu choisis, toujours marqué « Sponsorisé ».
- **Des vrais chiffres** : affichages, visiteurs uniques et vues qualifiées, dans Discord et sur ton espace web.
- **Annonceurs** : les 50 premières campagnes sont offertes sur https://polpibot.com

Polpi demande seulement **Voir le salon, Envoyer des messages et Intégrer des liens**, ne lit pas les messages de tes membres et ne les récompense jamais pour cliquer ou regarder.
```

## Après l'acceptation

1. Sur la fiche du bot : **Edit → Webhooks / API** (top.gg) ou **Edit → Admin** (discordbotlist.com) → copie le **token**.
2. Railway → service du bot → **Variables** : ajoute `TOPGG_TOKEN` (et `DBL_TOKEN` pour discordbotlist.com). Ne colle jamais ces tokens dans un message.
3. Le bot envoie alors son nombre de serveurs toutes les 30 minutes, affiché sur la fiche.
