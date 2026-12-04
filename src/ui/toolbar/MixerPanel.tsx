// SPDX-License-Identifier: GPL-3.0-or-later
import React from 'react';
import { useI18n } from '../i18n';
import { GM_PROGRAM_NAMES, gmProgramName } from '../../playback/gmNames';
import { MixerState, gainFor, isAudible, setMuted, setPartVolume, setSolo } from '../../playback/mixer';
import { MeterLevels, NO_LEVELS } from '../../playback/meters';
import { useMeterLevels } from '../app/useMeterLevels';

export interface MixerPart {
  id: string;
  name: string;
  /** The sound the user chose for the part (General MIDI program), if any. */
  sound?: number;
  /** The sound MiLaSi chooses by itself for the part; shown as "Automatic (name)". */
  autoSound?: number;
  /** Stereo position -1 (left) to 1 (right); absent: centre. */
  pan?: number;
}

/** The mixer button of the toolbar: opens and closes the mixer panel at the bottom of the window. */
export const MixerButton: React.FC<{ open: boolean; onToggle: () => void }> = ({ open, onToggle }) => {
  const { t } = useI18n();
  return (
    <button
      type="button"
      data-testid="btn-mixer"
      aria-expanded={open}
      onClick={onToggle}
      onMouseDown={(e) => e.preventDefault()}
      title={t('mixer.title')}
      style={{
        padding: '0.25rem 0.45rem',
        fontSize: '0.8rem',
        fontWeight: 500,
        backgroundColor: open ? '#e2e8f0' : 'transparent',
        border: '1px solid #cbd5e1',
        borderRadius: '4px',
        cursor: 'pointer',
      }}
    >
      🎚 {t('mixer.title')}
    </button>
  );
};

export interface MixerDockProps {
  open: boolean;
  parts: MixerPart[];
  mixer: MixerState;
  onMixerChange: (next: MixerState) => void;
  /** Chooses the sound of a part; absent: the sound lists are not shown. */
  onPartSoundChange?: (partId: string, sound: number | undefined) => void;
  /** Sets the pan of a part (-1..1, 0 is the centre); absent: the pan sliders are not shown. */
  onPartPanChange?: (partId: string, pan: number) => void;
  /** Level meters; absent or all zero: the meters stay empty. */
  levels?: MeterLevels;
  /** The metronome strip: switch and volume. */
  metronome?: { on: boolean; level: number; onToggle: () => void; onLevelChange: (level: number) => void };
  /** The master strip: the volume of everything, its mute and the meter of the mix. */
  master?: { volume: number; muted: boolean; onVolumeChange: (volume: number) => void; onToggleMute: () => void };
  onClose?: () => void;
}

const FADER_HEIGHT = 120;

const STRIP: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'stretch',
  gap: '0.3rem',
  width: '124px',
  flex: '0 0 auto',
  padding: '0.4rem',
  backgroundColor: '#ffffff',
  border: '1px solid #cbd5e1',
  borderRadius: '6px',
};

const SMALL_BUTTON: React.CSSProperties = {
  flex: 1,
  padding: '0.15rem 0',
  fontSize: '0.75rem',
  fontWeight: 700,
  borderRadius: '4px',
  border: '1px solid #cbd5e1',
  cursor: 'pointer',
};

const NAME_STYLE: React.CSSProperties = {
  fontSize: '0.8rem',
  fontWeight: 600,
  color: '#1e293b',
  textAlign: 'center',
  lineHeight: 1.2,
  height: '2.4em',
  overflow: 'hidden',
};

/** A level bar: the fill is as high as the level; its colours belong to the whole height, so loud is red. */
const Meter: React.FC<{ level: number; testId: string }> = ({ level, testId }) => {
  const percent = Math.round(Math.max(0, Math.min(1, level)) * 100);
  return (
    <div
      data-testid={testId}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      style={{ position: 'relative', width: '10px', height: `${FADER_HEIGHT}px`, backgroundColor: '#e2e8f0', borderRadius: '3px', overflow: 'hidden' }}
    >
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: `${percent}%`,
          backgroundImage: 'linear-gradient(to top, #22c55e 0%, #22c55e 60%, #f59e0b 85%, #ef4444 100%)',
          backgroundSize: `100% ${FADER_HEIGHT}px`,
          backgroundPosition: 'bottom',
          backgroundRepeat: 'no-repeat',
        }}
      />
    </div>
  );
};

