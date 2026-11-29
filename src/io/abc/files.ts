// SPDX-License-Identifier: GPL-3.0-or-later
import type { Score } from '../../core/model';
import { exportBaseName } from '../musicxml/files';
import { exportAbc } from './export';

export const ABC_MIME = 'text/vnd.abc';

export function abcFileBytes(score: Score): Uint8Array {
  return new TextEncoder().encode(exportAbc(score));
}

export function abcFileName(score: Score): string {
  return `${exportBaseName(score)}.abc`;
}
