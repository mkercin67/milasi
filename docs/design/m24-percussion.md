# M24 – Percussion

## Goal
Percussion parts (Tef, Bendir, Darbuka, Kudüm, drum kit sounds) look right and sound as chosen.

## Decisions
- **Percussion clef.** New `ClefSign` `'P'`. Line 2 is the five-line staff (clef drawn on the middle line); line 1 is the
  one-line staff. Notes are written at the display position of the treble clef, so MusicXML import/export keep working. No octave shift.
- **One-line staff.** Only the middle line is drawn. The layout works on a copy (`applyOneLineStaves`) in which every note sits on that
  line (first pitch of a chord, no accidentals). The score itself keeps its pitches.
- **Sound list.** The parts dialog has a list per part: automatic, Turkish suggestions, pitched percussion programs, and the General MIDI
  drum keys 35–81. Command `setPartSoundChoice(partId, 'auto' | 'p:N' | 'k:N')` sets `Part.sound` / `Part.drumKey`.
- **Turkish suggestions** (Tef→54, Bendir→41, Darbuka düm/tek/ka→64/63/62, Def→54, Kudüm→61) are a first guess by name. The choice of
  the best key is made by ear with the SoundFont in use; the neighbours in the list are there for that.

## Mixer (added 07.12.2026, after the owner's remark)
The mixer's sound button knew only General MIDI programs, so a drum part (Tef) showed "Automatic (Acoustic Grand Piano)" while it
played drum key 54, and a Bendir with the Timpani program showed "Automatic (piano)" in the list.
- A drum part's button says "Davul: <name>"; its automatic entry says just "Otomatik".
- The open list of a percussion part (or any part, while searching) also has the Turkish rhythm instruments and the drum kit sounds;
  choosing one is `setPartSoundChoice(partId, 'k:N')`, choosing a program or "automatic" on a drum part clears the drum key.
- The sound in use is scrolled into view when the list opens.
- "timpani" is a known automatic sound (program 47).

## Not in this milestone
Drum kits with several sounds in one staff; real Turkish percussion samples (needs a SoundFont).

## Tests
`tests/core/m24_percussion.test.ts` (PC1–PC6, B863–B868).
