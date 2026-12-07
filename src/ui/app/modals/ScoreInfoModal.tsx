// SPDX-License-Identifier: GPL-3.0-or-later
import React from 'react';
import type { BeamGroupingMode } from '../../../core/model';
import { useI18n } from '../../i18n';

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
  onSave,
}) => {
  const { t } = useI18n();
  if (!isOpen) return null;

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
          width: '780px',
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
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '1rem 1.5rem', alignItems: 'start', overflowY: 'auto', minHeight: 0 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <label style={{ fontSize: '0.85rem', color: '#475569', fontWeight: 500 }}>
            {t('dialog.scoreInfo.scoreTitle')}
          </label>
          <input
            type="text"
            data-testid="input-score-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            style={{
              padding: '0.45rem 0.65rem',
              fontSize: '0.9rem',
              border: '1px solid #cbd5e1',
              borderRadius: '6px',
              outline: 'none',
            }}
          />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <label style={{ fontSize: '0.85rem', color: '#475569', fontWeight: 500 }}>
            {t('dialog.scoreInfo.subtitle')}
          </label>
          <input
            type="text"
            data-testid="input-score-subtitle"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            style={{
              padding: '0.45rem 0.65rem',
              fontSize: '0.9rem',
              border: '1px solid #cbd5e1',
              borderRadius: '6px',
              outline: 'none',
            }}
          />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <label style={{ fontSize: '0.85rem', color: '#475569', fontWeight: 500 }}>
            {t('dialog.scoreInfo.composer')}
          </label>
          <input
            type="text"
            data-testid="input-score-composer"
            value={composer}
            onChange={(e) => setComposer(e.target.value)}
            style={{
              padding: '0.45rem 0.65rem',
              fontSize: '0.9rem',
              border: '1px solid #cbd5e1',
              borderRadius: '6px',
              outline: 'none',
            }}
          />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <label style={{ fontSize: '0.85rem', color: '#475569', fontWeight: 500 }}>
            {t('dialog.scoreInfo.arranger')}
          </label>
          <input
            type="text"
            data-testid="input-score-arranger"
            value={arranger}
            onChange={(e) => setArranger(e.target.value)}
            style={{
              padding: '0.45rem 0.65rem',
              fontSize: '0.9rem',
              border: '1px solid #cbd5e1',
              borderRadius: '6px',
              outline: 'none',
            }}
          />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <label style={{ fontSize: '0.85rem', color: '#475569', fontWeight: 500 }}>
            {t('dialog.scoreInfo.beamGrouping')}
          </label>
          <select
            data-testid="select-beam-grouping"
            value={beamGrouping}
            onChange={(e) => setBeamGrouping(e.target.value === 'half-bar' ? 'half-bar' : 'beat')}
            style={{
              padding: '0.45rem 0.65rem',
              fontSize: '0.9rem',
              border: '1px solid #cbd5e1',
              borderRadius: '6px',
              backgroundColor: '#ffffff',
            }}
          >
            <option value="beat">{t('dialog.scoreInfo.beamGrouping.beat')}</option>
            <option value="half-bar">{t('dialog.scoreInfo.beamGrouping.halfBar')}</option>
          </select>
        </div>
        {(showTuning || tuningAeu) && setTuningAeu && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', color: '#475569', fontWeight: 500, cursor: 'pointer' }}>
              <input type="checkbox" data-testid="checkbox-tuning-aeu" checked={tuningAeu} onChange={(e) => setTuningAeu(e.target.checked)} />
              {t('dialog.scoreInfo.tuningAeu')}
            </label>
            <span style={{ fontSize: '0.78rem', color: '#64748b' }}>{t('dialog.scoreInfo.tuningAeuHint')}</span>
          </div>
        )}
        {(showTuning || signSetFolk) && setSignSetFolk && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <label htmlFor="scoreinfo-sign-set" style={{ fontSize: '0.85rem', color: '#475569', fontWeight: 500 }}>
              {t('dialog.scoreInfo.signSet')}
            </label>
            <select
              id="scoreinfo-sign-set"
              data-testid="select-sign-set"
              value={signSetFolk ? 'folk' : 'aeu'}
              onChange={(e) => setSignSetFolk(e.target.value === 'folk')}
              style={{ padding: '0.45rem 0.65rem', fontSize: '0.9rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff' }}
            >
              <option value="aeu">{t('dialog.scoreInfo.signSet.aeu')}</option>
              <option value="folk">{t('dialog.scoreInfo.signSet.folk')}</option>
            </select>
            <span style={{ fontSize: '0.78rem', color: '#64748b' }}>{t('dialog.scoreInfo.signSetHint')}</span>
          </div>
        )}
        {setNoteSpacing && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <label htmlFor="select-note-spacing" style={{ fontSize: '0.9rem', color: '#334155' }}>{t('dialog.scoreInfo.noteSpacing')}</label>
            <select
              id="select-note-spacing"
              data-testid="select-note-spacing"
              value={noteSpacing}
              onChange={(e) => setNoteSpacing(e.target.value)}
              style={{ padding: '0.45rem 0.65rem', fontSize: '0.9rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff' }}
            >
              <option value="tight">{t('dialog.scoreInfo.noteSpacing.tight')}</option>
              <option value="normal">{t('dialog.scoreInfo.noteSpacing.normal')}</option>
              <option value="wide">{t('dialog.scoreInfo.noteSpacing.wide')}</option>
            </select>
          </div>
        )}
        {setTextFont && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <label htmlFor="select-text-font" style={{ fontSize: '0.9rem', color: '#334155' }}>{t('dialog.scoreInfo.textFont')}</label>
            <select
              id="select-text-font"
              data-testid="select-text-font"
              value={textFont}
              onChange={(e) => setTextFont(e.target.value)}
              style={{ padding: '0.45rem 0.65rem', fontSize: '0.9rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff' }}
            >
              <option value="serif">{t('dialog.scoreInfo.textFont.serif')}</option>
              <option value="sans">{t('dialog.scoreInfo.textFont.sans')}</option>
            </select>
          </div>
        )}
        {setMultiRests && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem', color: '#334155' }}>
              <input type="checkbox" data-testid="checkbox-multi-rests" checked={multiRests} onChange={(e) => setMultiRests(e.target.checked)} />
              {t('dialog.scoreInfo.multiRests')}
            </label>
            <span style={{ fontSize: '0.78rem', color: '#64748b' }}>{t('dialog.scoreInfo.multiRestsHint')}</span>
          </div>
        )}
        {(showTuning || komaReminder) && setKomaReminder && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem', color: '#334155' }}>
              <input type="checkbox" data-testid="checkbox-koma-reminder" checked={komaReminder} onChange={(e) => setKomaReminder(e.target.checked)} />
              {t('dialog.scoreInfo.komaReminder')}
            </label>
            <span style={{ fontSize: '0.78rem', color: '#64748b' }}>{t('dialog.scoreInfo.komaReminderHint')}</span>
          </div>
        )}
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
              backgroundColor: '#2563eb',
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
