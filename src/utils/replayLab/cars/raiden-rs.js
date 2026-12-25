// A hand-built simple-shape model of the Raiden RS (31_asian), its CUSTOM entry in carModels.js.
// Proportions measured from the game mesh's outline: 4.22 m long, 1.34 m tall, wheels 0.308 m in radius. The game
// car's tube-frame front bar is left off; along is measured from the middle of the mesh's length (0.05 m ahead of
// its origin).
import { archAround, wings } from './shapes.js'

const WHEEL_RADIUS = 0.308
const HALF_LENGTH = 2.111                 // along 1 = this many meters
const FRONT_AXLE = 0.525, REAR_AXLE = -0.608
const arch = axle => archAround(axle, WHEEL_RADIUS, HALF_LENGTH)

// wide wings standing out from the narrower doors: bottom rear -> arch -> bottom front, then back over the top
const frontWing = [[0.3, 0.32], ...arch(FRONT_AXLE), [0.97, 0.3], [0.97, 0.42], [0.9, 0.72], [0.8, 0.78],
                   [0.6, 0.84], [0.4, 0.87], [0.3, 0.87]]
const rearWing = [[-0.86, 0.4], ...arch(REAR_AXLE), [-0.25, 0.3], [-0.25, 0.62], [-0.32, 0.85], [-0.6, 0.9],
                  [-0.86, 0.92]]

export const RAIDEN = {
  // a low wedge: long bonnet, steeply raked windscreen, flat roof, and a hatch sloping down to a short tail that
  // rises slightly to its top edge
  belt: 0.93, roof: [-0.4, 0.05], top: 1.31, size: [4.22, 1.91, 1.31],
  wheels: { radius: WHEEL_RADIUS, width: 0.25, rearWidth: 0.255, track: 1.544, rearTrack: 1.626,
            at: [REAR_AXLE, FRONT_AXLE] },
  parts: [
    { profile: [[-0.87, 0.28], [0.97, 0.28], [0.97, 0.42], [0.9, 0.72], [0.8, 0.78], [0.6, 0.85], [0.4, 0.9],
                [0.3, 0.9], [-0.68, 0.95], [-0.86, 1.0], [-0.87, 0.61]], across: 0.885, shade: 'body' },
    { profile: [[-0.68, 0.94], [0.4, 0.86], [0.05, 1.27], [-0.4, 1.27], [-0.45, 1.22], [-0.55, 1.07]],
      across: 0.75, shade: 'glass' },
    { box: [-0.4, 0.05, 1.27, 1.31, 0.66], shade: 'body' },                                      // roof panel
    ...wings(frontWing, 0.25, 0.36),
    ...wings(rearWing, 0.15, 0.425),                                             // rear wings flare out past the front ones
    // a slab turned outward behind each door, its outer face running from the door out to the rear wing (seen
    // from above, the body widens in a taper instead of a step)
    ...[-1, 1].map(side => ({ box: [-0.278, -0.042, 0.32, 0.72, 0.1], at: side * 0.423, turn: -side * 12.5,
                              shade: 'body' })),
    { box: [-0.97, -0.86, 0.3, 0.5, 0.95], shade: 'body' },                                      // rear bumper
    { box: [0.7, 0.97, 0.26, 0.3, 0.92], shade: 'dark' },                                        // front splitter
    ...[-0.42, 0.42].map(x => ({ box: [0.1, 0.18, 0.91, 1.01, 0.09], at: x, shade: 'body' })),   // mirrors
    // the nose: a wide dark grille panel filling the middle of its leaning face and the upright strip under it,
    // a light in each outer corner with a dark vent below it, and a slot across the front of the bonnet
    { box: [0.938, 0.944, 0.44, 0.7, 0.54], tilt: 26, shade: 'grille' },
    { box: [0.97, 0.975, 0.31, 0.42, 0.54], shade: 'grille' },
    ...[-0.39, 0.39].map(x => ({ box: [0.931, 0.937, 0.58, 0.7, 0.14], at: x, tilt: 26, shade: 'headlight' })),
    ...[-0.39, 0.39].map(x => ({ box: [0.956, 0.962, 0.44, 0.54, 0.14], at: x, tilt: 26, shade: 'dark' })),
    { profile: [[0.8, 0.78], [0.86, 0.744], [0.862, 0.76], [0.802, 0.796]], across: 0.4, shade: 'dark' },   // bonnet slot
    ...[-0.37, 0.37].map(x => ({ box: [-0.88, -0.87, 0.62, 0.88, 0.17], at: x, shade: 'tailLight' })),   // big tail lights
    { box: [-0.88, -0.87, 0.66, 0.86, 0.5], shade: 'dark' } ],                                   // the black panel between them
}
