# M27 – Part extraction

## Goal
Give a player the sheet of his own part, without the others.

## Decision (no real choice for the owner)
The parts dialog has an **Extract** button on every part of a score with two or more parts. It downloads the part as a `.sfscore`
file (the native format). The open score is not touched. The player's file opens like any score, so printing, PDF and the other
exports use the ways that already exist; nothing new to maintain.

## What the extracted score holds (`extractPart`, `src/core/partExtraction.ts`)
- the chosen part with all its staves, notes, slurs, hairpins, octave lines and so on;
- every measure with its tempo, rehearsal and navigation marks, key and time signatures, barlines (the layout is made again for one part);
- a new score id; the title becomes "<title> – <part name>";
- no groups (a brace or bracket over several parts means nothing for one part);
- only the manual layout overrides of this part's notes.
The source score is a copy source only and is never changed. File name: `<title>-<part>.sfscore`.

## Not in this milestone
One-click PDF of all parts at once; page breaks of the full score are not carried over.

## Tests
`tests/core/m27_part_extraction.test.ts` (PE1–PE7, B881–B887).
