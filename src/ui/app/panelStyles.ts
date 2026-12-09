// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The look of the buttons that the toolbar draws into the side panel (M31). The buttons come from the same components as in the flat
 * toolbar, so the panel gives them one common frame, one text size and wrapping rows with these rules instead of changing the components.
 */
const HOST = '[data-testid="notation-panel-host"]';
const NOTATIONS = `${HOST} [data-testid="panel-notations"]`;

export const NOTATION_PANEL_CSS = [
  // everything may wrap inside the narrow panel
  `${HOST} div { flex-wrap: wrap !important; max-width: 100%; min-width: 0; }`,
  `${NOTATIONS} { display: flex !important; }`,
  `${HOST} [data-testid="koma-toolbar"] { display: flex !important; flex-wrap: wrap !important; max-width: 100%; }`,
  `${HOST} [data-notation-group="koma"] { order: 10; }`,
  `${HOST} [data-notation-group] div[style*="width: 1px"] { display: none !important; }`,
  // the three sections of the note entry share one frame
  `${HOST} [data-panel-section="mode"] > [role="group"], ${HOST} [data-panel-section="duration"] > div:not(:first-child), ${HOST} [data-testid="toolbar-voice-selector"] { background-color: #f8fafc !important; border: 1px solid #e2e8f0 !important; border-radius: 8px !important; padding: 3px !important; }`,
  `${HOST} [data-panel-section="mode"] > [role="group"] { display: flex !important; flex-wrap: nowrap !important; width: 100%; box-sizing: border-box; }`,
  `${HOST} [data-mode-btn] { flex: 1; justify-content: center; padding: 0.35rem 0.3rem !important; font-size: 0.8125rem !important; }`,
  `${HOST} [data-panel-section="duration"] > div:not(:first-child) { flex-wrap: nowrap !important; width: 100%; box-sizing: border-box; justify-content: space-between; }`,
  `${HOST} [data-voice-btn] { padding: 0.3rem 0.5rem !important; font-size: 0.8125rem !important; }`,
  // the notation buttons: one readable size, folding group titles a little smaller
  `${NOTATIONS} button { font-size: 0.8125rem !important; }`,
  `${NOTATIONS} button[data-testid^="notation-group-"] { font-size: 0.78rem !important; }`,
  // the structure buttons: one weight and size
  `${HOST} [data-testid="panel-structure"] button { font-weight: 500 !important; font-size: 0.8125rem !important; }`,
  // the clear and note name buttons come first, in one row
  `${NOTATIONS} button[data-testid="btn-clear-notations"], ${NOTATIONS} button[data-testid="btn-clear-lyrics"], ${NOTATIONS} button[data-testid="btn-note-names"] { font-size: 0.75rem !important; padding: 0.15rem 0.35rem !important; white-space: nowrap; }`,
  `${NOTATIONS} button[data-testid="btn-clear-notations"] { order: -3; }`,
  `${NOTATIONS} button[data-testid="btn-clear-lyrics"] { order: -2; }`,
  `${NOTATIONS} button[data-testid="btn-note-names"] { order: -1; }`,
].join('\n');
