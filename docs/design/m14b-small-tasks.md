# Small tasks before M15 (M14b), design for approval

Status: CLOSED 05.12.2026 (owner "kabul", CI #213-#215; he also heard the sitar clearly now, because the sound code no longer competes at start). Earlier: APPROVED 05.12.2026 ("önerilenle kabul": order 5, 4, 1, 2, 3; sound loads in the background at start; code splitting; dedication line "Kızım Melis için yapıldı" and owner name "Murat Kerçin" as proposed). Progress: item 5 (pedal style box) done, tests TP7-TP8, B679-B680. Item 4 (static SVG) done: it was a real gap (the page view and print left out ornaments, fermatas and tuplet numbers); `renderSvg.ts` now builds them with the same functions as the screen view; tests SV1-SV2, B681-B682. Item 1 (About dialog) done: `src/ui/app/modals/AboutModal.tsx`, `aboutData.ts`, `src/version.ts` (kept equal to package.json by a test), "Hakkında" button in the top row; tests AB1-AB4, B683-B686. Item 2 (loading) done in a safer form than D1: a browser lets audio start only after a click or key, and the synthesizer waits for that, so the sounds start loading at the FIRST click or key of the page (after 0.4 s), not at page open; the play button shows the percent and a bar; a second `ready()` no longer reports loading again; tests WU1-WU3, PL1-PL3, B687-B692. Five small items that were left open on purpose; each is separate and can be built and checked alone.

## 1. About dialog ("Hakkında")
- Today the MuseScore General credit is only a tooltip of the sound list. A new "Hakkında" button (toolbar, end of the top row) opens a dialog with: program name and version (read from `package.json` at build time), "Melodic Layout Studio", licence GPL-3.0-or-later, the repository address, the owner's name, the dedication line (text decided by the owner), and the list of third-party parts with licences (MuseScore General, Bravura, spessasynth, Tone.js, React, immer). The list is written from `THIRD_PARTY_LICENSES.md`; a test checks that every package named there is in the dialog.
- Turkish and English texts; closes with Esc.

## 2. First play: loading indicator
- Today the first play waits 8-10 s with only a small message in the settings row, which can be out of sight.
- D1: the SoundFont starts loading in the background when the program is idle after opening (it needs no click), so most of the time it is ready when "Çal" is pressed.
- D2: while loading, the "Çal" button shows "Ses yükleniyor %nn" with a thin progress bar under the transport row; if "Çal" is pressed before the end, playback starts by itself when the sound is ready (no second press).
- D3: nothing changes for the built-in synth choice or a custom file; a failed load keeps the existing fallback message.

## 3. Bundle size (main chunk is now about 2.4 MB)
- Split by loading on demand: the audio engine (spessasynth, Tone.js) on first play or export, the file formats (MusicXML, ABC, MIDI, zip) on first open or save, print/PDF, and the gallery and diagnostics pages. The editor itself stays in the main chunk.
- Goal: main chunk under 1.2 MB without a change in behaviour. The size is written to `docs/KNOWN_ISSUES.md` with the new figure. Tests do not change; the build warning goes away.

## 4. Static SVG renderer gap
- KNOWN_ISSUES says the static renderer omits ornaments, fermatas and tuplet numbers. The renderer draws layout items generically, so this may already be closed. First step: a test that renders a score with an ornament, a fermata, a tuplet, a pedal and figures and checks the glyphs are in the SVG. If something is missing it is added; if not, the sentence is removed from KNOWN_ISSUES.

## 5. Pedal style box
- Choosing a style in the box also changes the style of the pedal(s) under the selection (`setPedalStyle`); with no pedal under the selection it only sets the style for the next pedal, as now. One undo step.

## Order and tests
- Order: 5, 4, 1, 2, 3 (small and safe first, the bundle split last because it touches the build). Each item gets its own tests and traceability rows (B679 and up), and one commit.

## Decisions I need
1. About dialog: the dedication line (for example "Kızım Melis için yapıldı") and the owner name as it should appear.
2. D1: background loading of the 36 MB sound at start (recommended), or only when "Çal" is first pressed.
3. Bundle: code splitting as described (recommended).

## Progress: item 3
- Done: Tone.js and the SoundFont synthesizer (the only large third-party code besides React) are now loaded by a dynamic import at the first `ready()` (`LazyEngine` in `src/ui/app/soundEngines.ts`, real engines in `soundEnginesImpl.ts`) and at the first audio export. `ToneEngine` is no longer exported from the `playback` barrel. File formats and print are our own small code and stay in the main chunk. Tests LZ1-LZ3 (B693-B695). The new chunk sizes come from the owner's build output.
- Build result 1: main chunk 1,485 kB, sound chunk 959 kB. The rest of the main chunk was mostly SMuFL data (`bravura_metadata.json` and `glyphnames.json`, about 800 kB when built). `src/layout/smufl.ts` now loads `src/fonts/smufl_slim.json` (only the used parts, 479 kB; test SL1 / B696 keeps it equal to the full files).
- Build result 2 (owner, CI numbers 257 files / 1753 tests): main chunk 1,308 kB (359 kB gzip), sound chunk 959 kB, worklet 845 kB. The goal of 1.2 MB is missed by about 110 kB; the size dropped by 46 % and the editor opens without the audio code. Further splitting (gallery, translations) would give little, so the item is proposed as done with this figure.
