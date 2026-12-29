import type { JobName, Jobs, Request, Response } from './protocol'

const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
const pending = new Map<
  number,
  { resolve: (output: never) => void; reject: (error: Error) => void }
>()
let nextId = 0

worker.onmessage = ({ data }: MessageEvent<Response>) => {
  const job = pending.get(data.id)
  pending.delete(data.id)
  if (data.ok) job?.resolve(data.output as never)
  else job?.reject(new Error(data.error))
}

worker.onerror = (event) => {
  for (const job of pending.values()) job.reject(new Error(event.message || 'Worker failed'))
  pending.clear()
}

/** Runs a heavy job off the main thread so the page stays responsive. */
export function runJob<K extends JobName>(
  job: K,
  input: Jobs[K]['input'],
  transfer: Transferable[] = [],
): Promise<Jobs[K]['output']> {
  return new Promise((resolve, reject) => {
    const id = nextId++
    pending.set(id, { resolve, reject })
    worker.postMessage({ id, job, input } as Request, transfer)
  })
}
