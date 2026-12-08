import { prisma } from '@/lib/prisma'
import { toSlug } from '@/utils/slug'
import { generateUgcSlug } from '@/utils/ugcSlug'
import { salons } from '@/utils/artSalonCalculations'
import { games, isGameOpen } from '@/data/games'

/**
 * Index des slugs publics, lu par src/proxy.ts avant le rendu (IRA-07).
 *
 * Pourquoi dans le proxy : les pages sont streamées (Suspense du layout racine, loading.tsx),
 * donc un notFound()/permanentRedirect() dans la page arrive après l'envoi du statut 200 et
 * devient une « soft 404 » (200 + <meta refresh>). Le proxy, lui, répond avant tout rendu.
 *
 * Les règles reproduisent celles des pages :
 * - œuvres : toutes les PresaleArtwork, slug = toSlug(name), la plus ancienne gagne en cas de doublon
 *   (getPresaleArtworkBySlug) ;
 * - artistes : LandingArtist avec artistsPage = true (getArtistBySlug) ;
 * - profils agence : LandingUgcArtistProfile par id (dernier segment), slug canonique = generateUgcSlug ;
 * - catégories d'artistes : nom de ArtistCategory, insensible à la casse (getArtistCategoryBySlug) ;
 * - articles : SeoPost publiés en français ou en anglais (getPostBySlug) ;
 * - catégories de blog : url de SeoCategory (getCategoryBySlug) ;
 * - salons et jeux : listes statiques, hors index (salons, games).
 *
 * Résilience : l'index périmé est servi pendant son rechargement ; un rechargement est borné à 2 s ;
 * après un échec, on ne réessaie pas avant 10 s. Sans index, le proxy laisse passer (les pages gèrent).
 */
interface SlugIndex {
  artworkSlugs: Set<string>
  artworkSlugById: Map<number, string>
  /** slug → id de l'œuvre servie (la plus ancienne en cas de doublon de nom) */
  artworkIdBySlug: Map<string, number>
  artistSlugs: Set<string>
  ugcSlugById: Map<number, string>
  categoryNames: Set<string>
  postSlugs: Set<string>
  blogCategorySlugs: Set<string>
  loadedAt: number
}

/** 10 min : les contenus tout juste publiés sont couverts par MISS_REFRESH_MS */
const TTL_MS = 10 * 60_000
/** Un slug absent de l'index déclenche un rechargement s'il date de plus de 10 s (œuvre tout juste publiée) */
const MISS_REFRESH_MS = 10_000
const LOAD_TIMEOUT_MS = 2_000
const FAILURE_BACKOFF_MS = 10_000

let index: SlugIndex | null = null
let loading: Promise<SlugIndex> | null = null
let lastFailureAt = 0

async function load(): Promise<SlugIndex> {
  const [artworks, artists, ugcProfiles, categories, posts, blogCategories] = await Promise.all([
    prisma.presaleArtwork.findMany({ select: { id: true, name: true }, orderBy: { id: 'asc' } }),
    prisma.landingArtist.findMany({ where: { artistsPage: true }, select: { slug: true } }),
    prisma.landingUgcArtistProfile.findMany({ select: { id: true, pseudo: true, name: true, surname: true } }),
    prisma.artistCategory.findMany({ select: { name: true } }),
    prisma.seoPost.findMany({
      where: { status: 'PUBLISHED', language: { code: { in: ['fr', 'en'] } } },
      select: { slug: true },
    }),
    prisma.seoCategory.findMany({ where: { url: { not: null } }, select: { url: true } }),
  ])

  const artworkSlugs = new Set<string>()
  const artworkSlugById = new Map<number, string>()
  const artworkIdBySlug = new Map<string, number>()
  for (const artwork of artworks) {
    const slug = toSlug(artwork.name)
    if (!slug) continue
    artworkSlugs.add(slug)
    artworkSlugById.set(artwork.id, slug)
    // Parcours par id croissant : le premier id rencontré (la plus ancienne) garde le slug
    if (!artworkIdBySlug.has(slug)) artworkIdBySlug.set(slug, artwork.id)
  }

  return {
    artworkSlugs,
    artworkSlugById,
    artworkIdBySlug,
    artistSlugs: new Set(artists.map(a => a.slug)),
    ugcSlugById: new Map(ugcProfiles.map(p => [p.id, generateUgcSlug(p)])),
    categoryNames: new Set(categories.map(c => c.name.toLowerCase())),
    postSlugs: new Set(posts.map(p => p.slug)),
    blogCategorySlugs: new Set(blogCategories.flatMap(c => (c.url ? [c.url] : []))),
    loadedAt: Date.now(),
  }
}

