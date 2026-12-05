<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
# M15-7 — Turkish folk music sign set ("numbered koma signs")

Status: **ACCEPTED by the owner (06.12.2026), not implemented yet.** Design note only; no code was written for it.

## Source (named, supplied and checked by the owner)

- Adnan Atalay, "Türk Müziğinde 'Komalı Ses' Var mıdır?" (expanded version of the article in the Ege University
  State Turkish Music Conservatory Journal, issues 6–7, 2015), **page 39**. The rule, in our words:
  - Folk music uses *numbered* alteration signs: a digit written above an ordinary sharp or flat. The digits can
    show every one of the 9 komas of a whole tone.
  - The 4- and 5-koma sharps and flats are written in the ordinary Western form (no digit).
  - The 1-, 2- and 3-koma **flats** are the ordinary flat with a digit above it.
  - Kemal İlerici wrote the 4- and 5-koma signs with digits as well.
  - The "eksik bakiye" (3 koma) has no sign of its own; it is just the number 3.
- Ballı & Ayyıldız, "XX. Yüzyıl Türk Halk Müziği Notasyonları", EJMD 2025 (27), 140–180: history. Numbered signs
  were first used in Sarısözen's *Yurttan Sesler*, spread through TRT, and became the standard in folk music.
  Sarısözen did not put microtones in the key signature (later TRT scores do, see below).
- Observed in TRT repertoire pages the owner supplied (not copied into the repo; see CORPUS_POLICY): `F♯` with a
  digit 3 on a note, and `B♭` with a digit 2 in the key signature. The Atalay text names the digits on flats only;
  the sharp with a digit comes from these scores, so it is marked "owner-observed" below.

Nothing in this note was written from memory: every koma value is either in the source above or is the existing
AEU table already checked in M15-1.

## Decisions

1. **Model: no change.** A numbered sign of n komas is `alter = ±n × 2/9` (semitones), exactly as the AEU signs
   already are. Playing, MIDI export and MusicXML export keep working through `Pitch.alter`.
2. **New optional score field** `meta.signSet?: 'folk'` (no schema bump). Missing = art music (AEU), as today.
   Chosen in the Score Information dialog next to the AEU tuning box, only when the Turkish tools are on.
   Labels: "Sanat müziği (AEU)" / "Halk müziği".
3. **Drawing (folk set).** A note whose alter is a koma value is drawn as the ordinary sharp or flat glyph with a
   small digit above it (digit = number of komas, 1–8). An alter of exactly ±1 or ±2 semitones stays the ordinary
   sign with no digit. The AEU glyphs (Bravura U+E440 family) are not used in a folk-set score. In an art-music
   score nothing changes.
4. **Digits 1–8; 9 is not offered.** 9 komas is a whole tone = the double sharp/flat, which already exists.
5. **Plain sharp/flat stay as they are.** The existing "AEU tuning" setting decides how they sound (1 semitone, or
   4 / 5 komas). This note does not change it. The ±4 and ±5 koma values are drawn with a digit (the
   İlerici form), which is lossless; the plain-sign form of the source would be ambiguous in our model.
6. **Key signature.** A key may hold numbered signs (the `B♭` with 2 in the TRT pages). `keyAlters` already stores
   any value; the key signature drawing and the key dialog get the folk digits. The makam key list (Rast, ...)
   is shown for the art-music set only.
7. **Entry.** In a folk-set score the koma buttons of the toolbar show `♭1 ♭2 ♭3 ♯1 ♯2 ♯3 …` instead of the AEU
   signs. The same operations (`set`, `step`) are used; only the table changes.
8. **MusicXML.** Export is unchanged (`<alter>` decimal). The set is written as a `<miscellaneous-field
   name="milasi-sign-set">` like the tuning. On import the koma matching must also know 2, 3, 6 and 7 komas;
   the tolerance of the existing matching is kept so that 53-TET values and Arabic quarter tones are not
   misread (RA tests must stay green). The hint "tuning-hint" style report is reused for a folk-looking file.

## Plan (small steps, each closed by the owner's CI + eye check)

- **M15-7a** Koma table: add the folk table (counts 1–8 both ways); `komaCountFor(alter)`, `isFolkSignable`. Validation
  accepts them. Unit tests.
- **M15-7b** Drawing: digit above the sharp/flat (note accidentals, grace notes, key signature). Layout tests.
- **M15-7c** Setting `meta.signSet`, Score Information checkbox/choice, koma toolbar for the folk set, makam list
  hidden. UI tests.
- **M15-7d** MusicXML import/export + report text. IO tests.
- **M15-7e** Howto and KNOWN_ISSUES; original CC0 example (our own 4-bar tune with `F♯³` and key `B♭²`; no TRT score
  is used as a fixture).

## Open points for the owner (do not block 7a)

1. The sharp with a digit (`F♯³`) comes from the TRT pages, not from the Atalay text. Confirm it is the standard form.
2. Is a digit-8 or digit-9 sign ever used in folk scores? (We offer 1–8 and use the double sign for 9.)
3. Should the drawing of ±4 and ±5 be plain signs (as the Atalay text says) when the AEU tuning box is ticked?
   Proposed default: digit form always (lossless).
