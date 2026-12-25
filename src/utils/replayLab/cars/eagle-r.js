// Eagle R (eagle_r): a low, wide mid-engined supercar: a long sloping nose with big headlights, a small cab-forward
// glasshouse, a louvred engine cover sloping to a lip wing, a row of spikes down its middle, and a front splitter.
// Its wheels sit on the game's own front and rear tracks.
import { pair } from './shapes.js'

const LIGHT_ON_NOSE = [[0.65, 0.89], [0.97, 0.6], [0.97, 0.63], [0.65, 0.92]]   // flat on the bonnet's slope
const LOUVRES = [[-0.85, 1.04], [-0.6, 1.17], [-0.45, 1.24], [-0.36, 1.24], [-0.36, 1.27], [-0.45, 1.27], [-0.6, 1.2],
                 [-0.85, 1.07]]                                                   // just over the engine cover
// five spikes down the middle, from the bonnet over the roof to the engine cover, each leaning back to its tip
const SPIKES = [[[0.41, 0.88], [0.53, 0.88], [0.41, 1.19]], [[0.25, 0.95], [0.42, 0.9], [0.26, 1.35]],
                [[0.04, 1.15], [0.25, 1.0], [0.04, 1.53]], [[-0.23, 1.24], [0.06, 1.2], [-0.23, 1.6]],
                [[-0.5, 1.24], [-0.17, 1.24], [-0.5, 1.56]]]

export const EAGLE_R = {
  belt: 0.9, roof: [-0.36, -0.04], top: 1.6, size: [4.51, 2.06, 1.6],
  wheels: { radius: 0.382, width: 0.32, rearRadius: 0.405, rearWidth: 0.374, track: 1.662, rearTrack: 1.842,
            at: [-0.599, 0.531] },
  parts: [
    { profile: [[-0.98, 0.17], [0.98, 0.17], [1.0, 0.2], [1.0, 0.55], [0.95, 0.62], [0.85, 0.74], [0.7, 0.86],
                [0.5, 0.9], [0.18, 0.92], [-0.32, 0.9], [-0.36, 1.24], [-0.45, 1.24], [-0.6, 1.17], [-0.75, 1.1],
                [-0.9, 1.04], [-1.0, 1.03], [-1.0, 0.49]], across: 1.0, shade: 'body' },
    { profile: [[-0.34, 0.88], [0.19, 0.88], [-0.06, 1.2], [-0.34, 1.22]], across: 0.61, shade: 'glass' },
    { box: [-0.36, -0.04, 1.2, 1.24, 0.5], shade: 'body' },                     // roof panel
    { profile: LOUVRES, across: 0.42, shade: 'grille' },
    ...SPIKES.map(spike => ({ profile: spike, across: 0.03, shade: 'chrome' })),
    { box: [-1.0, -0.85, 1.0, 1.05, 0.9], shade: 'body' },                      // lip wing
    { box: [0.56, 1.02, 0.13, 0.2, 0.95], shade: 'dark' },                      // splitter
    ...[-0.3, 0.3].map(x => ({ profile: LIGHT_ON_NOSE, across: 0.26, at: x, shade: 'headlight' })),
    { box: [-1.0, -0.995, 0.27, 0.77, 0.2], shade: 'grille' },
    ...pair([-1.0, -0.99, 0.6, 0.7, 0.2], 0.23, 'tailLight'),
    ...pair([0.0, 0.07, 0.75, 0.88, 0.17], 0.41, 'body') ],                    // mirrors
}
