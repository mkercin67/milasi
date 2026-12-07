# M26 – Style settings

## What already existed
Staff size (height of a five-line staff in mm), paper and margins are in the page setup (M7d). They are not repeated here.

## Added (score information dialog, `Score.layoutSettings`)
- **Room of the notes** `noteSpacing`: absent = normal, `'tight'` = 0.85 ×, `'wide'` = 1.25 × the room every column asks for
  (`columnSpacing`). The factor goes into the measure cache key, so changing it never shows a stale measure. More room means
  fewer measures per system, so the paged and printed views follow.
- **Typeface of the texts** `textFont`: absent = serif (Times), `'sans'` = Helvetica/Arial. A last pass (`applyTextFont`) copies the
  texts that use the serif face (tempo, marks, lyrics, title block, note names); the cached layout items are never changed.
  The width estimates of texts stay those of the serif face (a sans text can be about 10 % wider; known, small).

Both settings change the drawing only: notes, playback and file notes are unchanged. Commands: `setNoteSpacing`, `setTextFont`
(an equal value is a no-op; the last cleared setting removes `layoutSettings`). Validation: `invalid-note-spacing`,
`invalid-text-font`.

## Decisions
Two settings that are used, not a big list: a choice per kind of text, own font files and line spacing between systems wait until
someone needs them.

## Tests
`tests/layout/m26_style.test.ts` (ST1–ST6, B875–B880).
