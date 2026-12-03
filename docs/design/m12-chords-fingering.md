# Chord symbols and fingering numbers (milestone M12), design for approval

Status: APPROVED by the owner on 02.12.2026 (all six decisions of section 8 as recommended). M12-1 to M12-5 implemented, see section 10.

M10 added text marks, rehearsal marks and bowing; M11 made playback follow the score. M12 closes the two marks that M10 left out on purpose (`docs/design/m10-text-marks.md`, section 7): **chord symbols** (D#m, G#m in the owner's score "Sen Dökme Gözyaşını"; lead sheets) and **fingering numbers** (practice material for Melis: piano 1-5, flute and strings 0-4).

## 1. What the owner and the editions need

- **Chord symbols** above the staff, left-aligned with a note or rest: `C`, `Dm`, `G7`, `Cmaj7`, `F♯m7♭5`, `C/E`, `Bb`. Typed as text ("Am7", "F#m", "Bb/D"), shown with proper sharp and flat signs.
- **Fingering numbers** next to a notehead: one digit per note, and per tone of a chord (piano chords, double stops).
- Interchange: MusicXML `<harmony>` and `<fingering>` (MuseScore, Finale, Sibelius all write them); ABC `"Am"` chord annotations (already read today as a reported chord symbol) and the decorations `!1!` to `!5!`.
- Not in M12 (section 9): chord diagrams, figured bass (M14), roman numerals, nashville numbers, substitution fingering ("3-1"), fingering for plucked or string technique (p, i, m, a), playing chords back as accompaniment.

## 2. Decisions (D1 to D10), recommended

- **D1 Chord symbol = `BaseEvent.chordSymbol?: ChordSymbol`**, on a note or a rest, one per event (like `fermata`; copy, paste, delete and undo work without extra clean-up). `ChordSymbol { root: { step: PitchStep; alter: number }; kind: ChordKind; bass?: { step: PitchStep; alter: number } } | { text: string }`: the second form (kind "other") keeps what cannot be understood (`C7(b9)`, `N.C.`), 1 to 24 characters, so no file is ever refused or loses a symbol. `ChordKind`: major, minor, dominant7, major7, minor7, diminished, diminished7, half-diminished, augmented, sus4, sus2, major6, minor6, dominant9, power (a fifth, "C5"). The list is closed; a symbol outside it is stored as text.
- **D2 Typing.** `parseChordSymbol(text)` accepts the usual spellings: root `A`-`G` with `#`, `b`, `♯`, `♭`; `m`, `min`, `-`; `maj7`, `M7`, `Δ`; `7`; `m7`; `dim`, `°`; `dim7`, `°7`; `m7b5`, `ø`; `aug`, `+`; `sus4`, `sus2`; `6`, `m6`; `9`; `5`; and `/bass`. Anything else becomes the text form. `formatChordSymbol` writes the canonical display text (`Dm`, `Cmaj7`, `Gm7♭5`, `C/E`). A round trip `format(parse(x))` is stable.
- **D3 Display.** Letters only in v1 (`C D E F G A B`, with the sharp and flat drawn as the music font's accidentals, scaled to the text), regardless of the "Nota İsimleri" preference. Solfège names (`Do`, `Re minör`) are listed in section 9. Upright serif, a little larger than text marks.
- **D4 Layout.** A chord symbol is a layout item above the staff of its event, **left-aligned to the note column** (the lead-sheet convention), never centred. It joins the skyline of M7b-4/M7b-5: it sits clear of the notes, slurs, ornaments and fermatas of that staff, and the "above" text marks and the rehearsal box stack above it. Two symbols in neighbouring columns never overlap: the later one is pushed right (never dropped); symbol width counts toward column width like the text marks of M10 (D6 there).
- **D5 Fingering = `Pitch.fingering?: 0 | 1 | 2 | 3 | 4 | 5`**, so every tone of a chord has its own. Step 1 of M12 checks everywhere pitches are compared (ties, chord merge, equality in tests) so an extra optional field changes nothing; the field travels with the pitch through copy and paste, and is dropped when the pitch is changed to another one (a transposed note loses its finger on purpose).
- **D6 Fingering layout.** Automatic in v1. A single note: the digit above the note (below for staves whose clef is a bass clef), on the side away from the stem, clear of articulations and ornaments. A chord: each digit sits to the left of its notehead, small, in the chord's own column (shown only when set). Drawn with the music font's fingering glyphs (`fingering0` to `fingering5`, in the font metadata). Placement overrides are listed in section 9.
- **D7 Editing UI** (toolbar notations row, Turkish and English, same pattern as M10, no keyboard shortcuts in v1 so `SHORTCUTS.md` is untouched):
  - "Akor" button: a dialog with a text box and a live preview of how the symbol will be written (the parsed form, or "stays as typed" for the text form); applies to the selected event; the same dialog edits or removes an existing symbol. A short list of common symbols is offered as buttons for the key of the score.
  - "Parmak" button: a dialog with the six digits and "none"; for a chord it lists the tones (top to bottom) so each can get its own digit. Applies to the selected note.
- **D8 MusicXML.** Export: `<harmony><root><root-step>D</root-step><root-alter>1</root-alter></root><kind text="m">minor</kind><bass>…</bass></harmony>` before the note, and `<notations><technical><fingering>3</fingering></technical></notations>` per `<note>` (in a chord every tone is its own `<note>`). Import: `<harmony>` belongs to the next event that starts at or after its position (an `<offset>` inside a note moves it to the note it falls in; none found: reported); kinds outside the list, or `<degree>` alterations, become the text form from the `text` attribute or a composed name and are reported once as `chord-symbol-simplified`; `<fingering>` with a single digit 0-5 sets the pitch's finger, any other content is reported (`fingering-unsupported`). Round trip tests as in M9. The existing report entries for harmony and fingering go away.
- **D9 ABC.** Import: `"Am"`, `"F#m7"`, `"C/E"` become chord symbols through the parser (text form when not understood); annotations that start with `^`, `_`, `<`, `>` or `@` keep going to text marks as in M10; `!1!` to `!5!` and `!0!` become fingering of the next note's top tone. Export: chord symbols as `"Am"` before the note (the text form as written); fingering as `!1!` to `!5!` (only for single notes, ABC has no per-tone place: for chords the top tone's finger is written and the export dialog hint says so). MIDI export and playback: nothing.
- **D10 No schema bump.** Both fields are optional; the validator checks the enumerations and the text length (precedent: `texts`, `bowing`). Old files are byte-identical; new files open in the previous version without these marks (nothing breaks).

## 3. Model, validation, commands, copy and paste

- `src/core/model.ts`: the types above. `src/core/chordSymbol.ts` (pure): `parseChordSymbol`, `formatChordSymbol`, `chordSymbolText`.
- Validator errors: `invalid-chord-symbol` (bad step, alter outside -2..2, unknown kind, empty or longer than 24 for the text form), `invalid-fingering`.
- Commands in `src/core/notationCommands.ts`: `setChordSymbol(eventId, text | undefined)` (parses; returns the score unchanged for text over 24 characters), `setFingering(eventId, pitchIndex, finger | undefined)`; both undoable.
- Copy and paste: the chord symbol and the fingers travel with the event. Deleting a note deletes both. A tie does not copy a chord symbol to the tied note (it stays on the first event). "Notasyonu temizle" leaves both (as it does for text marks).

## 4. Steps

- M12-1 core: types, `chordSymbol.ts` with the parser and its table tests, validation, commands, pitch-comparison audit, tests.
- M12-2 layout and render: chord symbol items (skyline), fingering items, regression gallery cards, snapshot update.
- M12-3 UI: the two dialogs and buttons, i18n, tests.
- M12-4 MusicXML export and import (round trip, reports).
- M12-5 ABC import and export.
- M12-6 acceptance: one original CC0 lead-sheet phrase (four bars, with `D♯m`, `G♯m`, `Cmaj7`, `G7/B`) and one original piano phrase with fingering of single notes and chords, played in both directions through MusicXML and ABC; the owner compares with his score "Sen Dökme Gözyaşını" on screen (the file itself stays local, never committed) and checks the files in MuseScore; gap tables, `feature-parity.md` and `KNOWN_ISSUES.md` updated.

## 5. Tests (names by step)

- Core: a table of about 60 spellings parses to the expected symbol and formats back stably; `Bb`, `B♭` and `A#` are different roots; unknown input becomes the text form; a symbol and a finger are set, replaced and removed with undo; pasted notes keep both; a transposed pitch loses its finger; the validator rejects bad values.
- Layout: a chord symbol starts at the x of its note column and sits above the notes of its staff; a high note or an ornament lifts it; two long symbols in neighbouring columns do not overlap; "above" text marks stack above it; a finger sits above a single note and left of each tone of a chord; bass-clef staves put it below.
- UI: each dialog renders in both languages, applies, edits and removes; the preview follows the typing.
- Interchange: MusicXML and ABC round trips for the fixtures; the reports no longer list harmony or fingering for ordinary cases.

## 6. Risks

- Pitch comparisons that use deep equality would see a finger as a different pitch (tie matching, chord merge): the audit in M12-1 comes first, with a test per place found.
- Left-aligned symbols over a crowded bar need the push-right rule; a gallery card with the worst cases guards it.
- `<harmony>` offsets in real files are loose; attaching to the nearest event start is a v1 approximation and is reported when nothing fits.
- Transposition: a part's transposition and the "transpose selection" commands (if they exist) must say what happens to chord symbols; v1 keeps symbols as typed (concert pitch, as printed) and does not move them. This is written into `KNOWN_ISSUES.md`.

## 7. Where the work is reused

Text mark layout and skyline integration (M10), the dialog and button pattern (M10-3), MusicXML and ABC mark handling (M10-4, M10-5), the glyph path filter (`scripts/buildGlyphPaths.mjs` picks up the fingering glyphs and the accidentals used in chord symbols).

## 8. Decisions I need

(1) D1: chord symbols are structured (root, kind, bass) with a text fallback (recommended), or only free text. (2) D3: letters only in v1, solfège names later. (3) D5/D6: one finger 0-5 per pitch, placed automatically. (4) D7: the two dialogs and no shortcuts in v1. (5) D9: ABC fingering writes only the top tone's finger for chords. (6) Playback ignores both in v1; playing chords back as accompaniment is a later idea, not part of M12.

## 9. Not decided here, for later

Solfège chord names, chord diagrams, roman and nashville numbers, substitution fingering, finger placement overrides, picking-hand fingering, chord playback, automatic chord detection, transposing symbols with the notes.

## 10. Progress

- **M12-1** (core): `ChordSymbol`, `ChordKind`, `Finger` and the fields `BaseEvent.chordSymbol` and `Pitch.fingering` in `model.ts`; `src/core/chordSymbol.ts` (`parseChordSymbol`, `formatChordSymbol`, validity checks); validator codes `invalid-chord-symbol` and `invalid-fingering`; commands `setChordSymbol` (typed text over 24 characters is cut, as with text marks, not refused) and `setFingering`. The pitch-comparison audit found only field-by-field comparisons (ties, chord merge, layout ties), so a finger changes none of them; two places were changed: `transposeOctave` and a paste split across a bar line drop the finger (`withoutFingering` in `pitch.ts`), and a split paste keeps the chord symbol on its first slice only. The layout cache key (`eventsHash`) gets the finger in M12-2, where fingering is drawn. Tests CS1-CS11.
- **M12-2** (layout and render): chord symbols and fingering numbers are layout items made in the mark pass (`markLayout.ts`), so ScoreView, page view and print draw them without extra code and the skyline spacing sees them. Chord symbol: upright serif text (1.7 staff spaces, sharp and flat as the Unicode signs of the text font), left edge at the notehead column, stacked above the bow sign and below the "above" text marks; neighbours are pushed right, never overprinted; the rehearsal box lifts over it. Finger: a Bravura `fingering0..5` glyph (six glyph paths added to `glyphPaths.generated.ts`); one tone: above the note (below on a staff that starts with a bass clef); chord: left of each notehead, left of its accidental when it has one (the noteheads are matched to the pitches in the same low-to-high order the measure layout uses). The digits are placed after the measure layout, but a chord with finger numbers gets extra room left of its noteheads in the measure layout (1.3 staff spaces at the start of a bar, 1.0 elsewhere) and the layout cache key includes it. After the owner's check on screen (02.12.2026): chord symbols of one staff in one system now stand on one line (the highest any of them needs), the marks stacked above move up with them, and the digits no longer touch the bar line. Gallery card 39. Tests CL1-CL13, CR1-CR2; the gallery snapshot of the new card is created by `npx vitest run -u`.
- **M12-3** (interface): toolbar buttons "Akor" / "Chord" (any selected note or rest) and "Parmak" / "Finger" (a selected note) in the notations row, no keyboard shortcuts. `ChordSymbolModal`: a text box, a live preview in canonical form (`D#m` shows as `D♯m`) with "understood as a chord" or "not a known chord: kept as text", buttons for the chords of the key of the measure (I, ii, iii, IV, V, V7, vi, `commonChordTexts`), Remove only when the note has a symbol; Enter applies. `FingeringModal`: a row per tone (highest first) with 0-5 and "none"; one undo step through the new command `setFingerings`. State in `useAppChords`. Tests CU1-CU6.
- **M12-4** (MusicXML): export writes `<harmony>` (root, `kind` with the suffix as `text`, `bass`, `staff`) before the note it belongs to; a symbol kept as text is written as kind `other` with the text and an empty `root-step text`. Fingering goes into `<technical><fingering>` per tone. Import maps the 15 kinds and the usual names of other programs; an unknown kind becomes text and is reported once with a count (`chord-symbol-simplified`, also for `<degree>`); a `none` kind is text `N.C.` whatever root the file gives. A harmony belongs to the first event of its staff at or after its position (with `<offset>`); with none, or a second one for the same event, it is reported (`chord-symbol-unattached`). A finger outside 0-5 or a non-numeric one is reported (`fingering-unsupported`). The old `chord-symbols` report is gone from MusicXML import (ABC import no longer has it either). Tests MH1-MH10.
- **M12-5** (ABC): a quoted string before a note that does not start with `^ _ < > @` is the chord symbol of that note or rest (read with the same parser as the dialog, so `Bb/D` and `F#m7b5` work; a second symbol for the same event is reported with `chord-symbol-unattached`). `!0!` to `!5!` is the finger of the next note, for a chord of its top tone; on a rest it is reported (`fingering-unsupported`). Export writes the symbol in ASCII (`#`, `b`) in quotes before the note, a measure rest with a symbol is written as `z` and not `Z`, and one `!n!` per note (chord: top tone only; the export dialog says so). The old `abc-chord-symbol` report and its text are removed. Tests AC1-AC8.
