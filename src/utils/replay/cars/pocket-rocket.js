// Pocket Rocket (22_toy_car): a tiny toy roadster: a long low bonnet, an open cockpit behind a low windscreen with a
// seat, and a tall block over the tail. Sized by its track (0.73 m), so widths here are large shares of it.
import { pair } from './shapes.js'

export const POCKET_ROCKET = {
  belt: 0.38, roof: [-0.65, 0.0], top: 0.7, size: [1.73, 0.73, 0.7],
  wheels: { radius: 0.125, width: 0.158, at: [-0.517, 0.562] },
  parts: [
    { profile: [[-0.97, 0.11], [0.97, 0.11], [1.0, 0.16], [1.0, 0.28], [0.95, 0.3], [0.8, 0.34], [0.5, 0.39],
                [0.33, 0.39], [-0.65, 0.38], [-0.97, 0.38], [-0.98, 0.2]], across: 0.94, shade: 'body' },
    { profile: [[0.32, 0.37], [0.34, 0.37], [0.02, 0.52], [0.0, 0.52]], across: 0.77, shade: 'glass' },   // windscreen
    { box: [-0.6, -0.15, 0.38, 0.42, 0.6], shade: 'seat' },
    { box: [-0.65, -0.55, 0.38, 0.55, 0.6], shade: 'seat' },                    // seat back
    { box: [-0.97, -0.72, 0.38, 0.7, 0.88], shade: 'body' },                    // the tall tail
    { box: [1.0, 1.005, 0.11, 0.17, 0.47], shade: 'grille' },
    ...pair([0.995, 1.005, 0.2, 0.26, 0.22], 0.3, 'headlight'),
    ...pair([-0.985, -0.975, 0.25, 0.33, 0.12], 0.3, 'tailLight'),
    ...pair([0.08, 0.18, 0.37, 0.42, 0.14], 0.43, 'body') ],                   // mirrors
}
