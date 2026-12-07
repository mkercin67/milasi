// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Score structure commands: metadata, key signatures, time signatures, barlines, tempo, measures, repeats, voltas.
 */

import { produce } from 'immer';
import { BarlineType, BeamGroupingMode, Clef, ClefChange, Id, JumpType, MeasureDef, NoteSpacing, PageSetup, Score, Staff, TextFont, TimeSigDisplay, VoltaDef } from './model';
import { clefAt, isValidClef, sameClef } from './clef';
import { Command } from './commandTypes';
import type { KeyAlters } from './pitch';
import { createMeasure, createRest, inheritTimeSigDisplay, newId } from './factory';
import { fillMeasureWithRests, measureTicks } from './time';
import { defaultPageSetup, pageSetupProblems } from './pageSetup';
import { normalizeRehearsal } from './textMarks';

/**
 * Creates a command that updates the score title, subtitle, composer, and arranger metadata.
 */
export function setScoreMetadata(
  titleOrMeta: string | { title: string; subtitle?: string; composer?: string; arranger?: string },
  composerParam: string = ''
): Command {
  return {
    name: 'setScoreMetadata',
    apply(score: Score): Score {
      return produce(score, (draft) => {
        if (typeof titleOrMeta === 'object' && titleOrMeta !== null) {
          draft.meta.title = titleOrMeta.title;
          draft.meta.composer = titleOrMeta.composer ?? '';
          draft.meta.subtitle = titleOrMeta.subtitle ?? '';
          draft.meta.arranger = titleOrMeta.arranger ?? '';
        } else {
          draft.meta.title = titleOrMeta;
          draft.meta.composer = composerParam;
        }
      });
    },
  };
}

/**
 * Sets the tuning of the score (M15-8): 'aeu' makes the plain sharp sound as 4 komas and the plain flat as 5 komas;
 * undefined is equal temperament and is stored as an absent field so old files stay byte-identical.
 */
export function setScoreTuning(tuning: 'aeu' | undefined): Command {
  return {
    name: 'setScoreTuning',
    apply(score: Score): Score {
      return produce(score, (draft) => {
        if (tuning === 'aeu') draft.meta.tuning = 'aeu';
        else delete draft.meta.tuning;
      });
    },
  };
}

/** Turns the multi-measure rest view on or off (M19): runs of empty measures are drawn as one. Drawing only. */
export function setMultiMeasureRests(on: boolean): Command {
  return {
    name: 'setMultiMeasureRests',
    apply(score: Score): Score {
      return produce(score, (draft) => {
        if (on) draft.layoutSettings = { ...(draft.layoutSettings ?? {}), multiMeasureRests: true };
        else if (draft.layoutSettings) {
          delete draft.layoutSettings.multiMeasureRests;
          if (Object.keys(draft.layoutSettings).length === 0) delete draft.layoutSettings;
        }
      });
    },
  };
}

/** Sets or clears one of the style settings of the score (M26). Drawing only. */
function setStyleSetting<K extends 'noteSpacing' | 'textFont'>(key: K, value: NonNullable<Score['layoutSettings']>[K] | undefined, name: string): Command {
  return {
    name,
    apply(score: Score): Score {
      if (score.layoutSettings?.[key] === value) return score;
      return produce(score, (draft) => {
        if (value !== undefined) draft.layoutSettings = { ...(draft.layoutSettings ?? {}), [key]: value };
        else if (draft.layoutSettings) {
          delete draft.layoutSettings[key];
          if (Object.keys(draft.layoutSettings).length === 0) delete draft.layoutSettings;
        }
      });
    },
  };
}

/** Sets the horizontal room of the notes (M26): 'tight', 'wide' or undefined for normal. */
export function setNoteSpacing(value: NoteSpacing | undefined): Command {
  return setStyleSetting('noteSpacing', value, 'setNoteSpacing');
}

/** Sets the typeface of the texts (M26): 'sans' or undefined for the serif face. */
export function setTextFont(value: TextFont | undefined): Command {
  return setStyleSetting('textFont', value, 'setTextFont');
}

/**
 * Turns the koma reminder on or off (M17): when on, a koma sign is drawn again on every later note of the same pitch in
 * a bar, not only on the first. Drawing only; sounds and file notes do not change.
 */
