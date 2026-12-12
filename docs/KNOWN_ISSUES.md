# MiLaSi — Known Issues & Technical Limitations

This document lists known constraints and architectural trade-offs in the current implementation.

## 1. Bundle Size & SMuFL Glyph Paths (~1.16 MB bundle)
- **Status:** Optimized in Milestone 6b.
- **Details:** The Bravura SMuFL music font glyph paths are compiled into `src/render/glyphPaths.generated.ts` as static SVG path strings. This eliminates WebFont loading flash (FOUC), network latency, and canvas rasterization artifacts. In Milestone 6b closing, static analysis was introduced (`scripts/buildGlyphPaths.mjs`) to filter only the 53 active glyphs referenced across `src/`, reducing the generated glyph source file from 440.4 KB to 33.2 KB.
- **Impact:** Production JavaScript bundle dropped from 1,569.82 kB down to 1,169.19 kB (289.25 kB gzipped), a net reduction of 400.6 kB.
- **Roadmap:** In Phase 2, additional font weights or full microtonal glyph sets can be split into lazy-loaded chunks if needed.

## 2. Playback Sound (M13)
- **Status:** Implemented in Milestone 13. The standard sound is the SoundFont MuseScore General (MIT); the user can load his own SoundFont (.sf2, .sf3, .dls), and the built-in Tone.js synth is the fallback (and a choice).
- **Size and first load:** the standard file is 36 MB (it is also in the built site). The first play loads and decodes it, which can take several seconds; the browser keeps it afterwards. The audio libraries (Tone.js, the SoundFont synthesizer) are loaded only at the first play or audio export (M14b-3), so the main JavaScript chunk no longer contains them; the main chunk went from 2,440 kB to 1,308 kB (359 kB gzipped); the audio code is a separate chunk of 959 kB and the SoundFont worklet one of 845 kB, loaded only when sound is first needed. The build still warns about chunks over 500 kB; the remaining size is mostly the SMuFL data (479 kB) and our own code.
- **Koma notes (M15-3):** the SoundFont engine plays a note with a pitch off the equal-tempered one on one of 8 spare channels with a pitch bend of its own; at most 8 such notes sound together, more are played at the nearest key; a pitch bend of a MIDI file is shared by the notes of one part that sound together. Not supported: percussion staves and unpitched sounds are not supported (the metronome click uses the percussion channel only).
- **Background tab:** browsers slow timers in a hidden tab, so the timing of playback can become uneven while the tab is hidden. Playback is meant to be heard with the tab visible.
- **Part sound and other formats:** the sound of a part is saved in the score file and in MusicXML (`<midi-program>`); **ABC does not keep it** (a score read back from ABC gets the automatic sound), and MIDI export uses the same program numbers as playback.
- **Own SoundFont:** a very large file can need a lot of memory; the program asks before loading a file over the size limit. A SoundFont with unusual presets may sound different from MuseScore. The user's file stays in his browser (IndexedDB) and is not uploaded anywhere; it is not part of the repository.
- **Mixer panel (M13-3c):** one strip per part (sound, pan, level meter, volume, M, S), a metronome strip and a master strip, docked below the score. Mute, solo and volume are heard at once while playing; a pan change is heard at once too and does not stop playback. The **meters follow the notes** (velocity x volume, falling after each note), they are not a measurement of the audio, so they look alike for every sound source. **Pan** is saved in the score and in MusicXML (`<pan>`); **ABC does not keep it**; the built-in Tone synth (fallback) ignores it. The pan slider sets the pan when it is let go, not while it is dragged.
- **WAV export:** renders faster than real time in the page (a long score blocks nothing, but takes a few seconds); if the SoundFont cannot be loaded the file is made with the built-in sounds and a message says so.

