// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * A small XML writer and parser for MusicXML (M9-1). Pure, no DOM, so it runs under Node (tests) and in the browser.
 *
 * The parser reads untrusted files, so it is deliberately strict:
 *  - a DOCTYPE is skipped but never followed (no network, no files); an internal subset (entity declarations) is
 *    an error, so there are no entity bombs;
 *  - only the five predefined entities and numeric character references are known;
 *  - limits on size, depth, number of elements and attributes per element.
 * Namespaces are not interpreted: names are kept as written. Whitespace-only text between elements is dropped.
 */

export type XmlNode = XmlElement | string;

export interface XmlElement {
  name: string;
  attrs: Record<string, string>;
  children: XmlNode[];
}

export interface XmlLimits {
  maxChars: number;
  maxDepth: number;
  maxElements: number;
  maxAttributes: number;
}

export const DEFAULT_XML_LIMITS: XmlLimits = {
  maxChars: 64 * 1024 * 1024,
  maxDepth: 128,
  maxElements: 2_000_000,
  maxAttributes: 64,
};

/** A syntax error or a broken limit, with the position in the text. */
export class XmlError extends Error {
  readonly line: number;
  readonly column: number;
  constructor(message: string, line: number, column: number) {
    super(`${message} (line ${line}, column ${column})`);
    this.name = 'XmlError';
    this.line = line;
    this.column = column;
  }
}

const NAME_START = /[\p{L}_:]/u;
const NAME_RE = /^[\p{L}_:][\p{L}\p{N}_.:-]*$/u;
const NAME_STICKY = /[\p{L}_:][\p{L}\p{N}_.:-]*/uy;

function validCodePoint(cp: number): boolean {
  return (
    cp === 0x9 ||
    cp === 0xa ||
    cp === 0xd ||
    (cp >= 0x20 && cp <= 0xd7ff) ||
    (cp >= 0xe000 && cp <= 0xfffd) ||
    (cp >= 0x10000 && cp <= 0x10ffff)
  );
}

const PREDEFINED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

// ---------------------------------------------------------------------------------------------------------------------
// Building
// ---------------------------------------------------------------------------------------------------------------------

/** Builds an element. Attributes with an undefined value are left out; numbers are written as decimal text. */
export function el(
  name: string,
  attrs: Record<string, string | number | undefined> = {},
  ...children: Array<XmlNode | undefined | null | false>
): XmlElement {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined) out[k] = String(v);
  return { name, attrs: out, children: children.filter((c): c is XmlNode => c !== undefined && c !== null && c !== false) };
}

/** An element holding one text value, such as `<step>C</step>`. */
export function leaf(name: string, value: string | number, attrs: Record<string, string | number | undefined> = {}): XmlElement {
  return el(name, attrs, String(value));
}

/** The first child element called `name`, if any. */
export function findChild(e: XmlElement, name: string): XmlElement | undefined {
  for (const c of e.children) if (typeof c !== 'string' && c.name === name) return c;
  return undefined;
}

/** All child elements called `name`, in order. */
export function findChildren(e: XmlElement, name: string): XmlElement[] {
  return e.children.filter((c): c is XmlElement => typeof c !== 'string' && c.name === name);
}

/** The text of an element: its text children joined. */
export function textContent(e: XmlElement): string {
  return e.children.filter((c): c is string => typeof c === 'string').join('');
}

// ---------------------------------------------------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------------------------------------------------

export interface XmlWriteOptions {
  /** Write `<?xml version="1.0" encoding="UTF-8"?>` first. Default true. */
  declaration?: boolean;
  /** A complete `<!DOCTYPE ...>` line written after the declaration (MusicXML uses one). */
  doctype?: string;
  /** Indent unit for nested elements. Default two spaces; an empty string writes everything on one line. */
  indent?: string;
}

/** Removes characters XML 1.0 cannot carry at all (most control characters, lone surrogates). */
function stripIllegal(value: string): string {
  let out = '';
  for (const ch of value) {
    const cp = ch.codePointAt(0) ?? 0;
    if (validCodePoint(cp)) out += ch;
  }
  return out;
}

