# M15-4: koma signs in ABC files

Status: APPROVED 06.12.2026 (owner "kabul"). BUILT: `src/io/abc/komaData.ts`, hooks in `export.ts` / `import.ts`, tests AK1-AK7 (`tests/io/m15_abc_koma.test.ts`, B796-B802). Note: the ABC export has no report channel, so the "rounded" notice is a `%` comment line in the file itself. Graces with komas are counted in that notice but their exact value is not stored (they come back as the nearest semitone).

## Today (checked in the code)

- **Export** (`src/io/abc/export.ts`, `pitchStr`): `alter` is rounded to a whole semitone and cut to -2..+2. A koma note is therefore written as the nearest plain note **silently** (for example B with 2 komas flat becomes B flat, or B natural). Nothing tells the user.
- **Import** (`src/io/abc/import.ts`, `readPitch`): only `^ ^^ _ __ =` are read. Microtone accidentals are not understood.
- MusicXML already keeps komas (M15-5b, 7d). Only ABC loses them.

## Source status (checked 06.12.2026, abc standard 2.1, owner's PDF)

Section 4.2 (Accidentals) knows only `^`, `=`, `_`, `^^`, `__`. Section 3.1.14 (K: key, explicit accidentals with `exp`) uses the same signs. **The standard has no microtone or koma accidental.** (A tutorial mentions `\^G` for a half sharp as an extension of some programs; it is not in the standard and is not used here.) Section 11 allows application-specific directives written `%%<application>:<directive>` (and says unknown ones must be ignored), and `%` comments are ignored by every program (2.2.5). So the standard cannot carry komas; only a MiLaSi-specific line can.

## Proposal (the "small" solution; the standard-syntax solution does not exist)

1. **Export, never silent:** a koma note is written as the nearest plain ABC note (as today) and the export report says "N koma notes were written as the nearest semitone (ABC has no koma signs)".
2. **Exact round trip for MiLaSi:** when the score has komas, a header line `%%milasi:koma <data>` (application directive of section 11, ignored by other programs) carries what ABC cannot: sign set, tuning, key alters, and the alter of each koma note by its position (voice, bar, note number). MiLaSi reads it back and restores the exact pitches; other programs see ordinary ABC.
3. **Import:** without the line, a file stays as it is (plain signs). With the line, the koma alters are applied; if the notes no longer match (file edited by hand) the line is ignored with a report.
4. Tests: round trip of `halkOrnekOriginal` and `rastOrnekOriginal` through ABC; report lines; a file with a broken or mismatched line does not crash.

## Questions for the owner

1. Do you accept this proposal ("kabul")?
