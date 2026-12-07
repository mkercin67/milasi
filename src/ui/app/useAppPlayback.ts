// SPDX-License-Identifier: GPL-3.0-or-later
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pitch, Score } from '../../core/model';
import {
  AudioEngine,
  EMPTY_MIXER,
  FakeEngine,
  MixerState,
  Player,
  PreviewPlayer,
  SwitchableEngine,
  indexedDbSoundFontStore,
  pruneMixer,
  readSoundSource,
  writeSoundSource,
  type SoundSource,
  type SoundStatus,
} from '../../playback';
import { createSoundEngine } from './soundEngines';
import { setTempo, Command } from '../../core/commands';
import { setPartPan, setPartSound, setPartSoundChoice } from '../../core/ensembleCommands';
import { eventsInRange, type Selection } from '../../core/selection';
import { DEFAULT_PRACTICE, type PracticeSettings } from '../toolbar/PracticePanel';

export interface UseAppPlaybackParams {
  score: Score;
  selectedEventId: string | null;
  /** The editor selection: with the loop on, a range selection is the range that repeats. */
  selection?: Selection;
  executeCommand: (cmd: Command) => Score;
}

/** How long after the first touch the sounds start loading, in milliseconds. */
const WARM_UP_DELAY_MS = 400;

interface AudioTestWindow extends Window {
  __audioLog?: unknown[];
  __audioEngine?: AudioEngine;
}

