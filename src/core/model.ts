// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Core data model for ScoreForge.
 *
 * All types represent plain serializable data structures with no functions,
 * classes, or hidden internal state. Coordinates in overrides are expressed
 * in staff spaces, and time is measured in integer ticks.
 */

/** Unique identifier type (UUID string). */
export type Id = string;

/** A bracketed grouping of staves in multi-staff / orchestral layouts (Milestone 7). */
export interface StaffGroup {
  id: Id;
  name?: string;
  partIds: Id[]; // Parts enclosed by this group
  bracket: 'none' | 'brace' | 'bracket'; // 'brace' = piano curly brace; 'bracket' = orchestral square bracket
  barlineSpan: 'through' | 'individual' | 'mensurstrich';
}

/** Root score container. */
/** How eighth-note runs are beamed (M7b-7): per beat (default) or across the half bar in 4/4. */
export type BeamGroupingMode = 'beat' | 'half-bar';

export interface Score {
  schemaVersion: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  id: Id;
  meta: {
    title: string;
    composer: string;
    subtitle?: string;
    arranger?: string;
    /** Sounding value of the plain sharp and flat (M15-8); absent = equal temperament. */
    tuning?: 'aeu';
    /** Turkish folk music sign set (M15-7): koma values are drawn as an ordinary sharp or flat with a digit above. */
    signSet?: 'folk';
    /** Draw a koma sign again on a later note of the same pitch in a bar (M17); drawing only. */
    komaReminder?: true;
  };
  parts: Part[];
  measures: MeasureDef[];
  groups: StaffGroup[];
  overrides: Record<Id, Override>;
  /** Paper, margins and staff size for the paged view and print (M7d). Absent = A4 portrait defaults. */
  pageSetup?: PageSetup;
  /** Score-wide engraving settings (optional; absent = defaults). */
  layoutSettings?: {
    beamGrouping?: BeamGroupingMode;
    /** Show a derived note-name line (Do Re Mi or C D E) under each note. Absent = off. */
    showNoteNames?: boolean;
    /** Draw a run of empty measures as one multi-measure rest (M19). Absent = off. Drawing only. */
    multiMeasureRests?: true;
    /** Horizontal room of the notes (M26): 'tight' or 'wide'. Absent = normal. Drawing only. */
    noteSpacing?: NoteSpacing;
    /** Typeface of the texts in the score (M26): 'sans' for a sans-serif face. Absent = serif. Drawing only. */
    textFont?: TextFont;
  };
}

/** Horizontal room of the notes (M26): 'tight' is 15 % less, 'wide' 25 % more than normal. */
export type NoteSpacing = 'tight' | 'wide';
export const NOTE_SPACINGS: readonly NoteSpacing[] = ['tight', 'wide'];
/** Typeface of the texts (M26). */
export type TextFont = 'sans';
export const TEXT_FONTS: readonly TextFont[] = ['sans'];

/** Paper sizes the page setup can name; 'custom' needs widthMm and heightMm (M7d). */
export type PaperSize = 'A4' | 'A5' | 'Letter' | 'custom';

/** Page setup stored in the score (M7d). Pages themselves are derived, never stored. */
export interface PageSetup {
  paper: PaperSize;
  orientation: 'portrait' | 'landscape';
  /** Only for paper 'custom', in portrait orientation. */
  widthMm?: number;
  heightMm?: number;
  marginsMm: { top: number; bottom: number; left: number; right: number };
  /** Height of a five-line staff in millimetres (one staff space is a quarter of it). */
  staffHeightMm: number;
}

/** Supported barline types for measure endings. */
export type BarlineType = 'single' | 'double' | 'final';

/** Volta (1st and 2nd ending) specification (Milestone 6d). */
export interface VoltaDef {
  number: 1 | 2;
  openRight?: boolean;
}

/** How a time signature is drawn: digits (default), the common-time sign C (4/4) or the cut-time sign (2/2). */
export type TimeSigDisplay = 'numeric' | 'common' | 'cut';

