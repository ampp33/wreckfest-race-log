// Vandal (32_american): a full-size American van: a short bonnet with a full-width grille and stacked headlights,
// a raked windscreen under a sun visor, windows the full length of the sides, a lip at the back of the roof, twin
// rear doors with a window each, and a chrome rear bumper. Sized by its track.
import { pair } from './shapes.js'

export const VANDAL = {
  belt: 1.3, roof: [-0.9, 0.55], top: 1.96, size: [4.87, 1.84, 1.96],
  wheels: { radius: 0.35, width: 0.3, at: [-0.461, 0.688] },
  parts: [
    { profile: [[-0.98, 0.37], [0.97, 0.37], [0.98, 0.47], [0.95, 0.6], [0.95, 1.05], [0.9, 1.16], [0.8, 1.25],
                [0.74, 1.33], [0.58, 1.75], [0.55, 1.86], [-0.9, 1.86], [-0.92, 1.4], [-0.97, 0.8]],
      across: 1.03, shade: 'body' },
    { profile: [[0.72, 1.35], [0.745, 1.35], [0.6, 1.72], [0.575, 1.72]], across: 0.88, shade: 'glass' },   // windscreen
    { box: [-0.77, 0.63, 1.3, 1.7, 1.04], shade: 'glass' },                     // side windows
    ...pair([-0.935, -0.925, 1.33, 1.7, 0.29], 0.165, 'glass'),                // rear doors' windows, one in each
    { box: [0.52, 0.64, 1.7, 1.84, 0.82], shade: 'body' },                      // sun visor
    { box: [-0.76, -0.64, 1.86, 1.96, 0.79], shade: 'body' },                   // lip at the back of the roof
    { box: [-1.0, -0.96, 0.32, 0.56, 1.0], shade: 'chrome' },                   // rear bumper
    { box: [0.95, 0.955, 0.67, 1.01, 0.95], shade: 'grille' },
    ...pair([0.955, 0.96, 0.87, 0.98, 0.09], 0.4, 'headlight'),                // each headlight: two, stacked
    ...pair([0.955, 0.96, 0.73, 0.84, 0.09], 0.4, 'headlight'),
    ...pair([-0.975, -0.965, 0.81, 1.01, 0.1], 0.4, 'tailLight'),
    ...pair([0.48, 0.57, 1.11, 1.46, 0.15], 0.56, 'dark') ],                    // mirrors
}
