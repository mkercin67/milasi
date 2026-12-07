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
koma sign counts its komas; a Western sharp or flat counts 4.5 komas per semitone (as the model plays it). The result must
be a whole number of komas with a sign (or a Western sign); anything else (for example half a koma) is **refused** with the
usual "no sign" message, never rounded. Example: B (4 komas flat) up 31 komas is F (1 koma sharp).

**Key signatures and chord symbols** use the nearest whole semitone interval (31 komas is a fifth, 22 a fourth), so the
number of sharps or flats and the chord roots follow the same interval; a custom makam signature moves letter by letter with
the koma rule.

**Not in M30:** a Western sharp or flat in koma mode is not read as 4 or 5 komas (AEU tuning, M15-8); a score with Western
signs that lands on half a koma is refused and the dialog says to use the semitone mode. Sounding pitch is not changed
(playback still uses 2/9 semitone per koma, or the AEU tuning setting).

**Tests:** KT1-KT8 (`tests/core/m30_koma_transpose.test.ts`, B904-B911), KU1 (`tests/turkish/m30_koma_transpose_ui.test.tsx`, B912).
