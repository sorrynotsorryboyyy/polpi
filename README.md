# Polpi

La régie publicitaire des communautés Discord.

- **Annonceurs** (youtubeurs, marques, produits, serveurs) : ils paient une campagne, diffusée sur les serveurs partenaires de leur thème.
- **Serveurs partenaires** : ils ajoutent le bot, affichent les campagnes (salon et fréquence choisis par l'admin) et touchent une part des gains, calculée sur ce qui est mesuré (affichages, clics, ventes). Les membres ne sont jamais récompensés individuellement.
- **Points Polpi** : chaque serveur gagne des points selon l'audience réelle qu'il apporte (visiteurs uniques, vues vidéo qualifiées). Ils servent à lancer une campagne gratuite pour son propre serveur sur d'autres serveurs du même thème (échange de visibilité). Ils n'ont pas de valeur en argent.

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
   - `NEXT_PUBLIC_SITE_URL` : l'URL du site (ex. `https://polpibot.com`)
   - `NEXT_PUBLIC_CONTACT_EMAIL` : l'email de contact affiché dans les pages légales
3. Déployer. Chaque push sur `main` redéploie le site.

## Récupérer les inscrits

- **Serveurs partenaires** : `https://<ton-site>/api/waitlist/export?token=<ADMIN_TOKEN>` télécharge un CSV (email, pseudo Discord, serveur, lien d'invitation, nombre de membres, thème, langue).
- **Annonceurs (ancien formulaire)** : `https://<ton-site>/api/advertisers/export?token=<ADMIN_TOKEN>` télécharge les contacts laissés avant le lancement des campagnes gratuites.

## Campagnes gratuites du lancement

Les `FREE_CAMPAIGNS` premières campagnes (50 par défaut, variable du site) sont offertes : une par email, plafonnée à `FREE_MAX_POSTS` affichages (300 par défaut, variable du bot). Le compteur de places est affiché au-dessus du formulaire ; une demande refusée libère sa place.

1. L'annonceur remplit le formulaire du site (titre, texte, lien, image, thème ciblé) : la demande est enregistrée dans `campaign_requests`.
2. Dans la minute, le bot t'envoie la demande **en message privé** (`OWNER_ID`), avec l'aperçu exact de l'annonce et deux boutons **Accepter** / **Refuser**. Tes messages privés doivent être ouverts aux membres de ton serveur.
3. Accepter crée la campagne et la met en rotation sur les serveurs du thème jusqu'au plafond. Le message t'indique l'email de l'annonceur pour le prévenir.

`/campagne demandes` réaffiche les demandes en attente (si tu as raté un message privé).

## Compteur du réseau

`/api/stats` renvoie le nombre de serveurs du réseau (inscrits sur le site ou équipés du bot) et leur total de membres, affichés sur la page d'accueil (c'est l'audience vendue aux annonceurs). Le nombre de membres vient du lien d'invitation (API publique de Discord) : il est relevé à l'inscription puis rafraîchi toutes les 12 h. Pour les serveurs équipés du bot, c'est le nombre de membres relevé par le bot. Un serveur inscrit deux fois, ou inscrit et équipé du bot, ne compte qu'une fois. Le compteur reste caché tant qu'il y a moins de `NEXT_PUBLIC_STATS_MIN` serveurs (1 par défaut).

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
- `/points` : solde de points Polpi du serveur et derniers mouvements.
- `/promouvoir points` : dépense des points pour diffuser une campagne du serveur (formulaire dans Discord) sur d'autres serveurs du même thème, après validation.
- `/controle validation salon` : mode validation, chaque nouvelle campagne arrive dans ce salon (privé de préférence) avec les boutons Accepter / Refuser, et seules les campagnes acceptées sont affichées. `/controle automatique` revient au mode par défaut (tout est affiché sauf les campagnes refusées). `/controle campagnes` liste les campagnes disponibles et les choix du serveur, `/controle accepter|refuser numero` change d'avis.
- `/langue` : langue du bot sur le serveur (français par défaut, ou anglais) : annonces, boutons, aide et réponses.
- `/aide` : présentation du bot (aussi envoyée dans le salon système quand le bot rejoint un serveur).

Pour toi seulement (visibles sur `ADMIN_GUILD_ID`, et refusées à tout autre compte que `OWNER_ID`) :
- `/campagne creer titre description lien [image] [auteur] [bouton] [theme]` : crée une campagne. Sans thème, elle peut s'afficher partout. Écris `\n` dans la description pour aller à la ligne.
- `/campagne apercu id` : voir l'annonce telle qu'elle sera affichée, visible par toi seul.
- `/campagne liste`, `/campagne stop id`, `/campagne activer id`, `/campagne stats [id]`.
- `/campagne demandes` : campagnes en attente de validation (gratuites du site et `/promouvoir`).

### Identité visuelle

L'avatar et la bannière du bot sont dans `bot/assets/`. `npm run brand` (dans `bot/`) les applique au compte du bot. L'icône des messages est servie par le site (`web/public/brand/polpi-icon.png`).

### Comment une campagne est diffusée et mesurée

- Chaque minute, le bot regarde les serveurs dont la fréquence est écoulée et publie la campagne active du bon thème que ce serveur a le moins montrée. Une campagne qui a atteint son plafond d'affichages (tous serveurs confondus) n'est plus publiée.
- Le message est clairement marqué « Sponsorisé ». Son bouton pointe vers `SITE_URL/c/<code>`, un code unique par campagne et par serveur. Le site compte le clic puis redirige vers le lien de l'annonceur.
- Les visiteurs uniques sont comptés grâce à une empreinte non réversible, jamais l'adresse IP en clair. Les robots d'aperçu de liens (dont celui de Discord) ne sont pas comptés.
- **Affichages** = nombre de publications (avec le nombre de membres du serveur au moment de la publication).

### Mettre le bot en ligne 24 h/24 (Railway)

Projet Railway `graceful-expression` : une base **Postgres** et un service **polpi** relié à ce dépôt. Réglages du service : **Root Directory `/bot`**, démarrage `npm start`, redémarrage automatique en cas de plantage, redéploiement seulement quand `bot/` change (*Watch Paths* `/bot/**`). Chaque push sur `main` qui touche `bot/` redéploie le bot.

Variables du service : `DISCORD_TOKEN`, `OWNER_ID`, `ADMIN_GUILD_ID`, `DATABASE_URL` = `${{Postgres.DATABASE_URL}}` (référence interne à la base), `SITE_URL` = l'URL publique du site.

N'oublie pas d'arrêter le bot lancé sur ton ordinateur : deux bots avec le même jeton publieraient en double.

### Page de résultats des annonceurs

Chaque campagne a un lien privé `polpibot.com/<langue>/r/<jeton>` (colonne `campaigns.report_token`, aléatoire) qui montre en direct : statut, affichages (et plafond), serveurs, portée cumulée, clics, visiteurs uniques et, pour une vidéo, vues qualifiées et durée moyenne. Les serveurs partenaires sont comptés, jamais nommés. La page n'est pas indexée.

Le lien est donné dans le message de validation d'une campagne gratuite (à envoyer à l'annonceur), envoyé automatiquement à l'admin d'une campagne `/promouvoir` acceptée, et affiché par `/campagne creer`, `/campagne apercu` et `/campagne liste`.

### Vidéos YouTube et Twitch : vues qualifiées

Une campagne dont le lien est une vidéo YouTube (watch, youtu.be, shorts, live), une chaîne Twitch (`twitch.tv/<chaîne>`, le live) ou une rediffusion Twitch (`twitch.tv/videos/<id>`) devient automatiquement une campagne vidéo :

- Le bouton de la pub devient « ▶️ Regarder la vidéo » (ou « 🔴 Regarder le live ») et mène à `polpibot.com/<langue>/w/<code>`, une page Polpi avec le lecteur officiel YouTube ou Twitch. Sans image, la miniature de la vidéo (ou l'aperçu du live) est affichée.
- **Twitch** : un live n'a pas de position fiable, la page compte donc les secondes de lecture et le serveur les plafonne par son horloge. Le lecteur Twitch ne fonctionne que sur les domaines déclarés (`parent` = le domaine de la page). Si `TWITCH_CLIENT_ID` et `TWITCH_CLIENT_SECRET` sont définis sur le bot (application gratuite sur dev.twitch.tv), une campagne live n'est publiée que pendant que la chaîne est en live ; sinon, elle est publiée quand même et la page indique que le live est terminé. Polpi ne promet pas que ces vues comptent dans le compteur de Twitch.
- Une **vue qualifiée** = au moins `min_watch_seconds` secondes réellement regardées (30 par défaut, `/campagne creer … duree:` pour 10, 20, 30 ou 60). Rien n'est bloqué ni récompensé : on mesure seulement (règles YouTube sur l'engagement factice).
- **Mesure** : après le clic sur lecture, la page envoie un battement toutes les 5 s (position de la vidéo, page visible ou non). Le serveur ne crédite que `min(temps réel écoulé côté serveur, avancée de la vidéo)` : pas de temps compté si l'onglet est caché ou le lecteur hors de l'écran, ni pour un saut en avant, ni pour des battements envoyés en rafale.
- **Anti-robot** : Cloudflare Turnstile au lancement de la vidéo (`NEXT_PUBLIC_TURNSTILE_SITE_KEY` et `TURNSTILE_SECRET_KEY` sur Vercel ; sans clé secrète, la vérification est désactivée), robots et navigateurs automatisés refusés.
- **Dédoublonnage** : une vue comptée par visiteur et par campagne toutes les 24 h, 3 au plus par connexion. Les autres sont gardées mais écartées (`flag`), et le spectateur voit le même message.
- `/stats` et `/campagne stats` affichent les vues qualifiées et la durée moyenne regardée ; `/campagne stats` montre aussi les vues suspectes écartées. Données : table `watch_sessions`.

### Points Polpi

- **Gagner (audience)** : toutes les 5 minutes, le bot crédite +2 points par visiteur unique (premier clic d'un visiteur sur le lien d'une campagne pour ce serveur) et +3 de plus par vue vidéo qualifiée non signalée. 20 points d'audience maximum par 24 h ; chaque clic et chaque vue ne sont traités qu'une fois (`rewarded_at`), le surplus au-delà du plafond n'est pas reporté.
- **Gagner (affichages)** : chaque publication **automatique** rapporte 1 point, 4 maximum par 24 h, seulement pour les serveurs d'au moins 30 membres (pas de points pour les serveurs vides). `/publier` ne rapporte rien.
- Les valeurs sont dans `bot/src/points.ts` (`POINTS_PER_VISITOR`, `POINTS_PER_VIEW`, `DAILY_AUDIENCE_CAP`, `MIN_MEMBERS`…). Le premier `/setup` offre 20 points de bienvenue.
- **Dépenser** : `/promouvoir points` (10 minimum). 1 point = 1 affichage de la campagne sur un autre serveur du même thème, jamais sur le serveur lui-même. Les points sont réservés à l'envoi.
- **Valider** : tu reçois la demande en message privé (Accepter / Refuser), comme les campagnes gratuites. Refuser rend les points. L'admin qui a envoyé la campagne est prévenu en privé.
- Les mouvements sont enregistrés dans `point_events` (le solde est leur somme). Les points n'ont aucune valeur en argent.

## Espace admin (tableau de bord)

`/<lang>/dashboard` : les admins de serveurs se connectent avec Discord (scopes `identify guilds`) et voient les serveurs où ils ont le droit **Gérer le serveur**. Pour chaque serveur avec Polpi : points et historique, affichages, visiteurs uniques et vues qualifiées (total et 7 derniers jours), réglages (fréquence, thème, langue, pause) et contrôle des pubs (accepter/refuser chaque campagne, retour au mode automatique). Les serveurs sans Polpi ont un bouton d'installation qui présélectionne le serveur.

- **Mise en place** (une fois) : Discord Developer Portal → ton application → **OAuth2** → ajoute le redirect `https://polpibot.com/api/auth/callback` (et `http://localhost:3000/api/auth/callback` pour tester en local), puis copie le **Client Secret** dans la variable `DISCORD_CLIENT_SECRET` sur Vercel (jamais dans le code).
- **Sessions** : table `web_sessions` (créée par le site), cookie `polpi_session` contenant seulement un identifiant aléatoire, 7 jours. La liste des serveurs est relue chez Discord toutes les 5 minutes au plus.
- **Sécurité** : chaque modification (`POST /api/dashboard`) vérifie la session, le droit de gérer ce serveur et l'origine de la requête.
- Une décision prise sur le site met aussi à jour le message de validation dans Discord (le bot synchronise chaque minute).
- Le salon des campagnes et le salon de validation se choisissent toujours dans Discord (`/setup`, `/controle validation`) : le site n'a pas le token du bot.

## Prochaines étapes

1. Paiement des campagnes par les annonceurs (Stripe Checkout), une fois la micro-entreprise créée.
2. Reversement automatique aux serveurs (Stripe Connect).
