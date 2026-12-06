// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Koma data in ABC files (M15-4). ABC 2.1 has no microtone accidental (section 4.2 knows only ^ = _ ^^ __), so the koma
 * values travel in application directives (`%%milasi:koma ...`, section 11 of the standard; other programs ignore them).
 * The ABC notes themselves are written as the nearest semitone. See docs/design/m15-abc-koma.md.
 *
 *   %%milasi:koma 1 sign=folk tuning=aeu reminder=1   sign set, tuning and koma reminder of the score (all optional)
 *   %%milasi:koma key 3 B=-0.444444           key alters of measure 3 (1-based)
 *   %%milasi:koma note 1 12.0 B4 -0.444444    stream 1 (1-based), note 12 (0-based, notes only), pitch 0, name, alter
 */
import type { Score, ScoreEvent } from '../../core/model';
import { findStaff } from '../../core/staffLookup';
import type { Reporter } from '../musicxml/import';

const PREFIX = '%%milasi:koma';
const MAX_ENTRIES = 200000;
const isFractional = (a: number): boolean => Math.abs(a - Math.round(a)) > 1e-6;
const fmt = (a: number): string => a.toFixed(6);
const STEPS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];

/** One stream of the export: the staff and voice index it writes; the import has one voice 1 of staff 1 per part. */
export interface KomaStream {
  readonly events: ReadonlyArray<ScoreEvent>;
}

/** The comment and directive lines for the header, or an empty list when the score has no koma data. */
export function komaHeaderLines(score: Score, streams: readonly KomaStream[]): string[] {
  const notes: string[] = [];
  let rounded = 0;
  streams.forEach((s, si) => {
    let n = 0;
    for (const e of s.events) {
      if (e.kind !== 'note') continue;
      e.pitches.forEach((p, pi) => {
        if (isFractional(p.alter)) {
          notes.push(`${PREFIX} note ${si + 1} ${n}.${pi} ${p.step}${p.octave} ${fmt(p.alter)}`);
          rounded++;
        }
      });
      for (const g of e.graces ?? []) if (isFractional(g.pitch.alter)) rounded++;
      n++;
    }
  });
  const keys: string[] = [];
  score.measures.forEach((m, i) => {
    const entries = Object.entries(m.keyAlters ?? {}).filter(([, v]) => v !== undefined);
    if (entries.length > 0) keys.push(`${PREFIX} key ${i + 1} ${entries.map(([k, v]) => `${k}=${fmt(v as number)}`).join(' ')}`);
  });
  const sign = score.meta.signSet === 'folk' ? ' sign=folk' : '';
  const tuning = score.meta.tuning === 'aeu' ? ' tuning=aeu' : '';
  const reminder = score.meta.komaReminder === true ? ' reminder=1' : '';
  if (notes.length === 0 && keys.length === 0 && sign === '' && tuning === '' && reminder === '') return [];
  const out: string[] = [];
  if (rounded > 0) out.push(`% MiLaSi: ${rounded} koma note(s) are written as the nearest semitone because ABC has no koma signs; the exact values are in the %%milasi:koma lines.`);
  out.push(`${PREFIX} 1${sign}${tuning}${reminder}`, ...keys, ...notes);
  return out;
}

const mismatch = (rep: Reporter): void => rep.add('abc-koma-data-ignored');

/**
 * Reads the `%%milasi:koma` lines and puts the exact values into the imported score. All or nothing: when a note no
 * longer matches (the file was edited), nothing is applied and one report line says so. Never throws.
 */
export function applyKomaData(lines: readonly string[], score: Score, rep: Reporter): void {
  const data = lines.filter((l) => l.startsWith(`${PREFIX} `));
  if (data.length === 0) return;
  let signFolk = false;
  let tuningAeu = false;
  let reminder = false;
  const keys: Array<[number, Array<[string, number]>]> = [];
  const notes: Array<{ stream: number; note: number; pitch: number; name: string; alter: number }> = [];
  for (const line of data.slice(0, MAX_ENTRIES)) {
    const t = line.slice(PREFIX.length).trim().split(/\s+/);
    if (t[0] === '1') {
      signFolk = t.includes('sign=folk');
      tuningAeu = t.includes('tuning=aeu');
      reminder = t.includes('reminder=1');
    } else if (t[0] === 'key' && /^\d+$/.test(t[1] ?? '')) {
      const pairs: Array<[string, number]> = [];
      for (const kv of t.slice(2)) {
        const m = /^([A-G])=(-?\d+(?:\.\d+)?)$/.exec(kv);
        if (!m || Math.abs(Number(m[2])) > 2) return mismatch(rep);
        pairs.push([m[1], Number(m[2])]);
      }
      keys.push([Number(t[1]), pairs]);
    } else if (t[0] === 'note') {
      const pos = /^(\d+)\.(\d+)$/.exec(t[2] ?? '');
      const name = /^([A-G])(-?\d+)$/.exec(t[3] ?? '');
      const alter = Number(t[4]);
      if (!/^\d+$/.test(t[1] ?? '') || !pos || !name || !Number.isFinite(alter) || Math.abs(alter) > 2) return mismatch(rep);
      notes.push({ stream: Number(t[1]) - 1, note: Number(pos[1]), pitch: Number(pos[2]), name: t[3], alter });
    } else return mismatch(rep);
  }
  // find every note first; apply only when all of them match
  const events = score.parts.map((p) => score.measures.flatMap((m) => findStaff(score, p.staves.at(0)?.id)?.measures[m.id]?.voices[0]?.events ?? []).filter((e) => e.kind === 'note'));
  const targets = [];
  for (const n of notes) {
    const e = events[n.stream]?.[n.note];
    const p = e && e.kind === 'note' ? e.pitches[n.pitch] : undefined;
    if (!p || `${p.step}${p.octave}` !== n.name || p.alter !== Math.max(-2, Math.min(2, Math.round(n.alter)))) return mismatch(rep);
    targets.push({ p, alter: n.alter });
  }
  if (keys.some(([no]) => no < 1 || no > score.measures.length)) return mismatch(rep);
  for (const t of targets) t.p.alter = t.alter;
  for (const [no, pairs] of keys) score.measures[no - 1].keyAlters = Object.fromEntries(pairs.filter(([k]) => STEPS.includes(k)));
  if (signFolk) score.meta.signSet = 'folk';
  if (tuningAeu) score.meta.tuning = 'aeu';
  if (reminder) score.meta.komaReminder = true;
}
