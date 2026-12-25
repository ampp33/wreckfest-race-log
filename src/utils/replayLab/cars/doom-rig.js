// Doom Rig (bigrig_mini): a short semi tractor on wide single wheels: a cab with a raked windscreen and sun visor,
// a bonnet with wings over the front wheels, tanks and toolboxes on a bare frame, and a plow out front. Its open
// ram and rear bar are left off. Sized by its track, so the wheels sit where the game's do.
import { archAround, pair, wings } from './shapes.js'

const WHEEL_RADIUS = 0.55, HALF_LENGTH = 3.287, FRONT_AXLE = 0.485
const frontWing = [[0.26, 0.85], ...archAround(FRONT_AXLE, WHEEL_RADIUS, HALF_LENGTH), [0.69, 0.85], [0.69, 1.1],
                   [0.6, 1.3], [0.35, 1.3], [0.27, 1.15]]

export const DOOM_RIG = {
  belt: 2.09, roof: [-0.25, 0.07], top: 2.68, size: [6.57, 2.22, 2.68],
  wheels: { radius: WHEEL_RADIUS, width: 0.512, at: [-0.759, FRONT_AXLE] },
  parts: [
    { profile: [[-0.25, 0.55], [0.19, 0.55], [0.19, 2.05], [0.17, 2.09], [0.07, 2.56], [0.07, 2.68], [-0.25, 2.68]],
      across: 0.71, shade: 'body' },                                                             // cab
    { profile: [[0.165, 2.09], [0.19, 2.09], [0.09, 2.54], [0.065, 2.54]], across: 0.6, shade: 'glass' },   // windscreen
    { box: [-0.17, 0.06, 2.09, 2.52, 0.72], shade: 'glass' },                                    // side windows
    { box: [-0.26, -0.25, 2.09, 2.49, 0.46], shade: 'glass' },
    { box: [0.05, 0.17, 2.54, 2.65, 0.61], shade: 'body' },                                      // sun visor
    { profile: [[0.19, 0.95], [0.72, 0.95], [0.73, 1.0], [0.73, 1.95], [0.7, 2.02], [0.19, 2.02]], across: 0.58, shade: 'body' },
    ...wings(frontWing, 0.26, 0.375),
    { box: [0.73, 0.735, 0.94, 1.79, 0.42], shade: 'grille' },
    { box: [0.7, 0.74, 0.43, 0.85, 1.04], shade: 'chrome' },                                     // front bumper
    { box: [0.94, 0.955, 0.2, 1.15, 1.0], tilt: 25, shade: 'dark' },                             // plow, leaning back
    ...pair([0.74, 0.94, 0.6, 0.72, 0.06], 0.3, 'dark'),                                        // its arms
    ...pair([0.69, 0.7, 1.0, 1.12, 0.09], 0.375, 'headlight'),
    { box: [-1, 0.7, 0.8, 1.07, 0.35], shade: 'dark' },                                          // frame rails
    ...pair([-0.56, -0.26, 0.36, 1.01, 0.27], 0.33, 'chrome'),                                   // fuel tanks
    ...pair([-0.2, 0.05, 0.42, 1.08, 0.28], 0.35, 'dark'),                                       // toolboxes
    ...pair([-0.63, -0.57, 0.59, 1.08, 0.26], 0.39, 'dark'),                                     // rear mudguards
    ...pair([-1, -0.99, 0.85, 1.0, 0.06], 0.15, 'tailLight'),
    ...pair([-0.05, 0.05, 1.98, 2.54, 0.05], 0.42, 'dark') ],                                    // mirrors
}
