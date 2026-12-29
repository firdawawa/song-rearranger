import type { Bar } from '../music/chart'
import { mod12, noteName, QUALITY_INTERVALS } from '../music/chord'

export interface Key {
  tonic: number
  minor: boolean
}

// Krumhansl–Kessler profiles: how strongly each scale degree belongs to a key.
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]

function correlation(a: number[], b: number[]): number {
  const mean = (x: number[]) => x.reduce((sum, value) => sum + value, 0) / x.length
  const [ma, mb] = [mean(a), mean(b)]
  let [ab, aa, bb] = [0, 0, 0]
  for (let i = 0; i < a.length; i++) {
    ab += (a[i]! - ma) * (b[i]! - mb)
    aa += (a[i]! - ma) ** 2
    bb += (b[i]! - mb) ** 2
  }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0
}

/** Estimates the key from the chart, so it stays right after the user corrects a chord. */
export function detectKey(bars: Bar[]): Key | null {
  const weights = new Array<number>(12).fill(0)
  for (const { chord, beats } of bars.flat()) {
    if (!chord) continue
    for (const interval of QUALITY_INTERVALS[chord.quality]) {
      weights[mod12(chord.root + interval)]! += interval === 0 ? beats * 1.5 : beats
    }
  }
  if (weights.every((weight) => weight === 0)) return null

  let best: Key = { tonic: 0, minor: false }
  let bestScore = -Infinity
  for (let tonic = 0; tonic < 12; tonic++) {
    const degrees = weights.map((_, i) => weights[mod12(tonic + i)]!)
    for (const minor of [false, true]) {
      const score = correlation(degrees, minor ? MINOR : MAJOR)
      if (score > bestScore) {
        best = { tonic, minor }
        bestScore = score
      }
    }
  }
  return best
}

/** Whether the key is conventionally written with flats (F, Bb, Eb, Ab, Db and their relatives). */
export function prefersFlats(key: Key | null): boolean {
  if (!key) return false
  return [5, 10, 3, 8, 1].includes(mod12(key.tonic + (key.minor ? 3 : 0)))
}

export function formatKey(key: Key): string {
  return `${noteName(key.tonic, prefersFlats(key))} ${key.minor ? 'minor' : 'major'}`
}
