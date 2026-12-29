import { describe, expect, it } from 'vitest'
import { detectKey, formatKey } from '../src/analysis/key'
import { formatChart, parseChart } from '../src/music/chart'
import { formatChord, parseChord, transposeChord } from '../src/music/chord'

describe('chords', () => {
  it.each(['C', 'F#m7', 'Bbmaj7', 'Gsus4', 'D/F#', 'Bm7b5'])('round-trips %s', (symbol) => {
    expect(formatChord(parseChord(symbol), symbol.startsWith('Bb'))).toBe(symbol)
  })

  it('rejects words that merely start with a note letter', () => {
    for (const word of ['Baby', 'Do', 'H', 'constructor', 'Cconstructor']) {
      expect(parseChord(word)).toBeNull()
    }
  })

  it('transposes the root and the slash bass', () => {
    expect(formatChord(transposeChord(parseChord('G/B')!, -2))).toBe('F/A')
  })
})

describe('parseChart', () => {
  it('splits bars evenly and repeats with %', () => {
    const { bars, errors } = parseChart('| C | Am F | % |')
    expect(errors).toEqual([])
    expect(bars.map((bar) => bar.map((span) => span.beats))).toEqual([[4], [2, 2], [2, 2]])
  })

  it('gives each chord a bar when there are no bar lines', () => {
    expect(formatChart(parseChart('Intro: C - G - Am - F').bars)).toBe('| C | G | Am | F |')
  })

  it('skips lyrics and section titles pasted from chord sites', () => {
    const { bars, errors, skippedLines } = parseChart('[Verse]\nC  G\nA quiet morning comes again\nAm F')
    expect(formatChart(bars)).toBe('| C | G | Am | F |')
    expect(errors).toEqual([])
    expect(skippedLines).toBe(2)
  })

  it('reports unknown chords with their line number', () => {
    expect(parseChart('| C |\n| Hm |').errors).toEqual(['Line 2: unknown chord "Hm"'])
  })

  it('round-trips through formatChart', () => {
    const text = '| C | G | Am F | N.C. |\n| Dm7 |'
    expect(formatChart(parseChart(text).bars)).toBe(text)
  })
})

describe('detectKey', () => {
  it.each([
    ['C G Am F', 'C major'],
    ['Bb F Gm Eb', 'Bb major'],
    ['Am Dm E Am', 'A minor'],
  ])('%s is in %s', (chords, expected) => {
    expect(formatKey(detectKey(parseChart(chords).bars)!)).toBe(expected)
  })
})
