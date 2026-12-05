// SPDX-License-Identifier: GPL-3.0-or-later
// M9-5: MusicXML import: round trip of the fixtures, odd and hostile input, and the report.
import { describe, expect, it } from 'vitest';
import type { Score } from '../../src/core/model';
import { defaultPageSetup } from '../../src/core/pageSetup';
import { validateScore } from '../../src/core/validate';
import { exportMusicXml } from '../../src/io/musicxml/export';
import { musicXmlFileBytes } from '../../src/io/musicxml/files';
import { importMusicXml, importMusicXmlBytes, MusicXmlImportError } from '../../src/io/musicxml/import';
import { buildBreidenbachMeditationMm13to21 } from '../fixtures/breidenbachMeditationMm13to21';
import { buildBreidenbachMeditationMm148to153 } from '../fixtures/breidenbachMeditationMm148to153';
import { buildHoffstetterSerenadeMm0to8 } from '../fixtures/hoffstetterSerenadeMm0to8';
import { buildK545Mm1to7 } from '../fixtures/mozartK545Mm1to7';
import { buildSchubertD547Mm1to5 } from '../fixtures/schubertD547Mm1to5';

/** What must survive a round trip, by position and never by id. */
function signature(score: Score): unknown {
  return {
    meta: { ...score.meta, subtitle: score.meta.subtitle || undefined, arranger: score.meta.arranger || undefined },
    measures: score.measures.map((m) => {
      const { id: _id, ...rest } = m;
      void _id;
      const copy = { ...rest } as Record<string, unknown>;
      if (copy.endBarline === 'single') delete copy.endBarline;
      if (m.volta) copy.volta = { number: m.volta.number };
      return copy;
    }),
    groups: score.groups.map((g) => ({ name: g.name, bracket: g.bracket, barlineSpan: g.barlineSpan, parts: g.partIds.map((id) => score.parts.findIndex((p) => p.id === id)) })),
    pageSetup: score.pageSetup ?? defaultPageSetup(),
    parts: score.parts.map((p) => ({
      name: p.name,
      shortName: p.shortName,
      staves: p.staves.map((s) => {
        const index = new Map<string, number>();
        let n = 0;
        for (const m of score.measures) for (const v of s.measures[m.id]?.voices ?? []) for (const e of v.events) index.set(e.id, n++);
        return {
          clef: s.clef,
          clefChanges: (s.clefChanges ?? []).map((c) => ({ m: score.measures.findIndex((m) => m.id === c.measureId), tick: c.tick, clef: c.clef })),
          measures: score.measures.map((m) =>
            (s.measures[m.id]?.voices ?? []).map((v) => ({
              voiceIndex: v.voiceIndex,
              events: v.events.map((e) => {
                const { id: _i, ...rest } = e as unknown as Record<string, unknown>;
                void _i;
                return rest;
              }),
            }))
          ),
          slurs: (s.slurs ?? []).map((x) => [index.get(x.startEventId), index.get(x.endEventId), x.placement]),
          hairpins: (s.hairpins ?? []).map((x) => [x.type, index.get(x.startEventId), index.get(x.endEventId)]),
        };
      }),
    })),
  };
}

