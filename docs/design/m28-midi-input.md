# M28 – MIDI keyboard input

## Goal
A student plays the notes on a MIDI keyboard instead of typing letters.

## Decisions
- **Web MIDI** (`navigator.requestMIDIAccess`): works in Chrome and Edge. Firefox needs an add-on and Safari has none; the button
  then says so. Nothing is requested from the browser until the button is pressed (the browser asks for permission then).
- **Button** "MIDI klavye" in the toolbar (`btn-midi-input`): on/off, shows the number of keyboards found. Plugging a keyboard in or out
  while it is on is picked up.
- **What a key does:** it is sounded (like a click on the staff). In note entry mode it is also entered at the cursor with the note
  value chosen in the toolbar, exactly like a click: same fit check, same cursor step. Outside note entry mode it only sounds.
- **Chords:** keys that arrive within 45 ms of the first (`KeyGrouper`) are one note with several pitches, lowest first. A single
  note therefore appears about 45 ms after the key; not noticeable.
- **Spelling** (`pitchFromMidiKey`): a black key is a sharp, or a flat when the key signature is a flat one. White keys are always naturals.
  On a transposing staff the key is the sounding pitch and the written pitch is entered (shifted by the part's interval).
- Note on only; note off, velocity and pedals are ignored in this version.

## Not in this milestone
Note length from how long a key is held (real-time recording), rests from the pedal, velocity to dynamics, choosing between several keyboards.

## Owner to check
Played on a real keyboard in Chrome or Edge: the keys sound and enter; a chord enters as one note.

## Tests
`tests/io/m28_midi_input.test.ts` (MI1–MI6, B888–B893). The browser part (`useMidiInput`) needs a real device and is covered by the owner's check.
