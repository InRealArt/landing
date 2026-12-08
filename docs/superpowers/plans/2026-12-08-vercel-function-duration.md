# Réduction de la Function Duration Vercel : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
> **Projet :** exécution pas à pas. S'arrêter après chaque tâche, cocher ✅ dans ce fichier, dire à l'utilisateur quoi tester et quand commiter. Ne rien commiter sans demande explicite.

**Objectif :** diviser fortement la ligne « Function Duration » de la facture Vercel (12,65 $ sur 4 semaines, 70 GB-h, 821 k invocations) sans dégrader le SEO, la fraîcheur du contenu ni l'isolement de `/audit`.

**Architecture :** on avance en 4 paliers, du moins risqué au plus rentable :
1. réglages Vercel et Neon, sans code ;
2. alléger le proxy et les requêtes SQL, en restant en rendu dynamique ;
3. retirer toute lecture de `headers()` du layout racine et corriger le sticky footer ;
4. passer les pages en ISR (paliers `revalidate` déjà déclarés, revalidation à la demande déjà branchée sur le back-office).

**Stack :** Next.js 16.2 (App Router, `src/proxy.ts`), React 19.2 `cache()`, Prisma 7 + Neon, nuqs, Vercel.

**Spec :** `docs/audit/2026-12-08-vercel-function-duration-audit.md` (audit Opus du 08/12/2026). Lire aussi `docs/CACHE_REVALIDATION.md`.

## Contraintes globales

- Ne jamais commiter sur `main`. Travailler sur une branche `perf/vercel-function-duration`, que l'utilisateur crée ou valide (Tâche 0).
- Il n'y a pas de suite de tests. Après chaque tâche, vérifier avec `npx tsc --noEmit`, `npm run lint` et `npm run build`, plus les contrôles HTTP indiqués.
- Mesurer le HTML servi avec python `urllib` ou `rtk proxy curl`, et non `curl | grep` (faussé par rtk).
- Toute nouvelle page doit figurer dans `KNOWN_STATIC_ROUTES` ou `DYNAMIC_PREFIXES` de `src/proxy.ts`.
- `/audit/*` : aucun traceur, aucun bandeau, `no-store`, pas de log de jeton.
- Vérifier les deux thèmes et le mobile (375 px) dès qu'un layout change.
- Commentaires en français, commits conventionnels (`perf(scope): …`, `fix(scope): …`).

## Points de vigilance pour la revue

1. Le HTML d'une page ISR servi à Googlebot doit contenir `<title>`, la canonical et les hreflang **avant `</head>`**, en MISS comme en HIT (Tâche 6).
2. Les composants nuqs doivent avoir un `<Suspense>` local, sinon le HTML prérendu sort vide sans erreur de build (Tâche 6).
3. Un sticky footer expiré (`endValidityDate` passée) ne doit pas s'afficher depuis une page en cache : il faut filtrer la date côté client (Tâche 3).
4. Un slug inconnu doit toujours renvoyer 308 ou 404, et pas 200, après le resserrement du matcher et le passage en ISR (Tâches 2 et 6).
5. Le shell `/audit` ne doit charger ni GTM, ni Umami, ni header, ni footer, ni bandeaux une fois le layout découpé (Tâche 6).

---

### Tâche 0 : réglages Vercel et Neon (action utilisateur, sans code)

Gain attendu : le plus fort et le moins risqué. Le tarif de 0,18 $/GB-h et le `x-vercel-id: cdg1::iad1` indiquent un Fluid compute désactivé et des fonctions à Washington.

- [ ] **Étape 1 :** Neon → Project settings : noter la région de la base et vérifier que `DATABASE_URL` (Vercel, Production) pointe vers l'hôte `-pooler`. Noter le délai d'autosuspend.
  → 08/12 : Neon en **eu-west-2 (Londres)**, `DATABASE_URL` sur l'hôte `-pooler` ✅. Région Vercel cible : **`lhr1`** (et non `fra1`).
