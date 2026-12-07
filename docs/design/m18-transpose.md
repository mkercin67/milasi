# M18: transpose the whole score by an interval

Status: BUILT 06.12.2026 (roadmap `roadmap-m17-m29.md`; one open musical question for the owner, see the end).

**What:** toolbar button "Aktar" opens a dialog: direction (up or down) and an interval (minor second to octave). Applying
moves every pitched part: notes, chord notes, grace notes, key signatures of all measures (also custom makam and folk
signatures) and chord symbols (root and bass). Percussion parts stay. Undo is one step. Code: `src/core/transposeScore.ts`,
dialog `src/ui/app/modals/TransposeModal.tsx`.

**An interval** is a pair: letter steps and semitones (a major third up is 2 and 4), the same pair MusicXML uses. The new
letter is the old one moved by the steps; the new alteration is the old one plus the semitones the interval needs beyond
the natural notes (C up a major third is E; E up a major second is F sharp). Key signatures move by the matching number of
fifths and wrap to the enharmonic key beyond seven signs.

**Koma values** keep their deviation: B with 4 komas flat up a perfect fourth is E with 4 komas flat. A result that has no
sign in the score's sign set (AEU or folk) is **refused**, never rounded: the dialog says how many values would lose their
sign and the button is disabled. The same holds for a custom key signature. Notes that would leave the piano range
(MIDI 21 to 108) are refused the same way. Nothing changes in a refused transposition.

**Not in M18:** transposing only a selection by an interval (the existing semitone keys still do that), changing the
sounding pitch of a transposing instrument (a transposing part keeps its written interval), figured bass.

**Tests:** TS1-TS8 (`tests/core/m18_transpose_score.test.ts`, B809-B816), TU1-TU3 (`tests/turkish/m18_transpose_ui.test.tsx`, B817-B819).

**Open question for the owner (Turkish practice):** the model writes the natural notes in twelve-tone steps and the koma
signs on top. Real Turkish transposition (aktarım) counts in komas (a perfect fifth is 31 komas, a whole tone 9, a
semitone between E and F 4). Moving a Rast key signature by a fourth works with this rule; by a fifth, a koma value
lands between two signs (0.5 koma) and is refused. If the owner wants real koma-interval transposition, it needs a
table of intervals in komas from a named source, as a later step.

**Answered 07.12.2026:** the owner asked for it; it is built as M30 (`m30-koma-transpose.md`), a koma mode next to this semitone mode.
