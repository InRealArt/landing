'use client'

import { useTranslation } from '@/hooks/useTranslation'
import { SeoPost } from '@/types/seoPost'
import PostsGrid from './PostsGrid'

interface BlogCategoryPreviewClientProps {
  /** Clé de traduction du titre affiché au-dessus des cards */
  titleKey: string
  /** Articles des deux langues d'interface, chargés par le composant serveur parent */
  postsByLang: Record<'fr' | 'en', SeoPost[]>
}

// Le parent serveur fournit les deux langues : on affiche celle de l'interface, sans appel client.
export default function BlogCategoryPreviewClient({
  titleKey,
  postsByLang,
}: BlogCategoryPreviewClientProps) {
  const { language, t } = useTranslation()
  const posts = postsByLang[language]

  return (
    <section className="mb-16 md:mb-24 lg:mb-32">
      <div className="flex items-baseline gap-4 mb-8 md:mb-10">
        <h2
          className="serif text-2xl sm:text-3xl font-bold whitespace-nowrap"
          style={{ color: 'var(--text)' }}
        >
          {t(titleKey)}
        </h2>
        <div className="h-px flex-grow" style={{ background: 'var(--border-light)' }} />
      </div>

      <PostsGrid
        posts={posts}
        showPagination={false}
        showViewAllCta={true}
      />
    </section>
  )
}