function escapeText(value: string): string {
  return stripIllegal(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttr(value: string): string {
  return escapeText(value).replace(/"/g, '&quot;').replace(/\t/g, '&#9;').replace(/\n/g, '&#10;').replace(/\r/g, '&#13;');
}

function writeNode(node: XmlElement, indent: string, level: number, out: string[]): void {
  if (!NAME_RE.test(node.name)) throw new Error(`Invalid XML element name: ${JSON.stringify(node.name)}`);
  const pad = indent === '' ? '' : indent.repeat(level);
  let open = `<${node.name}`;
  for (const [k, v] of Object.entries(node.attrs)) {
    if (!NAME_RE.test(k)) throw new Error(`Invalid XML attribute name: ${JSON.stringify(k)}`);
    open += ` ${k}="${escapeAttr(v)}"`;
  }
  if (node.children.length === 0) {
    out.push(`${pad}${open}/>`);
    return;
  }
  const hasElements = node.children.some((c) => typeof c !== 'string');
  if (!hasElements) {
    out.push(`${pad}${open}>${node.children.map((c) => escapeText(c as string)).join('')}</${node.name}>`);
    return;
  }
  out.push(`${pad}${open}>`);
  for (const c of node.children) {
    if (typeof c === 'string') {
      if (c.trim() !== '') out.push(`${indent === '' ? '' : indent.repeat(level + 1)}${escapeText(c)}`);
    } else {
      writeNode(c, indent, level + 1, out);
    }
  }
  out.push(`${pad}</${node.name}>`);
}

/** Serialises an element tree to XML text. Names are validated; text and attribute values are escaped. */
export function writeXml(root: XmlElement, options: XmlWriteOptions = {}): string {
  const indent = options.indent ?? '  ';
  const lines: string[] = [];
  if (options.declaration ?? true) lines.push('<?xml version="1.0" encoding="UTF-8"?>');
  if (options.doctype) lines.push(options.doctype);
  writeNode(root, indent, 0, lines);
  return lines.join(indent === '' ? '' : '\n') + (indent === '' ? '' : '\n');
}

// ---------------------------------------------------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------------------------------------------------

class Parser {
  private pos = 0;
  private elements = 0;

  constructor(
    private readonly s: string,
    private readonly limits: XmlLimits
  ) {}

  fail(message: string, at: number = this.pos): never {
    let line = 1;
    let col = 1;
    for (let i = 0; i < at && i < this.s.length; i++) {
      if (this.s[i] === '\n') {
        line++;
        col = 1;
      } else col++;
    }
    throw new XmlError(message, line, col);
  }

  parseDocument(): XmlElement {
    if (this.s.charCodeAt(0) === 0xfeff) this.pos = 1;
    this.skipMisc(true);
    if (this.s[this.pos] !== '<') this.fail('Expected a root element');
    const root = this.parseElement(1);
    this.skipMisc(false);
    if (this.pos < this.s.length) this.fail('Unexpected content after the root element');
    return root;
  }

  private startsWith(text: string): boolean {
    return this.s.startsWith(text, this.pos);
  }

  private skipWs(): void {
    while (this.pos < this.s.length && /\s/.test(this.s[this.pos])) this.pos++;
  }

  /** Skips whitespace, comments, processing instructions and (before the root only) a DOCTYPE. */
  private skipMisc(allowDoctype: boolean): void {
    for (;;) {
      this.skipWs();
      if (this.startsWith('<?')) {
        const end = this.s.indexOf('?>', this.pos + 2);
        if (end < 0) this.fail('Unterminated processing instruction');
        this.pos = end + 2;
      } else if (this.startsWith('<!--')) {
        this.skipComment();
      } else if (this.startsWith('<!DOCTYPE')) {
        if (!allowDoctype) this.fail('DOCTYPE is not allowed here');
        this.skipDoctype();
      } else return;
    }
  }

  private skipComment(): void {
    const end = this.s.indexOf('-->', this.pos + 4);
    if (end < 0) this.fail('Unterminated comment');
    this.pos = end + 3;
  }

  /** Skips `<!DOCTYPE name PUBLIC "id" "url">` without using it. An internal subset `[...]` is refused. */
  private skipDoctype(): void {
    const start = this.pos;
    this.pos += '<!DOCTYPE'.length;
    let quote = '';
    while (this.pos < this.s.length) {
      const ch = this.s[this.pos];
      if (quote) {
        if (ch === quote) quote = '';
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === '[') {
        this.fail('An internal DTD subset (entity declarations) is not allowed', start);
      } else if (ch === '>') {
        this.pos++;
        return;
      }
      this.pos++;
    }
    this.fail('Unterminated DOCTYPE', start);
  }

  private readName(): string {
    NAME_STICKY.lastIndex = this.pos;
    const m = NAME_STICKY.exec(this.s);
    if (!m || !NAME_START.test(this.s[this.pos])) this.fail('Expected a name');
    this.pos += m[0].length;
    return m[0];
  }

  private decode(raw: string, at: number): string {
    if (!raw.includes('&')) return raw;
    let out = '';
    let i = 0;
    while (i < raw.length) {
      const amp = raw.indexOf('&', i);
      if (amp < 0) {
        out += raw.slice(i);
        break;
      }
      out += raw.slice(i, amp);
      const semi = raw.indexOf(';', amp + 1);
      if (semi < 0 || semi - amp > 12) this.fail('A "&" that does not start a valid entity', at + amp);
      const ref = raw.slice(amp + 1, semi);
      if (ref.startsWith('#')) {
        const hex = ref[1] === 'x';
        const digits = ref.slice(hex ? 2 : 1);
        if (!(hex ? /^[0-9a-fA-F]+$/ : /^[0-9]+$/).test(digits)) this.fail(`Invalid character reference &${ref};`, at + amp);
        const cp = parseInt(digits, hex ? 16 : 10);
        if (!validCodePoint(cp)) this.fail(`Character reference &${ref}; is not a legal XML character`, at + amp);
        out += String.fromCodePoint(cp);
      } else if (Object.prototype.hasOwnProperty.call(PREDEFINED, ref)) {
        out += PREDEFINED[ref];
      } else {
        this.fail(`Unknown entity &${ref}; (only the five predefined entities are supported)`, at + amp);
      }
      i = semi + 1;
    }
    return out;
  }

  private parseElement(depth: number): XmlElement {
    if (depth > this.limits.maxDepth) this.fail(`Elements are nested deeper than ${this.limits.maxDepth}`);
    if (++this.elements > this.limits.maxElements) this.fail(`More than ${this.limits.maxElements} elements`);
    const open = this.pos;
    this.pos++; // <
    const name = this.readName();
    const attrs: Record<string, string> = {};
    let count = 0;
    for (;;) {
      this.skipWs();
      if (this.startsWith('/>')) {
        this.pos += 2;
        return { name, attrs, children: [] };
      }
      if (this.s[this.pos] === '>') {
        this.pos++;
        break;
      }
      const attrName = this.readName();
      this.skipWs();
      if (this.s[this.pos] !== '=') this.fail('Expected "=" after an attribute name');
      this.pos++;
      this.skipWs();
      const quote = this.s[this.pos];
      if (quote !== '"' && quote !== "'") this.fail('Expected a quoted attribute value');
      const valueStart = this.pos + 1;
      const end = this.s.indexOf(quote, valueStart);
      if (end < 0) this.fail('Unterminated attribute value');
      const raw = this.s.slice(valueStart, end);
      if (raw.includes('<')) this.fail('"<" is not allowed in an attribute value', valueStart);
      if (Object.prototype.hasOwnProperty.call(attrs, attrName)) this.fail(`Duplicate attribute "${attrName}"`, valueStart);
      if (++count > this.limits.maxAttributes) this.fail(`More than ${this.limits.maxAttributes} attributes on one element`, open);
      attrs[attrName] = this.decode(raw, valueStart);
      this.pos = end + 1;
    }
    const children: XmlNode[] = [];
    let text = '';
    const flush = (): void => {
      if (text.trim() !== '') children.push(text);
      text = '';
    };
    for (;;) {
      if (this.pos >= this.s.length) this.fail(`Element <${name}> is never closed`, open);
      const lt = this.s.indexOf('<', this.pos);
      if (lt < 0) this.fail(`Element <${name}> is never closed`, open);
      if (lt > this.pos) text += this.decode(this.s.slice(this.pos, lt), this.pos);
      this.pos = lt;
      if (this.startsWith('</')) {
        flush();
        this.pos += 2;
        const closing = this.readName();
        if (closing !== name) this.fail(`Closing tag </${closing}> does not match <${name}>`);
        this.skipWs();
        if (this.s[this.pos] !== '>') this.fail('Expected ">" at the end of a closing tag');
        this.pos++;
        return { name, attrs, children };
      }
      if (this.startsWith('<!--')) {
        this.skipComment();
      } else if (this.startsWith('<![CDATA[')) {
        const end = this.s.indexOf(']]>', this.pos + 9);
        if (end < 0) this.fail('Unterminated CDATA section');
        text += this.s.slice(this.pos + 9, end);
        this.pos = end + 3;
      } else if (this.startsWith('<?')) {
        const end = this.s.indexOf('?>', this.pos + 2);
        if (end < 0) this.fail('Unterminated processing instruction');
        this.pos = end + 2;
      } else if (this.startsWith('<!')) {
        this.fail('Unexpected markup declaration');
      } else {
        flush();
        children.push(this.parseElement(depth + 1));
      }
    }
  }
}

/** Parses XML text into an element tree, or throws an `XmlError`. */
export function parseXml(text: string, limits: Partial<XmlLimits> = {}): XmlElement {
  const all: XmlLimits = { ...DEFAULT_XML_LIMITS, ...limits };
  if (text.length > all.maxChars) throw new XmlError(`The file is larger than ${all.maxChars} characters`, 1, 1);
  return new Parser(text, all).parseDocument();
}
