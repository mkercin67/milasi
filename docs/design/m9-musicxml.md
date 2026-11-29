# M9 — MusicXML export and import (design note, DRAFT for owner approval)

Status: APPROVED by the owner on 29.11.2026 (D1 to D13 as proposed; MiLaSi keeps its own JSON as the working save, MusicXML, ABC and MIDI are exchange formats). M9-1 DONE (CI #131). M9-2 DONE (CI #132). M9-3 DONE (CI #133). M9-4 implemented (pending CI).
M8 (print and PDF) is closed (CI #128). Mapping table of schema v7 to MusicXML: `multi-staff-and-pages.md` section 10.2 (this note extends it).

## 1. Where we are

- The only file format is the project's own JSON (`src/io/json.ts`, envelope plus schema migrations). Nothing can be exchanged with MuseScore, Finale, Sibelius or Dorico.
- `package.json` has no XML, ZIP or PDF library. Network access for new packages is not guaranteed on every machine, and every dependency is a licence and maintenance cost (the project checks licences in `npm run check`).
- The data model already holds what a MusicXML file needs: parts and groups, staves, voices, clefs (also changes), key and time signatures (with common/cut symbols), tempo, notes, chords, rests, grace notes, ties, slurs, articulations, dynamics, hairpins, fermatas, ornaments, lyrics with verses, repeats, end barlines, pick-up measures, system and page breaks, page setup.

## 2. Goal

A score made in MiLaSi opens in MuseScore (and other programs) with the same notes, rhythm, key, clefs, marks and lyrics; a MusicXML file made by those programs opens in MiLaSi as far as MiLaSi supports it, and what is not supported is reported, never dropped silently.

## 3. Proposed decisions

| # | Decision | Proposal |
|---|----------|----------|
| D1 | Order | Export first (M9-1 to M9-4), import second (M9-5). Export proves the mapping against a real program (the owner opens the file), and import then reuses the same table backwards. |
| D2 | Format | MusicXML 4.0, partwise (`score-partwise`). Plain `.musicxml` first; compressed `.mxl` (ZIP with `META-INF/container.xml`) in M9-4. |
| D3 | XML code | Own small writer and own small parser in `src/io/xml/` (pure, no DOM, so they run in tests under Node and in the browser). No new dependency. The parser ignores DTDs and external entities, knows only the five predefined entities and numeric references, and has size and depth limits (a score file is untrusted input). |
| D4 | ZIP | `.mxl` uses the browser's `CompressionStream`/`DecompressionStream` (deflate-raw) and a small own ZIP container reader and writer. No dependency. |
| D5 | Time | `<divisions>` = 960, our ticks per quarter note, so every duration is exact, no rounding. Pick-up measures get `implicit="yes"` and their real length. |
| D6 | What is mapped in v1 | Everything in section 1's list. Part groups become `<part-group>`, extra staves become `<staves>`, voices use `<voice>` and `<backup>`. Page and system breaks become `<print new-page/new-system>`, page setup becomes `<defaults><page-layout>` and `<scaling>`. |
| D7 | Concert pitch | All parts are written and read at sounding pitch until the transposing-instrument milestone, which adds `<transpose>`. Import of a transposing part is reported ("written pitch used as sounding pitch"). |
| D8 | Import report | Import shows a list of what it could not read (unknown elements, unsupported features, units) in a dialog; the score opens regardless. Unknown data is never invented. |
| D9 | Tests and corpus | Round trip: for each of the nine fixtures, export then import must give a score that is equal in notes, rhythm, marks and lyrics (not necessarily in ids). The parser gets hostile-input tests (entity bombs, deep nesting, huge attributes). No third-party MusicXML file is committed unless it passes `CORPUS_POLICY.md` (public domain or CC0); there is no XSD validator offline, so conformance is checked by structure tests plus the owner opening the files in MuseScore. |

## 4. Plan

| Item | Content | Gate |
|------|---------|------|
| M9-1 | `src/io/xml/`: writer and parser, entity and limit handling, hostile-input tests | tests green |
| M9-2 | Export core: parts, staves, clefs, key, time, tempo, notes, rests, chords, ties, voices, pick-up, repeats and barlines | structure tests on the fixtures |
| M9-3 | Export marks: slurs, articulations, dynamics, hairpins, fermatas, ornaments, grace notes, lyrics, part groups, breaks, page setup | structure tests; owner opens the exported Sonata facile and the quartet in MuseScore |
| M9-4 | UI: "Dışa aktar: MusicXML" in the file area, `.mxl` option | owner check |
| M9-5 | Import with report dialog | round trip on nine fixtures; owner imports a MuseScore file he made |
| M9-6 | Acceptance, docs, release notes, feature-parity rows | everything above plus owner sign-off |

## 5. Not in M9

Transposing instruments (own milestone after M9), part extraction, multi-measure rests, text expressions and rehearsal marks (M10), figured bass and pedal (M12), quarter-tone accidentals (M13), and any editing of MusicXML beyond read and write.

## 6. Questions for the owner (answered, see section 7)

- **Q1** Is export first the right order for you? Proposal: yes (D1).
- **Q2** Which programs do you and Melis's teacher use or want to exchange files with (MuseScore, Finale, Sibelius, Dorico, a web service)? The note is written for all of them; the answer decides which one I ask you to test with. Proposal: MuseScore Studio for the owner check, since it is free.
- **Q3** Is the compressed `.mxl` format needed in the first version, or is plain `.musicxml` enough? Proposal: add `.mxl` in M9-4 as planned, because MuseScore saves it by default.

## 7. Owner answers (29.11.2026) and what they change

- Q2 answered: the goal is file exchange with all popular applications. MusicXML covers MuseScore, Finale, Sibelius, Dorico, Notion, Noteflight, Flat and most others; the tune formats and MIDI cover the rest (D10, D11 below).
- Q3 answered by the same goal: `.mxl` is included (D2 stays).
- Open point, the owner's idea "no format of our own, use `.xml`": see D12. Proposal: MusicXML is the exchange format, the project's own JSON stays the working save.

| # | Decision | Proposal |
|---|----------|----------|
| D10 | ABC notation (`.abc`) | Import in M9-7, export in M9-8, after MusicXML. ABC is a text format popular for folk tunes (the owner's two samples: Kuşköy Zeybeği, 2/4, L:1/16, trills, segno, triplets, repeats, MIDI program; and a two-voice lead sheet with chord symbols and `Z` multi-measure rests). Subset first: header fields, key, metre, tempo, notes, rests, chords, ties, slurs, tuplets, repeats and endings, ornaments `!trill!`, voices `V:`, lyrics `w:`. Unsupported items (chord symbols until a chord-symbol feature exists, `%%` directives) go to the import report. |
| D11 | MIDI (`.mid`) | Export of the playback as a standard MIDI file (GAP in feature-parity) as M9-9, small and useful for every application. MIDI import is not planned (it has no notation). |
| D12 | File extensions and the project format | Export writes `.musicxml` (the standard extension since MusicXML 4.0) and `.mxl`; import accepts `.musicxml`, `.xml` and `.mxl`, and recognises the content, not the name. `.xml` is not used for export: it is a generic extension, so the operating system cannot associate it with a music program. The project's JSON (`.sfscore`) stays the format of "Kaydet" and autosave because MusicXML cannot hold everything MiLaSi holds: manual layout overrides, per-part mixer settings (channel, mute, solo), note-name layer settings, ids for undo, and later koma/makam accidentals. Every notation program does the same (MuseScore `.mscz`, Finale `.musx`, Sibelius `.sib`). |
| D13 | Scans | Audiveris `.omr` project files are not an exchange format (a zip with the image and internal data), so they are not read. Audiveris exports MusicXML, so scan to MiLaSi goes through the MusicXML import. Files made from scans stay reference only (CORPUS_POLICY). |

Plan additions: M9-7 ABC import, M9-8 ABC export, M9-9 MIDI export; M9-6 acceptance moves after them.

## 8. Export mapping as built in M9-2

- Voices: `<voice>` = 4 * (staff index, from 0) + voiceIndex, `<staff>` only when a part has more than one staff; `<backup>` rewinds to the start of the measure between voice blocks. The import (M9-5) reads it back as staff = floor((voice - 1) / 4), voiceIndex = ((voice - 1) mod 4) + 1 when `<staff>` is absent, and uses `<staff>` when present.
- Measure numbers: a first measure shorter than its time signature is number 0 with `implicit="yes"`; every later measure is numbered by position.
- Tempo: `<metronome>` shows what the score shows; `<sound tempo>` is bpm times beat unit, quarter notes per minute, the same as the playback. Written in the first part only.
- Barlines are written in every part. A repeat end takes the light-heavy style over the end barline; an ending (volta) number is the volta number, `stop` when the last measure of the volta has a repeat end, otherwise `discontinue`.
- Breaks: `<print new-page="yes">` wins over `new-system` on the same measure; written in every part.
- Tuplets: `<time-modification>` on each note and a bracket per group of `actual` equal notes; a run of mixed note values is one bracket (limit of v1).
- Part groups are written in M9-2 (not M9-3): brace, bracket, none; `group-barline` yes, no or Mensurstrich.

## 9. Export mapping of marks (M9-3)

- Slurs: `<slur type="start|stop" number>` in the notations of the first pitch of the event; numbers are the lowest free one of the part (stop before start on the same event); `placement` from the model.
- Articulations: staccato, tenuto, accent; marcato is `<strong-accent>`. Breath mark and caesura are written in `<articulations>` too. Ornaments: `trill-mark`, `mordent`, `inverted-mordent`, `turn`. Fermata: `upright` for above, `inverted` for below (also on rests).
- Dynamics and hairpins are `<direction>` elements (placement below, with voice and staff) before the note; a hairpin stop is written after the end event, so the hairpin ends with that note.
- Grace notes: `<grace/>` (with `slash="yes"` for an acciaccatura), pitch, type, no duration, before the main note.
- Lyrics: `<lyric number=verse>` with syllabic single, begin, middle or end from the trailing hyphen of the stored text (the hyphen and the underscore are not written into the text); a trailing underscore starts a melisma, written as `extend` start, continue on notes without a syllable, and stop on the last of them; a rest ends it.
- Page setup: `<defaults>` with scaling (millimetres per 40 tenths = the staff height) and page layout in tenths. Title, subtitle, composer and arranger are also written as credits so other programs draw the same title block.
- Not exported (by design, see D12): manual layout overrides, mixer settings, note-name layer, ids.

## 10. Files and UI (M9-4)

- `src/io/zip.ts`: own ZIP reader and writer (deflate through `CompressionStream`, stored where the platform has none; fixed time stamps so the same score gives the same bytes). The reader refuses truncated or damaged archives, encrypted entries, unknown methods, wrong checksums, and entries above the limits (256 entries, 64 MB per entry, 128 MB in total, checked while unpacking).
- `.mxl` = `META-INF/container.xml` first, then `<title>.musicxml`; the container names the root file with media type `application/vnd.recordare.musicxml+xml`.
- File names: the title with `\ / : * ? " < > |` and control characters removed, spaces to underscores, at most 80 characters, `adsiz` when empty.
- UI: toolbar "Dışa aktar" opens a dialog with "Sıkıştırılmış MusicXML (.mxl)" (first, MuseScore's default) and "MusicXML (.musicxml)"; the file is offered as a download. Later formats (ABC, MIDI) become more rows of the same dialog.
- Checked outside the tests: Python's `zipfile` reads the `.mxl` (compress type 8) and the XML parses; Sonata facile (8 measures) exports to 29 KB as `.musicxml` and 2 KB as `.mxl`. A DTD validation is not possible offline: the owner opens the files in MuseScore.

## 11. Import (M9-5)

- `src/io/musicxml/import.ts`: `importMusicXml(text)` and `importMusicXmlBytes(bytes)` (content decides: `PK` = ZIP, root file from `META-INF/container.xml`, else the first `.xml`/`.musicxml`; UTF-8 or UTF-16 text). Result: `{ score, issues }`. Only partwise scores; timewise, non-XML and part-less files are refused with `MusicXmlImportError`.
- The mapping is the export mapping read backwards (section 9): divisions to ticks, backup/forward cursor, chords, grace notes attach to the next note, tuplets by `time-modification`, ties from `tie`/`tied`, slurs by number within one staff, dynamics and wedges resolved to the nearest note, key and time from the first part, tempo from `metronome` or `sound`, repeats and endings 1 and 2, page layout (A4/A5/Letter recognised within 1.5 mm), part groups, credits.
- Never silently dropped: everything MiLaSi cannot hold is counted per code (chord symbols, figured bass, text expressions, rehearsal marks, technical marks, unpitched notes, cue notes, more than four voices, cross-staff slurs, odd durations, overlaps, ...) with the first place (part:measure). Courtesy accidentals are not imported (MiLaSi decides them itself).
- UI: the existing "Aç" button accepts `.sfscore`, `.musicxml`, `.xml` and `.mxl`; when the report is not empty, a dialog lists the items (`import.issue.<code>` in tr and en).
- Tests: round trip of all five fixtures compares notes, rhythm, marks, lyrics, clefs, measures, groups, page and meta by position, not by id; hostile and odd inputs; `.mxl` and `.musicxml` by content.
- Still to check by the owner: files written by MuseScore, Finale and Sibelius (the MuseScore re-export of Sonata facile is the first candidate; it stays local in `tests/private`).
