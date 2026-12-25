// Boomer RS (07_european): the Boomer as a rally car: wide arches standing out over each wheel, a body-coloured
// front mask with a deep lip instead of chrome bumpers, and mirrors.
import { archAround, lamps, pair, wings } from './shapes.js'

const WHEEL_RADIUS = 0.287, HALF_LENGTH = 2.009, FRONT_AXLE = 0.67, REAR_AXLE = -0.525
const arch = axle => archAround(axle, WHEEL_RADIUS, HALF_LENGTH)
const frontWing = [[0.4, 0.3], ...arch(FRONT_AXLE), [0.95, 0.3], [0.95, 0.72], [0.85, 0.83], [0.6, 0.87], [0.42, 0.87]]
const rearWing = [[-0.75, 0.3], ...arch(REAR_AXLE), [-0.3, 0.3], [-0.3, 0.75], [-0.4, 0.92], [-0.65, 0.97],
                  [-0.75, 0.9]]

export const BOOMER_RS = {
  belt: 0.97, roof: [-0.47, 0.16], top: 1.38, size: [4.02, 1.65, 1.38],
  wheels: { radius: WHEEL_RADIUS, width: 0.235, track: 1.324, at: [REAR_AXLE, FRONT_AXLE] },
  parts: [
    { profile: [[-1, 0.2], [0.98, 0.2], [0.98, 0.72], [0.95, 0.77], [0.85, 0.83], [0.6, 0.87], [0.41, 0.91],
                [-0.7, 1.0], [-0.8, 0.95], [-0.98, 0.9], [-1, 0.86]], across: 0.9, shade: 'body' },
    { profile: [[-0.7, 0.99], [0.42, 0.9], [0.16, 1.32], [-0.46, 1.32]], across: 0.76, shade: 'glass' },
    { box: [-0.47, 0.17, 1.32, 1.38, 0.72], shade: 'body' },                    // roof panel
    ...wings(frontWing, 0.16, 0.42),
    ...wings(rearWing, 0.16, 0.42),
    { box: [0.98, 0.985, 0.53, 0.71, 0.81], shade: 'grille' },
    { box: [0.98, 0.985, 0.29, 0.34, 0.45], shade: 'grille' },                  // lower intake
    ...lamps([0.99, 0.62, 0.075], [-0.34, 0.34], 'headlight'),                  // round lights in the grille's ends
    ...lamps([-1.0, 0.64, 0.05], [-0.37, -0.27, 0.27, 0.37], 'tailLight'),      // two round tail lights each side
    ...pair([0.25, 0.29, 0.86, 0.99, 0.08], 0.43, 'body') ],                   // mirrors
}
