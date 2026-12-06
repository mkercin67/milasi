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
   small digit above it (digit = number of komas, 1–7). An alter of exactly ±1 or ±2 semitones stays the ordinary
   sign with no digit. The AEU glyphs (Bravura U+E440 family) are not used in a folk-set score. In an art-music
   score nothing changes.
4. **Digits 1–7.** The owner checked real folk scores (06.12.2026): 8 and 9 are not used. 9 komas is a whole tone = the
   double sharp/flat, which already exists. (The note first said 1–8.)
5. **Plain sharp/flat stay as they are.** The existing "AEU tuning" setting decides how they sound (1 semitone, or
   4 / 5 komas). This note does not change it. The ±4 and ±5 koma values are drawn with a digit (the
   İlerici form), which is lossless; the plain-sign form of the source would be ambiguous in our model.
6. **Key signature.** A key may hold numbered signs (the `B♭` with 2 in the TRT pages). `keyAlters` already stores
   any value; the key signature drawing and the key dialog get the folk digits. The makam key list (Rast, ...)
   is shown for the art-music set only.
7. **Entry.** In a folk-set score the koma buttons of the toolbar show `♭1 … ♭7 ♯1 … ♯7` instead of the AEU
   signs. The same operations (`set`, `step`) are used; only the table changes.
8. **MusicXML.** Export is unchanged (`<alter>` decimal). The set is written as a `<miscellaneous-field
   name="milasi-sign-set">` like the tuning. On import the koma matching must also know 2, 3, 6 and 7 komas;
   the tolerance of the existing matching is kept so that 53-TET values and Arabic quarter tones are not
   misread (RA tests must stay green). The hint "tuning-hint" style report is reused for a folk-looking file.

## Plan (small steps, each closed by the owner's CI + eye check)

- **M15-7a** (built, tests FS1–FS5, B769–B773) Koma table: the folk table (counts 1–7 both ways); `komaCountFor(alter)`, `isFolkSignable`. Validation
  accepts them. Unit tests.
- **M15-7b** (built, tests FD1–FD6, B774–B779, gallery case 42) Drawing: digit above the sharp/flat (note accidentals, grace notes, key signature, key change). `score.meta.signSet` (+ command `setScoreSignSet`, validator `invalid-sign-set`) is added here because the drawing needs it; the dialog is 7c. The digit is a time-signature digit glyph drawn at 0.42 size, centred above the sign; the position is checked by the owner's eye in the gallery.
- **M15-7c** (built, tests FU1–FU6, B780–B785) Score Information dialog: a choice "Sanat müziği (AEU işaretleri)" / "Halk müziği (rakamlı işaretler)" (shown with the Turkish tools on, or when the score is already folk); koma toolbar with `♯1…♯7`/`♭1…♭7` buttons for a folk score; Ctrl+Shift+Up/Down steps by the sign set; the key dialog lists the folk key signature (`B♭` with 2, source: the TRT THM pages the owner checked) instead of the makams. Only that one folk key is listed; more are added only from a source the owner has checked.
- **M15-7d** (built, tests FX1–FX6, B786–B791) MusicXML: a folk score writes `<miscellaneous-field name="milasi-sign-set">folk</...>`; on import the flag, or (a file from elsewhere) any 2- or 3-koma `alter` value (within 0.01 of 2/9 semitone or 0.015 of 3/9; this also covers the 53-division values 0.4528 and 0.6792; quarter tones 0.5 and 1.5 and the odd offset -0.432 of a real file never match), turns the folk set on, widens the koma reading to 1–7 komas, and reports `sign-set-detected` for the unflagged case.
- **M15-7e** (built, tests HA1–HA4, B792–B795; fixture `tests/fixtures/halkOrnekOriginal.ts`) howto item 9, KNOWN_ISSUES entry, original CC0 example (our own 4-bar phrase with `F♯³` and key `B♭²`; no TRT score is used as a fixture). M15-7 closes when CI is green and the owner has seen it in the application.
  is used as a fixture).

## Answers of the owner (06.12.2026)

- 8 and 9 are not used in folk scores (no example found): digits are 1–7.
- ±4 and ±5 komas are drawn with the digit always (proposal accepted).
- Still open: is the sharp with a digit (`F♯³`) the standard form? The two TRT pages checked later (Uca Dağların Başında, Dost Dost Diye) show the key `B♭²` and plain sharps only.

## Open points (original list)

1. The sharp with a digit (`F♯³`) comes from the TRT pages, not from the Atalay text. Confirm it is the standard form.
2. Is a digit-8 or digit-9 sign ever used in folk scores? (We offer 1–8 and use the double sign for 9.)
3. Should the drawing of ±4 and ±5 be plain signs (as the Atalay text says) when the AEU tuning box is ticked?
   Proposed default: digit form always (lossless).

## Closure

M15-7 is CLOSED (7a-7e built, CI #233-#237 green). Owner decision: the sharp with a digit (F sharp 3) was seen in a real score; one sighting is enough to show that the form is in use, so the first open question is closed and needs no further evidence.
