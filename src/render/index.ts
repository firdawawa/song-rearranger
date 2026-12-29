import type { Arrangement, NoteEvent } from '../arrange/types'
import { reverb } from './reverb'
import { VoiceBank } from './voices'

export const RENDER_SAMPLE_RATE = 44100
const TAIL_SECONDS = 4
const PEAK = 0.89 // about -1 dBFS

interface ChannelStrip {
  gain: number
  /** -1 is hard left, 1 is hard right. */
  pan: number
  /** Amount sent to the reverb. */
  send: number
  attack: number
  release: number
}

const STRIPS: Record<NoteEvent['instrument'], ChannelStrip> = {
  piano: { gain: 0.5, pan: 0, send: 0.35, attack: 0, release: 0.18 },
  bass: { gain: 0.42, pan: 0, send: 0.04, attack: 0, release: 0.08 },
  pad: { gain: 0.16, pan: 0, send: 0.6, attack: 0.6, release: 0.5 },
  kick: { gain: 0.5, pan: 0, send: 0.05, attack: 0, release: 0 },
  rim: { gain: 0.3, pan: 0.15, send: 0.4, attack: 0, release: 0 },
  shaker: { gain: 0.3, pan: -0.25, send: 0.15, attack: 0, release: 0 },
}
const DRUMS = new Set<NoteEvent['instrument']>(['kick', 'rim', 'shaker'])

export interface StereoAudio {
  left: Float32Array
  right: Float32Array
  sampleRate: number
}

export function renderArrangement(
  arrangement: Arrangement,
  sampleRate = RENDER_SAMPLE_RATE,
): StereoAudio {
  const length = Math.ceil((arrangement.duration + TAIL_SECONDS) * sampleRate)
  const left = new Float32Array(length)
  const right = new Float32Array(length)
  const send = new Float32Array(length)
  const bank = new VoiceBank(sampleRate)

  for (const note of arrangement.notes) {
    const strip = STRIPS[note.instrument]
    const tone = bank.get(note)
    // Spread the keyboard gently: low notes to the left, high notes to the right.
    const pan = note.instrument === 'piano' ? (note.midi - 60) / 60 : strip.pan
    const angle = ((pan + 1) * Math.PI) / 4
    const gain = strip.gain * note.velocity
    const gainL = gain * Math.cos(angle) * Math.SQRT2
    const gainR = gain * Math.sin(angle) * Math.SQRT2
    const gainSend = gain * strip.send

    const start = Math.round(note.start * sampleRate)
    const isDrum = DRUMS.has(note.instrument)
    const held = isDrum ? tone.length : Math.round(note.duration * sampleRate)
    const attack = strip.attack * sampleRate
    const fade = strip.release ? Math.exp(-1 / (strip.release * sampleRate)) : 0
    const end = Math.min(tone.length, held + Math.round(strip.release * 6 * sampleRate), length - start)
    let level = 1
    for (let i = 0; i < end; i++) {
      if (i > held) level *= fade
      const swell = i < attack ? i / attack : 1
      const sample = tone[i]! * level * swell
      left[start + i]! += sample * gainL
      right[start + i]! += sample * gainR
      send[start + i]! += sample * gainSend
    }
  }

  mixInto(left, reverb(send, sampleRate, 2.2, 0))
  mixInto(right, reverb(send, sampleRate, 2.2, 0.0011))
  finish(left, right, sampleRate)
  return { left, right, sampleRate }
}

function mixInto(target: Float32Array, source: Float32Array): void {
  for (let i = 0; i < target.length; i++) target[i]! += source[i]!
}

/** Fades the very end to silence and brings the track to a consistent peak level. */
function finish(left: Float32Array, right: Float32Array, sampleRate: number): void {
  const fadeLength = Math.min(left.length, Math.round(sampleRate * 1.5))
  let peak = 0
  for (let i = 0; i < left.length; i++) {
    const fade = Math.min(1, (left.length - 1 - i) / fadeLength)
    left[i]! *= fade
    right[i]! *= fade
    peak = Math.max(peak, Math.abs(left[i]!), Math.abs(right[i]!))
  }
  if (peak === 0) return
  for (let i = 0; i < left.length; i++) {
    left[i]! *= PEAK / peak
    right[i]! *= PEAK / peak
  }
}
