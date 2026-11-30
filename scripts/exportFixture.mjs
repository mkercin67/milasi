// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Writes the acceptance fixture of the current step (Bach; the Beethoven file holds the owner's own entry and is never overwritten) to tests/private/ (git-ignored) as a .sfscore file,
 * so it can be opened in the program (File > Open) and compared with the scan.
 * Usage: npm run fixture:export
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { buildBachBwv140KeyboardMm1to6, buildBachBwv140Mm1to6 } from '../tests/fixtures/bachBwv140Mm1to6.ts';
import { buildSchubertD547Mm1to5 } from '../tests/fixtures/schubertD547Mm1to5.ts';
import { buildK545Mm1to7 } from '../tests/fixtures/mozartK545Mm1to7.ts';
import { buildBwv772Mm1to7 } from '../tests/fixtures/bwv772Mm1to7.ts';
import { buildBreidenbachMeditationMm13to21 } from '../tests/fixtures/breidenbachMeditationMm13to21.ts';
import { buildBreidenbachMeditationMm148to153 } from '../tests/fixtures/breidenbachMeditationMm148to153.ts';
import { buildHoffstetterSerenadeMm0to8 } from '../tests/fixtures/hoffstetterSerenadeMm0to8.ts';
import { buildClarinetPianoPhrase } from '../tests/fixtures/clarinetPianoOriginal.ts';
import { buildTextMarksPhrase } from '../tests/fixtures/textMarksOriginal.ts';
import { serializeScore } from '../src/io/json.ts';
import { exportMusicXml } from '../src/io/musicxml/export.ts';
import { exportMidi } from '../src/playback/midiExport.ts';

mkdirSync('tests/private', { recursive: true });
const files = {
  'bach_bwv140_7_mm1-6.sfscore': buildBachBwv140Mm1to6(),
  'bach_bwv140_7_keyboard_mm1-6.sfscore': buildBachBwv140KeyboardMm1to6(),
  'schubert_d547_mm1-5.sfscore': buildSchubertD547Mm1to5(),
  'k545_fixture_mm1-7.sfscore': buildK545Mm1to7(),
  'bwv772_fixture_mm1-7.sfscore': buildBwv772Mm1to7(),
  'meditation_mm13-21.sfscore': buildBreidenbachMeditationMm13to21(),
  'meditation_mm148-153.sfscore': buildBreidenbachMeditationMm148to153(),
  'serenade_mm0-8.sfscore': buildHoffstetterSerenadeMm0to8(),
  'clarinet_piano_phrase.sfscore': buildClarinetPianoPhrase(),
  'text_marks_phrase.sfscore': buildTextMarksPhrase(),
};
for (const [name, score] of Object.entries(files)) {
  const out = `tests/private/${name}`;
  writeFileSync(out, serializeScore(score, 2), 'utf8');
  console.log(`Wrote ${out}`);
}

// M9b acceptance: the clarinet + piano phrase also as MusicXML and MIDI, to open in MuseScore and a MIDI player.
const phrase = buildClarinetPianoPhrase();
writeFileSync('tests/private/clarinet_piano_phrase.musicxml', exportMusicXml(phrase), 'utf8');
writeFileSync('tests/private/clarinet_piano_phrase.mid', exportMidi(phrase));
console.log('Wrote tests/private/clarinet_piano_phrase.musicxml and .mid');

// M10 acceptance: the Meditation excerpts and the marks phrase as MusicXML, to open in MuseScore and compare.
for (const [name, score] of [
  ['meditation_mm13-21', buildBreidenbachMeditationMm13to21()],
  ['meditation_mm148-153', buildBreidenbachMeditationMm148to153()],
  ['text_marks_phrase', buildTextMarksPhrase()],
]) {
  writeFileSync(`tests/private/${name}.musicxml`, exportMusicXml(score), 'utf8');
}
console.log('Wrote tests/private/meditation_*.musicxml and text_marks_phrase.musicxml');
console.log('Open it in the program with the Open button.');
