// Stock Car (stock_car): a sprint car: a narrow tapering body between exposed wheels (wider at the back), a slanted
// windscreen, side panels, an air filter on the bonnet, and a big roof wing with tall side boards. Its wheels sit
// on the game's own tracks; the narrow body is a small share of the 1.92 m width.
import { pair } from './shapes.js'

const WING_SIDE_BOARD = [[-0.85, 1.25], [-0.4, 1.25], [0.02, 1.75], [0.02, 1.99], [-0.85, 1.99]]

export const STOCK_CAR = {
  belt: 0.98, roof: [-0.85, 0.02], top: 1.99, size: [2.99, 1.92, 1.99],
  wheels: { radius: 0.32, width: 0.252, rearRadius: 0.324, rearWidth: 0.357, track: 1.648, rearTrack: 1.668,
            at: [-0.711, 0.961] },
  parts: [
    { profile: [[-1.0, 0.47], [0.95, 0.47], [0.95, 0.55], [0.7, 0.7], [0.5, 0.8], [0.45, 0.98], [0.0, 0.98],
                [-0.38, 1.3], [-0.8, 1.3], [-0.98, 1.08], [-1.0, 0.88]], across: 0.4, shade: 'body' },
    { profile: [[0.0, 0.85], [0.02, 0.85], [-0.34, 1.24], [-0.36, 1.24]], across: 0.38, shade: 'glass' },   // windscreen
    ...pair([0.0, 0.7, 0.5, 0.86, 0.115], 0.24, 'body'),                        // engine side panels
    ...pair([-1.0, 0.07, 0.5, 0.87, 0.04], 0.225, 'body'),                      // cockpit side panels
    { box: [0.06, 0.53, 0.94, 0.98, 0.24], shade: 'chrome' },                    // air filter
    { box: [-0.85, 0.02, 1.9, 1.99, 0.65], shade: 'body' },                      // roof wing
    ...[-0.32, 0.32].map(x => ({ profile: WING_SIDE_BOARD, across: 0.02, at: x, shade: 'body' })) ],
}
