# M21: tuplets (bracket, other ratios, unequal groups)

Status: M21a BUILT 06.12.2026; M21b (unequal groups) next. Roadmap `roadmap-m17-m29.md`; decided by the project lead.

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

## M21b (next): unequal groups
Group detection by summed nominal duration instead of "same value", entry over the rest slots of a group, validator rule.

**Tests:** TB1-TB6 (`tests/layout/m21_tuplet_bracket.test.ts`, B834-B839).
