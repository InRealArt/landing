# Audit Function Duration Vercel (08/12/2026)

> Audit en lecture seule réalisé par un agent Opus 5.5. Facture analysée : 12/11 → 08/12/2026, 14,49 $ dont Function Duration 70,28 GB-h = 12,65 $.


**Ce que j'ai fait :** lu le code, le build local `.next` du 24/11 et la doc embarquée de Next 16.2.1, et mesuré la prod le 08/12 avec curl. Je n'ai pas pu lire `.env` : l'accès a été refusé par les permissions. La région Neon et l'usage du pooler restent donc à vérifier dans le dashboard.

Dans ce rapport, **[V]** signifie vérifié (code ou mesure) et **[H]** signifie hypothèse.

---

### A. Synthèse chiffrée

**Le tarif payé indique que Fluid compute est probablement désactivé.**
- 12,65 $ / 70,28 GB-h = **0,18 $/GB-h**. C'est le tarif de l'ancien modèle serverless, facturé au temps d'horloge × mémoire, attente base de données comprise. [V]
- Avec Fluid, la facture serait plutôt « Active CPU » (≈ 0,128 $/h) plus « Provisioned Memory » (≈ 0,0106 $/GB-h). Ces tarifs sont à confirmer sur la page pricing. [H]

**Ordre de grandeur par invocation.**
- 70,28 GB-h = 253 000 GB-s, soit 0,31 GB-s par invocation : environ 154 ms à 2 GB, ou 308 ms à 1 GB. La mémoire réelle est à vérifier. [H]

**Il y a plus d'invocations (821 k) que de requêtes CDN (557 k).**
- Cela s'explique si une même requête de page compte deux fois : une fois pour le proxy (runtime nodejs) et une fois pour le rendu. [H, très probable]
- Le build confirme que le proxy est une fonction nodejs dont le matcher couvre `/images`, `/api`, les fichiers publics et les requêtes RSC. [V]

**Mesures en prod (08/12).** [V]
- **`x-vercel-id: cdg1::iad1::…`** : le CDN est à Paris, mais les fonctions tournent à **Washington (iad1)**.
- Toutes les pages répondent **MISS** avec `private, no-cache, no-store`.
- Premier appel à `/` : 5,4 s avant le premier octet (démarrage à froid).
- Durées totales :

| Page | Durée totale |
|---|---|
| `/contact` (1 à 2 requêtes SQL) | 0,74 à 0,87 s |
| `/blog/…`, `/artwork/…` | 1,3 à 1,5 s |
| `/artists/…`, `/presale` | 1,5 à 1,9 s |

- Le **prefetch RSC** d'une fiche artiste (`Next-Router-Prefetch: 1`) prend **1,23 s en MISS** pour 2,8 Ko renvoyés.
- L'écart d'environ 0,9 s entre `/contact` et une fiche artiste (≈ 6 requêtes séquentielles de plus) donne environ **100 à 150 ms par aller-retour SQL**. Cela ressemble à une base Neon hors de `us-east` (Europe ?) ou à une compute Neon qui se réveille. [H]

**Le build local du 24/11 confirme le tout dynamique.** [V]
- `.next/prerender-manifest.json` ne prérend que `_global-error`, `icon.svg`, `opengraph-image`, `robots.txt` et `sitemap.xml` (ce dernier en ISR 300 s). Toutes les pages sont en ƒ.
- C'est cohérent avec les **496 ISR Reads** de la facture : seuls le sitemap et ces fichiers sont en cache.

**Part estimée de chaque cause dans la Function Duration.** [H : mémoire 2 GB, proxy compté comme invocation]

| Cause | Part estimée | Effet multiplicateur |
|---|---|---|
| Rendus HTML dynamiques (visiteurs et robots, 821 URL dans le sitemap dont 502 `/artwork` et 235 `/blog`) | 50 à 65 % | latence SQL iad1 ↔ Neon et requêtes en cascade |
| Requêtes RSC : navigation et prefetch des `<Link>` (aucun `prefetch={false}` dans le code) | 15 à 25 % | chaque prefetch refait le layout racine (requête sticky footer) et souvent `generateMetadata` |
| Server actions appelées au montage côté client (pages blog, artistes, catégories) | 5 à 10 % | une invocation de plus (+ le proxy) par action |
| Proxy (invocation sur chaque page, image, `/api` ; index de slugs rechargé par instance toutes les 60 s) | 5 à 10 % | démarrages à froid |
| API (PDF, Brevo), OG image, sitemap | < 2 % | OG image et sitemap sont déjà statiques ou en ISR [V] |
| **Mode de facturation (Fluid désactivé)** | — | **coût ×5 à ×8 par rapport à Fluid pour une charge qui attend surtout la base** [H] |

---

### B. Constats détaillés

