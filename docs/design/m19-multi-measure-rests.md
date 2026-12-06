# M19: multi-measure rests

Status: BUILT 06.12.2026 (roadmap `roadmap-m17-m29.md`; decided by the project lead, no open choice).

**What:** a score setting "Boş ölçü dizilerini tek çok ölçülük susta birleştir" (Eser bilgileri, default off). When on, two
or more empty measures in a row are drawn as one: a thick bar on the middle line with a serif at each end and the number of
measures above the staff. It is a **view**: the score keeps all its measures (`layoutSettings.multiMeasureRests`, drawing
only); the layout works on a collapsed copy (`src/layout/multiRest.ts`), which carries a layout-only `multiRestCount`.

**A run** is made of measures where every staff of every part holds only a plain bar rest (no text, fermata, chord symbol,
dynamic ...) in one voice, with no clef change, no tempo, rehearsal mark, repeat start, volta, pickup length or system/page
break of its own, and the same time and key signature as the first of the run. A measure with a repeat end or an end
barline closes the run (the merged measure takes that barline). A run of one measure is drawn as the ordinary rest. In a
score with several staves every staff must be empty, so the columns of a system stay aligned.

**Editing:** the merged measures cannot be clicked or reached by the cursor; turn the setting off to enter notes in them
(the dialog hint says so). Entering a note elsewhere splits the run by itself.

**Not in M19:** MusicXML `<multiple-rest>` (the setting is not written; MusicXML keeps every measure), ABC `Z` on export
(still written as plain rests), playback needs nothing (all measures are there), a user-chosen break inside a run.

**Tests:** MR1-MR6 (`tests/layout/m19_multi_measure_rests.test.ts`, B820-B825).
