'use client'

import { useSyncExternalStore } from 'react'

const subscribe = () => () => {}

/** `false` au rendu serveur et pendant l'hydratation, `true` ensuite. */
export function useIsClient(): boolean {
    return useSyncExternalStore(subscribe, () => true, () => false)
}