/** Global measure definition shared by all staves across parts. */
export interface MeasureDef {
  id: Id;
  timeSig: {
    num: number;
    den: number;
  };
  /** Display style of the time signature; absent = numeric. 'common' needs 4/4, 'cut' needs 2/2. */
  timeSigDisplay?: TimeSigDisplay;
  keySig: number; // -7..7 on circle of fifths (0 = C major / A minor)
  /**
   * A key signature that is not on the circle of fifths, such as a makam signature with koma signs (M15-5): the
   * alteration in semitones of each letter that has one. When present it replaces `keySig` for the signs, the notes
   * entered and the accidentals of the bar; absent, `keySig` decides (every file made before M15-5).
   */
  keyAlters?: Partial<Record<PitchStep, number>>;
  tempo?: {
    bpm: number;
    beatUnit: number;
    tempoText?: string;
    /** When true and tempoText is set, only the text is drawn (no metronome mark). BPM still drives playback. */
    hideMetronome?: boolean;
  };
  /** Rehearsal mark (a letter or a section name) drawn in a box above the top staff at the start of this measure (M10). */
  rehearsal?: string;
  actualTicks?: number; // Optional custom duration in ticks (e.g. pickup/anacrusis measures)
  endBarline?: BarlineType;
  repeatStart?: boolean;
  repeatEnd?: boolean;
  volta?: VoltaDef;
  /** Segno, coda, Fine, To Coda and D.C. / D.S. jumps of this measure (M23). */
  navigation?: Navigation;
  /** Layout only, never saved: this measure stands for that many empty measures drawn as one multi-measure rest (M19). */
  multiRestCount?: number;
  /** A new system must start with this measure (M7d). A break only ever shortens a system. */
  systemBreakBefore?: boolean;
  /** A new page must start with this measure (M7d). Only the paged view and print use it. */
  pageBreakBefore?: boolean;
}

/** The jump written at the end of a measure (M23): back to the start (D.C.) or to the segno (D.S.), optionally to the Fine or the coda. */
export type JumpType = 'dc' | 'dcAlFine' | 'dcAlCoda' | 'ds' | 'dsAlFine' | 'dsAlCoda';
export const JUMP_TYPES: readonly JumpType[] = ['dc', 'dcAlFine', 'dcAlCoda', 'ds', 'dsAlFine', 'dsAlCoda'];
/** Navigation marks of one measure (M23). Segno and coda signs stand at its start, Fine, To Coda and the jump at its end. */
export interface Navigation {
  segno?: true;
  coda?: true;
  fine?: true;
  toCoda?: true;
  jump?: JumpType;
}

/** Supported clef sign symbols. */
/** G, F and C clefs; 'P' is the percussion clef (M24): line 2 a five-line staff, line 1 a one-line staff. Pitch maths as the treble clef. */
export type ClefSign = 'G' | 'F' | 'C' | 'P';

/** Clef specification. */
export interface Clef {
  sign: ClefSign;
  /** Staff line of the clef sign, 1 = bottom .. 5 = top: 2 for the G clef (treble), 4 for the F clef (bass), 3 for the alto clef. */
  line: number;
  /** Octave clef (M7c-4): -1 = "8vb" (written note sounds an octave lower), +1 = "8va"; only on G and F clefs. */
  octaveShift?: -1 | 1;
}

/** A single instrument or musical part consisting of one or more staves. */
/**
 * How a part sounds against how it is written (the MusicXML meaning of `<transpose>`: written to sounding).
 * B-flat clarinet: diatonic -1, chromatic -2. Absent on a Part = concert pitch.
 */
export interface Transposition {
  diatonic: number;
  chromatic: number;
  octaveChange?: number;
}

export interface Part {
  id: Id;
  name: string;
  staves: Staff[];
  instrument: string;
  midiChannel: number; // 0..15 (mandatory in Schema v7)
  shortName: string; // e.g. "Vln.", "Pno." (mandatory in Schema v7)
  /** Notes are stored as written; this is the interval to the sounding pitch (absent: concert pitch). */
  transposition?: Transposition;
  /** General MIDI program (0..127) the part sounds with; absent: chosen from the instrument and the name (M13-3b). */
  sound?: number;
  /** Stereo position, -1 (left) to 1 (right); absent or 0: centre (M13-3c). */
  pan?: number;
  /**
   * A single-sound percussion part (M15-9): the General MIDI percussion key (0..127) every note plays on the percussion
   * channel; the notes are ordinary notes whose pitch is only the staff position. Absent: a normal pitched part.
   */
  drumKey?: number;
}

