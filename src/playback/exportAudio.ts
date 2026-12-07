// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Audio file export (M11-5): the notes of the playback schedule as engine triggers, and the WAV file name.
 * Rendering itself needs WebAudio and lives in `toneEngine.ts`; everything here is pure.
 */
import type { Part, Score } from '../core/model';
import { exportBaseName } from '../io/musicxml/files';
import { EMPTY_MIXER, MixerState, gainFor, isAudible, timbreFamily } from './mixer';
import { gmProgram } from './midiExport';
import { notesWithPedal } from './pedal';
import { buildSchedule } from './schedule';
import type { TriggerNote } from './types';

export const WAV_MIME = 'audio/wav';

export function wavFileName(score: Score): string {
  return `${exportBaseName(score)}.wav`;
}

export function mp3FileName(score: Score): string {
  return `${exportBaseName(score)}.mp3`;
}

export interface AudioExportOptions {
  /** Mute, solo and volume of the mixer apply to the file as they do to playback. */
  mixer?: MixerState;
  /** Export only from this event to the end of `toEventId` (a range selection); both or none. */
  fromEventId?: string;
  toEventId?: string;
}

export interface AudioTrigger {
  note: TriggerNote;
  atSeconds: number;
}

/**
 * The notes to render, with their start times, and the length of the music in seconds. The speed, loop, count-in and
 * metronome of the player are not part of a file: it always has the written tempo.
 */
export function audioTriggers(
  score: Score,
  options: AudioExportOptions = {}
): { triggers: AudioTrigger[]; totalSeconds: number } {
  const mixer = options.mixer ?? EMPTY_MIXER;
  const ranged = options.fromEventId !== undefined && options.toEventId !== undefined;
  const schedule = buildSchedule(score, ranged ? { fromEventId: options.fromEventId } : {});
  let totalSeconds = schedule.totalSeconds;
  if (ranged) {
    const end = schedule.eventTimes.get(options.toEventId as string);
    if (end) totalSeconds = end.endSeconds;
  }

  const instrumentOf = new Map(score.parts.map((p) => [p.id, p.instrument]));
  const partOf = new Map(score.parts.map((p) => [p.id, p]));
  const triggers: AudioTrigger[] = [];
  for (const note of notesWithPedal(schedule)) {
    if (ranged && note.startSeconds >= totalSeconds - 1e-6) continue;
    if (!isAudible(mixer, note.partId) || gainFor(mixer, note.partId) <= 0) continue;
    triggers.push({
      atSeconds: note.startSeconds,
      note: {
        midi: note.midi,
        detuneCents: note.detuneCents,
        velocity: note.velocity,
        durationSeconds: note.durationSeconds,
        midiChannel: note.midiChannel,
        gain: gainFor(mixer, note.partId),
        timbre: timbreFamily(instrumentOf.get(note.partId) ?? 'default'),
        ...(partOf.get(note.partId) ? { program: gmProgram(partOf.get(note.partId) as Part) } : {}),
        ...(partOf.get(note.partId)?.pan ? { pan: partOf.get(note.partId)!.pan } : {}),
        ...(note.style ? { style: note.style } : {}),
      },
    });
  }
  return { triggers, totalSeconds };
}
