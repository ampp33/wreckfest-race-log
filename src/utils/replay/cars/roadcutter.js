// Roadcutter (09_american): a 70s American coupe: a long bonnet with a raised strip down its middle, a grille
// between square headlights, a formal roof with a sloping rear window, a long tapering boot and chrome bumpers.
// Sized by its track, so the wheels sit where the game's do.
import { pair } from './shapes.js'

export const ROADCUTTER = {
  belt: 0.97, roof: [-0.32, 0.18], top: 1.38, size: [5.02, 1.83, 1.38],
  wheels: { radius: 0.33, width: 0.32, at: [-0.476, 0.674] },
  parts: [
    { profile: [[-0.98, 0.29], [0.97, 0.29], [1.0, 0.34], [1.0, 0.56], [0.97, 0.58], [0.97, 0.8], [0.9, 0.93],
                [0.8, 0.97], [0.6, 1.0], [0.4, 0.99], [-0.5, 0.97], [-0.6, 0.95], [-0.8, 0.9], [-0.95, 0.84],
                [-0.98, 0.6]], across: 1.01, shade: 'body' },
    { profile: [[0.4, 0.98], [0.6, 0.99], [0.8, 0.96], [0.85, 0.94], [0.85, 0.97], [0.8, 0.99], [0.6, 1.03],
                [0.4, 1.03]], across: 0.3, shade: 'body' },                     // raised strip on the bonnet
    { profile: [[-0.5, 0.95], [0.41, 0.97], [0.21, 1.31], [-0.3, 1.33], [-0.36, 1.25]], across: 0.86, shade: 'glass' },
    { box: [-0.32, 0.18, 1.32, 1.38, 0.8], shade: 'body' },                     // roof panel
    { box: [0.97, 1.01, 0.34, 0.56, 1.04], shade: 'chrome' },                   // bumpers
    { box: [-1.01, -0.97, 0.35, 0.57, 0.97], shade: 'chrome' },
    { box: [0.97, 0.975, 0.58, 0.78, 0.61], shade: 'grille' },
    ...pair([0.97, 0.975, 0.58, 0.78, 0.19], 0.4, 'headlight'),
    ...pair([-0.985, -0.975, 0.57, 0.81, 0.08], 0.43, 'tailLight') ],
}
