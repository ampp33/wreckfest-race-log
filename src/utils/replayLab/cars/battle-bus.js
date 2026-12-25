// Battle Bus (battlebus): a short bonneted school bus with a band of side windows and a curved plow blade on the
// nose. Sized by its 2.04 m body (the plow and mirrors stand out past it), so the wheels sit where the game's do.
import { pair } from './shapes.js'

export const BATTLE_BUS = {
  belt: 1.45, roof: [-0.96, 0.45], top: 2.55, size: [6.54, 2.04, 2.55],
  wheels: { radius: 0.431, width: 0.307, rearWidth: 0.554, track: 1.706, rearTrack: 1.534, at: [-0.515, 0.565] },
  parts: [
    { profile: [[-0.96, 0.42], [0.76, 0.42], [0.76, 1.35], [0.7, 1.42], [0.45, 1.45], [0.45, 2.55], [-0.96, 2.55]],
      across: 0.99, shade: 'body' },
    { box: [-0.88, 0.33, 1.48, 1.95, 1.0], shade: 'glass' },                     // side window band
    { box: [-0.87, -0.7, 1.46, 1.93, 0.012], at: -0.505, shade: 'body' },        // an armour plate over a window, each side
    { box: [-0.69, -0.49, 1.48, 1.96, 0.012], at: 0.505, shade: 'body' },
    { box: [0.45, 0.46, 1.53, 1.95, 0.92], shade: 'glass' },                     // windscreen
    { box: [-0.97, -0.96, 1.5, 1.95, 0.8], shade: 'glass' },                     // rear windows
    ...[-1, 1].map(side => ({ box: [0.885, 0.905, 0.25, 1.45, 0.63], at: side * 0.3, turn: side * 21, tilt: 8,
                              shade: 'dark' })),                                 // plow: two plates in a V, meeting at the nose
    { box: [0.74, 0.895, 0.6, 0.75, 0.3], shade: 'dark' },                    // its mount
    { box: [-1, -0.96, 0.42, 0.71, 1.0], shade: 'dark' },                        // rear bumper
    ...pair([-0.97, -0.96, 0.8, 0.98, 0.06], 0.43, 'tailLight'),
    ...pair([0.36, 0.44, 1.5, 2.0, 0.04], 0.56, 'dark') ],                       // mirrors
}