/** A vertical fader, 0..100. */
const Fader: React.FC<{ value: number; testId: string; title: string; onChange: (percent: number) => void }> = ({ value, testId, title, onChange }) => (
  <input
    type="range"
    data-testid={testId}
    min={0}
    max={100}
    value={Math.round(value * 100)}
    title={title}
    aria-label={title}
    onChange={(e) => onChange(parseInt(e.target.value, 10))}
    style={{ writingMode: 'vertical-lr', direction: 'rtl', width: '22px', height: `${FADER_HEIGHT}px`, margin: 0 }}
  />
);

/**
 * The pan slider of a part. While it is dragged only the slider moves; the pan is set when it is let go (a key press
 * counts as letting go), so one drag is one step of undo. A double click returns to the centre.
 */
const PanSlider: React.FC<{ partId: string; pan: number; title: string; onCommit: (pan: number) => void }> = ({ partId, pan, title, onCommit }) => {
  const [drag, setDrag] = React.useState<number | undefined>(undefined);
  const shown = drag ?? Math.round(pan * 100);
  const commit = (): void => {
    if (drag === undefined) return;
    setDrag(undefined);
    onCommit(drag / 100);
  };
  return (
    <input
      type="range"
      data-testid={`mixer-pan-${partId}`}
      min={-100}
      max={100}
      value={shown}
      title={title}
      aria-label={title}
      onChange={(e) => setDrag(parseInt(e.target.value, 10))}
      onPointerUp={commit}
      onKeyUp={commit}
      onBlur={commit}
      onDoubleClick={() => {
        setDrag(undefined);
        onCommit(0);
      }}
      style={{ width: '100%', margin: 0 }}
    />
  );
};