/** JSON with sorted keys, so that the order in which fields were added does not matter. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_k, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([x], [y]) => x.localeCompare(y))) : v
  );
}

const FIXTURES: Array<[string, () => Score]> = [
  ['K545', buildK545Mm1to7],
  ['D547', buildSchubertD547Mm1to5],
  ['Meditation 13-21', buildBreidenbachMeditationMm13to21],
  ['Meditation 148-153', buildBreidenbachMeditationMm148to153],
  ['Serenade', buildHoffstetterSerenadeMm0to8],
];

const wrap = (body: string, extra = ''): string =>
  `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Test</part-name></score-part></part-list>${extra}<part id="P1">${body}</part></score-partwise>`;
const ATTR = '<attributes><divisions>2</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>';
const note = (step: string, dur: number, type: string, extra = ''): string => `<note><pitch><step>${step}</step><octave>4</octave></pitch><duration>${dur}</duration><type>${type}</type>${extra}</note>`;

const refused = (text: string): boolean => {
  try {
    importMusicXml(text);
    return false;
  } catch (e) {
    return e instanceof MusicXmlImportError;
  }
};

describe('M9-5: MusicXML import', () => {
  it('XI1: every fixture survives export then import with the same notes, marks, measures, groups and page', () => {
    for (const [name, build] of FIXTURES) {
      const original = build();
      const { score, issues } = importMusicXml(exportMusicXml(original));
      const a = canonical(signature(score));
      const b = canonical(signature(original));
      let at = 0;
      while (at < a.length && a[at] === b[at]) at++;
      expect(a.slice(Math.max(0, at - 80), at + 80), name).toBe(b.slice(Math.max(0, at - 80), at + 80));
      expect(issues.filter((i) => i.code === 'invalid-result'), name).toHaveLength(0);
    }
  });

  it('XI2: an imported fixture passes the model validation', () => {
    for (const [, build] of FIXTURES) {
      const { score } = importMusicXml(exportMusicXml(build()));
      expect(validateScore(score).filter((p) => p.severity === 'error')).toHaveLength(0);
    }
  });

  it('XI3: a file that is not XML, not partwise or without parts is refused with a clear error', () => {
    expect(refused('hello')).toBe(true);
    expect(refused('<html/>')).toBe(true);
    expect(refused('<score-timewise/>')).toBe(true);
    expect(refused('<score-partwise><part-list/></score-partwise>')).toBe(true);
  });

  it('XI4: a DOCTYPE with an entity is never followed', () => {
    const hostile = '<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "boom">]><score-partwise><part-list/></score-partwise>';
    expect(refused(hostile)).toBe(true);
  });

  it('XI5: unsupported items are counted in the report and the music still arrives', () => {
    const body = `<measure number="1">${ATTR}<figured-bass><figure><figure-number>6</figure-number></figure></figured-bass><direction><direction-type><words>dolce</words></direction-type></direction>${note('C', 8, 'whole', '<notations><technical><heel/></technical></notations>')}</measure>`;
    const { score, issues } = importMusicXml(wrap(body));
    const codes = issues.map((i) => i.code);
    expect(codes).not.toContain('figured-bass'); // M14: the figures are kept on the note
    expect(score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events[0].figuredBass).toEqual({ figures: [{ number: 6 }] });
    expect(codes).not.toContain('text-expressions'); // M10: the word is kept as a text mark of the note
    expect(codes).toContain('technical-unsupported');
    expect(score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events).toHaveLength(1);
  });

  it('XI6: a short measure is padded with rests and a long one gets its real length', () => {
    const body = `<measure number="1">${ATTR}${note('C', 8, 'whole')}</measure><measure number="2">${note('C', 4, 'half')}</measure><measure number="3">${note('D', 12, 'whole', '<dot/>')}</measure>`;
    const { score, issues } = importMusicXml(wrap(body));
    const first = score.parts[0].staves[0].measures[score.measures[1].id].voices[0].events;
    expect(first.reduce((t, e) => t + e.duration, 0)).toBe(3840);
    expect(score.measures[2].actualTicks).toBe(5760);
    expect(issues.map((i) => i.code)).toContain('measure-overfull');
  });

  it('XI7: overlapping notes of one voice are dropped and reported', () => {
    const body = `<measure number="1">${ATTR}${note('C', 8, 'whole')}<backup><duration>4</duration></backup>${note('D', 4, 'half')}</measure>`;
    const { issues } = importMusicXml(wrap(body));
    expect(issues.map((i) => i.code)).toContain('overlapping-notes');
  });

  it('XI8: an odd duration becomes tied notes and is reported', () => {
    const body = `<measure number="1">${ATTR}${note('C', 5, 'quarter')}${note('D', 3, 'quarter')}</measure>`;
    const { score, issues } = importMusicXml(wrap(body));
    expect(issues.map((i) => i.code)).toContain('duration-tied');
    expect(validateScore(score).filter((p) => p.severity === 'error')).toHaveLength(0);
  });

  it('XI9: a score without a page layout still imports and has no page setup', () => {
    const { score } = importMusicXml(wrap(`<measure number="1">${ATTR}${note('C', 8, 'whole')}</measure>`));
    expect(score.pageSetup).toBeUndefined();
    expect(score.meta.title).toBe('Untitled Score');
  });

  it('XI10: a compressed .mxl and a plain .musicxml are both read by their content', async () => {
    const original = buildK545Mm1to7();
    const fromMxl = await importMusicXmlBytes(await musicXmlFileBytes(original, 'mxl'));
    const fromXml = await importMusicXmlBytes(await musicXmlFileBytes(original, 'musicxml'));
    expect(canonical(signature(fromMxl.score))).toBe(canonical(signature(original)));
    expect(canonical(signature(fromXml.score))).toBe(canonical(signature(original)));
  });

  it('XI11: a broken compressed file is refused with a clear error', async () => {
    let refusedIt = false;
    try {
      await importMusicXmlBytes(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]));
    } catch (e) {
      refusedIt = e instanceof MusicXmlImportError;
    }
    expect(refusedIt).toBe(true);
  });
});
