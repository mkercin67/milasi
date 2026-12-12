// SPDX-License-Identifier: GPL-3.0-or-later
import React, { useState } from 'react';
import type { BeamGroupingMode } from '../../../core/model';
import type { LyricsVerseText } from '../../../core/lyricsText';
import { BRAND } from '../../brand';
import { useI18n } from '../../i18n';

const SECTION: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: '0.55rem' };
const SECTION_TITLE: React.CSSProperties = {
  fontSize: '0.72rem',
  fontWeight: 700,
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
  color: '#64748b',
  borderBottom: '1px solid #e2e8f0',
  paddingBottom: '0.25rem',
};
const GRID: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.7rem 1.25rem', alignItems: 'start' };
const GRID1: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '0.7rem', alignItems: 'start' };
const FIELD: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: '0.3rem' };
const LABEL: React.CSSProperties = { fontSize: '0.85rem', color: '#334155', fontWeight: 500 };
const CHECK: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', color: '#334155', fontWeight: 500, cursor: 'pointer' };
const HINT: React.CSSProperties = { fontSize: '0.78rem', color: '#64748b', lineHeight: 1.35 };
const CONTROL: React.CSSProperties = { padding: '0.45rem 0.65rem', fontSize: '0.9rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff' };

const TextField: React.FC<{ label: string; testId: string; value: string; onChange: (val: string) => void }> = ({ label, testId, value, onChange }) => (
  <div style={FIELD}>
    <label style={LABEL}>{label}</label>
    <input type="text" data-testid={testId} value={value} onChange={(e) => onChange(e.target.value)} style={{ ...CONTROL, outline: 'none' }} />
  </div>
);