## 3. Grand Staff (Milestone 7b) and its Open Differences
- **Status:** Implemented in Milestone 7b (accepted with Bach BWV 772 mm. 1-7 and Mozart K. 545 mm. 1-7; see `docs/review/m7b-5-bwv772-gaps.md` and `docs/review/m7b-5-k545-gaps.md`). One part with several staves forms one system (brace, barlines through the staves, cross-staff column alignment). Multi-part systems and part/group handling remain M7c.
- **Chord entry:** `Shift+C..B` adds a pitch above the note just entered (M7b-8). Chords can only be built upwards; a single pitch of a chord cannot be removed yet.
- **Clef changes (M7c-5, v1):** a clef change belongs to the whole staff at a tick of a measure. Not carried by copy and paste; a beam is not broken by a change; "Notasyonu temizle" leaves clef changes alone; a change stays at its tick when the notes before it are edited (it does not follow a note). A change to the clef already in force removes the change, judged when the command runs (it is not restored if an earlier change is added later). The warning clef at a system end is drawn for every bar followed by a different clef.
- **Navigation marks (M23):** segno, coda, Fine, To Coda and D.C. / D.S. are drawn and played but not written to or read from MusicXML or ABC; only one segno and one coda target are used; no "D.C. with repeats".
- **Arpeggio, glissando, trill line (M22):** not written to or read from MusicXML or ABC; the arpeggio sign is placed by a fixed offset (it may touch displaced seconds); a glissando is not drawn into another system; playback rolls an arpeggio but ignores glissando and plays a trill line as its sign only.
- **Octave lines (M20):** MusicXML export writes sounding pitches without `<octave-shift>`, and import ignores the element (planned M20b); a note entered exactly at the end of a line is outside it; the line is not drawn over merged multi-measure rests.
- **Clefs (M7c-4):** key signature positions: tenor with three flats and alto with four sharps are verified against printed parts, alto with one flat looks right, all other alto and tenor key signatures are UNVERIFIED until compared with a printed part; soprano, mezzo-soprano and baritone C clef signatures are derived from the alto table and may touch a ledger line. The new-score dialog offers no clef choice (use the "Anahtar" button afterwards). The 8vb/8va clefs only change how notes are written; pitches are sounding pitches, so playback is unaffected.
- **Selection and clipboard:** a plain range selection works on one voice of one staff; press `M` (select mode) to select every voice of a measure, then copy/cut/paste/delete act on all voices (M7a-5, `docs/design/m7a-5-multi-voice-selection.md`). Selection across several staves is not supported.
- **Ties and slurs across staves (MusicXML import):** a tie or slur whose two ends sit on different staves of a grand staff (for example a two-hand piano piece) is dropped on import, with a report line and a count. Common in piano scores; not yet a reported real-world blocker for MiLaSi's own use. A candidate for a future milestone if a user hits it in practice.
- **Entry ergonomics:** the octave of a typed pitch is the one nearest to the previous note, so leaps of a fifth or more need `Ctrl+Up/Down`; an entry that does not fit the measure shows no explanatory message; rests cannot be deleted, only overwritten with notes.
- **Engraving:** beam slopes are flatter than in printed editions (accepted).

## 4. Web Audio Autoplay User Gesture Requirement
- **Status:** Browser Security Standard.
- **Details:** Browsers restrict audio playback until an explicit user gesture (e.g. click, keypress) has occurred.
- **Handling:** Tone.js audio context starts automatically on first user click or spacebar transport action.

## 5. Measure-Level Voice Identifiers vs. Voice Index
- **Status:** Model Design Note.
- **Details:** In `Score`, each `StaffMeasure` contains `voices: Voice[]` where each voice has a local `id`. Cross-measure operations rely on the voice's one-based `voiceIndex` (1..4) to maintain continuity across barlines rather than comparing voice UUIDs.

## 6. Score Structure Elements (Milestone 6c)
- **Status:** Implemented in Milestone 6c.
- **Details:** Supports header text (title, subtitle, composer, arranger), tempo text markings (e.g. "Allegro vivace ♩ = 120"), mid-score key signature changes with cancellation naturals, mid-score time signatures, pickup measures (anacrusis), and barlines (single, double, final).

## 7. Repeats, Voltas & Lyrics (Milestone 6d)
- **Status:** Implemented in Milestone 6d (Schema Version 6).
- **Details:** Supports repeat start (`repeatStart`), repeat end (`repeatEnd`), combined barlines (`repeatRightLeft`), volta brackets (`volta: { number }`), syllable-level lyrics (`lyrics: LyricSyllable[]`), a derived note-name line (`layoutSettings.showNoteNames`, Do Re Mi or C D E, separate from lyrics; see `docs/design/note-name-layer.md`), and lyrics input mode (`KeyU`).
- **Scope Limits:** Nested repeats without matching delimiters trigger validation errors (`nested-repeat`). Multiple lyric verses (verse > 1) and complex melisma curves are deferred to Phase 2.

