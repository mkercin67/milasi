# Third-party material that is not source code of MiLaSi

MiLaSi is GPL-3.0-or-later. This file records everything that comes from elsewhere and is **not** an npm package (those are checked by `scripts/checkLicenses.mjs`): the files, where they came from, their licence, and how they were verified. A file enters the repository only after an entry here exists (docs/CORPUS_POLICY.md, section 5).

## MuseScore_General.sf3 (the standard sound of playback, M13)

| | |
|---|---|
| File | `public/soundfonts/MuseScore_General.sf3` |
| Version | MuseScore_General v0.2 (the licence file is dated 13 May 2020) |
| Size | 39,900,972 bytes |
| SHA-256 | `5b85b6c2c61d10b2b91cddd41efcce7b25cd31c8271d511c73afafbef20b6fa3` |
| Source | downloaded by the project owner from musescore.org (the SoundFonts page of MuseScore) on 03.12.2026 |
| Licence | MIT. Compatible with GPL-3.0-or-later |
| Licence texts | `public/soundfonts/MuseScore_General_License.md` (copyright notices and the MIT text; they must travel with the file), `public/soundfonts/MuseScore_General_Changelog.md` |

Copyright holders named in the licence file: Frank Wen (Fluid R3, 2000-2002, 2008), Michael Cowgill (mono conversion, 2014-2017), S. Christian Collins (adaptation for MuseScore_General, 2018-2020), Ethan Winer (Temple Blocks, 2002), Michael Schorsch (Drumline Cymbals, 2016). According to the Debian copyright file of the same SoundFont, parts are CC0 or public domain (MuseScore Drumline samples, Splendid Grand Piano, Community Edition samples); all of it is under MIT or more permissive terms.

Verified on 03.12.2026 by the project lead, on the exact file:
- the RIFF size in the header matches the file size (the file is complete), the form type is `sfbk`, SoundFont version 3.1;
- the info text inside the file reads: name "MuseScore_General v0.2", engineers "Frank Wen, Michael Cowgill & S. Christian Collins", comment "Released under the MIT license. Please see MuseScore_General-License.md", copyright "Frank Wen 2000-02, Michael Cowgill 2014-17, S. Christian Collins 2018-20", which agrees with the licence file;
- the MIT text and the notices are in the licence file next to it.

Not verified: the file `MuseScore_General_Sample_Sources.csv` that the licence file mentions (sample by sample sources) is not in the repository. The MIT notice stays readable for users: the licence file is served with the sound file, and the credit is the tooltip of the sound selection in the toolbar (`toolbar.soundCredit`; the program has no About dialog yet; when one exists the notice goes there too).

The size is larger than the 35.9 MB the MuseScore handbook gives for an older build; the file is the one the owner downloaded and its header and licence are consistent. A different build needs a new entry, a new checksum in `scripts/checkSoundFiles.mjs`, and a new verification.

## spessasynth_lib and what it brings (SoundFont player, M13-2)

npm packages, all checked by `scripts/checkLicenses.mjs` (pinned by `package-lock.json`):

| Package | Version | Licence |
|---|---|---|
| spessasynth_lib | 4.4.12 | Apache-2.0 |
| spessasynth_core | 4.4.15 | Apache-2.0 |
| stb-vorbis | 0.0.8 (declared as `latest` by spessasynth_core; the lock file fixes the version) | Apache-2.0 |
| fflate | 0.8.3 | MIT |

`spessasynth_core` is a direct dependency since M13-4 (the WAV render uses it in the main thread). All calls of the library are in `src/playback/spessaSynth.ts`. The audio worklet of the library (`spessasynth_processor.min.js`) is served as a build asset.

## wasm-media-encoders and LAME (MP3 export, M29)

| Package | Version | Licence |
|---|---|---|
| wasm-media-encoders | 0.7.0 | MIT |
| LAME (compiled to WebAssembly inside it) | see package | LGPL-2.0-or-later |
| @swc/helpers (transitive) | 0.5.24 | Apache-2.0 |

The package is loaded with a dynamic `import()` in `src/playback/mp3.ts` only when the user exports an MP3, so it is a separate
chunk of about 130 KB (66 KB compressed) and the first screen does not carry it. Its MIT licence is checked by
`scripts/checkLicenses.mjs`; LAME's LGPL is recorded here and in `THIRD_PARTY_LICENSES.md` because the script reads only the
wrapper's `package.json`. LGPL-2.0-or-later and GPL-3.0-or-later combine: MiLaSi is GPL-3.0-or-later with its full source public, and
the encoder is used unchanged. The patents on the MP3 format expired in 2017.

Considered and not chosen: `lamejs` (LGPL-3.0, pure JavaScript; last released 2021, known circular-import problems with bundlers).
