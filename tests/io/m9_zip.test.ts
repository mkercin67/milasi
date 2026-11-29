// SPDX-License-Identifier: GPL-3.0-or-later
// M9-4: ZIP reader and writer, and the .mxl and .musicxml files.
import { describe, expect, it } from 'vitest';
import { exportMusicXml } from '../../src/io/musicxml/export';
import { exportBaseName, mxlContainerXml, musicXmlFileBytes, musicXmlFileName } from '../../src/io/musicxml/files';
import { crc32, readZip, writeZip, ZipError } from '../../src/io/zip';
import { findChild, findChildren, parseXml, type XmlElement } from '../../src/io/xml/xml';
import { buildHoffstetterSerenadeMm0to8 } from '../fixtures/hoffstetterSerenadeMm0to8';
import { buildK545Mm1to7 } from '../fixtures/mozartK545Mm1to7';

const enc = new TextEncoder();
const dec = new TextDecoder();

const fails = async (bytes: Uint8Array, limits = {}): Promise<string> => {
  try {
    await readZip(bytes, limits);
  } catch (e) {
    expect(e).toBeInstanceOf(ZipError);
    return (e as ZipError).message;
  }
  throw new Error('expected a ZipError');
};

describe('M9-4: ZIP and MusicXML files', () => {
  it('ZP1: crc32 of 123456789 is the standard check value CBF43926', () => {
    expect(crc32(enc.encode('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array(0))).toBe(0);
  });

  it('ZP2: write then read gives the same names and bytes, for small, large, empty and non-ASCII entries', async () => {
    const big = enc.encode('abcdefgh'.repeat(20000));
    const entries = [
      { name: 'a.txt', data: enc.encode('hello') },
      { name: 'büyük/yol.bin', data: big },
      { name: 'empty', data: new Uint8Array(0) },
    ];
    const zip = await writeZip(entries);
    expect(zip.length).toBeLessThan(big.length / 4);
    const back = await readZip(zip);
    expect(back.map((e) => e.name)).toEqual(entries.map((e) => e.name));
    back.forEach((e, i) => expect(Array.from(e.data)).toEqual(Array.from(entries[i].data)));
    expect(Array.from(await writeZip(entries))).toEqual(Array.from(zip));
  });

  it('ZP3: damaged or hostile archives are refused: no end record, cut off, bad checksum, too large, too many entries', async () => {
    const zip = await writeZip([{ name: 'a.txt', data: enc.encode('hello world, hello world, hello world') }]);
    expect(await fails(enc.encode('this is not a zip file at all'))).toContain('Not a ZIP');
    expect(await fails(zip.slice(0, zip.length - 30))).toMatch(/Not a ZIP|central directory|cut off/);
    const broken = zip.slice();
    broken[30 + 5 + 2] ^= 0xff; // a data byte
    expect(await fails(broken)).toMatch(/checksum|unpacked|larger/);
    expect(await fails(zip, { maxEntryBytes: 5 })).toContain('larger than the allowed size');
    expect(await fails(zip, { maxEntries: 0 })).toContain('too many entries');
    expect(await fails(zip, { maxTotalBytes: 5 })).toContain('larger than the allowed size');
  });

  it('ZP4: an .mxl file has the container first, which names the score file, and the score inside is the exported XML', async () => {
    const score = buildHoffstetterSerenadeMm0to8();
    const mxl = await musicXmlFileBytes(score, 'mxl');
    const entries = await readZip(mxl);
    expect(entries[0].name).toBe('META-INF/container.xml');
    const container = parseXml(dec.decode(entries[0].data));
    const rootfile = findChild(findChild(container, 'rootfiles') as XmlElement, 'rootfile') as XmlElement;
    expect(rootfile.attrs['media-type']).toBe('application/vnd.recordare.musicxml+xml');
    const inside = entries.find((e) => e.name === rootfile.attrs['full-path']);
    expect(inside).toBeDefined();
    expect(dec.decode((inside as { data: Uint8Array }).data)).toBe(exportMusicXml(score));
    expect(findChildren(parseXml(dec.decode((inside as { data: Uint8Array }).data)), 'part')).toHaveLength(1);
    expect(mxlContainerXml('x.musicxml')).toContain('full-path="x.musicxml"');
  });

  it('ZP5: a .musicxml file is the UTF-8 XML text; file names come from the title without characters files cannot have', async () => {
    const score = buildK545Mm1to7();
    expect(dec.decode(await musicXmlFileBytes(score, 'musicxml'))).toBe(exportMusicXml(score));
    expect(musicXmlFileName({ ...score, meta: { ...score.meta, title: 'Kuşköy Zeybeği: 2/4 "x"?' } }, 'mxl')).toBe('Kuşköy_Zeybeği_2_4_x.mxl');
    expect(exportBaseName({ ...score, meta: { ...score.meta, title: '   ' } })).toBe('adsiz');
    expect(exportBaseName({ ...score, meta: { ...score.meta, title: '..hidden' } })).toBe('hidden');
    expect(exportBaseName({ ...score, meta: { ...score.meta, title: 'x'.repeat(200) } })).toHaveLength(80);
  });
});
