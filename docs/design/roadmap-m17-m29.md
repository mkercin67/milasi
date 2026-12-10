# MiLaSi roadmap after M16 (written 06.12.2026)

Status: APPROVED 06.12.2026. Owner: "all of these will be done, no need to approve the order again, go in order."
So the order below is fixed. Each milestone still gets its own short design note before code (what changes, tests,
risks) because a design note is how the owner can check a behaviour; the owner's "kabul" on a note is asked only
when the note contains a real choice (a file format, a sign, a sound); otherwise the project lead decides, says so in
the note, and builds. Closed so far: M1-M16 (M15 Turkish koma closed 06.12.2026, CI #240).
M17-M29 all built and green (CI #241-#255, closed 07.12.2026). Still open for the owner: try the MIDI keyboard (M28) on a real
keyboard (the owner has none yet); listen to the Tef/Bendir/Darbuka sound suggestions (M24) with the SoundFont (Tef 54 chosen 07.12.2026).
The Turkish koma-interval transposition question is answered: built as M30 (`m30-koma-transpose.md`, 07.12.2026).
M31 (workspace: focus mode, tabbed toolbar, A4 width, shortcut guide, side panel) is built and green; see `m31-workspace.md`.
M32 (look, started 10.12.2026, CI #272 green): "Dosya ▾" menu, sea-green signature colour (`src/ui/brand.ts`), quiet Play options / Settings buttons, logo (note mark, also the tab icon), wide windows with columns and sectioned score info. Printable keyboard map and how-to guide (10.12.2026) and Escape in the File menu are built. Still open in M32: a second look at the dialogs that were not measured (page setup, text mark, chord, fingering, rehearsal).

## To look at later (owner's list, 08.12.2026)

The owner plans to put MiLaSi on a server for a few people to try; their feedback is wanted. Until then, open points to check or ask:
1. **Koma transposition in practice (M30):** ask a Turkish music teacher how a piece is written after a göçürme by a whole tone (for example Acemasiran moved from F to G: the leading tone E becomes F with 5 komas in our result, a teacher may write F sharp). If they write it differently, add a setting.
2. **SymbTr key signatures:** SymbTr files write every accidental on every note, so after import the donanim is empty and each B flat shows its own flat. Option: build the donanim from the key and drop the redundant signs (risky, depends on the file's style); decide after the trial users' feedback.
3. **MIDI keyboard (M28)** on a real keyboard; **drum keys** for Bendir, Darbuka, Def and Kudum (Tef 54 chosen).
4. **Feedback from the trial users:** collect it in one place (a list in this folder or a form) and sort it into bugs, wishes and questions.


## Order and reasons

| Milestone | Work | Why here |
|---|---|---|
| M17 | Koma reminder setting (optional repeat of a koma sign in a bar) - BUILT, see `m17-koma-reminder.md` | Finishes M15 loose ends; tiny |
| M18 | Transpose the whole score by an interval (and selection) | Most used by students and folk-song work; small; touches only pitches and key signatures; koma notes move by whole semitones and keep their koma alter |
| M19 | Multi-measure rests (rest of N bars, number above) | Needed by ensemble parts; layout only plus playback length |
| M20 | Ottava lines (8va, 8vb, 15ma) | Flute and piano high register; a line over notes with sounding transposition |
| M21 | Tuplet bracket, other ratios, unequal groups | Gap of M7c-2b; rhythm completeness |
| M22 | Trill extension line, arpeggio, glissando | Ornament family, same mechanism as hairpins/slurs (spans) |
| M23 | D.C., D.S., coda, segno, fine (marks and playback jumps) | Needs the playback order engine; after spans are stable |
| M24 | Percussion: real percussion clef / one-line staff, drum sound chooser, better bendir and tef sound | Folk music rhythm instruments (follows M15-9) |
| M25 | Collision avoidance among text, dynamics, hairpins | Dense scores; after all markings exist (M20-M23) |
| M26 | Style settings (staff size, fonts, spacing) | Printing; after the layout stops moving |
| M27 | Part extraction (one part into its own score/PDF) | Ensembles; after style and rests |
| M28 | MIDI keyboard input (Web MIDI) | Students; browser support differs, so it comes after the notation work |
| M29 | MP3 export - BUILT, see `m29-mp3.md` | Needs an encoder library: licence (GPL-3.0 compatible) and size must be checked first |

## Rules for every milestone

1. Design note first (short), listed in `docs/design/`.
2. Original or CC0 fixtures only; no scores from third parties; koma values only from a named, checked source.
3. Tests with traceability rows; `npm run check` green; CI green; the owner checks the look or the sound where it matters.
4. `docs/design/feature-parity.md`, `KNOWN_ISSUES.md` and the howto are updated in the same milestone.
5. The order can change only when the owner asks.
