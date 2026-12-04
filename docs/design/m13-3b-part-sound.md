# M13-3b: sound of a part (design note)

Status: APPROVED by the owner on 04.12.2026 and DONE (M13-3b-1 to M13-3b-3, CI #185 to #188). Part of M13 (SoundFont, closed 05.12.2026). Written 04.12.2026.

## 1. The problem

Today the sound of a part is chosen only by `gmProgram(part)`: the instrument id or the part name is looked up in a short English table (piano, guitar, flute, ...); otherwise the family default is used (strings: 48, winds: 73, voice: 52, other: 0). The owner found that:

- a Turkish name such as "Yan flüt", "Gitar" or "Bağlama" is not found in the table, so it falls to the family default;
- two different parts (side flute and bağlama) can therefore sound almost the same;
- there is no way to choose a sound by hand.

## 2. Decisions (D1 to D7), recommended

- **D1 Field:** `Part.sound?: number`, a General MIDI program 0..127. Absent means "automatic" (what happens today). It is optional, like `transposition`, so **no schema version change** and old files open as they are.
- **D2 One place decides:** `gmProgram(part)` returns `part.sound` when it is set, otherwise the automatic choice. Live playback, preview, MIDI export and the WAV export (M13-4) already call it, so they all use the same sound.
- **D3 Automatic choice gets Turkish names and more instruments:** the table gets Turkish names (piyano, gitar, flüt, keman, viyola, viyolonsel, ney, kanun, ud, bağlama, saz, ...) matched without accents too (flut, baglama), and the missing English ones (sitar, banjo, recorder, trombone, tuba, ...). Matching stays "instrument id first, then name". The automatic sound for bağlama / saz is an open decision (D6).
- **D4 Interface:** in the mixer, each part gets a sound list: "Automatic (name of the sound)" and the 128 General MIDI names. The mixer is a playback panel, but this choice is saved in the score, because the sound belongs to the part and travels with the file. Changing it is an undoable command (`setPartSound`), like other part changes; it also stops playback so the new sound is heard from the next start.
- **D5 Files:**
  - MiLaSi JSON: saved with the part (validated: integer 0..127, else error `invalid-part-sound`).
  - MusicXML: written as `<midi-program>` (1..128) inside the existing `<midi-instrument>`, and read back from it. A foreign file that carries `<midi-program>` therefore keeps its sound. When the program equals the automatic one, nothing is written.
  - MIDI export: unchanged code (uses `gmProgram`).
  - ABC: no place for it; not written (listed in KNOWN_ISSUES).
- **D6 Decision I need from the owner:** the automatic sound for a part named bağlama / saz. General MIDI has no bağlama. Candidates in MuseScore_General: Sitar (104), Banjo (105), Shamisen (106), Nylon String Guitar (24). My proposal: Sitar (104) as the automatic choice, because it is a long-necked plucked lute with a buzzing, bright sound; the owner listens to the three and decides.
- **D7 Names of the 128 sounds:** shown in English (the standard General MIDI names, the same that MuseScore uses in its mixer). Turkish names can come later; they are not needed to choose a sound.

## 3. Where the code changes

- `src/core/model.ts` (field), `src/core/validate.ts` (check), `src/core/commands.ts` (new `setPartSound`), `src/playback/midiExport.ts` (`gmProgram`, table), `src/playback/gmNames.ts` (new: the 128 names, pure data), `src/io/musicxml/export.ts` and `import.ts` (`midi-program`), `src/ui/toolbar/MixerPanel.tsx` (list), i18n (en, tr: label "Sound", "Automatic").
- Not touched: the sound engine, SoundFont loading, the rest of the score model.

## 4. Steps

- M13-3b-1: model, validation, command, `gmProgram` with the field and the new names (tests: Turkish names, accents, field wins, undo, validation).
- M13-3b-2: MusicXML read and write (tests: round trip, a foreign file with `midi-program`, automatic is not written).
- M13-3b-3: the list in the mixer, i18n; the owner listens (bağlama with the three candidates).
- Close: docs (how-to, KNOWN_ISSUES: ABC does not keep it; feature-parity), then M13-4 follows.

## 5. Tests (names by step)

- Table: every Turkish name maps to the intended program; names with and without accents give the same program; the family default still applies to unknown names.
- Field: a set sound wins over the automatic one; `setPartSound(undefined)` goes back to automatic; undo and redo; an out-of-range value is a validation error.
- MusicXML: write and read back keep the sound; a file with `midi-program` but no MiLaSi field gets the field; a value equal to the automatic one is not written.
- Player and MIDI export use the chosen sound (the trigger carries `program`).

## 6. Risks

- Adding a field to a saved part: small, optional, validated; old files unchanged. The migration tests (fixtures v1 to v7) must still pass without change.
- `<midi-program>` from other programs: they often write it for every part. Reading it means a score from MuseScore keeps the sound MuseScore had; this is wanted, and it is only used when it differs from the automatic sound.
- Mixer panel gets wider: the list is a small select; the panel already scrolls.

## 7. Decisions I need

1. Approve D1 to D5 and D7 (a part gets an optional saved sound; the mixer gets the list; MusicXML carries it).
2. D6: which automatic sound for bağlama / saz (my proposal: Sitar 104; you listen to Sitar, Banjo, Shamisen after M13-3b-3 and may change it).
