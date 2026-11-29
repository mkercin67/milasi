// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * MusicXML as files (M9-4): plain `.musicxml` and compressed `.mxl` (a ZIP with META-INF/container.xml pointing at the
 * score). Both are UTF-8.
 */
import type { Score } from '../../core/model';
import { el, writeXml } from '../xml/xml';
import { writeZip } from '../zip';
import { exportMusicXml } from './export';

export type MusicXmlFormat = 'musicxml' | 'mxl';

export const MUSICXML_MIME: Record<MusicXmlFormat, string> = {
  musicxml: 'application/vnd.recordare.musicxml+xml',
  mxl: 'application/vnd.recordare.musicxml',
};

/** The file name without extension: the title with characters that file systems refuse removed. */
export function exportBaseName(score: Score): string {
  const cleaned = score.meta.title
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/^\.+/, '');
  return cleaned === '' ? 'adsiz' : cleaned.slice(0, 80);
}

/** The `META-INF/container.xml` of an `.mxl` file for a root file of the given name. */
export function mxlContainerXml(rootFile: string): string {
  return writeXml(
    el('container', {}, el('rootfiles', {}, el('rootfile', { 'full-path': rootFile, 'media-type': MUSICXML_MIME.musicxml }))),
    { declaration: true }
  );
}

/** The bytes of the file to save for a score in the given format. */
export async function musicXmlFileBytes(score: Score, format: MusicXmlFormat): Promise<Uint8Array> {
  const text = new TextEncoder().encode(exportMusicXml(score));
  if (format === 'musicxml') return text;
  const root = `${exportBaseName(score)}.musicxml`;
  return writeZip([
    { name: 'META-INF/container.xml', data: new TextEncoder().encode(mxlContainerXml(root)) },
    { name: root, data: text },
  ]);
}

/** The file name, with extension, for a score in the given format. */
export function musicXmlFileName(score: Score, format: MusicXmlFormat): string {
  return `${exportBaseName(score)}.${format}`;
}
