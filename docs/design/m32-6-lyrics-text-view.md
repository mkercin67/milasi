# M32-6: Read-only plain-text lyrics view

## Why

After testing a MusicXML import of a song, the owner asked for a way to see just the lyrics of a
score — useful for proofreading an import, or for reading/sharing the words without scrolling
through notation. Design discussion settled on:

- It lives as a new section inside the existing **Score Information** window (not a separate
  button or mode), since that is already the "about this piece" place in the UI.
- Line breaks: a single unbroken paragraph looked wrong even to the owner, but line breaks that
  depend on screen width or zoom would not be stable or meaningful. The score already has a
  user-controlled, layout-independent break point — `MeasureDef.systemBreakBefore` (the existing
  manual "Satır Sonu" / System Break control, M7d) — so a new lyrics line starts at every measure
  marked with it. A score with no manual system breaks still works: it just comes back as one line
  per verse, which is an honest fallback rather than a guess.

## What was built

- `src/core/lyricsText.ts` (new): `extractLyricsText(score)` walks the score once, verse by verse,
  and returns `{ verse, lines: string[] }[]` for every verse that has any text. Syllables are
  joined into words: a trailing `-` (word continues) joins the next syllable with no space, a
  trailing `_` (melisma extender) is simply dropped from the display text. A new line starts at
  each measure with `systemBreakBefore`. Pure and read-only — no change to the score, no new
  command, nothing to undo.
- `src/ui/app/modals/ScoreInfoModal.tsx`: a new "Sözler" / "Lyrics" section, shown only when the
  score has any lyrics at all, below the existing fields and above the Cancel/Save buttons. Each
  verse is its own block: a header ("Kıta N"), the reconstructed text in a small scrollable box
  (`maxHeight: 160px`, so many verses do not blow up the dialog), and a "Kopyala" / "Copy" button
  that writes the verse's text to the clipboard and shows "Kopyalandı" / "Copied" for 1.5 s.
- `src/ui/app/AppModals.tsx`: computes `extractLyricsText(score)` with `useMemo` and passes it to
  `ScoreInfoModal` as `lyricsText`. No new state, no new prop threading through `App.tsx` — this
  component already had `score`.

## Scope and trade-offs

- Read-only by design: this is a proofreading/sharing view, not a second way to edit lyrics. There
  is still exactly one way to write lyrics — lyrics mode (`U`).
- Lyrics are read across every staff/part of the score in the existing traversal order (same order
  `highestVerse` already used in `lyricVerses.ts`). For the project's actual scores (one vocal
  staff) this is exactly right. A score with lyrics on more than one staff for the same verse
  (unusual) would show them interleaved in scan order rather than kept apart — not a case this
  project needs solved now.
- The section is hidden entirely when there are no lyrics, so scores without any (most instrumental
  pieces) see no change to the Score Information window.
