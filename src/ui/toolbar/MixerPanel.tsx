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

/** The look of the panel (M13-3c-5): a console like the one of MuseScore: light strips, blue name and sound buttons, LED meters. */
const MIXER_CSS = `
.mx-dock{flex:0 0 auto;display:flex;align-items:stretch;gap:6px;padding:8px;overflow-x:auto;background:#e6eaf0;border-top:1px solid #c3cbd6;color:#1b2a3b}
.mx-strip{flex:0 0 auto;width:112px;display:flex;flex-direction:column;gap:7px;padding:7px;background:#f7f8fa;border:1px solid #d0d7e0;border-radius:4px}
.mx-strip.mx-narrow{width:92px}
.mx-strip.mx-silent{opacity:.6}
.mx-sound{-webkit-appearance:none;appearance:none;width:100%;height:26px;padding:0 6px;font:inherit;font-size:12px;color:#14263a;background:#9ec5ee;border:1px solid #7ba6d6;border-radius:3px;text-align:center;text-align-last:center;text-overflow:ellipsis;cursor:pointer}
.mx-sound:hover{background:#8dbbec}
.mx-spacer{height:26px;border-radius:3px;background:#e9edf2}
.mx-row{display:flex;align-items:center;gap:6px;height:24px}
.mx-readout{flex:0 0 34px;height:22px;line-height:20px;text-align:center;font-size:12px;background:#fff;border:1px solid #c3cbd6;border-radius:3px;font-variant-numeric:tabular-nums}
.mx-pan{-webkit-appearance:none;appearance:none;flex:1;min-width:0;height:16px;margin:0;background:transparent;cursor:pointer}
.mx-pan::-webkit-slider-runnable-track{height:3px;background:#8995a5;border-radius:2px}
.mx-pan::-webkit-slider-thumb{-webkit-appearance:none;width:13px;height:13px;margin-top:-5px;border-radius:50%;background:#fff;border:1.5px solid #46566a;box-shadow:0 1px 1px rgba(0,0,0,.2)}
.mx-pan::-moz-range-track{height:3px;background:#8995a5;border-radius:2px}
.mx-pan::-moz-range-thumb{width:10px;height:10px;border-radius:50%;background:#fff;border:1.5px solid #46566a}
.mx-faders{display:flex;justify-content:center;align-items:center;gap:8px;height:${FADER_HEIGHT + 8}px}
.mx-fader{-webkit-appearance:none;appearance:none;writing-mode:vertical-lr;direction:rtl;width:28px;height:${FADER_HEIGHT}px;margin:0;background:transparent;cursor:pointer}
.mx-fader::-webkit-slider-runnable-track{width:4px;background:#4a5563;border-radius:2px}
.mx-fader::-webkit-slider-thumb{-webkit-appearance:none;width:26px;height:13px;margin-left:-11px;border-radius:2px;background:linear-gradient(#ffffff,#dde3ea);border:1px solid #4a5563;box-shadow:0 1px 2px rgba(0,0,0,.3)}
.mx-fader::-moz-range-track{width:4px;background:#4a5563;border-radius:2px}
.mx-fader::-moz-range-thumb{width:24px;height:11px;border-radius:2px;background:#fff;border:1px solid #4a5563}
.mx-meter{position:relative;width:11px;height:${FADER_HEIGHT}px;background:#2d323a;border-radius:2px;overflow:hidden}
.mx-meter-fill{position:absolute;left:0;right:0;bottom:0;background-image:linear-gradient(to top,#35c759 0%,#35c759 62%,#f5c02b 82%,#ee4b3d 100%);background-size:100% ${FADER_HEIGHT}px;background-position:bottom;background-repeat:no-repeat}
.mx-meter-leds{position:absolute;inset:0;background-image:repeating-linear-gradient(to top,transparent 0,transparent 3px,#2d323a 3px,#2d323a 4px)}
.mx-buttons{display:flex;gap:5px}
.mx-btn{flex:1;height:24px;padding:0;font:inherit;font-size:12px;font-weight:700;color:#33465c;background:#e3e8ee;border:1px solid #c3cbd6;border-radius:3px;cursor:pointer}
.mx-btn:hover{background:#d8dfe7}
.mx-btn[aria-pressed="true"].mx-mute{background:#f5a524;border-color:#d98a0a;color:#fff}
.mx-btn[aria-pressed="true"].mx-solo{background:#3b82f6;border-color:#2563eb;color:#fff}
.mx-btn[aria-pressed="true"].mx-on{background:#bdeccb;border-color:#7fc895}
.mx-name{height:26px;line-height:24px;padding:0 4px;font-size:12px;font-weight:700;text-align:center;color:#14263a;background:#9ec5ee;border:1px solid #7ba6d6;border-radius:3px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.mx-name.mx-master{background:#f1b9de;border-color:#d68fc0}
.mx-close{align-self:flex-start;margin-left:auto;width:24px;height:24px;border:none;border-radius:3px;background:transparent;color:#5a6a7e;font-size:18px;line-height:1;cursor:pointer}
.mx-close:hover{background:#d8dfe7}
`;

/** A level bar: the fill is as high as the level; its colours belong to the whole height, so loud is red. */
const Meter: React.FC<{ level: number; testId: string }> = ({ level, testId }) => {
  const percent = Math.round(Math.max(0, Math.min(1, level)) * 100);
  return (
    <div className="mx-meter" data-testid={testId} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
      <div className="mx-meter-fill" style={{ height: `${percent}%` }} />
      <div className="mx-meter-leds" />
    </div>
  );
};

