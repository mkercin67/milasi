// SPDX-License-Identifier: GPL-3.0-or-later
import React, { useState } from 'react';
import { ArpeggioType, ArticulationType, BowingType, DynamicType, GlissandoType, GraceKind, HairpinType, OrnamentType, OttavaType, PedalStyle, PhraseMark } from '../../core/model';
import type { KomaAction, SignSet } from '../../turkish/koma';
import { useI18n } from '../i18n';
import { ToolbarKoma } from './ToolbarKoma';

const OPEN_GROUPS_KEY = 'milasi_notation_groups';
const DEFAULT_OPEN_GROUPS = ['dynamics', 'artic', 'ties'];

function readOpenGroups(): string[] {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(OPEN_GROUPS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed.filter((g): g is string => typeof g === 'string') : DEFAULT_OPEN_GROUPS;
  } catch {
    return DEFAULT_OPEN_GROUPS;
  }
}

function writeOpenGroups(open: string[]): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(OPEN_GROUPS_KEY, JSON.stringify(open));
  } catch {
    // storage unavailable: the choice lasts until the page is closed
  }
}

export interface ToolbarNotationsProps {
  activeDynamic?: string | null;
  onSelectDynamic?: (dynamic: DynamicType | null) => void;
  activeArticulations?: string[];
  onToggleArticulation?: (art: ArticulationType) => void;
  hasTie?: boolean;
  onToggleTie?: () => void;
  hasSlur?: boolean;
  onToggleSlur?: () => void;
  onCycleFermata?: () => void;
  onToggleHairpin?: (type: HairpinType) => void;
  onToggleOttava?: (type: OttavaType) => void;
  onToggleArpeggio?: (type: ArpeggioType) => void;
  onToggleGlissando?: (type: GlissandoType) => void;
  onToggleTrillLine?: () => void;
  onToggleCourtesyAccidental?: () => void;
  onApplyKoma?: KomaAction;
  komaSignSet?: SignSet;
  onTogglePhraseMark?: (mark: PhraseMark) => void;
  onToggleOrnament?: (ornament: OrnamentType) => void;
  onToggleBowing?: (bowing: BowingType) => void;
  activeBowing?: BowingType;
  onOpenTextMark?: () => void;
  canOpenTextMark?: boolean;
  hasTextMarks?: boolean;
  onOpenRehearsal?: () => void;
  hasRehearsal?: boolean;
  onOpenChordSymbol?: () => void;
  canOpenChordSymbol?: boolean;
  hasChordSymbol?: boolean;
  onOpenFingering?: () => void;
  canOpenFingering?: boolean;
  hasFingering?: boolean;
  onOpenFiguredBass?: () => void;
  canOpenFiguredBass?: boolean;
  hasFiguredBass?: boolean;
  onTogglePedal?: () => void;
  canTogglePedal?: boolean;
  pedalStyle?: PedalStyle;
  onChangePedalStyle?: (style: PedalStyle) => void;
  graceEntry?: GraceKind | null;
  onToggleGraceEntry?: (kind: GraceKind) => void;
  onClearGraces?: () => void;
  onClearNotations?: () => void;
  showNoteNames?: boolean;
  onToggleNoteNames?: () => void;
  onClearLyrics?: () => void;
  handleButtonClick: (cb: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => void;
  /** The side panel (M31): the buttons come in titled groups that fold; otherwise one flat row as before. */
  grouped?: boolean;
}

const DYNAMICS: { type: DynamicType; label: string; shortcut: string }[] = [
  { type: 'pp', label: 'pp', shortcut: 'Shift+1' },
  { type: 'p', label: 'p', shortcut: 'Shift+2' },
  { type: 'mp', label: 'mp', shortcut: 'Shift+3' },
  { type: 'mf', label: 'mf', shortcut: 'Shift+4' },
  { type: 'f', label: 'f', shortcut: 'Shift+5' },
  { type: 'ff', label: 'ff', shortcut: 'Shift+6' },
  { type: 'sfz', label: 'sfz', shortcut: 'Shift+7' },
  { type: 'fp', label: 'fp', shortcut: 'Shift+8' },
];

const ARTICULATIONS: { type: ArticulationType; label: string; symbol: string; shortcut: string }[] = [
  { type: 'staccato', label: 'Staccato', symbol: '•', shortcut: 'J' },
  { type: 'tenuto', label: 'Tenuto', symbol: '—', shortcut: 'K' },
  { type: 'accent', label: 'Aksan', symbol: '>', shortcut: 'L' },
  { type: 'marcato', label: 'Markato', symbol: '^', shortcut: 'Shift+L' },
];

const ORNAMENT_BUTTONS: { type: OrnamentType; symbol: string; key: 'trill' | 'mordent' | 'invertedMordent' | 'turn' }[] = [
  { type: 'trill', symbol: '𝆖', key: 'trill' },
  { type: 'mordent', symbol: '', key: 'mordent' },
  { type: 'invertedMordent', symbol: '', key: 'invertedMordent' },
  { type: 'turn', symbol: '𝆗', key: 'turn' },
];

const MARK_BUTTON_STYLE: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  padding: '0.2rem 0.5rem',
  fontSize: '0.8rem',
  fontWeight: 600,
  backgroundColor: 'transparent',
  color: '#334155',
  border: '1px solid transparent',
  borderRadius: '4px',
  cursor: 'pointer',
};

