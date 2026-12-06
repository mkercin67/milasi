# M17: koma reminder (optional repeat of the koma sign)

Status: BUILT 06.12.2026 (roadmap `roadmap-m17-m29.md`; no real choice for the owner, so decided by the project lead).

**Today:** a koma sign (AEU or folk digit) is drawn on the first note of a pitch in a bar and carries through the bar like any
accidental. There is already a manual per-note courtesy sign (`showAccidental`, drawn in parentheses).

**New:** score field `meta.komaReminder?: true` (additive, no schema bump). Set in "Eser bilgileri" (checkbox, only while the
Turkish tools are on, or when the score has it). When on, a later note of a pitch that already had a koma sign in the same
bar gets the sign again, drawn plainly (not as a parenthesised courtesy sign). A koma that comes from the key signature never
makes a reminder (the first note matches the key and has no sign). Plain sharps and flats are not affected. Drawing only:
sounds, notes and file pitches do not change.

**Files:** model `meta.komaReminder`, command `setKomaReminder`, validator `invalid-koma-reminder`, tracker option in
`src/layout/accidentals.ts`, layout cache key `_kr`, dialog checkbox, MusicXML `<miscellaneous-field name="milasi-koma-reminder">true`,
ABC `%%milasi:koma 1 ... reminder=1`. Tests RM1-RM6 (`tests/turkish/m17_koma_reminder.test.ts`, B803-B808).
