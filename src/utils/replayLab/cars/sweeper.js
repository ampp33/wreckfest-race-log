// Sweeper (37_european): an 80s European four-door built rough: a grille between wide headlights, raised panels on
// the bonnet, a flat boot, and chrome bumpers. Sized by its track, so the wheels sit where the game's do.
import { pair } from './shapes.js'

export const SWEEPER = {
  belt: 1.0, roof: [-0.42, 0.17], top: 1.4, size: [4.56, 1.6, 1.4],
  wheels: { radius: 0.321, width: 0.233, rearWidth: 0.235, at: [-0.524, 0.663] },
  parts: [
    { profile: [[-0.98, 0.28], [0.97, 0.28], [1.0, 0.49], [1.0, 0.84], [0.95, 0.89], [0.85, 0.93], [0.6, 0.97],
                [0.41, 1.0], [-0.66, 1.03], [-0.75, 0.99], [-0.95, 0.99], [-1.0, 1.0], [-1.0, 0.58]],
      across: 1.04, shade: 'body' },
    { profile: [[-0.67, 1.01], [0.41, 0.97], [0.15, 1.32], [-0.4, 1.34], [-0.46, 1.29]], across: 0.85, shade: 'glass' },
    { box: [-0.42, 0.17, 1.32, 1.38, 0.8], shade: 'body' },                     // roof panel
    ...pair([0.4, 0.59, 0.97, 1.03, 0.26], 0.31, 'body'),                      // raised bonnet panels
    { box: [0.97, 1.01, 0.47, 0.6, 1.03], shade: 'chrome' },                    // bumpers
    { box: [-1.01, -0.97, 0.53, 0.72, 0.91], shade: 'chrome' },
    { box: [1.0, 1.005, 0.6, 0.79, 0.56], shade: 'grille' },
    ...pair([1.0, 1.005, 0.6, 0.79, 0.23], 0.39, 'headlight'),
    ...pair([-1.005, -1.0, 0.74, 0.88, 0.25], 0.3, 'tailLight'),
    ...pair([0.24, 0.29, 0.89, 1.05, 0.08], 0.5, 'body') ],                    // mirrors
}
