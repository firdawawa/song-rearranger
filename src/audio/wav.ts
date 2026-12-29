import type { StereoAudio } from '../render'

/** Encodes stereo audio as a 16-bit PCM WAV file. */
export function encodeWav({ left, right, sampleRate }: StereoAudio): ArrayBuffer {
  const headerBytes = 44
  const bytesPerFrame = 4
  const dataBytes = left.length * bytesPerFrame
  const buffer = new ArrayBuffer(headerBytes + dataBytes)
  const view = new DataView(buffer)
  const writeText = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i))
  }

  writeText(0, 'RIFF')
  view.setUint32(4, headerBytes - 8 + dataBytes, true)
  writeText(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 2, true) // channels
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * bytesPerFrame, true)
  view.setUint16(32, bytesPerFrame, true)
  view.setUint16(34, 16, true) // bits per sample
  writeText(36, 'data')
  view.setUint32(40, dataBytes, true)

  const toInt16 = (sample: number) => Math.round(Math.max(-1, Math.min(1, sample)) * 32767)
  for (let i = 0; i < left.length; i++) {
    view.setInt16(headerBytes + i * bytesPerFrame, toInt16(left[i]!), true)
    view.setInt16(headerBytes + i * bytesPerFrame + 2, toInt16(right[i]!), true)
  }
  return buffer
}
