// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Validation rules and integrity checks for ScoreForge scores.
 *
 * Implements validation according to music notation rules and model constraints,
 * such as verifying voice durations against measure time signatures.
 */

import { transpositionProblems } from './transposition';
import { isValidChordSymbol, isValidFinger } from './chordSymbol';
import { isValidFiguredBass } from './figuredBass';
import { isValidRehearsalText, textMarksAreValid } from './textMarks';
import {
  ALLOWED_ARTICULATIONS,
  ALLOWED_DYNAMICS,
  ARPEGGIO_TYPES,
  GLISSANDO_TYPES,
  JUMP_TYPES,
  Id,
  isValidLyricVerse,
  MAX_GRACE_NOTES,
  MAX_REHEARSAL_LENGTH,
  MAX_TEXT_MARK_LENGTH,
  MAX_TEXT_MARKS,
  MeasureDef,
  NoteEvent,
  NOTE_SPACINGS,
  OTTAVA_TYPES,
  TEXT_FONTS,
  Pitch,
  Score,
} from './model';
import { isValidClef } from './clef';
import { tupletRanges } from './tupletGroups';
import { isPercussionInstrument } from './instruments';
import { durationTicks, measureTicks } from './time';
import { pageSetupProblems } from './pageSetup';
import { isScoreTuning } from '../turkish/tuning';

/** Severity level of a validation problem. */
export type ProblemSeverity = 'error' | 'warning';

/** Validation problem descriptor. */
export interface ValidationProblem {
  code: string;
  message: string;
  severity: ProblemSeverity;
  partId?: Id;
  staffId?: Id;
  measureId?: Id;
  voiceId?: Id;
  eventId?: Id;
}

/**
 * Tuplet rules (M7c-2b, M21b): a sane ratio, a duration that matches value and ratio, and complete groups.
 * A group is complete when its events add up to `actual` equal plain units (see `src/core/tupletGroups.ts`): equal
 * events need `actual` of them, an unequal group (a quarter and an eighth in a triplet) is judged by its summed length.
 */
function tupletProblems(
  voice: { id: Id; events: Array<{ id: Id; duration: number; baseType: string; dots: number; tuplet?: { actual: number; normal: number } }> },
  partId: Id,
  staffId: Id,
  measureId: Id
): ValidationProblem[] {
  const out: ValidationProblem[] = [];
  const base = { partId, staffId, measureId, voiceId: voice.id };
  for (const ev of voice.events) {
    const tp = ev.tuplet;
    if (!tp) continue;
    const sane =
      Number.isInteger(tp.actual) && Number.isInteger(tp.normal) && tp.actual >= 2 && tp.normal >= 1 && tp.actual !== tp.normal;
    if (!sane) {
      out.push({ code: 'invalid-tuplet', message: `Event ${ev.id} has an invalid tuplet ratio`, severity: 'error', ...base, eventId: ev.id });
      continue;
    }
    const expected = durationTicks(ev.baseType as never, ev.dots, tp);
    if (expected !== ev.duration) {
      out.push({
        code: 'tuplet-duration-mismatch',
        message: `Event ${ev.id} lasts ${ev.duration} ticks, a ${tp.actual}:${tp.normal} tuplet ${ev.baseType} lasts ${expected}`,
        severity: 'error',
        ...base,
        eventId: ev.id,
      });
    }
  }
  for (const r of tupletRanges(voice.events)) {
    if (r.complete) continue;
    out.push({
      code: 'incomplete-tuplet',
      message: `A tuplet group of ${r.actual} is incomplete (${r.end - r.start} events)`,
      severity: 'warning',
      ...base,
      eventId: voice.events[r.end - 1].id,
    });
  }
  return out;
}

export let validateRunCounter = 0;

export function resetValidateRunCounter(): void {
  validateRunCounter = 0;
}

/**
 * Validates a Score against structural, rhythmic, and model integrity rules.
 *
 * @param score - The score to validate.
 * @returns An array of detected validation problems. An empty array means valid.
 */
/** Jumps whose target is missing, and signs that appear twice (M23): warnings, the score still plays. */
function navigationProblems(score: Score): ValidationProblem[] {
  const out: ValidationProblem[] = [];
  const warn = (code: string, message: string, measureId: Id): void => {
    out.push({ code, message, severity: 'warning', measureId });
  };
  const withSegno = score.measures.filter((m) => m.navigation?.segno);
  const withCoda = score.measures.filter((m) => m.navigation?.coda);
  const withFine = score.measures.filter((m) => m.navigation?.fine);
  const withToCoda = score.measures.filter((m) => m.navigation?.toCoda);
  const jumps = score.measures.filter((m) => m.navigation?.jump);
  if (withSegno.length > 1) warn('navigation-duplicate-segno', 'More than one segno: a D.S. goes to the first', withSegno[1].id);
  if (withCoda.length > 1) warn('navigation-duplicate-coda', 'More than one coda sign: To Coda goes to the first', withCoda[1].id);
  if (jumps.length > 1) warn('navigation-several-jumps', 'More than one D.C. / D.S.: only the first one is played', jumps[1].id);
  for (const m of jumps) {
    const j = m.navigation!.jump!;
    if (j.startsWith('ds') && withSegno.length === 0) warn('navigation-no-segno', 'A D.S. needs a segno in the score', m.id);
    if (j.endsWith('AlFine') && withFine.length === 0) warn('navigation-no-fine', 'A jump "al Fine" needs a Fine in the score', m.id);
    if (j.endsWith('AlCoda') && (withToCoda.length === 0 || withCoda.length === 0)) warn('navigation-no-coda', 'A jump "al Coda" needs a To Coda and a coda sign in the score', m.id);
  }
  return out;
}