export function setKomaReminder(on: boolean): Command {
  return {
    name: 'setKomaReminder',
    apply(score: Score): Score {
      return produce(score, (draft) => {
        if (on) draft.meta.komaReminder = true;
        else delete draft.meta.komaReminder;
      });
    },
  };
}

/**
 * Sets the sign set of the score (M15-7): 'folk' draws koma alterations as the ordinary sharp or flat with a digit above
 * it (Turkish folk music); undefined is the default, the AEU signs of art music. Sounds and file data do not change.
 */
export function setScoreSignSet(signSet: 'folk' | undefined): Command {
  return {
    name: 'setScoreSignSet',
    apply(score: Score): Score {
      return produce(score, (draft) => {
        if (signSet === 'folk') draft.meta.signSet = 'folk';
        else delete draft.meta.signSet;
      });
    },
  };
}

/**
 * Sets how eighth-note runs are beamed for the whole score (M7b-7).
 * 'beat' is the default and is stored as an absent field so old files stay byte-identical.
 */
export function setBeamGrouping(mode: BeamGroupingMode): Command {
  return {
    name: 'setBeamGrouping',
    apply(score: Score): Score {
      return produce(score, (draft) => {
        if (mode === 'beat') {
          if (draft.layoutSettings) {
            delete draft.layoutSettings.beamGrouping;
            if (Object.keys(draft.layoutSettings).length === 0) delete draft.layoutSettings;
          }
        } else {
          draft.layoutSettings = { ...(draft.layoutSettings ?? {}), beamGrouping: mode };
        }
      });
    },
  };
}

/**
 * Turns the derived note-name line (Do Re Mi / C D E under each note) on or off for the score.
 * Off is stored as an absent field so old files stay byte-identical. Lyrics are never touched.
 */
export function setShowNoteNames(show: boolean): Command {
  return {
    name: 'setShowNoteNames',
    apply(score: Score): Score {
      return produce(score, (draft) => {
        if (!show) {
          if (draft.layoutSettings) {
            delete draft.layoutSettings.showNoteNames;
            if (Object.keys(draft.layoutSettings).length === 0) delete draft.layoutSettings;
          }
        } else {
          draft.layoutSettings = { ...(draft.layoutSettings ?? {}), showNoteNames: true };
        }
      });
    },
  };
}

/**
 * Changes the clef of a whole staff (M7c-4). Pitches are sounding pitches and stay as they are; only the way they are
 * written on the staff changes. An illegal clef (see isValidClef) leaves the score untouched.
 */
export function setStaffClef(staffId: Id, clef: Clef): Command {
  return {
    name: 'setStaffClef',
    apply(score: Score): Score {
      if (!isValidClef(clef)) return score;
      return produce(score, (draft) => {
        for (const part of draft.parts) {
          for (const staff of part.staves) {
            if (staff.id === staffId) {
              staff.clef = clef.octaveShift
                ? { sign: clef.sign, line: clef.line, octaveShift: clef.octaveShift }
                : { sign: clef.sign, line: clef.line };
            }
          }
        }
      });
    },
  };
}

function normalizedClef(clef: Clef): Clef {
  return clef.octaveShift
    ? { sign: clef.sign, line: clef.line, octaveShift: clef.octaveShift }
    : { sign: clef.sign, line: clef.line };
}

/**
 * Adds, replaces or removes a clef change inside a staff (M7c-5). From `tick` of the measure onwards the staff uses `clef`.
 * If `clef` equals the clef in force just before that place, the change is removed instead (a change to the same clef
 * means nothing). An illegal clef, an unknown staff or measure, or a tick outside the measure leaves the score untouched.
 */
export function setClefChange(staffId: Id, measureId: Id, tick: number, clef: Clef): Command {
  return {
    name: 'setClefChange',
    apply(score: Score): Score {
      if (!isValidClef(clef) || !Number.isInteger(tick) || tick < 0) return score;
      const mIdx = score.measures.findIndex((m) => m.id === measureId);
      if (mIdx < 0) return score;
      const mDef = score.measures[mIdx];
      if (tick >= (mDef.actualTicks ?? measureTicks(mDef.timeSig))) return score;
      return produce(score, (draft) => {
        for (const part of draft.parts) {
          for (const staff of part.staves) {
            if (staff.id !== staffId) continue;
            const others = (staff.clefChanges ?? []).filter((c) => !(c.measureId === measureId && c.tick === tick));
            // The clef in force just before this place, ignoring any change that already sits exactly here
            const before = clefAt(draft as Score, { ...staff, clefChanges: others } as Staff, measureId, tick);
            const next: ClefChange[] = [...others];
            if (!sameClef(before, clef)) next.push({ measureId, tick, clef: normalizedClef(clef) });
            next.sort((a, b) => {
              const ai = draft.measures.findIndex((m) => m.id === a.measureId);
              const bi = draft.measures.findIndex((m) => m.id === b.measureId);
              return ai - bi || a.tick - b.tick;
            });
            if (next.length > 0) staff.clefChanges = next;
            else delete staff.clefChanges;
          }
        }
      });
    },
  };
}