/** A musical slur connecting two events in the same staff. */
export interface Slur {
  id: Id;
  startEventId: Id;
  endEventId: Id;
  placement?: 'above' | 'below';
}

/** A crescendo or diminuendo hairpin spanning from one event to a later one in the same staff (M7c-2c). */
export type HairpinType = 'crescendo' | 'diminuendo';
export interface Hairpin {
  id: Id;
  type: HairpinType;
  startEventId: Id;
  endEventId: Id;
}

/**
 * An octave line over a range of events of one staff (M20): 8va / 15ma are written an octave (two) lower than they sound,
 * 8vb / 15mb higher. The notes keep their sounding pitch; only the drawing is shifted (see `src/core/ottava.ts`).
 */
export type OttavaType = '8va' | '8vb' | '15ma' | '15mb';
export const OTTAVA_TYPES: readonly OttavaType[] = ['8va', '8vb', '15ma', '15mb'];
export interface Ottava {
  id: Id;
  type: OttavaType;
  startEventId: Id;
  endEventId: Id;
}

/** How a piano pedal is drawn (M14): "Ped." and the up sign, or a line with a hook. */
export type PedalStyle = 'text' | 'line';
export const PEDAL_STYLES: readonly PedalStyle[] = ['text', 'line'];
/**
 * A piano pedal (M14): down at the start of its first event, up at the end of its last event, both in the same staff
 * (the start may be the end). Drawn under the staff; sounding notes ring on until it comes up.
 */
export interface Pedal {
  id: Id;
  startEventId: Id;
  endEventId: Id;
  /** Absent: 'text'. */
  style?: PedalStyle;
}

/** Allowed dynamic markings (Milestone 6b). */
export type DynamicType = 'pp' | 'p' | 'mp' | 'mf' | 'f' | 'ff' | 'sfz' | 'fp';
export const ALLOWED_DYNAMICS: ReadonlySet<string> = new Set([
  'pp', 'p', 'mp', 'mf', 'f', 'ff', 'sfz', 'fp',
]);

/** Allowed articulation markings (Milestone 6b). */
export type ArticulationType = 'staccato' | 'tenuto' | 'accent' | 'marcato';
export const ALLOWED_ARTICULATIONS: ReadonlySet<string> = new Set([
  'staccato', 'tenuto', 'accent', 'marcato',
]);

/** A single staff belonging to a part. */
/** A clef change inside a staff (M7c-5): from `tick` of the measure onwards, `clef` holds for all voices of the staff. */
export interface ClefChange {
  measureId: Id;
  /** Offset in the measure in ticks, 0 <= tick < measure length. */
  tick: number;
  clef: Clef;
}

export interface Staff {
  id: Id;
  /** Clef at the very start of the staff; later changes are in `clefChanges`. */
  clef: Clef;
  /** Clef changes, sorted by measure order, then tick (M7c-5). Absent = no change. */
  clefChanges?: ClefChange[];
  measures: Record<Id, StaffMeasure>; // Keyed by MeasureDef.id
  slurs?: Slur[];
  hairpins?: Hairpin[];
  /** Octave lines of this staff (M20). */
  ottavas?: Ottava[];
  /** Trill extension lines of this staff (M22). */
  trillLines?: TrillLine[];
  /** Piano pedals of this staff (M14), drawn under it. */
  pedals?: Pedal[];
}

/** Staff contents within a specific measure, containing one or more voices. */
export interface StaffMeasure {
  voices: Voice[];
}

/** A voice channel within a measure holding a sequential list of score events. */
export interface Voice {
  id: Id;
  voiceIndex: 1 | 2 | 3 | 4; // 1-based index (1..4)
  events: ScoreEvent[];
}

/** Discriminated union of score events. */
export type ScoreEvent = NoteEvent | RestEvent;

/** Supported fundamental duration types. */
export type BaseDurationType = 'whole' | 'half' | 'quarter' | 'eighth' | '16th' | '32nd';

/** Fermata placement relative to the event. */
export type FermataPlacement = 'above' | 'below';

/** Ornament signs (M7c-3): trill, mordent (lower), inverted mordent (upper, short trill), turn. Ignored by playback. */
export type OrnamentType = 'trill' | 'mordent' | 'invertedMordent' | 'turn';

