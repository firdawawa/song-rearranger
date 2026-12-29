import './style.css'
import { detectKey, formatKey, prefersFlats } from './analysis/key'
import { STYLES, suggestBpm, type StyleId } from './arrange'
import { decodeToMono } from './audio/decode'
import { formatChart, parseChart, type ParsedChart } from './music/chart'
import { mod12 } from './music/chord'
import { runJob } from './worker/client'

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id)
  if (!element) throw new Error(`Missing element #${id}`)
  return element as T
}

const drop = byId<HTMLLabelElement>('drop')
const fileInput = byId<HTMLInputElement>('file')
const original = byId<HTMLAudioElement>('original')
const analysisStatus = byId('analysis-status')
const chartInput = byId<HTMLTextAreaElement>('chart')
const chartStatus = byId('chart-status')
const styleSelect = byId<HTMLSelectElement>('style')
const bpmInput = byId<HTMLInputElement>('bpm')
const bpmValue = byId<HTMLOutputElement>('bpm-value')
const transposeInput = byId<HTMLInputElement>('transpose')
const transposeValue = byId<HTMLOutputElement>('transpose-value')
const renderButton = byId<HTMLButtonElement>('render')
const renderStatus = byId('render-status')
const result = byId('result')
const player = byId<HTMLAudioElement>('player')
const download = byId<HTMLAnchorElement>('download')
const isChecked = (id: string) => byId<HTMLInputElement>(id).checked

let songName = 'song'
/** Increases with every upload, so a slow analysis cannot overwrite a newer one. */
let currentUpload = 0
let rendering = false

function setStatus(element: HTMLElement, text: string, isError = false): void {
  element.textContent = text
  element.classList.toggle('error', isError)
}

function setSource(audio: HTMLAudioElement, blob: Blob): string {
  if (audio.src) URL.revokeObjectURL(audio.src)
  audio.src = URL.createObjectURL(blob)
  return audio.src
}

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`

/** Re-reads the chart and options, and updates everything that depends on them. */
function refresh(): ParsedChart {
  const chart = parseChart(chartInput.value)
  const key = detectKey(chart.bars)

  if (chart.errors.length > 0) {
    setStatus(chartStatus, chart.errors.slice(0, 5).join('\n'), true)
  } else if (key) {
    const skipped = chart.skippedLines ? ` Skipped ${plural(chart.skippedLines, 'line')} without chords.` : ''
    setStatus(chartStatus, `${plural(chart.bars.length, 'bar')} in ${formatKey(key)}.${skipped}`)
  } else {
    setStatus(chartStatus, '')
  }

  const semitones = transposeInput.valueAsNumber
  const shift = semitones > 0 ? `+${semitones}` : `${semitones}`
  const newKey = key && formatKey({ ...key, tonic: mod12(key.tonic + semitones) })
  transposeValue.textContent = newKey ? `${newKey} (${shift})` : shift
  bpmValue.textContent = `${bpmInput.value} BPM`
  renderButton.disabled = rendering || !key || chart.errors.length > 0
  return chart
}

/** The finished track no longer matches the settings once any of them changes. */
function invalidateResult(): void {
  player.pause()
  result.hidden = true
  if (!rendering) setStatus(renderStatus, '')
}

async function loadSong(file: File): Promise<void> {
  const upload = ++currentUpload
  songName = file.name.replace(/\.[^.]+$/, '') || 'song'
  drop.querySelector('strong')!.textContent = file.name
  setSource(original, file)
  original.hidden = false
  invalidateResult()
  setStatus(analysisStatus, 'Listening for tempo and chords…')

  try {
    const signal = await decodeToMono(file).catch(() => {
      throw new Error('This file could not be read as audio. Try an MP3 or WAV file.')
    })
    const { bpm, bars } = await runJob('analyze', { signal }, [signal.buffer])
    if (upload !== currentUpload) return
    if (bars.length === 0) {
      throw new Error('No chords found in this file. You can still type them below.')
    }
    chartInput.value = formatChart(bars, prefersFlats(detectKey(bars)))
    bpmInput.value = String(suggestBpm(bpm))
    transposeInput.value = '0'
    setStatus(analysisStatus, `Original tempo: about ${Math.round(bpm)} BPM. Check the chords below before you continue.`)
    invalidateResult()
    refresh()
  } catch (error) {
    if (upload === currentUpload) setStatus(analysisStatus, (error as Error).message, true)
  }
}

async function createTrack(): Promise<void> {
  const { bars } = refresh()
  invalidateResult()
  rendering = true
  renderButton.disabled = true
  setStatus(renderStatus, 'Playing your song softly…')
  const settings = settingsSnapshot()
  const fileName = `${songName}-mellow-karaoke.wav`

  try {
    const wav = await runJob('render', {
      bars,
      style: styleSelect.value as StyleId,
      options: {
        bpm: bpmInput.valueAsNumber,
        transpose: transposeInput.valueAsNumber,
        bass: isChecked('bass'),
        pad: isChecked('pad'),
        drums: isChecked('drums'),
        countIn: isChecked('count-in'),
      },
    })
    if (settings !== settingsSnapshot()) {
      setStatus(renderStatus, 'Settings changed while rendering. Create the track again to hear them.')
      return
    }
    download.href = setSource(player, new Blob([wav], { type: 'audio/wav' }))
    download.download = fileName
    result.hidden = false
    setStatus(renderStatus, '')
  } catch (error) {
    setStatus(renderStatus, `Could not create the track: ${(error as Error).message}`, true)
  } finally {
    rendering = false
    refresh()
  }
}

const settingsInputs = [
  chartInput,
  styleSelect,
  bpmInput,
  transposeInput,
  ...['bass', 'pad', 'drums', 'count-in'].map((id) => byId<HTMLInputElement>(id)),
]
const settingsSnapshot = () =>
  JSON.stringify([
    songName,
    ...settingsInputs.map((input) =>
      input instanceof HTMLInputElement && input.type === 'checkbox' ? input.checked : input.value,
    ),
  ])

for (const [id, { label }] of Object.entries(STYLES)) styleSelect.add(new Option(label, id))
for (const input of settingsInputs) {
  input.addEventListener('input', () => {
    invalidateResult()
    refresh()
  })
}

fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0]
  if (file) void loadSong(file)
})
for (const type of ['dragover', 'dragleave', 'drop'] as const) {
  drop.addEventListener(type, (event) => {
    event.preventDefault()
    drop.classList.toggle('dragging', type === 'dragover')
    const file = type === 'drop' ? event.dataTransfer?.files[0] : undefined
    if (file) void loadSong(file)
  })
}
renderButton.addEventListener('click', () => void createTrack())

refresh()
