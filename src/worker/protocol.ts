import type { SongAnalysis } from '../analysis'
import type { ArrangeOptions, StyleId } from '../arrange'
import type { Bar } from '../music/chart'

/** Each job maps to its input and output. */
export interface Jobs {
  analyze: { input: { signal: Float32Array }; output: SongAnalysis }
  render: { input: { bars: Bar[]; style: StyleId; options: ArrangeOptions }; output: ArrayBuffer }
}

export type JobName = keyof Jobs

export type Request = { [K in JobName]: { id: number; job: K; input: Jobs[K]['input'] } }[JobName]

export type Response =
  | { id: number; ok: true; output: Jobs[JobName]['output'] }
  | { id: number; ok: false; error: string }
