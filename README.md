# Song Rearranger

Rearrange an energetic song into a soft, mellow karaoke backing track, entirely in the browser.

Upload a song, check the detected chords, choose a tempo and key, and download a new instrumental to sing over. The song is never uploaded to a server.

## How it works

1. **Listen**: detects the tempo, beats and chords of the original recording.
2. **Correct**: shows the chords as editable text, because detection is never perfect.
3. **Arrange**: writes a new piano ballad accompaniment from those chords.
4. **Render**: synthesizes the track and exports it as a WAV file.

The original audio is only analyzed, never mixed into the result, so no vocals are left behind.

## Getting started

Requires Node.js 22 or newer.

```sh
npm install
npm run dev
```

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm test` | Run the tests |
| `npm run build` | Type-check and build into `dist/` |
| `npm run preview` | Serve the production build |

## Chord chart format

```text
| C | G | Am F | % |
| Dm7 | G/B | N.C. |
```

- `|` separates bars. A bar can hold up to four chords.
- Without bar lines, every chord lasts one full bar.
- `%` repeats the previous bar, and `N.C.` means silence.
- Lyrics and section titles pasted from a chord site are skipped.

## Project structure

```text
src/
  analysis/   Tempo, beat, chord and key detection
  music/      Chord and chart parsing
  arrange/    Accompaniment styles
  render/     Instruments, reverb and mixing
  audio/      Decoding uploads and encoding WAV
  worker/     Runs heavy jobs off the main thread
  main.ts     User interface
tests/        Unit and end-to-end pipeline tests
```

### Adding a style

Write a function that matches the `Arranger` type in `src/arrange/types.ts`, then register it in `src/arrange/index.ts`. It appears in the style menu automatically.

## Current limitations

- Detection has only been tested on synthesized songs. Expect to correct chords on real recordings.
- Only major and minor chords are detected. Other chords can be typed by hand.
- Songs must be in 4/4 with a fairly steady tempo.
- Signature riffs and melodies are not carried over, only the harmony.
- Instruments are simple synthesized sounds.

## Roadmap

- [ ] Sampled piano and guitar sounds
- [ ] Acoustic fingerpicking and lo-fi styles
- [ ] Optional guide melody
- [ ] Scrolling lyrics
- [ ] Seventh chord detection

## Copyright

Use songs you own or have permission to adapt. Publishing an arrangement of someone else's song usually requires a license from the rights holder.
