# M31: workspace (more room for the score, keyboard help)

Status: BUILT 08.12.2026 (check and CI pending) (design agreed with the owner in chat the same night; the owner's school asks students to enter notes with the
keyboard, laptop screens are small, and a few people will try MiLaSi on a server).

**Problem:** the toolbars take about 230 px of the window, so a laptop screen shows only two systems of the score. The score is the
work, the toolbar is a tool.

**What changes (every part can be switched off; the classic look stays the default):**
1. **Focus mode** (`Ctrl+Shift+F` or the "Odak" button): hides the toolbars; the score and the status bar stay; a small button at the top
   right brings the toolbars back (same keys). Not remembered between visits (a new visit starts with the tools).
2. **Tabbed toolbar** (setting "Araç çubuğu: klasik / sekmeli", remembered): the name and the file buttons (New, Open, Save, Save as, Print, Export, Score info, About, then Undo and Redo) stay above the tabs in every tab; a tab bar with four tabs, "Düzen" (structure, measures,
   position resets), "Çalma" (playback and the sound choice), "Nota girişi" (modes, note values, voices, MIDI keyboard) and "Notasyon" (dynamics, articulations, koma signs, marks). Only the open
   tab is drawn; the settings (view, sound, workspace choices) stay next to the tab bar.
3. **Work area width** (setting "Çalışma alanı: Geniş / A4", remembered): wide fills the window (as before); A4 limits the line to the printable
   width of the score's page setup (A4 with 15 mm margins gives about 103 staff spaces), so the screen shows how a line will print.
4. **Keyboard shortcut guide** (`F1` or the keyboard button): a window with a drawn keyboard (the keys that do something with the chosen
   modifiers - none, Shift, Ctrl, Ctrl+Shift - and mode are blue; a click on a key says what it does) and the full list of the mode. It is built
   from `getCompleteKeyTable()` in `src/ui/keymap.ts` (`src/ui/shortcutGuide.ts`), so it cannot drift from the real shortcuts; a test checks that
   every action of the table has an English and a Turkish description.

**Keys are physical** (as everywhere): the guide shows the keycap of the user's layout when the browser can tell (`getKeycapLabel`).

**Not in M31:** a side panel for the marks palette (the tabs give most of the room); a dark theme; a user-defined toolbar.

**Tests:** WS1-WS7 in `tests/ui/m31_workspace.test.tsx` (keys, preferences, A4 width, tabs, descriptions, guide lookup, guide window). Rows B918-B924 in
`m7b-traceability.json`.
