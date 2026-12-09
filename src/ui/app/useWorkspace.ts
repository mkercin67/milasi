// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The workspace preferences (M31): focus mode (the toolbars hidden), the toolbar layout (classic, tabs, or tabs with a side panel for the notations) and the width of
 * the work area (wide or the printable width of an A4 line). The layout and the width are remembered in localStorage; focus
 * mode is not (a new visit starts with the tools). See docs/design/m31-workspace.md.
 */
import { useCallback, useState } from 'react';
import { pageGeometry, resolvePageSetup } from '../../core/pageSetup';
import type { Score } from '../../core/model';

export type ToolbarLayout = 'classic' | 'tabs' | 'panel';
export type WorkWidth = 'wide' | 'a4';
export type PanelSide = 'left' | 'right';

export const PANEL_WIDTH_MIN = 220;
export const PANEL_WIDTH_MAX = 560;
export const PANEL_WIDTH_PRESETS = { narrow: 260, medium: 330, wide: 420 } as const;

const TOOLBAR_LAYOUT_KEY = 'milasi_toolbar_layout';
const WORK_WIDTH_KEY = 'milasi_work_width';
const PANEL_WIDTH_KEY = 'milasi_panel_width';
const PANEL_SIDE_KEY = 'milasi_panel_side';

/** A stored or typed value as a toolbar layout; anything else is the classic one. */
export function parseToolbarLayout(raw: string | null | undefined): ToolbarLayout {
  return raw === 'tabs' || raw === 'panel' ? raw : 'classic';
}

/** A stored or typed value as a work width; anything else is the wide one. */
export function parseWorkWidth(raw: string | null | undefined): WorkWidth {
  return raw === 'a4' ? 'a4' : 'wide';
}

/** A stored or typed value as a panel side; anything else is the left one. */
export function parsePanelSide(raw: string | null | undefined): PanelSide {
  return raw === 'right' ? 'right' : 'left';
}

/** A stored or typed value as a panel width in pixels, kept between the smallest and the largest; anything else is the medium preset. */
export function parsePanelWidth(raw: string | number | null | undefined): number {
  const n = typeof raw === 'number' ? raw : raw ? Number.parseInt(raw, 10) : Number.NaN;
  if (!Number.isFinite(n)) return PANEL_WIDTH_PRESETS.medium;
  return Math.min(PANEL_WIDTH_MAX, Math.max(PANEL_WIDTH_MIN, Math.round(n)));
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
  panelWidth: number;
  setPanelWidth: (width: number) => void;
  panelSide: PanelSide;
  setPanelSide: (side: PanelSide) => void;
}

export function useWorkspace(): Workspace {
  const [focusMode, setFocusMode] = useState(false);
  const [toolbarLayout, setLayoutState] = useState<ToolbarLayout>(() => parseToolbarLayout(read(TOOLBAR_LAYOUT_KEY)));
  const [workWidth, setWidthState] = useState<WorkWidth>(() => parseWorkWidth(read(WORK_WIDTH_KEY)));
  const [panelWidth, setPanelWidthState] = useState<number>(() => parsePanelWidth(read(PANEL_WIDTH_KEY)));
  const [panelSide, setPanelSideState] = useState<PanelSide>(() => parsePanelSide(read(PANEL_SIDE_KEY)));
  const toggleFocusMode = useCallback(() => setFocusMode((on) => !on), []);
  const setToolbarLayout = useCallback((layout: ToolbarLayout) => {
    setLayoutState(layout);
    write(TOOLBAR_LAYOUT_KEY, layout);
  }, []);
  const setWorkWidth = useCallback((width: WorkWidth) => {
    setWidthState(width);
    write(WORK_WIDTH_KEY, width);
  }, []);
  const setPanelWidth = useCallback((width: number) => {
    const clamped = parsePanelWidth(width);
    setPanelWidthState(clamped);
    write(PANEL_WIDTH_KEY, String(clamped));
  }, []);
  const setPanelSide = useCallback((side: PanelSide) => {
    setPanelSideState(side);
    write(PANEL_SIDE_KEY, side);
  }, []);
  return { focusMode, toggleFocusMode, toolbarLayout, setToolbarLayout, workWidth, setWorkWidth, panelWidth, setPanelWidth, panelSide, setPanelSide };
}