export function useAppPlayback({
  score,
  selectedEventId,
  selection,
  executeCommand,
}: UseAppPlaybackParams) {
  const [soundStatus, setSoundStatus] = useState<SoundStatus>({ phase: 'idle' });
  const [soundSource, setSoundSource] = useState<SoundSource>(() => initialSoundSource());
  const [customSoundName, setCustomSoundName] = useState<string | undefined>(undefined);
  const [audioEngine] = useState<AudioEngine>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('audio') === 'fake') {
        const fake = new FakeEngine();
        const testWin = window as unknown as AudioTestWindow;
        testWin.__audioLog = fake.logs;
        testWin.__audioEngine = fake;
        return fake;
      }
    }
    return new SwitchableEngine(
      (source, progress) => createSoundEngine(source, progress, indexedDbSoundFontStore),
      initialSoundSource(),
      setSoundStatus
    );
  });
  const soundEngine = audioEngine instanceof SwitchableEngine ? audioEngine : undefined;

  // The name of the SoundFont the user loaded earlier, if the browser still has it.
  useEffect(() => {
    if (!soundEngine) return;
    let cancelled = false;
    indexedDbSoundFontStore.load().then(
      (file) => {
        if (!cancelled) setCustomSoundName(file?.name);
      },
      () => undefined
    );
    return () => {
      cancelled = true;
    };
  }, [soundEngine]);

  const [player] = useState<Player>(() => new Player(score, audioEngine));
  const [previewPlayer] = useState<PreviewPlayer>(() => new PreviewPlayer(audioEngine));

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [activePlaybackEventIds, setActivePlaybackEventIds] = useState<string[]>([]);
  const [playbackSeconds, setPlaybackSeconds] = useState<number>(0);
  const [volume, setVolume] = useState<number>(0.8);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [previewSound, setPreviewSound] = useState<boolean>(() => previewPlayer.enabled);

  const [mixer, setMixer] = useState<MixerState>(EMPTY_MIXER);
  // M11-4: speed, loop, count-in and metronome (playback settings, like the mixer)
  const [practice, setPractice] = useState<PracticeSettings>(DEFAULT_PRACTICE);

  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const isPausedRef = useRef(isPaused);
  isPausedRef.current = isPaused;

  useEffect(() => {
    player.setScore(score);
    const nextPlaying = player.state === 'playing';
    const nextPaused = player.state === 'paused';
    if (nextPlaying !== isPlayingRef.current) {
      setIsPlaying(nextPlaying);
    }
    if (nextPaused !== isPausedRef.current) {
      setIsPaused(nextPaused);
    }
  }, [score, player]);

  // M7c-8: the mixer is a playback setting; drop entries of parts that no longer exist.
  useEffect(() => {
    setMixer((prev) => {
      const next = pruneMixer(prev, score.parts.map((p) => p.id));
      const same =
        next.muted.size === prev.muted.size && next.solo.size === prev.solo.size && next.volume.size === prev.volume.size;
      return same ? prev : next;
    });
  }, [score.parts]);

  useEffect(() => {
    player.setMixer(mixer);
  }, [player, mixer]);

  useEffect(() => {
    player.setSpeed(practice.speed);
    player.setLoop(practice.loop);
    player.setCountIn(practice.countIn ? 1 : 0);
    player.setMetronome(practice.metronome);
    player.setMetronomeLevel(practice.metronomeLevel ?? 1);
  }, [player, practice]);

  useEffect(() => {
    const unsub = player.onPosition((pos) => {
      const nextPlaying = player.state === 'playing';
      const nextPaused = player.state === 'paused';
      setIsPlaying((prev) => (prev === nextPlaying ? prev : nextPlaying));
      setIsPaused((prev) => (prev === nextPaused ? prev : nextPaused));
      setActivePlaybackEventIds((prev) => {
        if (prev.length === 0 && pos.activeEventIds.length === 0) return prev;
        if (
          prev.length === pos.activeEventIds.length &&
          prev.every((id, idx) => id === pos.activeEventIds[idx])
        ) {
          return prev;
        }
        return pos.activeEventIds;
      });
      setPlaybackSeconds((prev) => (prev === pos.seconds ? prev : pos.seconds));
    });
    return () => {
      unsub();
      player.dispose();
    };
  }, [player]);

  const handleTogglePlay = useCallback(() => {
    if (player.state === 'playing') {
      player.pause();
      setIsPlaying(false);
      setIsPaused(true);
    } else if (player.state === 'paused') {
      player.resume();
      setIsPlaying(true);
      setIsPaused(false);
    } else {
      // With the loop on, a range selection is the range that repeats (M11-4).
      let started: Promise<void>;
      const range = practice.loop && selection?.kind === 'range' ? eventsInRange(score, selection) : [];
      if (range.length >= 2) {
        started = player.playRange(range[0].id, range[range.length - 1].id);
      } else {
        started = player.play(selectedEventId ?? undefined);
      }
      started.then(() => {
        setIsPlaying(player.state === 'playing');
        setIsPaused(player.state === 'paused');
      });
    }
  }, [player, selectedEventId, selection, score, practice.loop]);

  const handleStop = useCallback(() => {
    player.stop();
    setIsPlaying(false);
    setIsPaused(false);
    setActivePlaybackEventIds([]);
    setPlaybackSeconds(0);
  }, [player]);

  // M14b-2: the sounds start loading at the first touch of the page (a browser lets audio start only after one), so
  // most of the time they are ready when "Çal" is pressed. A short delay keeps the first click from stuttering.
  useEffect(() => {
    if (!soundEngine || typeof window === 'undefined') return undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const warmUp = (): void => {
      window.removeEventListener('pointerdown', warmUp, true);
      window.removeEventListener('keydown', warmUp, true);
      timer = setTimeout(() => {
        soundEngine.ready().catch(() => undefined);
      }, WARM_UP_DELAY_MS);
    };
    window.addEventListener('pointerdown', warmUp, true);
    window.addEventListener('keydown', warmUp, true);
    return () => {
      window.removeEventListener('pointerdown', warmUp, true);
      window.removeEventListener('keydown', warmUp, true);
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [soundEngine]);

  const applySoundSource = useCallback(
    (source: SoundSource) => {
      if (!soundEngine) return;
      player.stop();
      setIsPlaying(false);
      setIsPaused(false);
      setActivePlaybackEventIds([]);
      setPlaybackSeconds(0);
      soundEngine.setSource(source);
      // the user has just touched the page, so the new sounds can load at once
      soundEngine.ready().catch(() => undefined);
      setSoundSource(source);
      writeSoundSource(typeof window === 'undefined' ? undefined : window.localStorage, source);
    },
    [soundEngine, player]
  );

  const handleChooseSoundSource = useCallback(
    (kind: SoundSource['kind']) => {
      if (kind === 'custom') {
        if (customSoundName !== undefined) applySoundSource({ kind: 'custom', name: customSoundName });
      } else {
        applySoundSource({ kind });
      }
    },
    [applySoundSource, customSoundName]
  );

  const handleLoadSoundFile = useCallback(
    async (file: File): Promise<boolean> => {
      try {
        await indexedDbSoundFontStore.save({ name: file.name, data: await file.arrayBuffer() });
      } catch {
        return false;
      }
      setCustomSoundName(file.name);
      applySoundSource({ kind: 'custom', name: file.name });
      return true;
    },
    [applySoundSource]
  );

  const handleRemoveSoundFile = useCallback(() => {
    indexedDbSoundFontStore.remove().catch(() => undefined);
    setCustomSoundName(undefined);
    if (soundSource.kind === 'custom') applySoundSource({ kind: 'standard' });
  }, [applySoundSource, soundSource.kind]);

  const handleChangeTempo = useCallback(
    (bpm: number) => {
      if (player.state !== 'idle') {
        player.stop();
      }
      executeCommand(setTempo(0, { bpm }));
    },
    [player, executeCommand]
  );

  /** Chooses the sound of a part (M13-3b); playback stops so the new sound is heard from the next start. */
  const handleChangePartSound = useCallback(
    (partId: string, sound: number | undefined) => {
      if (player.state !== 'idle') player.stop();
      // A drum part (M24) goes back to a program sound through the one command that clears the drum key too.
      const drum = score.parts.find((p) => p.id === partId)?.drumKey !== undefined;
      executeCommand(drum ? setPartSoundChoice(partId, sound === undefined ? 'auto' : `p:${sound}`) : setPartSound(partId, sound));
    },
    [player, executeCommand, score]
  );

  /** Gives every note of a part one drum sound (M24); playback stops so the new sound is heard from the next start. */
  const handleChangePartDrum = useCallback(
    (partId: string, key: number) => {
      if (player.state !== 'idle') player.stop();
      executeCommand(setPartSoundChoice(partId, `k:${key}`));
    },
    [player, executeCommand]
  );

  /** Sets the pan of a part (M13-3c). Playback goes on: a pan change alone does not stop it. */
  const handleChangePartPan = useCallback(
    (partId: string, pan: number) => {
      executeCommand(setPartPan(partId, pan));
    },
    [executeCommand]
  );

  /** The levels of the meters at this moment (M13-3c). */
  const getLevels = useCallback(() => player.levelsNow(), [player]);

  const handleVolumeChange = useCallback(
    (vol: number) => {
      setVolume(vol);
      audioEngine.setVolume(isMuted ? 0 : vol);
    },
    [audioEngine, isMuted]
  );

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      audioEngine.setVolume(next ? 0 : volume);
      return next;
    });
  }, [audioEngine, volume]);

  const handleTogglePreviewSound = useCallback(() => {
    setPreviewSound((prev) => {
      const next = !prev;
      previewPlayer.enabled = next;
      return next;
    });
  }, [previewPlayer]);

  const handlePreviewPitches = useCallback(
    (pitches: Pitch[]) => {
      if (previewSound && pitches.length > 0) {
        previewPlayer.previewPitches(pitches);
      }
    },
    [previewSound, previewPlayer]
  );

  return {
    player,
    previewPlayer,
    audioEngine,
    isPlaying,
    isPaused,
    activePlaybackEventIds,
    playbackSeconds,
    volume,
    isMuted,
    previewSound,
    mixer,
    setMixer,
    practice,
    setPractice,
    handleTogglePlay,
    handleStop,
    handleChangeTempo,
    handleChangePartSound,
    handleChangePartDrum,
    handleChangePartPan,
    getLevels,
    handleVolumeChange,
    handleToggleMute,
    handleTogglePreviewSound,
    handlePreviewPitches,
    soundSettings: soundEngine
      ? {
          source: soundSource,
          status: soundStatus,
          customName: customSoundName,
          onChooseSource: handleChooseSoundSource,
          onLoadFile: handleLoadSoundFile,
          onRemoveFile: handleRemoveSoundFile,
        }
      : undefined,
  };
}

/** `?sound=builtin` forces the built-in sounds (for tests and for trouble); otherwise the remembered choice. */
function initialSoundSource(): SoundSource {
  if (typeof window === 'undefined') return readSoundSource(undefined);
  if (new URLSearchParams(window.location.search).get('sound') === 'builtin') return { kind: 'builtin' };
  return readSoundSource(window.localStorage);
}
