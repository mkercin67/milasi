# M22: arpeggio, glissando, trill extension line

Status: BUILT 06.12.2026 (roadmap `roadmap-m17-m29.md`; decided by the project lead, no open choice).

All three are drawn as thin filled shapes in the overlay that already draws slurs, hairpins and tuplet brackets
(`src/layout/lineMarkLayout.ts`), so the screen view, the page view and the print show them without new item kinds.

**Arpeggio.** `NoteEvent.arpeggio: 'roll' | 'up' | 'down'`, only on a chord (two or more pitches). A wavy vertical line
left of the chord from the lowest to the highest notehead; `up` and `down` add an arrowhead at that end. It stands one
space and, when a pitch has an accidental, a further 1.3 spaces left of the notes (an approximation: it is not measured
against the real accidental column). Toolbar: three buttons; pressing the same one removes it, another replaces it.
**Playback** rolls the chord: lowest note first for `roll` and `up`, highest first for `down`, 0.04 s between notes
(shorter on short chords), every note still ends where the chord ends.

**Glissando.** `NoteEvent.glissando: 'straight' | 'wavy'` on a note: a line from this note to the next note of the same
voice (across a barline too), leaving from the side of the notehead that faces the next note. Not drawn when the next note
is in another system or too close (under half a space), and not drawn on the last note of a voice. Playback ignores it.

**Trill line.** `Staff.trillLines: { id, startEventId, endEventId }` (a span, like hairpins and octave lines; the cleanup of
deleted events and the validator are the same). Adding one over a range also puts the trill sign on the first note; the wave
starts after the sign and runs to the right edge of the last event, and across a system break it is cut in two. Pressing the
button again removes the line and keeps the sign. Playback is unchanged: the trill sign plays on its own note only.

**Not in M22:** MusicXML/ABC export and import of these marks (`<arpeggiate>`, `<glissando>`, `<wavy-line>`; export writes
none, import ignores them), a glissando text ("gliss."), a trill line with an accidental over the sign, playback of a
trill over the whole line, chords whose seconds are displaced (the arpeggio may touch the shifted notehead).

**Tests:** AR1-AR3, GL1, TL1, TL2, VL1 (`tests/layout/m22_line_marks.test.ts`, B847-B853).
