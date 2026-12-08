import { cache } from 'react'
import { getArtistBySlug as getArtistBySlugAction } from '@/actions/artistActions'

/**
 * Fiche artiste mémorisée pour la durée d'une requête (React `cache()`) :
 * generateMetadata et la page partagent le même résultat.
 * À n'importer que depuis des composants serveur.
 */
export const getArtistBySlug = cache(getArtistBySlugAction)