/** Removes the clef change at exactly this place, if there is one. */
export function removeClefChange(staffId: Id, measureId: Id, tick: number): Command {
  return {
    name: 'removeClefChange',
    apply(score: Score): Score {
      const has = score.parts.some((p) =>
        p.staves.some((s) => s.id === staffId && (s.clefChanges ?? []).some((c) => c.measureId === measureId && c.tick === tick))
      );
      if (!has) return score;
      return produce(score, (draft) => {
        for (const part of draft.parts) {
          for (const staff of part.staves) {
            if (staff.id !== staffId || !staff.clefChanges) continue;
            const rest = staff.clefChanges.filter((c) => !(c.measureId === measureId && c.tick === tick));
            if (rest.length > 0) staff.clefChanges = rest;
            else delete staff.clefChanges;
          }
        }
      });
    },
  };
}

/**
 * Changes key signature on a specific measure onwards ('from-here') or across the entire score ('score').
 */
export function setKeySignature(
  fromMeasureId: Id,
  keySig: number,
  scope: 'score' | 'from-here' = 'from-here'
): Command {
  return {
    name: 'setKeySignature',
    apply(score: Score): Score {
      return produce(score, (draft) => {
        const clamped = Math.max(-7, Math.min(7, Math.round(keySig)));
        const targetIdx = draft.measures.findIndex((m) => m.id === fromMeasureId);
        if (targetIdx === -1) return;
        if (scope === 'score') {
          for (const m of draft.measures) {
            m.keySig = clamped;
            delete m.keyAlters; // a standard key replaces a custom one (M15-5)
          }
        } else {
          for (let i = targetIdx; i < draft.measures.length; i++) {
            draft.measures[i].keySig = clamped;
            delete draft.measures[i].keyAlters;
          }
        }
      });
    },
  };
}

/**
 * Gives a measure onwards ('from-here') or the whole score ('score') a custom key signature (M15-5), such as the
 * signature of a makam with koma signs. The circle-of-fifths value is kept as it is (it is not used while the custom
 * signature is present).
 */
export function setKeyAlters(fromMeasureId: Id, keyAlters: KeyAlters, scope: 'score' | 'from-here' = 'from-here'): Command {
  return {
    name: 'setKeyAlters',
    apply(score: Score): Score {
      return produce(score, (draft) => {
        const targetIdx = draft.measures.findIndex((m) => m.id === fromMeasureId);
        if (targetIdx === -1) return;
        const from = scope === 'score' ? 0 : targetIdx;
        for (let i = from; i < draft.measures.length; i++) draft.measures[i].keyAlters = { ...keyAlters };
      });
    },
  };
}

/**
 * Changes time signature on a specific measure onwards ('from-here') or across the entire score ('score').
 */
export function setTimeSignature(
  fromMeasureId: Id,
  timeSig: { num: number; den: number },
  scope: 'score' | 'from-here' = 'from-here',
  display: TimeSigDisplay = 'numeric'
): Command {
  return {
    name: 'setTimeSignature',
    apply(score: Score): Score {
      return produce(score, (draft) => {
        if (timeSig.num <= 0 || timeSig.den <= 0) return;
        const targetIdx = draft.measures.findIndex((m) => m.id === fromMeasureId);
        if (targetIdx === -1) return;
        const newSig = { num: Math.round(timeSig.num), den: Math.round(timeSig.den) };
        // The symbols only exist for 4/4 (C) and 2/2 (cut); anything else is stored as numeric (= absent).
        const valid =
          (display === 'common' && newSig.num === 4 && newSig.den === 4) ||
          (display === 'cut' && newSig.num === 2 && newSig.den === 2);
        const apply = (m: MeasureDef) => {
          m.timeSig = { ...newSig };
          if (valid) m.timeSigDisplay = display;
          else delete m.timeSigDisplay;
        };
        if (scope === 'score') {
          for (const m of draft.measures) apply(m);
        } else {
          for (let i = targetIdx; i < draft.measures.length; i++) apply(draft.measures[i]);
        }
      });
    },
  };
}

