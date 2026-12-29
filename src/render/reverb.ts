const COMB_SECONDS = [0.0297, 0.0371, 0.0411, 0.0437, 0.0483, 0.0527]
const ALLPASS_SECONDS = [0.005, 0.0017]

/** Schroeder reverb with damped feedback: a warm, medium-sized room. */
export function reverb(
  input: Float32Array,
  sampleRate: number,
  decaySeconds: number,
  /** Slightly different values per channel make the room sound wide. */
  spread: number,
): Float32Array {
  const out = new Float32Array(input.length)
  for (const seconds of COMB_SECONDS) {
    const buffer = new Float32Array(Math.round((seconds + spread) * sampleRate))
    const feedback = 10 ** ((-3 * seconds) / decaySeconds)
    let position = 0
    let damped = 0
    for (let i = 0; i < input.length; i++) {
      const delayed = buffer[position]!
      damped = delayed * 0.6 + damped * 0.4
      buffer[position] = input[i]! + damped * feedback
      out[i]! += delayed / COMB_SECONDS.length
      if (++position === buffer.length) position = 0
    }
  }
  for (const seconds of ALLPASS_SECONDS) {
    const buffer = new Float32Array(Math.round((seconds + spread / 4) * sampleRate))
    let position = 0
    for (let i = 0; i < out.length; i++) {
      const delayed = buffer[position]!
      const value = out[i]! + delayed * 0.5
      buffer[position] = value
      out[i] = delayed - value * 0.5
      if (++position === buffer.length) position = 0
    }
  }
  return out
}
