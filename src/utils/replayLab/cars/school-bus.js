// School Bus (schoolbus): a long bonneted school bus: a short bonnet with a grille between round headlights, a long
// box body with a band of side windows, a glass passenger door at the front right, the folded stop sign on its left,
// an emergency door at the back, and dark flat bumpers. Sized by its front track, so the wheels sit where the
// game's do.
import { pair } from './shapes.js'

const SIDE = 0.52   // the body's side walls, as a share of the width from the middle

export const SCHOOL_BUS = {
  belt: 1.46, roof: [-0.99, 0.77], top: 2.47, size: [10.08, 1.97, 2.47],
  wheels: { radius: 0.431, width: 0.307, rearWidth: 0.554, track: 1.706, rearTrack: 1.534, at: [-0.356, 0.843] },
  parts: [
    { profile: [[-0.99, 0.51], [0.97, 0.51], [0.97, 1.35], [0.92, 1.42], [0.77, 1.46], [0.77, 2.47], [-0.99, 2.47]],
      across: 1.03, shade: 'body' },
    { box: [-0.95, 0.69, 1.48, 1.95, 1.04], shade: 'glass' },                   // side window band
    { box: [0.77, 0.78, 1.53, 1.96, 0.92], shade: 'glass' },                    // windscreen
    { box: [0.56, 0.69, 0.6, 1.48, 0.012], at: SIDE, shade: 'glass' },          // passenger door
    { box: [-1.0, -0.99, 1.5, 1.95, 0.88], shade: 'glass' },                    // rear windows
    { box: [-1.0, -0.99, 0.93, 1.48, 0.35], shade: 'glass' },                   // emergency door's glass
    { box: [0.42, 0.51, 1.12, 1.47, 0.03], at: -0.535, shade: 'tailLight' },    // stop sign, folded
    { box: [0.96, 1.0, 0.49, 0.7, 1.02], shade: 'dark' },                       // bumpers
    { box: [-1.01, -0.97, 0.42, 0.71, 1.04], shade: 'dark' },
    { box: [0.97, 0.975, 0.76, 1.24, 0.6], shade: 'grille' },
    ...pair([0.97, 0.975, 0.8, 1.03, 0.12], 0.39, 'headlight'),
    ...pair([-1.0, -0.99, 0.8, 1.0, 0.06], 0.42, 'tailLight'),
    ...pair([0.69, 0.81, 1.49, 2.01, 0.04], 0.61, 'body') ],                    // mirrors
}
