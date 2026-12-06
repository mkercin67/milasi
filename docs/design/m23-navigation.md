# M23: segno, coda, Fine, To Coda, D.C. and D.S.

Status: BUILT 07.12.2026 (roadmap `roadmap-m17-m29.md`; decided by the project lead, no open choice).

**Marks** are one object on the measure, `MeasureDef.navigation = { segno?, coda?, fine?, toCoda?, jump? }`, set from the
toolbar list "Yönlendirme" on the selected measure (pick again to remove, "clear" removes all). `jump` is one of `dc`,
`dcAlFine`, `dcAlCoda`, `ds`, `dsAlFine`, `dsAlCoda`; a measure has one jump, a second one replaces it.

**Drawing:** the segno and coda signs (Bravura glyphs, added to the glyph table by `scripts/buildGlyphPaths.mjs`) stand at
the start of the measure above the top staff, lifted over the tempo or the rehearsal box of the same measure. "To Coda ⊕",
"Fine" and the jump text ("D.C. al Fine" ...) stand right-aligned at the end of the measure, stacked when there are several.

**Playback** (`expandRepeats`): the measures are played in order with ordinary repeats and endings until the measure that
carries the jump has been played (its own repeat first). Then, once:
- `dc...` goes to the first measure, `ds...` to the first segno (to the first measure when there is none);
- from there repeat signs are not taken again and first endings are left out;
- `...AlFine` stops after the measure with the Fine; `...AlCoda` jumps from the measure with To Coda to the measure with the
  coda sign and plays on to the end; a plain `dc` / `ds` ends with the measure that carries the jump;
- a Fine or To Coda before the jump is ignored.

**Validation:** warnings, never errors, for a D.S. without a segno, "al Fine" without a Fine, "al Coda" without To Coda or
a coda sign, a second segno / coda sign (the first counts) and a second jump (only the first is played). An unknown value is
an error (`invalid-navigation`).

**Not in M23:** MusicXML (`<segno>`, `<coda>`, `<sound dacapo/dalsegno/fine/tocoda>`) and ABC export/import of these marks;
"D.C. with repeats"; a segno or coda sign in the middle of a measure; more than one segno or coda target (numbered
segnos); the signs are drawn in the editor and print views alike but are not clickable; a repeat bar written inside the
jump pass is not played, as is usual.

**Tests:** NV1-NV9 (`tests/playback/m23_navigation.test.ts`, B854-B862).