- **Tuplets (M7c-2b, v1; M21a):** ratios 2:3, 3:2, 4:3, 5:4 and 6:4 can be entered (palette ratio box, `Q` toggles the chosen one); a bracket is drawn for groups that are not fully beamed. 7:x and 9:x are refused because they do not fall on the tick grid. Unequal groups (M21b) are made by entering a different value on a rest slot of a group; their MusicXML/ABC round trip, copy and paste and in-place duration change of a tuplet slot are not verified. Unequal groups, nested tuplets, in-place duration change of a tuplet slot, and mouse-entry/clipboard behaviour with tuplets are not yet verified. See `docs/design/m7c-2b-tuplets.md`.
- **Ornaments (M7c-3, v1):** one ornament per note, drawn above the note; toolbar buttons only (no keyboard shortcut yet); no wavy continuation line for a trill over several notes, no accidental above or below the sign. Playback plays them (M11-2, see the playback section below). "Notasyonu temizle" does not remove ornaments yet. See `docs/design/m7c-3-ornaments.md`.
- **Grace notes (M7c-3b, v1):** drawn only in single-voice staff measures (polyphonic measures ignore them); a grace note cannot be selected or clicked on its own; the slur to the main note is always drawn; grace entry keys are not in the keymap (so not in `SHORTCUTS.md`); "Notasyonu temizle" does not clear grace notes (use "Süsleri sil"); playback follows a v1 convention (acciaccatura at most a 32nd, appoggiatura half of the main note; no long appoggiatura rule for dotted main notes). See `docs/design/m7c-3b-grace-notes.md`.
- **Ensembles (M7c-6, v1):** brackets are a thick bar with two short serifs (no curled SMuFL ends); part labels are single-line estimates by character count (multi-line names are split at line breaks); no hiding of empty staves; the Parts dialog groups ALL parts at once (no partial groups from the UI yet); the status bar shows "Staff n/m" only inside a multi-staff part; selection, clipboard and paste stay inside one staff.

## Multi-verse lyrics (M7c-7, v1)
- No verse-number labels ("1.", "2.") are drawn before the first syllable.
- At most 8 verses; the verse is chosen with the selector in lyrics mode (no shortcut).
- In polyphonic measures lyric lines are stacked per measure; alignment across voices is approximate.
- **Bulk paste staff scope and count check (M32-5):** pasting a whole line of lyrics only fills the single staff that holds the starting note; it never spills into another staff or part once that staff runs out of notes. If the pasted syllable count does not match the note count, a small dismissable banner names the leftover syllables or notes so a mismatch is caught right away instead of silently losing text or leaving notes unset.
- **Plain-text lyrics view (M32-6):** Score information's "Sözler" section is read-only (proofreading/sharing, not a second way to edit) and is drawn only when the score has lyrics. A new line starts at each measure with a manual system break; a score with none comes back as one line per verse. Lyrics on more than one staff for the same verse (unusual) are read in staff order and shown interleaved, not kept apart.

## Playback of the score marks (M11, v1)
- **Fermata:** the held note lasts twice its written length and every part waits for it (one score-wide pause); a fermata on a rest holds the rest. No separate time for a fermata on a barline or a caesura.
- **Hairpins:** a straight velocity ramp from the dynamic in force to a target two dynamic steps away (or the next written dynamic); no curve, no "niente".
- **Ornaments:** trill (from the upper note, 32nds), mordent, inverted mordent and turn are approximations: neighbours are diatonic from the key signature (an accidental written above or below the sign is not supported yet); a tied note, a note with grace notes and a note too short play as written.
- **"pizz." / "arco":** read from the text marks, per voice, for string instruments only; the plucked sound is a short synthetic pluck, not a sampled one.
- **Not played yet:** gradual tempo changes ("rit.", "accel."), "tremolo" (jumps D.C. / D.S. are played since M23). (Piano pedal is played since M14-4.)
- **Practice tools:** a speed change reaches only the notes not yet handed to the engine (up to one second later); in a fermata bar the metronome keeps the written beat grid.
- **WAV export:** always at the written tempo (speed, loop, count-in and metronome are not in the file); no progress bar; the offline render needs a real WebAudio and is checked by listening.

