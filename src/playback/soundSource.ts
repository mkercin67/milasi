// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Which sounds playback uses (M13): the standard SoundFont that comes with MiLaSi, the built-in synth, or a SoundFont
 * file the user loaded. A playback setting only; it is not saved in the score.
 */
export type SoundSource = { kind: 'standard' } | { kind: 'builtin' } | { kind: 'custom'; name: string };

export const DEFAULT_SOUND_SOURCE: SoundSource = { kind: 'standard' };

/** Reads a stored value; anything that is not a valid source gives the standard one. */
export function parseSoundSource(value: unknown): SoundSource {
  if (typeof value !== 'object' || value === null) return DEFAULT_SOUND_SOURCE;
  const v = value as { kind?: unknown; name?: unknown };
  if (v.kind === 'builtin') return { kind: 'builtin' };
  if (v.kind === 'custom' && typeof v.name === 'string' && v.name.trim() !== '') return { kind: 'custom', name: v.name.trim().slice(0, 120) };
  return DEFAULT_SOUND_SOURCE;
}

/** Whether the source needs a SoundFont file to be loaded before it can play. */
export function usesSoundFont(source: SoundSource): boolean {
  return source.kind !== 'builtin';
}
