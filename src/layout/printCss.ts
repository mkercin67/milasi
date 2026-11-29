// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Print CSS (M8-2). Pure: the `@page` rule for a page setup, so the browser prints on the paper the score is set for.
 */
import { paperSizeMm } from '../core/pageSetup';
import type { PageSetup } from '../core/model';

/** `@page { size: 210mm 297mm; margin: 0; }` for the paper of `setup`, or undefined for an incomplete custom size. */
export function printPageRule(setup: PageSetup): string | undefined {
  const size = paperSizeMm(setup);
  if (!size) return undefined;
  return `@page { size: ${size.widthMm}mm ${size.heightMm}mm; margin: 0; }`;
}

/** The rules that hide the application and show only the print sheets while printing. */
export const PRINT_CHROME_CSS = [
  '.print-root { display: none; }',
  '@media print {',
  // index.html fixes html, body and #root to the window height with overflow hidden; on paper that would cut
  // everything after the first page.
  '  html, body { width: auto !important; height: auto !important; overflow: visible !important; }',
  '  body > *:not(.print-root) { display: none !important; }',
  '  .print-root { display: block; color: #000; background: #fff; }',
  '  .print-sheet { position: relative; overflow: hidden; break-after: page; page-break-after: always; }',
  '  .print-sheet:last-child { break-after: auto; page-break-after: auto; }',
  '}',
].join('\n');
