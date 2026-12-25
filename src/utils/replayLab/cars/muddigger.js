// MudDigger (25_american): a lifted square SUV: a tall flat bonnet and full-width grille, a hard top running the full
// length to an upright tailgate window with a small lip over it, chrome bumpers and big mirrors. Sized by its
// track, so the wheels sit where the game's do.
import { lamps, pair } from './shapes.js'

export const MUDDIGGER = {
  belt: 1.25, roof: [-0.95, 0.21], top: 1.84, size: [4.61, 1.88, 1.84],
  wheels: { radius: 0.365, width: 0.299, at: [-0.513, 0.665] },
  parts: [
    { profile: [[-0.98, 0.37], [0.97, 0.37], [1.0, 0.44], [1.0, 1.11], [0.95, 1.16], [0.6, 1.19], [0.4, 1.25],
                [-0.93, 1.22], [-0.97, 0.68]], across: 0.98, shade: 'body' },
    { profile: [[-0.94, 1.2], [0.41, 1.23], [0.2, 1.69], [-0.93, 1.69]], across: 0.86, shade: 'glass' },
    { box: [-0.95, 0.21, 1.68, 1.74, 0.85], shade: 'body' },                    // roof panel
    { box: [-0.92, -0.81, 1.74, 1.84, 0.6], shade: 'body' },                    // lip over the tailgate
    { box: [0.97, 1.01, 0.44, 0.66, 0.98], shade: 'chrome' },                   // bumpers
    { box: [-1.01, -0.97, 0.46, 0.68, 0.98], shade: 'chrome' },
    { box: [1.0, 1.005, 0.66, 1.04, 0.62], shade: 'grille' },
    ...lamps([1.01, 0.91, 0.09], [-0.37, 0.37], 'headlight'),
    ...pair([-0.98, -0.97, 0.75, 1.1, 0.06], 0.45, 'tailLight'),
    ...pair([0.13, 0.29, 0.98, 1.35, 0.1], 0.48, 'dark') ],                    // mirrors
}