/** Legacy alias for setTimeSignature on a single measure */
export function setTimeSig(
  measureId: Id,
  timeSig: { num: number; den: number }
): Command {
  return {
    name: 'setTimeSig',
    apply(score: Score): Score {
      return produce(score, (draft) => {
        const measure = draft.measures.find((m) => m.id === measureId);
        if (measure) {
          measure.timeSig = { ...timeSig };
          delete measure.timeSigDisplay; // the symbol belongs to the old signature
        }
      });
    },
  };
}

/**
 * After a measure changes length (pickup on or off), makes every voice fit again: the rests after the last
 * note are replaced by rests that fill exactly the new length. Voices whose notes already run past the new
 * length are left alone, so no note is ever deleted by this.
 */
function refitTrailingRests(draft: Score, measureId: Id, newLength: number): void {
  for (const part of draft.parts) {
    for (const staff of part.staves) {
      const sm = staff.measures[measureId];
      if (!sm) continue;
      for (const voice of sm.voices) {
        let contentEnd = 0;
        let keep = 0;
        let t = 0;
        voice.events.forEach((ev, i) => {
          t += ev.duration;
          if (ev.kind !== 'rest') {
            contentEnd = t;
            keep = i + 1;
          }
        });
        if (contentEnd > newLength) continue;
        voice.events = [
          ...voice.events.slice(0, keep),
          ...fillMeasureWithRests(newLength - contentEnd, () => newId()),
        ];
      }
    }
  }
}

/**
 * Marks or unmarks a measure as a pickup / anacrusis measure with custom duration in ticks.
 */
export function setPickup(measureId: Id, actualTicks: number | null): Command {
  return {
    name: 'setPickup',
    apply(score: Score): Score {
      return produce(score, (draft) => {
        const m = draft.measures.find((meas) => meas.id === measureId);
        if (m) {
          if (actualTicks !== null && actualTicks > 0) {
            m.actualTicks = Math.round(actualTicks);
          } else {
            delete m.actualTicks;
          }
          refitTrailingRests(draft, m.id, m.actualTicks ?? measureTicks(m.timeSig));
        }
      });
    },
  };
}

/**
 * Sets the ending barline type ('single' | 'double' | 'final') for a measure.
 */
export function setEndBarline(measureId: Id, barline: BarlineType): Command {
  return {
    name: 'setEndBarline',
    apply(score: Score): Score {
      return produce(score, (draft) => {
        const m = draft.measures.find((meas) => meas.id === measureId);
        if (m) {
          m.endBarline = barline;
        }
      });
    },
  };
}

/**
 * Sets the tempo on a measure by index or ID.
 */
export function setTempo(
  measureIndexOrId: number | Id,
  tempo: { bpm: number; beatUnit?: number; tempoText?: string; hideMetronome?: boolean }
): Command {
  return {
    name: 'Set Tempo',
    apply(score: Score): Score {
      return produce(score, (draft) => {
        let m: MeasureDef | undefined;
        if (typeof measureIndexOrId === 'number') {
          m = draft.measures[measureIndexOrId];
        } else {
          m = draft.measures.find((meas) => meas.id === measureIndexOrId);
        }
        if (m) {
          m.tempo = {
            bpm: Math.max(20, Math.min(300, Math.round(tempo.bpm))),
            beatUnit: tempo.beatUnit ?? m.tempo?.beatUnit ?? 1.0,
            tempoText: tempo.tempoText?.trim() || undefined,
            ...(tempo.hideMetronome && tempo.tempoText?.trim() ? { hideMetronome: true } : {}),
          };
        }
      });
    },
  };
}

/**
 * Inserts a new measure after index (or at end).
 */
