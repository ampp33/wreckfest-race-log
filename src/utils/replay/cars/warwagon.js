// Warwagon (24_american): a big American estate: a long square bonnet with a grille between wide headlights, a long
// flat roof to an upright tailgate window with a lip over it, and wide chrome bumpers. Sized by its track, so the
// wheels sit where the game's do.
import { lamps, pair } from './shapes.js'

export const WARWAGON = {
  belt: 0.96, roof: [-0.92, 0.21], top: 1.54, size: [5.44, 1.86, 1.54],
  wheels: { radius: 0.343, width: 0.276, at: [-0.456, 0.623] },
  parts: [
    { profile: [[-0.98, 0.23], [0.97, 0.23], [1.0, 0.35], [1.0, 0.58], [0.93, 0.6], [0.93, 0.9], [0.85, 0.92],
                [0.6, 0.95], [0.38, 0.96], [-0.94, 0.97], [-0.96, 0.5]], across: 1.05, shade: 'body' },
    { profile: [[-0.93, 0.95], [0.38, 0.94], [0.2, 1.36], [-0.9, 1.36]], across: 0.91, shade: 'glass' },
    { box: [-0.92, 0.21, 1.35, 1.41, 0.88], shade: 'body' },                    // roof panel
    { box: [-0.88, -0.79, 1.41, 1.54, 0.63], shade: 'body' },                   // lip over the tailgate
    { box: [0.97, 1.01, 0.35, 0.58, 1.12], shade: 'chrome' },                   // bumpers
    { box: [-1.01, -0.97, 0.29, 0.49, 1.13], shade: 'chrome' },
    { box: [0.93, 0.935, 0.6, 0.87, 0.55], shade: 'grille' },
    ...lamps([0.94, 0.74, 0.065], [-0.42, -0.33, 0.33, 0.42], 'headlight'),     // each headlight: two round ones
    ...pair([-0.965, -0.955, 0.55, 0.9, 0.1], 0.45, 'tailLight') ],
}