- [ ] **Étape 2 :** Vercel → Settings → Functions : activer **Fluid compute**, régler **Function Region** sur la région de Neon (`fra1` si Neon est en `aws-eu-central-1`) et la mémoire sur Standard.
- [x] **Étape 3 :** redéployer, puis vérifier avec `rtk proxy curl -sI https://www.inrealart.com/contact | rtk proxy grep -i x-vercel-id`. Résultat attendu : `cdg1::fra1::…` (ou la région choisie). ✅ (08/12 10:00 : `cdg1::lhr1` ; temps total prod une fois chaud : fiche artiste 0,8 s au lieu de 1,5–1,9 s, article 0,85 s au lieu de 1,3–1,5 s, œuvre 0,85 s, /presale 1,5–2 s)
- [ ] **Étape 4 :** noter dans ce fichier les GB-h par jour des 3 jours précédents. Ils servent de base de comparaison pour les tâches suivantes.
- [ ] **Étape 5 :** l'utilisateur crée la branche `perf/vercel-function-duration` ou donne son accord pour la créer.

### Tâche 1 : dédupliquer et paralléliser les requêtes SQL

**Fichiers :**
- Modifier : `src/actions/seoPostActions.ts` (`getLanguageIdByCode` :161, `getPostBySlug` :176, `getTranslatedPostSlug` :349)
- Modifier : `src/actions/artistActions.ts` (`getArtistBySlug` :334)
- Modifier : `src/actions/presaleArtworkActions.ts` (`getPresaleArtworkBySlug` :270, `getKeyWorksByArtistId` :492)
- Modifier : `src/components/home/HomeHeroWrapper.tsx`, `src/app/blog/[id]/page.tsx`

**Interfaces :**
- Produit : des signatures publiques inchangées. Les pages et les métadonnées appellent les mêmes fonctions, désormais mémorisées par requête.

- [x] ✅ **Étape 1 :** dans chaque fichier, renommer la fonction exportée en `…Uncached` (non exportée) et exporter `export const getPostBySlug = cache(getPostBySlugUncached)`, avec `cache` importé de `react`. Faire de même pour `getTranslatedPostSlug`, `getArtistBySlug`, `getKeyWorksByArtistId` et `getPresaleArtworkBySlug`.
  ⚠️ Un fichier `'use server'` n'accepte que des exports de fonctions async. Si `tsc` ou le build refuse `export const … = cache(…)`, déplacer les lectures dans `src/lib/queries/<domaine>.ts` (sans `'use server'`) et faire réexporter le fichier d'actions.
- [x] ✅ **Étape 2 :** `getLanguageIdByCode` : cache de module `Map<string, number>` (les codes fr et en ne changent pas), sans mettre `null` en cache.
- [x] ✅ **Étape 3 :** passer en `Promise.all` les requêtes indépendantes, celles que l'audit B.5 signale comme séquentielles : `seoPostActions.ts:179,184` et `:354,357,366`, `artistActions.ts:337,408`, `presaleArtworkActions.ts:143,177` et `:278,307`. Dans `HomeHeroWrapper.tsx`, inclure la langue dans le `Promise.all`.
- [x] ✅ **Étape 4 :** `getPresaleArtworkBySlug` : remplacer la lecture de toute la table (`:274`) par `resolveArtworkParam` de `src/lib/slugIndex.ts` pour obtenir l'id, puis `findUnique`. La règle « la plus ancienne gagne » est déjà dans l'index.
- [x] ✅ **Étape 5 :** lancer `npx tsc --noEmit && npm run lint && npm run build`. Résultat attendu : 0 erreur.
- [x] **Étape 6 :** avec `npm run dev`, ouvrir un article FR, sa version EN, une fiche artiste, une œuvre au slug avec doublon et l'accueil. Le contenu et les `<title>` doivent être identiques à ceux de la prod. ✅ (08/12 : statuts, titres, canonical et hreflang identiques à la prod en UA Googlebot ; Chrome : pages OK, pas d'erreur console, bascule FR↔EN de l'article OK)
- [ ] **Étape 7 :** commit `perf(actions): dédupliquer et paralléliser les requêtes des fiches` (sur demande).

### Tâche 2 : alléger le proxy

