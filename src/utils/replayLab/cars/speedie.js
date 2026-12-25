// Speedie (43_european): a tiny classic city car: a short sloping bonnet with round headlights either side of a
// grille, a tall boxy glasshouse with a deep painted roof, a near-upright rear window over a stubby boot, a thin
// chrome rear bumper, and wide wheels standing out past the narrow body. Sized by its track.
import { lamps, pair } from './shapes.js'

export const SPEEDIE = {
  belt: 0.9, roof: [-0.78, 0.26], top: 1.36, size: [3.08, 1.71, 1.36],
  wheels: { radius: 0.26, width: 0.29, at: [-0.681, 0.638] },
  parts: [
    { profile: [[-0.99, 0.2], [0.97, 0.2], [1.0, 0.26], [1.0, 0.33], [0.95, 0.77], [0.85, 0.82], [0.7, 0.85],
                [0.5, 0.88], [0.45, 0.9], [-0.85, 0.92], [-0.9, 0.94], [-0.95, 0.83], [-1.0, 0.74], [-1.0, 0.31]],
      across: 0.83, shade: 'body' },
    { profile: [[-0.87, 0.9], [0.45, 0.88], [0.25, 1.22], [-0.75, 1.22], [-0.87, 1.0]], across: 0.67, shade: 'glass' },
    { box: [-0.78, 0.26, 1.21, 1.36, 0.7], shade: 'body' },                     // deep roof
    { box: [-1.01, -0.97, 0.31, 0.37, 0.7], shade: 'chrome' },                  // rear bumper
    { box: [0.99, 0.995, 0.41, 0.52, 0.57], shade: 'grille' },
    ...lamps([0.975, 0.65, 0.08], [-0.3, 0.3], 'headlight'),                     // round headlights
    ...pair([-1.005, -1.0, 0.5, 0.62, 0.045], 0.33, 'tailLight'),
    ...pair([0.32, 0.38, 0.83, 0.96, 0.11], 0.42, 'body') ],                   // mirrors
}
