// SPDX-License-Identifier: GPL-3.0-or-later
/** What the About dialog says (M14b-1). The third-party list follows THIRD_PARTY_LICENSES.md; a test keeps them equal. */

export const APP_NAME = 'MiLaSi';
export const APP_FULL_NAME = 'Melodic Layout Studio';
export const APP_LICENSE = 'GPL-3.0-or-later';
export const REPO_URL = 'https://github.com/mkercin67/milasi';
export const OWNER_NAME = 'Murat Kerçin';

export interface ThirdPartyEntry {
  name: string;
  license: string;
}

export const THIRD_PARTY: readonly ThirdPartyEntry[] = [
  { name: 'Bravura (SMuFL)', license: 'SIL OFL 1.1' },
  { name: 'react', license: 'MIT' },
  { name: 'react-dom', license: 'MIT' },
  { name: 'immer', license: 'MIT' },
  { name: 'spessasynth_lib', license: 'Apache-2.0' },
  { name: 'spessasynth_core', license: 'Apache-2.0' },
  { name: 'stb-vorbis', license: 'Apache-2.0' },
  { name: 'fflate', license: 'MIT' },
  { name: 'wasm-media-encoders', license: 'MIT' },
  { name: 'LAME (inside wasm-media-encoders)', license: 'LGPL-2.0-or-later' },
  { name: '@swc/helpers', license: 'Apache-2.0' },
  { name: 'MuseScore_General.sf3 (asset)', license: 'MIT' },
  { name: 'tone', license: 'MIT' },
  { name: 'standardized-audio-context', license: 'MIT' },
  { name: 'automation-events', license: 'MIT' },
  { name: 'scheduler', license: 'MIT' },
  { name: 'tslib', license: '0BSD' },
  { name: 'loose-envify', license: 'MIT' },
  { name: 'js-tokens', license: 'MIT' },
  { name: '@babel/runtime', license: 'MIT' },
  { name: 'opentype.js (build tool)', license: 'MIT' },
];
