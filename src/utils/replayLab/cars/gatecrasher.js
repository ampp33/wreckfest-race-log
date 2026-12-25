// Gatecrasher (14_american): a big 80s two-door coupe: long square bonnet, formal roof with a small rear window,
// a full-width grille with headlights at its ends, and chrome bumpers. Sized by its track, so the wheels sit
// where the game's do.
import { lamps, pair } from './shapes.js'

export const GATECRASHER = {
  belt: 0.97, roof: [-0.42, 0.08], top: 1.35, size: [5.26, 1.83, 1.35],
  wheels: { radius: 0.344, width: 0.274, at: [-0.523, 0.612] },
  parts: [
    { profile: [[-0.98, 0.25], [0.98, 0.25], [1.0, 0.41], [1.0, 0.53], [0.97, 0.56], [0.97, 0.88], [0.9, 0.9],
                [0.6, 0.93], [0.3, 0.97], [-0.6, 1.02], [-0.7, 0.97], [-0.95, 0.9], [-1.0, 0.88], [-1.0, 0.43]],
      across: 1.04, shade: 'body' },
    { profile: [[-0.62, 1.0], [0.3, 0.96], [0.08, 1.3], [-0.4, 1.3], [-0.47, 1.24]], across: 0.8, shade: 'glass' },
    { box: [-0.42, 0.08, 1.29, 1.35, 0.75], shade: 'body' },                    // roof panel
    { box: [0.97, 1.01, 0.25, 0.56, 1.0], shade: 'chrome' },                    // bumpers
    { box: [-1.01, -0.97, 0.32, 0.59, 0.98], shade: 'chrome' },
    { box: [0.97, 0.975, 0.58, 0.86, 0.52], shade: 'grille' },
    ...lamps([0.98, 0.72, 0.11], [-0.33, 0.33], 'headlight'),                   // big round lights at the grille's ends
    ...pair([-1.005, -1.0, 0.58, 0.83, 0.1], 0.43, 'tailLight'),
    ...pair([0.15, 0.19, 0.86, 1.04, 0.1], 0.5, 'body') ],                     // mirrors
}
