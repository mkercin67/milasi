# M13-3c: mixer panel (design note)

Status: APPROVED by the owner on 04.12.2026 ("kabul", all three recommendations as written) and DONE, accepted on 05.12.2026 ("hepsi kabul"). Part of M13 (SoundFont). Written 04.12.2026, at the owner's wish after the look of the MuseScore mixer.

## 1. The problem

The mixer today is a small drop-down menu with one row per part (sound list, M, S, a small volume slider). It works, but it is cramped: no pan, no level meters, no metronome or master volume next to the parts, and it is hard to see "who is playing" at a glance. The owner likes the MuseScore mixer: one **vertical strip per part**.

## 2. What the owner gets (the picture)

A panel docked at the bottom of the window, opened by the existing "Mikser" button, closed by the same button or a small x. One strip per part, left to right in score order, then the metronome strip and the master strip at the right end. Each part strip, top to bottom:

1. part name (full name, two lines allowed);
2. **sound button**: shows the name of the sound; a click opens the 128-name list with "Automatic (...)" first (the list of M13-3b, unchanged in its behaviour and its test ids);
3. **pan** slider (left 100 to right 100, double click returns to the centre);
4. **level meter** and **volume fader** side by side (vertical);
5. **M** and **S** buttons.

Metronome strip: its volume fader and a switch (the metronome on/off button of the toolbar stays; both show the same state). Master strip: the master volume (today the speaker button and volume of the toolbar; they stay and show the same value), with a meter of the mix.

## 3. Decisions (D1 to D6), recommended

- **D1 One mixer, not two:** the panel **replaces** the small menu; the button "Mikser" opens the panel. All existing behaviour stays (mute, solo and volume are heard at once while playing, M13-3b fix; `Player.setMixer`, `mixer.ts`). The test ids of the sound, M, S and volume controls (`mixer-sound-<id>`, `mixer-mute-<id>`, `mixer-solo-<id>`, `mixer-volume-<id>`) are kept, so the tests MS1 to MS3 and ML1 to ML5 stay valid; only the layout and the CSS change.
- **D2 Level meter: follows the notes, not the audio (recommended).** The meter value of a part is computed from what the player hands to the engine: each note raises the level to (velocity x part volume), and the level then falls smoothly (about 0.3 s release, redrawn 30 times a second, only while playing and while the panel is open). It works the same with the SoundFont, the built-in synth and a fake engine, it needs no new audio code, and it is tested without a browser. A mute makes the meter fall to zero because no note is handed out. What it is not: a true loudness meter (a held loud note and a quick soft one look alike by velocity only). A true per-channel audio meter is possible later (the synthesizer core can give the dry output of each channel), but it needs the live engine to move onto the core on the main thread, which is a larger change than this panel deserves. The master strip meter uses the maximum of the part meters.
- **D3 Pan: saved with the part (recommended).** `Part.pan?: number`, -1 (left) to 1 (right), 0 or absent is the centre; optional, like `sound`, so **no schema version change**; validated (finite number in -1..1, else error `invalid-part-pan`); command `setPartPan` (undoable, like `setPartSound`). MuseScore keeps pan in the score too, and MusicXML has a place for it (`<pan>` of `<midi-instrument>`, -90..90 degrees): written when not 0, read back. ABC does not keep it (listed in KNOWN_ISSUES, like the sound). The SoundFont engine sends MIDI controller 10 (pan) on the channel of the part, in time order with the other channel messages (so it is also in the WAV export). The built-in Tone synth ignores pan (documented in KNOWN_ISSUES; it is only the fallback). While playing, a change is heard at once (the same path as the volume: channel controller, no restart).
- **D4 Metronome volume** is a playback setting (like the speed, the loop), not saved in the score: `practice.metronomeVolume` 0..1, default as today (loud as now = 1). Click level is applied by the engine (velocity of the click for the SoundFont, `volume` of the click synth for Tone).
- **D5 Master volume** stays one value, the one the toolbar already has; the master strip is a second view of it, not a second setting.
- **D6 Size and small screens:** the panel is as high as it needs (about 260 px); with many parts it scrolls sideways; the score area shrinks while it is open (it is not drawn over the score). It has no drag handle in this step (the old 460 px width handler of the menu is dropped).

## 4. Where the code changes

- `src/core/model.ts` (`Part.pan?`), `validate.ts` (`invalid-part-pan`), `ensembleCommands.ts` (`setPartPan`).
- `src/io/musicxml/export.ts` and `import.ts` (`<pan>`).
- `src/playback`: `TriggerNote.pan?` (from the part), `SoundFontEngine` (controller 10 per channel, like the volume), new pure `meters.ts` (level follower: `levelsAt(notes, now)`), `Player` (a read-only `levelsNow()`), metronome volume in the click calls. Layer rules stay (playback does not import ui).
- `src/ui/toolbar/MixerPanel.tsx` (rewritten as strips; split into `MixerStrip.tsx` if it grows), `App.tsx` (docking, pan handler), i18n en/tr.
- Not touched: the SoundFont loading, the WAV renderer beyond the controller 10 messages it already receives from `handOverAll`, the score layout.

## 5. Steps

- M13-3c-1 model: `Part.pan`, validation, command, MusicXML, tests.
- M13-3c-2 engine: pan as controller 10 in the SoundFont engine (also live while playing), metronome volume, tests with the fake synth.
- M13-3c-3 meters: the pure level follower and `Player.levelsNow`, tests.
- M13-3c-4 panel: the strips, docking, pan, meters, metronome and master strips, i18n; component tests; owner looks at it and listens.

