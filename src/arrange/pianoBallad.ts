import { BEATS_PER_BAR } from '../music/chart'
import { sameChord, transposeChord } from '../music/chord'
import type { Arranger, Instrument, NoteEvent } from './types'
import { bassPitchClass, noteAbove, voiceChord } from './voicing'

/** Which chord tone the right hand plays on each eighth note. */
const ARPEGGIO = [0, 1, 2, 1, 3, 2, 1, 2]
const INTRO_BARS = 4

/** Small deterministic random source, so the same chart always renders the same track. */
function createRandom(seed: number): () => number {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 2 ** 32
  }
}

/** Slow, sparse accompaniment: rolling piano, long bass notes, soft pad and brushed drums. */
export const pianoBallad: Arranger = (bars, options) => {
  const beat = 60 / options.bpm
  const random = createRandom(7)
  const notes: NoteEvent[] = []
  const play = (
    instrument: Instrument,
    midi: number,
    startBeat: number,
    beats: number,
    velocity: number,
  ) => {
    // A few milliseconds of looseness keeps the performance from sounding mechanical.
    const start = Math.max(0, startBeat * beat + (random() - 0.5) * 0.014)
    const touch = 1 + (random() - 0.5) * 0.14
    notes.push({ instrument, midi, start, duration: beats * beat, velocity: velocity * touch })
  }

  let position = 0
  if (options.countIn) {
    for (let i = 0; i < BEATS_PER_BAR; i++) play('rim', 0, i, 0, i === 0 ? 0.7 : 0.5)
    position = BEATS_PER_BAR
  }

  // Let the piano open alone when the song is long enough to have an intro.
  const introBars = bars.length >= INTRO_BARS * 3 ? INTRO_BARS : 0
  let voicing: number[] | null = null

  bars.forEach((bar, barIndex) => {
    const isLast = barIndex === bars.length - 1
    const fullBand = barIndex >= introBars
    const barStart = position

    bar.forEach((span, spanIndex) => {
      if (span.chord) {
        const chord = transposeChord(span.chord, options.transpose)
        voicing = voiceChord(chord, voicing)
        const root = noteAbove(bassPitchClass(chord), 36)

        if (isLast && spanIndex === bar.length - 1) {
          // Final chord: a slow roll that rings out.
          ;[root, ...voicing].forEach((midi, i) =>
            play('piano', midi, position + i * 0.12, span.beats, 0.5),
          )
        } else {
          play('piano', root, position, span.beats, 0.5)
          if (span.beats > 2) play('piano', root + 12, position + 2, span.beats - 2, 0.32)
          for (let step = 0; step < span.beats * 2; step++) {
            const tone = ARPEGGIO[step % ARPEGGIO.length]!
            const octave = Math.floor(tone / voicing.length) * 12
            const midi = voicing[tone % voicing.length]! + octave
            const at = step / 2
            play('piano', midi, position + at, span.beats - at, step % 2 === 0 ? 0.42 : 0.33)
          }
        }

        if (options.bass && fullBand) {
          const low = noteAbove(bassPitchClass(chord), 28)
          play('bass', low, position, span.beats * 0.95, 0.6)
        }
        if (options.pad && !sameChord(span.chord, bar[spanIndex - 1]?.chord ?? null)) {
          for (const midi of voicing) play('pad', midi, position, span.beats, fullBand ? 0.4 : 0.25)
        }
      }
      position += span.beats
    })

    if (options.drums && fullBand && !isLast) {
      play('kick', 0, barStart, 0, 0.5)
      play('rim', 0, barStart + 2, 0, 0.3)
      for (let step = 0; step < BEATS_PER_BAR * 2; step++) {
        play('shaker', 0, barStart + step / 2, 0, step % 2 === 0 ? 0.16 : 0.26)
      }
    }
  })

  return { notes, duration: position * beat }
}
