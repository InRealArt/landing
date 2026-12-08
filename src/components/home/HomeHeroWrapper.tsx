import { getLanguageIdByCode } from '@/actions/seoPostActions'
import { getFeaturedArtist } from '@/actions/getFeaturedArtist'
import { getFeaturedArtwork } from '@/actions/getFeaturedArtwork'
import { getFeaturedExhibition } from '@/actions/getFeaturedExhibition'
import { getFeaturedPostByLanguage } from '@/actions/getFeaturedPost'
import HomeHero from './HomeHero'

export default async function HomeHeroWrapper() {
  // La langue (cache de module) n'est plus attendue avant les autres lectures :
  // seul l'article mis en avant en dépend, il s'enchaîne dans le même Promise.all
  const [featuredArtist, featuredArtwork, featuredExhibition, featuredPost] = await Promise.all([
    getFeaturedArtist(),
    getFeaturedArtwork(),
    getFeaturedExhibition(),
    getLanguageIdByCode('fr').then(languageId => getFeaturedPostByLanguage(languageId ?? 1)),
  ])

  return (
    <HomeHero
      featuredArtist={featuredArtist}
      featuredArtwork={featuredArtwork}
      featuredExhibition={featuredExhibition}
      featuredPost={featuredPost}
    />
  )
}
