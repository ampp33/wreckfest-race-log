// Hammerhead (16_european): a boxy estate: a long flat roof to an upright tailgate window with a small lip over it,
// a tall grille between square headlights, tall tail lights at the corners, and bumpers. Sized by its track, so the wheels
// sit where the game's do.
import { pair } from './shapes.js'

export const HAMMERHEAD = {
  belt: 1.06, roof: [-0.92, 0.22], top: 1.6, size: [4.84, 1.58, 1.6],
  wheels: { radius: 0.321, width: 0.194, rearWidth: 0.215, at: [-0.492, 0.631] },
  parts: [
    { profile: [[-0.98, 0.28], [0.98, 0.28], [1.0, 0.4], [1.0, 0.52], [0.96, 0.6], [0.95, 0.9], [0.8, 0.96],
                [0.6, 1.01], [0.45, 1.07], [-0.95, 1.06], [-0.97, 0.6]], across: 1.09, shade: 'body' },
    { profile: [[-0.95, 1.02], [0.45, 1.06], [0.21, 1.48], [-0.9, 1.48]], across: 0.91, shade: 'glass' },
    { box: [-0.92, 0.22, 1.48, 1.55, 0.86], shade: 'body' },                    // roof panel
    { box: [-0.88, -0.79, 1.55, 1.6, 0.72], shade: 'body' },                    // lip over the tailgate
    { box: [0.97, 1.01, 0.38, 0.54, 1.04], shade: 'chrome' },                   // bumpers
    { box: [-1.01, -0.97, 0.39, 0.6, 1.08], shade: 'chrome' },
    { box: [0.95, 0.96, 0.58, 0.84, 0.45], shade: 'grille' },                   // a tall grille with a square light each side
    ...pair([0.95, 0.96, 0.62, 0.82, 0.19], 0.345, 'headlight'),
    ...pair([-0.98, -0.97, 0.63, 0.97, 0.08], 0.45, 'tailLight') ],
}
