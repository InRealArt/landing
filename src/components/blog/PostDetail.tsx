'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import Button from '@/components/common/Button'
import { BlogBreadcrumb } from '@/components/common/Breadcrumb'
import { useTranslation } from '@/hooks/useTranslation'
import type { SeoPost } from '@/types/seoPost'
import type { ArtistData } from '@/actions/artistActions'
import FirebaseImage from '@/components/common/FirebaseImage'
import PostRelatedArtists from '@/components/blog/PostRelatedArtists'
import { transformPostHtml } from '@/utils/htmlTransformers'
import './style.css'

/** Contenu affiché pour une langue d'interface, entièrement chargé par la page serveur */
export interface PostDetailContent {
  post: SeoPost
  relatedPosts: SeoPost[]
  relatedArtists: ArtistData[]
}

interface PostDetailProps {
  /** Id de l'article rendu côté serveur : c'est lui qui compte la vue (comme avant) */
  viewedPostId: number
  /**
   * Contenu par langue d'interface (store Zustand, connue seulement après hydratation) :
   * la page serveur charge les deux langues, le changement de langue ne déclenche plus d'appel.
   */
  contentByLang: Record<'fr' | 'en', PostDetailContent>
}

export default function PostDetail({ viewedPostId, contentByLang }: PostDetailProps) {
  const { language, t } = useTranslation()
  const viewCountedRef = useRef<number | null>(null)

  // Compteur de vues (consulté dans le back-office) : une vue par affichage de l'article.
  // Le ref évite le double envoi du StrictMode en dev (effet joué deux fois, refs conservés).
  useEffect(() => {
    if (viewCountedRef.current === viewedPostId) return
    viewCountedRef.current = viewedPostId

    const body = JSON.stringify({ postId: viewedPostId })
    // sendBeacon : pas de server action, requête non bloquante qui survit à la navigation
    if (!navigator.sendBeacon?.('/api/post-view', body)) {
      fetch('/api/post-view', { method: 'POST', body, keepalive: true }).catch(() => {})
    }
  }, [viewedPostId])

  const formatDate = (date: Date) => {
    return new Intl.DateTimeFormat(language === 'fr' ? 'fr-FR' : 'en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      // Fuseau fixe : le serveur (UTC) et le navigateur doivent produire la même date, sinon erreur d'hydratation React #418
      timeZone: 'Europe/Paris',
    }).format(new Date(date))
  }

  const { post: displayPost, relatedPosts, relatedArtists } = contentByLang[language]
  const htmlContent = transformPostHtml(displayPost.generatedArticleHtml || displayPost.content)

  return (
    <>
      {displayPost.jsonLd && (
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: displayPost.jsonLd }}
        />
      )}

      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              {
                "@type": "ListItem",
                "position": 1,
                "name": "Accueil",
                "item": process.env.NEXT_PUBLIC_SITE_URL || 'https://www.inrealart.com'
              },
              {
                "@type": "ListItem",
                "position": 2,
                "name": "Blog",
                "item": `${process.env.NEXT_PUBLIC_SITE_URL || 'https://www.inrealart.com'}/blog`
              },
              {
                "@type": "ListItem",
                "position": 3,
                "name": displayPost.title
              }
            ]
          })
        }}
      />

      <div className="pb-32 min-h-screen bg-[var(--canvas-bg)]">
        <div className="max-w-3xl mx-auto px-10">
          <BlogBreadcrumb postTitle={displayPost.title} className="mb-12 pt-10" />

          <div
            data-anim="post-content"
            id="blog-content-container"
            // eslint-disable-next-line react/no-danger
            dangerouslySetInnerHTML={{ __html: htmlContent }}
          />

          <div className="mt-16 pt-8 border-t border-[var(--border-light)]">
            <Button
              text={t('blog.backToBlog')}
              additionalClassName="bg-purpleColor"
              link="/blog"
            />
          </div>

          <PostRelatedArtists artists={relatedArtists} />
        </div>

        {relatedPosts.length > 0 && (
          <div className="mt-24 border-t border-[var(--border-light)]">
            <div className="px-10 py-20 max-w-screen-2xl mx-auto">
              <span className="section-number mb-12 block">{t('blog.relatedPosts')}</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {relatedPosts.map((relatedPost) => (
                  <Link
                    key={relatedPost.id}
                    href={`/blog/${relatedPost.slug}`}
                    data-anim="post-related-card"
                    className="group flex flex-col bg-[var(--canvas-bg)] border border-[var(--border-light)] overflow-hidden hover:bg-[var(--soft-gray)] transition-all duration-500 h-full"
                  >
                    <div className="relative aspect-video overflow-hidden shrink-0">
                      {relatedPost.mainImageUrl ? (
                        <FirebaseImage
                          src={relatedPost.mainImageUrl}
                          alt={relatedPost.mainImageAlt || relatedPost.title}
                          className="w-full h-full"
                          imgClassName="absolute inset-0 w-full h-full object-cover grayscale transition-all duration-700 ease-out group-hover:grayscale-0 group-hover:scale-[1.05]"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-[var(--soft-gray)]">
                          <span className="text-xs uppercase tracking-[0.3em] text-[var(--gray-text)]">{t('blog.noImage')}</span>
                        </div>
                      )}
                      <div className="absolute top-4 left-4">
                        <span className="text-xs uppercase tracking-[0.2em] text-[var(--canvas-bg)] bg-[var(--ink-black)] px-3 py-1">
                          {relatedPost.category.name}
                        </span>
                      </div>
                    </div>
                    <div className="p-8 flex flex-col flex-grow">
                      <h3 className="serif text-xl leading-snug text-[var(--ink-black)] line-clamp-2 mb-4 group-hover:text-[var(--gold-accent)] transition-colors duration-300 flex-grow">
                        {relatedPost.title}
                      </h3>
                      {relatedPost.excerpt && (
                        <p className="text-sm text-[var(--gray-text)] line-clamp-2 leading-relaxed mb-6">
                          {relatedPost.excerpt}
                        </p>
                      )}
                      <div className="mt-auto pt-4 border-t border-[var(--border-light)] text-xs uppercase tracking-[0.25em] text-[var(--gray-text)] flex justify-between items-center">
                        <span>{formatDate(relatedPost.createdAt)}</span>
                        {relatedPost.estimatedReadTime && (
                          <span>{relatedPost.estimatedReadTime} {t('blog.readTime.minutes')}</span>
                        )}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  )
}
