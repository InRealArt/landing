import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { auditLinkIsValid } from '@/lib/audit/link'
import { resolveArtSalonSlug, resolveArtistCategorySlug, resolveArtistSlug, resolveArtworkParam, resolveBlogCategorySlug, resolveBlogPostSlug, resolveGameSlug, resolveUgcProfileSlug, type SlugResolution } from '@/lib/slugIndex'

// Map first URL segment → redirect target for unknown sub-paths
const SEGMENT_REDIRECTS: Record<string, string> = {
  artists: '/artists',
  blog: '/blog',
  artwork: '/presale',
  presale: '/presale',
  games: '/',
  'art-salon-simulator': '/simulators',
  'loa-simulator': '/simulators',
  'heritage-art-simulator': '/simulators',
  simulators: '/simulators',
  usecase: '/usecase',
  joinInRealArt: '/joinInRealArt',
  faq: '/faq',
  about: '/team',
  team: '/team',
  marketplace: '/presale',
  glossary: '/glossary',
  academy: '/blog',
  contact: '/contact',
  legal: '/legal',
  terms: '/terms',
  roadmap: '/',
  manifest: '/manifest',
  services: '/services',
}

// Pages retirées : /marketplace, /about, /academy, /roadmap, /usecase/fractionate et /usecase/lending
// sont redirigées en 308 par next.config.ts (redirects), avant ce proxy.
// /terms-nft est définitivement supprimée : 410 Gone.
const GONE_ROUTES = new Set(['/terms-nft'])

// Known valid static routes — these are never redirected
const KNOWN_STATIC_ROUTES = new Set([
  '/',
  '/artists',
  '/artists-studio',
  '/art-salon-simulator',
  '/blog',
  '/contact',
  '/faq',
  '/faq/translated',
  '/glossary',
  '/heritage-art-simulator',
  '/joinInRealArt',
  '/joinInRealArt/artists',
  '/joinInRealArt/galleries',
  '/legal',
  '/loa-simulator',
  '/manifest',
  '/media',
  '/media/production',
  '/presale',
  '/simulators',
  '/team',
  '/terms',
  '/usecase',
  '/usecase/companies',
  '/usecase/leasing',
  '/usecase/leasing/hotelPrestige',
  '/usecase/leasing/immobilier',
  '/usecase/capital/contact',
  '/services',
  '/agence',
  '/agence/artists',
  '/agence/brief',
  // Image de partage générée par src/app/opengraph-image.tsx
  '/opengraph-image',
])

// Known dynamic route prefixes with exactly one slug segment — always valid
const DYNAMIC_PREFIXES = new Set([
  '/artists/category/',
  '/artists/',
  '/blog/category/',
  '/blog/',
  '/artwork/',
  '/games/',
  '/art-salon-simulator/',
  '/agence/artists/',
])

/** Chemin inconnu : 308 vers la section qui le remplace, sinon vraie 404 */
function redirectToParentOrNotFound(request: NextRequest): NextResponse {
  const firstSegment = request.nextUrl.pathname.split('/').filter(Boolean)[0]
  const target = Object.hasOwn(SEGMENT_REDIRECTS, firstSegment) ? SEGMENT_REDIRECTS[firstSegment] : null
  return target ? redirectTo(request, target) : notFound(request)
}

function nextWithPathname(request: NextRequest): NextResponse {
  const response = NextResponse.next()
  response.headers.set('x-pathname', request.nextUrl.pathname)
  return response
}

function redirectTo(request: NextRequest, pathname: string): NextResponse {
  const url = request.nextUrl.clone()
  url.pathname = pathname // les paramètres (UTM…) sont conservés
  return NextResponse.redirect(url, { status: 308 })
}

/** Réécrit vers la page 404 de l'app : statut 404 décidé avant tout rendu, donc sans streaming en 200 */
function notFound(request: NextRequest): NextResponse {
  const url = request.nextUrl.clone()
  url.pathname = '/_not-found'
  return NextResponse.rewrite(url, { status: 404 })
}

/** 404 des pages d'audit : page neutre dédiée dans le shell isolé (x-audit-page), sans chrome ni traceur du site. */
function auditNotFound(request: NextRequest): NextResponse {
  const url = request.nextUrl.clone()
  url.pathname = '/audit/unavailable'
  url.search = ''
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-audit-page', '1')
  return NextResponse.rewrite(url, { status: 404, request: { headers: requestHeaders } })
}

// fallback : page qui remplace un slug inconnu ; null quand il n'y en a pas (vraie 404)
const SLUG_SECTIONS = {
  artwork: { resolve: resolveArtworkParam, fallback: '/presale' },
  artists: { resolve: resolveArtistSlug, fallback: '/artists' },
  'agence/artists': { resolve: resolveUgcProfileSlug, fallback: '/agence/artists' },
  'artists/category': { resolve: resolveArtistCategorySlug, fallback: '/artists' },
  blog: { resolve: resolveBlogPostSlug, fallback: null },
  'blog/category': { resolve: resolveBlogCategorySlug, fallback: null },
  'art-salon-simulator': { resolve: resolveArtSalonSlug, fallback: null },
  games: { resolve: resolveGameSlug, fallback: null },
} as const satisfies Record<string, { resolve: (slug: string) => Promise<SlugResolution>; fallback: string | null }>