**1. Tout le site est dynamique à cause du layout racine.** [V]
- `src/app/layout.tsx:71` lit `headers()` pour `x-audit-page`.
- `src/components/common/StickyFooterManager.tsx:49` lit aussi `headers()`, et `:53` fait 1 à 2 `findFirst` Prisma à chaque rendu, prefetch compris.
- Conséquence : les `export const revalidate = 300` de 17 pages n'ont aucun effet. `blog/category/[slug]` a un `generateStaticParams` qui est ignoré lui aussi.

**2. Bug : `x-pathname` est posé sur la réponse, pas sur la requête.** [V]
- `src/proxy.ts:95-99` fait `response.headers.set(...)`. On le voit d'ailleurs dans les en-têtes renvoyés par la prod.
- `headers().get('x-pathname')` côté serveur renvoie donc `null`, puis `'/'` par défaut, puis `'root'`. **Les sticky footers « par page » ne s'affichent jamais ailleurs que comme sur l'accueil.**
- Pour passer un en-tête à la page, il faudrait `NextResponse.next({ request: { headers } })`, comme le fait déjà `:181-183` pour l'audit.

**3. Le proxy est invoqué très largement.** [V]
- `src/proxy.ts:229-238` : le matcher exclut seulement `_next/static`, `_next/image`, `favicon.ico`, `sitemap.xml` et `robots.txt`.
- `/images/*`, `/api/*`, les fichiers publics (`/llms.txt`…), les server actions (`:166`) et les prefetch passent tous par le proxy, rien que pour le laisser passer (`:190-197`).
- `src/lib/slugIndex.ts:38` fixe un TTL de 60 s. `:49-59` lance 6 `findMany`, dont toutes les œuvres (`id`, `name`), dans chaque instance.

**4. Prisma n'a aucune configuration de pool.** [V]
- `src/lib/prisma.ts:9` : `new PrismaPg({ connectionString })` sans `max`, `idleTimeoutMillis` ni `connectionTimeoutMillis`.
- `@vercel/functions` (`attachDatabasePool`) est absent.
- Je n'ai pas pu vérifier si `DATABASE_URL` pointe vers l'hôte `-pooler` de Neon.

**5. Requêtes SQL en cascade et en double.** [V] Aucune action de `src/actions/` n'utilise `cache()`.

*Article de blog*
- `src/app/blog/[id]/page.tsx:20-37` (métadonnées) enchaîne :
  - `getPostBySlug` (2 requêtes séquentielles, `seoPostActions.ts:179,184`) ;
  - parfois un deuxième `getPostBySlug` pour l'anglais ;
  - `getTranslatedPostSlug` (3 requêtes séquentielles, `:354,357,366`) ;
  - un nouveau `getPostBySlug`.
- Soit **7 à 9 allers-retours séquentielle**. La page (`:108`) refait ensuite `getPostBySlug`.

*Fiche artiste*
- `src/app/artists/[slug]/page.tsx:27,38` (métadonnées) et `:70,76` (page) appellent deux fois les mêmes fonctions.
- `getArtistBySlug` fait 2 requêtes séquentielles (`artistActions.ts:337,408`), `fetchKeyWorks` aussi (`presaleArtworkActions.ts:143,177`).

*Œuvre*
- `artwork/[id]/page.tsx:36` déduplique bien avec `cache()`.
- Mais `getPresaleArtworkBySlug` lit toute la table des noms (`presaleArtworkActions.ts:274`), puis 2 autres requêtes séquentielles (`:278,307`).

*Accueil*
- `HomeHeroWrapper.tsx:9` attend la langue avant le `Promise.all` de `:12`.
- La FAQ fait 2 requêtes séquentielles (`detailedFaqActions.ts:165,184`).

**6. Server actions déclenchées par des `useEffect` côté client.** [V]
- `PostDetail.tsx:31-49` : `incrementPostViews` (une écriture SQL), `getLanguageIdByCode` puis `getRelatedPosts`.
- `PostRelatedArtists`, qui appelle `getArtistsMentionedInPost` (`artistActions.ts:655-662`) : un `OR` de 2 × N `ILIKE`.
- `ArtistRelatedPosts`, `ArtistCategoriesSlider`, `BlogCategories`, `FeaturedPost`, `BlogCategoryPreviewClient`, `BlogCategoryPageClient`, `OthersPosts`.

**7. Autres causes qui forcent le rendu dynamique.** [V]
- `artists/category/[slug]/page.tsx:8` est en `force-dynamic`.
- `audit/[token]/page.tsx:11` est en `force-dynamic` : c'est voulu.
- `blog/page.tsx:23-27` lit `searchParams`.
- Les `[slug]` n'ont pas de `generateStaticParams`. Or la doc l'exige pour l'ISR à la demande (`node_modules/next/dist/docs/01-app/03-api-reference/04-functions/generate-static-params.md:57,292`).

