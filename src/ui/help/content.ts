/** Every word HELP says. Each entry id is also the `data-help` tag on its control, so SHOW ME can find it and
 *  `coverage.test.tsx` can check that no control is left without help. A new control isn't done until it has one. */

export type HelpView = 'steps' | 'bass' | 'arrange' | 'export' | 'projects'

/** How an entry draws its key: a cap in one of the panel's colours, plain label text, or a computer key. */
export interface KeyLook {
  label: string
  look: 'sand' | 'dark' | 'go' | 'sel' | 'text' | 'kbd'
}

export interface HelpEntry {
  id: string
  name: string
  keys: KeyLook[]
  text: string
  /** the view the control lives on, when it is on one view only */
  view?: HelpView
  /** said by SHOW ME when the control isn't on screen */
  absent?: string
}

export interface HelpArea {
  id: string
  title: string
  entries: HelpEntry[]
  noShowMe?: boolean
}

export interface GuideStep {
  n: number
  name: string
  text: string
  /** entries SHOW ME tries in order; the first one on screen wins */
  show: string[]
}

/** jargon an entry must not use (PRODUCT.md: no jargon) */
export const BANNED_WORDS = ['quantize', 'quantise', 'ADSR', 'bus', 'transient', 'envelope', 'sample rate', 'velocity', 'DAW', 'MIDI']

const NEEDS_BREAK = 'THIS SHOWS UP ONCE A BREAK IS LOADED.'
const EMPTY_SCREEN = 'THIS IS ON THE EMPTY SCREEN. PRESS EJECT TO GET BACK THERE.'

const sand = (label: string): KeyLook => ({ label, look: 'sand' })
const dark = (label: string): KeyLook => ({ label, look: 'dark' })
const go = (label: string): KeyLook => ({ label, look: 'go' })
const text = (label: string): KeyLook => ({ label, look: 'text' })
const kbd = (label: string): KeyLook => ({ label, look: 'kbd' })

export const GUIDE: GuideStep[] = [
  { n: 1, name: 'LOAD', text: "Press AMEN 165 on the empty screen, or drop your own drum break on the cartridge. Press START and you'll hear it.", show: ['starters', 'load'] },
  { n: 2, name: 'CHOP', text: 'The break is already cut into slices. Click one on the waveform to hear it. If a snare is called a kick, press the right DRUM key.', show: ['waveform'] },
  { n: 3, name: 'GROOVE', text: 'Pick a groove under GROOVES. Press the lit one again for a fresh take. Click a step, then a slice, to change what it plays.', show: ['grooves'] },
  { n: 4, name: 'BASS', text: 'Press BASS. Pick a SOUND, or press LOAD to add your own bass sounds, then press ROLLER under LINE for a bassline. Click the note screen to add notes; every note fits the key.', show: ['bass-line', 'stage-bass'] },
  { n: 5, name: 'ARRANGE', text: 'Press ARRANGE. Light pattern A and drag along the bars to paint it in. Use B and C for the drop and the breakdown. The lower row of each line is the bass.', show: ['stage-arrange'] },
  { n: 6, name: 'EXPORT', text: 'Press EXPORT, type a name, press RENDER. The WAV downloads when the meter is full.', show: ['stage-export'] },
]

function area(id: string, title: string, entries: HelpEntry[], extra: Partial<HelpArea> = {}): HelpArea {
  return { id, title, entries, ...extra }
}

/** an area whose controls all live on one view */
function onView(view: HelpView, entries: HelpEntry[]): HelpEntry[] {
  return entries.map((e) => ({ ...e, view }))
}

