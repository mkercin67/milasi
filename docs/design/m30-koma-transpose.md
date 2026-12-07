# M30: transpose by an interval counted in komas

Status: BUILT 07.12.2026 (the owner chose the recommended design: a "koma" mode next to the semitone mode of M18).

**Why:** the model writes natural notes in twelve-tone steps and the koma signs on top. The M18 semitone interval is
right for Western pieces but a makam piece moved by a fifth could land on half a koma (B with 4 komas flat up a fifth
gave 0.5 koma, no sign) and was refused. In Arel-Ezgi-Uzdilek (AEU) practice the interval is counted in komas.

**What:** the transpose dialog has two modes: "Yarim ses (Bati)" (M18, unchanged, default) and "Koma (Turk muzigi)".
In koma mode the intervals are listed in komas (seconds 4, 5, 8, 9; thirds 13, 14, 17, 18; fourths 22, 26, 27; fifth 31;
sixths 35, 36, 39, 40; sevenths 44, 45, 48, 49; octave 53) and "My own interval" takes letter steps (0-7) and komas (1-53).
Up and down as before.

**Rule (code: `move` in `src/core/transposeScore.ts`):** the letter moves by the interval's letter steps; the natural
notes are placed at their AEU koma distance from C (C 0, D 9, E 18, F 22, G 31, A 40, B 49, octave 53, so E-F and B-C are
4 komas); the new alteration is the old one plus the interval's komas minus the komas between the two natural notes. A
koma sign counts its komas; a Western sharp counts 4 komas and a flat 5 (the AEU values, as in the AEU tuning setting M15-8), and a Western sign in gives a Western
sign out when the result is one (4, -5, 0). The result must be a whole number of komas with a sign; anything else (for example 2 komas) is **refused** with the
usual "no sign" message, never rounded. Example: B (4 komas flat) up 31 komas is F (1 koma sharp).

**Key signatures:** in koma mode every letter of the signature moves with the koma rule, so a plain key becomes a makam signature
with koma signs (C major up 9 komas: F and C with 5 komas), as Turkish scores write the donanim, and the notes need no accidental
for it; the signature is stored as a custom one only when it differs from the standard signature of the moved key (the number of
sharps or flats still follows the nearest semitone interval, 31 komas is a fifth). **Chord symbols** use the nearest semitone interval.

**Research (07.12.2026):** the Ministry of Education programme for Turkish music says that koma sounds and the course of a scale must not be broken when a piece is transposed (göçürme); a published Rast göçürme example rewrites the donanim with koma signs. Both support keeping the koma size exactly (option A). The semitone E-F is 4 komas in the AEU, so a whole tone above E is F with 5 komas, not F sharp (4).

**Fixed the same evening (owner's Acemasiran file, flats on B and E):** the first version counted a Western sign as 4.5 komas and refused a whole tone up (half a koma).

**Not in M30:** Sounding pitch is not changed
(playback still uses 2/9 semitone per koma, or the AEU tuning setting).

**Tests:** KT1-KT8, KT3b and KT10 (`tests/core/m30_koma_transpose.test.ts`, B904-B911, B913, B914), KU1 (`tests/turkish/m30_koma_transpose_ui.test.tsx`, B912).

## SymbTr MusicXML import (found while testing, 07.12.2026)

The owner tried the SymbTr collection (Turkish makam scores, CC BY-NC-SA 4.0, **not** put into this repository: the corpus policy allows
only original or CC0 files). Its MusicXML writes the koma signs as `<accidental>` names with no alter or a wrong one, so the
importer read `slash-flat` (4 komas) as 1 koma. A file is recognised as SymbTr by the `symbtr_txt_note_index` comment of its notes.
The mapping was checked against the Koma53 column of the collection's own text files for every note with a sign (all 2200 files):
quarter-flat -1, slash-flat -4, flat -5, sharp +4, quarter-sharp +1, slash-quarter-sharp +5, slash-sharp +8 komas. Flat and sharp keep their
alter (the AEU tuning setting M15-8 sounds them as 5 and 4 komas); the others become the koma signs. Files from other programs are read as before.
Tests SY1-SY3 (`tests/io/m30_symbtr_import.test.ts`, B915-B917). Not done: the key signatures of these files (their `key-alter` values are
koma counts, not semitones) are still read as before; notes that rely on the key signature may need a check.
