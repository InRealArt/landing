import { cache } from 'react'
import {
    getPostBySlug as getPostBySlugAction,
    getTranslatedPostSlug as getTranslatedPostSlugAction,
} from '@/actions/seoPostActions'

/**
 * Lectures d'articles mémorisées pour la durée d'une requête (React `cache()`) :
 * generateMetadata et la page partagent le même résultat au lieu de refaire les requêtes SQL.
 *
 * Les server actions d'origine restent dans src/actions/seoPostActions.ts (un fichier 'use server'
 * n'exporte que des fonctions async) : les composants client continuent de les appeler directement.
 * À n'importer que depuis des composants serveur.
 */
export const getPostBySlug = cache(getPostBySlugAction)
export const getTranslatedPostSlug = cache(getTranslatedPostSlugAction)
