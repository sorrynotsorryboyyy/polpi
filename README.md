# Polpi

La régie publicitaire des communautés Discord.

- **Annonceurs** (youtubeurs, marques, produits, serveurs) : ils paient une campagne, diffusée sur les serveurs partenaires de leur thème.
- **Serveurs partenaires** : ils ajoutent le bot, affichent les campagnes (salon et fréquence choisis par l'admin) et touchent une part des gains, calculée sur ce qui est mesuré (affichages, clics, ventes). Les membres ne sont jamais récompensés individuellement.
- **Points Polpi** : chaque campagne affichée rapporte des points. Ils servent à lancer une campagne gratuite pour son propre serveur sur d'autres serveurs du même thème (échange de visibilité). Ils n'ont pas de valeur en argent.

Arborescence :
- `web/` : site vitrine et listes d'attente annonceurs et partenaires (Next.js, déployé sur Vercel).
- `bot/` : bot Discord (discord.js), qui publie les campagnes sur les serveurs partenaires. Voir « Le bot » plus bas.

## Lancer le site en local

```bash
cd web
cp .env.example .env.local   # puis remplir les valeurs
npm install
npm run dev                  # http://localhost:3000
```

## Déploiement

1. **Railway** : créer un projet → *Add service* → *Database* → **PostgreSQL**. Copier `DATABASE_PUBLIC_URL` depuis l'onglet *Variables*. Les tables `waitlist` et `advertisers` sont créées automatiquement à la première requête.
2. **Vercel** : *Add New Project* → importer ce dépôt → **Root Directory : `web`**. Ajouter les variables d'environnement :
   - `DATABASE_URL` : l'URL Postgres de Railway
   - `ADMIN_TOKEN` : une longue chaîne aléatoire secrète
   - `NEXT_PUBLIC_SITE_URL` : l'URL du site (ex. `https://polpi.gg`)
   - `NEXT_PUBLIC_CONTACT_EMAIL` : l'email de contact affiché dans les pages légales
3. Déployer. Chaque push sur `main` redéploie le site.

## Récupérer les inscrits

- **Serveurs partenaires** : `https://<ton-site>/api/waitlist/export?token=<ADMIN_TOKEN>` télécharge un CSV (email, pseudo Discord, serveur, lien d'invitation, nombre de membres, thème, langue).
- **Annonceurs** : `https://<ton-site>/api/advertisers/export?token=<ADMIN_TOKEN>` télécharge un CSV (email, nom, type, budget, lien, message, langue). Un annonceur qui renvoie le formulaire met à jour sa fiche.

## Compteur du réseau

`/api/stats` renvoie le nombre de serveurs partenaires inscrits et leur total de membres, affichés sur la page d'accueil (c'est l'audience vendue aux annonceurs). Le nombre de membres vient du lien d'invitation (API publique de Discord) : il est relevé à l'inscription puis rafraîchi toutes les 12 h. Un serveur inscrit par deux admins ne compte qu'une fois. Le compteur reste caché tant qu'il y a moins de `NEXT_PUBLIC_STATS_MIN` serveurs (1 par défaut).

## Le bot

Le bot partage la base Postgres du site. Il crée lui-même ses tables (`guilds`, `campaigns`, `campaign_links`, `posts`, `clicks`) au démarrage.

### Créer le bot sur Discord (une seule fois)

1. Va sur https://discord.com/developers/applications → **New Application** → nom « Polpi ». Dans *General Information*, mets l'avatar (la pieuvre).
2. Onglet **Bot** : clique sur **Reset Token** et copie le jeton (c'est `DISCORD_TOKEN`, ne le partage jamais). Laisse les trois *Privileged Gateway Intents* désactivés, le bot n'en a pas besoin.
3. Dans Discord : *Paramètres → Avancés →* active le **Mode développeur**. Clic droit sur ton nom → *Copier l'identifiant* (`OWNER_ID`), puis clic droit sur ton serveur de test → *Copier l'identifiant du serveur* (`ADMIN_GUILD_ID`).

### Tester sur ton ordinateur (tout en local)

```bash
cd bot
cp .env.example .env      # puis remplir DISCORD_TOKEN, OWNER_ID et ADMIN_GUILD_ID
npm install
npm run local
```

`npm run local` lance tout d'un coup : une base de données locale (sauvegardée dans `bot/.localdb`, supprime ce dossier pour repartir de zéro), le site sur http://localhost:3000 et le bot. Les boutons des annonces pointent vers `http://localhost:3000/c/<code>`, donc les clics sont comptés par le site local. Pas besoin de remplir `DATABASE_URL` ni `SITE_URL`. Ctrl+C arrête tout.

Au démarrage, le bot affiche un **lien d'invitation** dans la console : ouvre-le pour l'ajouter à ton serveur. Il demande seulement *Voir les salons*, *Envoyer des messages* et *Intégrer des liens*.

Pour utiliser la vraie base (Railway) à la place : remplis `DATABASE_URL` et `SITE_URL` dans `.env`, puis lance `npm run dev`.

### Commandes

Pour les admins de chaque serveur (permission *Gérer le serveur*) :
- `/setup salon frequence theme` : où publier, à quelle fréquence et pour quel thème. Active la diffusion.
- `/publier` : publie une campagne tout de suite (pratique pour tester).
- `/stats` : affichages et clics des campagnes sur ce serveur.
- `/pause` : met en pause ; `/pause reprendre:Vrai` relance.
- `/langue` : langue du bot sur le serveur (français par défaut, ou anglais) : annonces, boutons, aide et réponses.
- `/aide` : présentation du bot (aussi envoyée dans le salon système quand le bot rejoint un serveur).

Pour toi seulement (visibles sur `ADMIN_GUILD_ID`, et refusées à tout autre compte que `OWNER_ID`) :
- `/campagne creer titre description lien [image] [auteur] [bouton] [theme]` : crée une campagne. Sans thème, elle peut s'afficher partout. Écris `\n` dans la description pour aller à la ligne.
- `/campagne apercu id` : voir l'annonce telle qu'elle sera affichée, visible par toi seul.
- `/campagne liste`, `/campagne stop id`, `/campagne activer id`, `/campagne stats [id]`.

### Identité visuelle

L'avatar et la bannière du bot sont dans `bot/assets/`. `npm run brand` (dans `bot/`) les applique au compte du bot. L'icône des messages est servie par le site (`web/public/brand/polpi-icon.png`).

### Comment une campagne est diffusée et mesurée

- Chaque minute, le bot regarde les serveurs dont la fréquence est écoulée et publie la campagne active du bon thème que ce serveur a le moins montrée.
- Le message est clairement marqué « Sponsorisé ». Son bouton pointe vers `SITE_URL/c/<code>`, un code unique par campagne et par serveur. Le site compte le clic puis redirige vers le lien de l'annonceur.
- Les visiteurs uniques sont comptés grâce à une empreinte non réversible, jamais l'adresse IP en clair. Les robots d'aperçu de liens (dont celui de Discord) ne sont pas comptés.
- **Affichages** = nombre de publications (avec le nombre de membres du serveur au moment de la publication).

### Mettre le bot en ligne 24 h/24 (Railway)

Projet Railway `graceful-expression` : une base **Postgres** et un service **polpi** relié à ce dépôt. Réglages du service : **Root Directory `/bot`**, démarrage `npm start`, redémarrage automatique en cas de plantage, redéploiement seulement quand `bot/` change (*Watch Paths* `/bot/**`). Chaque push sur `main` qui touche `bot/` redéploie le bot.

Variables du service : `DISCORD_TOKEN`, `OWNER_ID`, `ADMIN_GUILD_ID`, `DATABASE_URL` = `${{Postgres.DATABASE_URL}}` (référence interne à la base), `SITE_URL` = l'URL publique du site.

N'oublie pas d'arrêter le bot lancé sur ton ordinateur : deux bots avec le même jeton publieraient en double.

## Prochaines étapes

1. Tester le bot sur un premier serveur partenaire.
2. Paiement des campagnes par les annonceurs (Stripe Checkout).
3. Points Polpi et campagnes gratuites entre serveurs.
4. Reversement automatique aux serveurs (Stripe Connect).
