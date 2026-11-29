// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * A small ZIP reader and writer for compressed MusicXML (`.mxl`), M9-4. No dependency: deflate comes from the
 * platform's `CompressionStream` / `DecompressionStream` ('deflate-raw'); where it is missing, entries are stored.
 * The reader refuses anything it cannot be sure about (truncated files, sizes that do not add up, unknown methods,
 * entries larger than the limit), so a hostile archive cannot use up memory.
 */

export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

export interface ZipLimits {
  maxEntries: number;
  /** Largest size of one entry after decompression, in bytes. */
  maxEntryBytes: number;
  /** Largest total size of all entries after decompression, in bytes. */
  maxTotalBytes: number;
}

export const DEFAULT_ZIP_LIMITS: ZipLimits = { maxEntries: 256, maxEntryBytes: 64 * 1024 * 1024, maxTotalBytes: 128 * 1024 * 1024 };

export class ZipError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ZipError';
  }
}

const SIG_LOCAL = 0x04034b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_END = 0x06054b50;
/** 1 January 1980, 00:00: a fixed time, so the same score always gives the same bytes. */
const DOS_TIME = 0;
const DOS_DATE = 0x0021;

let crcTable: Uint32Array | undefined;

/** CRC-32 (IEEE) of the bytes. */
export function crc32(data: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) crc = crcTable[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

const canDeflate = (): boolean => typeof CompressionStream !== 'undefined' && typeof Response !== 'undefined' && typeof Blob !== 'undefined';

async function runStream(data: Uint8Array, transform: ReadableWritablePair<Uint8Array, Uint8Array>, maxBytes: number): Promise<Uint8Array> {
  const reader = new Blob([data as BlobPart]).stream().pipeThrough(transform).getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > maxBytes) {
      await reader.cancel();
      throw new ZipError('An entry is larger than the allowed size');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

const utf8 = new TextEncoder();

/** Builds a ZIP file. Entries are deflated when the platform can, and stored otherwise or when deflate does not help. */
export async function writeZip(entries: ZipEntry[]): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = utf8.encode(entry.name);
    const crc = crc32(entry.data);
    let method = 0;
    let body = entry.data;
    if (canDeflate() && entry.data.length > 0) {
      const packed = await runStream(entry.data, new CompressionStream('deflate-raw') as unknown as ReadableWritablePair<Uint8Array, Uint8Array>, Number.MAX_SAFE_INTEGER);
      if (packed.length < entry.data.length) {
        method = 8;
        body = packed;
      }
    }
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, SIG_LOCAL, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // names are UTF-8
    local.setUint16(8, method, true);
    local.setUint16(10, DOS_TIME, true);
    local.setUint16(12, DOS_DATE, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, body.length, true);
    local.setUint32(22, entry.data.length, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);
    parts.push(new Uint8Array(local.buffer), name, body);

    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, SIG_CENTRAL, true);
    cd.setUint16(4, 20, true);
    cd.setUint16(6, 20, true);
    cd.setUint16(8, 0x0800, true);
    cd.setUint16(10, method, true);
    cd.setUint16(12, DOS_TIME, true);
    cd.setUint16(14, DOS_DATE, true);
    cd.setUint32(16, crc, true);
    cd.setUint32(20, body.length, true);
    cd.setUint32(24, entry.data.length, true);
    cd.setUint16(28, name.length, true);
    cd.setUint32(42, offset, true);
    central.push(new Uint8Array(cd.buffer), name);
    offset += 30 + name.length + body.length;
  }
  const centralSize = central.reduce((t, c) => t + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, SIG_END, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((t, p) => t + p.length, 0));
  let pos = 0;
  for (const p of all) {
    out.set(p, pos);
    pos += p.length;
  }
  return out;
}

/** Reads every entry of a ZIP file. Throws a `ZipError` for anything malformed or too large. */
export async function readZip(bytes: Uint8Array, limits: Partial<ZipLimits> = {}): Promise<ZipEntry[]> {
  const lim: ZipLimits = { ...DEFAULT_ZIP_LIMITS, ...limits };
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) {
    if (view.getUint32(i, true) === SIG_END) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new ZipError('Not a ZIP file (no end of central directory)');
  const count = view.getUint16(end + 10, true);
  const cdSize = view.getUint32(end + 12, true);
  const cdOffset = view.getUint32(end + 16, true);
  if (count > lim.maxEntries) throw new ZipError('The archive has too many entries');
  if (cdOffset + cdSize > end) throw new ZipError('The central directory lies outside the file');
  const decoder = new TextDecoder('utf-8', { fatal: false });
  const out: ZipEntry[] = [];
  let total = 0;
  let p = cdOffset;
  for (let n = 0; n < count; n++) {
    if (p + 46 > end || view.getUint32(p, true) !== SIG_CENTRAL) throw new ZipError('Broken central directory');
    const flags = view.getUint16(p + 8, true);
    const method = view.getUint16(p + 10, true);
    const crc = view.getUint32(p + 16, true);
    const csize = view.getUint32(p + 20, true);
    const usize = view.getUint32(p + 24, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const localOffset = view.getUint32(p + 42, true);
    if (p + 46 + nameLen > end) throw new ZipError('Broken central directory');
    const name = decoder.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    if (flags & 1) throw new ZipError(`Entry ${name} is encrypted`);
    if (usize > lim.maxEntryBytes) throw new ZipError(`Entry ${name} is larger than the allowed size`);
    total += usize;
    if (total > lim.maxTotalBytes) throw new ZipError('The archive is larger than the allowed size');
    if (localOffset + 30 > bytes.length || view.getUint32(localOffset, true) !== SIG_LOCAL) throw new ZipError(`Entry ${name} has no local header`);
    const dataStart = localOffset + 30 + view.getUint16(localOffset + 26, true) + view.getUint16(localOffset + 28, true);
    if (dataStart + csize > bytes.length) throw new ZipError(`Entry ${name} is cut off`);
    const raw = bytes.subarray(dataStart, dataStart + csize);
    let data: Uint8Array;
    if (name.endsWith('/')) {
      data = new Uint8Array(0);
    } else if (method === 0) {
      if (csize !== usize) throw new ZipError(`Entry ${name}: sizes do not match`);
      data = raw.slice();
    } else if (method === 8) {
      if (typeof DecompressionStream === 'undefined') throw new ZipError('This browser cannot unpack compressed ZIP entries');
      data = await runStream(raw, new DecompressionStream('deflate-raw') as unknown as ReadableWritablePair<Uint8Array, Uint8Array>, usize);
      if (data.length !== usize) throw new ZipError(`Entry ${name}: unpacked size does not match`);
    } else {
      throw new ZipError(`Entry ${name} uses an unsupported compression method (${method})`);
    }
    if (crc32(data) !== crc) throw new ZipError(`Entry ${name} is damaged (checksum)`);
    out.push({ name, data });
  }
  return out;
}
