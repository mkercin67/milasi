// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Printable keyboard sheet (M32): page 1 draws the keyboard for note entry and for the selection mode (what every key does,
 * plain and with Shift) and lists the Ctrl shortcuts; page 2 is a short how-to guide. It is built from the key table
 * (`shortcutGuide.ts`), so it cannot drift from the real shortcuts, and printed through a hidden frame (the browser's
 * print dialog also offers "save as PDF").
 */
import type { EditorMode } from './keymap';
import { actionLabelKey, chordText, entriesForMode, entriesOfKey, KEYBOARD_ROWS, keycapText } from './shortcutGuide';

type Translate = (key: string, params?: Record<string, string | number>) => string;

export const GUIDE_SECTIONS = 8;

const esc = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const CSS = `
@page { size: A4 landscape; margin: 9mm; }
* { box-sizing: border-box; }
body { margin: 0; font-family: system-ui, -apple-system, 'Segoe UI', Arial, sans-serif; color: #0f172a; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
h1 { margin: 0 0 1mm; font-size: 18pt; color: #0f766e; }
h2 { margin: 3mm 0 1.5mm; font-size: 11pt; color: #0f172a; border-bottom: 0.3mm solid #99f6e4; padding-bottom: 0.6mm; }
.sub { margin: 0 0 2mm; font-size: 8pt; color: #475569; }
.kb { display: flex; flex-direction: column; gap: 1mm; align-items: center; }
.row { display: flex; gap: 1mm; justify-content: center; }
.key { width: 19.6mm; height: 17.5mm; border: 0.25mm solid #94a3b8; border-radius: 1.6mm; padding: 0.9mm 1.1mm; overflow: hidden; background: #f8fafc; }
.key.on { background: #ccfbf1; border-color: #0f766e; }
.key.wide { width: 62mm; }
.cap { font-weight: 700; font-size: 9.5pt; line-height: 1; }
.lab { font-size: 6.3pt; line-height: 1.12; color: #0f172a; }
.sh { font-size: 6.3pt; line-height: 1.12; color: #1d4ed8; }
.cols { columns: 3; column-gap: 6mm; font-size: 8.5pt; line-height: 1.45; }
.cols div { break-inside: avoid; }
.legend { font-size: 7pt; color: #475569; margin: 1.5mm 0 0; }
.legend .a { display: inline-block; width: 3mm; height: 3mm; background: #ccfbf1; border: 0.2mm solid #0f766e; vertical-align: -0.5mm; }
.legend .b { color: #1d4ed8; }
.pg { break-before: page; }
.guide { columns: 3; column-gap: 7mm; }
.sec { break-inside: avoid; margin: 0 0 3.5mm; }
.sec h3 { margin: 0 0 1mm; font-size: 10pt; color: #0f766e; }
.sec ol { margin: 0; padding-left: 4.5mm; font-size: 9pt; line-height: 1.38; }
.foot { margin-top: 3mm; font-size: 7pt; color: #64748b; }
`;

function keyboardHtml(mode: EditorMode, t: Translate): string {
  const label = (action: string): string =>
    action.startsWith('nudge') ? `${t('shortcut.act.nudge')}` : t(`shortcut.act.${actionLabelKey(action)}`);
  const rows = KEYBOARD_ROWS.map((row) => {
    const keys = row
      .map((code) => {
        const plain = entriesOfKey(code, 'none', mode)[0];
        const shift = entriesOfKey(code, 'Shift', mode)[0];
        const on = plain !== undefined || shift !== undefined;
        return (
          `<div class="key${on ? ' on' : ''}${code === 'Space' ? ' wide' : ''}">` +
          `<div class="cap">${esc(keycapText(code))}</div>` +
          (plain ? `<div class="lab">${esc(label(plain.action))}</div>` : '') +
          (shift ? `<div class="sh">⇧ ${esc(label(shift.action))}</div>` : '') +
          `</div>`
        );
      })
      .join('');
    return `<div class="row">${keys}</div>`;
  }).join('');
  return `<h2>${esc(t(`mode.${mode}`))}</h2><div class="kb">${rows}</div>`;
}

function ctrlListHtml(t: Translate): string {
  const seen = new Set<string>();
  const items: string[] = [];
  for (const mode of ['select', 'input'] as EditorMode[]) {
    for (const e of entriesForMode(mode)) {
      if (!e.modifiers.includes('Ctrl')) continue;
      const text = `${chordText(e)} — ${t(`shortcut.act.${actionLabelKey(e.action)}`)}`;
      if (seen.has(text)) continue;
      seen.add(text);
      items.push(`<div>${esc(text)}</div>`);
    }
  }
  return `<h2>${esc(t('sheet.ctrlTitle'))}</h2><div class="cols">${items.join('')}</div>`;
}

function guideHtml(t: Translate): string {
  const sections: string[] = [];
  for (let i = 1; i <= GUIDE_SECTIONS; i += 1) {
    const steps = t(`guide.s${i}.steps`)
      .split('\n')
      .map((line) => `<li>${esc(line)}</li>`)
      .join('');
    sections.push(`<div class="sec"><h3>${esc(t(`guide.s${i}.title`))}</h3><ol>${steps}</ol></div>`);
  }
  return `<div class="pg"><h1>${esc(t('guide.title'))}</h1><p class="sub">${esc(t('guide.intro'))}</p><div class="guide">${sections.join('')}</div></div>`;
}

/** The whole printable document (HTML text). */
export function buildKeyboardSheetHtml(t: Translate, language: string): string {
  const legend = `<p class="legend"><span class="a"></span> ${esc(t('sheet.legendPlain'))} · <span class="b">⇧</span> ${esc(t('sheet.legendShift'))}</p>`;
  const page1 = `<h1>${esc(t('sheet.title'))}</h1><p class="sub">${esc(t('sheet.sub'))}</p>${keyboardHtml('input', t)}${legend}`;
  const page2 = `<div class="pg">${keyboardHtml('select', t)}${legend}${ctrlListHtml(t)}</div>`;
  return (
    `<!doctype html><html lang="${esc(language)}"><head><meta charset="utf-8"><title>${esc(t('sheet.title'))}</title><style>${CSS}</style></head><body>` +
    page1 +
    page2 +
    guideHtml(t) +
    `<div class="foot">MiLaSi · GPL-3.0-or-later</div></body></html>`
  );
}

/** Prints the sheet through a hidden frame (the print dialog also saves a PDF). */
export function printKeyboardSheet(t: Translate, language: string): void {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.setAttribute('data-testid', 'keyboard-sheet-frame');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  frame.onload = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    window.setTimeout(() => frame.remove(), 60000);
  };
  frame.srcdoc = buildKeyboardSheetHtml(t, language);
  document.body.appendChild(frame);
}
