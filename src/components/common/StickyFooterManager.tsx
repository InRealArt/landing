import StickyFooter from './StickyFooter'
import { getActiveStickyFooters } from '@/actions/stickyFooterActions'

/**
 * Server Component — récupère (en cache, tag 'sticky-footer') tous les sticky footers non expirés
 * et les passe au Client Component StickyFooter, qui choisit celui de la page courante
 * via usePathname(). Plus de lecture de headers() : le pathname n'est connu que côté client.
 *
 * Aucun appel réseau côté client. Aucun useEffect de fetch.
 */
export default async function StickyFooterManager() {
  const footers = await getActiveStickyFooters()

  if (!footers.length) return null

  return <StickyFooter footers={footers} />
}
