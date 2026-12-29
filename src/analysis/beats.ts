import { SpectrumAnalyzer } from './fft'

const FRAME = 1024
const HOP = 256
const MIN_BPM = 55
const MAX_BPM = 200
const PREFERRED_BPM = 115

export interface BeatGrid {
  bpm: number
  /** Beat positions in seconds. */
  times: number[]
}

/** How much new energy appears in each frame: peaks on drum hits and note attacks. */
function onsetEnvelope(signal: Float32Array): Float64Array {
  const analyzer = new SpectrumAnalyzer(FRAME)
  const frames = Math.ceil(signal.length / HOP)
  const envelope = new Float64Array(frames)
  let previous = new Float64Array(FRAME / 2)
  let current = new Float64Array(FRAME / 2)
  for (let f = 0; f < frames; f++) {
    const mags = analyzer.analyze(signal, f * HOP - FRAME / 2)
    let flux = 0
    for (let k = 1; k < mags.length; k++) {
      current[k] = Math.log1p(10 * mags[k]!)
      flux += Math.max(0, current[k]! - previous[k]!)
    }
    envelope[f] = f === 0 ? 0 : flux
    ;[previous, current] = [current, previous]
  }
  return standardize(removeLocalMean(envelope, 40))
}

function removeLocalMean(x: Float64Array, radius: number): Float64Array {
  const sums = new Float64Array(x.length + 1)
  for (let i = 0; i < x.length; i++) sums[i + 1] = sums[i]! + x[i]!
  return x.map((value, i) => {
    const from = Math.max(0, i - radius)
    const to = Math.min(x.length, i + radius + 1)
    return Math.max(0, value - (sums[to]! - sums[from]!) / (to - from))
  })
}

function standardize(x: Float64Array): Float64Array {
  let energy = 0
  for (const value of x) energy += value * value
  const rms = Math.sqrt(energy / Math.max(1, x.length))
  return rms > 0 ? x.map((value) => value / rms) : x
}

/** Beat period in frames, from the strongest self-similarity of the onset envelope. */
function estimatePeriod(envelope: Float64Array, framesPerSecond: number): number {
  const minLag = Math.floor((60 / MAX_BPM) * framesPerSecond)
  const maxLag = Math.ceil((60 / MIN_BPM) * framesPerSecond)
  const correlation = (lag: number): number => {
    let sum = 0
    for (let i = lag; i < envelope.length; i++) sum += envelope[i]! * envelope[i - lag]!
    return sum / Math.max(1, envelope.length - lag)
  }
  const values = new Map<number, number>()
  let best = minLag
  for (let lag = minLag - 1; lag <= maxLag + 1; lag++) {
    // Tempo is ambiguous by factors of two, so lean gently towards common pop tempos.
    const octaves = Math.log2((60 * framesPerSecond) / lag / PREFERRED_BPM)
    values.set(lag, correlation(lag) * Math.exp(-0.5 * (octaves / 0.9) ** 2))
    if (lag >= minLag && lag <= maxLag && values.get(lag)! > (values.get(best) ?? -1)) best = lag
  }
  const [left, mid, right] = [values.get(best - 1)!, values.get(best)!, values.get(best + 1)!]
  const curvature = left - 2 * mid + right
  return best + (curvature < 0 ? (0.5 * (left - right)) / curvature : 0)
}

/** Dynamic-programming beat tracker (Ellis, 2007): follows onsets while keeping a steady pulse. */
function trackBeats(envelope: Float64Array, period: number): number[] {
  const tightness = 100
  const score = Float64Array.from(envelope)
  const back = new Int32Array(envelope.length).fill(-1)
  const nearest = Math.round(period / 2)
  const farthest = Math.round(period * 2)
  for (let i = nearest; i < envelope.length; i++) {
    let best = 0
    for (let j = Math.max(0, i - farthest); j <= i - nearest; j++) {
      const candidate = score[j]! - tightness * Math.log((i - j) / period) ** 2
      if (candidate > best) {
        best = candidate
        back[i] = j
      }
    }
    score[i] = envelope[i]! + best
  }
  let last = Math.max(0, envelope.length - Math.ceil(period))
  for (let i = last; i < envelope.length; i++) if (score[i]! > score[last]!) last = i
  const beats: number[] = []
  for (let i = last; i >= 0; i = back[i]!) beats.push(i)
  return beats.reverse()
}

export function detectBeats(signal: Float32Array, sampleRate: number): BeatGrid {
  const framesPerSecond = sampleRate / HOP
  const envelope = onsetEnvelope(signal)
  if (!envelope.some((value) => value > 0)) return { bpm: 0, times: [] }

  const frames = trackBeats(envelope, estimatePeriod(envelope, framesPerSecond))
  const times = frames.map((frame) => frame / framesPerSecond)
  const gaps = times.slice(1).map((time, i) => time - times[i]!).sort((a, b) => a - b)
  if (gaps.length === 0) return { bpm: 0, times }
  // Averaging the middle half ignores the odd skipped beat without rounding to whole frames.
  const middle = gaps.slice(Math.floor(gaps.length / 4), Math.ceil((gaps.length * 3) / 4))
  const gap = middle.reduce((sum, value) => sum + value, 0) / middle.length
  // A song that starts on its first sample has no measurable onset there, so extend backwards.
  while (times[0]! - gap > -gap / 4) times.unshift(Math.max(0, times[0]! - gap))
  return { bpm: 60 / gap, times }
}
