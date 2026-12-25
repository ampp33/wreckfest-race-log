// A hand-built simple-shape model of the Buggy (12_european), its CUSTOM entry in carModels.js.
// Proportions measured from the game mesh's outline: 4.11 m long, 1.52 m tall, wheels 0.32 m in radius. The mesh
// runs 2.23 m behind its origin and 1.88 m ahead, so along here is measured from the middle of its length.

import { archAround, wings } from './shapes.js'

const WHEEL_RADIUS = 0.32
const HALF_LENGTH = 2.055                 // along 1 = this many meters
const FRONT_AXLE = 0.669, REAR_AXLE = -0.501
const arch = axle => archAround(axle, WHEEL_RADIUS, HALF_LENGTH)

// a wing on each side: bottom rear -> arch -> bottom front, then over its rounded top back to the start
const frontWing = [[0.42, 0.45], ...arch(FRONT_AXLE), [0.88, 0.45], [0.92, 0.56], [0.91, 0.68], [0.85, 0.8],
                   [0.72, 0.87], [0.58, 0.86], [0.47, 0.76]]
const rearWing = [[-0.79, 0.45], ...arch(REAR_AXLE), [-0.29, 0.45], [-0.32, 0.62], [-0.4, 0.78], [-0.52, 0.84],
                  [-0.66, 0.8], [-0.76, 0.68]]

export const BUGGY = {
  // round bonnet curving down to a rounded nose, a tall domed cabin, and a tail that carries on the dome's curve
  // down to the bottom of the body
  belt: 1.0, roof: [-0.36, 0.25], top: 1.53, size: [4.11, 1.58, 1.53],
  wheels: { radius: WHEEL_RADIUS, width: 0.2, rearWidth: 0.23, track: 1.342, at: [REAR_AXLE, FRONT_AXLE] },
  parts: [
    { profile: [[-0.84, 0.36], [0.86, 0.36], [0.91, 0.5], [0.92, 0.64], [0.88, 0.78], [0.8, 0.9], [0.68, 1.0],
                [0.52, 1.07], [0.38, 1.1], [-0.6, 1.04], [-0.66, 1.04], [-0.73, 0.88], [-0.79, 0.7], [-0.83, 0.52]],
      across: 0.9, shade: 'body' },
    { profile: [[-0.64, 1.0], [0.37, 1.0], [0.32, 1.25], [0.25, 1.4], [0.12, 1.48], [-0.05, 1.51], [-0.22, 1.49],
                [-0.36, 1.43], [-0.48, 1.33], [-0.58, 1.2]], across: 0.83, shade: 'glass' },
    { profile: [[0.25, 1.42], [0.12, 1.5], [-0.05, 1.53], [-0.22, 1.51], [-0.36, 1.45], [-0.5, 1.35], [-0.4, 1.36],
                [-0.22, 1.42], [-0.05, 1.44], [0.12, 1.41]], across: 0.84, shade: 'body' },   // the dome's painted top
    ...wings(frontWing, 0.31, 0.33),
    ...wings(rearWing, 0.24, 0.38),
    { box: [-0.3, 0.42, 0.3, 0.38, 1.0], shade: 'dark' },                                      // running boards
    ...[-0.41, 0.41].map(x => ({ box: [0.23, 0.29, 0.99, 1.18, 0.08], at: x, shade: 'body' })),   // mirrors
    // tail lights on the rear wings, no headlights (the game car's tube-frame bumpers are left off)
    ...[-0.38, 0.38].map(x => ({ box: [-0.8, -0.77, 0.64, 0.74, 0.1], at: x, shade: 'tailLight' })) ],
}
