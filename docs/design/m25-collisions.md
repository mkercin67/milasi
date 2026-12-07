# M25 – Collision avoidance (dynamics and hairpins)

## Problem
Dynamic signs (p, mf, sfz ...) and hairpins share the line under the staff. A hairpin that starts or ends on a note with a sign
was drawn through that sign ("p <" and "< f" overprinted).

## Rules (staff spaces)
- A hairpin starts after the right edge of the sign on its first note (+0.4) and ends before the left edge of the sign on its last note (-0.4).
  It is never shorter than 1.5; if it would be, it keeps that length and (because it then covers the sign) runs below it.
- A sign that lies under the span of a hairpin (a note in between) pushes the hairpin below it (baseline + 1.6).
- Two signs of one staff that would overprint (wide `mf`, `sfz` on quick notes) are pushed right, keeping 0.3 between them.
  A sign the user moved by hand (`dx` override) is never pushed.
- Sign widths come from a small per-letter table (p 1.35, f 1.15, m 1.95, s/z 1.0).

Text marks and note names/lyrics were already avoided (M10, H9/H10); they are unchanged.

## Not in this milestone
Collisions between dynamics and slurs, ottava lines or line marks.

## Tests
`tests/layout/m25_collisions.test.ts` (CA1–CA6, B869–B874).
