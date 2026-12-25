// Lawn Mower (lawnmower): a ride-on mower: a low base on small front and bigger rear wheels, a narrow sloping bonnet
// with a headlight on top, a seat with a back over flat rear guards, and footboards. Its tube frame and rear rack are
// left off (so it's shorter than the game's 1.79 m). Its wheels sit on the game's own front and rear tracks.
import { pair } from './shapes.js'

export const LAWN_MOWER = {
  belt: 0.5, roof: [-0.47, -0.2], top: 0.8, size: [1.79, 0.74, 0.8],
  wheels: { radius: 0.175, width: 0.15, rearRadius: 0.208, rearWidth: 0.2, track: 0.566, rearTrack: 0.614,
            at: [-0.539, 0.609] },
  parts: [
    { profile: [[-0.85, 0.22], [0.88, 0.22], [0.88, 0.36], [-0.85, 0.36]], across: 1.0, shade: 'body' },   // base
    { profile: [[0.02, 0.36], [0.88, 0.36], [0.88, 0.68], [0.75, 0.79], [0.1, 0.76], [0.02, 0.62]], across: 0.49,
      shade: 'body' },                                                           // bonnet
    { box: [0.88, 0.885, 0.4, 0.62, 0.38], shade: 'grille' },
    ...pair([0.7, 0.76, 0.74, 0.8, 0.1], 0.08, 'headlight'),
    { box: [-0.85, -0.2, 0.43, 0.49, 1.1], shade: 'body' },                     // rear guards, over the wheels
    { box: [-0.55, -0.2, 0.49, 0.55, 0.55], shade: 'seat' },
    { box: [-0.47, -0.38, 0.55, 0.66, 0.55], shade: 'seat' },                   // seat back
    ...pair([-0.23, 0.34, 0.21, 0.32, 0.3], 0.31, 'dark'),                     // footboards
    ...pair([-0.86, -0.85, 0.4, 0.44, 0.07], 0.43, 'tailLight') ],
}
