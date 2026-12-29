/** Reusable radix-2 FFT that returns the magnitude spectrum of a real, Hann-windowed frame. */
export class SpectrumAnalyzer {
  readonly magnitudes: Float32Array
  private readonly re: Float64Array
  private readonly im: Float64Array
  private readonly window: Float64Array
  private readonly cos: Float64Array
  private readonly sin: Float64Array
  private readonly reversed: Uint32Array

  constructor(readonly size: number) {
    const bits = Math.log2(size)
    if (!Number.isInteger(bits)) throw new Error('FFT size must be a power of two')
    this.magnitudes = new Float32Array(size / 2)
    this.re = new Float64Array(size)
    this.im = new Float64Array(size)
    this.window = Float64Array.from(
      { length: size },
      (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size),
    )
    this.cos = Float64Array.from({ length: size / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / size))
    this.sin = Float64Array.from({ length: size / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / size))
    this.reversed = new Uint32Array(size)
    for (let i = 1; i < size; i++) {
      this.reversed[i] = (this.reversed[i >> 1]! >> 1) | (i & 1 ? size >> 1 : 0)
    }
  }

  /** Analyses `size` samples from `start`; samples outside the signal count as silence. */
  analyze(signal: Float32Array, start: number): Float32Array {
    const { size, re, im } = this
    for (let i = 0; i < size; i++) {
      const target = this.reversed[i]!
      re[target] = (signal[start + i] ?? 0) * this.window[i]!
      im[target] = 0
    }
    for (let span = 2; span <= size; span <<= 1) {
      const half = span >> 1
      const step = size / span
      for (let block = 0; block < size; block += span) {
        for (let k = 0; k < half; k++) {
          const c = this.cos[k * step]!
          const s = this.sin[k * step]!
          const a = block + k
          const b = a + half
          const tr = re[b]! * c + im[b]! * s
          const ti = im[b]! * c - re[b]! * s
          re[b] = re[a]! - tr
          im[b] = im[a]! - ti
          re[a] = re[a]! + tr
          im[a] = im[a]! + ti
        }
      }
    }
    for (let i = 0; i < size / 2; i++) this.magnitudes[i] = Math.hypot(re[i]!, im[i]!)
    return this.magnitudes
  }
}
