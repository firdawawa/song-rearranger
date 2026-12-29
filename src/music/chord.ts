/** Semitone offsets from the root for every chord quality the app understands. */
export const QUALITY_INTERVALS = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  '5': [0, 7],
  '6': [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  '7': [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  '9': [0, 4, 7, 10, 14],
  add9: [0, 4, 7, 14],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  dim: [0, 3, 6],
  dim7: [0, 3, 6, 9],
  m7b5: [0, 3, 6, 10],
  aug: [0, 4, 8],
} as const satisfies Record<string, readonly number[]>

export type Quality = keyof typeof QUALITY_INTERVALS

export interface Chord {
  /** Pitch class of the root, 0 = C … 11 = B. */
  root: number
  quality: Quality
  /** Pitch class of the bass note for slash chords such as C/E. */
  bass?: number
}

const ALIASES: Record<string, Quality> = {
  maj: '',
  M: '',
  min: 'm',
  '-': 'm',
  M7: 'maj7',
  min7: 'm7',
  '-7': 'm7',
  sus: 'sus4',
  '2': 'add9',
  add2: 'add9',
  '+': 'aug',
  '°': 'dim',
  '°7': 'dim7',
  'ø': 'm7b5',
}

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

export const mod12 = (n: number): number => ((n % 12) + 12) % 12

export function noteName(pitchClass: number, preferFlats = false): string {
  return (preferFlats ? FLAT_NAMES : SHARP_NAMES)[mod12(pitchClass)]!
}

function parseNote(text: string): number {
  const accidental = text[1] === '#' ? 1 : text[1] === 'b' ? -1 : 0
  return mod12(LETTERS[text[0]!]! + accidental)
}

/** Parses symbols such as `C`, `F#m7` or `C/E`. Returns null when unrecognised. */
export function parseChord(symbol: string): Chord | null {
  const match = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(
    symbol.replaceAll('♯', '#').replaceAll('♭', 'b'),
  )
  if (!match) return null

  const suffix = match[2]!
  let quality: Quality
  if (Object.hasOwn(QUALITY_INTERVALS, suffix)) quality = suffix as Quality
  else if (Object.hasOwn(ALIASES, suffix)) quality = ALIASES[suffix]!
  else return null

  const chord: Chord = { root: parseNote(match[1]!), quality }
  if (match[3]) chord.bass = parseNote(match[3])
  return chord
}

export function formatChord(chord: Chord | null, preferFlats = false): string {
  if (!chord) return 'N.C.'
  const bass = chord.bass === undefined ? '' : `/${noteName(chord.bass, preferFlats)}`
  return noteName(chord.root, preferFlats) + chord.quality + bass
}

export function transposeChord(chord: Chord, semitones: number): Chord {
  const result: Chord = { ...chord, root: mod12(chord.root + semitones) }
  if (chord.bass !== undefined) result.bass = mod12(chord.bass + semitones)
  return result
}

export function sameChord(a: Chord | null, b: Chord | null): boolean {
  if (!a || !b) return a === b
  return a.root === b.root && a.quality === b.quality && a.bass === b.bass
}
