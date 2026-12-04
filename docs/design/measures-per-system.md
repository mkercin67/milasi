# Measures per system in the continuous view (design note)

Status: CLOSED 05.12.2026 (owner: "kabul", CI #199 green). Was: APPROVED 05.12.2026 ("kabul", all recommendations). Progress: M16-1 layout done (options `maxMeasuresPerSystem`, `compressLimit`; tests MPS1-MPS8, B608-B615); a system that was filled by squeezing stays squeezed, also the last one, because it would overflow otherwise. M16-2 view: done (width cap 1800 px, setting "Satırda ölçü" default 4 kept in the browser, tests MPL1-MPL3, B616-B618); the owner checked his scores and accepted. Written 05.12.2026, at the owner's wish: "at 100% in the full view, make 4 measures per line the standard".

## 1. What was measured

On the owner's "Sen Dökme Gözyaşını" (4 parts, dense measures with sixteenths and lyrics), `layoutScore` gives these measures per system for a score width in staff spaces (1 staff space is 10 px at 100%):

| Width | 100 sp (1000 px, today's cap) | 120 sp | 140 sp | 155 sp | 170 sp | 200 sp |
|---|---|---|---|---|---|---|
| Measures per system | 2 to 3 | 3 | 4 (sometimes 3) | 4 to 5 | 4 to 5 | 5 to 7 |

So the two causes are: (1) the score width is **capped at 1000 px** (`MAX_SCORE_WIDTH_PX` in `useScoreVirtualization.ts`, from M9b) although the window is 1883 px wide; (2) the number of measures per line is only "as many as fit", never a chosen number. Spacing is never compressed (a system is only stretched to fill the line), so a dense measure keeps its natural width.

## 2. Decisions (D1 to D6), recommended

- **D1 Width:** the score may use the whole scroll area, capped at 1800 px (180 sp at 100%) so a line does not become unreadably long on a very wide screen. Narrower windows shrink it as today. (Test m9b_view_width changes with it.)
- **D2 The setting "Satırda ölçü" (measures per line):** a choice in the view settings next to the zoom: **Otomatik, 2, 3, 4, 5, 6; the default is 4.** It is the **most** a line may hold: a line gets the chosen number of measures if they fit, fewer if they do not. "Otomatik" is today's behaviour (as many as fit). It is a view setting like the zoom: kept in the browser, never in the score file.
- **D3 Small compression (so 4 fit on a normal screen):** when the next measure does not fit at its natural width, the line may still take it if all its measures together need at most **15 percent** less than their natural width (limit 0.85, one constant). Measured: at 120 sp (1200 px) the owner's score then gets 4 per line instead of 3. Below that the line stays shorter. If a score looks too tight, the limit is one number to change.
- **D4 What stays as it is:** manual line breaks ("Satır Sonu") and page breaks still start a line; the last line is not stretched; the page view, print and PDF keep their own page layout (the new setting is only for the continuous view); the music's own spacing rules (minimum space between columns) do not change.
- **D5 Where the code changes:** `layoutScore` gets two options (`maxMeasuresPerSystem`, `compressLimit`) and its line-breaking loop and the justification (a ratio below 1 is allowed up to the limit); the cache key of a system includes both; `ScoreView` passes them; `useScoreVirtualization` (width cap); the zoom-style setting in `ToolbarSettings` and `i18n/context` (storage); en/tr texts.
- **D6 Tests:** with N = 4 no system has more than 4 measures and the others are as before; Otomatik gives exactly today's breaks (the existing layout tests stay green); a forced break and a last system are kept; compression never goes below the limit and never applies to the last system; the same score and settings give the same layout (determinism); the width cap function; the setting is remembered and restored.

## 3. Steps

- MS-1 layout: the two options, breaking and compression, tests (no UI yet).
- MS-2 view: width cap, the setting and its storage, i18n; the owner looks at it on his scores (Sen Dökme Gözyaşını, the Bach and Mozart fixtures) at 75, 100 and 150 percent and says if the compression is too tight.

## 4. What the owner decides

1. Is "most 4 per line, default 4" right, or should the default be Otomatik (the setting still exists)?
2. Compression limit 0.85 (recommended) or none?
3. Width cap 1800 px (recommended) or the whole window?

Reply "kabul" for the recommendations as written.
