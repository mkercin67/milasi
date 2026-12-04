// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useState } from 'react';
import { MeterLevels, NO_LEVELS } from '../../playback/meters';

/** Redraw interval of the meters in milliseconds (about 30 times a second). */
export const METER_FRAME_MS = 33;

/**
 * The levels for the meters of the mixer panel: read about 30 times a second while `active`, zero otherwise. The state
 * is kept by the component that draws the meters, so only the panel is drawn again, not the whole program.
 */
export function useMeterLevels(getLevels: () => MeterLevels, active: boolean): MeterLevels {
  const [levels, setLevels] = useState<MeterLevels>(NO_LEVELS);
  useEffect(() => {
    if (!active) {
      setLevels(NO_LEVELS);
      return undefined;
    }
    let frame = 0;
    let last = 0;
    let stopped = false;
    const step = (now: number): void => {
      if (stopped) return;
      if (now - last >= METER_FRAME_MS) {
        last = now;
        setLevels(getLevels());
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
    };
  }, [getLevels, active]);
  return levels;
}
