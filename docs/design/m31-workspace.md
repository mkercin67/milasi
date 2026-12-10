# M31: workspace (more room for the score, keyboard help)

Status: BUILT 08.12.2026, extended 09-10.12.2026 (side panel, sectioned windows, File menu, signature colour; CI #272 green) (design agreed with the owner in chat the same night; the owner's school asks students to enter notes with the
keyboard, laptop screens are small, and a few people will try MiLaSi on a server).

**Problem:** the toolbars take about 230 px of the window, so a laptop screen shows only two systems of the score. The score is the
work, the toolbar is a tool.

**What changes (every part can be switched off; the classic look stays the default):**
1. **Focus mode** (`Ctrl+Shift+F` or the "Odak" button): hides the toolbars; the score and the status bar stay; a small button at the top
   right brings the toolbars back (same keys). Not remembered between visits (a new visit starts with the tools).
2. **Tabbed toolbar** (setting "Araç çubuğu: klasik / sekmeli", remembered): the name and the file buttons (New, Open, Save, Save as, Print, Export, Score info, About, then Undo and Redo) stay above the tabs in every tab; a tab bar with four tabs, "Düzen" (structure, measures,
   position resets), "Çalma" (playback and the sound choice), "Nota girişi" (modes, note values, voices, MIDI keyboard) and "Notasyon" (dynamics, articulations, koma signs, marks). Only the open
   tab is drawn; the settings (view, sound, workspace choices) stay next to the tab bar.
   **Side panel (third toolbar layout, "tabs + side panel"):** a panel on the left of the score. At the top, always visible, the note entry
   controls (modes, note values, voices, MIDI keyboard); below them two tabs: "Nota işaretleri" (dynamics, articulations, ties, ornaments, marks; the
   koma signs last) and "Düzen" (clef, key, time, tempo, barlines, repeats, page, measures; under the headings Eser, Çizgiler ve tekrarlar, Sayfa, Ölçü). The top has no tab bar in this layout and is one row on a laptop screen: the file buttons, play and stop, and two buttons that open a row on demand
   ("Çalma seçenekleri": tempo, volume, metronome, loop, mixer; "Ayarlar": view, toolbar layout, width, sound, zoom, language). Both rows are closed by default. The note entry part has three labelled sections with one common frame ("Kip" the modes, "Nota değeri" the note values and rests, "Ses" the voices and the
   MIDI keyboard), the text is 13 px. The notation buttons come in titled groups that fold (dynamics, articulation, ties, koma signs, lines, ornaments, text/chords/pedal, grace
   notes; the first three open by default; the open groups are remembered). The panel width (narrow 300, medium 370, wide 460, or any width
   dragged at its inner edge, 220-560; double click on the edge: medium) and its side (left or right) are settings, remembered. The panel
   can be folded to a thin
   strip (its state is not remembered), is hidden in focus mode and does not open or close with the editing mode (the marks are used in
   selection mode too, and a panel that appears and disappears would make the score jump). The buttons are the same ones, drawn into the
   panel element with a React portal from the toolbar, so no property list is repeated.
3. **Work area width** (setting "Çalışma alanı: Geniş / A4", remembered): wide fills the window (as before); A4 limits the line to the printable
   width of the score's page setup (A4 with 15 mm margins gives about 103 staff spaces), so the screen shows how a line will print.
4. **Keyboard shortcut guide** (`F1` or the keyboard button): a window with a drawn keyboard (the keys that do something with the chosen
   modifiers - none, Shift, Ctrl, Ctrl+Shift - and mode are blue; a click on a key says what it does) and the full list of the mode. It is built
   from `getCompleteKeyTable()` in `src/ui/keymap.ts` (`src/ui/shortcutGuide.ts`), so it cannot drift from the real shortcuts; a test checks that
   every action of the table has an English and a Turkish description.

**Keys are physical** (as everywhere): the guide shows the keycap of the user's layout when the browser can tell (`getKeycapLabel`).

**Score information window:** the fields are in titled sections (piece; layout; Turkish music, shown only with the Turkish tools), one label and control style; the new-score window and the other file windows are wide with columns, so they fit a laptop screen without a scroll bar.

**Look (M32 start):** the New, Open, Save as, Print, Export, Score info and About buttons are in a "Dosya ▾" menu (drawn always, hidden while closed; closes on a pick or a click outside); Save stays on the bar. The signature colour is a deep sea green (`src/ui/brand.ts`, #0f766e) for the name, the menu button, the Play button, the tab underlines and the main button of the windows (Create, Save); selection stays blue.

**Printable keyboard sheet (M32):** the shortcut window has a "Yazdır" button. It prints an A4 sheet through a hidden frame (the print dialog also saves a PDF): page 1 draws the keyboard twice (note entry, selection; every key shows its action plain and with Shift) and lists the Ctrl shortcuts, page 2 is a how-to guide of eight short sections (`guide.s1..s8` in the locale files, Turkish and English). The sheet is built from the key table (`src/ui/keyboardSheet.ts`), so it cannot drift from the real shortcuts. The sheet is A4 landscape (page 1: note entry keyboard; page 2: selection keyboard and the Ctrl list; page 3: the guide). The same how-to guide is a second view ("Nasıl yapılır") of the shortcut window on screen. The File menu also closes with Escape.

**Not in M31:** a dark theme; a user-defined toolbar.

**Tests:** WS1-WS15 in `tests/ui/m31_workspace.test.tsx` (keys, preferences, A4 width, tabs, descriptions, guide lookup, guide window). Rows B918-B932 in
`m7b-traceability.json`.