/** One verse's read-only text block, with a copy-to-clipboard button (M32-6). */
const LyricsVerseBlock: React.FC<{ verse: LyricsVerseText }> = ({ verse }) => {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const text = verse.lines.join('\n');
  return (
    <div data-testid={`lyrics-verse-${verse.verse}`} style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#475569' }}>
          {t('dialog.lyrics.verse')} {verse.verse}
        </span>
        <button
          type="button"
          data-testid={`lyrics-verse-copy-${verse.verse}`}
          onClick={() => {
            navigator.clipboard?.writeText(text).catch(() => undefined);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          style={{
            fontSize: '0.78rem',
            padding: '2px 8px',
            border: '1px solid #cbd5e1',
            borderRadius: '4px',
            backgroundColor: '#f8fafc',
            cursor: 'pointer',
          }}
        >
          {copied ? t('dialog.scoreInfo.lyricsCopied') : t('dialog.scoreInfo.lyricsCopy')}
        </button>
      </div>
      <div
        style={{
          whiteSpace: 'pre-wrap',
          fontSize: '0.9rem',
          color: '#0f172a',
          backgroundColor: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: '6px',
          padding: '0.5rem 0.65rem',
          maxHeight: '160px',
          overflowY: 'auto',
        }}
      >
        {text}
      </div>
    </div>
  );
};

export interface ScoreInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  setTitle: (val: string) => void;
  subtitle: string;
  setSubtitle: (val: string) => void;
  composer: string;
  setComposer: (val: string) => void;
  arranger: string;
  setArranger: (val: string) => void;
  beamGrouping: BeamGroupingMode;
  setBeamGrouping: (val: BeamGroupingMode) => void;
  /** AEU tuning of the score (M15-8); the box shows with the Turkish tools on, or when the score already has it. */
  tuningAeu?: boolean;
  setTuningAeu?: (val: boolean) => void;
  showTuning?: boolean;
  /** Folk music sign set of the score (M15-7): digits over a sharp or flat instead of the AEU signs. */
  signSetFolk?: boolean;
  setSignSetFolk?: (val: boolean) => void;
  /** Koma reminder (M17): draw a koma sign again on later notes of the same pitch in a bar. */
  komaReminder?: boolean;
  setKomaReminder?: (val: boolean) => void;
  /** Multi-measure rests (M19): runs of empty measures are drawn as one. */
  multiRests?: boolean;
  setMultiRests?: (val: boolean) => void;
  /** Style (M26): room of the notes ('normal', 'tight', 'wide') and typeface of the texts ('serif', 'sans'). */
  noteSpacing?: string;
  setNoteSpacing?: (val: string) => void;
  textFont?: string;
  setTextFont?: (val: string) => void;
  /** The score's lyrics as plain text, one entry per verse that has any (M32-6). */
  lyricsText?: LyricsVerseText[];
  onSave: () => void;
}

export const ScoreInfoModal: React.FC<ScoreInfoModalProps> = ({
  isOpen,
  onClose,
  title,
  setTitle,
  subtitle,
  setSubtitle,
  composer,
  setComposer,
  arranger,
  setArranger,
  beamGrouping,
  setBeamGrouping,
  tuningAeu = false,
  setTuningAeu,
  showTuning = false,
  signSetFolk = false,
  setSignSetFolk,
  komaReminder = false,
  setKomaReminder,
  multiRests = false,
  setMultiRests,
  noteSpacing = 'normal',
  setNoteSpacing,
  textFont = 'serif',
  setTextFont,
  lyricsText = [],
  onSave,
}) => {
  const { t } = useI18n();
  if (!isOpen) return null;

  const showTurkishSection = showTuning || tuningAeu || signSetFolk || komaReminder;

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
    >
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '8px',
          padding: '1.5rem',
          width: '980px',
          maxWidth: '94vw',
          maxHeight: '94vh',
          boxSizing: 'border-box',
          boxShadow: '0 20px 25px -5px rgba(0,0,0,0.15)',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
        }}
      >
        <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>{t('dialog.scoreInfo.title')}</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '1rem 2rem', alignItems: 'start', overflowY: 'auto', minHeight: 0 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <section data-testid="scoreinfo-section-piece" style={SECTION}>
              <div style={SECTION_TITLE}>{t('dialog.scoreInfo.section.piece')}</div>
              <div style={GRID}>
                <TextField label={t('dialog.scoreInfo.scoreTitle')} testId="input-score-title" value={title} onChange={setTitle} />
                <TextField label={t('dialog.scoreInfo.subtitle')} testId="input-score-subtitle" value={subtitle} onChange={setSubtitle} />
                <TextField label={t('dialog.scoreInfo.composer')} testId="input-score-composer" value={composer} onChange={setComposer} />
                <TextField label={t('dialog.scoreInfo.arranger')} testId="input-score-arranger" value={arranger} onChange={setArranger} />
              </div>
            </section>
            {showTurkishSection && (
              <section data-testid="scoreinfo-section-turkish" style={SECTION}>
                <div style={SECTION_TITLE}>{t('dialog.scoreInfo.section.turkish')}</div>
                <div style={GRID1}>
                  {(showTuning || tuningAeu) && setTuningAeu && (
                    <div style={FIELD}>
                      <label style={CHECK}>
                        <input type="checkbox" data-testid="checkbox-tuning-aeu" checked={tuningAeu} onChange={(e) => setTuningAeu(e.target.checked)} />
                        {t('dialog.scoreInfo.tuningAeu')}
                      </label>
                      <span style={HINT}>{t('dialog.scoreInfo.tuningAeuHint')}</span>
                    </div>
                  )}
                  {(showTuning || signSetFolk) && setSignSetFolk && (
                    <div style={FIELD}>
                      <label htmlFor="scoreinfo-sign-set" style={LABEL}>{t('dialog.scoreInfo.signSet')}</label>
                      <select
                        id="scoreinfo-sign-set"
                        data-testid="select-sign-set"
                        value={signSetFolk ? 'folk' : 'aeu'}
                        onChange={(e) => setSignSetFolk(e.target.value === 'folk')}
                        style={CONTROL}
                      >
                        <option value="aeu">{t('dialog.scoreInfo.signSet.aeu')}</option>
                        <option value="folk">{t('dialog.scoreInfo.signSet.folk')}</option>
                      </select>
                      <span style={HINT}>{t('dialog.scoreInfo.signSetHint')}</span>
                    </div>
                  )}
                  {(showTuning || komaReminder) && setKomaReminder && (
                    <div style={FIELD}>
                      <label style={CHECK}>
                        <input type="checkbox" data-testid="checkbox-koma-reminder" checked={komaReminder} onChange={(e) => setKomaReminder(e.target.checked)} />
                        {t('dialog.scoreInfo.komaReminder')}
                      </label>
                      <span style={HINT}>{t('dialog.scoreInfo.komaReminderHint')}</span>
                    </div>
                  )}
                </div>
              </section>
            )}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <section data-testid="scoreinfo-section-layout" style={SECTION}>
              <div style={SECTION_TITLE}>{t('dialog.scoreInfo.section.layout')}</div>
              <div style={GRID1}>
                <div style={FIELD}>
                  <label style={LABEL}>{t('dialog.scoreInfo.beamGrouping')}</label>
                  <select
                    data-testid="select-beam-grouping"
                    value={beamGrouping}
                    onChange={(e) => setBeamGrouping(e.target.value === 'half-bar' ? 'half-bar' : 'beat')}
                    style={CONTROL}
                  >
                    <option value="beat">{t('dialog.scoreInfo.beamGrouping.beat')}</option>
                    <option value="half-bar">{t('dialog.scoreInfo.beamGrouping.halfBar')}</option>
                  </select>
                </div>
                {setNoteSpacing && (
                  <div style={FIELD}>
                    <label htmlFor="select-note-spacing" style={LABEL}>{t('dialog.scoreInfo.noteSpacing')}</label>
                    <select id="select-note-spacing" data-testid="select-note-spacing" value={noteSpacing} onChange={(e) => setNoteSpacing(e.target.value)} style={CONTROL}>
                      <option value="tight">{t('dialog.scoreInfo.noteSpacing.tight')}</option>
                      <option value="normal">{t('dialog.scoreInfo.noteSpacing.normal')}</option>
                      <option value="wide">{t('dialog.scoreInfo.noteSpacing.wide')}</option>
                    </select>
                  </div>
                )}
                {setTextFont && (
                  <div style={FIELD}>
                    <label htmlFor="select-text-font" style={LABEL}>{t('dialog.scoreInfo.textFont')}</label>
                    <select id="select-text-font" data-testid="select-text-font" value={textFont} onChange={(e) => setTextFont(e.target.value)} style={CONTROL}>
                      <option value="serif">{t('dialog.scoreInfo.textFont.serif')}</option>
                      <option value="sans">{t('dialog.scoreInfo.textFont.sans')}</option>
                    </select>
                  </div>
                )}
                {setMultiRests && (
                  <div style={FIELD}>
                    <label style={CHECK}>
                      <input type="checkbox" data-testid="checkbox-multi-rests" checked={multiRests} onChange={(e) => setMultiRests(e.target.checked)} />
                      {t('dialog.scoreInfo.multiRests')}
                    </label>
                    <span style={HINT}>{t('dialog.scoreInfo.multiRestsHint')}</span>
                  </div>
                )}
              </div>
            </section>
            {lyricsText.length > 0 && (
              <section data-testid="lyrics-section" style={SECTION}>
                <div style={SECTION_TITLE}>{t('dialog.scoreInfo.lyricsTitle')}</div>
                {lyricsText.map((verse) => (
                  <LyricsVerseBlock key={verse.verse} verse={verse} />
                ))}
              </section>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.5rem' }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '0.45rem 0.9rem',
              fontSize: '0.875rem',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#334155',
              cursor: 'pointer',
            }}
          >
            {t('dialog.cancel')}
          </button>
          <button
            type="button"
            data-testid="btn-save-score-info"
            onClick={onSave}
            style={{
              padding: '0.45rem 0.9rem',
              fontSize: '0.875rem',
              fontWeight: 600,
              borderRadius: '6px',
              border: 'none',
              backgroundColor: BRAND,
              color: '#ffffff',
              cursor: 'pointer',
            }}
          >
            {t('dialog.scoreInfo.save')}
          </button>
        </div>
      </div>
    </div>
  );
};
