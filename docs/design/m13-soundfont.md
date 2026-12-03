# Sampled instrument sounds, SoundFont (milestone M13), design for approval

Status: DESIGN, waiting for the owner's "kabul". No code is written before it.

M11 made playback follow the score, but every instrument is still a built-in synth wave (triangle, sine, sawtooth, square). Melis hears a flute as a square wave. M13 lets playback and the WAV export use a **SoundFont** (.sf2, .sf3 or .dls file), so a flute sounds like a flute and a piano like a piano.

## 1. What the owner needs

- Melis plays her flute and piano pieces from MiLaSi and hears real instruments.
- The same sound in the WAV export.
- Nothing breaks for someone who does not load a SoundFont: the built-in synth stays the default and the fallback.
- The licence rule of the project (`docs/CORPUS_POLICY.md`, GPL-3.0-or-later): no file enters the repository before its licence is verified.

## 2. What I found (checked 03.12.2026)

Sound files:

| SoundFont | Size | Licence | Fit |
|---|---|---|---|
| MuseScore_General (sf3) | 35.9 MB (sf2: 208 MB) | MIT, parts public domain or CC0 (Debian copyright file lists the parts) | compatible with GPL-3.0-or-later; full GM set, what MuseScore itself ships |
| FluidR3Mono_GM (sf3) | 13.8 MB | MIT | compatible; smaller, plainer sound |
| TimGM6mb | 5.7 MB | "GNU GPL, version 2" (per the MuseScore handbook) | unclear: GPL-2.0-only is not compatible with GPL-3.0-or-later, so not used unless the file says "or later" |
| GeneralUser GS | 29.8 MB | its own licence ("use without restriction"), but the author writes he cannot be 100 % sure where every sample came from | not used in the repository (provenance not verifiable) |
| Arachno, Magic, others | 70-150 MB | unclear or own terms | not used |

Players (JavaScript):

| Library | Licence | Notes |
|---|---|---|
| spessasynth_lib / spessasynth_core | Apache-2.0 | plays SF2, SF3 and DLS; WebAudio wrapper plus a core that does not need WebAudio; TypeScript types. Apache-2.0 may be used in a GPL-3.0 project (the combined work is GPL-3.0) and is on the allow list of `scripts/checkLicenses.mjs` |
| smplr / soundfont-player / WebAudioFont | MIT or similar | load pre-rendered instrument files from third-party hosts; each instrument has its own sample licence and the app would depend on an outside server; not wanted |
| own SF2 parser and sampler | GPL-3.0 | large work (envelopes, loops, filters, SF3 decoding) with a high risk; not wanted |

## 3. Decisions (D1 to D8), recommended

- **D1 Player:** spessasynth (Apache-2.0), behind the existing `AudioEngine` interface, so the rest of playback does not change.
- **D2 Sound file:** none in the repository. The user chooses a SoundFont file on his computer ("Load a SoundFont..."); the file is kept in the browser (IndexedDB) so it is remembered, and can be removed. `docs/howto/` explains where to get MuseScore_General.sf3 (MIT). Whether a later release should bring one file or offer a download is **not decided here** (section 8, question 2).
- **D3 Choice and fallback:** playback settings get "Sound: Built-in / SoundFont (name)". Built-in stays the default. If the file cannot be read or the audio worklet is not available, MiLaSi says so once and plays with the built-in sounds.
- **D4 Mapping:** the General MIDI program comes from the existing `gmProgram(part)` (the same numbers as the MIDI export); a pizzicato note ("plucked") uses program 45; the mixer volume of a part becomes the channel volume; mute and solo already remove notes before the engine. Percussion (channel 10) is not part of M13 (MiLaSi has no percussion staves yet).
- **D5 WAV export:** uses the same SoundFont. The offline render runs with the core of the library on the main thread (no real-time audio needed). If it fails, the export falls back to the built-in sounds and says so.
- **D6 Size and time:** an SF3 file is decoded when loaded (seconds, hundreds of MB of memory for the big files). A progress line is shown; files over 100 MB get a warning before loading.
- **D7 Tests:** the engine is tested with a fake synth (which messages are sent: program, channel volume, note on/off, pizzicato program, stop); the mapping and the settings are pure functions. CI plays no sound; the owner listens.
- **D8 Licence record:** `docs/THIRD_PARTY.md` (new) lists spessasynth with its licence and version; `docs/CORPUS_POLICY.md` gets a section for sound files (allowed: public domain, CC0, MIT, BSD, Apache-2.0, GPL-3.0-or-later; not allowed: NonCommercial, GPL-2.0-only, unclear provenance).

## 4. Steps

- M13-1 engine seam: `SampleSynth` interface, `SoundFontEngine` (implements `AudioEngine`) with the mapping, a fake synth for the tests, the setting "sound source" in the playback state. No library yet.
- M13-2 library: add spessasynth, real synth behind `SampleSynth`, loading a file from an `ArrayBuffer`, errors, worklet set-up for Vite.
- M13-3 interface: settings section "Sound" (load, name, remove, source choice, progress, warning), IndexedDB storage, i18n en/tr.
- M13-4 WAV export with the SoundFont (offline) and the fallback.
- M13-5 docs: how-to, `THIRD_PARTY.md`, corpus policy section, `KNOWN_ISSUES.md`, `feature-parity.md`.
- M13-6 acceptance: the owner loads MuseScore_General.sf3, plays "Sen Dökme Gözyaşını", the flute and piano fixtures and a WAV export, and listens; owner approval to close M13.

## 5. Tests (names by step)

- Engine: program change before the first note of a channel; the same program is not sent twice; the pizzicato program is used for "plucked" notes and the normal one comes back; mixer gain changes the channel volume; stop sends all-notes-off; notes of different parts do not share a channel by mistake.
- Settings: the choice and the file name are remembered; a missing or damaged file gives the fallback and one message.
- Export: with a fake synth the offline render asks for the same notes as `audioTriggers`; fallback path.
- Licence: `checkLicenses` accepts the new dependency; no `.sf2`, `.sf3` or `.dls` file is tracked in git (a test over `git ls-files` is not possible in vitest, so a check script `checkNoSoundFiles` joins `npm run check`).

## 6. Risks

- **AudioWorklet and Vite:** the library loads a worklet module; the bundler set-up must work in dev, build and CI. Mitigation: M13-2 proves it first with a small page before the interface is built.
- **Memory:** large SoundFonts can exhaust a small laptop. Mitigation: warning, small file recommended (SF3), fallback.
- **Latency and timing:** the current engine schedules with Tone.js times; the sample synth has its own clock. Mitigation: both use the WebAudio clock of one `AudioContext`; the engine's `now()` is the context time.
- **Library change:** spessasynth is young and its API changed between major versions. Mitigation: a version is pinned, and all calls sit in one file (`SampleSynth` adapter).
- **Licence of the user's file:** the file stays on the user's computer and is never uploaded or committed; MiLaSi does not judge its licence.

## 7. Where the work is reused

The `SampleSynth` seam and the program mapping are what a later M14 pedal (sustain controller) and M15 microtonal playback (pitch bend per note) need.

## 8. Decisions I need

1. Do you accept D1 to D8 as recommended?
2. Sound file for Melis: is it enough that you load a file yourself once (recommended for now), or do you want MiLaSi to bring MuseScore_General.sf3 (36 MB, MIT) with the program? Bringing it makes the first start heavier and needs the licence text of that exact file in the repository; I would decide that after M13-5, with you.

## 9. Not decided here, for later

Percussion, per-note articulations from the SoundFont (staccato samples), reverb and pan, several SoundFonts at once, SFZ files, a built-in instrument picker per part.