Each step ends with `npm run check` green and the owner's commit, as before.

Progress:
- M13-3c-1 (04.12.2026): `Part.pan`, `invalid-part-pan`, `setPartPan`, MusicXML `<pan>` (degrees, clamped to -90..90 on import); tests PN1 to PN5.
- M13-3c-2 (04.12.2026): `TriggerNote.pan`; the SoundFont engine sends controller 10 (-1 is 1, centre 64, 1 is 127) before the program, only when it differs, and remembers the pan the synthesizer really has across a stop and a mixer change; the WAV export carries it; a score change that is only a pan (`onlyPanChanged`) no longer stops playback and is heard at once (the waiting notes are handed out again, as for mute and solo); `Player.setMetronomeLevel` and a `level` argument of `AudioEngine.click` (SoundFont: click velocity, Tone: click velocity too, 0 is silent); tests PE1 to PE11. The metronome level has no control yet (step 4).
- M13-3c-3 (04.12.2026): `src/playback/meters.ts` (pure): a note rises at once to velocity x part volume, falls like exp(-t/0.6 s) while it sounds, and to zero in 0.25 s after its end; mute, solo and volume of the mixer apply; the master level is the loudest part. `Player.levelsNow()` gives the levels at the engine clock (zero when not playing, paused or in the count-in). Tests ME1 to ME7. The panel that draws them is step 4.
- M13-3c-4 (04.12.2026): the panel. `MixerButton` (toolbar) and `MixerDock` (docked between the score and the status bar, so the score shrinks while it is open): one strip per part (name, sound list, pan, meter and fader, M, S), the metronome strip (switch and volume, `practice.metronomeLevel`) and the master strip (volume, mute, meter of the mix); `MixerDockLive` keeps the levels (about 30 times a second while playing, only the panel is drawn again). Pan is set when the slider is let go (one drag is one undo step; double click: centre); it does not stop playback. The panel is also shown for a score with one part (it was hidden before; a single flute needs its sound list too). Tests MD1 to MD6; MP and MS tests moved to `MixerDock`. Checked in the browser: the meters follow the music and fall to zero at Stop; pan, undo and the double click.
- M13-3c-5 (04.12.2026, after the owner's look): (1) **bug:** a score file with `<midi-program>1</midi-program>` on every part (the owner's "Sen Dökme Gözyaşını", written by a script; many programs write 1 when nobody chose a sound) turned flute, bağlama and guitar into piano, because the import took program 1 as a choice. In a file that is not from MiLaSi program 1 is now ignored (the automatic sound stays); in a MiLaSi file (`<software>MiLaSi</software>`) it is exact; test PX5; checked on the real file: voice 52, bağlama 104, flute 73, guitar 24. (2) **look:** the panel is restyled like the MuseScore mixer: light strips of equal rows, blue sound and name buttons (pink master), styled pan slider with its value box, white fader thumb on a dark track, dark LED meters, M and S buttons in the same colours; the styles are one `<style>` block of the component (`.mx-*`).
- M13-3c-6 (05.12.2026, owner: "arama kabul, gri alan a"): (1) the sound of a part is a button that opens a small window with a **search box** and the list (`SoundPicker`): "Automatic (name)" stays on top, the other 128 sounds are searched by their English and Turkish names (`GM_TURKISH_NAMES`, `searchSounds`: every word must match, case and Turkish letters ignored, so "flut", "FLÜT" and "flute" all find the flute; "bağlama" and "saz" find the sitar, "ney" the shakuhachi, "kanun" the dulcimer, "zurna" the shanai); arrow keys move, Enter chooses the highlighted one (the first sound found while searching), Escape or a click outside closes; the window opens upward from the button (fixed position, so the scrolling strip does not cut it). (2) the grey boxes above the metronome and master strips now name the click sound ("Tahta blok" for the SoundFont, "Tık sesi" for the built-in synth) and the sound source in use (MuseScore General, the owner's file name, or the built-in synth, also when the SoundFont failed to load). Tests SQ1 to SQ7, MS1 to MS4, MD7. Checked in the browser. The key checks of the list are in `keymap.ts` (`mapListNavigationKey`, test LK1), because the architecture test `no_raw_keyboard_events` allows no `e.key` / `e.code` comparison outside it (the first version had them in the component and the owner's `npm run check` caught it).

## 6. Tests (names by step)

- Model: a part keeps its pan through JSON and MusicXML (not written when 0); an invalid pan is reported; `setPartPan` undoes.
- Engine: the pan controller is sent before the first note of a channel and again only when it changes; pan 0 sends the centre value 64; a pan change while playing sends the controller at once; the click volume changes the click velocity.
- Meters: a note raises its part's level, the level falls to zero within 0.5 s, a muted part stays at zero, the master level is the maximum.
- Panel: one strip per part plus metronome and master; the old test ids still work; the pan slider calls the handler; the meters are drawn only while the panel is open.

## 7. Open questions for the owner

1. **D2:** is a meter that follows the notes enough (recommended), or do you want a true audio meter even if it costs a larger change later?
2. **D3:** pan saved in the score (recommended) or only a playback setting?
3. **D1/D6:** the panel docked at the bottom (recommended), or a floating window you can move?

Reply "kabul" to accept the recommendations as written, or tell me which of the three to change.
