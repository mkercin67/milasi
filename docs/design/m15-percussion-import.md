# M15-9: single-sound percussion staves (import, playback, export)

Status: APPROVED 05.12.2026 (owner "önerilerinle kabul"). M15-9a built: `Part.drumKey`, validation, import of single-sound percussion staves (notes at the display position, key from `<midi-unpitched>` minus 1, part on channel 9; several sounds or an unknown key leave the notes out as before, with the existing report), tests PI1-PI6, B757-B762. M15-9b built: the schedule and the MIDI file play a drum part's key on channel 9 (no shift, no detune, no ornaments, no program change), tests DP1-DP4, B763-B766. M15-9c built: export writes a drum part as unpitched notes with `<midi-unpitched>`, a round trip keeps it, tests PE1-PE2, B767-B768. M15-9 CLOSED 06.12.2026 (CI #230 green; the owner heard the Tef in time and with the right sound). Closed before: M15-8 AEU tuning (owner heard the F sharp lower).

## Goal
The owner's Turkish files (MuseScore) have a rhythm staff for a frame drum such as the Tef: every note is one and the same percussion sound, only the rhythm matters. Today the importer leaves such notes out (the report says "perdesiz notalar alınmadı", 750 notes in "Rast Kâr-ı Muhteşem"), so the staff is empty and plays nothing. This step brings that staff in, draws its rhythm and plays it with the right drum sound.

## What was checked in the owner's file
- Bendir: pitched notes (timpani sound), 539 notes, already imported. Nothing to do.
- Tef: 750 unpitched notes, all of one instrument ("Tambourine", `<midi-unpitched>` 55, which is the 1-based way of GM percussion key 54), all written at the same staff position (display-step E, display-octave 4), percussion clef, MIDI channel 10 (channel 9 counting from 0).
- The model has percussion instruments (`isPercussion`) but no unpitched notes, no percussion clef and no drum key; the metronome already plays on percussion channel 9 of the SoundFont engine, so that channel works.

## Decisions to take (my recommendation first)
1. **Scope: one sound per percussion part.** A staff whose unpitched notes use several instruments (a drum kit) is not in this step; it is imported as before (left out) and the report says so. Rhythm instruments of Turkish music (Tef, Bendir, Darbuka, Def) are one sound each.
2. **Model: one optional field on the part**, `Part.drumKey` (a GM percussion key, 0-127). The notes stay ordinary notes whose pitch is the staff position (the display step and octave of the file), so every editing command, copy and paste, ties, beams and layout keep working unchanged. No schema version change (absent = a normal pitched part).
3. **Drawing: the rhythm is drawn on the staff position of the file with the part's clef** (a treble clef in the owner's file after import). A real percussion clef and a one-line staff are a later step; the report says "vurmalı porte sol anahtarıyla çizildi" as it does today.
4. **Playback:** a part with a drum key plays every note as that key on the percussion channel (9), with no detune, in the SoundFont engine and in the MIDI file (the pitch of the note does not matter). The built-in fallback synthesizer has no drum sounds: there the part plays a short click-like sound at a fixed pitch and the report of the sound settings is unchanged. The owner hears the real sound with the SoundFont.
5. **MusicXML:** import reads `<unpitched>` (display-step/octave) and `<midi-unpitched>` (minus 1 for the key); export writes a part with a drum key back as unpitched notes with `<midi-unpitched>`, so a round trip keeps it. Other programs see an ordinary percussion staff.
6. **No user interface yet** for choosing a drum sound in a new part; the field comes from import (and from the file formats). A small chooser is a possible later step.

## Design (small)
- `Part.drumKey?: number` (model), JSON passes it through (checked in `json.ts`, which treats percussion parts specially), validation: integer 0-127.
- Import (`readPart`): collect unpitched notes with their pitch (display step/octave), the instrument id and `midi-unpitched`; when all of a part's unpitched notes share one instrument, make the part's notes pitched at the display position and set `drumKey`; otherwise keep today's behaviour and report "several percussion sounds in one staff were left out".
- Playback (`schedule.ts`) and MIDI export (`midiExport.ts`): for a part with `drumKey`, key = drumKey and channel = 9, no detune.
- Export: see 5.
- Report lines (tr/en): "Vurmalı porte sol anahtarıyla çizildi" already exists; new: "Birden çok vurmalı ses aynı porteyi paylaşıyor; alınmadı".

## Step plan
M15-9a: model field, validation, import (single sound), report, tests. M15-9b: playback and MIDI file. M15-9c: MusicXML export, docs. Traceability rows B757 and up. The owner checks by ear: the Tef of "Rast Kâr-ı Muhteşem" plays as a tambourine with the SoundFont, in time.

## Not in this step
Drum kits (several sounds in one staff), the percussion clef and one-line staff, a drum-sound chooser, the syllables düm/tek, any change to the pitched Bendir.

## Risks
Low to medium. Everything is optional and additive; existing files and parts do not change. The one open point is the built-in fallback synthesizer (no drum sounds); the SoundFont sounds are the real target and the metronome already proves channel 9 works there.
