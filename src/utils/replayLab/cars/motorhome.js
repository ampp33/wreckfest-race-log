// Motorhome (motorhome): a coachbuilt camper on a van's front: a short-nosed cab, and a tall box behind it that
// reaches forward over the cab, with windows in its sides, over-cab front and back, and roof vents. Its rear step
// bar and ladder are left off. Its wheels sit on the game's own front and rear tracks.
import { archAround, pair } from './shapes.js'

const WHEEL_RADIUS = 0.353, HALF_LENGTH = 3.163, FRONT_AXLE = 0.778
const SIDE = 0.556   // just outside the camper's side walls (0.55 of the width out from the middle)

export const MOTORHOME = {
  belt: 1.3, roof: [-0.9, 0.82], top: 2.87, size: [6.33, 2.08, 2.87],
  wheels: { radius: WHEEL_RADIUS, width: 0.237, rearWidth: 0.413, track: 1.776, rearTrack: 1.83,
            at: [-0.298, FRONT_AXLE] },
  parts: [
    { profile: [[-0.92, 0.33], [0.43, 0.33], [0.43, 1.85], [0.82, 1.85], [0.82, 2.4], [0.75, 2.6], [0.6, 2.67],
                [-0.9, 2.67], [-0.92, 2.5]], across: 1.1, shade: 'body' },       // the camper box
    { profile: [[0.42, 0.4], ...archAround(FRONT_AXLE, WHEEL_RADIUS, HALF_LENGTH), [1.0, 0.42], [1.0, 1.06], [0.95, 1.17],
                [0.87, 1.25], [0.85, 1.3], [0.68, 1.75], [0.68, 1.85], [0.42, 1.85]], across: 0.9, shade: 'body' },   // cab
    { profile: [[0.85, 1.3], [0.87, 1.3], [0.7, 1.73], [0.68, 1.73]], across: 0.8, shade: 'glass' },   // windscreen
    { box: [0.5, 0.68, 1.3, 1.72, 0.91], shade: 'glass' },                       // cab door windows
    { box: [0.46, 0.69, 2.1, 2.44, 1.12], shade: 'glass' },                      // over-cab side windows
    { box: [0.82, 0.83, 2.12, 2.46, 0.8], shade: 'glass' },                      // over-cab front window
    { box: [-0.82, -0.5, 1.49, 2.14, 0.02], at: -SIDE, shade: 'glass' },         // camper side windows
    { box: [-0.18, 0.36, 1.46, 2.11, 0.02], at: SIDE, shade: 'glass' },
    { box: [-0.93, -0.92, 1.46, 2.07, 0.82], at: -0.08, shade: 'glass' },        // back window
    { box: [-0.56, -0.23, 2.67, 2.87, 0.35], shade: 'chrome' },                  // roof vents
    { box: [0.28, 0.42, 2.67, 2.87, 0.17], at: 0.226, shade: 'chrome' },
    { box: [0.97, 1.01, 0.4, 0.59, 0.87], shade: 'chrome' },                     // front bumper
    { box: [1.0, 1.005, 0.69, 0.98, 0.6], shade: 'grille' },
    ...pair([1.0, 1.01, 0.7, 0.97, 0.1], 0.36, 'headlight'),
    ...pair([-0.93, -0.92, 0.6, 1.0, 0.05], 0.5, 'tailLight'),
    ...pair([0.65, 0.69, 1.13, 1.42, 0.14], 0.48, 'dark') ],                    // mirrors
}
