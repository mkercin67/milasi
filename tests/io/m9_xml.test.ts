// SPDX-License-Identifier: GPL-3.0-or-later
// M9-1: the XML writer and parser.
import { describe, expect, it } from 'vitest';
import { el, findChild, findChildren, leaf, parseXml, textContent, writeXml, XmlError } from '../../src/io/xml/xml';

const MUSICXML_HEAD = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<!-- made by a test -->
<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Flute</part-name></score-part></part-list></score-partwise>`;

const fails = (text: string, limits = {}): XmlError => {
  try {
    parseXml(text, limits);
  } catch (e) {
    expect(e).toBeInstanceOf(XmlError);
    return e as XmlError;
  }
  throw new Error('expected a parse error');
};

describe('M9-1: XML writer and parser', () => {
  it('XM1: write then parse gives the same tree, with nesting, attributes and empty elements', () => {
    const tree = el(
      'score-partwise',
      { version: '4.0' },
      el('part', { id: 'P1' }, el('measure', { number: 1 }, el('note', {}, leaf('step', 'C'), leaf('octave', 4), el('rest')))),
      leaf('words', 'dolce')
    );
    const text = writeXml(tree);
    expect(text.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<score-partwise version="4.0">')).toBe(true);
    expect(text).toContain('<step>C</step>');
    expect(text).toContain('<rest/>');
    expect(parseXml(text)).toEqual({
      ...tree,
      children: tree.children,
    });
  });

  it('XM2: text and attribute values are escaped on write and come back unchanged', () => {
    const hostile = `a & b < c > d "q" 'a' <script>`;
    const text = writeXml(el('x', { title: hostile, tabbed: 'a\tb\nc' }, hostile));
    expect(text).not.toContain('<script>');
    expect(text).toContain('&lt;script&gt;');
    const back = parseXml(text);
    expect(back.attrs.title).toBe(hostile);
    expect(back.attrs.tabbed).toBe('a\tb\nc');
    expect(textContent(back)).toBe(hostile);
  });

  it('XM3: a MusicXML header with declaration, DOCTYPE and comment is read without being followed', () => {
    const root = parseXml('﻿' + MUSICXML_HEAD);
    expect(root.name).toBe('score-partwise');
    expect(root.attrs.version).toBe('4.0');
    const name = findChild(findChild(findChild(root, 'part-list') as never, 'score-part') as never, 'part-name');
    expect(textContent(name as never)).toBe('Flute');
    expect(findChildren(root, 'part-list')).toHaveLength(1);
  });

  it('XM4: predefined entities, numeric references and CDATA are decoded; whitespace between elements is dropped', () => {
    const root = parseXml('<a x="&lt;&#65;&#x42;&gt;">\n  <b>&amp;&quot;&apos;</b>\n  <c><![CDATA[<raw> & text]]></c>\n</a>');
    expect(root.attrs.x).toBe('<AB>');
    expect(root.children).toHaveLength(2);
    expect(textContent(findChild(root, 'b') as never)).toBe(`&"'`);
    expect(textContent(findChild(root, 'c') as never)).toBe('<raw> & text');
  });

  it('XM5: entity declarations, undefined entities and illegal character references are refused', () => {
    expect(fails('<!DOCTYPE a [<!ENTITY x "boom">]><a>&x;</a>').message).toContain('internal DTD subset');
    const bomb = '<!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;&lol;&lol;">]><lolz>&lol2;</lolz>';
    expect(fails(bomb).message).toContain('internal DTD subset');
    expect(fails('<a>&nbsp;</a>').message).toContain('Unknown entity');
    expect(fails('<a>&#0;</a>').message).toContain('not a legal XML character');
    expect(fails('<a>&#xD800;</a>').message).toContain('not a legal XML character');
    expect(fails('<a>fish & chips</a>').message).toContain('valid entity');
  });

  it('XM6: limits: depth, size, elements and attributes', () => {
    expect(fails('<a>'.repeat(40) + '</a>'.repeat(40), { maxDepth: 30 }).message).toContain('nested deeper');
    expect(fails('<a>' + 'x'.repeat(100) + '</a>', { maxChars: 50 }).message).toContain('larger than');
    expect(fails('<a>' + '<b/>'.repeat(50) + '</a>', { maxElements: 20 }).message).toContain('More than 20 elements');
    const many = Array.from({ length: 10 }, (_, i) => `k${i}="1"`).join(' ');
    expect(fails(`<a ${many}/>`, { maxAttributes: 5 }).message).toContain('attributes');
    expect(parseXml('<a>' + '<b>'.repeat(100) + '</b>'.repeat(100) + '</a>').name).toBe('a');
  });

  it('XM7: broken documents give an XmlError with the position', () => {
    const e = fails('<a>\n  <b>\n  </c>\n</a>');
    expect(e.message).toContain('does not match');
    expect(e.line).toBe(3);
    expect(fails('<a><b></a>').message).toContain('does not match');
    expect(fails('<a>').message).toContain('never closed');
    expect(fails('<a x="1" x="2"/>').message).toContain('Duplicate attribute');
    expect(fails('<a x=1/>').message).toContain('quoted');
    expect(fails('<a x="<"/>').message).toContain('not allowed in an attribute');
    expect(fails('<a/><b/>').message).toContain('after the root');
    expect(fails('just text').message).toContain('root element');
    expect(fails('<a><!-- open').message).toContain('Unterminated comment');
  });

  it('XM8: the writer refuses invalid names and drops characters XML cannot carry', () => {
    expect(() => writeXml(el('a b'))).toThrow('Invalid XML element name');
    expect(() => writeXml(el('a', { 'x"y': '1' }))).toThrow('Invalid XML attribute name');
    expect(() => writeXml(el('a><script'))).toThrow('Invalid XML element name');
    const text = writeXml(el('a', {}, 'x\u0000y\u0008z\u{1F3B5}'));
    expect(text).toContain('<a>xyz\u{1F3B5}</a>');
    expect(textContent(parseXml(text))).toBe('xyz\u{1F3B5}');
  });

  it('XM9: a flat, unindented write has no layout whitespace; a large tree round-trips fast', () => {
    expect(writeXml(el('a', {}, el('b'), el('c', {}, 'x')), { declaration: false, indent: '' })).toBe('<a><b/><c>x</c></a>');
    const notes = Array.from({ length: 20000 }, (_, i) => el('note', { n: i }, leaf('step', 'C'), leaf('octave', 4)));
    const big = el('m', {}, ...notes);
    const t0 = performance.now();
    const text = writeXml(big);
    const back = parseXml(text);
    const ms = performance.now() - t0;
    console.log(`[PERF] xml write+parse of 20000 notes: ${ms.toFixed(1)} ms`);
    expect(back.children).toHaveLength(20000);
    expect(ms).toBeLessThan(3000);
  });
});
