'use client'

import { useState } from 'react'
import { useIsClient } from '@/hooks/useIsClient'
import { getRandomSimulatorImage } from '@/utils/randomSimulatorImage'

/**
 * Image de simulateur tirée au hasard une seule fois, affichée après le montage.
 * Affichée dès le rendu serveur, elle différerait du client (erreur d'hydratation).
 * Vaut `null` tant que le composant n'est pas monté.
 */
export function useRandomSimulatorImage(): string | null {
    const isClient = useIsClient()
    const [src] = useState(getRandomSimulatorImage)

    return isClient ? src : null
}
