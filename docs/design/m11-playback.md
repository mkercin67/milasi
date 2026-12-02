# M11 — Playback that follows the score

Status: APPROVED by the owner on 01.12.2026 (all six questions as proposed). M11-1 to M11-5 done; M11-6 (acceptance and docs) written, waiting for the owner's approval to close.

## 1. Where we are

Playback exists since M6 and M7c-8, and it already understands more than the feature list suggests:

- `buildSchedule` (`src/playback/schedule.ts`) turns the score into timed notes: tempo per measure, dynamics (`pp`..`ff`, `sfz`, `fp`)
  as velocity, accent / marcato / tenuto / staccato, slurs (a slur keeps staccato from shortening), ties, grace notes
  (v1 convention), transposing instruments (sounding pitch).
- `expandRepeats` (`src/playback/repeats.ts`) plays repeat barlines and 1st / 2nd voltas.
- `Player` (idle / playing / paused, play from the cursor, position callbacks) and the mixer (mute, solo, volume per part,
  one synth timbre per instrument family).
- `ToneEngine` is the only file that imports Tone.js; `FakeEngine` lets tests run without audio. MIDI export exists (M9-9).

What the score shows but the sound ignores (this is what a student notices first):

| Notation | Sound today |
|---|---|
| Fermata | ignored |
| Ornaments (trill, mordent, inverted mordent, turn) | ignored |
| Crescendo / diminuendo hairpins | ignored (velocity jumps only at the next written dynamic) |
| Text marks ("pizz.", "arco") and bowing signs (M10) | ignored |
| Gradual tempo words ("rit.", "accel.") | ignored (the tempo box only sets a new tempo) |

And what a practising student needs from a player but does not have: slow the piece down without editing the tempo,
loop a few bars, hear a click before the start.

## 2. Scope (v1)

### A. Make the sound follow the notation (pure functions, no audio needed to test)

1. **Fermata.** The fermata event is held longer and the music after it moves later. All parts stop together
   (a fermata on one staff stretches that moment for the whole score, as every notation program does).
   Rule: the event sounds 2x its written length; a fermata on a rest holds the rest 2x.
2. **Hairpins.** Velocity moves smoothly from the dynamic at the start of the hairpin to a target at its end.
   Target: the next written dynamic if there is one before the hairpin ends or right after it; otherwise
   two steps up (crescendo) or down (diminuendo) on the pp..ff scale.
3. **Ornaments.** Trill, mordent, inverted mordent and turn are played as short note groups inside the written
   duration, with the neighbour notes taken from the key signature (diatonic). Trill: fast alternation (32nd notes);
   it starts on the UPPER note (Baroque practice, the repertoire of the project) — see Q2.
4. **Text-driven playing style.** "pizz." makes the notes after it short and plucked (new envelope of the strings
   family) until "arco" appears; nothing else in the text is interpreted in v1. Bowing signs stay silent.
5. **Gradual tempo.** "rit." / "rall." / "accel." are NOT interpreted in v1 (no end point is written in the score,
   so a guess would sound wrong); the tempo box keeps working. Listed under limits.

### B. Practice tools (player, not score)

6. **Speed**: 25 %..150 % of the written tempo (slider and a few presets), applied at playback time; the score tempo is unchanged.
7. **Loop**: repeat the selected measures (or the measures between two chosen bars) until stopped.
8. **Count-in and metronome click**: one bar of clicks before the start (optional), and an optional click during playback.
   The click is a synthesized tick (no sample file).

### C. Audio file

9. **WAV export** of the whole score (or the selected measures) through an offline render of the same schedule and
   timbres. MP3 is not offered: no GPL-clean encoder we want to ship (decision in Q5).

### Not in M11

- Pedal (M12), figured bass and continuo (M12), microtonal / koma playback (M13).
- Sampled instruments (SoundFont): a separate decision, see Q6.
- Jumps (D.C., D.S., segno, coda, fine): the model has no such marks yet, so they need a model and notation step first.
- MIDI keyboard input.

## 3. Design

### 3.1 Schedule (src/playback)

`buildSchedule` keeps one pass over the expanded measures and gains three small pure helpers, each in its own file so the
schedule file does not grow past reason:

- `timeWarp.ts`: collects the fermata positions of the expanded score (score-wide, by tick) and returns a function
  `warp(tick) -> seconds offset`. Every staff uses the same function, so the parts stay together. The existing
  `measureStarts`, `eventTimes` and `totalSeconds` come out of the warped clock, so the cursor and the playhead
  stay exact.
- `hairpinVelocity.ts`: given the hairpin spans of a staff and the velocity at start and end, returns the velocity at
  a tick (linear in the dynamic scale, not in raw velocity).
