import { formatChord, parseChord, type Chord } from './chord'

export const BEATS_PER_BAR = 4

export interface ChordSpan {
  /** null means "no chord": the accompaniment rests. */
  chord: Chord | null
  beats: number
}

export type Bar = ChordSpan[]

export interface ParsedChart {
  bars: Bar[]
  errors: string[]
  /** Lines that look like lyrics or section titles and were left out. */
  skippedLines: number
}

const NO_CHORD = /^(n\.?c\.?)$/i
const SPLITS: Record<number, number[]> = { 1: [4], 2: [2, 2], 3: [2, 1, 1], 4: [1, 1, 1, 1] }

const isChordToken = (token: string): boolean =>
  token === '%' || NO_CHORD.test(token) || parseChord(token) !== null

/**
 * Reads a chord chart typed by a person or pasted from a chord site.
 *
 * - `| C | Am F |` one bar per cell, up to four chords sharing it
 * - `C G Am F`     without bar lines, every chord lasts a full bar
 * - `%`            repeats the previous bar
 * - `N.C.`         silence
 */
export function parseChart(text: string): ParsedChart {
  const bars: Bar[] = []
  const errors: string[] = []
  let skippedLines = 0

  text.split(/\r?\n/).forEach((rawLine, index) => {
    const line = rawLine.trim()
    if (!line) return

    const hasBarLines = line.includes('|')
    // Drop labels such as "Intro:" and separators such as "C - G".
    const body = line.replace(/^\[[^\]]*\]/, '').replace(/^[\p{L}\d ]+:\s*/u, '')
    const tokenize = (part: string) => part.split(/\s+/).filter((t) => t && !/^[-–]+$/.test(t))

    const tokens = tokenize(body.replaceAll('|', ' '))
    const recognised = tokens.filter(isChordToken).length
    if (!hasBarLines && recognised * 2 <= tokens.length) {
      skippedLines++
      return
    }

    const cells = hasBarLines
      ? body.split('|').map(tokenize).filter((cell) => cell.length > 0)
      : tokens.map((token) => [token])

    for (const cell of cells) {
      const unknown = cell.filter((token) => !isChordToken(token))
      if (unknown.length > 0) {
        errors.push(`Line ${index + 1}: unknown chord "${unknown.join(' ')}"`)
        continue
      }
      if (cell.includes('%')) {
        const previous = bars.at(-1)
        if (cell.length > 1) errors.push(`Line ${index + 1}: "%" must be alone in its bar`)
        else if (!previous) errors.push(`Line ${index + 1}: "%" has no previous bar to repeat`)
        else bars.push(previous.map((span) => ({ ...span })))
        continue
      }
      const split = SPLITS[cell.length]
      if (!split) {
        errors.push(`Line ${index + 1}: a bar holds at most 4 chords, found ${cell.length}`)
        continue
      }
      bars.push(cell.map((token, i) => ({ chord: parseChord(token), beats: split[i]! })))
    }
  })

  return { bars, errors, skippedLines }
}

/** Writes bars back to the text format understood by `parseChart`. */
export function formatChart(bars: Bar[], preferFlats = false, barsPerLine = 4): string {
  const lines: string[] = []
  for (let i = 0; i < bars.length; i += barsPerLine) {
    const cells = bars
      .slice(i, i + barsPerLine)
      .map((bar) => bar.map((span) => formatChord(span.chord, preferFlats)).join(' '))
    lines.push(`| ${cells.join(' | ')} |`)
  }
  return lines.join('\n')
}
