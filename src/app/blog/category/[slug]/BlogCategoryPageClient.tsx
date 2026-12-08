'use client'

import Link from 'next/link'
import FirebaseImage from '@/components/common/FirebaseImage'
import { useTranslation } from '@/hooks/useTranslation'
import { SeoPost } from '@/types/seoPost'
import { generateCollectionJsonLd, generateBreadcrumbJsonLd } from '@/utils/metadata'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface CategoryData {
  id: number
  name: string
  color: string | null
  url: string | null
}

interface CategoryContent {
  posts: SeoPost[]
  category: CategoryData
}

interface Props {
  /** Articles et catégorie traduite dans les deux langues d'interface, chargés côté serveur */
  contentByLang: Record<'fr' | 'en', CategoryContent>
}

const BASE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? 'https://www.inrealart.com'

// ---------------------------------------------------------------------------
// Component
//
// Rendering strategy:
//   - The server provides the content of both languages (French first paint).
//   - Switching language only picks the other version: no client-side fetch.
// ---------------------------------------------------------------------------

export default function BlogCategoryPageClient({ contentByLang }: Props) {
  const { language, t } = useTranslation()
  const { posts, category } = contentByLang[language]

  // JSON-LD is derived entirely from our own typed data — no user HTML involved.
  const collectionLd = generateCollectionJsonLd(
    `${category.name} - Blog InRealArt`,
    `Articles de la catégorie ${category.name}`,
    posts.map((post) => ({
      name: post.title,
      url: `${BASE_URL}/blog/${post.slug}`,
    }))
  )

  const breadcrumbLd = generateBreadcrumbJsonLd([
    { name: 'Accueil', url: BASE_URL },
    { name: 'Blog', url: `${BASE_URL}/blog` },
    { name: category.name },
  ])

  return (
    <>
      {/* eslint-disable-next-line react/no-danger */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: collectionLd }}
      />
      {/* eslint-disable-next-line react/no-danger */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: breadcrumbLd }}
      />

      <main className="min-h-screen pt-headerSize text-[var(--text)] bg-[var(--canvas-bg)]">
        <div className="max-w-screen-2xl m-auto px-10 py-16">
          {/* Category header */}
          <div className="mb-12 border-b border-border-light pb-12">
            <span className="section-number">Blog</span>
            <h1 className="text-6xl md:text-8xl serif text-ink-black mb-6"><span className="italic text-gold-accent">{category.name}</span></h1>
            {(category as { description?: string }).description && (
              <p className="text-sm uppercase tracking-[0.3em] text-gray-400 max-w-2xl leading-relaxed">
                {(category as { description?: string }).description}
              </p>
            )}
          </div>

          {/* Post grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {posts.length === 0 ? (
              <p className="col-span-full text-grayText bg-[var(--canvas-bg)] p-8">
                {t('blog.noPosts')}
              </p>
            ) : (
              posts.map((post) => (
                <Link
                  key={post.id}
                  href={`/blog/${post.slug}`}
                  className="group flex flex-col bg-[var(--canvas-bg)] border border-border-light hover:bg-[var(--soft-gray)] transition-all duration-500 overflow-hidden h-full"
                >
                  {/* Image — Top */}
                  <div className="w-full h-[480px] relative overflow-hidden shrink-0">
                    {post.mainImageUrl ? (
                      <FirebaseImage
                        src={post.mainImageUrl}
                        alt={post.mainImageAlt ?? post.title}
                        className="w-full h-full"
                        imgClassName="absolute inset-0 w-full h-full object-cover grayscale transition-all duration-700 group-hover:grayscale-0 group-hover:scale-[1.05]"
                      />
                    ) : (
                      <div className="w-full h-full bg-[var(--soft-gray)]" />
                    )}
                  </div>

                  {/* Content — Bottom */}
                  <div className="p-8 flex flex-col flex-grow">
                    <div className="flex items-center gap-3 mb-4">
                      <span className="h-px w-6 bg-gold-accent" />
                      <p className="text-xs uppercase text-gold-accent font-bold tracking-[0.2em]">
                        {post.category.name}
                      </p>
                    </div>

                    <h2 className="serif text-xl md:text-2xl font-medium leading-tight mb-4 text-[var(--ink-black)] group-hover:text-gold-accent transition-colors duration-300 line-clamp-2 flex-grow">
                      {post.title}
                    </h2>

                    <p className="text-sm text-[var(--gray-text)] leading-relaxed line-clamp-3 mb-8">
                      {post.excerpt ?? post.metaDescription}
                    </p>

                    <div className="mt-auto pt-4">
                      <span className="inline-block border-b border-[var(--ink-black)] text-xs uppercase tracking-[0.3em] font-semibold text-[var(--ink-black)] transition-all duration-500 group-hover:text-gold-accent group-hover:border-gold-accent">
                        {t('blog.readTime.minutes') ? t('blog.readMore') : 'Lire la suite'}
                      </span>
                    </div>
                  </div>
                </Link>
              ))
            )}
          </div>

          <div className="mt-12">
            <Link
              href="/blog"
              className="inline-block text-[0.7rem] uppercase tracking-[0.15em] font-semibold text-[var(--ink-black)] border-b border-[var(--ink-black)] hover:text-[#b89c72] hover:border-[#b89c72] transition-colors duration-300"
            >
              ← {t('blog.backToBlog')}
            </Link>
          </div>
        </div>
      </main>
    </>
  )
}