- `ornamentNotes.ts`: given a note, its ornament, the key signature at that tick and the written duration, returns the
  sub-notes (midi, start offset, length). Accidentals written on the main note do not change the neighbours; a
  neighbour is diatonic (one scale step) in v1.

`ScheduledNote` gets an optional `style?: 'plucked'` (set by "pizz."). `TriggerNote` carries it to the engine;
`ToneEngine` uses a short envelope for plucked notes of the strings family, other engines may ignore it.

### 3.2 Player

- `Player.setSpeed(factor)`: scales the clock only (schedule is built at 100 %, the player divides time by the factor,
  so changing speed while playing needs no rebuild).
- `Player.setLoop(range | null)`: range given as measure indexes of the EXPANDED score; at the end of the range the
  player restarts from its start time.
- `Player.setCountIn(bars)` and `setMetronome(on)`: the click is generated from `measureStarts` and the time
  signature (strong beat on the first), triggered through a new `AudioEngine.click(accent, atSeconds)` method
  (FakeEngine records it).

### 3.3 UI

- Playback toolbar: speed select (25, 50, 75, 100, 125 %), loop toggle (uses the selection), count-in toggle,
  metronome toggle. No new keyboard shortcut in v1 (the shortcut table stays unchanged, so `generateShortcuts --check` is not touched).
- Export dialog (M9-9): a "WAV" option next to MIDI.
- i18n en/tr for every label; the loop and count-in state are playback settings like the mixer: not saved in
  the score, not undoable.

### 3.3b WAV export

`Tone.Offline` renders the schedule with the same timbres into an `AudioBuffer`, which is written as 16-bit PCM WAV
(a small pure encoder in `src/playback/wav.ts`, easy to test byte by byte). The rendering needs a real WebAudio, so
the encoder and the offline call are separated: unit tests cover the encoder and the schedule; the E2E test covers the
download.

## 4. Steps

- **M11-1** Fermata (time warp) and hairpins. Tests, traceability.
- **M11-2** Ornaments.
- **M11-3** "pizz." / "arco" playing style.
- **M11-4** Speed, loop, count-in and metronome (player and toolbar).
- **M11-5** WAV export.
- **M11-6** Acceptance: Méditation fixtures (fermata, hairpins), the Barge BWV 1030 excerpt (trills), the text-marks phrase
  ("pizz."), all played through `FakeEngine` and compared note by note; the owner listens on screen.

Each step ends with `npm run check` green, CI green and the owner's check, as in M10.

## 5. Tests (planned)

- PB1 fermata: the held note is 2x long, the following notes move by the same amount; all staves share the shift.
- PB2 fermata on a rest; two fermatas in a row add up; a fermata inside a repeat is held on every pass.
- PB3 `measureStarts`, `eventTimes` and `totalSeconds` agree with the warped clock (cursor and playhead stay exact).
- PB4 hairpin ramps between two written dynamics; no later dynamic gives the two-step target; velocity stays in 0..1.
- PB5 trill, mordent, inverted mordent and turn produce the expected note groups for C major and for a key with flats;
  the group never lasts longer than the written note and never overlaps the next note.
- PB6 "pizz." marks the following notes as plucked until "arco"; other text changes nothing.
- PB7 speed 50 % doubles every time, changing speed while playing keeps the position.
- PB8 loop wraps at the end of the range; count-in produces exactly one bar of clicks with the first accented.
- PB9 WAV encoder: header, length and a known sample round-trip.
- PB10 the schedule of a score without fermata, ornament, hairpin or text is byte-identical to today's (no regression).
- Performance: schedule build for a 4-part, 200-measure score stays inside the existing playback budget.

## 6. Known limits (v1, to be written to KNOWN_ISSUES when built)

- Synth timbres only; ornaments and pizz. are approximations (see Q6 for sampled sounds).
- No gradual tempo ("rit.", "accel.") and no tempo curves; no swing; no articulation of "arco" vs "col legno" and other text.
- Ornament neighbours are diatonic; no accidental above or below the sign (the model has none yet), no long trill with a termination.
- Metronome click is a synthesized tick; the loop works on measures only.
- WAV only (no MP3, no stems per part).

## 7. Questions for the owner

- **Q1 — Fermata.** All parts stop together and the held event sounds twice as long, as proposed? (Alternative: a
  per-score setting for the factor; v1 keeps 2x fixed.)
- **Q2 — Trill start.** Start on the upper note (Baroque, matches Bach and Barge), as proposed? Or start on the main note
  (classical-romantic practice)? A per-ornament choice would need a model change and is left for later.