**8. Piège pour le passage en statique : nuqs.** [V]
- Ces composants utilisent `useQueryState(s)` (donc `useSearchParams`) **sans `<Suspense>` local** :
  - `PresaleClient.tsx:28` ;
  - `ArtistArtworks.tsx:26` (fiche artiste) ;
  - `ArtistCategoryGrid.tsx:45` ;
  - `OthersPosts.tsx:18` ;
  - `BlogPagination.tsx:10`.
- Le seul `<Suspense>` au-dessus est celui du layout racine (`layout.tsx:128`). Au prérendu, **tout le contenu, en-tête et pied de page compris, sortirait vide du HTML**, sans aucune erreur de build.

**9. Robots et métadonnées.** [V]
- La doc dit : « Prerendered pages don't use streaming since metadata is resolved at build time » (`node_modules/next/dist/docs/01-app/01-getting-started/14-metadata-and-og-images.md:129`).
- Mais `next/dist/build/templates/app-page.js:353-357` signale un bug : `serveStreamingMetadata` vaudrait toujours `true` lors d'une revalidation. De plus, le cache ISR ne varie pas selon le User-Agent.
- La doc propose `htmlLimitedBots: /.*/` pour supprimer complètement le streaming des métadonnées (`generate-metadata.md:1232-1238`).
- Point de départ : `robots.ts` autorise GPTBot, ClaudeBot, Perplexity et les autres. En dynamique, chaque passage de robot est un rendu complet.

**10. Divers.** [V]
- `opengraph-image` est déjà statique (prérendu, HIT en prod).
- Les routes API sont déclenchées par des formulaires : coût négligeable.
- `next.config.ts:119` active `inlineCss: true`. `/contact` pèse 598 Ko non compressés, dont 180 Ko de CSS inline et 385 Ko de payload RSC. Cela compte pour le Fast Origin Transfer, pas beaucoup pour la Duration.
- `/api/revalidate` (`route.ts:33`) avec `all: true` purge tout le site à chaque sauvegarde du back-office. C'est compatible avec l'ISR.

---

### C. Recommandations (classées par rapport gain / risque / effort)

**1. Réglages Vercel (P0, aucun code, risque quasi nul).**
- **Activer Fluid compute** (Settings → Functions).
- **Mettre la région des fonctions dans celle de Neon** : `fra1` si Neon est en `aws-eu-central-1`. Cela réduit aussi la latence pour les visiteurs français.
- Gain attendu : coût divisé par 3 à 8, et durée par requête nettement plus courte. [H]
- Risque : l'état global serait partagé entre requêtes simultanées. Le singleton Prisma et l'index de slugs sont déjà conçus pour ça, et Zustand ne mute que côté client.
- Vérification : `x-vercel-id: cdg1::fra1::…`, puis Usage → lignes « Fluid Active CPU / Provisioned Memory ».

**2. `StickyFooterManager` sans `headers()` (P1, faible effort, corrige aussi le bug du constat 2).**
- Côté serveur : récupérer tous les footers actifs (une requête, via `unstable_cache` avec le tag `sticky-footer`, ajouté à `ALL_DATA_TAGS` dans `api/revalidate/route.ts`).
- Côté client : choisir le bon footer dans `StickyFooter` avec `usePathname()`.
- Fichiers : `StickyFooterManager.tsx`, `StickyFooter.tsx`, `stickyFooterActions.ts`, `api/revalidate/route.ts`.
- Vérification : le sticky footer « page spécifique » apparaît enfin sur `/team`, `/faq`, etc.

**3. Dédupliquer et paralléliser les requêtes (P1, faible risque).**
- Envelopper dans `cache()` de React : `getPostBySlug`, `getArtistBySlug`, `getKeyWorksByArtistId`, `getTranslatedPostSlug`.
- Mémoriser `getLanguageIdByCode` au niveau du module : fr et en ne changent pas.
- Lancer en `Promise.all` les traductions et les entités (ou utiliser un `include`).
- Pour `getPresaleArtworkBySlug`, réutiliser l'index de slugs au lieu de relire toute la table.
- Fichiers : `src/actions/seoPostActions.ts`, `artistActions.ts`, `presaleArtworkActions.ts`, `src/components/home/HomeHeroWrapper.tsx`, `src/app/blog/[id]/page.tsx`.
- Gain : 30 à 60 % de durée en moins sur les fiches, même si on reste en dynamique.

**4. Réduire le travail du proxy (P1, faible risque).**
- Matcher : exclure `api/`, `images/`, `fonts/`, `icons/`, `opengraph-image` et les fichiers à extension (en gardant `/blog/` avec un point, cf. `proxy.ts:189`).
- Utiliser l'objet matcher avec `missing: [{type:'header',key:'next-action'}]`.
- Passer le TTL de `slugIndex.ts:38` à 5 à 10 min. `MISS_REFRESH_MS` gère déjà les nouveaux contenus.
- Risque : un slug supprimé reste valide plus longtemps (la page renvoie alors un 308 ou un 404 elle-même).
- Vérification : la courbe d'invocations « Middleware » baisse dans Observability.

