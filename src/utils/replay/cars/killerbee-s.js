// KillerBee S (02_european): the KillerBee as a rally car: a deep air dam, extra spotlights beside the headlights, an
// engine grille in the tail, wider wheels and mirrors; no lip over the tail. Sized by its track, so the wheels sit
// where the game's do.
import { lamps, pair } from './shapes.js'

export const KILLERBEE_S = {
  belt: 0.88, roof: [-0.37, 0.24], top: 1.32, size: [3.56, 1.43, 1.32],
  wheels: { radius: 0.272, width: 0.22, at: [-0.503, 0.604] },
  parts: [
    { profile: [[-0.96, 0.19], [0.97, 0.19], [1.0, 0.3], [1.0, 0.46], [0.95, 0.5], [0.95, 0.8], [0.85, 0.84],
                [0.6, 0.88], [0.45, 0.9], [-0.77, 0.88], [-0.85, 0.84], [-0.97, 0.83], [-0.96, 0.3]],
      across: 1.05, shade: 'body' },
    { profile: [[-0.77, 0.87], [0.46, 0.9], [0.26, 1.27], [-0.35, 1.27], [-0.58, 1.15]], across: 0.8, shade: 'glass' },
    { box: [-0.37, 0.24, 1.27, 1.32, 0.78], shade: 'body' },                    // roof panel
    { box: [0.97, 1.01, 0.3, 0.46, 0.9], shade: 'chrome' },                     // bumpers
    { box: [-1.0, -0.96, 0.43, 0.56, 0.83], shade: 'chrome' },
    ...lamps([0.96, 0.68, 0.1], [-0.36, 0.36], 'headlight'),                    // big round headlights
    ...lamps([0.96, 0.55, 0.045], [-0.2, 0.2], 'headlight'),                    // spotlights
    { box: [-0.975, -0.97, 0.53, 0.62, 0.5], shade: 'grille' },                 // engine grille
    ...lamps([-0.975, 0.63, 0.05], [-0.33, 0.33], 'tailLight'),                 // small round tail lights beside it
    ...pair([0.29, 0.36, 0.82, 0.93, 0.08], 0.49, 'body') ],                   // mirrors
}
