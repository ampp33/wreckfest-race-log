// Outlaw (30_american): a hot rod: a narrow body with a tall grille shell ahead of a narrow bonnet, a chopped cabin
// with a small lip on its roof, a rounded tail, cycle wings over the front wheels, flared wings over bigger rear
// tyres, running boards and a solid front valance. Its rear bar is left off. Sized by its track.
import { archAround, pair, wings } from './shapes.js'

const FRONT_RADIUS = 0.315, REAR_RADIUS = 0.375, HALF_LENGTH = 2.029, FRONT_AXLE = 0.666, REAR_AXLE = -0.657
const frontWing = [[0.3, 0.35], ...archAround(FRONT_AXLE, FRONT_RADIUS, HALF_LENGTH), [0.92, 0.35], [0.92, 0.5],
                   [0.85, 0.65], [0.7, 0.73], [0.5, 0.72], [0.35, 0.6]]
const rearWing = [[-0.97, 0.4], ...archAround(REAR_AXLE, REAR_RADIUS, HALF_LENGTH), [-0.43, 0.4], [-0.43, 0.6],
                  [-0.5, 0.78], [-0.65, 0.85], [-0.85, 0.8], [-0.95, 0.65]]

export const OUTLAW = {
  belt: 1.12, roof: [-0.5, 0.06], top: 1.61, size: [4.06, 1.58, 1.61],
  wheels: { radius: FRONT_RADIUS, width: 0.206, rearRadius: REAR_RADIUS, rearWidth: 0.249, at: [REAR_AXLE, FRONT_AXLE] },
  parts: [
    { profile: [[-0.98, 0.35], [0.77, 0.35], [0.77, 1.07], [0.7, 1.1], [0.3, 1.11], [0.13, 1.12], [-0.55, 1.13],
                [-0.6, 1.12], [-0.7, 1.03], [-0.8, 0.89], [-0.85, 0.77], [-0.9, 0.65], [-0.98, 0.55]],
      across: 0.91, shade: 'body' },
    { profile: [[-0.55, 1.12], [0.13, 1.11], [0.04, 1.42], [-0.5, 1.45], [-0.53, 1.3]], across: 0.67, shade: 'glass' },
    { box: [-0.5, 0.06, 1.45, 1.53, 0.85], shade: 'body' },                     // roof panel
    { box: [-0.51, -0.42, 1.53, 1.61, 0.84], shade: 'body' },                   // lip on the roof
    ...wings(frontWing, 0.4, 0.36),
    ...wings(rearWing, 0.21, 0.45),
    ...pair([-0.44, 0.28, 0.25, 0.34, 0.26], 0.42, 'dark'),                    // running boards
    { box: [0.77, 1.0, 0.21, 0.56, 1.11], shade: 'body' },                      // front valance
    { box: [0.71, 0.78, 0.15, 1.01, 0.35], shade: 'grille' },                   // grille shell
    ...pair([0.75, 0.8, 0.85, 0.98, 0.1], 0.3, 'headlight'),
    ...pair([-0.965, -0.955, 0.62, 0.72, 0.06], 0.45, 'tailLight'),
    ...pair([0.07, 0.11, 1.05, 1.22, 0.08], 0.4, 'body') ],                    // mirrors
}
