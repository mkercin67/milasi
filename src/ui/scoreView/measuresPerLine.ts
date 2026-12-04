// SPDX-License-Identifier: GPL-3.0-or-later
import type { LayoutOptions } from '../../layout/types';

/** A line may take one more measure when its measures together need at most 15 percent less than their natural width. */
export const COMPRESS_LIMIT = 0.85;

/** The layout options of the "measures per line" setting of the continuous view; 0 (automatic) keeps the old line breaks. */
export function measuresPerLineOptions(measuresPerLine: number): Pick<LayoutOptions, 'maxMeasuresPerSystem' | 'compressLimit'> {
  return measuresPerLine >= 1 ? { maxMeasuresPerSystem: measuresPerLine, compressLimit: COMPRESS_LIMIT } : {};
}
