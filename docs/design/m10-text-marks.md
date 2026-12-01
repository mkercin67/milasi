# Text marks, rehearsal marks and bowing signs (milestone M10), design for approval

Status: APPROVED by the owner on 30.11.2026 (all five decisions of section 8 as recommended; chord symbols and fingering numbers are candidates for the milestone after M11). M10-1 implemented (CI #152 green). M10-2 (layout and render) implemented (CI #153 green). M10-3 (dialogs, buttons, i18n) implemented (CI #154 green). M10-4 (MusicXML) implemented (CI #155 green). M10-5 (ABC) implemented (CI #156 green). M10-6 (acceptance) implemented (CI green). Owner check on screen done 01.12.2026 (rehearsal box square, centred on the barline and clear of the notes; time signatures stay in place at 75, 100, 150 and 200 % zoom): **CLOSED**.

M9 and M9b are closed (30.11.2026). M10 closes the marks the editions print that MiLaSi cannot hold yet (`docs/review/m7c-9-meditation-gaps.md`: rehearsal marks A and P, down-bows; `docs/KNOWN_ISSUES.md`: text expressions) and the matching MusicXML and ABC import reports.

## 1. What the owner and the editions need

- **Text expressions**: "dolce", "espr.", "cantabile", "poco a poco cresc.", "pizz.", "arco", "rit.", "a tempo". Free text, italic, above or below the staff, tied to a note.
- **Rehearsal marks**: a boxed letter (A, P) above the top staff at a bar line. The owner's own score "Sen Dökme Gözyaşını" uses boxed **section names** ("Giriş · Bağlama", "Kıta 1"), so the text is free, not only letters.
- **Bowing signs**: down-bow and up-bow above or below a note (Méditation, mm. 148 and 149).
- Not in M10 (listed in section 9): chord symbols (D#m, G#m in the owner's score), fingering numbers, extension lines after "cresc.", multi-measure rests.

## 2. Decisions (D1 to D10), recommended

- **D1 Text expression = `TextMark` on the event.** `BaseEvent.texts?: TextMark[]` with `TextMark { text: string; style: 'expression' | 'technique' | 'plain'; placement: 'above' | 'below' }`. It belongs to a note or a rest like `fermata`, so copy, paste, delete and undo already work and nothing can dangle (a staff-level list pointing at event ids, like hairpins, would need extra clean-up). At most 4 marks per event, 1 to 64 characters, no line breaks.
- **D2 Styles**: `expression` (italic serif: dolce, espr., poco a poco cresc.), `technique` (italic serif, same face: pizz., arco, con sord.; kept as its own style so a later playback milestone can read it), `plain` (upright serif: "Allegro", "Fine"). Default placement: above. The default style of a new mark is `expression`.
- **D3 Rehearsal mark = `MeasureDef.rehearsal?: string`** (1 to 24 characters). Drawn once per system in a rectangle above the top staff at the start of that measure, above the tempo text, at the barline (centred over the first note column if the measure is at the start of a system). Letters can be filled in automatically ("next letter": A, B, C, ...), but any text is allowed (section names). One per measure.
- **D4 Bowing = `NoteEvent.bowing?: 'down' | 'up'`**, one per note (like `ornament`). SMuFL `stringsDownBow` and `stringsUpBow`, above the notehead by default, drawn above the staff when the stem points down and above the stem tip when it points up, like the articulations of M6b. Playback ignores it.
- **D5 No schema bump.** All four fields are optional (precedent: `pageSetup`, `layoutSettings`, `transposition`). The validator checks lengths and the enumerations.
- **D6 Layout.** The marks are new layout items that join the skyline spacing of M7b-5, so they push staves apart instead of overlapping (text above a staff is placed above the notes, articulations, tempo text and slurs of that staff; below: under the notes and dynamics). Rehearsal boxes sit above everything else of the system. A mark is centred on its note column, never moved by the justification. Width counts toward the column width only when it is wider than the column (the wider of the mark and the note decides, so a long "poco a poco cresc." does not collide with the next mark: marks that would overlap are pushed to the right, never dropped).
- **D7 Editing UI** (toolbar row of notations, i18n Turkish and English):
  - "Metin" button: a dialog with a list of common expressions (dolce, espr., cantabile, legato, pizz., arco, rit., a tempo, poco a poco cresc., poco a poco dim.), a free text box, the style (italic expression, technique, plain) and the placement (above, below); applies to the selected note or rest; the same dialog edits or removes an existing mark of that event.
  - "Prova işareti" button: a dialog with the text (the next letter is suggested), applies to the measure of the cursor or selection; the same dialog edits or removes it.
  - "Yay aşağı" and "Yay yukarı" buttons: toggle on the selected notes (and on a range), like the articulation buttons.
  - No keyboard shortcuts in v1 (the shortcut table and its check stay as they are).
- **D8 MusicXML.** Export: `<direction placement="above|below"><direction-type><words font-style="italic">…</words></direction-type></direction>` before the note; `<rehearsal enclosure="rectangle">` in a direction at the start of the measure; `<notations><technical><down-bow/>` and `<up-bow/>`. Import: `<words>` that is not a tempo becomes a text mark of the next note (style by `font-style`; the `text-expressions` report goes away, except for texts longer than 64 characters and for text with no note after it), `<rehearsal>` becomes the measure's rehearsal mark, `<down-bow/>` and `<up-bow/>` become bowing (the other `<technical>` children stay reported). Round trip tests as in M9.
- **D9 ABC.** Import: `"^text"` and `"_text"` annotations become text marks (above, below), `!downbow!` and `!upbow!` (also the `u` and `v` shortcuts) become bowing; plain `"Am"` stays a reported chord symbol. Export: text marks as `"^text"` and `"_text"`, bowing as `!downbow!` and `!upbow!`; a rehearsal mark is written as `"^text"` above the first note of its measure (ABC has no boxed mark; the export dialog hint says so). MIDI: nothing.
- **D10 Playback** does not change in v1 ("pizz." and "arco" will change the sound in M11, which can read the `technique` style).

## 3. Model, validation, copy and paste

- `src/core/model.ts`: the types above. `validate.ts`: errors `invalid-text-mark` (empty, longer than 64, more than 4, line break, bad style or placement), `invalid-rehearsal` (empty or longer than 24), `invalid-bowing`.
- Commands (`src/core/notationCommands.ts`): `setTextMarks(eventId, marks)`, `setRehearsal(measureId, text | undefined)`, `toggleBowing(eventId, 'down' | 'up')`; all go through the usual undo.
- Copy and paste: texts and bowing travel with the event (like fermata and ornament). The rehearsal mark stays with its measure (like tempo and repeats).
- Deleting a note deletes its marks. Splitting or merging events by ties does not duplicate them (the mark stays on the first event).

## 4. Steps

- M10-1 core: types, validation, commands, tests.
- M10-2 layout and render: text marks, rehearsal box, bowing glyphs, skyline integration, regression gallery card, snapshot update.
- M10-3 UI: the three dialogs and buttons, i18n, tests.
- M10-4 MusicXML export and import (round trip, reports).
- M10-5 ABC import and export.
- M10-6 acceptance: the Méditation fixtures get the rehearsal marks A and P and the down-bows of the gap list; one small original fixture with "dolce", "poco a poco cresc.", "pizz.", "arco"; the owner compares with the scans on screen and checks the files in MuseScore; the gap tables and `feature-parity.md` are updated.

## 5. Tests (names by step)

- Core: marks are validated, set, replaced and removed with undo; pasted notes keep their marks; the rehearsal mark stays at its measure.
- Layout: a text mark sits centred over its note column and above the notes of its staff; two long marks in neighbouring columns do not overlap; the rehearsal box is above the tempo text and drawn once per system; a bow sign is on the correct side of a stem-up and a stem-down note; staves move apart when a mark needs room.
- UI: each dialog renders in both languages, applies, edits and removes.
- Interchange: MusicXML and ABC round trips for the fixtures; the reports no longer list `text-expressions` for ordinary words.

## 6. Risks

- The mark width and the column width interact with the note spacing set on 30.11.2026 (`columnSpacing`); the push-right rule of D6 keeps the columns as they are.
- Skyline spacing is the place most likely to need tuning; a gallery card with every combination guards it.
- Many imported scores carry words in directions (tempo changes, "rit."); the importer must not turn a metronome mark or a tempo word into a text mark: the existing tempo rule stays first.

## 7. Not decided here, for later

Chord symbols (own milestone, a new text kind above the staff with its own layout and MusicXML `<harmony>`), fingering numbers, extension lines (cresc. ---), text on the staff level with free x position, and mark styling (font, size).

## 8. Decisions I need

(1) D1: text marks live on the event (recommended) or in a staff-level list. (2) D3: the rehearsal mark is free text up to 24 characters, boxed. (3) D7: the three dialogs and no shortcuts in v1. (4) D9: a rehearsal mark leaves ABC as a text annotation. (5) Section 7: chord symbols and fingering numbers stay out of M10 (the owner's score has chord symbols; fingering matters for Melis, both are candidates for the next milestone after M11).
