import { pianoBallad } from './pianoBallad'
import type { Arranger } from './types'

/** Register new styles here; the UI lists whatever this object contains. */
export const STYLES = {
  'piano-ballad': { label: 'Mellow piano ballad', arrange: pianoBallad },
} satisfies Record<string, { label: string; arrange: Arranger }>

export type StyleId = keyof typeof STYLES

/** A comfortable ballad tempo derived from the original one. */
export function suggestBpm(originalBpm: number): number {
  return Math.round(Math.min(88, Math.max(60, originalBpm * 0.68)))
}

export type { ArrangeOptions, Arrangement, NoteEvent } from './types'
