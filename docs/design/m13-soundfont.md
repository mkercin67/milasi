# Sampled instrument sounds, SoundFont (milestone M13), design for approval

Status: **M13 CLOSED on 05.12.2026** (owner: "hepsi kabul" after listening: M13-3c mixer panel and M13-6 acceptance; CI #196 green). APPROVED by the owner on 03.12.2026 ("ONAYLANDI", with D2 as revised: MuseScore_General.sf3 is the standard sound and the user can load his own file). Steps and progress: section 10.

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
- **D2 Sound file (decided by the owner):** MuseScore_General.sf3 (version 0.2, about 36 MB, MIT) is the **standard sound** of MiLaSi, because the built-in synth sounds worse than MuseScore. It is committed once as a static file (`public/soundfonts/MuseScore_General.sf3`) together with its licence texts (`MuseScore_General_License.md`, readme, changelog), which the MIT licence requires to travel with it. It is not part of the JavaScript bundle: it is fetched when the first sound is needed, shown with a progress line, and kept in the browser (cache and IndexedDB) so the next start is fast. The user can also choose **his own** SoundFont file ("Load a SoundFont...", .sf2, .sf3 or .dls), which is kept in IndexedDB and never uploaded.
- **D2a Checking the file before it enters the repository:** I cannot download it (no network in my workspace), so the owner puts the file in `public/soundfonts/`. I then check, on the exact file: the size (about 35.9 MB), the SoundFont header (RIFF `sfbk`) and its info text (name, copyright, comment), the SHA-256, and the licence files that must stand beside it. The checksum and the source address go into `docs/THIRD_PARTY.md`. Only after this check the file is committed. The licence history of the parts (Fluid R3 under MIT; the Drumline samples CC0; the Splendid Grand piano public domain; the Community Edition samples CC0) is copied into `THIRD_PARTY.md`.
- **D3 Choice and fallback:** playback settings get "Sound: MuseScore General (standard) / Built-in synth / My SoundFont (name)". The standard is MuseScore General. The built-in synth stays as the fallback (file not yet loaded, memory problem, no audio worklet, tests) and as a choice for slow computers; MiLaSi says so once when it falls back.
- **D4 Mapping:** the General MIDI program comes from the existing `gmProgram(part)` (the same numbers as the MIDI export); a pizzicato note ("plucked") uses program 45; the mixer volume of a part becomes the channel volume; mute and solo already remove notes before the engine. Percussion (channel 10) is not part of M13 (MiLaSi has no percussion staves yet).
- **D5 WAV export:** uses the same SoundFont. The offline render runs with the core of the library on the main thread (no real-time audio needed). If it fails, the export falls back to the built-in sounds and says so.
- **D6 Size and time:** the 36 MB file adds 36 MB to the repository and to the built site (once; a new version of the file would add its size again, so the file is replaced rarely). The SF3 is decoded when loaded (seconds, memory in the hundreds of MB). A progress line is shown; a file the user chooses that is over 100 MB gets a warning before loading.
- **D7 Tests:** the engine is tested with a fake synth (which messages are sent: program, channel volume, note on/off, pizzicato program, stop); the mapping and the settings are pure functions. CI plays no sound; the owner listens.
- **D8 Licence record:** `docs/THIRD_PARTY.md` (new) lists spessasynth and MuseScore_General with licence, version, source and SHA-256; `docs/CORPUS_POLICY.md` gets a section for sound files (allowed: public domain, CC0, MIT, BSD, Apache-2.0, GPL-3.0-or-later; not allowed: NonCommercial, GPL-2.0-only, unclear provenance). The program shows the MuseScore General copyright text in its About or help text.

## 4. Steps

- M13-0 the sound file: the owner places `MuseScore_General.sf3` and its licence files in `public/soundfonts/`; I verify it (D2a); `checkSoundFiles` joins `npm run check` (only this one file with this checksum may be tracked; any other .sf2/.sf3/.dls is an error).
- M13-1 engine seam: `SampleSynth` interface, `SoundFontEngine` (implements `AudioEngine`) with the mapping, a fake synth for the tests, the setting "sound source" in the playback state. No library yet.
- M13-2 library: add spessasynth, real synth behind `SampleSynth`, loading a file from an `ArrayBuffer`, errors, worklet set-up for Vite.
- M13-3 interface: settings section "Sound" (source choice, load my file, name, remove, progress, warning), loading of the standard file with cache, IndexedDB storage, i18n en/tr.
- M13-4 WAV export with the SoundFont (offline) and the fallback.
- M13-5 docs: how-to, `THIRD_PARTY.md`, corpus policy section, `KNOWN_ISSUES.md`, `feature-parity.md`.
- M13-3c mixer panel (added 04.12.2026 at the owner's wish, after the look of the MuseScore mixer; its design note is `docs/design/m13-3c-mixer-panel.md` (draft 04.12.2026, waiting for the owner's approval before any code): one vertical strip per part with the name of its sound (a button that opens the sound list of M13-3b), a volume fader with a level meter, pan, M and S, a strip for the metronome and one for the master volume. Open questions for that note: where the meter value comes from (the library can give the output of each channel; if that is too heavy, a meter that follows the notes), whether pan is saved with the score (a field of the part, like `sound`) or is a playback setting, and whether the panel replaces the small mixer menu or is opened from it (docked at the bottom or floating). The existing mute, solo and volume code (`mixer.ts`, `Player.setMixer`) stays the base.
- M13-6 acceptance: the owner plays "Sen Dökme Gözyaşını", the flute and piano fixtures and a WAV export, and listens; owner approval to close M13.

## 5. Tests (names by step)

- Engine: program change before the first note of a channel; the same program is not sent twice; the pizzicato program is used for "plucked" notes and the normal one comes back; mixer gain changes the channel volume; stop sends all-notes-off; notes of different parts do not share a channel by mistake.
- Settings: the choice and the file name are remembered; a missing or damaged file gives the fallback and one message.
- Export: with a fake synth the offline render asks for the same notes as `audioTriggers`; fallback path.
- Licence: `checkLicenses` accepts the new dependency; no sound file other than the standard one (checked by size and SHA-256) is tracked in git: the check script `checkSoundFiles` joins `npm run check`.

## 6. Risks

- **AudioWorklet and Vite:** the library loads a worklet module; the bundler set-up must work in dev, build and CI. Mitigation: M13-2 proves it first with a small page before the interface is built.
- **Memory:** large SoundFonts can exhaust a small laptop. Mitigation: warning, small file recommended (SF3), fallback.
- **Latency and timing:** the current engine schedules with Tone.js times; the sample synth has its own clock. Mitigation: both use the WebAudio clock of one `AudioContext`; the engine's `now()` is the context time.
- **Library change:** spessasynth is young and its API changed between major versions. Mitigation: a version is pinned, and all calls sit in one file (`SampleSynth` adapter).
- **Licence of the user's file:** the file stays on the user's computer and is never uploaded or committed; MiLaSi does not judge its licence.

## 7. Where the work is reused

The `SampleSynth` seam and the program mapping are what a later M14 pedal (sustain controller) and M15 microtonal playback (pitch bend per note) need.

## 8. Decisions I need

1. Do you accept D1 to D8 as revised (the only change from the first version is D2: the standard file travels with the program)?
2. Decided: MuseScore_General.sf3 is the standard, the user can load his own. The owner downloads the file (from MuseScore, the page for the MuseScore_General SoundFont) and puts it in `public/soundfonts/`; section 4, M13-0.

## 9. Not decided here, for later

Percussion, per-note articulations from the SoundFont (staccato samples), reverb and pan, several SoundFonts at once, SFZ files, a built-in instrument picker per part.

## 10. Progress

- **M13-1** (engine seam, no library yet): `SampleSynth` (what a sample synthesizer must do), `TimedQueue` (the synthesizer cannot schedule, so due events are handed out by a 10 ms timer; equal times by priority: note off, volume, program, note on), `SoundFontEngine` implementing `AudioEngine` (program change and channel volume only when they change, velocity 1-127, pizzicato program 45, click as wood block on the percussion channel, stop silences the synthesizer), `SoundSource` setting (standard, built-in, custom; falls back to standard), and `TriggerNote.program` (General MIDI program of the part, set by the player and by the export). Not yet used by the program: the library and the sound file come in M13-0 and M13-2. Tests SE1-SE12.
- **M13-0** (the sound file): `public/soundfonts/MuseScore_General.sf3` (v0.2, 39,900,972 bytes) with its licence and changelog, placed by the owner and verified by the project lead on 03.12.2026 (complete RIFF, info text says MIT and names the same copyright holders as the licence file). Record and SHA-256 in `docs/THIRD_PARTY.md`; sound file rules in `docs/CORPUS_POLICY.md` section 5; `scripts/checkSoundFiles.mjs` is part of `npm run check` and allows only this file; `.gitattributes` marks `*.sf3` and `*.sf2` as binary.
- **M13-2** (the library): spessasynth_lib 4.4.12 added; `SpessaSampleSynth` (the only file that calls it: AudioContext, audio worklet, loads the SoundFont, notes with the library's own `time`) and `loadSoundFontFile` (progress). The library keeps messages with a future time and cannot cancel them (this was changed in M13-3b, see below). Until the sound settings exist (M13-3) the address `?sound=soundfont` switches playback to the standard SoundFont; without it nothing changes. Tests SE13, SL1-SL3. The real synthesizer cannot be tested in CI (no audio); the owner listens.
- **M13-3** (interface): `SwitchableEngine` (the one engine of `Player`; changes the sound source, falls back to the built-in sounds once with a message), `soundStore.ts` (remembered choice in `localStorage`, the user's own SoundFont in IndexedDB, header check, 100 MB warning), `SoundSettings` in the toolbar. Tests SS1-SS7.
- **M13-3b** (sound of a part): `Part.sound`, `setPartSound`, Turkish names in the automatic choice, `<midi-program>` in MusicXML, a sound list per part in the mixer. Tests PS1-PS7, PX1-PX4, MS1-MS3.
- **M13-3b fix, stuck notes and mixer (04.12.2026):** the owner heard the last note go on after Stop and mute/solo come late. Measured in the browser: after Stop a new note began 0.25 to 0.4 s later, because notes handed to the library with a future time stay in its queue, which cannot be cleared. The engine now hands events over when their time has come (pump every 5 ms, `LOOKAHEAD_SECONDS` 0.0025) and sends them without the library's `time`; so a stop has nothing left to cancel (the second delayed stop was removed). Timing measured: gaps between notes 248 to 251 ms for 250 ms. While playing, `Player.setMixer` asks the engine (`mixerChanged`) to drop the waiting notes and to silence the channels of parts that are no longer heard (MIDI controller 120), then hands the notes out again; mute and solo are heard within about 10 ms. Tests ML1-ML5.
- **M13-4 WAV export with the SoundFont (04.12.2026):** the export renders with MuseScore General (or the owner's own file) faster than real time, with the mixer (mute, solo, volume) and a range selection applied; if the SoundFont cannot be loaded or rendered, the built-in sounds are used and a message says so. Deviation from the plan: the library's audio worklet cannot render offline (Chromium ignores worklet messages in an `OfflineAudioContext`: measured, a silent file), so the render uses the synthesizer core of the same library (`spessasynth_core`, Apache-2.0, already installed as the library's own dependency, now a direct dependency) in blocks of 128 frames in the main thread, each message at its exact frame, yielding to the page every 2 s of audio. The messages are those of the live engine (`handOverAll`, tests SR1-SR3); the peak is scaled down to 0.98 when it would clip. Measured in the browser: 3 s of flute is rendered in 0.3 s, the first note starts at frame 149, the second one sounds at 1 s.
- **M13-4 accepted (04.12.2026, CI #189).**
- **M13-5 docs (04.12.2026):** `docs/howto/soundfont.md` (Turkish and English), `KNOWN_ISSUES.md` section 2 rewritten (size and first load, koma/detune not played, no percussion, hidden tab timing, ABC does not keep the part sound, own SoundFont, mixer, WAV), `THIRD_PARTY.md` and `THIRD_PARTY_LICENSES.md` (spessasynth_lib, spessasynth_core, stb-vorbis, fflate, MuseScore General), `feature-parity.md` (SoundFont, part sound, WAV rows DONE; mixer panel PLANNED M13-3c). The MuseScore General copyright notice is the tooltip of the sound selection (`toolbar.soundCredit`): the program has no About dialog yet.
- **M13-6 acceptance and close (05.12.2026):** the owner listened and looked (mixer panel, search, pan, meters, metronome and master strips, WAV export) and wrote "hepsi kabul". M13 is closed. Open items carried to KNOWN_ISSUES: koma / detune is not played (M15), no percussion staves, the 36 MB first load, the 1.8 MB main chunk, ABC does not keep part sound or pan, the meters follow the notes, the built-in synth ignores pan. The automatic sound of bağlama and saz stays Sitar (104); it can be changed with one line in `src/core/partSound.ts` if the owner prefers Banjo or Shamisen.
