# M20: octave lines (8va, 8vb, 15ma, 15mb)

Status: BUILT 06.12.2026 (roadmap `roadmap-m17-m29.md`; decided by the project lead, no open choice).

**What:** a line over a range of notes that tells the player to play an octave (or two) higher or lower than written.
`8va` and `15ma` are written below and sound higher, `8vb` and `15mb` are written above and sound lower. The toolbar has
four buttons (select at least two notes, press again to remove, press another type to change it).

**Decision: the model stores the SOUNDING pitch.** The line is an `Ottava { id, type, startEventId, endEventId }` in
`Staff.ottavas` (like hairpins). Playback, transposition, MusicXML pitches, ABC and the koma data all keep working on the
sounding pitch with no change. Only the drawing moves the notes: `applyOttavaWritten` (`src/layout/ottavaLayout.ts`) makes
a copy of the score in which the notes under a line carry their written pitch, and the ordinary layout does the rest (staff
position, ledger lines, stems, beams). The score is never changed by the layout.

**Which notes are under a line:** by time, not by id list. Every note of that staff (all voices) that starts inside the
tick range from the start of the first event to the end of the last event. Grace notes follow their main note. Lines may
overlap; their octaves add up.

**Drawing:** the label (italic "8va") at the start, a dashed line (`dash` field on `line` items, drawn by the SVG, string
SVG and React renderers) and a short hook at the end that points toward the notes. Above the staff for 8va and 15ma, below
for 8vb and 15mb, clear of the highest or lowest note of the range. A line across a system break is cut in two, the second
part without a label and the first without a hook.

**Mouse entry:** a click or hover under a line is on the written position, so the pitch is converted to the sounding pitch
(`ottavaOctavesAt`), and the status bar shows the sounding pitch. Keyboard entry (letter keys) always means the sounding
pitch. Dragging a note moves it by steps, so it needs no conversion.

**Editing:** deleting an end event removes the line (same cleanup as hairpins, five sites); the validator rejects a line
with an unknown type, a missing end event or an end that does not follow the start.

**Not in M20:** MusicXML `<octave-shift>` (export writes the sounding pitch and no line; import ignores it, so a score from
other programs shows the sounding pitch without the line) is the planned follow-up M20b; a note entered at the very end of
a line is outside it; no line over a multi-measure rest.

**Tests:** OT1-OT8 (`tests/layout/m20_ottava.test.ts`, B826-B833).
