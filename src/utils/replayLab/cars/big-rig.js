// Big Rig (bigrig): a long-nosed semi tractor: bonnet and wings over the front wheels, a tall cab with a raked
// windscreen and sun visor, tanks and toolboxes on the frame, dual rear wheels, and a tall wing over the rear axle
// on two struts from the frame. Sized by the front track so the wheels sit where the game's do.
import { archAround, pair, wings } from './shapes.js'

const WHEEL_RADIUS = 0.602, HALF_LENGTH = 3.451, FRONT_AXLE = 0.74
const frontWing = [[0.5, 0.85], ...archAround(FRONT_AXLE, WHEEL_RADIUS, HALF_LENGTH), [0.96, 0.85], [0.96, 1.2],
                   [0.85, 1.44], [0.6, 1.44], [0.5, 1.3]]

export const BIG_RIG = {
  belt: 2.3, roof: [-0.05, 0.31], top: 3.43, size: [6.9, 2.38, 3.43],
  wheels: { radius: WHEEL_RADIUS, width: 0.35, rearWidth: 0.704, track: 2.07, rearTrack: 1.928,
            at: [-0.753, FRONT_AXLE] },
  parts: [
    { profile: [[-0.05, 0.6], [0.43, 0.6], [0.43, 2.3], [0.31, 2.84], [0.31, 3.0], [-0.05, 3.0]],
      across: 0.74, shade: 'body' },                                                             // cab
    { profile: [[0.41, 2.31], [0.435, 2.31], [0.325, 2.83], [0.3, 2.83]], across: 0.66, shade: 'glass' },   // windscreen
    { box: [0.05, 0.3, 2.3, 2.78, 0.75], shade: 'glass' },                                       // side windows
    { box: [-0.06, -0.05, 2.32, 2.76, 0.47], shade: 'glass' },
    { box: [0.3, 0.42, 2.86, 2.98, 0.67], shade: 'body' },                                       // sun visor
    { profile: [[0.43, 0.95], [0.96, 0.95], [1, 1.0], [1, 2.16], [0.96, 2.21], [0.43, 2.21]], across: 0.61, shade: 'body' },
    ...wings(frontWing, 0.29, 0.38),
    { box: [1, 1.005, 1.04, 1.99, 0.44], shade: 'grille' },
    { box: [0.97, 1.02, 0.47, 0.93, 1.08], shade: 'chrome' },                                    // front bumper
    ...pair([0.96, 0.97, 1.15, 1.3, 0.1], 0.38, 'headlight'),
    { box: [-1, 0.96, 0.75, 1.2, 0.5], shade: 'dark' },                                          // frame rails
    { box: [-0.8, -0.4, 1.2, 1.3, 0.55], shade: 'dark' },                                        // coupling plate
    ...pair([-0.51, -0.08, 0.39, 1.11, 0.28], 0.34, 'chrome'),                                   // fuel tanks
    ...pair([0.01, 0.28, 0.46, 1.19, 0.29], 0.36, 'dark'),                                       // toolboxes
    ...pair([-0.6, -0.56, 0.65, 1.19, 0.27], 0.4, 'dark'),                                       // rear mudguards
    { box: [-0.93, -0.6, 3.33, 3.43, 1.14], shade: 'body' },                                     // rear wing
    // its supports, each side: a post up from the frame, and a brace from the back of the cab
    ...[-0.31, 0.31].flatMap(x => [
      { profile: [[-0.79, 1.2], [-0.76, 1.2], [-0.73, 3.33], [-0.76, 3.33]], across: 0.03, at: x, shade: 'dark' },
      { profile: [[-0.05, 1.8], [-0.05, 1.95], [-0.7, 3.34], [-0.75, 3.33]], across: 0.03, at: x, shade: 'dark' }]),
    ...pair([-1, -0.99, 0.85, 1.0, 0.08], 0.2, 'tailLight'),
    ...pair([0.17, 0.28, 2.2, 2.8, 0.05], 0.49, 'dark') ],                                       // mirrors
}