/**
 * Fiches à slug (IRA-07) : vérifie l'existence avant le rendu, pour répondre un vrai 308 ou une
 * vraie 404 au lieu d'une page 200 (voir src/lib/slugIndex.ts). Index indisponible ou erreur : on laisse passer.
 */
async function checkSlugPage(request: NextRequest, pathname: string): Promise<NextResponse | null> {
  const match = pathname.match(/^\/(artwork|artists\/category|artists|agence\/artists|blog\/category|blog|art-salon-simulator|games)\/([^/]+)\/?$/)
  if (!match) return null
  const section = SLUG_SECTIONS[match[1] as keyof typeof SLUG_SECTIONS]
  let slug: string
  try {
    slug = decodeURIComponent(match[2])
  } catch {
    return null
  }

  try {
    const resolution = await section.resolve(slug)
    if (resolution.kind === 'redirect') return redirectTo(request, `/${match[1]}/${resolution.slug}`)
    if (resolution.kind === 'unknown') return section.fallback ? redirectTo(request, section.fallback) : notFound(request)
    return null
  } catch (error) {
    console.error('[proxy] slug index unavailable:', error)
    return null
  }
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Filet de sécurité : le matcher exclut déjà les Server Actions (en-tête next-action)
  if (request.method === 'POST' && request.headers.has('next-action')) {
    return nextWithPathname(request)
  }

  // Formulaire d'audit à lien privé : vraie 404 (identique) si le jeton est mal formé, inconnu, révoqué ou expiré,
  // décidée avant le rendu (sinon loading.tsx envoie un 200). Pas de redirection de slug.
  // En-tête x-audit-page : le layout racine coupe alors traceurs, cookies et bandeaux (le jeton est dans l'URL).
  if (pathname === '/audit' || pathname.startsWith('/audit/')) {
    const match = pathname.match(/^\/audit\/([^/]+)\/?$/)
    if (!match) return auditNotFound(request)
    try {
      if (!(await auditLinkIsValid(match[1]))) return auditNotFound(request)
    } catch {
      // Base indisponible : la page refait la même vérification
    }
    const requestHeaders = new Headers(request.headers)
    requestHeaders.set('x-audit-page', '1')
    const response = NextResponse.next({ request: { headers: requestHeaders } })
    response.headers.set('x-pathname', '/audit')
    return response
  }

  // Filet de sécurité (le matcher exclut déjà ces chemins) : internes Next.js, routes API, fichiers statiques
  // (sous /blog/, un point n'indique pas un fichier : Google connaît /blog/www.inrealart.com)
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/images') ||
    (pathname.includes('.') && !pathname.startsWith('/blog/'))
  ) {
    return nextWithPathname(request)
  }

  // Pages définitivement supprimées
  if (GONE_ROUTES.has(pathname.replace(/\/$/, ''))) {
    return new NextResponse('Gone', { status: 410, headers: { 'content-type': 'text/plain; charset=utf-8' } })
  }

  // Known static routes are always valid
  if (KNOWN_STATIC_ROUTES.has(pathname)) {
    return nextWithPathname(request)
  }

  const slugResponse = await checkSlugPage(request, pathname)
  if (slugResponse) return slugResponse

  // Known dynamic prefixes: allow any single slug segment
  for (const prefix of DYNAMIC_PREFIXES) {
    if (pathname.startsWith(prefix)) {
      const rest = pathname.slice(prefix.length).replace(/\/$/, '')
      // Allow one slug segment (no further slashes)
      if (rest.length > 0 && !rest.includes('/')) {
        return nextWithPathname(request)
      }
      // Deep unknown path under a known prefix
      return redirectToParentOrNotFound(request)
    }
  }

  // Completely unknown path
  return redirectToParentOrNotFound(request)
}

// Le proxy est facturé à chaque invocation (Vercel) : il ne tourne que sur les pages.
// Exclus : fichiers Next (_next/static, _next/image), routes API, /images, fichiers de métadonnées
// (favicon.ico, sitemap.xml, robots.txt, icon.svg, opengraph-image) et tout fichier public avec extension
// (fonts, icons, files, llms.txt…), sauf sous /blog/ où un point n'indique pas un fichier
// (Google connaît /blog/www.inrealart.com) : d'où la deuxième entrée.
// Server Actions exclues (en-tête next-action) : le proxy les laissait déjà passer sans rien décider.
// Les requêtes RSC et les prefetch restent couvertes : une navigation côté client vers un slug renommé
// ou inconnu doit recevoir le même 308/404 que la page HTML.
// /audit et /audit/:path* sont listés à part : le shell isolé (x-audit-page) ne doit jamais être sauté.
// Les valeurs doivent rester des constantes (analysées au build).
export const config = {
  matcher: [
    {
      source:
        '/((?!_next/static|_next/image|api/|images/|favicon\\.ico|sitemap\\.xml|robots\\.txt|icon\\.svg|opengraph-image|blog/|.*\\.[^/]+$).*)',
      missing: [{ type: 'header', key: 'next-action' }],
    },
    { source: '/blog/:path*', missing: [{ type: 'header', key: 'next-action' }] },
    { source: '/audit', missing: [{ type: 'header', key: 'next-action' }] },
    { source: '/audit/:path*', missing: [{ type: 'header', key: 'next-action' }] },
  ],
}
