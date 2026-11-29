# M9 — MusicXML export and import (design note, DRAFT for owner approval)

Status: DRAFT, 29.11.2026. No code is written before the owner approves D1 to D9 and answers Q1 to Q3.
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

## 6. Questions for the owner

- **Q1** Is export first the right order for you? Proposal: yes (D1).
- **Q2** Which programs do you and Melis's teacher use or want to exchange files with (MuseScore, Finale, Sibelius, Dorico, a web service)? The note is written for all of them; the answer decides which one I ask you to test with. Proposal: MuseScore Studio for the owner check, since it is free.
- **Q3** Is the compressed `.mxl` format needed in the first version, or is plain `.musicxml` enough? Proposal: add `.mxl` in M9-4 as planned, because MuseScore saves it by default.
