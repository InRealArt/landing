import { cache } from 'react'
import {
    getPresaleArtworkBySlug as getPresaleArtworkBySlugAction,
    getKeyWorksByArtistId as getKeyWorksByArtistIdAction,
} from '@/actions/presaleArtworkActions'

/**
 * Lectures d'œuvres mémorisées pour la durée d'une requête (React `cache()`) :
 * generateMetadata et la page partagent le même résultat.
 * À n'importer que depuis des composants serveur.
 */
export const getPresaleArtworkBySlug = cache(getPresaleArtworkBySlugAction)
export const getKeyWorksByArtistId = cache(getKeyWorksByArtistIdAction)
