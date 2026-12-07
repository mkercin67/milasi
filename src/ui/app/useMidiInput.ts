// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Listens to the MIDI keyboards the browser can see (M28, Web MIDI). The keys pressed together are handed over as one group,
 * lowest first. Nothing is requested from the browser until `enabled` is true.
 */
import { useEffect, useRef, useState } from 'react';
import { KeyGrouper, parseMidiMessage } from '../../io/midiInput';

type MidiStatus = 'off' | 'unsupported' | 'denied' | 'on';

interface MidiInputState {
  status: MidiStatus;
  /** Names of the keyboards found (empty while none is plugged in). */
  devices: string[];
}

interface MidiPortLike {
  name?: string | null;
  state?: string;
  onmidimessage: ((e: { data: Uint8Array | null }) => void) | null;
}
interface MidiAccessLike {
  inputs: { forEach: (cb: (port: MidiPortLike) => void) => void };
  onstatechange: (() => void) | null;
}

export function useMidiInput(enabled: boolean, onGroup: (keys: number[]) => void): MidiInputState {
  const [state, setState] = useState<MidiInputState>({ status: 'off', devices: [] });
  const handler = useRef(onGroup);
  handler.current = onGroup;

  useEffect(() => {
    if (!enabled) {
      setState({ status: 'off', devices: [] });
      return;
    }
    const request = (navigator as unknown as { requestMIDIAccess?: () => Promise<MidiAccessLike> }).requestMIDIAccess;
    if (typeof request !== 'function') {
      setState({ status: 'unsupported', devices: [] });
      return;
    }
    let cancelled = false;
    let access: MidiAccessLike | null = null;
    const grouper = new KeyGrouper((keys) => handler.current(keys));
    const attach = (): void => {
      if (!access) return;
      const names: string[] = [];
      access.inputs.forEach((port) => {
        if (port.state === 'disconnected') return;
        names.push(port.name ?? 'MIDI');
        port.onmidimessage = (e) => {
          const msg = parseMidiMessage(e.data);
          if (msg && msg.type === 'on') grouper.push(msg.key);
        };
      });
      setState({ status: 'on', devices: names });
    };
    request
      .call(navigator)
      .then((a) => {
        if (cancelled) return;
        access = a;
        a.onstatechange = attach;
        attach();
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'denied', devices: [] });
      });
    return () => {
      cancelled = true;
      grouper.dispose();
      if (access) {
        access.onstatechange = null;
        access.inputs.forEach((port) => {
          port.onmidimessage = null;
        });
      }
    };
  }, [enabled]);

  return state;
}
