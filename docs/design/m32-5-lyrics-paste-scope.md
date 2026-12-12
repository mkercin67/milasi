# M32-5: Bulk lyrics paste — staff scope and a mismatch banner

## Why

The owner tested importing a folk song (SymbTr-style MusicXML) and asked whether a dedicated
"lyrics entry wizard" (paste all lyrics, pick the vocal staff, confirm measure by measure) was
worth building. Reading the existing lyrics-mode code (`src/ui/app/useAppLyrics.ts`,
`src/core/notationCommands.ts`) showed that most of that idea already exists: pasting a whole line
of whitespace-separated syllables already distributes them across notes in order, skips the
second note of a tie (so one syllable can cover a melisma), and lets the user step note by note
with Tab/Shift+Tab to fix mistakes.

Two real gaps remained, matching what the owner's instinct pointed at:

1. **No staff scope.** `pasteLyrics` collected eligible notes across the *whole score* —
   every staff of every part, in iteration order — starting from the clicked note. For a single
   vocal staff (the project's main case) this made no visible difference, but for a grand staff
   (two-hand piano) or a multi-part score, running out of syllables mid-staff let the paste walk
   into the next staff or part's notes.
2. **No feedback on a count mismatch.** If the pasted text had more or fewer syllables than
   eligible notes, the extra syllables were silently dropped and the extra notes silently left
   without lyrics — nothing told the user.

A full per-measure confirmation wizard was judged too heavy for the project's actual need (mostly
single-staff folk song melodies, a handful of users). Instead this is the "hafif versiyon" the
owner agreed to: fix the staff boundary at the source, and add a small, dismissable warning
banner that reports a mismatch right after paste, reusing the existing step-through UI to fix it.

## What changed

- `src/core/lyricsEligibility.ts` (new): `collectLyricsPasteTargets(score, startEventId)` — the
  single staff that holds `startEventId`, in score order from there on, skipping the second note
  of a tie. Returns `[]` if the id is not found. Pure, read-only, no Immer dependency, so both the
  command and the UI layer can call it without duplicating the loop.
- `src/core/notationCommands.ts`: `pasteLyrics` now calls `collectLyricsPasteTargets` instead of
  its own whole-score loop. Behaviour for the common single-staff case is unchanged; a grand-staff
  or multi-part paste now stops at the end of the starting staff.
- `src/ui/app/useAppLyrics.ts`: `handleLyricsPaste` computes the same target list *before* calling
  the command, compares its length with the pasted syllable count, and keeps the mismatch (or
  `null`) in a new `lyricsPasteWarning` state. The warning is cleared on leaving lyrics mode or by
  a dismiss action (`handleDismissPasteWarning`).
- `src/ui/app/LyricsEditorOverlay.tsx`: an optional small banner above the existing input row,
  shown only while `pasteWarning` is set, naming the leftover count in the user's language, with a
  "×" dismiss button. No change to the overlay's layout or behaviour when there is no mismatch.
- Note-by-note stepping (`eligibleLyricsNoteIds` in `useAppLyrics.ts`) is **not** staff-scoped —
  that list is for manually arrowing through notes one at a time and deliberately still spans the
  whole score, which is unrelated to bulk paste and was not part of the reported gap.

## Not done (left for later, if a real user hits it)

- No per-measure confirmation screen.
- No UI to pick "the vocal staff" ahead of time — the staff is implied by whichever note is
  selected when the paste happens, which matches how lyrics mode already starts (select a note,
  press U).
- The banner reports a *count* mismatch only; it does not try to re-align or suggest a fix.