/** The mixer panel (M13-3c): one vertical strip per part, then the metronome and the master. Docked below the score. */
export const MixerDock: React.FC<MixerDockProps> = ({ open, parts, mixer, onMixerChange, onPartSoundChange, onPartPanChange, levels = NO_LEVELS, metronome, master, onClose }) => {
  const { t } = useI18n();
  if (!open) return null;

  return (
    <div
      data-testid="mixer-panel"
      role="group"
      aria-label={t('mixer.title')}
      style={{
        flex: '0 0 auto',
        display: 'flex',
        alignItems: 'stretch',
        gap: '0.4rem',
        padding: '0.5rem',
        overflowX: 'auto',
        backgroundColor: '#f1f5f9',
        borderTop: '1px solid #cbd5e1',
      }}
    >
      {parts.map((p) => {
        const muted = mixer.muted.has(p.id);
        const solo = mixer.solo.has(p.id);
        const audible = isAudible(mixer, p.id);
        return (
          <div key={p.id} data-testid={`mixer-row-${p.id}`} style={{ ...STRIP, opacity: audible ? 1 : 0.6 }}>
            <div style={NAME_STYLE} title={p.name}>
              {p.name}
            </div>
            {onPartSoundChange && (
              <select
                data-testid={`mixer-sound-${p.id}`}
                aria-label={t('mixer.sound')}
                title={t('mixer.sound')}
                value={p.sound === undefined ? '' : String(p.sound)}
                onChange={(e) => {
                  const value = e.target.value;
                  e.target.blur();
                  onPartSoundChange(p.id, value === '' ? undefined : parseInt(value, 10));
                }}
                style={{ width: '100%', fontSize: '0.72rem', padding: '0.1rem 0.1rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
              >
                <option value="">{t('mixer.soundAuto', { name: p.autoSound === undefined ? '' : gmProgramName(p.autoSound) })}</option>
                {GM_PROGRAM_NAMES.map((name, program) => (
                  <option key={program} value={String(program)}>
                    {name}
                  </option>
                ))}
              </select>
            )}
            {onPartPanChange && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.15rem', fontSize: '0.65rem', color: '#64748b' }}>
                <span>{t('mixer.panLeft')}</span>
                <PanSlider partId={p.id} pan={p.pan ?? 0} title={t('mixer.pan')} onCommit={(pan) => onPartPanChange(p.id, pan)} />
                <span>{t('mixer.panRight')}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.4rem' }}>
              <Meter level={levels.parts.get(p.id) ?? 0} testId={`mixer-meter-${p.id}`} />
              <Fader
                value={gainFor(mixer, p.id)}
                testId={`mixer-volume-${p.id}`}
                title={t('mixer.volume')}
                onChange={(percent) => onMixerChange(setPartVolume(mixer, p.id, percent / 100))}
              />
            </div>
            <div style={{ display: 'flex', gap: '0.25rem' }}>
              <button
                type="button"
                data-testid={`mixer-mute-${p.id}`}
                aria-pressed={muted}
                title={t('mixer.mute')}
                onClick={() => onMixerChange(setMuted(mixer, p.id, !muted))}
                style={{ ...SMALL_BUTTON, backgroundColor: muted ? '#f59e0b' : '#f1f5f9', color: muted ? '#fff' : '#1e293b' }}
              >
                M
              </button>
              <button
                type="button"
                data-testid={`mixer-solo-${p.id}`}
                aria-pressed={solo}
                title={t('mixer.solo')}
                onClick={() => onMixerChange(setSolo(mixer, p.id, !solo))}
                style={{ ...SMALL_BUTTON, backgroundColor: solo ? '#2563eb' : '#f1f5f9', color: solo ? '#fff' : '#1e293b' }}
              >
                S
              </button>
            </div>
          </div>
        );
      })}

      {metronome && (
        <div data-testid="mixer-metronome" style={{ ...STRIP, width: '84px' }}>
          <div style={NAME_STYLE}>{t('toolbar.metronome')}</div>
          <div style={{ display: 'flex', justifyContent: 'center', flex: 1, alignItems: 'center', paddingTop: '1.6rem' }}>
            <Fader value={metronome.level} testId="mixer-metronome-volume" title={t('mixer.metronomeVolume')} onChange={(percent) => metronome.onLevelChange(percent / 100)} />
          </div>
          <button
            type="button"
            data-testid="mixer-metronome-toggle"
            aria-pressed={metronome.on}
            title={t('toolbar.metronomeHint')}
            onClick={metronome.onToggle}
            style={{ ...SMALL_BUTTON, flex: 'none', backgroundColor: metronome.on ? '#bbf7d0' : '#f1f5f9', color: '#1e293b' }}
          >
            🎼
          </button>
        </div>
      )}

      {master && (
        <div data-testid="mixer-master" style={{ ...STRIP, width: '84px' }}>
          <div style={NAME_STYLE}>{t('mixer.master')}</div>
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.4rem', flex: 1, paddingTop: '1.6rem' }}>
            <Meter level={master.muted ? 0 : levels.master * master.volume} testId="mixer-master-meter" />
            <Fader value={master.volume} testId="mixer-master-volume" title={t('toolbar.volume')} onChange={(percent) => master.onVolumeChange(percent / 100)} />
          </div>
          <button
            type="button"
            data-testid="mixer-master-mute"
            aria-pressed={master.muted}
            title={t('toolbar.mute')}
            onClick={master.onToggleMute}
            style={{ ...SMALL_BUTTON, flex: 'none', backgroundColor: master.muted ? '#f59e0b' : '#f1f5f9', color: master.muted ? '#fff' : '#1e293b' }}
          >
            {master.muted ? '🔇' : '🔊'}
          </button>
        </div>
      )}

      {onClose && (
        <button
          type="button"
          data-testid="mixer-close"
          onClick={onClose}
          title={t('mixer.close')}
          aria-label={t('mixer.close')}
          style={{ alignSelf: 'flex-start', marginLeft: 'auto', border: 'none', background: 'transparent', cursor: 'pointer', fontSize: '1rem', color: '#64748b' }}
        >
          ×
        </button>
      )}
    </div>
  );
};

export interface MixerDockLiveProps extends Omit<MixerDockProps, 'levels'> {
  /** Reads the levels of the player; called about 30 times a second while `playing`. */
  getLevels: () => MeterLevels;
  playing: boolean;
}

/** The mixer panel with live meters (the levels are kept here, so only the panel is drawn again for them). */
export const MixerDockLive: React.FC<MixerDockLiveProps> = ({ getLevels, playing, ...dock }) => {
  const levels = useMeterLevels(getLevels, dock.open && playing);
  return <MixerDock {...dock} levels={levels} />;
};
