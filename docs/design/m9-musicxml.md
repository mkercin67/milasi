# M9 — MusicXML export and import (design note, DRAFT for owner approval)

Status: APPROVED by the owner on 29.11.2026 (D1 to D13 as proposed; MiLaSi keeps its own JSON as the working save, MusicXML, ABC and MIDI are exchange formats). M9-1 DONE (CI #131). M9-2 DONE (CI #132). M9-3 DONE (CI #133). M9-4 DONE. M9-5 to M9-9 DONE (CI #137 to #141). M9 CLOSED by the owner on 30.11.2026 (MIDI, ABC and MusicXML files checked in other programs).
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

## 12. ABC import (M9-7), design for approval

Samples: `Kuşköy Zeybeği` (2/4, L:1/16, Gm, triplets, trills, segno, repeats, `%%MIDI program 73`) and a two-voice file (`V:` lines with `clef=`, `name=`, `snm=`; chord symbols; `Z` multi-measure rests; K:D#m). Both stay local in `tests/private`.

- A1 Scope: ABC 2.1, one tune. A tune book (several `X:`) imports the first tune and reports the rest. The file is UTF-8 (Turkish letters in titles); a BOM is accepted.
- A2 Header: `T` (first is the title, later ones the subtitle), `C` composer, `Z`/`A` arranger or origin line kept out (an `O:`/`A:` line is not mapped, reported), `M` (also `C` and `C|`), `L` default (or from the metre), `Q` (`1/4=76`, `3/8=120`, plain number = quarter), `K` (tonic, `m`/`min`/`maj` and the church modes mapped by their key signature; explicit accidentals `K:D exp ^f` reported), `V` voices with `clef=treble|bass|alto|tenor` and `name=`/`snm=`.
- A3 Voices: each `V:` becomes a part with one staff (name, short name from `name=`/`snm=`); a file without `V:` has one part. All voices share the measure grid of the first; a voice that is shorter is padded with rests, a longer one adds measures (reported).
- A4 Notes: pitch letters and octave marks, `^ _ =` accidentals (a bar-long memory like ABC: an accidental holds for the rest of the bar), lengths by `L:`, `/` fractions, broken rhythm `>` `<`, rests `z`/`x`, multi-measure rests `Z` and `Zn` (n whole-measure rests), chords `[CEG]`, ties `-`, slurs `( )`, tuplets `(3`, `(p:q:r`, grace notes `{...}`, `{/...}` acciaccatura. A pick-up bar is detected as an underfull first bar (`actualTicks`).
- A5 Bars: `|`, `||` double, `|]` final, `|:` `:|` `::` repeats, `[1` `|1` `[2` endings (volta 1 and 2 only; others reported).
- A6 Marks: `.` staccato, `!trill!`/`T` trill, `!mordent!`/`M`, `!lowermordent!`, `!turn!`, `!fermata!`/`H`, `!accent!`/`!>!`, `!tenuto!`, `!marcato!`/`!^!`, `!p! !pp! !mp! !mf! !f! !ff! !sfz! !fp!` and `!crescendo(!`...`!crescendo)!`, `!diminuendo(!`...`!diminuendo)!`. `w:` lyric lines (syllables split on `-` and spaces, `_` melisma, `*` skip, `|` bar) under the notes of their voice.
- A7 Not taken over, reported with the same dialog (new codes `abc.*`): chord symbols `"Am"` (MiLaSi has no chord symbols yet), segno/coda/D.S./D.C., `%%` directives (including `%%MIDI program`, which is reported and not used for the instrument), `W:` words after the tune, `P:` parts, `U:`/`+:` user macros, inline `[K:]`/`[M:]` changes (taken where they are plain key or metre changes at a bar start, reported otherwise), `[r:]`, overlay `&`, decorations not in the list above.
- A8 UI: "Aç" also accepts `.abc`; ABC has no magic bytes, so the name decides: `.abc`, and a file whose first non-empty line starts with `X:` or `T:`/`K:` is read as ABC when the extension is `.txt`.
- A9 Tests: both samples as fixtures written inline as small original ABC strings (the real files are third-party and stay private); round trip with the ABC export of M9-8 comes later; hostile input (very long lines, 100k voices, huge tuplets, deep nesting) must not hang.

Decisions I need: (1) chord symbols are reported and dropped now, and come back when a chord-symbol milestone exists; (2) `%%MIDI program` is ignored; (3) each `V:` is its own part with one staff.

Status (M9-7): implemented as designed in `src/io/abc/import.ts` (decisions 1 to 3 approved 29.11.2026). The "Aç" button reads `.abc`; the `.txt` rule of A8 was left out (a plain text file is not guessed to be ABC). Both owner samples (Kuşköy Zeybeği: 19 measures read, 6 triplets per block, trills, repeats; the two-voice file: two parts with their clefs, `Z` rests, lyrics) were checked locally and stay in `tests/private`.

## 13. ABC export (M9-8), design for approval

- B1 One `.abc` file (UTF-8, no BOM) with one tune: `X:1`, `T:` title, `T:` subtitle, `C:` composer, `Z:` arranger, `M:`, `L:`, `Q:`, `K:`, then one `V:` per part (and per staff of a multi-staff part as `<id>` and `<id>b`, with `clef=` and `name=`/`snm=`), body per voice in blocks of measures.
- B2 `L:` is the shortest note value used in the score that divides the others evenly (1/8 or 1/16 in practice); lengths are written as multipliers and fractions of it. Tuplets are written `(p:q:r`. Tempo `Q:1/4=76` from the first measure; later tempo changes as inline `[Q:...]`.
- B3 Pitches: `C` = C4, `c` = C5, `'` and `,` for octaves; every accidental that differs from the key signature is written, and again after a bar when the bar before changed it (ABC resets accidentals at the bar line); naturals as `=`.
- B4 Notes: chords `[CEG]`, ties `-` (per pitch inside chords), slurs `( )` from the slur list, grace notes `{...}` and `{/...}`, rests `z`; a measure that is one whole-measure rest is `Z`.
- B5 Bars: `|`, `||`, `|]`, `|:` `:|` `::`, endings `[1` `[2`. Pick-up measure written as is (short first bar). Metre and key changes at a bar start as inline `[M:..]` `[K:..]`; clef changes as `[K:clef=bass]`-style inline `[V:..]`-less `[K: clef=..]`.
- B6 Marks: `.` staccato, `!tenuto!`, `!accent!`, `!marcato!`, `!trill!`, `!mordent!`, `!uppermordent!`, `!turn!`, `!fermata!`, `!breath!`, dynamics `!p!` ..., hairpins `!crescendo(!` `!crescendo)!` and `!diminuendo(!` `!diminuendo)!`. Lyrics: one `w:` line per verse under each music line, with `-` and `_`.
- B7 Not written: more than one voice per staff (voices 2 to 4 are written as extra `V:` lines `<id>.2` and so on, reported in the export dialog as a note), overrides, mixer, note-name layer, caesura (no ABC decoration), courtesy accidentals. The export dialog shows these as a short notice.
- B8 UI: one more row in the "Dışa aktar" dialog: "ABC (.abc)" with the hint "Text format for folk tunes; opens in abcjs, EasyABC, MuseScore". Round trip test: export then import (M9-7) of the fixtures must keep notes, rhythm, ties, slurs, ornaments, dynamics, lyrics, repeats, key and metre.

Decision I need: (1) extra voices become extra `V:` lines (not `&` overlays, which are rarely read); (2) multi-staff parts are written as two `V:` lines.

Status (M9-8): implemented as designed in `src/io/abc/export.ts` (decisions 1 and 2 approved 29.11.2026). `V:` ids are `P1`, `P1b` (second staff), `P1v2` (second voice). Blocks of four measures per voice, a new block at every change of metre or key; beams follow the beat. The ABC import got one change for it: `[K:clef=bass]` changes the clef from that point (and leaves the key alone). Round trip of the five fixtures through export and import keeps notes, rhythm, ties, marks, lyrics, slurs, hairpins, repeats, key and metre.

## 14. MIDI export (M9-9), design for approval

- C1 Standard MIDI File, format 1, 960 ticks per quarter (the same grid as the score). Track 0: track name (title), copyright-free text only, a time signature at every change of metre, a key signature at every change of key, a tempo at every change of tempo (µs per quarter from `bpm * beatUnit`). One track per part: track name = part name, program change, notes on the part's MIDI channel (channel 10 stays for percussion, as the part model already guarantees).
- C2 The notes come from the same schedule the playback uses (`buildSchedule`): repeats and endings are played out as heard, ties are one long note, grace notes take time from the main note, staccato is shorter, dynamics give velocity (pp 32 up to ff 127 on the same scale as playback). Seconds are turned back into ticks through the measures and their tempo, so notes land on exact ticks. Mixer mute, solo and volume are not applied (the file is the music, not this session's mix).
- C3 Programs (General MIDI): a small table by instrument name (piano 0, harpsichord 6, organ 19, guitar 24, violin 40, viola 41, cello 42, contrabass 43, harp 46, voice 52, trumpet 56, oboe 68, bassoon 70, clarinet 71, flute 73); an unknown instrument gets 0 for keyboards and "other", 48 for strings, 73 for winds, 52 for voice (the existing timbre families).
- C4 Not written: lyrics, markings with no sound (fermata length is not stretched, as in playback), trills and other ornaments (playback does not play them either), pitch bends (no microtones yet; the koma milestone will add them).
- C4b (M14-4) Pedal is written as sustain controller 64 (127 down, 0 up) on the channel of the part; note lengths stay as written.
- C5 UI: one more row "MIDI (.mid)" in the "Dışa aktar" dialog, hint: "Plays in any program; notes only (no layout, lyrics or marks)".
- C6 Tests: parse the bytes with a small reader in the test (header, tracks, running status, meta events, delta times) and check: note count equals the schedule, a quarter note is 960 ticks, tempo and time signature events, repeats expanded, tied notes are one note, channel and program per part, end-of-track present, every track ends correctly. No third-party library (own writer, about 150 lines).

Decisions I need: (1) mixer settings are not applied; (2) repeats are played out in the file; (3) the GM program table of C3.

Status (M9-9): implemented as designed in `src/playback/midiExport.ts` (decisions 1 to 3 approved 29.11.2026). Format 1, 960 ticks, repeats played out, no mixer. M9 is complete after the owner's check of the exported files in other programs (M9-6).