export function insertMeasure(index?: number): Command {
  return {
    name: 'Insert Measure',
    apply(score: Score): Score {
      return produce(score, (draft) => {
        const targetIdx = index !== undefined ? index + 1 : draft.measures.length;
        const refMeasure = draft.measures[Math.max(0, targetIdx - 1)] ?? draft.measures[0];
        const timeSig = refMeasure ? { ...refMeasure.timeSig } : { num: 4, den: 4 };
        const keySig = refMeasure ? refMeasure.keySig : 0;

        const isAtEnd = targetIdx >= draft.measures.length;
        const lastMDef = draft.measures[draft.measures.length - 1];
        const hadFinal = isAtEnd && lastMDef?.endBarline === 'final';
        if (hadFinal && lastMDef) {
          lastMDef.endBarline = 'single';
        }

        const newEndBarline: BarlineType = hadFinal ? 'final' : 'single';
        const newMDef = inheritTimeSigDisplay(
          refMeasure,
          createMeasure(timeSig, keySig, undefined, undefined, newEndBarline)
        );
        draft.measures.splice(targetIdx, 0, newMDef);

        const mDuration = measureTicks(timeSig);

        for (const part of draft.parts) {
          for (const staff of part.staves) {
            const wholeRest = createRest({
              baseType: 'whole',
              duration: mDuration,
              wholeMeasure: true,
            });
            staff.measures[newMDef.id] = {
              voices: [{ id: newId(), voiceIndex: 1, events: [wholeRest] }],
            };
          }
        }
      });
    },
  };
}

/**
 * Deletes a measure at index.
 */
export function deleteMeasure(index: number): Command {
  return {
    name: 'Delete Measure',
    apply(score: Score): Score {
      if (score.measures.length <= 1) {
        throw new Error('Score must have at least 1 measure');
      }
      return produce(score, (draft) => {
        const deletedDef = draft.measures[index];
        if (!deletedDef) return;
        const isLast = index === draft.measures.length - 1;
        const hadFinal = deletedDef.endBarline === 'final';
        draft.measures.splice(index, 1);
        if (isLast && hadFinal && draft.measures.length > 0) {
          draft.measures[draft.measures.length - 1].endBarline = 'final';
        }

        for (const part of draft.parts) {
          for (const staff of part.staves) {
            // Events of the deleted measure: slurs tied to them and per-event overrides go too,
            // otherwise validation reports slurs that reference a missing end event.
            const gone = new Set<string>();
            for (const v of staff.measures[deletedDef.id]?.voices ?? []) {
              for (const ev of v.events) gone.add(ev.id);
            }
            if (gone.size > 0) {
              if (staff.slurs) {
                staff.slurs = staff.slurs.filter((sl) => !gone.has(sl.startEventId) && !gone.has(sl.endEventId));
              }
              if (staff.hairpins) {
                staff.hairpins = staff.hairpins.filter((h) => !gone.has(h.startEventId) && !gone.has(h.endEventId));
              }
              if (staff.trillLines) {
                staff.trillLines = staff.trillLines.filter((tl) => !gone.has(tl.startEventId) && !gone.has(tl.endEventId));
              }
              if (staff.ottavas) {
                staff.ottavas = staff.ottavas.filter((o) => !gone.has(o.startEventId) && !gone.has(o.endEventId));
              }
              if (staff.pedals) {
                staff.pedals = staff.pedals.filter((p) => !gone.has(p.startEventId) && !gone.has(p.endEventId));
              }
              for (const id of gone) delete draft.overrides[id];
            }
            delete staff.measures[deletedDef.id];
            if (staff.clefChanges) {
              const rest = staff.clefChanges.filter((c) => c.measureId !== deletedDef.id);
              if (rest.length > 0) staff.clefChanges = rest;
              else delete staff.clefChanges;
            }
          }
        }
      });
    },
  };
}

/** Sets or clears the start repeat marking on a measure. */
export function setRepeatStart(measureId: Id, repeatStart: boolean): Command {
  return {
    name: 'Set Repeat Start',
    apply(score: Score): Score {
      return produce(score, (draft) => {
        const m = draft.measures.find((meas) => meas.id === measureId);
        if (m) {
          if (repeatStart) {
            m.repeatStart = true;
          } else {
            delete m.repeatStart;
          }
        }
      });
    },
  };
}

/** Sets or clears "a new system starts with this measure" (M7d-3). The first measure never needs one. */
export function setSystemBreak(measureId: Id, on: boolean): Command {
  return {
    name: 'Set System Break',
    apply(score: Score): Score {
      const m = score.measures.find((meas) => meas.id === measureId);
      if (!m || Boolean(m.systemBreakBefore) === on) return score;
      return produce(score, (draft) => {
        const d = draft.measures.find((meas) => meas.id === measureId);
        if (!d) return;
        if (on) d.systemBreakBefore = true;
        else delete d.systemBreakBefore;
      });
    },
  };
}

