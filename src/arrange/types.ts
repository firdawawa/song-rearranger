import type { Bar } from '../music/chart'

export type Instrument = 'piano' | 'bass' | 'pad' | 'kick' | 'rim' | 'shaker'

export interface NoteEvent {
  instrument: Instrument
  /** MIDI pitch; ignored by drums. */
  midi: number
  /** Seconds from the start of the track. */
  start: number
  /** Seconds the note is held; ignored by drums. */
  duration: number
  /** Loudness from 0 to 1. */
  velocity: number
}

export interface ArrangeOptions {
  bpm: number
  /** Semitones to move the whole song up or down. */
  transpose: number
  bass: boolean
  pad: boolean
  drums: boolean
  /** One bar of clicks so the singer knows when to come in. */
  countIn: boolean
}

export interface Arrangement {
  notes: NoteEvent[]
  /** Musical length in seconds, before the final notes ring out. */
  duration: number
}

export type Arranger = (bars: Bar[], options: ArrangeOptions) => Arrangement
