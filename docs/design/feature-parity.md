# Feature parity matrix (MuseScore / Finale class, Western notation)

Status: LIVING DOCUMENT. Referenced by `docs/design/m7c-plan.md` section 8.
Scope: Western notation only. Turkish repertoire (koma, makam) is deferred to M15 and listed once at the end.
Statuses: **DONE** (on main), **PLANNED Mx** (scheduled), **GAP** (not yet scheduled, needs a decision),
**NOT PLANNED** (deliberately out of scope). The "needed by" column names the real score or user need that
motivated the row, so priorities follow use, not feature lists.

## 1. Notes, rests, rhythm
| Feature | Status | Needed by |
|---|---|---|
| Notes, rests, dots, ties, chords, beams, beam grouping | DONE | all |
| Tuplets: triplet entry, number, beaming | DONE v1 (M7c-2b); bracket and ratios 2:3 to 6:4 DONE (M21a); unequal groups DONE (M21b: refine the rest slots of a group); 7:x and 9:x are refused (tick grid) | Barge BWV 1030 m. 2 |
| Grace notes (appoggiatura, acciaccatura) | DONE v1 (M7c-3b): small notes with slash/beam/slur, entry through the main note, playback convention; single-voice measures only | Baroque flute and keyboard |
| Pickup (anacrusis) measure | DONE | BWV 1030 |
| Multi-measure rests | DONE (M19): score setting (default off) draws runs of empty measures as one bar with a number; a view, the measures stay; merged measures are not editable until the setting is turned off. Not yet: MusicXML `<multiple-rest>` | orchestral parts, flute parts |
| Cross-staff beams | NOT PLANNED | piano repertoire later |

## 2. Pitch, clef, key, meter
| Feature | Status | Needed by |
|---|---|---|
| Treble and bass clefs, key signatures, time signatures | DONE | all |
| Common time and cut time symbols | DONE (M7c-1) | BWV 772, BWV 1030 |
| C clefs (soprano, mezzo-soprano, alto, tenor, baritone), octave clefs (8vb/8va), F-clef lines 3 and 5, French violin | DONE v1 (M7c-4): toolbar "Anahtar" dialog changes the whole staff; pitches stay, only the written position changes. Key signature positions on C clefs are UNVERIFIED until compared with an IMSLP alto and tenor example; soprano, mezzo and baritone-C derive from the alto table and may touch a ledger line | viola, cello, tenor |
| Clef change inside a staff | DONE v1 (M7c-5): "Anahtar" dialog with scope whole staff or from the selected note; small clef in a bar, before the barline and as warning clef at a system end; entry by mouse, keyboard and grace notes uses the clef in force. Not carried by copy and paste; a beam is not broken by a change | K. 545 |
| Key and time change mid-score | DONE (scope: from here / whole score) | all |
| Transposing instruments (written vs sounding pitch): clarinet in B-flat and A, trumpet in B-flat, horn in F, alto and tenor sax | DONE v1 (M9b, owner checked 30.11.2026): `Part.transposition` (written to sounding, as in MusicXML); notes are stored as written; a transposing staff shows its written key (concert key per measure stays in the model); typed, clicked, ghost, grace and dragged notes use that key; playback and MIDI sound the interval; MusicXML writes written pitches and `<transpose>` and reads it back; parts dialog shows how far a part sounds from its written pitch. Not yet: concert-pitch view, paste at sounding pitch, ABC `transpose=`, part extraction | clarinet, trumpet, band parts |

