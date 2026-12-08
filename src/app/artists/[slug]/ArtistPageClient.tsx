'use client'

import { useMemo } from 'react'
import ArtistProfileHero from '@/components/artists/ArtistProfileHero'
import ArtistArtworks from '@/components/artists/ArtistArtworks'
import ArtistInfoSection from '@/components/artists/ArtistInfoSection'
import ArtistBiography from '@/components/artists/ArtistBiography'
import ArtistRelatedPosts from '@/components/artists/ArtistRelatedPosts'
import ArtistPageSkeleton from '@/components/artists/ArtistPageSkeleton'
import ArtistSubNav from '@/components/artists/ArtistSubNav'
import { useTranslation } from '@/hooks/useTranslation'
import { Lang } from '@/types/types'
import { ArtistData } from '@/actions/artistActions'
import { PresaleArtworkData } from '@/actions/presaleArtworkActions'
import type { SeoPost } from '@/types/seoPost'
import { transformPresaleArtworkToArtwork } from '@/utils/transformers'
import { getArtistDisplayName } from '@/utils/artistDisplayName'

export interface ArtistPageClientProps {
  slug: string
  initialArtist: ArtistData
  initialArtworks: PresaleArtworkData[]
  interviewUrl?: string | null
  artitudeUrl?: string | null
  /** Articles qui citent l'artiste (deux langues d'interface), chargés par la page serveur */
  relatedPostsByLang: Record<'fr' | 'en', SeoPost[]>
}

export default function ArtistPageClient({ slug: _slug, initialArtist, initialArtworks, interviewUrl, artitudeUrl, relatedPostsByLang }: ArtistPageClientProps) {
  const { language, t } = useTranslation()

  // Transform initialArtist to the format expected by components (StoreArtistData-like)
  const artist = useMemo(() => {
    if (!initialArtist) return null

    // Handle translations
    // initialArtist from action has translations object
    const translations = initialArtist.translations || {}
    
    // NOTE: The translation fallback order is critical here.
    // 1. Try to find a translation for the current language in the `translations` object.
    // 2. If not found, fallback to the value directly on the `initialArtist` object (which comes from LandingArtist table).
    // 3. If that is also empty, fallback to empty string.
    const getTranslated = (field: keyof typeof translations, fallback: string | null | undefined) => {
        const fieldTrans = translations[field] as Record<string, string> | undefined;
        
        if (fieldTrans && fieldTrans[language]) {
             return fieldTrans[language];
        }
        
        return fallback || '';
    }

    return {
        ...initialArtist,
        name: getArtistDisplayName(initialArtist), // Nom d'usage (IRA-13)
        photo: initialArtist.imageUrl, // Map imageUrl to photo
        secondaryImageUrl: initialArtist.secondaryImageUrl || '',
        ugcSlug: initialArtist.ugcSlug ?? null,
        role: getTranslated('artworkStyle', initialArtist.artworkStyle) || 'Artiste',
        intro: getTranslated('intro', initialArtist.intro),
        description: getTranslated('description', initialArtist.description),
        quoteFromInRealArt: getTranslated('quoteFromInRealArt', initialArtist.quoteFromInRealArt),
        biographyHeader1: getTranslated('biographyHeader1', initialArtist.biographyHeader1),
        biographyText1: getTranslated('biographyText1', initialArtist.biographyText1),
        biographyHeader2: getTranslated('biographyHeader2', initialArtist.biographyHeader2),
        biographyText2: getTranslated('biographyText2', initialArtist.biographyText2),
        biographyHeader3: getTranslated('biographyHeader3', initialArtist.biographyHeader3),
        biographyText3: getTranslated('biographyText3', initialArtist.biographyText3),
        biographyHeader4: getTranslated('biographyHeader4', initialArtist.biographyHeader4),
        biographyText4: getTranslated('biographyText4', initialArtist.biographyText4),
    }
  }, [initialArtist, language])

  // Optimisation : useMemo pour la fonction de formatage
  const formattedArtworks = useMemo(() => {
      return initialArtworks.map(transformPresaleArtworkToArtwork).map(artwork => ({
        id: artwork.id,
        name: artwork.name[language as Lang] || artwork.name.FR || Object.values(artwork.name)[0] || t('common.noTitle'),
        price: artwork.price,
        image: { src: artwork.image || '' },
        isSold: artwork.isSold || false
      }))
  }, [initialArtworks, language, t])

  if (!artist) {
      return <ArtistPageSkeleton />
  }

  return (
      <>
        <ArtistProfileHero artist={artist} />

        {/* Sous-menu fixe de navigation — position:fixed, ne réserve plus de place dans le flux.
            Le spacer ci-dessous compense la hauteur du sous-menu (≈56px) pour éviter que
            la première section de contenu soit masquée par le sous-menu dès son apparition. */}
        <ArtistSubNav
          hasArtworks={formattedArtworks.length > 0}
          hasExhibitions={!!(artist.biographyHeader1 || artist.biographyText1)}
          hasInterview={!!interviewUrl}
        />

        {/* Section d'informations de l'artiste */}
        <ArtistInfoSection artist={artist} interviewUrl={interviewUrl} artitudeUrl={artitudeUrl} />

        <section className="relative max-w-90 xl:max-w-screen-xl m-auto">
          {formattedArtworks.length > 0 && (
            <ArtistArtworks artistName={artist.pseudo?.trim() || artist.name}artworks={formattedArtworks} />
          )}
        </section>

        {/* Section biographie de l'artiste */}
        <ArtistBiography artist={artist} />

        <ArtistRelatedPosts displayName={artist.name} postsByLang={relatedPostsByLang} />
      </>
  )
}
