// Trophy Runner (48_asian): a Japanese pickup as a desert racer: a full-width grille with stacked headlights, flared
// wings over big wheels, a cab with a lip on its roof, an open bed, side steps and dark bumpers. Its bull bar (and
// the lamps on it) is left off. Sized by its track, so the wheels sit where the game's do.
import { archAround, pair, wings } from './shapes.js'

const WHEEL_RADIUS = 0.429, HALF_LENGTH = 2.499, FRONT_AXLE = 0.631, REAR_AXLE = -0.536
const arch = axle => archAround(axle, WHEEL_RADIUS, HALF_LENGTH)
const frontWing = [[0.39, 0.6], ...arch(FRONT_AXLE), [0.87, 0.6], [0.87, 1.15], [0.8, 1.2], [0.6, 1.28], [0.39, 1.28]]
const bedSide = [[-0.96, 0.6], ...arch(REAR_AXLE), [-0.19, 0.6], [-0.19, 1.22], [-0.96, 1.22]]

export const TROPHY_RUNNER = {
  belt: 1.24, roof: [-0.17, 0.25], top: 1.88, size: [5.0, 1.9, 1.88],
  wheels: { radius: WHEEL_RADIUS, width: 0.359, at: [REAR_AXLE, FRONT_AXLE] },
  parts: [
    { profile: [[-0.97, 0.53], [0.9, 0.53], [0.92, 0.66], [0.92, 1.08], [0.88, 1.15], [0.8, 1.19], [0.6, 1.28],
                [0.45, 1.3], [-0.17, 1.26], [-0.19, 0.95], [-0.94, 0.95], [-0.94, 1.22], [-0.97, 1.22]], across: 0.87,
      shade: 'body' },                                                            // dips to the bed's floor behind the cab
    ...wings(frontWing, 0.13, 0.43),
    ...wings(bedSide, 0.18, 0.45),                                              // flared bed sides, the bed's walls
    { box: [-0.94, -0.19, 0.95, 0.97, 0.72], shade: 'dark' },                   // the bed's floor
    { profile: [[-0.17, 1.24], [0.44, 1.27], [0.24, 1.7], [-0.15, 1.7]], across: 0.8, shade: 'glass' },
    { box: [-0.17, 0.25, 1.69, 1.77, 0.8], shade: 'body' },                     // cab roof
    { box: [-0.17, -0.09, 1.77, 1.88, 0.65], shade: 'body' },                   // lip on the cab roof
    { box: [0.79, 0.95, 0.66, 0.83, 0.88], shade: 'body' },                     // front bumper
    { box: [-1.0, -0.96, 0.57, 0.74, 0.9], shade: 'dark' },                     // rear bumper
    { box: [0.9, 0.905, 0.84, 1.04, 0.83], shade: 'grille' },
    ...pair([0.9, 0.91, 0.95, 1.02, 0.17], 0.32, 'headlight'),
    ...pair([0.9, 0.91, 0.85, 0.92, 0.17], 0.32, 'headlight'),
    ...pair([-0.12, 0.45, 0.49, 0.54, 0.13], 0.39, 'dark'),                    // side steps
    ...pair([-0.975, -0.965, 0.84, 1.12, 0.06], 0.41, 'tailLight'),
    ...pair([0.31, 0.38, 1.2, 1.4, 0.09], 0.42, 'dark') ],                     // mirrors
}
