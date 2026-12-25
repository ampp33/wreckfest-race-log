// KillerBee (02_european_01): a small rear-engined car: a short front with round headlights and no grille, a
// tall glasshouse, a sloping rear window over a short engine deck with a flat lip reaching back past the tail, and
// thin chrome bumpers. Sized by its track, so the wheels sit where the game's do.
import { lamps, pair } from './shapes.js'

export const KILLERBEE = {
  belt: 0.9, roof: [-0.32, 0.27], top: 1.32, size: [3.72, 1.38, 1.32],
  wheels: { radius: 0.283, width: 0.169, rearWidth: 0.188, at: [-0.433, 0.628] },
  parts: [
    { profile: [[-0.88, 0.28], [0.97, 0.28], [1.0, 0.3], [1.0, 0.49], [0.96, 0.55], [0.96, 0.8], [0.85, 0.84],
                [0.6, 0.89], [0.48, 0.92], [-0.7, 0.9], [-0.8, 0.83], [-0.87, 0.82], [-0.88, 0.55]],
      across: 1.05, shade: 'body' },
    { profile: [[-0.7, 0.88], [0.49, 0.9], [0.3, 1.27], [-0.3, 1.27], [-0.5, 1.15]], across: 0.83, shade: 'glass' },
    { box: [-0.32, 0.27, 1.27, 1.32, 0.8], shade: 'body' },                     // roof panel
    { box: [-1.0, -0.86, 0.72, 0.83, 0.85], shade: 'body' },                    // lip over the tail
    { box: [0.97, 1.01, 0.31, 0.49, 0.95], shade: 'chrome' },                   // bumpers
    { box: [-0.92, -0.86, 0.36, 0.53, 0.9], shade: 'chrome' },
    ...lamps([0.97, 0.68, 0.1], [-0.36, 0.36], 'headlight'),                    // big round headlights
    ...lamps([-0.88, 0.58, 0.05], [-0.32, 0.32], 'tailLight'),                 // small round tail lights
    ...pair([0.39, 0.45, 0.81, 0.94, 0.11], 0.503, 'body') ],                  // mirrors
}
