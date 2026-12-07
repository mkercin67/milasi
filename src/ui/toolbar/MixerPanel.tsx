// SPDX-License-Identifier: GPL-3.0-or-later
import React from 'react';
import { useI18n } from '../i18n';
import { mapListNavigationKey } from '../keymap';
import { GM_DRUM_KEYS, TURKISH_DRUM_SUGGESTIONS, drumKeyName } from '../../core/drumSounds';
import { gmProgramName, searchSounds } from '../../playback/gmNames';
import { MixerState, gainFor, isAudible, setMuted, setPartVolume, setSolo } from '../../playback/mixer';
import { MeterLevels, NO_LEVELS } from '../../playback/meters';
import { useMeterLevels } from '../app/useMeterLevels';

export interface MixerPart {
  id: string;
  name: string;
  /** The sound the user chose for the part (General MIDI program), if any. */
  sound?: number;
  /** The sound MiLaSi chooses by itself for the part; shown as "Automatic (name)". Absent for a drum part. */
  autoSound?: number;
  /** A drum part (M24): the General MIDI drum key every note plays. */
  drumKey?: number;
  /** A percussion part: its list also offers the Turkish rhythm instruments and the drum kit sounds. */
  percussion?: boolean;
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
  /** Chooses one drum sound for every note of a part (M24). */
  onPartDrumChange?: (partId: string, key: number) => void;
  /** Sets the pan of a part (-1..1, 0 is the centre); absent: the pan sliders are not shown. */
  onPartPanChange?: (partId: string, pan: number) => void;
  /** Level meters; absent or all zero: the meters stay empty. */
  levels?: MeterLevels;
  /** The metronome strip: switch and volume. */
  metronome?: { on: boolean; level: number; onToggle: () => void; onLevelChange: (level: number) => void; /** Name of the click sound, shown on top of the strip. */ soundLabel?: string };
  /** The master strip: the volume of everything, its mute and the meter of the mix. */
  master?: { volume: number; muted: boolean; onVolumeChange: (volume: number) => void; onToggleMute: () => void; /** Name of the sound source (MuseScore General, the user's file, the built-in synth), shown on top of the strip. */ soundLabel?: string };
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
.mx-sound{display:block;white-space:nowrap;overflow:hidden}
.mx-label{height:26px;line-height:24px;padding:0 6px;font-size:12px;text-align:center;color:#33465c;background:#e9edf2;border:1px solid #d0d7e0;border-radius:3px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.mx-pop{position:fixed;z-index:50;width:250px;display:flex;flex-direction:column;background:#fff;border:1px solid #98a6b7;border-radius:5px;box-shadow:0 6px 18px rgba(20,38,58,.28);overflow:hidden}
.mx-pop-search{margin:6px;padding:5px 8px;font:inherit;font-size:13px;border:1px solid #98a6b7;border-radius:3px;outline:none}
.mx-pop-search:focus{border-color:#3b82f6;box-shadow:0 0 0 2px rgba(59,130,246,.25)}
.mx-pop-list{overflow-y:auto;padding:0 0 4px}
.mx-opt{display:block;width:100%;padding:4px 10px;font:inherit;font-size:13px;text-align:left;color:#14263a;background:transparent;border:none;cursor:pointer}
.mx-opt.mx-active{background:#dbeafe}
.mx-opt.mx-selected{font-weight:700}
.mx-opt.mx-auto{border-bottom:1px solid #e2e8f0;color:#1d4ed8}
.mx-pop-empty{padding:8px 10px;font-size:13px;color:#64748b}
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

/**
 * The sound of a part: a button with the name of the sound; it opens a small window with a search box (English and
 * Turkish names) above a list; "Automatic" stays at the top. Arrow keys move, Enter chooses, Escape closes.
 */
interface SoundEntry {
  id: string;
  program?: number;
  drumKey?: number;
  text: string;
}

export const SoundPicker: React.FC<{
  partId: string;
  sound?: number;
  autoSound?: number;
  /** The drum key of a drum part (M24). */
  drumKey?: number;
  /** Offer the Turkish rhythm instruments and the drum kit sounds even without a search. */
  percussion?: boolean;
  onChange: (sound: number | undefined) => void;
  /** Without it the list has program sounds only. */
  onDrumChange?: (key: number) => void;
  initialOpen?: boolean;
}> = ({
  partId,
  sound,
  autoSound,
  drumKey,
  percussion = false,
  onChange,
  onDrumChange,
  initialOpen = false,
}) => {
  const { t } = useI18n();
  const [open, setOpen] = React.useState(initialOpen);
  const [query, setQuery] = React.useState('');
  const [active, setActive] = React.useState(0);
  const [anchor, setAnchor] = React.useState<{ left: number; bottom: number; maxHeight: number } | undefined>(undefined);
  const button = React.useRef<HTMLButtonElement>(null);
  const popup = React.useRef<HTMLDivElement>(null);

  const autoLabel = autoSound === undefined ? t('mixer.soundAutoPlain') : t('mixer.soundAuto', { name: gmProgramName(autoSound) });
  const drumLabel = (key: number): string => t('mixer.soundDrum', { name: drumKeyName(key) });
  const label = drumKey !== undefined ? drumLabel(drumKey) : sound === undefined ? autoLabel : gmProgramName(sound);
  // The entries: "automatic" first, then (for a percussion part, or when searching) the Turkish rhythm instruments and the
  // drum kit sounds that match, then the General MIDI sounds that match the search.
  const q = query.trim().toLowerCase();
  const showDrums = onDrumChange !== undefined && (percussion || drumKey !== undefined || q !== '');
  const turkish: SoundEntry[] = showDrums
    ? TURKISH_DRUM_SUGGESTIONS.map((x) => ({ id: `k${x.key}-${x.id}`, drumKey: x.key, text: `${t(`dialog.parts.turkish.${x.id}`)} (${x.key})` })).filter((e) => e.text.toLowerCase().includes(q))
    : [];
  const kit: SoundEntry[] = showDrums
    ? GM_DRUM_KEYS.map((k) => ({ id: `k${k.key}`, drumKey: k.key, text: drumLabel(k.key) })).filter((e) => e.text.toLowerCase().includes(q))
    : [];
  const entries: SoundEntry[] = [
    { id: 'auto', text: autoLabel },
    ...turkish,
    ...searchSounds(query).map((program) => ({ id: String(program), program, text: gmProgramName(program) })),
    ...kit,
  ];
  const isSelected = (entry: SoundEntry): boolean =>
    entry.drumKey !== undefined ? entry.drumKey === drumKey : drumKey === undefined && entry.program === sound;

  React.useEffect(() => {
    if (!open) return undefined;
    const outside = (e: PointerEvent): void => {
      const target = e.target as Node | null;
      if (target && (popup.current?.contains(target) || button.current?.contains(target))) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  // The sound in use is scrolled into view when the list opens: it can be far down the list.
  React.useEffect(() => {
    if (!open) return;
    const chosen = popup.current?.querySelector('[aria-selected="true"]') as { scrollIntoView?: (o: { block: string }) => void } | null;
    chosen?.scrollIntoView?.({ block: 'center' });
  }, [open]);

  const openPopup = (): void => {
    const rect = button.current?.getBoundingClientRect();
    if (rect) setAnchor({ left: Math.max(4, Math.min(rect.left, window.innerWidth - 258)), bottom: window.innerHeight - rect.top + 4, maxHeight: Math.max(180, rect.top - 12) });
    setQuery('');
    setActive(0);
    setOpen(true);
  };

  const choose = (entry: SoundEntry): void => {
    setOpen(false);
    if (entry.drumKey !== undefined) onDrumChange?.(entry.drumKey);
    else onChange(entry.program);
    button.current?.blur();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>): void => {
    const action = mapListNavigationKey(e);
    if (action === 'next') {
      e.preventDefault();
      setActive((a) => Math.min(entries.length - 1, a + 1));
    } else if (action === 'previous') {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (action === 'choose') {
      e.preventDefault();
      // With a search the first sound found is highlighted; without one, "automatic" or the entry the arrows moved to.
      const entry = entries[Math.min(active, entries.length - 1)];
      if (entry) choose(entry);
    } else if (action === 'close') {
      e.preventDefault();
      setOpen(false);
      button.current?.focus();
    }
    // The program has keys of its own (entering notes): while the search box has the focus they stay out of it.
    e.stopPropagation();
  };

  return (
    <>
      <button
        type="button"
        ref={button}
        className="mx-sound"
        data-testid={`mixer-sound-${partId}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('mixer.sound')}
        title={`${t('mixer.sound')}: ${label}`}
        onClick={() => (open ? setOpen(false) : openPopup())}
      >
        {label}
      </button>
      {open && (
        <div
          ref={popup}
          className="mx-pop"
          data-testid={`mixer-sound-popup-${partId}`}
          style={anchor ? { left: anchor.left, bottom: anchor.bottom, maxHeight: anchor.maxHeight } : { left: 8, bottom: 8, maxHeight: 320 }}
        >
          <input
            type="search"
            className="mx-pop-search"
            data-testid={`mixer-sound-search-${partId}`}
            placeholder={t('mixer.soundSearch')}
            aria-label={t('mixer.soundSearch')}
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              // While searching, the first sound found is highlighted; "automatic" is one key up.
              setActive(e.target.value.trim() === '' ? 0 : 1);
            }}
            onKeyDown={onKeyDown}
          />
          <div className="mx-pop-list" role="listbox" aria-label={t('mixer.sound')}>
            {entries.map((entry, index) => {
              const selected = isSelected(entry);
              const classes = ['mx-opt', index === active ? 'mx-active' : '', selected ? 'mx-selected' : '', entry.id === 'auto' ? 'mx-auto' : ''].filter(Boolean).join(' ');
              return (
                <button
                  key={entry.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={classes}
                  data-testid={`mixer-sound-option-${partId}-${entry.id}`}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => choose(entry)}
                >
                  {entry.text}
                </button>
              );
            })}
            {entries.length === 1 && query.trim() !== '' && <div className="mx-pop-empty">{t('mixer.soundNone')}</div>}
          </div>
        </div>
      )}
    </>
  );
};

/** The mixer panel (M13-3c): one vertical strip per part, then the metronome and the master. Docked below the score. */
export const MixerDock: React.FC<MixerDockProps> = ({ open, parts, mixer, onMixerChange, onPartSoundChange, onPartDrumChange, onPartPanChange, levels = NO_LEVELS, metronome, master, onClose }) => {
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
              <SoundPicker
                partId={p.id}
                sound={p.sound}
                autoSound={p.autoSound}
                drumKey={p.drumKey}
                percussion={p.percussion}
                onChange={(sound) => onPartSoundChange(p.id, sound)}
                onDrumChange={onPartDrumChange ? (key) => onPartDrumChange(p.id, key) : undefined}
              />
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
          {metronome.soundLabel ? (
            <div className="mx-label" data-testid="mixer-metronome-sound" title={metronome.soundLabel}>
              {metronome.soundLabel}
            </div>
          ) : (
            <div className="mx-spacer" />
          )}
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
          {master.soundLabel ? (
            <div className="mx-label" data-testid="mixer-master-sound" title={master.soundLabel}>
              {master.soundLabel}
            </div>
          ) : (
            <div className="mx-spacer" />
          )}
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
