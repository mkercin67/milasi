# Piano pedal and figured bass (milestone M14), design for approval

Status: CLOSED 05.12.2026 (owner "kabul"; CI #204-#206 green; the pedal was tried in the app and the pedal button fix of #206 followed). Approved 05.12.2026 ("önerilenle kabul", all three recommendations of section 7). Written 05.12.2026. Progress: M14-1 core done (types, `figuredBass.ts`, validation, commands, clean-up, paste; tests FB1-FB7, PD1-PD8, B619-B633). M14-2 layout and render done (`src/layout/belowMarks.ts`, gallery card 40, tests LB1-LB7, PL1-PL5, BR1, B634-B646). M14-3 interface done ("Rakam" dialog, "Pedal" button with style choice, `togglePedal`; tests TP1-TP5, BU1-BU5, B647-B656). M14-4 playback done (`src/playback/pedal.ts`: notes ring on until the pedal comes up in the live player and the audio export, controller 64 in the MIDI file; tests PP1-PP10, B657-B666). M14-5 MusicXML done (`figuredBassXml.ts`, export and import in `export.ts` and `import.ts`; tests MX1-MX11, B667-B677). Closed.

M12 added chord symbols and fingering; M13 gave playback a real sound. M14 adds the two marks the editions of piano and Baroque music cannot do without, and that earlier notes put off on purpose (`docs/design/feature-parity.md`, `m9-musicxml.md` section on what is not written, `m11-playback.md`): the **piano pedal** and the **figured bass** (continuo numbers).

## 1. What the editions need

- **Pedal.** "Ped." where the right pedal goes down and "✱" where it comes up, or a bracket line under the staff with a hook at the end; a pedal change inside a long line (up and down again at the same place). Always under the lower staff of the piano.
- **Figured bass.** Numbers (and accidentals) stacked under a bass note: `6`, `6 4`, `7`, `♯`, `♭6`, `4 3`, `6 5 3`. Written under the bass staff, left-aligned with the note.
- Interchange: MusicXML `<pedal>` (in `<direction>`) and `<figured-bass>`; MuseScore, Finale and Sibelius write both.
- Not in M14 (section 9): soft and sostenuto pedals, half pedal, playing the figures back as a realized accompaniment, figure continuation lines, figured bass above the staff.

## 2. Decisions (D1 to D10), recommended

- **D1 Pedal = `Staff.pedals?: Pedal[]`**, next to `slurs` and `hairpins`. `Pedal { id; startEventId; endEventId; style?: 'text' | 'line' }`: pedal down at the start of the first event, up at the end of the last event (same staff, start before or equal to end, like a hairpin). `style` absent means `'text'`. A pedal is stored on the staff where it was entered and drawn under that staff.
- **D2 Pedal change.** Two pedals where the second starts on the event on which the first ends are a change: drawn as "✱" and "Ped." at one place (text style) or as a line with a notch (line style). No third type, so nothing special in the model or in the file formats.
- **D3 Pedal layout.** Below the staff of the pedal, on the skyline of the bottom side (M7b-4/M7b-5), clear of lyrics and of the figured bass. Text style: the music font's pedal glyphs (`keyboardPedalPed`, `keyboardPedalUp`) at the start and the end, left-aligned with the note column. Line style: a horizontal line from the start glyph to the end, with an upward hook at the end (a notch at a change). A pedal that crosses a system break is drawn as two pieces: the first has no end mark, the second no "Ped." (a line carries over, as slurs and hairpins do today).
- **D4 Pedal playback.** The sounds already ring on: from the start of the pedal to its end, a note keeps sounding until the pedal comes up (its release is moved to the pedal end, if that is later than the end of the note). This is done where the triggers are built for the player, so it works for the built-in synth, the SoundFont engine and the WAV export alike, without a new engine function. The pedal acts on the part that holds its staff, whatever that part's sound (a user who puts a pedal there gets it). MIDI export writes the standard sustain controller (CC 64: 127 down, 0 up) on the part's channel and keeps the written note lengths.
- **D5 Figured bass = `BaseEvent.figuredBass?: FiguredBass`**, on a note or a rest, one per event (like `chordSymbol` and `fermata`, so copy, paste, delete and undo need no extra clean-up). `FiguredBass { figures: Figure[] }`, one to four figures from top to bottom; `Figure { number?: 1 to 15; accidental?: 'sharp' | 'flat' | 'natural' | 'double-sharp' | 'double-flat'; modifier?: 'plus' | 'slash' }` with at least a number or an accidental. A figure the parser does not understand is not kept (the dialog says so); nothing else in the file is refused.
- **D6 Typing.** `parseFiguredBass(text)` takes figures separated by a space or a slash: `6`, `6 4`, `#`, `b6`, `4 3`, `7+`, `6\` (slash through the six), `#6 4`. `n` is a natural. `formatFiguredBass` writes the canonical text; the round trip `format(parse(x))` is stable.
- **D7 Figured bass layout.** A layout item below the staff of its event, left-aligned with the note column, figures stacked with one line spacing between them, the first figure nearest the staff. Digits and signs are the music font's own figured-bass glyphs (`figbass0` to `figbass9`, `figbassSharp`, `figbassFlat`, `figbassNatural`, `figbassDoubleSharp`, `figbassDoubleFlat`, `figbassPlus`, the stroked 5, 6 and 7 for the slash). It sits on the skyline of the bottom side: below the staff and its lyrics, above the pedal. Two neighbouring figure stacks never overlap: the later one is pushed right (never dropped); width counts toward column width like chord symbols.
- **D8 Editing UI** (toolbar notations row, Turkish and English, as in M10 and M12; no keyboard shortcuts in v1 so `SHORTCUTS.md` is untouched):
  - "Pedal" button: with a range of events selected (the way the hairpin buttons work) it puts a pedal on the staff; the same button over an existing pedal removes it; a second small choice switches the style between "Ped. ✱" and the line. For a piano, the pedal goes on the lower staff of the part, whichever staff the selection is in.
  - "Rakam" (figured bass) button: a dialog with a text box and a live preview of how the figures will be written, applies to the selected note; the same dialog edits or removes it. A short list of common figures (`6`, `6 4`, `7`, `♯`, `♭`, `4 3`, `6 5`) is offered as buttons.
- **D9 MusicXML.** Export: `<direction placement="below"><direction-type><pedal type="start" line="no|yes"/></direction-type></direction>` at the start tick and `type="stop"` at the end (a change is a `type="change"` where one ends and the next starts); `<figured-bass><figure><prefix>sharp</prefix><figure-number>6</figure-number></figure></figured-bass>` before the note it belongs to. Import: `<pedal>` start, stop and change become pedals in the staff of the direction (`<staff>` element) or the lower staff when none is given; a start without a stop ends at the last event of the part and is reported once (`pedal-unclosed`); `continue` and unknown attributes are dropped silently; `<figured-bass>` becomes figures (`<extend>`, `<parentheses>` and `<suffix>` forms outside the list are reported once as `figured-bass-simplified`). The existing report entries for pedal and figured bass go away. Round trip tests as in M9.
- **D10 No schema bump.** Both fields are optional; the validator checks them (`invalid-pedal`: event ids not found, not in the same staff or start after end; `invalid-figured-bass`: number outside 1 to 15, more than four figures, empty figure). Old files are byte-identical; new files open in the previous version without these marks. ABC has no place for either: nothing is written and nothing is read.

Decided while building M14-2 (details of D2, D3 and D7):
- A pedal whose last event is the first event of another pedal is a change: the first one comes up at the start of that event (not at its end), the next goes down right after it. M14-4 plays it that way.
- Rows under a staff, top to bottom: lyrics, figured bass, pedal; all of them also stay under the lowest note, stem or ledger line of the staff in that system. Room is added between systems only when the figures and the pedal need more than the usual gap (`scanBelowMarks`).
- Text style over a system break draws "Ped." in the first system and the up sign in the last, nothing in between; the line style is drawn in every system it crosses.
- The slash is drawn with the music font's stroked 2, 4, 5, 6, 7 and 9; other numbers with a slash are stored and drawn plain.

## 3. Model, validation, commands, copy and paste

- `src/core/model.ts`: the types above. `src/core/figuredBass.ts` (pure): `parseFiguredBass`, `formatFiguredBass`.
- Commands in `src/core/notationCommands.ts`: `addPedal(staffId, startEventId, endEventId, style)`, `removePedal(pedalId)`, `setPedalStyle`, `setFiguredBass(eventId, text | undefined)`; all undoable.
- Copy, paste and delete: figures travel with the event; deleting a note deletes its figures. A pedal follows the same rules as a hairpin (copied when both of its events are in the copied range, removed when one of its events is deleted). "Notasyonu temizle" leaves both, as it does for chord symbols.

## 4. Steps

- M14-1 core: types, `figuredBass.ts` with the parser and its table tests, validation, commands, tests.
- M14-2 layout and render: pedal and figured bass items on the bottom skyline, the glyph list for the glyph generator, regression gallery cards, snapshot update.
- M14-3 UI: the two buttons and the dialog, i18n, tests.
- M14-4 playback: the pedal at trigger level (SoundFont, built-in synth, WAV export), CC 64 in MIDI export, tests.
- M14-5 MusicXML: export, import, round trips, report entries, docs (`feature-parity.md`, `m9-musicxml.md`, user guide).

Decided while building M14-5 (MusicXML):
- Pedal export: `<direction placement="below"><direction-type><pedal type="start|change|stop" number="n" line="yes|no" sign="yes"/>`. The start (and the change) is written before the first note of the pedal, the stop after its last note. A pedal that ends where another starts is one `change` (the number is kept), not a stop and a start. `line="yes"` is the line style, `line="no"` the "Ped." style. The direction carries the staff number of the staff the pedal is on.
- Pedal import: a pedal goes on the last staff of the part whatever staff the direction names (the pedal acts on the whole part, D4). Start = first event at or after the position; stop = last event that ends at or before the position; change = stop on the event at the position and start of the next on the same event. A pedal never released, or a release without a start, is reported once with a count (`pedal-unclosed`); `continue` is ignored; other types go to `direction-unsupported`.
- Figured bass export: `<figured-bass>` before the note, one `<figure>` per figure with `<prefix>` (accidental; the double flat is `flat-flat`), `<figure-number>`, `<suffix>` (`plus` or `backslash`), and the length of the event in `<duration>` (it does not move the position).
- Figured bass import: the figures go to the first event of the last staff at or after the position. A file figure is kept as far as the model holds it; an accidental after the number is moved before it, a number past 15 or a fifth figure is dropped, `<extend>` is ignored, and any of this is reported once with a count (`figured-bass-simplified`). Figures with no event to stand on, or a second set on the same event, are reported (`figured-bass-unattached`). The old `figured-bass` report is gone.

Every step ends with `npm run check`, the owner's CI run and, for the visible steps, a look at the result in the browser (a small piano piece with pedals and a Baroque bass line with figures; both are our own, nothing from an edition is used: `docs/CORPUS_POLICY.md`).

## 5. Tests (plan)

Parser and formatter tables (all spellings of D6, round trip); validation of both fields; commands with undo; pedal change detection (D2); layout: pedal and figures clear of lyrics, of each other and of the staff, left-aligned, system break pieces; determinism; playback: a short note under a pedal keeps sounding until the pedal end, a note outside does not; MIDI export has CC 64 at the right ticks; MusicXML round trips and the reports of D9.

## 6. Risks

- The bottom skyline now carries lyrics, figures and pedals: the order (staff, lyrics, figures, pedal) must hold in a grand staff and in a part with several verses. The layout tests of M14-2 pin the order.
- Pedal release at trigger level changes the length of the heard notes: the offline render and the live player must use the same function, with one test that compares them.

## 7. What the owner decides

1. Whether D4 (notes ring on under the pedal, in all parts) is what he wants, or only in piano parts. Recommended: all parts (simpler, and a pedal over a non-piano staff is the user's choice).
2. The default pedal style: "Ped. ✱" (recommended, the usual in piano editions) or the line.
3. Whether the figured bass number range 1 to 15 and four figures are enough. Recommended: yes.

## 8. Left out on purpose

Soft (una corda) and sostenuto pedals, half pedal and its depth, pedal in MIDI import, figure continuation lines and brackets, figures above the staff, realization of the figures as playback, roman numerals (named in M12 as later), ABC support.
