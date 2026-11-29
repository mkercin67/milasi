// SPDX-License-Identifier: GPL-3.0-or-later
import type { Score } from '../../core/model';
import { exportBaseName } from '../musicxml/files';

export const MIDI_MIME = 'audio/midi';

export function midiFileName(score: Score): string {
  return `${exportBaseName(score)}.mid`;
}