export const AREAS: HelpArea[] = [
  area('header', 'HEADER', [
    { id: 'project', name: 'PROJECT NAME', keys: [dark('UNTITLED ▾')], text: 'The name of the tune you are working on. Press it to open PROJECTS: start a new one, rename, copy, delete, or save it as a file.' },
    { id: 'save-status', name: 'SAVED', keys: [text('SAVED')], text: 'Your work saves itself in this browser about a second after each change. NOT SAVED means the browser is refusing to keep it.' },
    { id: 'stage-steps', name: 'CHOP+GROOVE', keys: [{ label: 'CHOP+GROOVE', look: 'sel' }], text: 'The main screen: the break, its slices and the step keys where you build a groove.' },
    { id: 'stage-bass', name: 'BASS', keys: [dark('BASS')], text: 'The bassline: pick a sound or load your own, press a LINE to start from, then place notes on the note screen. Every note fits the key.' },
    { id: 'stage-arrange', name: 'ARRANGE', keys: [dark('ARRANGE')], text: 'Swaps the step keys for the whole tune, 128 bars long. Paint patterns A, B and C along it.' },
    { id: 'stage-export', name: 'EXPORT', keys: [dark('EXPORT')], text: 'Swaps in the tape recorder, which turns your tune into a WAV file you can play anywhere.' },
    { id: 'stage-later', name: 'PADS · VOCALS · EFFECTS', keys: [dark('PADS'), dark('VOCALS'), dark('EFFECTS')], text: 'Coming in a later phase. They stay dark until they work.' },
    { id: 'help', name: 'HELP', keys: [dark('HELP')], text: 'Opens this guide. The ? key does the same.' },
  ]),
  area('cartridge', 'CARTRIDGE', [
    { id: 'cartridge', name: 'BREAK CARTRIDGE', keys: [text('DROP A FILE')], text: 'Drop a drum break here: a WAV, MP3 or AIFF under 30 seconds. Its name shows on the label.' },
    { id: 'load', name: 'LOAD', keys: [dark('LOAD')], text: 'Pick a drum break file from your computer.' },
    { id: 'eject', name: 'EJECT', keys: [dark('EJECT')], text: 'Takes the break out. Your steps stay, ready for the next break.' },
  ]),
  area('waveform', 'WAVEFORM', [
    { id: 'choose-file', name: 'CHOOSE A FILE', keys: [go('CHOOSE A FILE')], text: 'Pick a drum break file from your computer, the same as LOAD.', absent: EMPTY_SCREEN },
    { id: 'starters', name: 'AMEN 165 · AMEN 170', keys: [sand('AMEN 165'), sand('AMEN 170')], text: 'Two Amen breaks that come with the machine. Press one to start without a file of your own.', absent: EMPTY_SCREEN },
    { id: 'waveform', name: 'WAVEFORM', keys: [text('THE PICTURE OF THE BREAK')], text: 'Click a slice to hear it and see which drum it is. Drag a marker between slices to move where one ends and the next starts.', absent: NEEDS_BREAK },
    { id: 'break-length', name: 'LENGTH ◀ ▶', keys: [text('LENGTH ◀ 2 BARS ▶')], text: 'How many bars the break lasts. Set it right and the break fits the tempo.', absent: NEEDS_BREAK },
    { id: 'chop', name: 'CHOP INTO', keys: [sand('8'), sand('16'), sand('32'), sand('HITS')], text: 'Cuts the break into 8, 16 or 32 equal slices, or one slice per drum hit with HITS.', absent: NEEDS_BREAK },
    { id: 'drums', name: 'DRUM', keys: [sand('KICK'), sand('SNARE'), sand('HAT'), sand('GHOST'), sand('CRASH')], text: 'Which drum the picked slice is. The machine guesses; press a key to correct it. The grooves use your answer.', absent: NEEDS_BREAK },
  ]),
  area('slice', 'SLICE', [
    { id: 'pitch', name: 'PITCH', keys: [text('PITCH')], text: 'Makes the picked step higher or lower. Higher plays faster too: the classic jungle sound.' },
    { id: 'volume', name: 'VOLUME', keys: [text('VOLUME')], text: 'How loud the picked step plays.' },
    { id: 'length', name: 'LENGTH', keys: [text('LENGTH')], text: 'Cuts the picked step short. Lower is a tighter, choppier hit.' },
    { id: 'backwards', name: 'BACKWARDS', keys: [sand('BACKWARDS')], text: 'Plays the picked step in reverse.' },
    { id: 'roll', name: 'ROLL', keys: [sand('ROLL ×1')], text: 'Repeats the hit 2, 3 or 4 times inside its step, for snare rolls and fills. Each press adds one; after ×4 it goes back to a single hit.' },
    { id: 'hear', name: 'HEAR', keys: [go('HEAR')], text: 'Plays the picked step on its own, with its settings.' },
    { id: 'reset', name: 'RESET', keys: [dark('RESET')], text: "Puts the picked step's pitch, volume, length, direction and roll back to how they started." },
  ]),
  area('tempo', 'TEMPO · SWING', [
    { id: 'tempo', name: 'TEMPO', keys: [dark('UP'), dark('DOWN')], text: 'How fast the tune goes, in beats per minute. Jungle sits around 160 to 175.' },
    { id: 'swing', name: 'SWING', keys: [dark('UP'), dark('DOWN')], text: 'Pushes every other step a little late, for a looser, rolling feel. 0 is dead straight.' },
  ]),
  area('pattern', 'PATTERN · BARS', [
    { id: 'pattern', name: 'PATTERN A B C', keys: [sand('A'), sand('B'), sand('C')], text: 'Three separate grooves. The lit one is the one you see and change. Use them for different parts of the tune.' },
    { id: 'bars', name: 'BARS', keys: [sand('1'), sand('2'), sand('4')], text: 'How long the lit pattern is: 1, 2 or 4 bars of 16 steps.' },
    { id: 'vary', name: 'VARY', keys: [go('VARY')], text: 'A random twist on the pattern you have. The first hit of each bar and the kicks on the beat stay put.' },
    { id: 'undo-redo', name: 'UNDO · REDO', keys: [dark('UNDO'), dark('REDO')], text: 'Takes back the last change, or brings it back. Cmd+Z and Shift+Cmd+Z do the same.' },
  ]),
  area('grooves', 'GROOVES', [
    { id: 'grooves', name: 'GROOVES', keys: [sand('AMEN'), sand('2-STEP'), sand('HALF'), sand('THINK')], text: "Writes a ready-made groove into the lit pattern, built from your break's own drums. Press the lit one again for a fresh take.", absent: NEEDS_BREAK },
  ]),
  area('bass', 'BASS', onView('bass', [
    { id: 'bass-sound', name: 'SOUND', keys: [text('THE LIST OF SOUNDS')], text: "Every bass sound you have: 808 SUB, then your own sounds A to Z with their home note. Click one to play it in this song; the lit one is the song's sound. Each comes back with its faders where you last left them." },
    { id: 'bass-updown', name: 'UP · DOWN', keys: [dark('UP'), dark('DOWN')], text: 'Picks the sound above or below the lit one in the list.' },
    { id: 'bass-load', name: 'LOAD', keys: [sand('LOAD')], text: 'Adds your own bass sounds from your computer: pick one file or a whole folder of them. They stay in this browser for every song. Files longer than 20 seconds are left out.' },
    { id: 'bass-remove', name: 'REMOVE', keys: [dark('REMOVE')], text: 'Takes the lit sound off the list. It asks SURE? first. A song that used it plays 808 SUB until you load the same file again. 808 SUB stays.' },
    { id: 'bass-grit', name: 'GRIT', keys: [text('CLEAN · DIRTY')], text: 'Down is clean and round. Up drives the sound harder until it growls and buzzes.' },
    { id: 'bass-filter', name: 'FILTER', keys: [text('DARK · BRIGHT')], text: 'Down is dark and muffled, up lets all the top end through. Only for your own sounds: 808 SUB is already as deep as it goes.' },
    { id: 'bass-tail', name: 'TAIL', keys: [text('SHORT · LONG')], text: 'How long each note keeps ringing after it ends. Short is tight and bouncy; long rings on.' },
    { id: 'bass-glide', name: 'GLIDE', keys: [text('QUICK · SLOW')], text: 'How slowly a SLIDE note bends into its note. It works on 808 SUB and on your own sounds.' },
    { id: 'bass-hear', name: 'HEAR', keys: [go('HEAR')], text: 'Plays the picked note, or the home note, in the lit sound with its faders.' },
    { id: 'bass-reset', name: 'RESET', keys: [dark('RESET')], text: "Puts the lit sound's faders, and ONCE or LOOP, back to how they start." },
    { id: 'bass-longnotes', name: 'LONG NOTES: ONCE · LOOP', keys: [sand('ONCE'), sand('LOOP')], text: 'What one of your own sounds does when a note is longer than the sound. ONCE plays it through once and goes quiet. LOOP keeps repeating its middle until the note ends. 808 SUB always holds as long as the note.' },
    { id: 'bass-tune', name: 'TUNE', keys: [sand('TUNE')], text: 'Plays the sound as an A together with a hum on A. Press LOWER or HIGHER until they sound like one note, then FINE to get them perfectly together. Press TUNE again to stop. The sound stays in tune in every song.' },
    { id: 'bass-note', name: 'NOTE: LOWER · HIGHER', keys: [dark('LOWER'), dark('HIGHER')], text: "Moves the sound's home note down or up by one note. Use it with TUNE playing, until the two sounds match." },
    { id: 'bass-fine', name: 'FINE: − · +', keys: [dark('−'), dark('+')], text: 'Nudges the tuning a tiny bit down or up, for when the two sounds are close but still wobble against each other.' },
    { id: 'bass-key', name: 'KEY', keys: [text('A MINOR')], text: 'The key the bass is in, at the end of the tempo row. The note screen only has notes that fit it, so nothing can sound wrong.' },
    { id: 'bass-line', name: 'LINE', keys: [sand('ROLLER'), sand('HALF'), sand('OFFBEAT'), sand('DRIFT')], text: 'Writes a whole bassline into the lit bass pattern. ROLLER rolls, HALF holds long notes, OFFBEAT bounces, DRIFT slides slowly.' },
    { id: 'note-screen', name: 'NOTE SCREEN', keys: [text('THE BLACK SCREEN OF NOTES')], text: 'One row per note, one column per step. Click an empty spot to add a note, a note to pick it, the picked note to remove it. Drag its right end to hold it longer.' },
    { id: 'note-slide', name: 'SLIDE', keys: [sand('SLIDE')], text: 'Makes the picked note bend in from the note just before it, the way a bass player slides up the neck. S does the same.' },
    { id: 'note-delete', name: 'DELETE', keys: [dark('DELETE')], text: 'Removes the picked note. The Delete key does the same.' },
  ])),
  area('steps', 'STEPS', [
    { id: 'play', name: 'START', keys: [go('START')], text: 'Plays. On CHOP+GROOVE and BASS it loops the lit patterns; on ARRANGE it plays the tune from bar 1, or the loop. Space does the same.', view: 'steps' },
    { id: 'stop', name: 'STOP', keys: [sand('STOP')], text: 'Stops, and cuts every sound at once.', view: 'steps' },
    { id: 'step-keys', name: 'STEP KEYS', keys: [sand('1'), sand('2'), sand('3'), sand('…16')], text: 'One key per sixteenth of a bar. Press one to pick it, then click a slice or press 1–8, Q–I to put a sound on it.', view: 'steps', absent: NEEDS_BREAK },
    { id: 'bar-rows', name: 'BAR ROWS', keys: [text('THE THIN ROWS ABOVE THE STEPS')], text: 'A small map of every bar in the pattern. Press a row to see that bar.', view: 'steps', absent: NEEDS_BREAK },
    { id: 'bar-keys', name: 'BAR', keys: [sand('1'), sand('2')], text: 'Which bar of the pattern the step keys (or the note screen) show.', view: 'steps', absent: NEEDS_BREAK },
  ]),
  area('arrange', 'ARRANGE', onView('arrange', [
    { id: 'arrange-bars', name: 'BARS', keys: [text('128 BARS IN 4 ROWS')], text: 'Light a pattern key, then press or drag along the bars to paint it in. Press or drag over the same pattern to clear it.' },
    { id: 'arrange-bass', name: 'BASS ROW', keys: [text('THE LOWER ROW OF EACH LINE')], text: 'The bassline, painted on its own under the drums. Press BASS on the left (or a bass bar), light a pattern, then press or drag along it.' },
    { id: 'lane-pick', name: 'BREAK · BASS', keys: [text('BREAK'), text('BASS')], text: 'Picks which row PATTERN and BARS work on. Pressing a bar on a row picks it too.' },
    { id: 'lane-mute', name: 'MUTE', keys: [sand('MUTE')], text: "Silences that row, playing and in the WAV. Press again to hear it." },
    { id: 'lane-solo', name: 'SOLO', keys: [sand('SOLO')], text: 'Plays only the rows with SOLO lit. Light it on BASS to hear the bassline alone.' },
    { id: 'lane-volume', name: 'VOLUME', keys: [text('VOLUME')], text: 'How loud that row is against the other one, playing and in the WAV.' },
    { id: 'sections', name: 'SECTIONS', keys: [text('INTRO · DROP · BREAKDOWN · OUTRO')], text: 'Press above a bar to label it. Each press moves to the next name, then back to none.' },
    { id: 'loop-row', name: 'LOOP ROW', keys: [text('THE THIN ROW ABOVE THE BARS')], text: 'Drag along it to mark a stretch of bars to loop.' },
    { id: 'loop', name: 'LOOP', keys: [dark('LOOP')], text: 'Turns the marked loop on and off. With it on, START and EXPORT use just those bars.' },
  ])),
  area('export', 'EXPORT', onView('export', [
    { id: 'file-name', name: 'FILE NAME', keys: [text('FILE NAME')], text: 'What the WAV is called. It starts as the project name.' },
    { id: 'render', name: 'RENDER', keys: [go('RENDER')], text: 'Makes the WAV, faster than playing it. The meter fills, then the file downloads by itself.' },
    { id: 'will-render', name: 'WILL RENDER', keys: [text('SONG · LOOP · PATTERN')], text: 'Which part goes into the file: the loop if LOOP is on, else the arranged tune, else the lit pattern. The readout gives the bars and length.' },
    { id: 'on-tape', name: 'ON TAPE', keys: [text('THE BAR STRIP')], text: 'The bars going into the file are lit blue.' },
    { id: 'last-export', name: 'LAST EXPORT', keys: [text('LAST EXPORT')], text: 'The file you made last, with its length and size. Problems show here in red.' },
  ])),
  area('projects', 'PROJECTS', onView('projects', [
    { id: 'project-list', name: 'PROJECT LIST', keys: [text('YOUR PROJECTS')], text: 'Every tune saved in this browser. Press one to open it.' },
    { id: 'new', name: 'NEW', keys: [sand('NEW')], text: 'Starts a fresh, empty project.' },
    { id: 'rename', name: 'RENAME', keys: [sand('RENAME')], text: 'Gives the open project a new name.' },
    { id: 'duplicate', name: 'DUPLICATE', keys: [sand('DUPLICATE')], text: 'Makes a copy of the open project, to try ideas without losing the original.' },
    { id: 'delete', name: 'DELETE', keys: [dark('DELETE')], text: 'Deletes the open project. It asks SURE? first.' },
    { id: 'export-file', name: 'EXPORT FILE', keys: [sand('EXPORT FILE')], text: 'Saves the project and its break as one .jungle file, to keep a copy or open it on another computer.' },
    { id: 'import-file', name: 'IMPORT FILE', keys: [sand('IMPORT FILE')], text: 'Opens a .jungle file as a project.' },
    { id: 'projects-close', name: 'CLOSE', keys: [dark('CLOSE')], text: 'Closes PROJECTS. Esc does the same.' },
  ])),
  area(
    'keyboard',
    'KEYBOARD',
    [
      { id: 'key-space', name: 'SPACE', keys: [kbd('SPACE')], text: 'Start and stop, from any screen.' },
      { id: 'key-undo', name: 'CMD Z', keys: [kbd('CMD'), kbd('Z')], text: 'Undo. Add Shift to redo. Ctrl works too.' },
      { id: 'key-arrows', name: 'ARROWS', keys: [kbd('←'), kbd('→')], text: 'Pick the step before or after.' },
      { id: 'key-delete', name: 'DELETE', keys: [kbd('DELETE')], text: 'Clears the picked step.' },
      { id: 'key-m', name: 'M', keys: [kbd('M')], text: 'Mutes or unmutes the picked step.' },
      { id: 'key-note', name: '← → · DELETE · S', keys: [kbd('←'), kbd('→'), kbd('S')], text: 'On the note screen: pick the note before or after, remove it with Delete, or turn its SLIDE on and off with S.' },
      { id: 'key-pads', name: '1–8 · Q–I', keys: [kbd('1–8'), kbd('Q–I')], text: 'Hear slices 1 to 16, and put that slice on the picked step.' },
      { id: 'key-help', name: '?', keys: [kbd('?')], text: 'Opens and closes HELP.' },
      { id: 'key-esc', name: 'ESC', keys: [kbd('ESC')], text: 'Closes HELP or PROJECTS, or the SHOW ME strip.' },
    ],
    { noShowMe: true },
  ),
]

const BY_ID = new Map(AREAS.flatMap((a) => a.entries.map((e) => [e.id, e] as const)))

export function entryById(id: string): HelpEntry | undefined {
  return BY_ID.get(id)
}