/** A vertical fader, 0..100. */
const Fader: React.FC<{ value: number; testId: string; title: string; onChange: (percent: number) => void }> = ({ value, testId, title, onChange }) => (
  <input
    type="range"
    className="mx-fader"
    data-testid={testId}
    min={0}
    max={100}
    value={Math.round(value * 100)}
    title={title}
    aria-label={title}
    onChange={(e) => onChange(parseInt(e.target.value, 10))}
  />
);

/**
 * The pan slider of a part, with its value beside it. While it is dragged only the slider moves; the pan is set when it
 * is let go (a key press counts as letting go), so one drag is one step of undo. A double click returns to the centre.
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
    <div className="mx-row">
      <input
        type="range"
        className="mx-pan"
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
      />
      <span className="mx-readout" data-testid={`mixer-pan-value-${partId}`}>
        {shown}
      </span>
    </div>
  );
};

/** The mixer panel (M13-3c): one vertical strip per part, then the metronome and the master. Docked below the score. */
export const MixerDock: React.FC<MixerDockProps> = ({ open, parts, mixer, onMixerChange, onPartSoundChange, onPartPanChange, levels = NO_LEVELS, metronome, master, onClose }) => {
  const { t } = useI18n();
  if (!open) return null;

  return (
    <div className="mx-dock" data-testid="mixer-panel" role="group" aria-label={t('mixer.title')}>
      <style>{MIXER_CSS}</style>
      {parts.map((p) => {
        const muted = mixer.muted.has(p.id);
        const solo = mixer.solo.has(p.id);
        const audible = isAudible(mixer, p.id);
        return (
          <div key={p.id} data-testid={`mixer-row-${p.id}`} className={audible ? 'mx-strip' : 'mx-strip mx-silent'}>
            {onPartSoundChange ? (
              <select
                className="mx-sound"
                data-testid={`mixer-sound-${p.id}`}
                aria-label={t('mixer.sound')}
                title={`${t('mixer.sound')}: ${p.sound === undefined ? t('mixer.soundAuto', { name: p.autoSound === undefined ? '' : gmProgramName(p.autoSound) }) : gmProgramName(p.sound)}`}
                value={p.sound === undefined ? '' : String(p.sound)}
                onChange={(e) => {
                  const value = e.target.value;
                  e.target.blur();
                  onPartSoundChange(p.id, value === '' ? undefined : parseInt(value, 10));
                }}
              >
                <option value="">{t('mixer.soundAuto', { name: p.autoSound === undefined ? '' : gmProgramName(p.autoSound) })}</option>
                {GM_PROGRAM_NAMES.map((name, program) => (
                  <option key={program} value={String(program)}>
                    {name}
                  </option>
                ))}
              </select>
            ) : (
              <div className="mx-spacer" />
            )}
            {onPartPanChange ? <PanSlider partId={p.id} pan={p.pan ?? 0} title={t('mixer.pan')} onCommit={(pan) => onPartPanChange(p.id, pan)} /> : <div className="mx-row" />}
            <div className="mx-faders">
              <Fader
                value={gainFor(mixer, p.id)}
                testId={`mixer-volume-${p.id}`}
                title={t('mixer.volume')}
                onChange={(percent) => onMixerChange(setPartVolume(mixer, p.id, percent / 100))}
              />
              <Meter level={levels.parts.get(p.id) ?? 0} testId={`mixer-meter-${p.id}`} />
            </div>
            <div className="mx-buttons">
              <button type="button" className="mx-btn mx-mute" data-testid={`mixer-mute-${p.id}`} aria-pressed={muted} title={t('mixer.mute')} onClick={() => onMixerChange(setMuted(mixer, p.id, !muted))}>
                M
              </button>
              <button type="button" className="mx-btn mx-solo" data-testid={`mixer-solo-${p.id}`} aria-pressed={solo} title={t('mixer.solo')} onClick={() => onMixerChange(setSolo(mixer, p.id, !solo))}>
                S
              </button>
            </div>
            <div className="mx-name" title={p.name}>
              {p.name}
            </div>
          </div>
        );
      })}

      {metronome && (
        <div data-testid="mixer-metronome" className="mx-strip mx-narrow">
          <div className="mx-spacer" />
          <div className="mx-row" />
          <div className="mx-faders">
            <Fader value={metronome.level} testId="mixer-metronome-volume" title={t('mixer.metronomeVolume')} onChange={(percent) => metronome.onLevelChange(percent / 100)} />
          </div>
          <div className="mx-buttons">
            <button type="button" className="mx-btn mx-on" data-testid="mixer-metronome-toggle" aria-pressed={metronome.on} title={t('toolbar.metronomeHint')} onClick={metronome.onToggle}>
              🎼
            </button>
          </div>
          <div className="mx-name">{t('toolbar.metronome')}</div>
        </div>
      )}

      {master && (
        <div data-testid="mixer-master" className="mx-strip mx-narrow">
          <div className="mx-spacer" />
          <div className="mx-row" />
          <div className="mx-faders">
            <Fader value={master.volume} testId="mixer-master-volume" title={t('toolbar.volume')} onChange={(percent) => master.onVolumeChange(percent / 100)} />
            <Meter level={master.muted ? 0 : levels.master * master.volume} testId="mixer-master-meter" />
          </div>
          <div className="mx-buttons">
            <button type="button" className="mx-btn mx-mute" data-testid="mixer-master-mute" aria-pressed={master.muted} title={t('toolbar.mute')} onClick={master.onToggleMute}>
              {master.muted ? '🔇' : '🔊'}
            </button>
          </div>
          <div className="mx-name mx-master">{t('mixer.master')}</div>
        </div>
      )}

      {onClose && (
        <button type="button" className="mx-close" data-testid="mixer-close" onClick={onClose} title={t('mixer.close')} aria-label={t('mixer.close')}>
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