/** Arpeggio sign left of a chord (M22): plain wavy line, or with an arrow up or down. Playback rolls the chord. */
export type ArpeggioType = 'roll' | 'up' | 'down';
export const ARPEGGIO_TYPES: readonly ArpeggioType[] = ['roll', 'up', 'down'];
/** Glissando line from a note to the next note of its voice (M22): straight or wavy. Ignored by playback. */
export type GlissandoType = 'straight' | 'wavy';
export const GLISSANDO_TYPES: readonly GlissandoType[] = ['straight', 'wavy'];
/** A wavy extension of a trill over a range of events of one staff (M22); the trill sign sits on its first event. */
export interface TrillLine {
  id: Id;
  startEventId: Id;
  endEventId: Id;
}

/** Kind of a grace note (M7c-3b): slashed acciaccatura or plain appoggiatura. */
export type GraceKind = 'acciaccatura' | 'appoggiatura';

/** Durations allowed for grace notes. */
export type GraceBaseType = 'eighth' | '16th' | '32nd';

/** Maximum number of grace notes before one main note. */
export const MAX_GRACE_NOTES = 4;

/** Most lyric verses a note can carry (M7c-7). */
export const MAX_LYRIC_VERSES = 8;

/** True for a verse number from 1 to MAX_LYRIC_VERSES. */
export function isValidLyricVerse(verse: unknown): verse is number {
  return typeof verse === 'number' && Number.isInteger(verse) && verse >= 1 && verse <= MAX_LYRIC_VERSES;
}

/**
 * A grace note (M7c-3b). It belongs to the main note that follows it and has no duration in the bar,
 * so measure sums, tuplets and cursors are not affected. Identified by its index in `NoteEvent.graces`.
 */
export interface GraceNote {
  kind: GraceKind;
  pitch: Pitch;
  baseType: GraceBaseType;
}

/** Mark drawn after an event: breath mark (comma) or caesura. */
export type PhraseMark = 'breath' | 'caesura';

/** How a text mark is set: italic expression (dolce), italic technique (pizz., arco) or upright plain text (M10). */
export type TextMarkStyle = 'expression' | 'technique' | 'plain';

/** A text above or below the staff, tied to a note or rest (M10); ignored by playback. */
export interface TextMark {
  text: string;
  style: TextMarkStyle;
  placement: 'above' | 'below';
}

export const TEXT_MARK_STYLES: readonly TextMarkStyle[] = ['expression', 'technique', 'plain'];
export const MAX_TEXT_MARKS = 4;
export const MAX_TEXT_MARK_LENGTH = 64;
export const MAX_REHEARSAL_LENGTH = 24;

/** The kinds of chord a symbol can name (M12). Anything else is kept as text. */
export type ChordKind =
  | 'major'
  | 'minor'
  | 'dominant7'
  | 'major7'
  | 'minor7'
  | 'diminished'
  | 'diminished7'
  | 'half-diminished'
  | 'augmented'
  | 'sus4'
  | 'sus2'
  | 'major6'
  | 'minor6'
  | 'dominant9'
  | 'power';

export const CHORD_KINDS: readonly ChordKind[] = [
  'major',
  'minor',
  'dominant7',
  'major7',
  'minor7',
  'diminished',
  'diminished7',
  'half-diminished',
  'augmented',
  'sus4',
  'sus2',
  'major6',
  'minor6',
  'dominant9',
  'power',
];

/** The root or the bass of a chord symbol: a letter and a whole-semitone alteration (-2 to 2). */
export interface ChordRoot {
  step: PitchStep;
  alter: number;
}

/**
 * A chord symbol above a note or rest (M12): root, kind and optional bass, or the text form for what is not understood
 * ("C7(b9)", "N.C."). Ignored by playback.
 */
export type ChordSymbol = { root: ChordRoot; kind: ChordKind; bass?: ChordRoot } | { text: string };

export const MAX_CHORD_TEXT_LENGTH = 24;

/** A finger number on a pitch (M12): 0 (open string or hole) to 5. */
export type Finger = 0 | 1 | 2 | 3 | 4 | 5;
export const FINGERS: readonly Finger[] = [0, 1, 2, 3, 4, 5];

