import { ANALYSIS_SAMPLE_RATE } from '../analysis'

/** Decodes any format the browser supports into mono audio ready for analysis. */
export async function decodeToMono(file: Blob): Promise<Float32Array> {
  // Decoding through a context resamples to that context's rate.
  const context = new OfflineAudioContext(1, 1, ANALYSIS_SAMPLE_RATE)
  const audio = await context.decodeAudioData(await file.arrayBuffer())
  const mono = new Float32Array(audio.length)
  for (let channel = 0; channel < audio.numberOfChannels; channel++) {
    const data = audio.getChannelData(channel)
    for (let i = 0; i < mono.length; i++) mono[i]! += data[i]! / audio.numberOfChannels
  }
  return mono
}