**5. Passer en ISR (P2, gain maximal sur le volume, risque moyen, 1 à 2 jours).** Toutes ces étapes sont nécessaires ensemble :
- a. **Layout racine minimal**, contenant seulement `<html>`, `<body>` et les polices, sans `headers()`. Créer deux groupes de routes :
  - `src/app/(site)/layout.tsx` : providers, Header, Footer, GTM, Umami, bandeaux ;
  - `src/app/(audit)/audit/layout.tsx` : le shell isolé.
  - Je déconseille plusieurs layouts racines : `global-not-found` est encore expérimental en 16.2 (`config-shared.js:257`), et `proxy.ts:110` réécrit vers `/_not-found`.
  - Le script de thème choisit `audit-theme` ou `theme` selon `location.pathname`.
  - `not-found.tsx` doit inclure lui-même Header et Footer.
  - Garder `x-audit-page` est inutile ; le `no-store` de `/audit` est déjà dans `next.config.ts:97-102`.
- b. `htmlLimitedBots: /.*/` dans `next.config.ts:12`, pour avoir des métadonnées bloquantes pour tous et ne plus dépendre du User-Agent dans le cache.
- c. `generateStaticParams` qui renvoie `[]` (ou les slugs) sur `artists/[slug]`, `artwork/[id]`, `blog/[id]`, `agence/artists/[slug]` et `artists/category/[slug]`, en retirant le `force-dynamic` de ce dernier.
- d. `<Suspense>` local avec un fallback équivalent autour des composants nuqs du constat 8, ou lecture de l'URL après le montage.
- e. `/blog` : ne plus lire `searchParams` côté serveur (rendre la page 1 en statique, la suite côté client), ou accepter que `/blog` reste dynamique.
- f. Déplacer les server actions déclenchées au montage (constat 6) dans le rendu serveur, en props. Pour `incrementPostViews`, utiliser `sendBeacon` vers une route légère, ou le supprimer si le compteur ne sert pas.
- g. Une fois le hook du back-office validé, passer `revalidate` de 300 à 3600 s ou plus.

Risques et points à surveiller pour l'étape 5 :
- **SEO et robots** : vérifier que `<title>` et la canonical sont avant `</head>` pour un User-Agent Googlebot et un User-Agent navigateur, sur une page en cache MISS puis HIT. Mesurer avec python `urllib` (cf. la note mémoire sur rtk).
- **i18n et thème** : rien ne change, ils sont résolus côté client (localStorage).
- **Audit privé** : vérifier qu'aucun traceur ne charge sur `/audit/*`.
- **Fraîcheur** : elle repose sur `/api/revalidate`.

Vérifications de l'étape 5 :
- `npm run build` affiche ○ ou ● avec « Revalidate » au lieu de ƒ.
- `curl -sI https://www.inrealart.com/team` renvoie `x-vercel-cache: HIT` ou `STALE`, avec un `cache-control` en `s-maxage`.
- Un prefetch RSC répond en HIT.

**6. Robots (P3, une fois l'ISR en place).**
- La plupart des passages de robots seront servis depuis le cache.
- Sinon : règle WAF ou limitation de débit sur les robots IA, à arbitrer avec la stratégie GEO.

**7. Taille du HTML (P3, pour le Fast Origin Transfer).**
- Évaluer `inlineCss: false` avec Lighthouse : 180 Ko de CSS sont recopiés dans chaque page.

---

### D. Contrôles à faire dans le dashboard Vercel (et Neon)

1. **Settings → Functions** : Fluid compute activé ou non, région des fonctions (iad1 vu en prod), taille mémoire (Standard 2 GB ou Performance), durée maximale.
2. **Usage → Functions**, ventilé par route : invocations, GB-h, durée p50 et p95 par chemin. Vérifier la présence de `_middleware` ou `proxy` et sa part, la part des requêtes RSC (`?_rsc`) et la part des POST de server actions.
3. **Observability → Edge Requests / Functions** filtrés par User-Agent ou « bot » : part de Googlebot, GPTBot, ClaudeBot, meta-externalagent, Amazonbot.
4. **Observability → Functions** : fréquence des démarrages à froid et erreurs ou timeouts Prisma.
5. **Neon** : région du projet, URL `-pooler` dans `DATABASE_URL`, délai d'autosuspend (réveil de la compute), nombre de connexions actives.
6. **Usage → Fast Origin Transfer** par route, pour identifier les pages lourdes.
7. Après chaque étape, comparer sur 48 h la courbe GB-h par jour, ou CPU et mémoire si Fluid est activé.
