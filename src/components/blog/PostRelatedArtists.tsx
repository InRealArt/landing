'use client'

import Link from 'next/link'
import Image from 'next/image'
import { useTranslation } from '@/hooks/useTranslation'
import type { ArtistData } from '@/actions/artistActions'
import { getImageUrl } from '@/lib/cloufare/r2/url'
import { getArtistDisplayName } from '@/utils/artistDisplayName'

interface Props {
  /** Artistes cités dans l'article, chargés par la page serveur */
  artists: ArtistData[]
}

export default function PostRelatedArtists({ artists }: Props) {
  const { language } = useTranslation()

  if (artists.length === 0) return null

  return (
    <section className="mt-12 pt-10 border-t border-borderColor">
      <div className="flex items-center gap-3 mb-6">
        <span className="block w-1 h-6 rounded-full bg-gold-accent flex-shrink-0" aria-hidden="true" />
        <h2 className="text-xl font-medium italic text-textColor">
          {language === 'fr' ? 'Artistes dans cet article' : 'Artists in this article'}
        </h2>
      </div>

      <div className="flex gap-5 overflow-x-auto pb-2" style={{ scrollbarWidth: 'none' }}>
        {artists.map(artist => {
          const displayName = getArtistDisplayName(artist)
          const tags = artist.mediumTags?.slice(0, 2).join(' · ') || artist.artworkStyle || ''
          return (
            <Link
              key={artist.id}
              href={`/artists/${artist.slug}`}
              className="group flex-shrink-0 flex flex-col items-center text-center w-36"
            >
              <div className="relative w-36 h-36 rounded-xl overflow-hidden ring-2 ring-transparent
                transition-all duration-300
                group-hover:ring-gold-accent group-hover:shadow-[0_0_20px_rgba(184,156,114,0.3)]
                group-hover:scale-[1.03]">
                <Image
                  src={getImageUrl(artist.imageUrl) ?? artist.imageUrl}
                  alt={displayName}
                  fill
                  sizes="144px"
                  className="object-cover object-top"
                  quality={85}
                />
              </div>
              <p className="mt-2 text-sm font-semibold text-textColor leading-tight group-hover:text-gold-accent transition-colors duration-200">
                {displayName}
              </p>
              {tags && (
                <p className="text-xs text-grayText mt-0.5 leading-tight">{tags}</p>
              )}
            </Link>
          )
        })}
      </div>
    </section>
  )
}