export function validateScore(score: Score): ValidationProblem[] {
  validateRunCounter++;
  const problems: ValidationProblem[] = [...navigationProblems(score)];

  // Schema version check (1, 2, 3, 4, 5, 6, or 7)
  if (
    score.schemaVersion !== 1 &&
    score.schemaVersion !== 2 &&
    score.schemaVersion !== 3 &&
    score.schemaVersion !== 4 &&
    score.schemaVersion !== 5 &&
    score.schemaVersion !== 6 &&
    score.schemaVersion !== 7
  ) {
    problems.push({
      code: 'invalid-schema-version',
      message: `Unsupported schema version: ${score.schemaVersion} (expected 1, 2, 3, 4, 5, 6, or 7)`,
      severity: 'error',
    });
  }

  // Score-wide layout settings (M7b-7): only known beam grouping modes are accepted.
  const beamGrouping = score.layoutSettings?.beamGrouping;
  if (beamGrouping !== undefined && beamGrouping !== 'beat' && beamGrouping !== 'half-bar') {
    problems.push({
      code: 'invalid-beam-grouping',
      message: `Unsupported beamGrouping: ${String(beamGrouping)} (expected 'beat' or 'half-bar')`,
      severity: 'error',
    });
  }

  // Page setup (M7d-1): a setup that cannot make a page is an error.
  if (score.pageSetup !== undefined) {
    for (const message of pageSetupProblems(score.pageSetup)) {
      problems.push({ code: 'invalid-page-setup', message: `Invalid pageSetup: ${message}`, severity: 'error' });
    }
  }

  const multiRests = score.layoutSettings?.multiMeasureRests;
  if (multiRests !== undefined && multiRests !== true) {
    problems.push({
      code: 'invalid-multi-measure-rests',
      message: `Unsupported multiMeasureRests: ${String(multiRests)} (expected true or absent)`,
      severity: 'error',
    });
  }
  const noteSpacing = score.layoutSettings?.noteSpacing;
  if (noteSpacing !== undefined && !NOTE_SPACINGS.includes(noteSpacing)) {
    problems.push({
      code: 'invalid-note-spacing',
      message: `Unsupported noteSpacing: ${String(noteSpacing)} (expected 'tight', 'wide' or absent)`,
      severity: 'error',
    });
  }
  const textFont = score.layoutSettings?.textFont;
  if (textFont !== undefined && !TEXT_FONTS.includes(textFont)) {
    problems.push({
      code: 'invalid-text-font',
      message: `Unsupported textFont: ${String(textFont)} (expected 'sans' or absent)`,
      severity: 'error',
    });
  }
  const showNoteNames = score.layoutSettings?.showNoteNames;
  if (showNoteNames !== undefined && typeof showNoteNames !== 'boolean') {
    problems.push({
      code: 'invalid-show-note-names',
      message: `Unsupported showNoteNames: ${String(showNoteNames)} (expected a boolean)`,
      severity: 'error',
    });
  }

  // Schema v7: Check MIDI channel reuse when more than 15 non-percussion parts exist
  if (score.schemaVersion === 7 && Array.isArray(score.parts)) {
    const nonPercParts = score.parts.filter(
      (p) => !isPercussionInstrument(p.instrument) && !isPercussionInstrument(p.name)
    );
    if (nonPercParts.length > 15) {
      problems.push({
        code: 'midi-channel-reuse',
        message: `More than 15 non-percussion parts (${nonPercParts.length}) share MIDI channels`,
        severity: 'warning',
      });
    }
  }

  for (const part of Array.isArray(score.parts) ? score.parts : []) {
    if (part.drumKey !== undefined && !(Number.isInteger(part.drumKey) && part.drumKey >= 0 && part.drumKey <= 127)) {
      problems.push({
        code: 'invalid-drum-key',
        message: `Part ${part.id} has an invalid drumKey: ${String(part.drumKey)}`,
        severity: 'error',
      });
    }
    if (part.sound !== undefined && !(Number.isInteger(part.sound) && part.sound >= 0 && part.sound <= 127)) {
      problems.push({
        code: 'invalid-part-sound',
        message: `Part ${part.id} has an invalid sound (${String(part.sound)}): a General MIDI program from 0 to 127 is expected`,
        severity: 'error',
        partId: part.id,
      });
    }
    if (part.pan !== undefined && !(Number.isFinite(part.pan) && part.pan >= -1 && part.pan <= 1)) {
      problems.push({
        code: 'invalid-part-pan',
        message: `Part ${part.id} has an invalid pan (${String(part.pan)}): a number from -1 (left) to 1 (right) is expected`,
        severity: 'error',
        partId: part.id,
      });
    }
    if (part.transposition !== undefined) {
      const bad = transpositionProblems(part.transposition);
      if (bad.length > 0) {
        problems.push({
          code: 'invalid-transposition',
          message: `Part ${part.id} has an invalid transposition (${bad.join(', ')})`,
          severity: 'error',
          partId: part.id,
        });
      }
    }
  }

  // Measure map for quick lookup
  const measureMap = new Map<Id, MeasureDef>();

  if (score.meta.tuning !== undefined && !isScoreTuning(score.meta.tuning)) {
    problems.push({
      code: 'invalid-tuning',
      message: `Unsupported tuning: ${String(score.meta.tuning)}`,
      severity: 'error',
    });
  }

  if (score.meta.signSet !== undefined && score.meta.signSet !== 'folk') {
    problems.push({
      code: 'invalid-sign-set',
      message: `Unsupported sign set: ${String(score.meta.signSet)}`,
      severity: 'error',
    });
  }

  if (score.meta.komaReminder !== undefined && score.meta.komaReminder !== true) {
    problems.push({
      code: 'invalid-koma-reminder',
      message: `Unsupported koma reminder value: ${String(score.meta.komaReminder)}`,
      severity: 'error',
    });
  }

  // Validate measure definitions
  for (const mDef of score.measures) {
    if (mDef.timeSig.num <= 0 || mDef.timeSig.den <= 0) {
      problems.push({
        code: 'invalid-time-sig',
        message: `Measure ${mDef.id} has invalid time signature ${mDef.timeSig.num}/${mDef.timeSig.den}`,
        severity: 'error',
        measureId: mDef.id,
      });
    }
    if (mDef.keyAlters !== undefined) {
      const ka = mDef.keyAlters as unknown;
      const ok =
        typeof ka === 'object' &&
        ka !== null &&
        Object.entries(ka as Record<string, unknown>).every(
          ([k, v]) => 'CDEFGAB'.includes(k) && k.length === 1 && typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 2
        );
      if (!ok) {
        problems.push({
          code: 'invalid-key-alters',
          message: `Measure ${mDef.id} has an invalid custom key signature`,
          severity: 'error',
          measureId: mDef.id,
        });
      }
    }
    if (mDef.timeSigDisplay !== undefined) {
      if (!['numeric', 'common', 'cut'].includes(mDef.timeSigDisplay)) {
        problems.push({
          code: 'invalid-time-sig-display',
          message: `Measure ${mDef.id} has unsupported timeSigDisplay: ${String(mDef.timeSigDisplay)}`,
          severity: 'error',
          measureId: mDef.id,
        });
      } else if (
        (mDef.timeSigDisplay === 'common' && !(mDef.timeSig.num === 4 && mDef.timeSig.den === 4)) ||
        (mDef.timeSigDisplay === 'cut' && !(mDef.timeSig.num === 2 && mDef.timeSig.den === 2))
      ) {
        problems.push({
          code: 'time-sig-display-mismatch',
          message: `Measure ${mDef.id}: timeSigDisplay '${mDef.timeSigDisplay}' does not fit ${mDef.timeSig.num}/${mDef.timeSig.den}; digits are drawn`,
          severity: 'warning',
          measureId: mDef.id,
        });
      }
    }
    if (mDef.endBarline && !['single', 'double', 'final'].includes(mDef.endBarline)) {
      problems.push({
        code: 'invalid-barline',
        message: `Measure ${mDef.id} has invalid endBarline: ${mDef.endBarline}`,
        severity: 'error',
        measureId: mDef.id,
      });
    }
    if (mDef.volta && mDef.volta.number !== 1 && mDef.volta.number !== 2) {
      problems.push({
        code: 'invalid-volta',
        message: `Measure ${mDef.id} has invalid volta number: ${mDef.volta.number}`,
        severity: 'error',
        measureId: mDef.id,
      });
    }
    if (mDef.navigation !== undefined) {
      const nav = mDef.navigation as Record<string, unknown>;
      const known = ['segno', 'coda', 'fine', 'toCoda', 'jump'];
      const bad = Object.keys(nav).some((k) => !known.includes(k)) || (nav.jump !== undefined && !(JUMP_TYPES as readonly unknown[]).includes(nav.jump));
      if (bad) {
        problems.push({ code: 'invalid-navigation', message: `Measure ${mDef.id} has an unsupported navigation mark`, severity: 'error', measureId: mDef.id });
      }
    }
    if (mDef.rehearsal !== undefined && !isValidRehearsalText(mDef.rehearsal)) {
      problems.push({
        code: 'invalid-rehearsal',
        message: `Measure ${mDef.id} has an invalid rehearsal mark (1 to ${MAX_REHEARSAL_LENGTH} characters, one line)`,
        severity: 'error',
        measureId: mDef.id,
      });
    }
    measureMap.set(mDef.id, mDef);
  }

  // Cross-measure repeat and volta validation
  let inRepeatBlock = false;
  let seenVolta1 = false;
  for (const m of score.measures) {
    if (m.repeatStart) {
      if (inRepeatBlock) {
        problems.push({
          code: 'nested-repeat',
          message: `Measure ${m.id} has nested repeat start without closing preceding repeat`,
          severity: 'error',
          measureId: m.id,
        });
      }
      inRepeatBlock = true;
    }
    if (m.repeatEnd) {
      inRepeatBlock = false;
    }
    if (m.volta?.number === 1) {
      seenVolta1 = true;
    } else if (m.volta?.number === 2 && !seenVolta1) {
      problems.push({
        code: 'volta-2-without-1',
        message: `Measure ${m.id} has volta 2 without preceding volta 1`,
        severity: 'warning',
        measureId: m.id,
      });
    }
  }

  // Validate parts, staves, measures, and voices
  for (const part of score.parts) {
    for (const staff of part.staves) {
      // Legacy (pre-v7) files may lack a clef; only a present clef is checked
      if (staff.clef && !isValidClef(staff.clef)) {
        problems.push({
          code: 'invalid-clef',
          message: `Staff ${staff.id} has an invalid clef (${staff.clef.sign} on line ${staff.clef.line})`,
          severity: 'error',
          partId: part.id,
          staffId: staff.id,
        });
      }
      if (staff.clefChanges) {
        const seen = new Set<string>();
        let prevOrder = -1;
        let prevTick = -1;
        for (const c of staff.clefChanges) {
          const order = score.measures.findIndex((m) => m.id === c.measureId);
          const mDef = order >= 0 ? score.measures[order] : undefined;
          const key = `${c.measureId}@${c.tick}`;
          const bad =
            !mDef ||
            !isValidClef(c.clef) ||
            !Number.isInteger(c.tick) ||
            c.tick < 0 ||
            c.tick >= (mDef.actualTicks ?? measureTicks(mDef.timeSig)) ||
            seen.has(key) ||
            order < prevOrder ||
            (order === prevOrder && c.tick <= prevTick);
          if (bad) {
            problems.push({
              code: 'invalid-clef-change',
              message: `Staff ${staff.id} has an invalid clef change at ${key}`,
              severity: 'error',
              partId: part.id,
              staffId: staff.id,
            });
          }
          seen.add(key);
          prevOrder = order;
          prevTick = c.tick;
        }
      }
      // Schema v7: Every MeasureDef must exist on every staff
      if (score.schemaVersion === 7) {
        for (const mDef of score.measures) {
          if (!staff.measures[mDef.id]) {
            problems.push({
              code: 'missing-staff-measure',
              message: `Staff ${staff.id} is missing measure definition: ${mDef.id}`,
              severity: 'error',
              partId: part.id,
              staffId: staff.id,
              measureId: mDef.id,
            });
          }
        }
      }

      for (const [measureId, staffMeasure] of Object.entries(staff.measures)) {
        const mDef = measureMap.get(measureId);
        if (!mDef) {
          problems.push({
            code: 'orphaned-measure',
            message: `Staff measure references non-existent measure definition: ${measureId}`,
            severity: 'error',
            partId: part.id,
            staffId: staff.id,
            measureId,
          });
          continue;
        }

        // Schema v7 voiceIndex checks
        if (score.schemaVersion === 7) {
          if (!staffMeasure.voices || staffMeasure.voices.length === 0) {
            problems.push({
              code: 'empty-staff-measure',
              message: `StaffMeasure ${measureId} on staff ${staff.id} has no voices`,
              severity: 'error',
              partId: part.id,
              staffId: staff.id,
              measureId,
            });
          } else if (staffMeasure.voices.length > 4) {
            problems.push({
              code: 'too-many-voices',
              message: `StaffMeasure ${measureId} on staff ${staff.id} has ${staffMeasure.voices.length} voices (maximum 4)`,
              severity: 'error',
              partId: part.id,
              staffId: staff.id,
              measureId,
            });
          }

          const seenVoiceIndices = new Set<number>();
          let hasVoice1 = false;
          for (const voice of staffMeasure.voices) {
            if (typeof voice.voiceIndex !== 'number' || voice.voiceIndex < 1 || voice.voiceIndex > 4) {
              problems.push({
                code: 'invalid-voice-index',
                message: `Voice ${voice.id} in measure ${measureId} has invalid voiceIndex: ${voice.voiceIndex}`,
                severity: 'error',
                partId: part.id,
                staffId: staff.id,
                measureId,
                voiceId: voice.id,
              });
            } else if (seenVoiceIndices.has(voice.voiceIndex)) {
              problems.push({
                code: 'duplicate-voice-index',
                message: `Measure ${measureId} on staff ${staff.id} has duplicate voiceIndex: ${voice.voiceIndex}`,
                severity: 'error',
                partId: part.id,
                staffId: staff.id,
                measureId,
                voiceId: voice.id,
              });
            } else {
              seenVoiceIndices.add(voice.voiceIndex);
            }
            if (voice.voiceIndex === 1) {
              hasVoice1 = true;
            }
          }

          if (!hasVoice1) {
            problems.push({
              code: 'missing-voice-1',
              message: `Measure ${measureId} on staff ${staff.id} is missing mandatory voice 1`,
              severity: 'error',
              partId: part.id,
              staffId: staff.id,
              measureId,
            });
          }
        }

        const expectedTicks = mDef.actualTicks ?? measureTicks(mDef.timeSig);

        for (const voice of staffMeasure.voices) {
          let voiceTicks = 0;
          problems.push(...tupletProblems(voice, part.id, staff.id, measureId));

          for (const ev of voice.events) {
            voiceTicks += ev.duration;

            // Fermata and breath mark / caesura (M7c-2): known values only, on notes and rests
            if (ev.fermata !== undefined && ev.fermata !== 'above' && ev.fermata !== 'below') {
              problems.push({
                code: 'invalid-fermata',
                message: `Event ${ev.id} has unsupported fermata: ${String(ev.fermata)}`,
                severity: 'error',
                partId: part.id,
                staffId: staff.id,
                measureId,
                voiceId: voice.id,
                eventId: ev.id,
              });
            }
            if (ev.phraseMark !== undefined && ev.phraseMark !== 'breath' && ev.phraseMark !== 'caesura') {
              problems.push({
                code: 'invalid-phrase-mark',
                message: `Event ${ev.id} has unsupported phraseMark: ${String(ev.phraseMark)}`,
                severity: 'error',
                partId: part.id,
                staffId: staff.id,
                measureId,
                voiceId: voice.id,
                eventId: ev.id,
              });
            }

            // Text marks and bowing (M10)
            const texts = (ev as { texts?: unknown }).texts;
            if (texts !== undefined && !textMarksAreValid(texts)) {
              problems.push({
                code: 'invalid-text-mark',
                message: `Event ${ev.id} has invalid text marks (at most ${MAX_TEXT_MARKS}, 1 to ${MAX_TEXT_MARK_LENGTH} characters, one line, known style and placement)`,
                severity: 'error',
                partId: part.id,
                staffId: staff.id,
                measureId,
                voiceId: voice.id,
                eventId: ev.id,
              });
            }
            // Figured bass (M14)
            const figured = (ev as { figuredBass?: unknown }).figuredBass;
            if (figured !== undefined && !isValidFiguredBass(figured)) {
              problems.push({
                code: 'invalid-figured-bass',
                message: `Event ${ev.id} has invalid figured bass (one to four figures, each with a number from 1 to 15 or an accidental)`,
                severity: 'error',
                partId: part.id,
                staffId: staff.id,
                measureId,
                voiceId: voice.id,
                eventId: ev.id,
              });
            }
            // Chord symbol and fingering (M12)
            const chord = (ev as { chordSymbol?: unknown }).chordSymbol;
            if (chord !== undefined && !isValidChordSymbol(chord)) {
              problems.push({
                code: 'invalid-chord-symbol',
                message: `Event ${ev.id} has an invalid chord symbol (known root and kind, or one line of text up to 24 characters)`,
                severity: 'error',
                partId: part.id,
                staffId: staff.id,
                measureId,
                voiceId: voice.id,
                eventId: ev.id,
              });
            }
            if (ev.kind === 'note' && Array.isArray(ev.pitches) && ev.pitches.some((p) => p.fingering !== undefined && !isValidFinger(p.fingering))) {
              problems.push({
                code: 'invalid-fingering',
                message: `Note ${ev.id} has a finger number that is not 0 to 5`,
                severity: 'error',
                partId: part.id,
                staffId: staff.id,
                measureId,
                voiceId: voice.id,
                eventId: ev.id,
              });
            }
            const bow = (ev as { bowing?: unknown }).bowing;
            if (bow !== undefined && (ev.kind !== 'note' || (bow !== 'down' && bow !== 'up'))) {
              problems.push({
                code: 'invalid-bowing',
                message: `Event ${ev.id} has unsupported bowing: ${String(bow)}`,
                severity: 'error',
                partId: part.id,
                staffId: staff.id,
                measureId,
                voiceId: voice.id,
                eventId: ev.id,
              });
            }

            // Arpeggio and glissando (M22): known values, notes only; an arpeggio needs a chord
            const arp = (ev as { arpeggio?: unknown }).arpeggio;
            if (arp !== undefined && (ev.kind !== 'note' || !(ARPEGGIO_TYPES as readonly unknown[]).includes(arp) || ev.pitches.length < 2)) {
              problems.push({ code: 'invalid-arpeggio', message: `Event ${ev.id} has an unsupported arpeggio: ${String(arp)}`, severity: 'error', partId: part.id, staffId: staff.id, measureId, voiceId: voice.id, eventId: ev.id });
            }
            const gliss = (ev as { glissando?: unknown }).glissando;
            if (gliss !== undefined && (ev.kind !== 'note' || !(GLISSANDO_TYPES as readonly unknown[]).includes(gliss))) {
              problems.push({ code: 'invalid-glissando', message: `Event ${ev.id} has an unsupported glissando: ${String(gliss)}`, severity: 'error', partId: part.id, staffId: staff.id, measureId, voiceId: voice.id, eventId: ev.id });
            }

            // Ornament (M7c-3): known values only, notes only
            const orn = (ev as { ornament?: unknown }).ornament;
            if (
              orn !== undefined &&
              (ev.kind !== 'note' ||
                (orn !== 'trill' && orn !== 'mordent' && orn !== 'invertedMordent' && orn !== 'turn'))
            ) {
              problems.push({
                code: 'invalid-ornament',
                message: `Event ${ev.id} has unsupported ornament: ${String(orn)}`,
                severity: 'error',
                partId: part.id,
                staffId: staff.id,
                measureId,
                voiceId: voice.id,
                eventId: ev.id,
              });
            }

            // Grace notes (M7c-3b): notes only, at most MAX_GRACE_NOTES, known kind and duration, valid pitch
            const graces = (ev as { graces?: unknown }).graces;
            if (graces !== undefined) {
              let graceProblem: string | null = null;
              if (ev.kind !== 'note') graceProblem = 'grace notes are only allowed on notes';
              else if (!Array.isArray(graces)) graceProblem = 'graces is not a list';
              else if (graces.length > MAX_GRACE_NOTES) graceProblem = `more than ${MAX_GRACE_NOTES} grace notes`;
              else {
                for (const g of graces as Array<Record<string, unknown>>) {
                  const p = g?.pitch as { step?: unknown; octave?: unknown; alter?: unknown } | undefined;
                  if (g?.kind !== 'acciaccatura' && g?.kind !== 'appoggiatura') graceProblem = `unknown kind ${String(g?.kind)}`;
                  else if (g.baseType !== 'eighth' && g.baseType !== '16th' && g.baseType !== '32nd')
                    graceProblem = `unsupported duration ${String(g.baseType)}`;
                  else if (
                    !p ||
                    typeof p.step !== 'string' ||
                    !'CDEFGAB'.includes(p.step) ||
                    p.step.length !== 1 ||
                    typeof p.octave !== 'number' ||
                    typeof p.alter !== 'number' ||
                    !Number.isFinite(p.alter)
                  )
                    graceProblem = 'invalid pitch';
                  if (graceProblem) break;
                }
              }
              if (graceProblem) {
                problems.push({
                  code: 'invalid-grace-note',
                  message: `Event ${ev.id} has invalid grace notes: ${graceProblem}`,
                  severity: 'error',
                  partId: part.id,
                  staffId: staff.id,
                  measureId,
                  voiceId: voice.id,
                  eventId: ev.id,
                });
              }
            }

            // Lyric verses (M7c-7): a whole number from 1 to MAX_LYRIC_VERSES, at most one syllable per verse
            if (ev.kind === 'note' && ev.lyrics) {
              const seen = new Set<number>();
              for (const l of ev.lyrics) {
                const bad = !isValidLyricVerse(l.verse);
                const dup = !bad && seen.has(l.verse);
                if (!bad) seen.add(l.verse);
                if (bad || dup) {
                  problems.push({
                    code: 'invalid-lyric-verse',
                    message: bad
                      ? `Note ${ev.id} has a lyric with invalid verse ${String(l.verse)}`
                      : `Note ${ev.id} has two lyrics for verse ${l.verse}`,
                    severity: 'error',
                    partId: part.id,
                    staffId: staff.id,
                    measureId,
                    voiceId: voice.id,
                    eventId: ev.id,
                  });
                  break;
                }
              }
            }

            // Note event pitch validation
            if (ev.kind === 'note') {
              // Dynamic validation (Milestone 6b)
              if (ev.dynamic && !ALLOWED_DYNAMICS.has(ev.dynamic)) {
                problems.push({
                  code: 'invalid-dynamic',
                  message: `Note ${ev.id} has invalid dynamic marking: ${ev.dynamic}`,
                  severity: 'error',
                  partId: part.id,
                  staffId: staff.id,
                  measureId,
                  voiceId: voice.id,
                  eventId: ev.id,
                });
              }

              // Articulation validation (Milestone 6b)
              if (ev.articulations && ev.articulations.length > 0) {
                const seenArticulations = new Set<string>();
                let hasAccent = false;
                let hasMarcato = false;

                for (const art of ev.articulations) {
                  if (!ALLOWED_ARTICULATIONS.has(art)) {
                    problems.push({
                      code: 'invalid-articulation',
                      message: `Note ${ev.id} has invalid articulation marking: ${art}`,
                      severity: 'error',
                      partId: part.id,
                      staffId: staff.id,
                      measureId,
                      voiceId: voice.id,
                      eventId: ev.id,
                    });
                  }
                  if (seenArticulations.has(art)) {
                    problems.push({
                      code: 'duplicate-articulation',
                      message: `Note ${ev.id} has duplicate articulation: ${art}`,
                      severity: 'error',
                      partId: part.id,
                      staffId: staff.id,
                      measureId,
                      voiceId: voice.id,
                      eventId: ev.id,
                    });
                  }
                  seenArticulations.add(art);
                  if (art === 'accent') hasAccent = true;
                  if (art === 'marcato') hasMarcato = true;
                }

                if (hasAccent && hasMarcato) {
                  problems.push({
                    code: 'conflict-articulation',
                    message: `Note ${ev.id} cannot carry both accent and marcato`,
                    severity: 'error',
                    partId: part.id,
                    staffId: staff.id,
                    measureId,
                    voiceId: voice.id,
                    eventId: ev.id,
                  });
                }
              }

              if (!ev.pitches || ev.pitches.length === 0) {
                problems.push({
                  code: 'empty-note-pitches',
                  message: `Note ${ev.id} in voice ${voice.id} has no pitches`,
                  severity: 'error',
                  partId: part.id,
                  staffId: staff.id,
                  measureId,
                  voiceId: voice.id,
                  eventId: ev.id,
                });
              } else {
                for (const p of ev.pitches) {
                  if (typeof p.alter !== 'number' || !Number.isFinite(p.alter)) {
                    problems.push({
                      code: 'invalid-pitch-alter',
                      message: `Note ${ev.id} has invalid pitch alteration: ${p.alter}`,
                      severity: 'error',
                      partId: part.id,
                      staffId: staff.id,
                      measureId,
                      voiceId: voice.id,
                      eventId: ev.id,
                    });
                  }
                }
              }
            }
          }

          // Voice duration check against measure duration
          if (voiceTicks < expectedTicks) {
            problems.push({
              code: 'measure-underfull',
              message: `Voice ${voice.id} in measure ${measureId} is short: ${voiceTicks} ticks (expected ${expectedTicks})`,
              severity: 'error',
              partId: part.id,
              staffId: staff.id,
              measureId,
              voiceId: voice.id,
            });
          } else if (voiceTicks > expectedTicks) {
            problems.push({
              code: 'measure-overfull',
              message: `Voice ${voice.id} in measure ${measureId} is overfull: ${voiceTicks} ticks (expected ${expectedTicks})`,
              severity: 'error',
              partId: part.id,
              staffId: staff.id,
              measureId,
              voiceId: voice.id,
            });
          }
        }
      }

      // Tie validation (Schema v7 intra-voice)
      if (score.schemaVersion === 7) {
        const voiceNotesMap = new Map<number, Array<{ note: NoteEvent; measureId: Id; voiceId: Id; tickStart: number }>>();
        const allStaffNotes: Array<{ note: NoteEvent; voiceIndex: number; measureId: Id; tickStart: number }> = [];
        let runningStaffTick = 0;
        for (const mDef of score.measures) {
          const sm = staff.measures[mDef.id];
          if (sm) {
            for (const v of sm.voices) {
              const vIndex = v.voiceIndex;
              let list = voiceNotesMap.get(vIndex);
              if (!list) {
                list = [];
                voiceNotesMap.set(vIndex, list);
              }
              let vTick = runningStaffTick;
              for (const ev of v.events) {
                if (ev.kind === 'note') {
                  const entry = { note: ev, measureId: mDef.id, voiceId: v.id, tickStart: vTick };
                  list.push(entry);
                  allStaffNotes.push({ note: ev, voiceIndex: vIndex, measureId: mDef.id, tickStart: vTick });
                }
                vTick += ev.duration;
              }
            }
          }
          runningStaffTick += (mDef.actualTicks ?? measureTicks(mDef.timeSig));
        }

        for (const [vIndex, vNotes] of voiceNotesMap.entries()) {
          for (let i = 0; i < vNotes.length; i++) {
            const current = vNotes[i];
            const hasTiedPitch = current.note.tiedToNext || current.note.pitches.some((p: Pitch) => p.tiedToNext);
            if (!hasTiedPitch) continue;

            for (const sp of current.note.pitches) {
              if (current.note.tiedToNext || sp.tiedToNext) {
                const nextInVoice = vNotes[i + 1];
                const matchesSameVoice = nextInVoice && nextInVoice.note.pitches.some(
                  (tp: Pitch) => tp.step === sp.step && tp.octave === sp.octave && tp.alter === sp.alter
                );

                if (!matchesSameVoice) {
                  const expectedNextTick = current.tickStart + current.note.duration;
                  const crossVoiceMatch = allStaffNotes.find(
                    (other) =>
                      other.voiceIndex !== vIndex &&
                      other.tickStart === expectedNextTick &&
                      other.note.pitches.some(
                        (tp: Pitch) => tp.step === sp.step && tp.octave === sp.octave && tp.alter === sp.alter
                      )
                  );

                  if (crossVoiceMatch) {
                    problems.push({
                      code: 'tie-cross-voice',
                      message: `Note ${current.note.id} in voice ${vIndex} attempts to tie to note ${crossVoiceMatch.note.id} in voice ${crossVoiceMatch.voiceIndex}`,
                      severity: 'error',
                      partId: part.id,
                      staffId: staff.id,
                      measureId: current.measureId,
                      voiceId: current.voiceId,
                      eventId: current.note.id,
                    });
                  }
                }
              }
            }
          }
        }
      }

      // Octave line validation (M20): both ends exist and the start precedes the end
      if (staff.ottavas && staff.ottavas.length > 0) {
        const oOrder = new Map<Id, number>();
        let on = 0;
        for (const mDef of score.measures) {
          const sm = staff.measures[mDef.id];
          if (!sm) continue;
          for (const v of sm.voices) for (const ev of v.events) oOrder.set(ev.id, on++);
        }
        for (const o of staff.ottavas) {
          const a = oOrder.get(o.startEventId);
          const b = oOrder.get(o.endEventId);
          if (!(OTTAVA_TYPES as readonly string[]).includes(o.type)) {
            problems.push({ code: 'invalid-ottava', message: `Octave line ${o.id} has unsupported type: ${String(o.type)}`, severity: 'error', staffId: staff.id });
          }
          if (a === undefined || b === undefined) {
            problems.push({ code: 'ottava-missing-event', message: `Octave line ${o.id} references a missing start or end event`, severity: 'error', staffId: staff.id });
          } else if (a >= b) {
            problems.push({ code: 'ottava-invalid-order', message: `Octave line ${o.id} start event must precede its end event`, severity: 'error', staffId: staff.id });
          }
        }
      }

      // Trill line validation (M22): both ends exist and the start precedes the end
      if (staff.trillLines && staff.trillLines.length > 0) {
        const tOrder = new Map<Id, number>();
        let tn = 0;
        for (const mDef of score.measures) {
          const sm = staff.measures[mDef.id];
          if (!sm) continue;
          for (const v of sm.voices) for (const ev of v.events) tOrder.set(ev.id, tn++);
        }
        for (const tl of staff.trillLines) {
          const a = tOrder.get(tl.startEventId);
          const b = tOrder.get(tl.endEventId);
          if (a === undefined || b === undefined) {
            problems.push({ code: 'trill-line-missing-event', message: `Trill line ${tl.id} references a missing start or end event`, severity: 'error', staffId: staff.id });
          } else if (a >= b) {
            problems.push({ code: 'trill-line-invalid-order', message: `Trill line ${tl.id} start event must precede its end event`, severity: 'error', staffId: staff.id });
          }
        }
      }

      // Hairpin validation (M7c-2c): both ends exist and the start precedes the end
      if (staff.hairpins && staff.hairpins.length > 0) {
        const hOrder = new Map<Id, number>();
        let hn = 0;
        for (const mDef of score.measures) {
          const sm = staff.measures[mDef.id];
          if (!sm) continue;
          for (const v of sm.voices) for (const ev of v.events) hOrder.set(ev.id, hn++);
        }
        for (const h of staff.hairpins) {
          const a = hOrder.get(h.startEventId);
          const b = hOrder.get(h.endEventId);
          if (h.type !== 'crescendo' && h.type !== 'diminuendo') {
            problems.push({
              code: 'invalid-hairpin',
              message: `Hairpin ${h.id} has unsupported type: ${String(h.type)}`,
              severity: 'error',
              staffId: staff.id,
            });
          }
          if (a === undefined || b === undefined) {
            problems.push({
              code: 'hairpin-missing-event',
              message: `Hairpin ${h.id} references a missing start or end event`,
              severity: 'error',
              staffId: staff.id,
            });
          } else if (a >= b) {
            problems.push({
              code: 'hairpin-invalid-order',
              message: `Hairpin ${h.id} start event must precede its end event`,
              severity: 'error',
              staffId: staff.id,
            });
          }
        }
      }

      // Pedal validation (M14): both ends exist in this staff, the start is not after the end, the style is known
      if (staff.pedals && staff.pedals.length > 0) {
        const pOrder = new Map<Id, number>();
        let pn = 0;
        for (const mDef of score.measures) {
          const sm = staff.measures[mDef.id];
          if (!sm) continue;
          for (const v of sm.voices) for (const ev of v.events) pOrder.set(ev.id, pn++);
        }
        for (const p of staff.pedals) {
          const a = pOrder.get(p.startEventId);
          const b = pOrder.get(p.endEventId);
          if (p.style !== undefined && p.style !== 'text' && p.style !== 'line') {
            problems.push({ code: 'invalid-pedal', message: `Pedal ${p.id} has unsupported style: ${String(p.style)}`, severity: 'error', staffId: staff.id });
          }
          if (a === undefined || b === undefined) {
            problems.push({ code: 'invalid-pedal', message: `Pedal ${p.id} references a start or end event that is not in this staff`, severity: 'error', staffId: staff.id });
          } else if (a > b) {
            problems.push({ code: 'invalid-pedal', message: `Pedal ${p.id} starts after its end event`, severity: 'error', staffId: staff.id });
          }
        }
      }

      // Slur validation (Milestone 6b + 7 intra-voice)
      if (staff.slurs && staff.slurs.length > 0) {
        // Build chronological order map and voice index map of event IDs on this staff
        const eventIndexMap = new Map<Id, number>();
        const eventVoiceMap = new Map<Id, number>();
        let order = 0;
        for (const mDef of score.measures) {
          const sm = staff.measures[mDef.id];
          if (sm) {
            for (const v of sm.voices) {
              const vIndex = v.voiceIndex;
              for (const ev of v.events) {
                eventIndexMap.set(ev.id, order++);
                eventVoiceMap.set(ev.id, vIndex);
              }
            }
          }
        }

        for (const slur of staff.slurs) {
          const startIdx = eventIndexMap.get(slur.startEventId);
          const endIdx = eventIndexMap.get(slur.endEventId);

          if (startIdx === undefined) {
            problems.push({
              code: 'slur-missing-start',
              message: `Slur ${slur.id} references missing start event ${slur.startEventId}`,
              severity: 'error',
              staffId: staff.id,
            });
          }
          if (endIdx === undefined) {
            problems.push({
              code: 'slur-missing-end',
              message: `Slur ${slur.id} references missing end event ${slur.endEventId}`,
              severity: 'error',
              staffId: staff.id,
            });
          }
          if (startIdx !== undefined && endIdx !== undefined) {
            if (startIdx >= endIdx) {
              problems.push({
                code: 'slur-invalid-order',
                message: `Slur ${slur.id} start event must strictly precede end event chronologically`,
                severity: 'error',
                staffId: staff.id,
              });
            }

            const startVoice = eventVoiceMap.get(slur.startEventId);
            const endVoice = eventVoiceMap.get(slur.endEventId);
            if (startVoice !== undefined && endVoice !== undefined && startVoice !== endVoice) {
              problems.push({
                code: 'slur-cross-voice',
                message: `Slur ${slur.id} connects events across different voices (voice ${startVoice} to voice ${endVoice})`,
                severity: 'error',
                staffId: staff.id,
              });
            }
          }
        }
      }
    }
  }

  // StaffGroup validation (Milestone 7)
  if (score.groups && score.groups.length > 0) {
    const partIdSet = new Set(score.parts.map((p) => p.id));
    for (const group of score.groups) {
      for (const partId of group.partIds) {
        if (!partIdSet.has(partId)) {
          problems.push({
            code: 'group-unknown-part',
            message: `StaffGroup "${group.id}" references unknown partId "${partId}"`,
            severity: 'error',
          });
        }
      }
      // M7c-6: a group names at least one part, the parts are adjacent in score order, and groups nest or are disjoint.
      if (group.partIds.length === 0) {
        problems.push({
          code: 'group-empty',
          message: `StaffGroup "${group.id}" has no parts`,
          severity: 'error',
        });
      } else {
        const idx = group.partIds.map((id) => score.parts.findIndex((p) => p.id === id)).filter((i) => i >= 0);
        const sorted = [...idx].sort((a, b) => a - b);
        if (sorted.length > 0 && (new Set(sorted).size !== sorted.length || sorted[sorted.length - 1] - sorted[0] !== sorted.length - 1)) {
          problems.push({
            code: 'group-not-adjacent',
            message: `StaffGroup "${group.id}" does not cover adjacent parts`,
            severity: 'error',
          });
        }
      }
    }
    for (let a = 0; a < score.groups.length; a++) {
      for (let b = a + 1; b < score.groups.length; b++) {
        const ga = score.groups[a].partIds;
        const gb = score.groups[b].partIds;
        const inter = ga.filter((x) => gb.includes(x)).length;
        if (inter > 0 && inter < ga.length && inter < gb.length) {
          problems.push({
            code: 'group-crossing',
            message: `StaffGroups "${score.groups[a].id}" and "${score.groups[b].id}" overlap without nesting`,
            severity: 'error',
          });
        }
      }
    }
  }

  return problems;
}
