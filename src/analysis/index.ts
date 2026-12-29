import type { Bar } from '../music/chart'
import { detectBeats } from './beats'
import { chordsToBars, detectChords } from './chords'
import { beatChroma } from './chroma'

/** Every analysis step expects mono audio at this rate. */
export const ANALYSIS_SAMPLE_RATE = 22050

export interface SongAnalysis {
  bpm: number
  bars: Bar[]
}

export function analyzeSong(signal: Float32Array, sampleRate = ANALYSIS_SAMPLE_RATE): SongAnalysis {
  const { bpm, times } = detectBeats(signal, sampleRate)
  const chords = detectChords(beatChroma(signal, sampleRate, times))
  return { bpm, bars: chordsToBars(chords) }
}