/** Bow direction sign on a note (M10). */
export type BowingType = 'down' | 'up';

/** One figure of figured bass (M14): a number, an accidental, or both, with an optional plus or slash. */
export type FigureAccidental = 'sharp' | 'flat' | 'natural' | 'double-sharp' | 'double-flat';
export const FIGURE_ACCIDENTALS: readonly FigureAccidental[] = ['sharp', 'flat', 'natural', 'double-sharp', 'double-flat'];
export type FigureModifier = 'plus' | 'slash';
export const FIGURE_MODIFIERS: readonly FigureModifier[] = ['plus', 'slash'];
export interface Figure {
  /** 1 to MAX_FIGURE_NUMBER. */
  number?: number;
  accidental?: FigureAccidental;
  modifier?: FigureModifier;
}
export const MAX_FIGURE_NUMBER = 15;
export const MAX_FIGURES = 4;
/** Figured bass under an event (M14): one to MAX_FIGURES figures, top to bottom; ignored by playback. */
export interface FiguredBass {
  figures: Figure[];
}

/** Base attributes shared by notes and rests. */
export interface BaseEvent {
  id: Id;
  /** Text marks on this event (M10), at most MAX_TEXT_MARKS; drawn in the given order. */
  texts?: TextMark[];
  /** Chord symbol above this event (M12); ignored by playback. */
  chordSymbol?: ChordSymbol;
  /** Figured bass under this event (M14); ignored by playback. */
  figuredBass?: FiguredBass;
  /** Fermata on this event (M7c-2); drawn above or below, ignored by playback. */
  fermata?: FermataPlacement;
  /** Breath mark or caesura drawn after this event (M7c-2); ignored by playback. */
  phraseMark?: PhraseMark;
  duration: number; // Duration in ticks, scaled by dots and tuplets
  baseType: BaseDurationType;
  dots: number;
  tuplet?: {
    actual: number; // Number of notes played in the time of 'normal'
    normal: number; // Number of notes normally occupying this duration
  };
  /** First event of a tuplet group (M21b). Groups without it (imported files) are found by their summed lengths. */
  tupletStart?: true;
}

/** Syllable specification for lyrics (Milestone 6d). */
export interface LyricSyllable {
  verse: number;
  text: string;
}

/** Note event (single pitch or multi-pitch chord). */
export interface NoteEvent extends BaseEvent {
  kind: 'note';
  pitches: Pitch[];
  tiedToNext?: boolean;
  articulations: string[]; // e.g. 'staccato', 'accent', 'tenuto'
  dynamic?: string; // e.g. 'p', 'mf', 'f'
  lyrics?: LyricSyllable[]; // Syllables by verse (Milestone 6d)
  /** Ornament sign drawn above this note (M7c-3); ignored by playback. */
  ornament?: OrnamentType;
  /** Arpeggio sign left of this chord (M22); needs two or more pitches. */
  arpeggio?: ArpeggioType;
  /** Glissando line to the next note of the voice (M22). */
  glissando?: GlissandoType;
  /** Down-bow or up-bow sign on this note (M10); ignored by playback. */
  bowing?: BowingType;
  /** Grace notes played before this note (M7c-3b), in written order; at most MAX_GRACE_NOTES. */
  graces?: GraceNote[];
  /** Print the accidental of every pitch even when the key and the bar do not require it (courtesy / cautionary accidental). */
  showAccidental?: boolean;
}

/** Rest event. */
export interface RestEvent extends BaseEvent {
  kind: 'rest';
  wholeMeasure?: boolean;
}

/** Musical pitch step letter. */
export type PitchStep = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';

/** Musical pitch with scientific octave and continuous microtonal alteration. */
export interface Pitch {
  step: PitchStep;
  octave: number; // Scientific pitch notation: C4 = middle C
  alter: number; // Semitone offset: 0 = natural, 1 = sharp, -1 = flat, 0.5 = quarter tone sharp
  tiedToNext?: boolean; // Tie to next note with identical pitch
  /** Finger number of this tone (M12); dropped when the pitch changes. */
  fingering?: Finger;
}

/** Manual visual layout overrides in staff spaces. */
export interface Override {
  dx?: number;
  dy?: number;
  scale?: number;
  hidden?: boolean;
}
