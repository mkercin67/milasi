// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The workspace preferences (M31): focus mode (the toolbars hidden), the toolbar layout (classic or tabs) and the width of
 * the work area (wide or the printable width of an A4 line). The layout and the width are remembered in localStorage; focus
 * mode is not (a new visit starts with the tools). See docs/design/m31-workspace.md.
 */
import { useCallback, useState } from 'react';
import { pageGeometry, resolvePageSetup } from '../../core/pageSetup';
import type { Score } from '../../core/model';

export type ToolbarLayout = 'classic' | 'tabs';
export type WorkWidth = 'wide' | 'a4';

const TOOLBAR_LAYOUT_KEY = 'milasi_toolbar_layout';
const WORK_WIDTH_KEY = 'milasi_work_width';

/** A stored or typed value as a toolbar layout; anything else is the classic one. */
export function parseToolbarLayout(raw: string | null | undefined): ToolbarLayout {
  return raw === 'tabs' ? 'tabs' : 'classic';
}

/** A stored or typed value as a work width; anything else is the wide one. */
export function parseWorkWidth(raw: string | null | undefined): WorkWidth {
  return raw === 'a4' ? 'a4' : 'wide';
}

/**
 * The most staff spaces a line of the work area may have: the printable width of the score's page (A4 with 15 mm margins and a
 * 7 mm staff gives about 103), or undefined for the wide work area and for a page with no usable size.
 */
export function workWidthSpaces(score: Score, width: WorkWidth): number | undefined {
  if (width !== 'a4') return undefined;
  const geometry = pageGeometry(resolvePageSetup(score));
  return geometry ? Math.max(25, Math.floor(geometry.printableWidthSp)) : undefined;
}

function read(key: string): string | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
  } catch {
    // storage unavailable or restricted: the choice lasts until the page is closed
  }
}

export interface Workspace {
  focusMode: boolean;
  toggleFocusMode: () => void;
  toolbarLayout: ToolbarLayout;
  setToolbarLayout: (layout: ToolbarLayout) => void;
  workWidth: WorkWidth;
  setWorkWidth: (width: WorkWidth) => void;
}

export function useWorkspace(): Workspace {
  const [focusMode, setFocusMode] = useState(false);
  const [toolbarLayout, setLayoutState] = useState<ToolbarLayout>(() => parseToolbarLayout(read(TOOLBAR_LAYOUT_KEY)));
  const [workWidth, setWidthState] = useState<WorkWidth>(() => parseWorkWidth(read(WORK_WIDTH_KEY)));
  const toggleFocusMode = useCallback(() => setFocusMode((on) => !on), []);
  const setToolbarLayout = useCallback((layout: ToolbarLayout) => {
    setLayoutState(layout);
    write(TOOLBAR_LAYOUT_KEY, layout);
  }, []);
  const setWorkWidth = useCallback((width: WorkWidth) => {
    setWidthState(width);
    write(WORK_WIDTH_KEY, width);
  }, []);
  return { focusMode, toggleFocusMode, toolbarLayout, setToolbarLayout, workWidth, setWorkWidth };
}
