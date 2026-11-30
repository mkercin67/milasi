# Transposing instruments (milestone M9b), design for approval

Owner decision 29.11.2026: in the roadmap, own milestone after M9, design note first; clarinet in B-flat and A and trumpet in B-flat first, later horn in F and alto saxophone. Part extraction (a score per player) is a separate later milestone.

## 1. What the problem is

A clarinet in B-flat reads a C and sounds a B-flat (a major second lower). The page shows the *written* pitch, the playback and the other programs need the *sounding* pitch. The key signature on the page is also different: a piece in B-flat major (two flats, concert) is written for this clarinet in C major (no signs).

## 2. Decisions (D1 to D9), recommended

- D1 Store the written pitch. The notes in the model are what the player reads and what the composer types. The sounding pitch is always derived (written + the part's interval). This is the same as MusicXML (`<transpose>` next to written pitches), so import and export stay lossless.
- D2 One concert key per measure, as today (`MeasureDef.keySig`). A transposing staff shows the derived written key (concert key + the part's interval, in fifths; more than 7 flats or sharps is respelled enharmonically, for example 8 sharps become 4 flats). The key signature dialog still edits the concert key, with a hint that transposing staves show their own key.
- D3 Model: `Part.transposition?: { diatonic: number; chromatic: number; octaveChange?: number }`, the MusicXML meaning (written to sounding): B-flat clarinet and trumpet `{-1, -2}`, A clarinet `{-2, -3}`, F horn `{-4, -7}`, E-flat alto sax `{-5, -9}`, piccolo `{0, 0, +1}`, double bass `{0, 0, -1}`. Absent means concert pitch (every existing score). Schema version 8 with a migration that changes nothing (the same practice as earlier optional fields).
- D4 The instrument catalogue gets entries with a default transposition (clarinet B-flat and A, trumpet B-flat in v1; horn F, alto sax E-flat, tenor sax B-flat as data in the same milestone, accepted with tests but not the focus). Choosing the instrument in the parts dialog or the new-score dialog sets the part's transposition; the dialog shows it ("Klarnet (B♭)") and lets the user change it. The part name stays free text.
- D5 Playback and MIDI export add the interval (chromatic semitones plus octave change) to the MIDI note; nothing else changes (no respelling is needed for sound).
- D6 MusicXML: export writes the written pitches, the part's own key signature and `<transpose>`; import reads `<transpose>`, keeps the written pitches, and derives the concert key from the first non-transposing part, or from the first part minus its interval. The import report no longer says "transposing part was read as written" for these.
- D7 ABC: ABC export writes the written pitches without transposition (ABC players have no common rule); the export hint says so. ABC import is unchanged.
- D8 Copy and paste keep the written pitch in v1 (pasting a flute phrase into the clarinet gives the same written notes, which sound a second lower). A "paste at sounding pitch" command (respelling by interval) is a later item, listed in feature-parity.
- D9 No concert-pitch view toggle in v1 (MuseScore and Finale have one); listed as the next item of this area. The page always shows what the player reads.

## 3. Where the code has to change (the risk)

About 35 files read `keySig`. The effective key of a staff must be used wherever a staff's key matters, not the measure's concert key:

- layout: key signature drawing, accidentals and courtesy accidentals (`layout/keySignature.ts`, `accidentals.ts`, `measureLayout.ts`, `layoutScore.ts`, `graceLayout.ts`, `cursor.ts`, `pointerCursor.ts`, `layout/pitch.ts`);
- input: which accidental a typed or clicked note gets from the key (`core/input.ts`, `core/pitch.ts`, `ui/editor/*`, `ui/scoreView/useGhostNote.ts`, `useScoreInteractions.ts`, grace entry);
- structure and clipboard (`structureCommands`, `notationCommands`, `clipboard`) where a key change is copied or inserted;
- playback and MIDI (interval), MusicXML and ABC (see D6 and D7).

One helper in core, `staffKeySig(score, partId, measure)`, is the only place that applies the interval; `checkStaffKeyUsage` (a new check in `npm run check`, like `checkStaffZeroUsage`) fails when code outside the allowed files reads `measure.keySig` for a staff. That check is what keeps the change from leaking.

## 4. Steps

- T1 core (DONE): `Part.transposition` (no schema bump, like pageSetup), catalogue entries, interval helpers (`transposeKeyFifths`, `soundingOffsetSemitones`), tests.
- T2 layout (DONE): written key per staff, accidentals against the written key.
- T3 input paths (DONE): typed, clicked, ghost, grace, drag and reset-accidental use `staffKeySig`; `checkStaffKeyUsage` guards it.
- T4 playback and MIDI export (DONE): `buildSchedule` adds the sounding offset. The entry preview sound still uses the written pitch (fixed in T6).
- T5 MusicXML export and import (DONE): `<transpose>` after the clefs of the first measure, the written key per part; the import takes the concert key from the first non-transposing part, otherwise from the first part moved back by its interval; the `transposing-part` report remains only for an impossible interval.
- T6 UI (DONE): the parts dialog says how far a part sounds from its written pitch, the key dialog says it edits the concert key, the entry preview sound uses the staff pitch, i18n tr and en. The new-score dialog needed no change (the ensemble templates use the same presets).
- T7 acceptance (DONE in code, tests AC1 to AC4; the owner looked at the page in MuseScore and MiLaSi on 30.11.2026, the listening check is pending): an original clarinet-and-piano fixture (our own phrase, B-flat major concert), exported to MusicXML and MIDI and read back; the owner checks it in MuseScore (key signature, written notes, sounding pitch).
- T8 docs and feature-parity (DONE).

Status: M9b is complete in code (CI #143 to #149). Deviations from this note: no schema bump (D3; the field is optional, like `pageSetup`), and the entry preview sound is part of T6. Open: owner listening check of the clarinet and piano fixture (`npm run fixture:export` writes `.musicxml` and `.mid` to `tests/private`).

## 5. Decisions I need

(1) D1 and D2: written pitch stored, one concert key, derived written key per staff. (2) D8: paste keeps the written pitch in v1. (3) D9: no concert-pitch toggle in v1. (4) D4: horn F and alto sax E-flat go in as catalogue data in the same milestone. (5) Schema 8 (D3).
