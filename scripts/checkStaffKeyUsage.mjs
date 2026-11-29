// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * scripts/checkStaffKeyUsage.mjs  (Milestone 9b, docs/design/transposing-instruments.md, T3)
 *
 * `MeasureDef.keySig` is the CONCERT key. A transposing staff shows and is entered in its own written key, so every
 * note-entry path must ask staffKeySig(score, staffId, measureId) (src/core/transposition.ts) instead of reading
 * `.keySig` directly. This check forbids `.keySig` property reads in the input paths listed below. A line that really
 * means the concert key (copying the key to a new measure, say) carries the marker `concert-key-ok` and a reason.
 */
import fs from 'fs';
import path from 'path';

const GUARDED = [
  'src/core/input.ts',
  'src/core/notationCommands.ts',
  'src/layout/pointerCursor.ts',
  'src/layout/cursor.ts',
  'src/ui/editor',
  'src/ui/scoreView',
].map((p) => path.normalize(p));
const KEY_RE = /\.keySig\b/;
const violations = [];

function guarded(rel) {
  return GUARDED.some((g) => rel === g || rel.startsWith(g + path.sep));
}

function scan(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.normalize(path.relative(process.cwd(), full));
    if (entry.isDirectory()) {
      scan(full);
      continue;
    }
    if (!/\.(ts|tsx)$/.test(entry.name) || !guarded(rel)) continue;
    fs.readFileSync(full, 'utf8')
      .split(/\r?\n/)
      .forEach((line, idx) => {
        const t = line.trim();
        if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return;
        if (KEY_RE.test(line) && !line.includes('concert-key-ok')) violations.push(`${rel}:${idx + 1}: ${t}`);
      });
  }
}

scan(path.resolve('src'));

if (violations.length > 0) {
  console.error("FAIL: '.keySig' (the concert key) read in a note-entry path. Use staffKeySig(score, staffId, measureId):");
  for (const v of violations) console.error('  ' + v);
  process.exit(1);
}
console.log('PASS: note-entry paths take the staff written key (no raw .keySig reads).');
