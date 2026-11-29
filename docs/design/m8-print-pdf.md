# M8 — Print and PDF (design note, DRAFT for owner approval)

Status: APPROVED by the owner on 29.11.2026 (D1 to D8 and the first proposal of Q1 to Q3: browser print and "save as PDF", title block and running header printed, page range later). M8-1 DONE (CI #125). M8-2 DONE (CI #127; the owner printed the 3-page Sonata facile on A5 landscape; a first version cut the print at window height, fixed). M8-3 and M8-4: see section 6.
Builds on `m7d-pages.md` (pages are derived by `paginate`, one sheet per page by `buildPageSheet`).

## 1. Where we are

- The page view shows sheets on screen. There is no print code and no PDF export (`feature-parity.md`).
- `renderSvgToString` writes `item.text` unescaped (KNOWN_ISSUES, security note). It is used by the regression gallery and is the natural base for export, so it must be fixed first.
- The project has no PDF library. The build machine and the CI have no extra network access beyond the usual registries, so a new dependency needs an owner decision (Q1).

## 2. Goal

The owner (or Melis) presses "Yazdır" and gets exactly the pages of the page view on paper or in a PDF file: same paper size, margins, title block, running header and page numbers, with fonts that do not change from machine to machine.

## 3. Proposed decisions

| # | Decision | Proposal |
|---|----------|----------|
| D1 | First step: fix the escaping | M8-1: `renderSvgToString` escapes all text and attribute values (`&`, `<`, `>`, `"`, `'`); a test feeds hostile titles, lyrics and text. Gallery snapshots are refreshed by the owner's first test run. |
| D2 | How printing works | M8-2: browser print. A hidden print container holds one SVG sheet per page (built by `buildPageSheet`, drawn with the DOM renderer, not `innerHTML`). Print CSS: `@page { size: <paper>; margin: 0 }`, each sheet `break-after: page`, the app chrome hidden. The paper size comes from the score's page setup. |
| D3 | PDF file | M8-3: "PDF olarak kaydet" opens the same print flow with the PDF printer of the browser (no library, vector output, text stays text). A directly generated PDF file is deferred (Q1). |
| D4 | Fonts | Bravura is already loaded as a web font; print waits for `document.fonts.ready` before opening the dialog. The text font of titles stays the system serif; embedding a text font is deferred. |
| D5 | What is printed | All pages of the score as the page view shows them, not the continuous view. A one-page range ("sadece bu sayfa") is a later option. |
| D6 | Selection and cursor | No cursor, selection, playback highlight or UI colour appears in print output (a `forPrint` option of the renderer). |
| D7 | Black and white | Everything prints black on white, including coloured voices; colour printing is a later option. |
| D8 | Page-turn hints, part extraction, multi-measure rests | Stay out (M13 and a separate milestone). |

## 4. Plan

| Item | Content | Gate |
|------|---------|------|
| M8-1 | Escaping in `renderSvgToString`, hostile-text tests, KNOWN_ISSUES entry closed | tests green, gallery snapshots refreshed |
| M8-2 | `forPrint` renderer option, print container component, print CSS, toolbar button "Yazdır" | a test checks one sheet per page, `@page` size matches the paper, no UI elements inside |
| M8-3 | PDF through the print dialog, documentation for the user (which printer to choose) | owner prints a PDF of the quartet and of the Serenade and checks it |
| M8-4 | Acceptance: page count and order in print equals the page view for the eight fixtures and the quartet | tests + owner visual sign-off |

## 5. Questions for the owner

- **Q1** Is the browser's own "save as PDF" enough (no library), or do you want a button that writes a PDF file by itself, which needs a new dependency such as pdf-lib and an extra design step? Proposal: browser print first.
- **Q2** Should the title block and running header be part of the print by default? Proposal: yes, as in the page view.
- **Q3** Do you want a "page range" in the print dialog now? Proposal: later; the browser dialog already lets you choose pages.

## 6. Outcome of M8-3 and M8-4

- M8-3 (PDF): the "Yazdır" button opens the browser print dialog; choosing "PDF olarak kaydet" as the destination writes the PDF. User note: in the dialog set margins to "None" and, if the browser offers it, tick "Background graphics"; the paper size is taken from the score's page setup. No library was added.
- Bug found by the owner and fixed (CI #127): `index.html` fixes `html, body, #root` to window height with `overflow: hidden`, which cut every print after the first page. The print CSS now overrides it (test PR2).
- M8-4 acceptance: PRA1 and PRA2 (tests/ui/m8_print_acceptance.test.tsx): print sheets equal the pages of the page view in number and order for nine fixtures on A4 and A5 landscape; the paper size and the `@page` rule follow the page setup.
- Not covered (browser behaviour, checked by the owner by eye): the actual paper output.
