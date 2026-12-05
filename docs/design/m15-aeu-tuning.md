# M15-8: AEU tuning (a score setting)

Status: APPROVED 05.12.2026 (owner "kabul"). M15-8a built (CI #225 green): `src/turkish/tuning.ts`, `pitchToMidi` parameter, schedule, preview, MIDI, validation, tests TA1-TA8, B744-B751. M15-8b built: `setScoreTuning`, the box of the score information dialog, MusicXML field, import hint, tests TB1-TB5, B752-B756; the owner checked the sound by ear. M15-8 CLOSED 05.12.2026 (CI #226 green; the F sharp sounds lower with the setting on).
Follows Decision 6 of `m15-turkish-koma.md` ("possible later: a score-level flag, needs its own note").

## Goal
In a Turkish score the usual-looking sharp is the bakiye sharp (4 komas, 88.9 cents) and the usual-looking flat is the küçük mücenneb flat (5 komas, 111.1 cents). Today the plain sharp and flat of MiLaSi are 100 cents, so for example the F sharp of Rast is 11 cents too high. The owner heard that koma notes sound right; this step makes the plain signs follow the Turkish value when the score says so.

## What exists today
- `Pitch.alter` is in semitones; plain sharp = 1, plain flat = -1. The koma signs are exact values (`src/turkish/koma.ts`).
- Playback turns a pitch into a MIDI key plus detune in `pitchToMidi` (`src/playback/pitch.ts`); the schedule, the preview of a typed note, grace notes, ornaments and the MIDI file all go through it. The sound engines play any detune (M15-3).
- The score has no setting of this kind (`score.meta` holds title, composer, subtitle, arranger).

## Decisions to take (my recommendation first)
1. **Where the setting lives: in the score**, not in the browser. It changes what the music means, so it must travel with the file. Optional field `meta.tuning?: 'aeu'`; absent = equal temperament (all existing files unchanged, no schema version change, like `keyAlters`).
2. **Default: off** (absent). A file or a new score never changes meaning by itself.
3. **What it changes, and only this:** sounding value of a plain sharp (1 -> 4 komas = 0.8889 semitone) and a plain flat (-1 -> 5 komas = -1.1111 semitone). Natural, the koma signs, double sharp and double flat (9 komas = 2 semitones in both systems) are unchanged. Drawing, note names, key signatures and the saved pitches are unchanged: only the sound and the MIDI file change.
4. **Where the owner sets it:** in the score information dialog ("Eser bilgileri"), a checkbox "Türk müziği akordu (AEU): ♯ = 4 koma, ♭ = 5 koma", shown only while "Türk müziği araçları" is on (a score that already has the setting shows it either way, so it can be switched off).
5. **Import:** MusicXML written by MiLaSi carries it as `<miscellaneous-field name="milasi-tuning">aeu</miscellaneous-field>` (an official place for program-specific data). A file from another program (MuseScore) has no such field; I recommend **not** switching it on by itself. Instead the import report says, when a koma key signature or koma notes were read: "Düz ♯ ve ♭ yarım ses olarak alındı; Türk akordu için Eser bilgileri'nden açın." The owner decides per file. (Alternative: switch it on automatically for files with koma signs; I advise against it, because it changes the sound silently.)
6. **Transposing parts:** unchanged (a transposing part moves by semitones; the setting is applied to the written pitch before the shift, as for koma notes today).

## Design (small)
- `src/turkish/tuning.ts`: `soundingAlter(alter, tuning)`: for `'aeu'`, alter exactly 1 -> 4 komas, exactly -1 -> -5 komas, everything else as is; for undefined as is. One function, tested alone.
- `pitchToMidi(pitch, tuning?)`: applies it to `pitch.alter` before the sum. Callers pass `score.meta.tuning`: schedule (notes, graces, ornaments), preview, MIDI export. Nothing else reads it.
- Command `setScoreTuning(tuning | undefined)` (undoable) and the checkbox.
- `validateScore`: `meta.tuning` must be undefined or `'aeu'`.
- JSON: the field passes through. MusicXML: write and read the field above; unknown values are ignored.

## Step plan
M15-8a: `soundingAlter`, `pitchToMidi` parameter, schedule/preview/MIDI callers, validation, tests. M15-8b: command, dialog checkbox, MusicXML field, import-report line, docs. Traceability rows B744 and up. The owner checks the sound by ear: the F sharp of the Rast phrase must be a little lower than a piano F sharp with the setting on, equal with it off.

## Tests planned
Plain sharp and flat give 88.9 and 111.1 cents with the setting on and 100 cents with it off; natural, koma signs and double signs are the same in both; C sharp and D flat reach the same pitch with the setting on; schedule and MIDI file use it; JSON and MusicXML round trip; an old file without the field is unchanged; the dialog shows the box only with the Turkish tools on.

## Not in this step
Other tunings (Arabic, 53-TET as a playback mode), per-note tuning, automatic detection of makam, folk-music signs (M15-7).

## Risks
Low. Everything is optional and additive; with the setting off the program behaves exactly as today. The one visible effect is on files where the owner switches it on.
