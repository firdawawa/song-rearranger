import { analyzeSong } from '../analysis'
import { STYLES } from '../arrange'
import { encodeWav } from '../audio/wav'
import { renderArrangement } from '../render'
import type { Request, Response } from './protocol'

const reply = (response: Response, transfer: Transferable[] = []) =>
  self.postMessage(response, { transfer })

self.onmessage = ({ data }: MessageEvent<Request>) => {
  try {
    if (data.job === 'analyze') {
      reply({ id: data.id, ok: true, output: analyzeSong(data.input.signal) })
    } else {
      const { bars, style, options } = data.input
      const wav = encodeWav(renderArrangement(STYLES[style].arrange(bars, options)))
      reply({ id: data.id, ok: true, output: wav }, [wav])
    }
  } catch (error) {
    reply({ id: data.id, ok: false, error: error instanceof Error ? error.message : String(error) })
  }
}