function startLoad(): Promise<SlugIndex> {
  loading ??= Promise.race([
    load(),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('slug index load timeout')), LOAD_TIMEOUT_MS)),
  ])
    .then(fresh => (index = fresh))
    .catch(error => {
      lastFailureAt = Date.now()
      throw error
    })
    .finally(() => { loading = null })
  return loading
}

/** Index d'au plus `maxAgeMs` ; si un index plus ancien existe, il est servi pendant le rechargement */
async function getIndex(maxAgeMs: number): Promise<SlugIndex | null> {
  const now = Date.now()
  if (index && now - index.loadedAt < maxAgeMs) return index
  if (now - lastFailureAt < FAILURE_BACKOFF_MS) return index
  if (index) {
    startLoad().catch(() => {}) // stale-while-revalidate
    return index
  }
  return startLoad()
}

/**
 * Cherche dans l'index. Si absent et index de plus de 10 s : un rechargement attendu, puis nouvelle lecture.
 * `null` = index indisponible (le proxy laisse alors passer).
 */
async function lookup<T>(read: (i: SlugIndex) => T | undefined): Promise<T | undefined | null> {
  const current = await getIndex(TTL_MS)
  if (!current) return null
  const found = read(current)
  if (found !== undefined || Date.now() - current.loadedAt < MISS_REFRESH_MS) return found
  if (Date.now() - lastFailureAt < FAILURE_BACKOFF_MS) return found
  try {
    return read(await startLoad())
  } catch {
    return found
  }
}

export type SlugResolution = { kind: 'ok' } | { kind: 'redirect'; slug: string } | { kind: 'unknown' } | { kind: 'unavailable' }

export async function resolveArtworkParam(param: string): Promise<SlugResolution> {
  const exists = await lookup(i => (i.artworkSlugs.has(param) ? true : undefined))
  if (exists === null) return { kind: 'unavailable' }
  if (exists) return { kind: 'ok' }
  if (/^\d+$/.test(param)) {
    const slug = await lookup(i => i.artworkSlugById.get(Number(param)))
    if (slug) return { kind: 'redirect', slug }
  }
  return { kind: 'unknown' }
}

/**
 * Id de l'œuvre qui répond à ce slug (la plus ancienne en cas de doublon), lu dans l'index.
 * `null` si le slug est absent de l'index ou si l'index est indisponible : l'appelant se replie alors sur la base.
 */
export async function resolveArtworkIdBySlug(slug: string): Promise<number | null> {
  const id = await lookup(i => i.artworkIdBySlug.get(slug))
  return id ?? null
}

export async function resolveArtistSlug(slug: string): Promise<SlugResolution> {
  const exists = await lookup(i => (i.artistSlugs.has(slug) ? true : undefined))
  if (exists === null) return { kind: 'unavailable' }
  return exists ? { kind: 'ok' } : { kind: 'unknown' }
}

/** Profil agence : « <nom>-<id> » ; toute autre graphie du même id redirige vers le slug canonique */
export async function resolveUgcProfileSlug(slug: string): Promise<SlugResolution> {
  const idPart = slug.split('-').pop() ?? ''
  if (!/^\d+$/.test(idPart)) return { kind: 'unknown' }
  const canonical = await lookup(i => i.ugcSlugById.get(Number(idPart)))
  if (canonical === null) return { kind: 'unavailable' }
  if (!canonical) return { kind: 'unknown' }
  return canonical === slug ? { kind: 'ok' } : { kind: 'redirect', slug: canonical }
}

export async function resolveArtistCategorySlug(slug: string): Promise<SlugResolution> {
  const exists = await lookup(i => (i.categoryNames.has(slug.toLowerCase()) ? true : undefined))
  if (exists === null) return { kind: 'unavailable' }
  return exists ? { kind: 'ok' } : { kind: 'unknown' }
}

export async function resolveBlogPostSlug(slug: string): Promise<SlugResolution> {
  const exists = await lookup(i => (i.postSlugs.has(slug) ? true : undefined))
  if (exists === null) return { kind: 'unavailable' }
  return exists ? { kind: 'ok' } : { kind: 'unknown' }
}

export async function resolveBlogCategorySlug(slug: string): Promise<SlugResolution> {
  const exists = await lookup(i => (i.blogCategorySlugs.has(slug) ? true : undefined))
  if (exists === null) return { kind: 'unavailable' }
  return exists ? { kind: 'ok' } : { kind: 'unknown' }
}

export async function resolveArtSalonSlug(slug: string): Promise<SlugResolution> {
  return Object.hasOwn(salons, slug) ? { kind: 'ok' } : { kind: 'unknown' }
}

/** Un jeu inactif ou terminé n'a plus de page : même réponse qu'un jeu inconnu */
export async function resolveGameSlug(slug: string): Promise<SlugResolution> {
  const game = games.find(g => g.slug === slug)
  return game && isGameOpen(game) ? { kind: 'ok' } : { kind: 'unknown' }
}
