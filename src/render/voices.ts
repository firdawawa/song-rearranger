import type { NoteEvent } from '../arrange/types'

const midiToHz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12)

/** Adds a decaying sine wave to `out` using a cheap recursive oscillator. */
function addPartial(
  out: Float32Array,
  sampleRate: number,
  hz: number,
  amplitude: number,
  decaySeconds: number,
): void {
  if (hz >= sampleRate * 0.45) return
  const step = (2 * Math.PI * hz) / sampleRate
  const decay = Math.exp(-1 / (decaySeconds * sampleRate))
  const a = 2 * decay * Math.cos(step)
  const b = decay * decay
  let previous = 0
  let current = amplitude * decay * Math.sin(step)
  for (let i = 1; i < out.length; i++) {
    out[i]! += current
    const next = a * current - b * previous
    previous = current
    current = next
  }
}

/** Felt-piano tone: few upper partials, slightly stretched like real strings. */
function pianoTone(midi: number, sampleRate: number): Float32Array {
  const out = new Float32Array(sampleRate * 6)
  const f0 = midiToHz(midi)
  const sustain = 2.6 * (220 / f0) ** 0.45
  for (let n = 1; n <= 12; n++) {
    const hz = n * f0 * Math.sqrt(1 + 0.0004 * n * n)
    const amplitude = n ** -1.25 * Math.exp(-hz / 2200)
    const decay = sustain / (1 + 0.4 * (n - 1))
    // Real notes drop quickly at first, then linger.
    addPartial(out, sampleRate, hz, amplitude * 0.6, decay * 0.25)
    addPartial(out, sampleRate, hz * 1.0003, amplitude * 0.4, decay)
  }
  applyAttack(out, sampleRate, 0.006)
  return out
}

function bassTone(midi: number, sampleRate: number): Float32Array {
  const out = new Float32Array(sampleRate * 6)
  const f0 = midiToHz(midi)
  ;[1, 0.45, 0.16, 0.06].forEach((amplitude, i) =>
    addPartial(out, sampleRate, f0 * (i + 1), amplitude, 2.4 / (i + 1)),
  )
  applyAttack(out, sampleRate, 0.014)
  return out
}

/** Steady, slightly detuned tone; the swell comes from the envelope in `mixNote`. */
function padTone(midi: number, sampleRate: number): Float32Array {
  const out = new Float32Array(sampleRate * 12)
  const f0 = midiToHz(midi)
  for (const detune of [0.9975, 1, 1.0025]) {
    for (let n = 1; n <= 5; n++) {
      addPartial(out, sampleRate, f0 * n * detune, 0.33 * n ** -1.8, 60)
    }
  }
  return out
}

function kick(sampleRate: number): Float32Array {
  const out = new Float32Array(Math.round(sampleRate * 0.35))
  let phase = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / sampleRate
    phase += (2 * Math.PI * (46 + 60 * Math.exp(-t / 0.03))) / sampleRate
    out[i] = Math.sin(phase) * Math.exp(-t / 0.09)
  }
  applyAttack(out, sampleRate, 0.003)
  return out
}

function rim(sampleRate: number): Float32Array {
  const out = new Float32Array(Math.round(sampleRate * 0.12))
  addPartial(out, sampleRate, 820, 0.6, 0.018)
  addPartial(out, sampleRate, 1730, 0.35, 0.01)
  return out
}

function shaker(sampleRate: number): Float32Array {
  const out = new Float32Array(Math.round(sampleRate * 0.12))
  let seed = 1
  let previous = 0
  for (let i = 0; i < out.length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0
    const noise = seed / 2 ** 31 - 1
    const t = i / sampleRate
    // Subtracting the previous sample removes the low end of the noise.
    out[i] = (noise - previous) * 0.4 * Math.min(1, t / 0.012) * Math.exp(-t / 0.028)
    previous = noise
  }
  return out
}

function applyAttack(out: Float32Array, sampleRate: number, seconds: number): void {
  const length = Math.round(seconds * sampleRate)
  for (let i = 0; i < length; i++) out[i]! *= i / length
}

/** Builds each pitch once and reuses it, which keeps full songs fast to render. */
export class VoiceBank {
  private readonly cache = new Map<string, Float32Array>()

  constructor(private readonly sampleRate: number) {}

  get({ instrument, midi }: NoteEvent): Float32Array {
    const id = `${instrument}:${midi}`
    let tone = this.cache.get(id)
    if (!tone) {
      tone = this.build(instrument, midi)
      this.cache.set(id, tone)
    }
    return tone
  }

  private build(instrument: NoteEvent['instrument'], midi: number): Float32Array {
    switch (instrument) {
      case 'piano':
        return pianoTone(midi, this.sampleRate)
      case 'bass':
        return bassTone(midi, this.sampleRate)
      case 'pad':
        return padTone(midi, this.sampleRate)
      case 'kick':
        return kick(this.sampleRate)
      case 'rim':
        return rim(this.sampleRate)
      case 'shaker':
        return shaker(this.sampleRate)
    }
  }
}