## Chord symbols and fingering (M12, v1)
- **Chord symbols:** one symbol per note or rest, letters only (no Roman numerals or Nashville numbers), 15 chord kinds, a bass note, anything else kept as text of up to 24 characters. The symbol stays as typed when the notes are transposed or the key changes; there are no chord diagrams and playback does not play the chords. The sharp and flat signs in a symbol come from the text font, not from the music font.
- **Fingering:** a single number 0 to 5 per tone; substitution fingering, finger text and alternative fingering are not supported (MusicXML import reports them). Transposing a note by an octave removes its finger. On chords with accidentals, the room for the digits is only reserved in full for the first column of a measure; in dense chords the digits can come close to the accidentals.
- **ABC:** a note has one finger in ABC, so for a chord only the top tone's finger is written and read; chord symbols are written as plain ASCII (`Bb`, `F#m7b5`). MusicXML keeps every tone's finger.
- **MusicXML import:** chord kinds that MiLaSi does not know and alterations (`<degree>`) become the plain chord or text and are reported once with a count.
- **Static SVG renderer:** FIXED in M14b-4 (05.12.2026): the page view, the print and the gallery now also draw ornaments, fermatas and tuplet numbers (they were only on the screen view before).

## Per-part playback (M7c-8, v1)
- Mute, solo and volume are per part; the two staves of a piano move together.
- Mixer settings are a playback setting: not saved in the score file, not undoable, reset when the score is replaced.
- Timbres are built-in synth waveforms per instrument family (voice, strings, winds, keyboard, other); no sample libraries, no pan or reverb.
- The audition sound while entering notes uses the default timbre.

