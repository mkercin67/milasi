// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Sound file gate (M13-0, docs/CORPUS_POLICY.md section 5): the only sound bank file allowed in the repository is
 * public/soundfonts/MuseScore_General.sf3 with the recorded SHA-256, and its licence file must stand beside it.
 * Any other .sf2, .sf3, .sfark or .dls file anywhere (outside node_modules, dist and .git) is an error.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const ROOT = process.cwd();
const ALLOWED = 'public/soundfonts/MuseScore_General.sf3';
const SHA256 = '5b85b6c2c61d10b2b91cddd41efcce7b25cd31c8271d511c73afafbef20b6fa3';
const LICENCE = 'public/soundfonts/MuseScore_General_License.md';
const EXT = /\.(sf2|sf3|sfark|dls)$/i;
const SKIP = new Set(['node_modules', 'dist', '.git', 'tests/private']);

const found = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const rel = relative(ROOT, full).split(sep).join('/');
    if (SKIP.has(name) || SKIP.has(rel)) continue;
    const st = statSync(full);
    if (st.isDirectory()) walk(full);
    else if (EXT.test(name)) found.push(rel);
  }
}
walk(ROOT);

const errors = [];
for (const rel of found) {
  if (rel !== ALLOWED) errors.push(`Sound file not allowed in the repository: ${rel}`);
}
if (found.includes(ALLOWED)) {
  const hash = createHash('sha256').update(readFileSync(join(ROOT, ALLOWED))).digest('hex');
  if (hash !== SHA256) errors.push(`${ALLOWED} does not have the verified SHA-256 (got ${hash}); verify the licence of the new file first and update THIRD_PARTY.md and this script`);
  if (!existsSync(join(ROOT, LICENCE))) errors.push(`${LICENCE} must stand beside the sound file (the MIT licence requires the notice to travel with it)`);
}

if (errors.length > 0) {
  for (const e of errors) console.error(`FAILED: ${e}`);
  process.exit(1);
}
console.log(`✓ Sound files: ${found.length === 0 ? 'none' : found.join(', ')} (allowed: ${ALLOWED}).`);
