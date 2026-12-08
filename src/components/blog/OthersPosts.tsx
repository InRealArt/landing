'use client'

import { useEffect, useState } from 'react'
import { useQueryState, parseAsInteger } from 'nuqs'
import { useTranslation } from '@/hooks/useTranslation'
import { SeoPost } from '@/types/seoPost'
import { getPublishedPostsPaginated, getLanguageIdByCode } from '@/actions/seoPostActions'
import PostsGrid from './PostsGrid'

/** Une page d'articles et le nombre total de pages */
export interface PostsPage {
  posts: SeoPost[]
  totalPages: number
}

interface Props {
  /** Page demandée dans l'URL, chargée côté serveur dans les deux langues d'interface */
  initialPostsByLang: Record<'fr' | 'en', PostsPage>
  initialPage: number
}

interface FetchedPage {
  key: string
  data?: PostsPage
  error?: boolean
}

export default function OthersPosts({ initialPostsByLang, initialPage }: Props) {
  const { language, t } = useTranslation()
  const [page] = useQueryState('page', parseAsInteger.withDefault(1))

  // La page initiale (dans les deux langues) vient du serveur : aucun appel au montage.
  // Seule la pagination (action de l'utilisateur) passe encore par une server action.
  const isInitialPage = page === initialPage
  const requestKey = `${language}:${page}`
  const [fetched, setFetched] = useState<FetchedPage | null>(null)

  useEffect(() => {
    if (isInitialPage) return

    let cancelled = false

    const fetchPage = async () => {
      try {
        const langId = await getLanguageIdByCode(language)
        if (!langId) throw new Error(`Langue inconnue : ${language}`)

        const result = await getPublishedPostsPaginated(langId, page, 6, true)
        if (!cancelled) {
          setFetched({ key: requestKey, data: { posts: result.posts, totalPages: result.totalPages } })
        }
      } catch {
        if (!cancelled) setFetched({ key: requestKey, error: true })
      }
    }

    fetchPage()

    return () => {
      cancelled = true
    }
  }, [isInitialPage, language, page, requestKey])

  const fetchedCurrent = fetched?.key === requestKey ? fetched : null
  const isLoading = !isInitialPage && !fetchedCurrent
  const fetchError = !isInitialPage && fetchedCurrent?.error ? t('blog.noPosts') : null
  // Pendant un chargement ou après une erreur, on garde la dernière page affichée
  const shown: PostsPage = isInitialPage
    ? initialPostsByLang[language]
    : fetchedCurrent?.data ?? fetched?.data ?? initialPostsByLang[language]

  return (
    <section className="max-w-screen-2xl mx-auto px-10 py-16">
      {/* Section header */}
      <div className="mb-12 border-b border-[var(--border-light)] pb-12">
        <span className="section-number">{t('blog.othersPosts')}</span>
      </div>

      <PostsGrid
        posts={shown.posts}
        totalPages={shown.totalPages}
        isLoading={isLoading}
        fetchError={fetchError}
        showPagination={true}
        showViewAllCta={false}
      />
    </section>
  )
}
