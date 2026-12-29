import { BEATS_PER_BAR, type Bar } from '../music/chart'
import { mod12, sameChord, type Chord } from '../music/chord'
import type { BeatChroma } from './chroma'

/** Every state the detector can choose: 12 major and 12 minor triads, then "no chord". */
const CHORDS: (Chord | null)[] = [
  ...Array.from({ length: 12 }, (_, root): Chord => ({ root, quality: '' })),
  ...Array.from({ length: 12 }, (_, root): Chord => ({ root, quality: 'm' })),
  null,
]

const TEMPLATES = CHORDS.map((chord) => {
  const template = new Float64Array(12)
  if (!chord) return template
  for (const interval of [0, chord.quality === 'm' ? 3 : 4, 7]) {
    template[mod12(chord.root + interval)] = 1 / Math.sqrt(3)
  }
  return template
})

const BASS_WEIGHT = 0.25
const CHANGE_PENALTY = 0.3
const SILENCE_RATIO = 0.08

/** Picks the most plausible chord per beat, discouraging changes the audio does not support. */
export function detectChords(chroma: BeatChroma[]): (Chord | null)[] {
  if (chroma.length === 0) return []
  const loudest = Math.max(...chroma.map((beat) => beat.loudness))

  const fit = (beat: BeatChroma, state: number): number => {
    const chord = CHORDS[state]
    const silent = beat.loudness <= loudest * SILENCE_RATIO
    if (!chord) return silent ? 2 : 0
    let similarity = 0
    for (let pc = 0; pc < 12; pc++) similarity += beat.full[pc]! * TEMPLATES[state]![pc]!
    return similarity + BASS_WEIGHT * beat.bass[chord.root]!
  }

  // Viterbi search over the whole song.
  let scores = CHORDS.map((_, state) => fit(chroma[0]!, state))
  const history: number[][] = []
  for (const beat of chroma.slice(1)) {
    const best = scores.indexOf(Math.max(...scores))
    const from = scores.map((score, state) =>
      scores[best]! - CHANGE_PENALTY > score ? best : state,
    )
    history.push(from)
    scores = CHORDS.map((_, state) => {
      const previous = from[state]!
      const penalty = previous === state ? 0 : CHANGE_PENALTY
      return scores[previous]! - penalty + fit(beat, state)
    })
  }

  let state = scores.indexOf(Math.max(...scores))
  const path = [state]
  for (const from of history.reverse()) {
    state = from[state]!
    path.push(state)
  }
  return path.reverse().map((index) => CHORDS[index]!)
}

/** Chords usually change on the first beat of a bar, sometimes on the third. */
export function findDownbeat(chords: (Chord | null)[]): number {
  const votes = new Array<number>(BEATS_PER_BAR).fill(0)
  for (let i = 1; i < chords.length; i++) {
    if (sameChord(chords[i]!, chords[i - 1]!)) continue
    votes[i % BEATS_PER_BAR]! += 1
    votes[(i + 2) % BEATS_PER_BAR]! += 0.4
  }
  return votes.indexOf(Math.max(...votes))
}

function mostCommon(chords: (Chord | null)[]): Chord | null {
  const count = (chord: Chord | null) => chords.filter((other) => sameChord(chord, other)).length
  return chords.reduce((best, chord) => (count(chord) > count(best) ? chord : best), chords[0]!)
}

/** Groups beats into bars holding one or two chords, the resolution most pop songs need. */
export function chordsToBars(chords: (Chord | null)[]): Bar[] {
  const half = BEATS_PER_BAR / 2
  const bars: Bar[] = []
  for (let i = findDownbeat(chords); i + half < chords.length; i += BEATS_PER_BAR) {
    const first = mostCommon(chords.slice(i, i + half))
    const second = mostCommon(chords.slice(i + half, i + BEATS_PER_BAR))
    bars.push(
      sameChord(first, second)
        ? [{ chord: first, beats: BEATS_PER_BAR }]
        : [
            { chord: first, beats: half },
            { chord: second, beats: half },
          ],
    )
  }
  const isSilent = (bar: Bar | undefined) => bar?.every((span) => span.chord === null) ?? false
  while (isSilent(bars[0])) bars.shift()
  while (isSilent(bars.at(-1))) bars.pop()
  return bars
}
