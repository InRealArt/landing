import { Metadata } from 'next'
import { generateStaticMetadata, generateBlogJsonLd } from '@/utils/metadata'
import BlogPageClient from './BlogPageClient'
import NewsletterInline from '@/components/common/NewsletterInline'
import BlogFAQ from '@/components/blog/BlogFAQ'
import {
  getFeaturedPost,
  getLanguageIdByCode,
  getCategoriesWithTranslations,
  getPublishedPostsPaginated,
} from '@/actions/seoPostActions'

export const revalidate = 300 // filet de sécurité : 5 min max (IRA-22), en plus de /api/revalidate

export const metadata: Metadata = generateStaticMetadata({
  title: 'Le Blog InRealArt — Art, Culture & Patrimoine en Mouvement',
  description: "Tendances, interviews, analyses curatoriales et conseils pratiques. Le blog qui explore l'art vivant et ses enjeux contemporains.",
  keywords: ['blog art', 'tendances artistiques', "interviews d'artistes", 'curation', "marché de l'art"],
  canonical: 'https://www.inrealart.com/blog',
})

export default async function BlogPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>
}) {
  const resolvedSearchParams = await searchParams
  const rawPage = parseInt(resolvedSearchParams.page ?? '1', 10)
  const initialPage = isNaN(rawPage) || rawPage < 1 ? 1 : rawPage

  // Les deux langues d'interface sont chargées ici (la langue choisie n'est connue que côté client) :
  // plus aucune server action au montage, le changement de langue est instantané.
  const [frId, enId] = await Promise.all([getLanguageIdByCode('fr'), getLanguageIdByCode('en')])
  const emptyPage = { posts: [], total: 0, totalPages: 0 }

  const [categoriesFr, categoriesEn, featuredFr, featuredEn, paginatedFr, paginatedEn] = await Promise.all([
    getCategoriesWithTranslations('fr'),
    getCategoriesWithTranslations('en'),
    frId ? getFeaturedPost(frId) : Promise.resolve(null),
    enId ? getFeaturedPost(enId) : Promise.resolve(null),
    frId ? getPublishedPostsPaginated(frId, initialPage, 6, true) : Promise.resolve(emptyPage),
    enId ? getPublishedPostsPaginated(enId, initialPage, 6, true) : Promise.resolve(emptyPage),
  ])

  const jsonLd = generateBlogJsonLd()

  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: jsonLd }}
      />
      <BlogPageClient
        featuredPostByLang={{ fr: featuredFr, en: featuredEn }}
        categoriesByLang={{ fr: categoriesFr, en: categoriesEn }}
        initialPostsByLang={{
          fr: { posts: paginatedFr.posts, totalPages: paginatedFr.totalPages },
          en: { posts: paginatedEn.posts, totalPages: paginatedEn.totalPages },
        }}
        initialPage={initialPage}
      />
      <BlogFAQ />
      <NewsletterInline />
    </>
  )
}
