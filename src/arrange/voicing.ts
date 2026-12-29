import { mod12, QUALITY_INTERVALS, type Chord } from '../music/chord'

/** Range for the right hand: warm middle register, below most lead vocals. */
const LOW = 55
const HIGH = 74

/** Lowest MIDI note at or above `floor` with the given pitch class. */
export const noteAbove = (pitchClass: number, floor: number): number =>
  floor + mod12(pitchClass - floor)

/** Pitch class the left hand and bass should play. */
export const bassPitchClass = (chord: Chord): number => chord.bass ?? chord.root

/**
 * Chooses the inversion that moves the least from the previous chord,
 * which is what makes the accompaniment sound smooth rather than jumpy.
 */
export function voiceChord(chord: Chord, previous: number[] | null): number[] {
  const pitchClasses = [
    ...new Set(QUALITY_INTERVALS[chord.quality].map((interval) => mod12(chord.root + interval))),
  ]
  // The bass already plays the root, so five-note chords can leave it out.
  if (pitchClasses.length > 4) pitchClasses.shift()

  const target = previous ? average(previous) : 64
  let best: number[] = []
  let bestCost = Infinity
  for (let floor = LOW; floor < LOW + 12; floor++) {
    const notes = pitchClasses.map((pc) => noteAbove(pc, floor)).sort((a, b) => a - b)
    const overflow = Math.max(0, notes.at(-1)! - HIGH)
    const cost = Math.abs(average(notes) - target) + overflow * 2
    if (cost < bestCost) {
      best = notes
      bestCost = cost
    }
  }
  return best
}

const average = (values: number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / values.length
