# M21: tuplets (bracket, other ratios, unequal groups)

Status: M21a and M21b BUILT 06.12.2026. Roadmap `roadmap-m17-m29.md`; decided by the project lead.

## M21a (built)
**Bracket.** A tuplet group that is not fully beamed (it holds a rest, or a note of quarter value or longer) gets a bracket:
a line over the group (under it when the stems point down) with a short hook at each end pointing toward the notes, and a
gap in the middle that holds the number. A fully beamed group keeps the number alone (as before, M7c-2b). The bracket is
drawn by the overlay that draws slurs and hairpins (`layoutTupletBrackets`, thin filled rectangles), in the screen view,
the page view and the print.

**Ratios.** The palette has a ratio box next to the tuplet button: 2:3 (duplet), 3:2, 4:3, 5:4, 6:4. The model, the number
and the validator already accepted 2 to 9. 7 and 9 are not offered, and `planEnter` refuses any ratio whose slot does not
fall on the tick grid (the grid is 960 per quarter, which has no factor 7): a septuplet or nonuplet would make a bar that
does not add up. Fixing that needs a finer grid and is outside this milestone (KNOWN_ISSUES).

**Not drawn:** the ratio as text ("5:4"); only the number is drawn, as in most editions.

## M21b (built): unequal groups
**What:** a tuplet group may hold events of different values: a quarter and an eighth in a triplet, or an eighth, two
sixteenths and an eighth. The group still lasts `normal` units; it is complete when its written lengths add up to `actual`
equal plain units (`src/core/tupletGroups.ts`).

**Where a group begins:** the first event of a group carries `tupletStart: true` (model field on the event). Entry sets it,
deleting a note keeps it on the rest that replaces it. Without it (MusicXML and ABC imports, older scores) the first
complete prefix of a same-ratio run ends the group; the older rule "three equal events, then the next group" is a special
case of that. Reason for the mark: an eighth and a sixteenth alone already are a valid triplet group, so without it a group
that was refined could not be told from two groups.

**Entry:** with a ratio chosen, enter a value on a REST slot of a group of the same ratio: the new event takes the rests it
covers inside that group, and what is left of the last rest is filled with rests of the same ratio (no dots). Refused when
the value runs past the end of the group, covers a note, or leaves a remainder that is not a sum of plain values.
Example: eighth triplet, enter a quarter on the second slot gives eighth + quarter; enter a sixteenth gives eighth,
sixteenth, sixteenth rest, eighth rest.

**Beams and brackets:** a beam group never crosses the edge of a tuplet group; number and bracket follow the same groups.
MusicXML and ABC output keep their earlier behaviour for unequal groups (ABC writes `(p:q:r`, MusicXML marks the run);
the round trip of an unequal group is not verified (KNOWN_ISSUES).

**Tests:** TB1-TB6 (`tests/layout/m21_tuplet_bracket.test.ts`, B834-B839), UG1-UG7 (`tests/core/m21_unequal_tuplets.test.ts`, B840-B846).
