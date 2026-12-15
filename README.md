# Polpi

La régie publicitaire des communautés Discord.

- **Annonceurs** (youtubeurs, marques, produits, serveurs) : ils paient une campagne, diffusée sur les serveurs partenaires de leur thème.
- **Serveurs partenaires** : ils ajoutent le bot, affichent les campagnes (salon et fréquence choisis par l'admin) et touchent une part des gains, calculée sur ce qui est mesuré (affichages, clics, ventes). Les membres ne sont jamais récompensés individuellement.
- **Points Polpi** : chaque campagne affichée rapporte des points. Ils servent à lancer une campagne gratuite pour son propre serveur sur d'autres serveurs du même thème (échange de visibilité). Ils n'ont pas de valeur en argent.

Arborescence :
- `web/` : site vitrine et listes d'attente annonceurs et partenaires (Next.js, déployé sur Vercel).
- `bot/` : bot Discord (à venir, déployé sur Railway).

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

## Prochaines étapes

1. Bot minimal pour un premier serveur partenaire de test : configuration du salon et de la fréquence, campagnes créées à la main, liens de suivi et comptage des clics par serveur.
2. Paiement des campagnes par les annonceurs (Stripe Checkout).
3. Points Polpi et campagnes gratuites entre serveurs.
4. Reversement automatique aux serveurs (Stripe Connect).
