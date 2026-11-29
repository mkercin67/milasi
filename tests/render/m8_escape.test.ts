// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * M8-1: renderSvgToString escapes every string that can come from a score file.
 */
import { describe, expect, it } from 'vitest';
import { setScoreMetadata } from '../../src/core/commands';
import { createEmptyScore } from '../../src/core/factory';
import { layoutScore } from '../../src/layout/layoutScore';
import { escapeXml, renderSvgToString } from '../../src/render/renderSvg';

const HOSTILE = `<script>alert(1)</script> & "q" 'a' <img src=x onerror=alert(2)>`;

describe('M8-1: SVG string escaping', () => {
  it('ES1: escapeXml turns the five XML special characters into entities and leaves other text alone', () => {
    expect(escapeXml(`a & b < c > d "e" 'f'`)).toBe('a &amp; b &lt; c &gt; d &quot;e&quot; &#39;f&#39;');
    expect(escapeXml('Méditation ♭ ünï')).toBe('Méditation ♭ ünï');
  });

  it('ES2: a hostile title and composer never produce markup in the SVG string', () => {
    let score = createEmptyScore({ measures: 2 });
    score = setScoreMetadata({ title: HOSTILE, composer: HOSTILE }).apply(score);
    const svg = renderSvgToString(layoutScore(score, { width: 90 }), { staffSpacePx: 10, score });
    expect(svg).not.toContain('<script');
    expect(svg).not.toContain('<img');
    expect(svg).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;q&quot;');
  });

  it('ES3: an ordinary title is written as it is (no double escaping)', () => {
    let score = createEmptyScore({ measures: 1 });
    score = setScoreMetadata({ title: 'Tom & Jerry', composer: 'A. B.' }).apply(score);
    const svg = renderSvgToString(layoutScore(score, { width: 90 }), { staffSpacePx: 10, score });
    expect(svg).toContain('Tom &amp; Jerry');
    expect(svg).not.toContain('&amp;amp;');
  });
});
