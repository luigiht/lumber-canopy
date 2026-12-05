/** Every control in the game, shown in Settings → Controls and on the landing page. Action names are translated where shown. */

/** Every way to control the game with a mouse and keyboard, shown in the Controls section. */
export const CONTROLS: { keys: string[]; action: string }[] = [
  { keys: ['Click', 'Tap'], action: 'Walk there' },
  { keys: ['Click a marker'], action: 'Walk to it and use it' },
  { keys: ['1', '2', '3'], action: 'Hammer, fishing rod, pickaxe' },
  { keys: ['4'], action: 'Canoe (once you’ve built it)' },
  { keys: ['I'], action: 'Inventory' },
  { keys: ['J'], action: 'Naturalist’s journal' },
  { keys: ['P'], action: 'Plants' },
  { keys: ['Space'], action: 'Reel in while fishing' },
  { keys: ['H'], action: 'Hide or show the UI (for screenshots)' },
  { keys: ['Camera button'], action: 'Photo mode: turn, tilt and zoom freely, pick the time and season, save a picture' },
  { keys: ['Drag'], action: 'Rotate the view (snaps to quarter turns)' },
  { keys: ['Q', 'E'], action: 'Rotate left or right' },
  { keys: ['Scroll', 'Pinch'], action: 'Zoom' },
  { keys: ['+', '-'], action: 'Zoom in or out' },
  { keys: ['W', 'A', 'S', 'D'], action: 'Pan (arrow keys work too)' },
  { keys: ['Right-drag', 'Two fingers'], action: 'Pan' },
  { keys: ['Esc'], action: 'Close a panel or stop fishing' },
];

/** The same, for phones and touch screens. */
export const TOUCH_CONTROLS: { keys: string[]; action: string }[] = [
  { keys: ['Tap'], action: 'Walk there' },
  { keys: ['Tap a marker'], action: 'Walk to it and use it' },
  { keys: ['Tool buttons'], action: 'Hammer, fishing rod, pickaxe' },
  { keys: ['Canoe button'], action: 'Canoe (once you’ve built it)' },
  { keys: ['Bag'], action: 'Inventory' },
  { keys: ['Book'], action: 'Naturalist’s journal' },
  { keys: ['Plant'], action: 'Plants' },
  { keys: ['Tap the bar', 'Reel in'], action: 'Reel in while fishing' },
  { keys: ['Eye'], action: 'Hide or show the UI (for screenshots)' },
  { keys: ['Camera button'], action: 'Photo mode: turn, tilt and zoom freely, pick the time and season, save a picture' },
  { keys: ['Drag'], action: 'Rotate the view (snaps to quarter turns)' },
  { keys: ['Rotate buttons'], action: 'Rotate left or right' },
  { keys: ['Pinch'], action: 'Zoom' },
  { keys: ['Two fingers'], action: 'Pan' },
  { keys: ['✕', 'Stop'], action: 'Close a panel or stop fishing' },
];
