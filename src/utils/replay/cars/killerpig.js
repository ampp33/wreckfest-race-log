// KillerPig (02_pig_car): the KillerBee's front end under a huge rounded pig body: a snout with nostrils on the nose,
// tusks on the front wings, two ears on top, and the pig's body hanging down over the rear wheels. Sized by the
// KillerBee's track, so the wheels sit where the game's do.
import { pair } from './shapes.js'

const EAR = [[-0.25, 1.9], [0.15, 1.9], [0.0, 2.62]]

export const KILLERPIG = {
  belt: 1.0, roof: [-0.3, 0.3], top: 2.62, size: [3.91, 1.38, 2.62],
  wheels: { radius: 0.283, width: 0.169, rearWidth: 0.188, at: [-0.418, 0.589] },
  parts: [
    // the car's front first, so its front wheel gets an arch; the pig's body covers the rear wheels in the game too
    { profile: [[-0.2, 0.31], [0.9, 0.31], [0.92, 0.4], [0.92, 0.88], [0.8, 0.89], [0.6, 0.93], [0.45, 0.98], [0.3, 1.0],
                [-0.2, 1.0]], across: 1.05, shade: 'body' },
    { profile: [[0.46, 0.95], [0.48, 0.95], [0.3, 1.27], [0.28, 1.27]], across: 0.82, shade: 'glass' },   // windscreen
    { profile: [[-0.92, 0.3], [0.2, 0.3], [0.2, 1.0], [0.28, 1.27], [0.3, 1.62], [0.28, 1.9], [0.1, 2.0], [-0.2, 1.98],
                [-0.35, 1.82], [-0.5, 1.72], [-0.7, 1.63], [-0.8, 1.45], [-0.88, 1.3], [-0.92, 1.0]],
      across: 1.33, shade: 'body' },                                             // the pig
    ...[-0.4, 0.4].map(x => ({ profile: EAR, across: 0.1, at: x, shade: 'body' })),
    { box: [0.92, 1.0, 0.53, 0.88, 0.39], shade: 'body' },                       // snout
    ...pair([1.0, 1.005, 0.65, 0.76, 0.06], 0.08, 'dark'),                      // nostrils
    ...pair([0.71, 0.8, 0.38, 0.89, 0.1], 0.52, 'headlight'),                   // tusks
    ...pair([0.91, 0.92, 0.6, 0.82, 0.18], 0.38, 'headlight'),
    { box: [-1.0, -0.9, 0.3, 0.6, 0.64], shade: 'body' },                       // rear panel
    ...pair([-0.935, -0.925, 0.7, 0.85, 0.12], 0.3, 'tailLight'),
    ...pair([0.31, 0.37, 0.87, 0.98, 0.08], 0.5, 'body') ],                    // mirrors
}
