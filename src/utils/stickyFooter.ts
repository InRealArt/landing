import type { StickyFooterData } from '@/actions/stickyFooterActions'

/**
 * Convertit le pathname en clé LandingPage pour la correspondance avec la base de données
 * (colonne specificPages des sticky footers).
 *
 * Les pages dynamiques (/blog/[id], /artists/[id], etc.) retournent undefined :
 * seuls les sticky footers avec activeOnAllPages=true leur seront affichés.
 */
export function getPageKeyFromPathname(pathname: string): string | undefined {
  const pathMapping: Record<string, string> = {
    '/': 'root',
    '/artists': 'artists',
    '/marketplace': 'marketplace',
    '/usecase': 'usecase',
    '/usecase/leasing': 'usecaseLeasing',
    '/usecase/companies': 'usecaseCompanies',
    '/roadmap': 'roadmap',
    '/presale': 'presale',
    '/team': 'team',
    '/loa-simulator': 'loa_simulator',
    '/heritage-art-simulator': 'heritage_art_simulator',
    '/art-salon-simulator/artbasel-paris': 'art_salon_simulator_artbasel_paris',
    '/art-salon-simulator/artgeneve': 'art_salon_simulator_artgeneve',
    '/joinInRealArt': 'joinInRealArt',
    '/joinInRealArt/artists': 'joinInRealArt_artists',
    '/joinInRealArt/galleries': 'joinInRealArt_galleries',
    '/faq': 'faq',
    '/faq/translated': 'faq_translated',
    '/glossary': 'glossary',
    '/contact': 'contact',
    '/terms': 'terms',
    '/legal': 'legal',
  }


  return Object.hasOwn(pathMapping, pathname) ? pathMapping[pathname] : undefined
}

/** Footer encore valide à la date donnée (pas de date de fin = valide sans limite) */
function isStillValid(footer: StickyFooterData, now: Date): boolean {
  return !footer.endValidityDate || new Date(footer.endValidityDate).getTime() >= now.getTime()
}

/** Le footer à l'id le plus grand (le plus récent), ou null */
function latest(footers: StickyFooterData[]): StickyFooterData | null {
  return footers.reduce<StickyFooterData | null>((best, f) => (!best || f.id > best.id ? f : best), null)
}

/**
 * Choisit le sticky footer à afficher pour une page :
 * - on ignore ceux dont endValidityDate est passée ;
 * - le footer global (activeOnAllPages) à l'id le plus grand est prioritaire ;
 * - à défaut, le footer spécifique (activeOnSpecificPages) contenant pageKey, à l'id le plus grand.
 */
export function selectStickyFooter(
  footers: StickyFooterData[],
  pageKey: string | undefined,
  now: Date,
): StickyFooterData | null {
  const valid = footers.filter(f => isStillValid(f, now))
  const global = latest(valid.filter(f => f.activeOnAllPages))
  if (global) return global
  if (!pageKey) return null
  return latest(valid.filter(f => f.activeOnSpecificPages && f.specificPages.includes(pageKey)))
}
