# M15: Turkish koma (microtonal) notation and playback, design for approval

Status: APPROVED 05.12.2026 (owner "kabul"; order AEU first, folk music last). Progress: M15-1 built and CI-green (#216; `src/turkish/koma.ts`, `accidentals.ts`, gallery case 41; tests KO1-KO7, B697-B703). M15-2 built: setting "Türk müziği araçları" (OFF by default, in the settings row, kept in the browser), eight sign buttons (only while on), Ctrl+Shift+Up/Down steps the sign (no Alt: AltGr on Turkish keyboards; the keys only work while on), koma count in note labels (always, like the signs), commands `setPitchAlter` / `stepPitchAlter`; tests KT1-KT8, B704-B711. M15-3 built: koma notes on spare channels of the SoundFont synthesizer (verified in the library: `addNewChannel`, `pitchWheel`; the offline renderer uses `createMIDIChannel`), 8 spare channels, nearest key plus a bend of at most 50 cents, MIDI export as pitch bend of the part channel; tests KP1-KP9, KM1-KM2, B712-B722; the sound itself is to be heard by the owner. M15-5 built (owner "önerilenle kabul"): optional `MeasureDef.keyAlters` replaces the fifths, drawn in the key signature (lowered letters first, then raised), used by the accidental tracker, note entry, staff clicks, ornaments and grace notes, ignored on transposing staffs; MusicXML `<key>` with key-step/key-alter (half step read as one koma with the import note "koma-yorumu", one koma written as -0.5); key dialog lists Rast (G: B koma flat, F bakiye sharp) while the Turkish tools are on; tests KA1-KA12, B723-B734. M15-5 CLOSED 05.12.2026 (CI #221 green; owner confirmed by listening). Real files from the owner (MuseScore Rast files) showed more import work, done in M15-5b: fractional alter values (53 divisions, quarter tones) read as the nearest koma sign, tuning offsets and Arabic quarter tones kept as notes at the nearest whole semitone with a report (never a rest), MuseScore koma keys (notes with no alter take the bar memory or the key; slash-flat / slash-quarter-sharp / quarter signs are komas), tests KA13-KA17, B735-B739. Known gaps: percussion staves (Bendir, Tef) are not imported; Arabic quarter tones (about 50 cents) are not played as such. M15-6 built: original fixture `tests/fixtures/rastOrnekOriginal.ts` (four measures, Rast key signature, no accidental on any note) and acceptance tests RA1-RA4, B740-B743; the owner enters and listens to the same phrase by hand. Open question for the owner at acceptance: what the plain sharp and flat mean in a Turkish score (today they stay 1 semitone); the notes below are the plan. Earlier: PROPOSED, nothing was built. The owner decided the default of the Turkish tools (OFF) and left the other choices to the project lead (decisions below are those choices). No code is written until the owner answers "kabul" to this updated note.

## Goal
A Turkish musician can write, see, hear and exchange (MusicXML) music with the Arel-Ezgi-Uzdilek koma accidentals, including makam key signatures. Western scores behave exactly as today.

## What exists today (checked in the code)
- `Pitch.alter` is a number in semitones, not limited to whole numbers ("0.5 = quarter tone"). The file validator accepts any finite number. `pitchToMidi` turns it into a MIDI key plus `detuneCents`.
- Layout: `MeasureAccidentalTracker` returns no glyph for a non-integer alter (it only logs a warning), so a koma note is drawn WITHOUT its sign. Key signatures draw only sharps, flats and naturals.
- Playback: the built-in synth plays `detuneCents`. The SoundFont engine ignores it (M13 note). MIDI export ignores it.
- Bravura (the music font we ship) has Turkish folk-music accidentals (SMuFL range U+E450 to U+E457: 1, 2, 3 comma sharp and flat, 4 comma flat, 5 comma sharp).
- ABC export rounds alter to a whole number (the koma is lost). MusicXML writes `<alter>` as given.

## Decisions (taken 05.12.2026)
1. **Accidentals:** the Arel-Ezgi-Uzdilek set, as sharp and flat: koma (1), bakiye (4), küçük mücenneb (5), büyük mücenneb (8). The whole-tone (9 komas) sign is the same as a Western whole-tone step and is not added. Sources: Wikipedia "Turkish makam", LilyPond manual, Corpus Musicae Ottomanicae guidelines (all name 1, 4, 5, 8). The Turkish FOLK music set (flat 2, sharp 3 and so on; Bravura U+E450 to U+E457) is a different system. Owner decision 05.12.2026: art music (AEU) first, folk music after it, as the last step M15-7 of this milestone. Both use the same mechanism (a table from koma count to glyph; the value stays in `alter`), so the second set is one more table and a choice in the setting. The exact koma value of each folk sign is taken from a named source and checked by the owner before it is built; I do not write it from memory.
2. **Size of a koma:** the tone divided by 9 (1 koma = 2/9 semitone = 22.2 cents). Difference from 53 equal parts is under 2 cents.
3. **Glyphs:** Bravura has exactly the AEU signs (U+E440 to U+E447), so the table is complete (see below). My first draft guessed the folk set; that was wrong and is corrected.
4. **Makam key signatures:** a later, optional step (M15-5). The accidentals of each makam are taken from a source we name in the note when we get there (for example the LilyPond makam definitions or Arel's table), checked by the owner; none are written from memory.
5. **Acceptance fixture:** a short ORIGINAL example written for the repository (a few bars using koma and bakiye signs), so no copyright question; the owner may replace it with a traditional piece later.

## Design (recommended)
### D0. Safety and visibility (owner request, 05.12.2026)
- **Removable:** all new code lives in `src/turkish/` (koma table, makam list) and one UI component for the toolbar group; the existing code gets only a few thin hook points (the accidental tracker branch, the key-signature glyph list, the playback detune). The file format does not change (schema v7), so removing M15 later breaks no file: a note with a koma value opens in any version and only lacks its printed sign, as today. Every step is its own commit, so any step can be reverted alone. The existing Western tests must stay green and unchanged.
- **Hidden by default:** a setting "Türk müziği araçları" (Turkish music tools), OFF by default, remembered in the browser. OFF hides: the koma buttons, the makam list, the koma keyboard shortcuts and the koma names in note labels. A score that already contains koma notes is still drawn and played correctly with the setting off (hiding the signs would show wrong music); only the editing tools are hidden. Built in step M15-2 with tests for both states.
### D1. Model: no change of the file format
Keep `alter` in semitones as the only truth. A koma value is `komas * 2 / 9` (1 koma = 0.2222...). Equality of two alters uses a tolerance of 1e-6 (one helper `sameAlter`), so no rounding errors can split a note from its accidental. Files stay schema v7; old programs still open them (they just do not draw the sign, like today). Reason: a new field would need a schema migration and every command that copies a pitch would need updating; the existing numeric field already carries the value.

### D2. Layout: draw the sign
- A table `komaGlyphs` maps a koma count (-9..9 that we support) to a SMuFL glyph name. `MeasureAccidentalTracker` uses it for non-integer alters and keeps the bar rule (a sign carries through the bar for the same step and octave; a natural or a different sign cancels it).
- The sign is placed like other accidentals (the collision code already handles accidental width through the glyph advance width).
- Key signatures can hold koma signs (needed for makam signatures); the layout draws them in the order of the list.
- Static SVG, screen and print use the same layout, so they follow automatically.

### D3. Input
- A "Koma" group in the accidental area of the toolbar: koma, bakiye, küçük mücenneb, büyük mücenneb, sharp and flat (8 buttons, shown only when the setting is on) plus the existing sharp/flat/natural. Applies to the selected note or to the next note in note-input mode, with the same one-undo-step rule as other marks.
- Keyboard: two keys to raise and lower the selected pitch by one koma (assigned in `keymap.ts`; the shortcut table and its generated help are regenerated; the owner decides the keys when we reach this step).
- The note-name label (`noteLabels.ts`) shows the koma sign name next to the letter in Turkish and English.

### D4. Playback (the hard part)
- Built-in synth: already plays `detuneCents`; only a test is added.
- SoundFont: a MIDI channel has ONE pitch bend, so two notes of different microtones in one channel cannot sound together. Plan: for a note with a non-zero detune the engine uses a spare channel of the same instrument (same program, volume, pan), sets the bend (range +-2 semitones, the default) just before the note and gives the channel back when the note ends. Notes with no detune use the normal channel as today. I believe the synthesizer library can add channels beyond 16 (UNVERIFIED, I check its code first thing in M15-3); if the spare channels run out, the note is played on the nearest equal-tempered key (as now) and a count is kept in the log. Risk: this needs listening tests by you; I cannot hear.
- MIDI export: the same idea, as pitch-bend events on spare channels (standard MIDI has only 16 channels, so a score with many parts uses the nearest key for the extra notes; the export report says how many).

### D5. File formats
- MusicXML: `<alter>` with a decimal is already valid; add `<accidental>` names for the Turkish signs (`slash-flat`, `double-slash-flat`, `quarter-sharp` and so on do not cover Arel, so we also write the Bravura glyph name in `smufl=` attribute of `<accidental>`, which MuseScore reads) and read them back. Round trip test.
- ABC: has quarter-tone syntax only for halves; koma signs are exported as the nearest whole accidental and the import report says so ("koma-simplified"), the same way we already report other losses.

## Glyph table (Bravura / SMuFL, names checked in the font file we ship)
| Koma count | Meaning | Glyph |
|---|---|---|
| +1 | koma sharp | accidentalKomaSharp (U+E444) |
| +4 | bakiye sharp | accidentalBakiyeSharp (U+E445) |
| +5 | küçük mücenneb sharp | accidentalKucukMucennebSharp (U+E446) |
| +8 | büyük mücenneb sharp | accidentalBuyukMucennebSharp (U+E447) |
| -1 | koma flat | accidentalKomaFlat (U+E443) |
| -4 | bakiye flat | accidentalBakiyeFlat (U+E442) |
| -5 | küçük mücenneb flat | accidentalKucukMucennebFlat (U+E441) |
| -8 | büyük mücenneb flat | accidentalBuyukMucennebFlat (U+E440) |
The koma count means "komas above or below the natural note"; a test checks that every name exists in the font data and that the table is the only place with these numbers. The owner checks the look of the signs on screen in M15-1.

## Step plan (each step has tests, traceability rows B697 and up, and its own commit)
1. M15-1: koma values and glyph table, `sameAlter`, the accidental tracker draws the signs, key-signature signs.
2. M15-2: the setting (default OFF), input (toolbar group, raise/lower keys, note labels), i18n tr/en.
3. M15-3: playback: built-in synth test, SoundFont spare-channel bend, MIDI export.
4. M15-4: MusicXML and ABC.
5. M15-5 (optional): makam key-signature list.
6. M15-6: acceptance: you enter and listen to the example; close with "kabul". Known issues and `feature-parity.md` section 9 are updated.
7. M15-7: the Turkish folk music set (second table, "Sanat müziği (AEU)" or "Halk müziği" chosen in the setting, makam list only for art music), then its own check by the owner.

## Not in M15
Makam-aware automatic suggestions, other tunings (Arabic, Persian), usul (rhythm patterns) names, note names such as "Dügah" in place of letters (only labels), and a microtonal piano roll.

## What I will check without you
Every step: `tsc`, eslint, the VM tests that can run, traceability. You run `npm run check`, build and all git commands as before.

## Decision 6 (05.12.2026): what the plain sharp and flat mean in Turkish music
The owner's table (Arel-Ezgi-Uzdilek) shows: the usual-looking sharp is the BAKIYE sharp (4 komas up), the usual-looking flat is the KÜÇÜK MÜCENNEB flat (5 komas down), the whole-tone signs (double sharp, double flat) are 9 komas. So C sharp = 4 komas, D flat = 5 komas, and both reach the same pitch (4 + 5 = 9, a whole tone). Western equal temperament gives 100 cents for both signs; Turkish gives 88.9 cents (sharp) and 111.1 cents (flat), the difference of about 11 cents.
- **Chosen now (no model change):** the plain sharp and flat of the program keep their Western value (1 semitone), so every existing score, ABC and MusicXML file means what it meant. A Turkish musician gets the Turkish sharp and flat with the buttons "Bakiye diyez" (4 komas) and "Küçük mücenneb bemol" (5 komas); their tooltips say so. Double sharp and double flat are already 2 semitones = 9 komas, the same in both systems.
- **Now proposed as M15-8 (see `m15-aeu-tuning.md`):** a score-level flag "tuning: AEU" (an optional field of the score, not the browser setting, because it changes the meaning of the music) that makes plain sharp and flat mean 4 and 5 komas. It would be a small additive change to the file format and needs its own note.
- The 2- and 3-koma "eksik bakiye" signs of the owner's table belong to the folk set (M15-7).

## Decision 7 (05.12.2026): custom key signatures and makam signatures (M15-5, now needed)
Evidence: the owner's test file "Ağlama değmez hayat" (Rast makam, usul Nim-Sofyan, composer Mehmet Ilgın, MuseScore export; the scan and the MusicXML stay in `tests/private/` or on the owner's disk, never in the repository: third-party, copyright unknown). Its key signature is B quarter-flat plus F sharp; the import ignored it ("standart olmayan anahtar işareti yok sayıldı"), so every B sounded natural. Rast on G is G A B(koma flat) C D E F(sharp): B is 17 komas above G's scale start, one koma below B natural (18), so the quarter-flat of the file means **1 koma flat**; the F sharp is the bakiye sharp (4 komas; see Decision 6).
- **Model:** an optional field of a measure definition, `keyAlters` (step to alteration in semitones, for example `{ B: -2/9, F: 1 }`). When it is present it replaces the circle-of-fifths value for the signature, the accidental tracker, note entry and the key-signature drawing; absent, nothing changes (every existing file). One helper `keyAlterFor(measureDef, step)` replaces the direct calls of `getKeySignatureAlter` where a measure is at hand.
- **Drawing:** koma signs in the key signature, in the order of the list.
- **MusicXML:** a non-standard `<key>` (with `key-step`, `key-alter`) is read into `keyAlters` and written back; a `key-alter` of -0.5 or +0.5 (the quarter-tone signs of MuseScore) is read as -1 or +1 koma and the import report says so ("koma-yorumu"), because in Turkish files that is what the sign stands for; elsewhere in the file (notes, `<accidental>quarter-flat`) the same reading applies. The export writes 1 koma as -0.5 (so MuseScore reads it) for B-like single-koma signs and the exact fraction otherwise.
- **Makam list:** in the key-signature dialog, starting with Rast (G: B koma flat, F bakiye sharp). Further makams only from a source named in the note and checked by the owner.
- **Open:** whether the plain F sharp of such a file should sound as the bakiye sharp (4 komas) needs the score-level "AEU tuning" flag of Decision 6; this step does not add it.

**M15-7 (folk music sign set) CLOSED** (7a-7e, CI #233-#237). Details: `docs/design/m15-folk-signs.md`.

**M15-4 (koma values in ABC) CLOSED** (CI #240 green; tests AK1-AK7). ABC 2.1 has no koma sign (checked in the standard, section 4.2); exact values travel in `%%milasi:koma` lines. Details: `docs/design/m15-abc-koma.md`.

**M15 CLOSED 06.12.2026:** M15-1 to M15-9 are all built and CI-green (last: #240).
