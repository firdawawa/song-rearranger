import { describe, expect, it } from 'vitest'
import { ANALYSIS_SAMPLE_RATE, analyzeSong } from '../src/analysis'
import { STYLES, suggestBpm, type ArrangeOptions } from '../src/arrange'
import { encodeWav } from '../src/audio/wav'
import { formatChart, parseChart } from '../src/music/chart'
import { mod12, QUALITY_INTERVALS, transposeChord } from '../src/music/chord'
import { renderArrangement } from '../src/render'

const OPTIONS: ArrangeOptions = {
  bpm: 76,
  transpose: 0,
  bass: true,
  pad: true,
  drums: true,
  countIn: false,
}

/** An upbeat test song: buzzy eighth-note chords, driving bass, kick, snare and hi-hats. */
function upbeatSong(chart: string, bpm: number, tuningCents = 0): Float32Array {
  const rate = ANALYSIS_SAMPLE_RATE
  const beat = 60 / bpm
  const spans = parseChart(chart).bars.flat()
  const totalBeats = spans.reduce((sum, span) => sum + span.beats, 0)
  const out = new Float32Array(Math.ceil((totalBeats * beat + 0.5) * rate))
  let seed = 3
  const noise = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 31 - 1
  const add = (at: number, seconds: number, wave: (t: number) => number) => {
    const start = Math.round(at * rate)
    for (let i = 0; i < seconds * rate && start + i < out.length; i++) out[start + i]! += wave(i / rate)
  }
  const saw = (hz: number) => (t: number) => {
    let sum = 0
    for (let n = 1; n <= 8; n++) sum += Math.sin(2 * Math.PI * hz * n * t) / n
    return sum
  }
  const hz = (midi: number) => 440 * 2 ** ((midi - 69 + tuningCents / 100) / 12)

  let position = 0
  for (const { chord, beats } of spans) {
    for (let step = 0; step < beats * 2; step++) {
      const at = (position + step / 2) * beat
      for (const interval of QUALITY_INTERVALS[chord!.quality]) {
        const wave = saw(hz(60 + mod12(chord!.root + interval)))
        add(at, beat * 0.45, (t) => 0.08 * wave(t) * Math.exp(-t * 4))
      }
      const bass = saw(hz(36 + chord!.root))
      add(at, beat * 0.45, (t) => 0.15 * bass(t))
      add(at, 0.03, (t) => 0.1 * noise() * Math.exp(-t * 120))
    }
    for (let b = 0; b < beats; b++) {
      const at = (position + b) * beat
      if ((position + b) % 2 === 0) add(at, 0.2, (t) => 0.6 * Math.sin(2 * Math.PI * 55 * t) * Math.exp(-t * 20))
      else add(at, 0.12, (t) => 0.3 * noise() * Math.exp(-t * 30))
    }
    position += beats
  }
  return out
}

describe('analyzeSong', () => {
  const chart = '| C | G | Am | F |\n| C | G | F G | C |\n| Am | Em | F | G |\n| Am | Em | F G | C |'

  it.each([
    [100, 0],
    [128, 0],
    [140, 30],
  ])('recovers tempo and chords at %i BPM, %i cents sharp', (bpm, cents) => {
    const analysis = analyzeSong(upbeatSong(chart, bpm, cents))
    expect(Math.abs(analysis.bpm - bpm)).toBeLessThan(1.5)
    expect(formatChart(analysis.bars)).toBe(chart)
  })

  it('returns no bars for silence and for very short files', () => {
    expect(analyzeSong(new Float32Array(ANALYSIS_SAMPLE_RATE * 5)).bars).toEqual([])
    expect(analyzeSong(new Float32Array(10).fill(0.5)).bars).toEqual([])
    expect(analyzeSong(new Float32Array(0)).bars).toEqual([])
  })
})

describe('piano ballad', () => {
  const { arrange } = STYLES['piano-ballad']
  const bars = parseChart('C G Am F C G F C Am F G C C G Am F').bars

  it('only plays notes that belong to the transposed chord', () => {
    const transpose = -3
    const { notes } = arrange(bars, { ...OPTIONS, transpose })
    const barSeconds = (4 * 60) / OPTIONS.bpm
    for (const note of notes) {
      if (!['piano', 'bass', 'pad'].includes(note.instrument)) continue
      const bar = bars[Math.floor((note.start + 0.02) / barSeconds)]!
      const chord = transposeChord(bar[0]!.chord!, transpose)
      const allowed = QUALITY_INTERVALS[chord.quality].map((interval) => mod12(chord.root + interval))
      expect(allowed).toContain(mod12(note.midi))
    }
  })

  it('leaves out disabled layers and rests on N.C.', () => {
    const quiet = { ...OPTIONS, bass: false, pad: false, drums: false }
    const { notes } = arrange(parseChart('| C | N.C. | C |').bars, quiet)
    const barSeconds = (4 * 60) / OPTIONS.bpm
    expect(new Set(notes.map((note) => note.instrument))).toEqual(new Set(['piano']))
    expect(notes.some((n) => n.start > barSeconds + 0.02 && n.start < 2 * barSeconds - 0.02)).toBe(false)
  })

  it('suggests a slower tempo for energetic songs', () => {
    expect(suggestBpm(128)).toBe(87)
    expect(suggestBpm(70)).toBe(60)
  })

  it('renders clean audio whose chords can be recognised again', () => {
    const audio = renderArrangement(arrange(bars, OPTIONS), ANALYSIS_SAMPLE_RATE)
    let peak = 0
    for (const sample of audio.left) peak = Math.max(peak, Math.abs(sample))
    expect(peak).toBeGreaterThan(0.3)
    expect(peak).toBeLessThan(0.9)
    expect(audio.left.every(Number.isFinite)).toBe(true)

    const heard = new Set(analyzeSong(audio.left).bars.flat().map((s) => formatChart([[s]])))
    expect(heard).toEqual(new Set(['| C |', '| G |', '| Am |', '| F |']))
  })
})

describe('encodeWav', () => {
  it('writes a valid stereo header and clamps samples', () => {
    const view = new DataView(
      encodeWav({ left: new Float32Array([2, 0]), right: new Float32Array([-2, 0]), sampleRate: 44100 }),
    )
    expect(view.byteLength).toBe(44 + 8)
    expect(view.getUint32(0)).toBe(0x52494646) // RIFF
    expect(view.getUint32(4, true)).toBe(view.byteLength - 8)
    expect(view.getUint16(22, true)).toBe(2)
    expect(view.getUint32(24, true)).toBe(44100)
    expect(view.getInt16(44, true)).toBe(32767)
    expect(view.getInt16(46, true)).toBe(-32767)
  })
})
