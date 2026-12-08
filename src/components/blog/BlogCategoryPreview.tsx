import { getLanguageIdByCode, getPostsByCategorySlug } from '@/actions/seoPostActions'
import BlogCategoryPreviewClient from './BlogCategoryPreviewClient'

interface BlogCategoryPreviewProps {
  /** Slug(s) de la catégorie en base (ex: "interviews" ou ["interviews", "artists-interviews"]) */
  categorySlug: string | string[]
  /** Clé de traduction du titre affiché au-dessus des cards */
  titleKey: string
}

// Les deux langues d'interface sont chargées côté serveur : BlogCategoryPreviewClient
// choisit selon la langue courante, sans server action au montage ni au changement de langue.
export default async function BlogCategoryPreview({
  categorySlug,
  titleKey,
}: BlogCategoryPreviewProps) {
  const [frId, enId] = await Promise.all([getLanguageIdByCode('fr'), getLanguageIdByCode('en')])
  const [postsFr, postsEn] = await Promise.all([
    frId ? getPostsByCategorySlug(categorySlug, frId, 3).then(r => r.posts) : Promise.resolve([]),
    enId ? getPostsByCategorySlug(categorySlug, enId, 3).then(r => r.posts) : Promise.resolve([]),
  ])

  return (
    <BlogCategoryPreviewClient
      titleKey={titleKey}
      // Comme avant : sans article traduit dans la catégorie, on garde le contenu français
      postsByLang={{ fr: postsFr, en: postsEn.length > 0 ? postsEn : postsFr }}
    />
  )
}
