// Hearse (38_european): a long, tall estate hearse: a long bonnet with a narrow upright grille, a high glasshouse
// with a painted band over the side windows and a roof rack, and a rear sloping down past the rear window to the
// tail. Sized by its track, so the wheels sit where the game's do.
import { lamps, pair } from './shapes.js'

export const HEARSE = {
  belt: 1.16, roof: [-0.7, 0.12], top: 1.96, size: [5.76, 1.69, 1.96],
  wheels: { radius: 0.355, width: 0.26, at: [-0.534, 0.714] },
  parts: [
    { profile: [[-0.97, 0.35], [0.98, 0.35], [1.0, 0.38], [1.0, 0.97], [0.95, 1.05], [0.8, 1.11], [0.6, 1.15],
                [0.42, 1.18], [-0.87, 1.18], [-0.95, 0.92], [-0.97, 0.6]], across: 1.12, shade: 'body' },
    { profile: [[-0.88, 1.16], [0.42, 1.16], [0.3, 1.62], [0.27, 1.7], [0.12, 1.88], [-0.7, 1.92], [-0.8, 1.68],
                [-0.86, 1.43]], across: 0.94, shade: 'body' },                   // the painted glasshouse
    { profile: [[-0.77, 1.15], [0.4, 1.15], [0.29, 1.62], [0.27, 1.69], [-0.77, 1.69]], across: 0.98,
      shade: 'glass' },                                                           // side windows
    { profile: [[0.42, 1.18], [0.44, 1.18], [0.32, 1.58], [0.3, 1.58]], across: 0.85, shade: 'glass' },   // windscreen
    { profile: [[-0.892, 1.2], [-0.872, 1.43], [-0.812, 1.68], [-0.752, 1.82], [-0.742, 1.82], [-0.8, 1.68], [-0.86, 1.43],
                [-0.88, 1.2]], across: 0.7, shade: 'glass' },                    // big rear window, following the back's curve
    { box: [-0.67, 0.11, 1.92, 1.96, 0.67], shade: 'dark' },                     // roof rack
    { box: [0.97, 1.0, 0.38, 0.52, 1.03], shade: 'chrome' },                     // bumpers
    { box: [-1.0, -0.95, 0.47, 0.64, 1.11], shade: 'chrome' },
    { box: [1.0, 1.005, 0.55, 0.97, 0.24], shade: 'grille' },
    ...lamps([1.005, 0.86, 0.09], [-0.27, 0.27], 'headlight'),                  // big round lights beside the grille's top
    ...lamps([1.005, 0.62, 0.045], [-0.38, 0.38], 'headlight'),                 // and small ones lower, at the corners
    ...pair([-0.965, -0.955, 0.62, 0.95, 0.05], 0.44, 'tailLight'),             // narrow upright tail lights
    ...pair([0.34, 0.41, 1.05, 1.21, 0.09], 0.55, 'body') ],                    // mirrors
}
