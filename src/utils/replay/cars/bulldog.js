// Bulldog (11_european): a rounded 40s-50s fastback: a narrow body with a domed cabin that slopes in one curve to
// the tail, separate wings over each wheel, a tall grille and thin chrome bumpers. Sized by its track (the wings
// stand out past it), so the wheels sit where the game's do.
import { archAround, pair, wings } from './shapes.js'

const WHEEL_RADIUS = 0.33, HALF_LENGTH = 2.22, FRONT_AXLE = 0.702, REAR_AXLE = -0.465
const arch = axle => archAround(axle, WHEEL_RADIUS, HALF_LENGTH)
const frontWing = [[0.36, 0.3], ...arch(FRONT_AXLE), [0.95, 0.3], [0.95, 0.6], [0.9, 0.75], [0.8, 0.84], [0.62, 0.86],
                   [0.45, 0.8], [0.38, 0.6]]
const rearWing = [[-0.92, 0.3], ...arch(REAR_AXLE), [-0.28, 0.3], [-0.3, 0.55], [-0.4, 0.75], [-0.55, 0.82],
                  [-0.75, 0.8], [-0.88, 0.65]]

export const BULLDOG = {
  belt: 1.08, roof: [-0.35, 0.1], top: 1.51, size: [4.44, 1.51, 1.51],
  wheels: { radius: WHEEL_RADIUS, width: 0.248, rearWidth: 0.288, at: [REAR_AXLE, FRONT_AXLE] },
  parts: [
    { profile: [[-0.96, 0.27], [0.95, 0.27], [0.97, 0.53], [0.95, 0.79], [0.9, 0.9], [0.8, 1.02], [0.5, 1.06],
                [0.36, 1.08], [-0.6, 1.2], [-0.72, 1.12], [-0.83, 1.0], [-0.91, 0.85], [-0.96, 0.68], [-0.98, 0.5]],
      across: 0.89, shade: 'body' },                                             // its tail falls away in one round curve
    { profile: [[-0.64, 1.14], [-0.72, 1.11], [-0.85, 1.15], [-0.95, 1.24], [-0.86, 1.19], [-0.74, 1.16]],
      across: 0.5, shade: 'body' },                                              // spoiler sweeping up off the tail
    { profile: [[-0.62, 1.14], [0.37, 1.05], [0.3, 1.15], [0.2, 1.4], [0.1, 1.48], [-0.15, 1.49], [-0.35, 1.44],
                [-0.5, 1.35], [-0.6, 1.22]], across: 0.73, shade: 'glass' },
    { profile: [[0.2, 1.42], [0.1, 1.5], [-0.15, 1.51], [-0.35, 1.47], [-0.5, 1.38], [-0.42, 1.38], [-0.3, 1.42],
                [-0.15, 1.44], [0.08, 1.43]], across: 0.74, shade: 'body' },    // the dome's painted top
    ...wings(frontWing, 0.29, 0.38),
    ...wings(rearWing, 0.28, 0.42),
    { box: [0.95, 0.99, 0.37, 0.53, 0.93], shade: 'chrome' },                    // bumpers
    { box: [-1.0, -0.95, 0.34, 0.5, 0.93], shade: 'chrome' },
    { box: [0.94, 0.97, 0.45, 0.76, 0.35], shade: 'grille' },
    ...pair([0.93, 0.96, 0.6, 0.72, 0.1], 0.38, 'headlight'),
    ...pair([-0.89, -0.87, 0.6, 0.72, 0.06], 0.42, 'tailLight'),
    ...pair([0.23, 0.31, 0.98, 1.1, 0.12], 0.45, 'body') ],                     // mirrors
}
