// Step Van (ice_cream_truck): an ice-cream van: a tall box body on a short bonnet, an upright windscreen, a big
// serving window in the right side, a roof unit and a roof light, a warning sign on the left, and chrome bumpers.
// Sized by its front track, so the wheels sit where the game's do.
import { pair } from './shapes.js'

export const STEP_VAN = {
  belt: 1.39, roof: [-0.96, 0.72], top: 2.67, size: [4.91, 2.17, 2.67],
  wheels: { radius: 0.353, width: 0.237, rearWidth: 0.413, at: [-0.559, 0.66] },
  parts: [
    { profile: [[-0.96, 0.31], [0.95, 0.31], [1.0, 0.4], [1.0, 0.55], [0.96, 0.6], [0.96, 1.15], [0.9, 1.21],
                [0.8, 1.31], [0.72, 1.39], [0.72, 2.43], [-0.96, 2.43]], across: 0.98, shade: 'body' },
    { box: [0.72, 0.73, 1.43, 2.1, 0.86], shade: 'glass' },                     // windscreen
    { box: [0.56, 0.7, 1.43, 2.1, 0.99], shade: 'glass' },                      // cab side windows
    { box: [0.24, 0.5, 1.52, 1.97, 0.99], shade: 'glass' },                     // door windows
    { box: [-0.62, -0.13, 0.99, 2.04, 0.012], at: 0.495, shade: 'glass' },      // serving window, right side
    { box: [-0.97, -0.96, 1.32, 2.1, 0.71], shade: 'glass' },                   // rear window
    { box: [-0.26, 0.11, 2.43, 2.67, 0.39], shade: 'chrome' },                  // roof unit
    { box: [0.48, 0.58, 2.43, 2.63, 0.1], shade: 'headlight' },                 // roof light
    { box: [-0.01, 0.16, 1.21, 1.56, 0.02], at: -0.505, shade: 'tailLight' },   // warning sign, left side
    { box: [0.97, 1.01, 0.34, 0.55, 1.0], shade: 'chrome' },                    // bumpers
    { box: [-1.01, -0.96, 0.13, 0.34, 1.0], shade: 'chrome' },
    { box: [0.96, 0.965, 0.65, 1.0, 0.4], shade: 'grille' },
    ...pair([0.96, 0.97, 0.62, 1.03, 0.13], 0.34, 'headlight'),
    ...pair([-0.965, -0.955, 0.52, 0.94, 0.06], 0.41, 'tailLight'),
    ...pair([0.54, 0.69, 1.09, 2.17, 0.04], 0.595, 'body') ],                    // mirrors
}