## Acceptance corpus (M7c-9, v3.2 exit audit)
- **Cross-part selection and clipboard:** selecting or copying across several parts or staves at once is out of scope for v3.2; selection works inside one staff (all its voices). Planned with the page and layout work, not before.
- **Marks the editions print that are not supported yet** (all listed in `docs/review/m7c-9-*-gaps.md`): a slide (fall) mark, courtesy time signature and clef before a system break, parenthesised courtesy accidentals. Boxed rehearsal marks, text expressions and bowing signs were added in M10.
- **Text marks (M10):** a text mark sits on one note or rest (up to four, 64 characters each); free-standing text between notes, text that spans bars and chord symbols are not supported (chord symbols and fingering numbers are candidates for the milestone after M11). Playback reads only "pizz." and "arco" (M11-3); other texts are ignored by playback. ABC has no italic or upright style and no box: plain text comes back as expression text and a rehearsal mark as an ordinary text above the first note. The static SVG renderer used by the page view and print draws the marks (and, since M14b-4, ornaments, fermatas and tuplet numbers).
- **Header clef at tick 0:** a clef change at tick 0 is drawn as the staff's header clef; the printed sequence bass clef, C, treble clef of K. 545 m. 4 to 5 is shown as treble only.
- **Performance gate:** the relayout of a 50-measure four-staff score with three lyric verses measures 11.6 ms at p95 in isolation (owner's machine) (gate 30 ms; test gates 60 ms under load). The gate measures layout; React paint and the mixer panel were not part of that measurement.
- **Owner sign-off:** given on 25.11.2026: the owner compared all seven fixtures with the scans on screen (plan section 7).

## Page view (M7d-4, v1)
- The page view is a **read-only preview**: no selection, cursor, playback marker or editing on the sheets; switch to the continuous view to edit. Editing keys still reach the score while the page view is open.
- Switching views does not keep the scroll position.
- Page numbers are printed from page 2 (right side of the running header); page 1 has none.
- FIXED in M8-1 (29.11.2026): `renderSvgToString` now escapes every text, id and font value it writes (`escapeXml`, tests ES1 to ES3). The page view still uses the DOM renderer; keep avoiding `innerHTML` for user content. Gallery snapshots of cases with `&` or quotes in text are refreshed by the owner's next test run.

## Transposing instruments (M9b, v1)
- Notes are stored as written. **Copy and paste keeps the written pitch** (a phrase copied from a flute to a B-flat clarinet is not transposed), there is no concert-pitch view (transposing the whole score by an interval exists since M18, also counted in komas since M30).
- The key dialog edits the **concert key**; a transposing staff shows its own written key. More than seven signs are respelled enharmonically (for example 6 sharps for a B-flat clarinet become 4 flats).
- **ABC export** writes written pitches without transposition information (the export dialog hint says so); ABC import does not read `transpose=`.
- One transposition per part for the whole piece (no change in the middle, for example clarinet in B-flat to A).
- A score of many parts in different transpositions is not extracted into single parts yet (separate later milestone).
- **Makam key signatures (M15-5):** only Rast is listed (its signature checked by the owner); other makams are added only from a named source. A custom key signature is ignored on transposing parts, and a plain ♯ in it stays one semitone (so the F sharp of Rast sounds at 100 cents unless the score's AEU tuning is on, see M15-8).
- **AEU tuning (M15-8):** the setting is per score and off by default; with it on, a plain ♯ is 4 komas and a plain ♭ 5 komas in playback, in the MIDI file and in the entry preview. It is not switched on by itself on import (the report only hints). Transposing parts get the same treatment as other notes (the shift is applied after).
- **ABC and komas (M15-4):** the ABC standard 2.1 has no koma sign, so other programs see the nearest semitone; the exact values travel only in MiLaSi's own `%%milasi:koma` lines and are restored only by MiLaSi, and only when the notes still match (a hand-edited file loses them, with a report line). Komas on grace notes are written as the nearest semitone and not restored.
- **Folk music signs (M15-7):** a score has one sign set (art music AEU signs, or folk digits 1–7 over a sharp or flat), set for the whole score in Score information. Only one folk key signature is listed (B flat with 2 komas, seen in the TRT THM pages the owner checked); others are added only from a source the owner has checked. A plain ♯ or ♭ is not turned into a digit sign: it stays a semitone, or 4 / 5 komas with the AEU tuning. Folk detection of a MusicXML file with no MiLaSi flag looks only for 2- and 3-koma values (0.4444 or 0.4528 and 0.6667 or 0.6792 semitone); a folk file with only 1, 4, 5 komas is read as art music. Digits 8 and 9 are not used in folk scores (owner check) and are not offered.
- **Percussion staves (M15-9, M24):** only staves of one percussion sound (a Tef) are imported, as a drum part (`Part.drumKey`), with the percussion clef (five lines, or one line for a one-line staff); the rhythm is played as that key on the percussion channel. The parts dialog has a sound list (Turkish suggestions, pitched percussion, drum kit keys); the Turkish suggestions are a first guess by name, to be checked by ear. A drum kit (several sounds in one staff) is still left out, with the report. The built-in fallback synthesizer has no drum sounds: use a SoundFont for the real sound.
- **Koma transposition (M30):** in koma mode a Western sharp counts 4 komas and a flat 5 (AEU); a result that is a whole number of komas without a sign (for example 2) is refused. Sounding pitch is not changed.
- **SymbTr MusicXML (M30):** the koma signs of the notes are read exactly (see `m30-koma-transpose.md`); the key signature of these files is still read as before (their `key-alter` values are koma counts), so check a piece's donanim after importing it. The collection's licence (CC BY-NC-SA 4.0) does not allow it in this repository.
- **Workspace (M31):** the tabbed toolbar has four fixed tabs (no user-defined toolbar); focus mode is not remembered between visits; the work width A4 uses the printable width of the score's page setup and does not change the zoom; the shortcut guide draws a US-style keyboard (key labels follow the user's layout when the browser can tell).
- **Look (M32):** the side panel is tuned for laptop widths from about 1280 px, and phones are not a target; the printed keyboard sheet draws a US-style keyboard (key labels follow the user's layout when the browser can tell) and its how-to text is written by hand, so it must be read again when a shortcut changes.
