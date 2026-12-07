// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Part extraction (M27): one part of an ensemble score as a score of its own, for a player's sheet. See docs/design/m27-part-extraction.md.
 * The result is a copy: the source score is never changed. All measures (and their tempo, rehearsal and navigation marks) stay;
 * the other parts, the groups that named them and the manual layout overrides of their notes go.
 */
import type { Id, Part, Score } from './model';
import { newId } from './factory';

/** Length of an id (UUID): the manual layout overrides are keyed by an event id, sometimes with a suffix such as `-dynamic`. */
const ID_LENGTH = 36;

/** The score of one part, or null when the score has no part with this id. */
export function extractPart(score: Score, partId: Id): Score | null {
  const part = score.parts.find((p) => p.id === partId);
  if (!part) return null;
  const out = structuredClone(score);
  out.id = newId();
  out.parts = out.parts.filter((p) => p.id === partId);
  out.groups = [];
  out.meta.title = out.meta.title ? `${out.meta.title} – ${part.name}` : part.name;
  // keep the overrides of the notes of this part only
  const ids = new Set<string>();
  for (const st of out.parts.flatMap((p) => p.staves)) {
    ids.add(st.id);
    for (const sm of Object.values(st.measures)) for (const v of sm.voices) for (const ev of v.events) ids.add(ev.id);
  }
  for (const key of Object.keys(out.overrides ?? {})) {
    if (!ids.has(key) && !ids.has(key.slice(0, ID_LENGTH))) delete out.overrides[key];
  }
  return out;
}

/** A file name for the extracted part: `<title>-<part>.sfscore`, without characters a file system dislikes. */
export function partFileName(score: Score, part: Pick<Part, 'name'>): string {
  const clean = (s: string): string => s.replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '');
  const base = [clean(score.meta.title), clean(part.name)].filter((x) => x.length > 0).join('-');
  return `${base || 'part'}.sfscore`;
}