## 3. Articulation, dynamics, expression
| Feature | Status | Needed by |
|---|---|---|
| Staccato, tenuto, accent, marcato | DONE | all |
| Dynamics pp to ff, sfz, fp | DONE | all |
| Hairpins (crescendo, diminuendo) | DONE v1 (M7c-2c): select a range, button "Cresc." or "Dim."; below the staff; no keyboard shortcut, no manual length or position, not cleared by "clear notations", not carried by copy-paste | Barge BWV 1030 mm. 7 and later |
| Courtesy (cautionary) accidentals: print an accidental where key and bar do not require it | DONE v1: toolbar "Hatırlatma" on the selected notes (no keyboard shortcut yet) | Barge BWV 1030 mm. 9 and 12 |
| Slur clears articulations on its side (staccato dots sit between the heads and the slur) | DONE (same-system slurs; cross-system slurs unchanged) | Barge BWV 1030 m. 3 (four staccato eighths under one slur) |
| Text expressions ("cresc.", "dolce", "espr.", "pizz.", "arco"), bowing signs (down-bow, up-bow) | DONE (M10: text marks above or below a note or rest, three styles, down-bow and up-bow; MusicXML and ABC; chord symbols and fingering came with M12) | Barge BWV 1030 (expected) |
| Tempo text and BPM | DONE (basic); styled text M10 | BWV 1030 "Andante" |
| Fermata, breath mark, caesura | DONE (M7c-2) | chorales, wind parts |
| Ornaments: trill, mordent, inverted mordent, turn | DONE v1 (M7c-3): sign above the note, toolbar only; played since M11-2 | Barge BWV 1030 m. 10, BWV 772, K. 545 |
| Trill extension line, arpeggio (roll, up, down; played as a roll), glissando (straight, wavy; not played) | DONE (M22); not in MusicXML/ABC | keyboard and string repertoire |
| Ottava lines (8va, 8vb, 15ma, 15mb) | DONE (M20): toolbar buttons over a note range; the model keeps the sounding pitch, the drawing shows the written pitch with label, dashed line and hook; mouse entry converts. MusicXML `<octave-shift>` is not written or read (M20b) | flute, piano high register |
| Fingering numbers | DONE (M12: 0-5 per tone, set by a dialog, shown above a note or beside each tone of a chord, below on bass-clef staves; MusicXML and ABC; ABC writes one finger per note, for a chord the top tone; playback ignores it; fingering of other kinds (substitution, text) is not supported) | students |
| Sampled instrument sounds (SoundFont) | DONE (M13: MuseScore General as the standard sound, or the user's own .sf2/.sf3/.dls kept in the browser; built-in synth as fallback; sound shown in the toolbar "Ses" settings; known limits in KNOWN_ISSUES.md) | all |
| Sound of each part (General MIDI program), automatic from the part name and changeable in the mixer; saved in the score and in MusicXML `<midi-program>` | DONE (M13-3b; ABC does not keep it) | ensembles, saz and wind parts |
| Audio file (WAV) export with the SoundFont, mixer and range selection applied | DONE (M13-4) | sharing, practice |
| Mixer panel with strips, level meters and pan (like the MuseScore mixer), metronome and master strips | DONE (M13-3c: meters follow the notes, not the audio; pan saved with the part and in MusicXML, not in ABC; no pan in the built-in synth) | ensembles |
| Pedal markings | DONE (M14: "Ped." with the up sign or a line, under the bottom staff of the part; a pedal change; notes ring on until the pedal comes up in playback and WAV export, controller 64 in the MIDI file; MusicXML `<pedal>` start, stop and change; ABC does not keep it; soft and sostenuto pedals and half pedal are not supported) | piano |
| Figured bass | DONE (M14: one to four figures per note or rest, numbers 1-15 with accidentals, plus and slash, set by the "Rakam" dialog and drawn under the staff; MusicXML `<figured-bass>`; ABC does not keep it; not played back as a realized accompaniment, no continuation lines) | Baroque continuo |

## 4. Structure
| Feature | Status | Needed by |
|---|---|---|
| Barlines: single, double, final, repeat | DONE | all |
| Volta endings (1st and 2nd time) | DONE (M6d model field `volta`) | all |
| Rehearsal marks, measure numbers | DONE (M10: boxed rehearsal mark of free text up to 24 characters; measure numbers at system starts are drawn) | Barge BWV 1030 (rehearsal "A"), ensemble parts |
| D.C., D.S., coda, segno, Fine, To Coda | DONE (M23): toolbar list on the selected measure, drawn, played with jumps; not in MusicXML/ABC | all |
| Staves and parts: grand staff, voices 1 to 4 | DONE | piano, SATB on two staves |
| Four-staff ensembles, groups, brackets, templates | DONE v1 (M7c-6); see KNOWN_ISSUES for bracket ends and part labels | string quartet, choir |
| Part extraction from a score | DONE v1 (M27): the parts dialog has an "Extract" button per part; it downloads that part as a score of its own (`.sfscore`), which opens, prints and exports like any score. Not yet: a part keeps the page breaks of the full score (it is laid out again), no one-click PDF of all parts | ensembles |

## 5. Text and lyrics
| Feature | Status | Needed by |
|---|---|---|
| Title, composer, subtitle | DONE | all |
| Lyrics verse 1, hyphens, melismas, polyphonic measures | DONE | vocal |
| Multi-verse lyrics | DONE v1 (M7c-7): up to 8 verses, stacked; no verse-number labels | hymns, songs |
| Plain-text lyrics view (proofreading) | DONE (M32-6): a "Sözler" section in Score Information, one copyable block per verse, lines split at manual system breaks | checking an import, sharing the words |
| Note-name layer (solfege and letter) | DONE | students |
| Chord symbols (guitar style) | DONE (M12: letter names with 15 chord kinds and a bass note, other text kept as typed; MusicXML harmony and ABC quoted chords; no chord diagrams, no Roman numerals, no transposition of the symbol, playback ignores it) | lead sheets |

## 6. Input and editing
| Feature | Status | Needed by |
|---|---|---|
| Keyboard and mouse note input, selection, copy and paste | DONE | all |
| MIDI keyboard input | DONE v1 (M28): toolbar button "MIDI klavye" (Web MIDI: Chrome and Edge); keys are sounded and, in note entry mode, entered at the cursor with the chosen note value; keys pressed within 45 ms make a chord; black keys spelled with sharps (flats in a flat key); a transposing staff gets written pitches. Not yet: note length from how long the key is held, rests from the pedal, velocity to dynamics. Not tested with a real keyboard (owner to try) | students |
| Workspace: focus mode, tabbed toolbar, A4 work width, keyboard shortcut guide | DONE v1 (M31): `Ctrl+Shift+F` hides the toolbars (not remembered); setting "toolbar: classic / tabs" and "width: wide / A4 line" (remembered in the browser); `F1` opens a window with a drawn keyboard and the list of shortcuts per mode, built from the key table. Side panel for marks, "Dosya ▾" menu, signature colour and logo since M31/M32. Not yet: dark theme, user-defined toolbar | laptop screens, school use |
| Undo and redo, autosave, save and open | DONE | all |
| Transposition (semitone, octave) | DONE | all |
| Transpose whole score by interval | DONE (M18): toolbar "Aktar", interval up or down (minor second to octave); notes, grace notes, key signatures (also custom) and chord symbols move; koma values keep their deviation; a result with no sign or outside the piano range is refused, never rounded. Koma mode (M30): the interval is counted in AEU komas (fifth 31, fourth 22, whole tone 9, own interval), see `m30-koma-transpose.md`. Not yet: selection by interval | students |
| Find and replace, select similar | NOT PLANNED | later |

## 7. Output and interoperability
| Feature | Status | Needed by |
|---|---|---|
| Browser print | DONE v1 (M8-2): toolbar "Yazdır" prints all pages of the page layout on the score's paper; owner checked on A5 landscape, 29.11.2026 | all |
| Paper sizes (A4, A5, Letter, custom), margins, staff size, landscape; system and page breaks; paged view "Sayfa" with title block, running header, page numbers | DONE v1 (M7d, read-only view; settings in the page setup dialog) | printing and teaching |
| PDF export | DONE v1 (M8-3): "save as PDF" in the browser print dialog (no library); a button that writes the file itself is not planned | printing and teaching |
| MusicXML export (.musicxml, .mxl) | DONE v1 (M9-2 to M9-4, toolbar "Dışa aktar"); owner check done 30.11.2026 | exchange with MuseScore and Finale |
| MusicXML import (.musicxml, .xml, .mxl) | DONE v1 (M9-5, "Aç" button with import report dialog); owner check done 30.11.2026 | exchange with MuseScore and Finale |
| ABC import | DONE v1 (M9-7, "Aç" button reads .abc, report dialog); owner check done 30.11.2026 | folk tunes, every application |
| ABC export | DONE v1 (M9-8, "Dışa aktar" dialog); owner check done 30.11.2026 | folk tunes, every application |
| MIDI export (.mid) | DONE v1 (M9-9, "Dışa aktar" dialog); owner check done 30.11.2026 | every application |
| Audio export (WAV) | DONE v1 (M11-5, "Dışa aktar" dialog); owner check done 02.12.2026 | students |
| Audio export (MP3) | DONE v1 (M29): "Ses (.mp3)" in the export dialog; the same render as the .wav, encoded with LAME (WebAssembly, loaded only when used) at 192 kbit/s constant. Not yet: choice of bit rate, tags (title, composer) in the file | students |
| Playback: metrical, with dynamics | DONE | all |
| Playback: repeats | DONE (M6d) | all |
| Playback: fermata pause, hairpin ramp, ornaments (trill, mordent, turn), pizz. / arco | DONE v1 (M11-1..M11-3) | all |
| Playback: speed, loop, count-in, metronome | DONE v1 (M11-4) | students |
| Per-part mute and solo, mixer | DONE v1 (M7c-8): one MIDI channel per part, mute and solo per staff | ensembles |

## 8. Engraving quality
| Feature | Status | Needed by |
|---|---|---|
| Notehead, stem, beam, slur and tie shapes | DONE (Bravura glyphs) | all |
| Skyline spacing between staves | DONE (M7b-4) | grand staff |
| Collision avoidance among text, dynamics, hairpins | DONE v1 (M25): a hairpin starts after the sign of its first note, ends before the sign of its last note and runs below a sign in between; wide signs on close notes are pushed apart; text marks and note names were already avoided. Not yet: collisions between dynamics and slurs/ottava lines | dense scores |
| Manual position overrides | DONE (position mode) | all |
| Style settings (staff size, fonts, spacing) | DONE v1 (M26): staff size was already in the page setup (M7d); the score information dialog now has the room of the notes (tight, normal, wide) and the typeface of the texts (serif, sans-serif). Not yet: a font choice per kind of text, own font files, line spacing of systems | printing |

## 9. Deferred, Turkish repertoire (M15 and later)
Koma accidentals, makam key signatures, Turkish note names for playback and microtonal playback.

## 10. How this table is used
1. Each acceptance entry (a public-domain edition entered by hand) adds the gaps it exposes to the "Needed by" column.
2. A GAP row gets a milestone only after the owner agrees the order; nothing here changes the roadmap by itself.
3. Rows marked "expected" are predictions from reading the edition. They become fact or are removed after the entry.
4. Claims about the editions stay UNVERIFIED until the owner compares them with the IMSLP page.