/** Sets or clears "a new page starts with this measure" (M7d-3). */
export function setPageBreak(measureId: Id, on: boolean): Command {
  return {
    name: 'Set Page Break',
    apply(score: Score): Score {
      const m = score.measures.find((meas) => meas.id === measureId);
      if (!m || Boolean(m.pageBreakBefore) === on) return score;
      return produce(score, (draft) => {
        const d = draft.measures.find((meas) => meas.id === measureId);
        if (!d) return;
        if (on) d.pageBreakBefore = true;
        else delete d.pageBreakBefore;
      });
    },
  };
}

/**
 * Sets the page setup of the score (M7d-3). A setup equal to the defaults removes the field, so a score that was never
 * changed stays free of it; a setup that cannot make a page leaves the score untouched.
 */
export function setPageSetup(setup: PageSetup): Command {
  return {
    name: 'Set Page Setup',
    apply(score: Score): Score {
      if (pageSetupProblems(setup).length > 0) return score;
      const isDefault = JSON.stringify(normalizedPageSetup(setup)) === JSON.stringify(normalizedPageSetup(defaultPageSetup()));
      if (isDefault && score.pageSetup === undefined) return score;
      return produce(score, (draft) => {
        if (isDefault) delete draft.pageSetup;
        else draft.pageSetup = normalizedPageSetup(setup);
      });
    },
  };
}

function normalizedPageSetup(setup: PageSetup): PageSetup {
  const base: PageSetup = {
    paper: setup.paper,
    orientation: setup.orientation,
    marginsMm: { ...setup.marginsMm },
    staffHeightMm: setup.staffHeightMm,
  };
  if (setup.paper === 'custom') {
    base.widthMm = setup.widthMm;
    base.heightMm = setup.heightMm;
  }
  return base;
}

/** Sets or clears the end repeat marking on a measure. */
export function setRepeatEnd(measureId: Id, repeatEnd: boolean): Command {
  return {
    name: 'Set Repeat End',
    apply(score: Score): Score {
      return produce(score, (draft) => {
        const m = draft.measures.find((meas) => meas.id === measureId);
        if (m) {
          if (repeatEnd) {
            m.repeatEnd = true;
          } else {
            delete m.repeatEnd;
          }
        }
      });
    },
  };
}

/** Sets or clears the volta (1st / 2nd ending) on a measure. */
export function setVolta(measureId: Id, volta: VoltaDef | undefined): Command {
  return {
    name: 'Set Volta',
    apply(score: Score): Score {
      return produce(score, (draft) => {
        const m = draft.measures.find((meas) => meas.id === measureId);
        if (m) {
          if (volta) {
            m.volta = { ...volta };
          } else {
            delete m.volta;
          }
        }
      });
    },
  };
}

/**
 * Adds or removes one navigation mark of a measure (M23): segno, coda, fine, toCoda, or a jump (a measure has one jump:
 * a second jump replaces the first, the same jump again removes it). 'clear' removes every mark of the measure.
 */
export function toggleNavigation(measureId: Id, key: 'segno' | 'coda' | 'fine' | 'toCoda' | JumpType | 'clear'): Command {
  return {
    name: `Toggle Navigation ${key}`,
    apply(score: Score): Score {
      return produce(score, (draft) => {
        const m = draft.measures.find((meas) => meas.id === measureId);
        if (!m) return;
        if (key === 'clear') {
          delete m.navigation;
          return;
        }
        const nav = m.navigation ?? {};
        if (key === 'segno' || key === 'coda' || key === 'fine' || key === 'toCoda') {
          if (nav[key]) delete nav[key];
          else nav[key] = true;
        } else if (nav.jump === key) delete nav.jump;
        else nav.jump = key;
        if (Object.keys(nav).length === 0) delete m.navigation;
        else m.navigation = nav;
      });
    },
  };
}

/** Sets or removes the rehearsal mark of a measure (M10). Text that is empty after cleaning removes it. */
export function setRehearsal(measureId: Id, text: string | undefined): Command {
  return {
    name: 'Set Rehearsal Mark',
    apply(score: Score): Score {
      const clean = normalizeRehearsal(text);
      return produce(score, (draft) => {
        const m = draft.measures.find((meas) => meas.id === measureId);
        if (!m) return;
        if (clean) m.rehearsal = clean;
        else delete m.rehearsal;
      });
    },
  };
}