- **Q3 — Hairpin target.** When no dynamic follows, go two steps up or down (for example `p` to `f`), as proposed?
- **Q4 — Text.** Only "pizz." and "arco" change the sound in v1; everything else ("dolce", "espressivo") stays silent, as proposed?
- **Q5 — Practice tools and export.** Speed, loop, count-in/metronome and WAV export all in M11, as proposed? Or leave
  loop and metronome for a later practice milestone?
- **Q6 — Better sound.** Keep the built-in synths in M11 (no new dependency or download) and open a separate milestone
  for SoundFont/sampled instruments afterwards (needs a free-licence sound source whose licence is compatible with
  GPL-3.0-or-later, verified before any file enters the repository), as proposed?

## 8. Progress

- **M11-1** (fermata and hairpins): `src/playback/timeWarp.ts` (score-wide warp, extra time inserted where the fermata event ends),
  `src/playback/hairpinVelocity.ts` (straight ramp, default target two scale steps), both used by `buildSchedule`; hairpin spans
  are planned per staff in score ticks, so repeats ramp the same way on every pass. Tests PB1-PB12. Without a fermata the
  schedule arithmetic is exactly the old one.
- **M11-2** (ornaments): `src/playback/ornamentNotes.ts` (pure note groups: trill from the upper note in 32nds, mordent, inverted mordent, turn in 16ths;
  neighbours diatonic from the written key signature), used by `buildSchedule`. The group replaces the highest pitch of the note inside
  its written duration and ends on the main note; a tied note, a note with grace notes and a note too short for the ornament play as written.
  A trill on a fermata note trills for the whole held time. Tests PB13-PB23; the note counts of the BWV 772 (152 -> 166) and K. 545 (103 -> 106)
  acceptance tests changed on purpose.
- **M11-3** ("pizz." / "arco"): `pluckedAfterTexts` in `schedule.ts` decides the style from the text marks of each event (case and a final full stop do not
  matter; other text changes nothing). Plucked state runs per voice, across bars and rests, for string instruments only (violin, viola, cello, bass, harp, guitar).
  `ScheduledNote.style` / `TriggerNote.style` = `'plucked'`; `ToneEngine` plays plucked notes on a short sound (no sustain). Tests PB24-PB30.
- **M11-4** (practice tools): `Player.setSpeed` (25-150 %, the clock runs at that rate, durations are divided by it, the schedule is never rebuilt),
  `Player.setLoop` (repeats the range given to `playRange`, or the whole piece; the scheduler starts the next pass one lookahead window early,
  so there is no gap), `Player.setCountIn` (one bar of clicks, the playhead starts before 0 and is reported as 0), `Player.setMetronome` (clicks on
  every beat, may be switched while playing). `src/playback/metronome.ts` computes the click grid from the time signature and tempo (compound meters
  click on the dotted group of three). `AudioEngine.click`: `ToneEngine` plays a short sine tick, `FakeEngine` records clicks. UI: `PracticePanel.tsx`
  (speed select and loop, count-in, metronome toggles) in the playback toolbar; with the loop on, a range selection is the range that repeats.
  Tests PB31-PB49. Known limits: a speed change takes effect for notes not yet handed to the engine (up to one lookahead window later); during a fermata
  bar the clicks keep the written beat grid.
- **M11-5** (audio file): `src/playback/wav.ts` (16-bit PCM WAV writer, pure), `src/playback/exportAudio.ts` (the playback schedule as engine triggers: mixer
  mute, solo and volume apply, pizzicato style is kept, a range selection exports just that range, always at the written tempo),
  `renderNotesOffline` in `toneEngine.ts` (Tone.Offline with the same synths, limiter and volume as live playback; the synth setup is shared with `ToneEngine`
  so the file sounds like playback). "Ses (.wav)" in the export dialog; no progress bar in v1 (a few seconds for a short piece). Tests PB50-PB60;
  the offline render itself needs a real WebAudio and is checked by listening.
- **M11-6** (acceptance and docs): `tests/playback/m11_acceptance.test.ts` plays the acceptance pieces through the `Player` into a `FakeEngine` and compares them
  note by note with the schedule: Meditation (every note, the crescendo of mm. 15-16 rises from the pp to the f), BWV 140 (every fermata note lasts twice as long, the piece
  gets longer), BWV 772 and K. 545 (trills start with the written note and stay inside its length), the text marks phrase (pizz. bar plucked, arco bar not), the audio file
  triggers equal the schedule, and a sanity pass over all five pieces. Tests PB61-PB67. `KNOWN_ISSUES.md` has a section "Playback of the score marks"; `feature-parity.md` rows updated.