**Fichiers :**
- Modifier : `src/proxy.ts:229-238` (config) et `:190-197`
- Modifier : `src/lib/slugIndex.ts:38`

- [x] ✅ **Étape 1 :** remplacer `config.matcher` par la forme objet. Exclure `_next/static`, `_next/image`, `api/`, `images/`, `favicon.ico`, `sitemap.xml`, `robots.txt`, `opengraph-image` et tout dernier segment avec extension, **sauf sous `/blog/`**. Ajouter `missing: [{ type: 'header', key: 'next-action' }]`. Garder `/audit/:path*` couvert.
- [x] ✅ **Étape 2 :** dans `slugIndex.ts`, passer `TTL_MS` à `10 * 60_000`. Garder `MISS_REFRESH_MS` à 10 s, ce qui couvre les contenus tout juste publiés.
- [x] **Étape 3 :** `npm run build`, puis `npm start`, et vérifier : ✅ (08/12 : statuts identiques à la prod sur 19 URL ; plus de passage par le proxy sur images, llms.txt, icon.svg, opengraph-image, /api ; Chrome : navigation client et server actions en 200)
  - `/artists/slug-inexistant` → 308 vers `/artists` ;
  - `/blog/www.inrealart.com` → toujours traité par le proxy ;
  - `/terms-nft` → 410 ;
  - `/audit/abc` → 404 ;
  - `/images/home/hero/bg.webp` et `/llms.txt` → 200, sans en-tête `x-pathname` (preuve que le proxy n'a pas tourné) ;
  - une server action (formulaire newsletter) fonctionne.
- [ ] **Étape 4 :** commit `perf(proxy): restreindre le matcher et allonger le TTL de l'index de slugs` (sur demande).

### Tâche 3 : sticky footer sans `headers()` (corrige aussi le bug du pathname)

Bug actuel : `x-pathname` est posé sur la réponse, donc `headers().get('x-pathname')` vaut toujours `null`. Les footers « page spécifique » ne s'affichent jamais.

**Fichiers :**
- Créer : `src/utils/stickyFooter.ts`
- Modifier : `src/actions/stickyFooterActions.ts`, `src/components/common/StickyFooterManager.tsx`, `src/components/common/StickyFooter.tsx`, `src/app/api/revalidate/route.ts:8`

**Interfaces :**
- Produit : `getPageKeyFromPathname(pathname: string): string | undefined`, qui reprend la table actuelle de `StickyFooterManager.tsx`.
- Produit : `selectStickyFooter(footers: StickyFooterData[], pageKey: string | undefined, now: Date): StickyFooterData | null`. Règles : on ignore ceux dont `endValidityDate` est passée ; le footer global (`activeOnAllPages`) à l'id le plus grand est prioritaire ; à défaut, le footer spécifique contenant `pageKey` à l'id le plus grand.
- Produit : `getActiveStickyFooters(): Promise<StickyFooterData[]>`, qui renvoie tous les footers non expirés à la date du rendu, mis en cache avec `unstable_cache` et le tag `'sticky-footer'` (revalidate 300).

- [x] ✅ **Étape 1 :** créer `src/utils/stickyFooter.ts` avec les deux fonctions pures.
- [x] ✅ **Étape 2 :** ajouter `getActiveStickyFooters` dans `stickyFooterActions.ts` (une seule requête `findMany`).
- [x] ✅ **Étape 3 :** `StickyFooterManager` (serveur) n'importe plus `next/headers`. Il appelle `getActiveStickyFooters()` et passe la liste à un client `StickyFooter` qui fait `selectStickyFooter(footers, getPageKeyFromPathname(usePathname()), new Date())`. Les clés `localStorage` de fermeture ne changent pas.
- [x] ✅ **Étape 4 :** `ALL_DATA_TAGS = ['team', 'sticky-footer']`.
- [x] ✅ **Étape 5 :** vérifier `rtk proxy grep -rn "next/headers" src/components/common`. Résultat attendu : rien.
- [x] **Étape 6 :** en dev, avec un footer spécifique `team` en base (le créer en back-office ou en prendre un existant), vérifier qu'il apparaît sur `/team`, pas sur `/contact`, et qu'il disparaît si sa date de validité est dépassée. ✅ (08/12 : seul le footer global 31 est actif en base → affiché sur /, /team, /contact, article, fiche artiste et en navigation client ; fermeture mémorisée après rechargement ; mobile 375 OK ; règles « page spécifique » et expiration vérifiées par un test de selectStickyFooter, faute de footer spécifique en base)
- [ ] **Étape 7 :** `tsc`, lint, build. Commit `fix(sticky-footer): sélection côté client, plus de headers() dans le layout` (sur demande).

### Tâche 4 : server actions appelées au montage → props serveur

**Fichiers :**
- Modifier : `src/components/blog/PostDetail.tsx:31-49`, `PostRelatedArtists`, `OthersPosts`, `FeaturedPost`, `BlogCategories`, `BlogCategoryPreviewClient`, `BlogCategoryPageClient`
- Modifier : `src/components/artists/ArtistRelatedPosts`, `ArtistCategoriesSlider`
- Modifier : les pages serveur parentes de ces composants (`src/app/blog/**`, `src/app/artists/[slug]/page.tsx`)
- Créer : `src/app/api/post-view/route.ts`

- [x] ✅ **Étape 1 :** pour chaque composant listé, déplacer l'appel du `useEffect` vers la page serveur parente (en `Promise.all` avec ses autres lectures) et passer le résultat en props. Supprimer le `useEffect` et l'état de chargement devenus inutiles.
- [x] ✅ **Étape 2 :** `incrementPostViews` : remplacer la server action par `navigator.sendBeacon('/api/post-view', JSON.stringify({ postId }))`. La route `POST` valide `{ postId: number }` avec Zod et fait un `update … increment`. Pas de reCAPTCHA : c'est un compteur sans enjeu. Si le compteur n'est affiché nulle part, demander à l'utilisateur s'il faut le supprimer.
- [x] **Étape 3 :** en dev, onglet Réseau sur un article et sur une fiche artiste : **aucun POST de server action** au chargement, sauf `/api/post-view`. Contenus liés identiques. ✅ (08/12 : 0 POST de server action au chargement sur article, fiche artiste, /blog, /blog/category/interviews, /media, en FR et EN ; 1 seul beacon post-view (intercepté, pas d'écriture) ; /api/post-view répond 400 sur corps invalide ; contenus liés affichés)
- [ ] **Étape 4 :** `tsc`, lint, build. Commit `perf(blog,artists): charger les contenus liés côté serveur` (sur demande).

### Tâche 5 : point de mesure (sans code)

- [ ] **Étape 1 :** déployer les tâches 1 à 4 (preview, puis prod sur accord de l'utilisateur).
- [ ] **Étape 2 :** après 48 h, comparer les GB-h par jour (ou Active CPU si Fluid est activé) et les invocations avec les chiffres de la Tâche 0. Noter le résultat ici.
- [ ] **Étape 3 :** décider avec l'utilisateur s'il faut aller jusqu'à la Tâche 6 (ISR). C'est le plus gros gain sur le volume, mais aussi le plus de risque.

### Tâche 6 : passage en ISR

**Fichiers :**
- Modifier : `src/app/layout.tsx` (devient un layout minimal)
- Créer : `src/app/(site)/layout.tsx` et y déplacer toutes les routes publiques (`git mv src/app/<route> src/app/(site)/<route>`, ainsi que `page.tsx`, `loading.tsx` et `not-found.tsx`)
- Créer : `src/app/audit/layout.tsx` (shell isolé actuellement dans `layout.tsx:72-88`)
- Modifier : `next.config.ts:12`, `src/proxy.ts` (retirer `x-audit-page`)
- Modifier : `src/app/(site)/{artists/[slug],artwork/[id],blog/[id],agence/artists/[slug],artists/category/[slug]}/page.tsx`, `src/app/(site)/blog/page.tsx`
- Modifier : `PresaleClient.tsx:28`, `ArtistArtworks.tsx:26`, `ArtistCategoryGrid.tsx:45`, `OthersPosts.tsx:18`, `BlogPagination.tsx:10`

- [ ] **Étape 1 : découpe des layouts.** Le layout racine contient `<html>`, `<body>`, les polices et un seul script de thème inline. Ce script lit `audit-theme` (sombre par défaut) si `location.pathname` commence par `/audit`, sinon `theme` (clair par défaut). Pas de `headers()`, pas de `<Suspense>` global.
  - `(site)/layout.tsx` reprend tout le reste de `layout.tsx:90-145`, dans le même ordre (providers, Header, Footer, GTM, Umami, bandeaux, StickyFooterManager).
  - `audit/layout.tsx` ne rend que `children`.
  - `not-found.tsx` à la racine doit afficher Header et Footer lui-même, ou rester sobre : le choisir et le noter.
- [ ] **Étape 2 :** `htmlLimitedBots: /.*/` dans `next.config.ts`, pour avoir des métadonnées bloquantes pour tous et un cache indépendant du User-Agent. Mettre à jour le commentaire au-dessus.
- [ ] **Étape 3 :** `export async function generateStaticParams() { return [] }` sur les 5 routes `[slug]` et `[id]`. Retirer `export const dynamic = 'force-dynamic'` de `artists/category/[slug]`.
- [ ] **Étape 4 :** `<Suspense fallback={…}>` local autour de chacun des 5 composants nuqs. Le fallback reprend le rendu sans filtre, pour que le HTML prérendu garde le contenu.
- [ ] **Étape 5 :** `/blog` : ne plus lire `searchParams` côté serveur. La page 1 est rendue côté serveur, la pagination et les filtres passent par nuqs côté client. Si c'est trop lourd, garder `/blog` dynamique et le noter.
- [ ] **Étape 6 :** `npm run build`. Résultat attendu : ● ou ○ avec `Revalidate 5m` pour `/`, `/team`, `/artists`, `/presale`, `/faq`, `/agence` et les routes à slug, et ƒ seulement pour `/audit/[token]`, les API (et `/blog` si l'étape 5 est reportée). Corriger toute route restée en ƒ (chercher `cookies()`, `headers()`, `searchParams`, `noStore`).
- [ ] **Étape 7 :** `npm start`, et vérifier :
  - l'en-tête `cache-control` d'une page contient `s-maxage` ;
  - le HTML de `/blog/<slug>` et `/artists/<slug>` avec un User-Agent Googlebot **et** un User-Agent Chrome contient `<title>`, `rel="canonical"` et `hreflang` avant `</head>` ;
  - `/audit/<jeton de test>` : pas de `googletagmanager` ni d'`umami` dans le HTML, `cache-control: no-store` ;
  - un slug inconnu renvoie 308 ou 404 ;
  - FR/EN et thèmes clair et sombre sont corrects à 375 px et en desktop.
- [ ] **Étape 8 :** preview Vercel, puis `x-vercel-cache: MISS` au premier appel et `HIT` au deuxième sur `/team`. Modifier une bio en back-office : elle doit être visible en moins de 5 min (via `/api/revalidate`).
- [ ] **Étape 9 :** mettre à jour `docs/CACHE_REVALIDATION.md` (les pages sont maintenant en ISR, `htmlLimitedBots`, tag `sticky-footer`) et la section « Root layout » de `CLAUDE.md`.
- [ ] **Étape 10 :** commit `perf(app): passer les pages publiques en ISR` (sur demande). Mise en prod sur accord, puis nouvelle mesure de 48 h comme en Tâche 5.

### Tâche 7 (optionnelle) : finitions

- [ ] **Étape 1 :** une fois la Tâche 6 stable une semaine, passer `revalidate` de 300 à 3600 dans les pages. La revalidation à la demande du back-office garantit la fraîcheur.
- [ ] **Étape 2 :** évaluer `experimental.inlineCss: false` avec `npm run lighthouse`. Garder l'option seulement si le LCP et le Speed Index ne se dégradent pas. C'est un gain sur le Fast Origin Transfer.
- [ ] **Étape 3 :** si Observability montre encore une forte part de robots IA, proposer une règle de WAF ou une limitation de débit, à arbitrer avec la stratégie GEO.
