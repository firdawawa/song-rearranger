import { mod12 } from '../music/chord'
import { SpectrumAnalyzer } from './fft'

const FRAME = 8192
const HOP = 2048
const LOWEST_HZ = 55
const HIGHEST_HZ = 1800
const BASS_LIMIT_HZ = 200

export interface BeatChroma {
  /** Energy per pitch class, scaled to unit length. */
  full: Float64Array
  /** Same, but only from the bass register: a strong hint for the chord root. */
  bass: Float64Array
  loudness: number
}

interface Peak {
  /** Fractional MIDI pitch. */
  pitch: number
  weight: number
  isBass: boolean
}

function spectralPeaks(mags: Float32Array, sampleRate: number): Peak[] {
  const hzPerBin = sampleRate / FRAME
  const peaks: Peak[] = []
  const from = Math.max(2, Math.floor(LOWEST_HZ / hzPerBin))
  const to = Math.min(mags.length - 2, Math.ceil(HIGHEST_HZ / hzPerBin))
  for (let k = from; k <= to; k++) {
    const [left, mid, right] = [mags[k - 1]!, mags[k]!, mags[k + 1]!]
    if (mid <= left || mid < right) continue
    const curvature = left - 2 * mid + right
    const offset = curvature < 0 ? (0.5 * (left - right)) / curvature : 0
    const hz = (k + offset) * hzPerBin
    peaks.push({
      pitch: 69 + 12 * Math.log2(hz / 440),
      // The square root keeps loud notes from drowning the rest of the chord.
      weight: Math.sqrt(mid),
      isBass: hz < BASS_LIMIT_HZ,
    })
  }
  return peaks
}

/** Average distance from A440 tuning, in semitones, for recordings that are slightly sharp or flat. */
function estimateTuning(frames: Peak[][]): number {
  let x = 0
  let y = 0
  for (const peaks of frames) {
    for (const { pitch, weight } of peaks) {
      x += weight * Math.cos(2 * Math.PI * pitch)
      y += weight * Math.sin(2 * Math.PI * pitch)
    }
  }
  return Math.atan2(y, x) / (2 * Math.PI)
}

function normalize(vector: Float64Array): Float64Array {
  const length = Math.hypot(...vector)
  return length > 0 ? vector.map((value) => value / length) : vector
}

/** One pitch-class profile for every gap between two consecutive beats. */
export function beatChroma(
  signal: Float32Array,
  sampleRate: number,
  beatTimes: number[],
): BeatChroma[] {
  const analyzer = new SpectrumAnalyzer(FRAME)
  const frames: Peak[][] = []
  for (let start = -FRAME / 2; start + FRAME / 2 < signal.length; start += HOP) {
    frames.push(spectralPeaks(analyzer.analyze(signal, start), sampleRate))
  }
  const tuning = estimateTuning(frames)

  return beatTimes.slice(0, -1).map((time, i) => {
    const first = Math.round((time * sampleRate) / HOP)
    const last = Math.max(first + 1, Math.round((beatTimes[i + 1]! * sampleRate) / HOP))
    const full = new Float64Array(12)
    const bass = new Float64Array(12)
    let loudness = 0
    for (const peaks of frames.slice(first, last)) {
      for (const peak of peaks) {
        const pitch = peak.pitch - tuning
        const nearest = Math.round(pitch)
        const weight = peak.weight * Math.cos(Math.PI * (pitch - nearest)) ** 2
        full[mod12(nearest)]! += weight
        if (peak.isBass) bass[mod12(nearest)]! += weight
        loudness += weight
      }
    }
    return { full: normalize(full), bass: normalize(bass), loudness: loudness / (last - first) }
  })
}
