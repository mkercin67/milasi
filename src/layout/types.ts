// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Type definitions for ScoreForge layout structures.
 *
 * Coordinates are expressed in staff spaces where 1 unit equals the distance
 * between two adjacent staff lines. The Y axis points downward with Y = 0
 * representing the top line of the staff.
 */

import { Score } from '../core/model';

export type LayoutItemKind = 'glyph' | 'line' | 'text' | 'beam';

/** Uniform stem direction for notes, chords, and beam groups. */
export type StemDirection = 'up' | 'down';

/** A single positioned visual element. */
export interface LayoutItem {
  id: string;
  eventId?: string;
  /** Grace note parts (M7c-3b): the main note they belong to. They have no `eventId` on purpose. */
  graceOf?: string;
  kind: LayoutItemKind;
  x: number;
  y: number;
  glyph?: string;
  text?: string;
  textAnchor?: 'start' | 'middle' | 'end';
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string | number;
  fontStyle?: string;
  x2?: number;
  y2?: number;
  thickness?: number;
  /** Dash length of a 'line' item in staff spaces (octave lines, M20); the gap is the same length. Solid when absent. */
  dash?: number;
  width?: number;
  scale?: number;
  /** Size factor of a glyph as drawn by the renderers (1 = natural). Used by grace notes (M7c-3b). */
  glyphScale?: number;
  /** Extra vertical stretch of a glyph (1 = natural). Used by the grand-staff brace. */
  scaleY?: number;
  hidden?: boolean;
  /** Accidental printed only as a reminder (courtesy). The editor view draws it in a soft grey; exports keep it black. */
  courtesy?: boolean;
  /** Polygon vertices (clockwise in staff spaces) for 'beam' items. */
  points?: Array<{ x: number; y: number }>;
  /** Beam level: 1 = primary, 2 = 16th secondary/stub, 3 = 32nd tertiary/stub. */
  level?: number;
  /** Staff the item belongs to. Set only in multi-staff layouts (Milestone 7b). */
  staffId?: string;
  /**
   * Ensembles (M7c-6): the staff where a vertically spanning item (through barline, bracket, brace) ends.
   * It starts at `staffId`; skyline spacing moves both ends with their staves.
   */
  spanStaffId?: string;
  /** Beam group identifier attached to beam items (`data-beam-group`). */
  beamGroupId?: string;
  /** Ordered event IDs belonging to this beam item (`data-event-ids`). */
  eventIds?: string[];
  /** Zero-based system index if item is placed relative to a system staff. */
  systemIndex?: number;
  /** Optional notation subtype (e.g. dynamic type 'pp' or articulation type 'staccato'). */
  type?: string;
}

/** Positioned staff container within a system. */
export interface LayoutStaff {
  id: string;
  y: number;
  items: LayoutItem[];
}

/** A single horizontal system containing staves and barlines. */
export interface LayoutSystem {
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
  staves: LayoutStaff[];
  items: LayoutItem[];
  /** Measure definitions placed in this system, in order (M7d-2; used by pagination). */
  measureIds?: string[];
}

/** Complete layout output representing positioned elements ready for rendering. */
export interface LayoutResult {
  width: number;
  height: number;
  systems: LayoutSystem[];
  items: LayoutItem[];
  score?: Score;
  appliedOverrides?: Record<string, { dx: number; dy: number }>;
}

/** Options configuring layout dimensions and wrapping behavior. */
/** How the derived note-name line spells a pitch: solfège (Do Re Mi) or letters (C D E). */
export type NoteLabelStyle = 'solfege' | 'letter';

export interface LayoutOptions {
  /** Spelling of the note-name line when the score turns it on (default 'solfege'). */
  noteNameStyle?: NoteLabelStyle;
  /** Target system width in staff spaces before wrapping to next system. */
  width?: number;
  contentWidth?: number;
  /** Vertical distance in staff spaces between consecutive systems. */
  systemSpacing?: number;
  /** The most measures a system may hold (a system gets fewer when they do not fit); absent: as many as fit. */
  maxMeasuresPerSystem?: number;
  /**
   * How far a system may squeeze its measures to take one more: 0.85 lets the measures of a system together be 15
   * percent narrower than their natural width. 1 or absent: never squeeze (a system is only stretched to fill the line).
   */
  compressLimit?: number;
}