const ACTIVE_MARK_STYLE: React.CSSProperties = {
  backgroundColor: '#dbeafe',
  color: '#1d4ed8',
  border: '1px solid #93c5fd',
};

export const ToolbarNotations: React.FC<ToolbarNotationsProps> = ({
  activeDynamic = null,
  onSelectDynamic,
  activeArticulations = [],
  onToggleArticulation,
  hasTie = false,
  onToggleTie,
  hasSlur = false,
  onToggleSlur,
  onCycleFermata,
  onToggleHairpin,
  onToggleOttava,
  onToggleArpeggio,
  onToggleGlissando,
  onToggleTrillLine,
  onToggleCourtesyAccidental,
  onApplyKoma,
  komaSignSet,
  onTogglePhraseMark,
  onToggleOrnament,
  onToggleBowing,
  activeBowing,
  onOpenTextMark,
  canOpenTextMark = true,
  hasTextMarks = false,
  onOpenRehearsal,
  hasRehearsal = false,
  onOpenChordSymbol,
  canOpenChordSymbol = false,
  hasChordSymbol = false,
  onOpenFingering,
  canOpenFingering = false,
  hasFingering = false,
  onOpenFiguredBass,
  canOpenFiguredBass = false,
  hasFiguredBass = false,
  onTogglePedal,
  canTogglePedal = false,
  pedalStyle = 'text',
  onChangePedalStyle,
  graceEntry = null,
  onToggleGraceEntry,
  onClearGraces,
  onClearNotations,
  showNoteNames = false,
  onToggleNoteNames,
  onClearLyrics,
  handleButtonClick,
  grouped = false,
}) => {
  const { t } = useI18n();
  const [openGroups, setOpenGroups] = useState<string[]>(readOpenGroups);
  const toggleGroup = (id: string): void => {
    setOpenGroups((open) => {
      const next = open.includes(id) ? open.filter((g) => g !== id) : [...open, id];
      writeOpenGroups(next);
      return next;
    });
  };
  /** A titled group that folds (side panel), or just the buttons (the flat toolbar). */
  const grp = (id: string, children: React.ReactNode): React.ReactNode => {
    if (!grouped) return children;
    const isOpen = openGroups.includes(id);
    return (
      <div key={id} data-notation-group={id} style={{ width: '100%' }}>
        <button
          type="button"
          data-testid={`notation-group-${id}`}
          aria-expanded={isOpen}
          onClick={handleButtonClick(() => toggleGroup(id))}
          onMouseDown={(e) => e.preventDefault()}
          style={{
            width: '100%',
            textAlign: 'left',
            padding: '0.2rem 0.3rem',
            fontSize: '0.75rem',
            fontWeight: 700,
            color: '#475569',
            backgroundColor: '#f1f5f9',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer',
          }}
        >
          {isOpen ? '▾' : '▸'} {t(`notation.group.${id}`)}
        </button>
        {isOpen && <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '3px', padding: '3px 0' }}>{children}</div>}
      </div>
    );
  };

  return (
    <div
      data-testid="panel-notations"
      role="group"
      aria-label="Notasyon"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        backgroundColor: '#f8fafc',
        border: '1px solid #cbd5e1',
        borderRadius: '6px',
        padding: '2px 4px',
        gap: '3px',
        flexWrap: 'wrap',
      }}
    >
      {/* Dynamics subsection */}
      {grp('dynamics', (
      <>
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
        {DYNAMICS.map((dyn) => {
          const isActive = activeDynamic === dyn.type;
          return (
            <button
              key={dyn.type}
              type="button"
              data-testid={`btn-dynamic-${dyn.type}`}
              aria-pressed={isActive}
              onClick={handleButtonClick(() => {
                onSelectDynamic?.(isActive ? null : dyn.type);
              })}
              onMouseDown={(e) => e.preventDefault()}
              title={`${dyn.label} (${dyn.shortcut})`}
              style={{
                padding: '0.2rem 0.4rem',
                fontSize: '0.8rem',
                fontWeight: 700,
                fontStyle: 'italic',
                fontFamily: 'serif',
                backgroundColor: isActive ? '#dbeafe' : 'transparent',
                color: isActive ? '#1d4ed8' : '#334155',
                border: isActive ? '1px solid #93c5fd' : '1px solid transparent',
                borderRadius: '4px',
                cursor: 'pointer',
              }}
            >
              {dyn.label}
            </button>
          );
        })}
      </div>

      <div style={{ width: '1px', height: '20px', backgroundColor: '#e2e8f0', margin: '0 2px' }} />

      </>
      ))}
      {/* Articulations subsection */}
      {grp('artic', (
      <>
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
        {ARTICULATIONS.map((art) => {
          const isActive = Boolean(activeArticulations?.includes(art.type));
          return (
            <button
              key={art.type}
              type="button"
              data-testid={`btn-artic-${art.type}`}
              aria-pressed={isActive}
              onClick={handleButtonClick(() => {
                onToggleArticulation?.(art.type);
              })}
              onMouseDown={(e) => e.preventDefault()}
              title={`${art.label} (${art.shortcut})`}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '26px',
                height: '28px',
                fontSize: '1rem',
                fontWeight: 700,
                backgroundColor: isActive ? '#dbeafe' : 'transparent',
                color: isActive ? '#1d4ed8' : '#334155',
                border: isActive ? '1px solid #93c5fd' : '1px solid transparent',
                borderRadius: '4px',
                cursor: 'pointer',
              }}
            >
              {art.symbol}
            </button>
          );
        })}
      </div>

      <div style={{ width: '1px', height: '20px', backgroundColor: '#e2e8f0', margin: '0 2px' }} />

      </>
      ))}
      {/* Tie button */}
      {grp('ties', (
      <>
      <button
        type="button"
        data-testid="btn-tie"
        aria-pressed={hasTie}
        onClick={handleButtonClick(onToggleTie ?? (() => {}))}
        onMouseDown={(e) => e.preventDefault()}
        title={t('toolbar.tie')}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          padding: '0.2rem 0.5rem',
          fontSize: '0.8rem',
          fontWeight: 600,
          backgroundColor: hasTie ? '#dbeafe' : 'transparent',
          color: hasTie ? '#1d4ed8' : '#334155',
          border: hasTie ? '1px solid #93c5fd' : '1px solid transparent',
          borderRadius: '4px',
          cursor: 'pointer',
        }}
      >
        ‿ {t('notation.tie')}
      </button>

      {/* Slur button */}
      <button
        type="button"
        data-testid="btn-slur"
        aria-pressed={hasSlur}
        onClick={handleButtonClick(onToggleSlur ?? (() => {}))}
        onMouseDown={(e) => e.preventDefault()}
        title={t('toolbar.slur')}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          padding: '0.2rem 0.5rem',
          fontSize: '0.8rem',
          fontWeight: 600,
          backgroundColor: hasSlur ? '#dbeafe' : 'transparent',
          color: hasSlur ? '#1d4ed8' : '#334155',
          border: hasSlur ? '1px solid #93c5fd' : '1px solid transparent',
          borderRadius: '4px',
          cursor: 'pointer',
        }}
      >
        ⌒ {t('notation.slur')}
      </button>

      {/* Courtesy (cautionary) accidental on the selected notes */}
      {onToggleCourtesyAccidental && (
        <button
          type="button"
          data-testid="btn-courtesy-accidental"
          onClick={handleButtonClick(onToggleCourtesyAccidental)}
          onMouseDown={(e) => e.preventDefault()}
          title={t('toolbar.courtesyTitle')}
          style={MARK_BUTTON_STYLE}
        >
          ♮♯ {t('toolbar.courtesy')}
        </button>
      )}

      </>
      ))}
      {/* The Turkish koma signs (M15-2); only while the Turkish music tools are on */}
      {onApplyKoma &&
        grp('koma', <ToolbarKoma onApplyKoma={onApplyKoma} signSet={komaSignSet} handleButtonClick={handleButtonClick} />)}

      {/* Crescendo / diminuendo hairpins (M7c-2c) */}
      {grp('lines', (
      <>
      {onToggleHairpin && (
        <>
          <button
            type="button"
            data-testid="btn-crescendo"
            onClick={handleButtonClick(() => onToggleHairpin('crescendo'))}
            onMouseDown={(e) => e.preventDefault()}
            title={t('toolbar.crescendoTitle')}
            style={MARK_BUTTON_STYLE}
          >
            &lt; {t('toolbar.crescendo')}
          </button>
          <button
            type="button"
            data-testid="btn-diminuendo"
            onClick={handleButtonClick(() => onToggleHairpin('diminuendo'))}
            onMouseDown={(e) => e.preventDefault()}
            title={t('toolbar.diminuendoTitle')}
            style={MARK_BUTTON_STYLE}
          >
            &gt; {t('toolbar.diminuendo')}
          </button>
        </>
      )}

      {/* Octave lines 8va / 8vb / 15ma / 15mb (M20) */}
      {onToggleOttava &&
        (['8va', '8vb', '15ma', '15mb'] as const).map((type) => (
          <button
            key={type}
            type="button"
            data-testid={`btn-ottava-${type}`}
            onClick={handleButtonClick(() => onToggleOttava(type))}
            onMouseDown={(e) => e.preventDefault()}
            title={t(`toolbar.ottava.${type}Title`)}
            style={MARK_BUTTON_STYLE}
          >
            {type}
          </button>
        ))}

      {/* Arpeggio, glissando and trill line (M22) */}
      {onToggleArpeggio &&
        (['roll', 'up', 'down'] as const).map((type) => (
          <button
            key={type}
            type="button"
            data-testid={`btn-arpeggio-${type}`}
            onClick={handleButtonClick(() => onToggleArpeggio(type))}
            onMouseDown={(e) => e.preventDefault()}
            title={t(`toolbar.arpeggio.${type}Title`)}
            style={MARK_BUTTON_STYLE}
          >
            {type === 'roll' ? '\u2307' : type === 'up' ? '\u2307\u2191' : '\u2307\u2193'}
          </button>
        ))}
      {onToggleGlissando &&
        (['straight', 'wavy'] as const).map((type) => (
          <button
            key={type}
            type="button"
            data-testid={`btn-glissando-${type}`}
            onClick={handleButtonClick(() => onToggleGlissando(type))}
            onMouseDown={(e) => e.preventDefault()}
            title={t(`toolbar.glissando.${type}Title`)}
            style={MARK_BUTTON_STYLE}
          >
            {type === 'straight' ? 'gliss.' : 'gliss.~'}
          </button>
        ))}
      {onToggleTrillLine && (
        <button
          type="button"
          data-testid="btn-trill-line"
          onClick={handleButtonClick(onToggleTrillLine)}
          onMouseDown={(e) => e.preventDefault()}
          title={t('toolbar.trillLineTitle')}
          style={MARK_BUTTON_STYLE}
        >
          tr~~~
        </button>
      )}

      </>
      ))}
      {/* Fermata, breath mark and caesura (M7c-2) */}
      {grp('ornaments', (
      <>
      {onCycleFermata && (
        <button
          type="button"
          data-testid="btn-fermata"
          onClick={handleButtonClick(onCycleFermata)}
          onMouseDown={(e) => e.preventDefault()}
          title={t('toolbar.fermataTitle')}
          style={MARK_BUTTON_STYLE}
        >
          𝄐 {t('toolbar.fermata')}
        </button>
      )}
      {onTogglePhraseMark && (
        <>
          <button
            type="button"
            data-testid="btn-breath-mark"
            onClick={handleButtonClick(() => onTogglePhraseMark('breath'))}
            onMouseDown={(e) => e.preventDefault()}
            title={t('toolbar.breathTitle')}
            style={MARK_BUTTON_STYLE}
          >
            ’ {t('toolbar.breath')}
          </button>
          <button
            type="button"
            data-testid="btn-caesura"
            onClick={handleButtonClick(() => onTogglePhraseMark('caesura'))}
            onMouseDown={(e) => e.preventDefault()}
            title={t('toolbar.caesuraTitle')}
            style={MARK_BUTTON_STYLE}
          >
            ‖ {t('toolbar.caesura')}
          </button>
        </>
      )}

      {/* Ornaments (M7c-3) */}
      {onToggleOrnament &&
        ORNAMENT_BUTTONS.map((o) => (
          <button
            key={o.type}
            type="button"
            data-testid={`btn-ornament-${o.type}`}
            onClick={handleButtonClick(() => onToggleOrnament(o.type))}
            onMouseDown={(e) => e.preventDefault()}
            title={t(`toolbar.ornament.${o.key}Title`)}
            style={MARK_BUTTON_STYLE}
          >
            {o.symbol ? `${o.symbol} ` : ''}
            {t(`toolbar.ornament.${o.key}`)}
          </button>
        ))}

      </>
      ))}
      {/* Text marks, rehearsal mark and bowing (M10-3) */}
      {grp('text', (
      <>
      {onOpenTextMark && (
        <button
          type="button"
          data-testid="btn-text-mark"
          aria-pressed={hasTextMarks}
          disabled={!canOpenTextMark}
          onClick={handleButtonClick(onOpenTextMark)}
          onMouseDown={(e) => e.preventDefault()}
          title={t('toolbar.textMarkTitle')}
          style={{ ...MARK_BUTTON_STYLE, ...(hasTextMarks ? ACTIVE_MARK_STYLE : {}), ...(canOpenTextMark ? {} : { opacity: 0.45, cursor: 'default' }) }}
        >
          <i style={{ fontFamily: 'serif', marginRight: '0.25rem' }}>T</i>
          {t('toolbar.textMark')}
        </button>
      )}
      {onOpenRehearsal && (
        <button
          type="button"
          data-testid="btn-rehearsal"
          aria-pressed={hasRehearsal}
          onClick={handleButtonClick(onOpenRehearsal)}
          onMouseDown={(e) => e.preventDefault()}
          title={t('toolbar.rehearsalTitle')}
          style={{ ...MARK_BUTTON_STYLE, ...(hasRehearsal ? ACTIVE_MARK_STYLE : {}) }}
        >
          ▭ {t('toolbar.rehearsal')}
        </button>
      )}
      {/* Chord symbol and fingering (M12-3) */}
      {onOpenChordSymbol && (
        <button
          type="button"
          data-testid="btn-chord-symbol"
          aria-pressed={hasChordSymbol}
          disabled={!canOpenChordSymbol}
          onClick={handleButtonClick(onOpenChordSymbol)}
          onMouseDown={(e) => e.preventDefault()}
          title={t('toolbar.chordSymbolTitle')}
          style={{ ...MARK_BUTTON_STYLE, ...(hasChordSymbol ? ACTIVE_MARK_STYLE : {}), ...(canOpenChordSymbol ? {} : { opacity: 0.45, cursor: 'default' }) }}
        >
          <span style={{ fontFamily: 'serif', marginRight: '0.25rem' }}>Am</span>
          {t('toolbar.chordSymbol')}
        </button>
      )}
      {onOpenFingering && (
        <button
          type="button"
          data-testid="btn-fingering"
          aria-pressed={hasFingering}
          disabled={!canOpenFingering}
          onClick={handleButtonClick(onOpenFingering)}
          onMouseDown={(e) => e.preventDefault()}
          title={t('toolbar.fingeringTitle')}
          style={{ ...MARK_BUTTON_STYLE, ...(hasFingering ? ACTIVE_MARK_STYLE : {}), ...(canOpenFingering ? {} : { opacity: 0.45, cursor: 'default' }) }}
        >
          <span style={{ fontFamily: 'serif', marginRight: '0.25rem' }}>3</span>
          {t('toolbar.fingering')}
        </button>
      )}
      {/* Figured bass and piano pedal (M14-3) */}
      {onOpenFiguredBass && (
        <button
          type="button"
          data-testid="btn-figured-bass"
          aria-pressed={hasFiguredBass}
          disabled={!canOpenFiguredBass}
          onClick={handleButtonClick(onOpenFiguredBass)}
          onMouseDown={(e) => e.preventDefault()}
          title={t('toolbar.figuredBassTitle')}
          style={{ ...MARK_BUTTON_STYLE, ...(hasFiguredBass ? ACTIVE_MARK_STYLE : {}), ...(canOpenFiguredBass ? {} : { opacity: 0.45, cursor: 'default' }) }}
        >
          <span style={{ fontFamily: 'serif', marginRight: '0.25rem' }}>6 4</span>
          {t('toolbar.figuredBass')}
        </button>
      )}
      {onTogglePedal && (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
          <button
            type="button"
            data-testid="btn-pedal"
            disabled={!canTogglePedal}
            onClick={handleButtonClick(onTogglePedal)}
            onMouseDown={(e) => e.preventDefault()}
            title={t('toolbar.pedalTitle')}
            style={{ ...MARK_BUTTON_STYLE, ...(canTogglePedal ? {} : { opacity: 0.45, cursor: 'default' }) }}
          >
            <span style={{ fontFamily: 'serif', fontStyle: 'italic', marginRight: '0.25rem' }}>Ped.</span>
            {t('toolbar.pedal')}
          </button>
          {onChangePedalStyle && (
            <select
              data-testid="select-pedal-style"
              aria-label={t('toolbar.pedalStyle')}
              title={t('toolbar.pedalStyle')}
              value={pedalStyle}
              onChange={(e) => {
                onChangePedalStyle(e.target.value === 'line' ? 'line' : 'text');
                e.target.blur();
              }}
              style={{ padding: '0.25rem 0.3rem', fontSize: '0.8rem', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#334155' }}
            >
              <option value="text">{t('toolbar.pedalStyleText')}</option>
              <option value="line">{t('toolbar.pedalStyleLine')}</option>
            </select>
          )}
        </span>
      )}
      {onToggleBowing &&
        (['down', 'up'] as const).map((b) => (
          <button
            key={b}
            type="button"
            data-testid={`btn-bowing-${b}`}
            aria-pressed={activeBowing === b}
            onClick={handleButtonClick(() => onToggleBowing(b))}
            onMouseDown={(e) => e.preventDefault()}
            title={t(`toolbar.bowing.${b}Title`)}
            style={{ ...MARK_BUTTON_STYLE, ...(activeBowing === b ? ACTIVE_MARK_STYLE : {}) }}
          >
            {t(`toolbar.bowing.${b}`)}
          </button>
        ))}

      </>
      ))}
      {/* Grace notes (M7c-3b): entry mode for the selected main note */}
      {grp('grace', (
      <>
      {onToggleGraceEntry &&
        (['acciaccatura', 'appoggiatura'] as const).map((kind) => (
          <button
            key={kind}
            type="button"
            data-testid={`btn-grace-${kind}`}
            aria-pressed={graceEntry === kind}
            onClick={handleButtonClick(() => onToggleGraceEntry(kind))}
            onMouseDown={(e) => e.preventDefault()}
            title={t(`toolbar.grace.${kind}Title`)}
            style={{
              ...MARK_BUTTON_STYLE,
              ...(graceEntry === kind
                ? { backgroundColor: '#dbeafe', borderColor: '#3b82f6', color: '#1d4ed8' }
                : {}),
            }}
          >
            {t(`toolbar.grace.${kind}`)}
          </button>
        ))}
      {onClearGraces && (
        <button
          type="button"
          data-testid="btn-grace-clear"
          onClick={handleButtonClick(onClearGraces)}
          onMouseDown={(e) => e.preventDefault()}
          title={t('toolbar.grace.clearTitle')}
          style={MARK_BUTTON_STYLE}
        >
          {t('toolbar.grace.clear')}
        </button>
      )}

      </>
      ))}
      {/* Clear Notations button */}
      <button
        type="button"
        data-testid="btn-clear-notations"
        onClick={handleButtonClick(onClearNotations ?? (() => {}))}
        onMouseDown={(e) => e.preventDefault()}
        title={t('toolbar.clearNotations')}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          padding: '0.2rem 0.4rem',
          fontSize: '0.75rem',
          fontWeight: 500,
          backgroundColor: 'transparent',
          color: '#64748b',
          border: '1px solid #e2e8f0',
          borderRadius: '4px',
          cursor: 'pointer',
        }}
      >
        ✕ {t('toolbar.clearNotationsShort')}
      </button>

      {onToggleNoteNames && (
        <button
          type="button"
          data-testid="btn-note-names"
          aria-pressed={showNoteNames}
          onClick={handleButtonClick(onToggleNoteNames)}
          onMouseDown={(e) => e.preventDefault()}
          title={t('toolbar.noteNamesTitle')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            padding: '0.2rem 0.5rem',
            fontSize: '0.75rem',
            fontWeight: 600,
            backgroundColor: showNoteNames ? '#bbf7d0' : '#f0fdf4',
            color: '#15803d',
            border: showNoteNames ? '1px solid #15803d' : '1px solid #bbf7d0',
            borderRadius: '4px',
            cursor: 'pointer',
          }}
        >
          ♪ {t('toolbar.noteNames')}
        </button>
      )}

      {onClearLyrics && (
        <button
          type="button"
          data-testid="btn-clear-lyrics"
          onClick={handleButtonClick(onClearLyrics)}
          onMouseDown={(e) => e.preventDefault()}
          title={t('toolbar.clearLyricsTitle')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            padding: '0.2rem 0.4rem',
            fontSize: '0.75rem',
            fontWeight: 500,
            backgroundColor: 'transparent',
            color: '#64748b',
            border: '1px solid #e2e8f0',
            borderRadius: '4px',
            cursor: 'pointer',
          }}
        >
          ✕ {t('toolbar.clearLyrics')}
        </button>
      )}
    </div>
  );
};
