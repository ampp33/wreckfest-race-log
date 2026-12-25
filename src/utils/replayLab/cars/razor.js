// Razor (41_asian): a 90s Japanese sports coupe: a low nose with headlights flush on its slope, a big bumper intake
// and deep splitter, a long glass hatch down to a short tail, and a large rear wing on two uprights. Sized by its
// track, so the wheels sit where the game's do.
import { pair } from './shapes.js'

const LIGHT_ON_NOSE = [[0.9, 0.708], [0.962, 0.608], [0.966, 0.622], [0.904, 0.722]]   // a thin strip on the nose's slope
const WING_UPRIGHT = [[-0.95, 1.0], [-0.85, 1.0], [-0.86, 1.2], [-0.93, 1.2]]

export const RAZOR = {
  belt: 0.93, roof: [-0.4, 0.1], top: 1.33, size: [4.71, 1.74, 1.33],
  wheels: { radius: 0.325, width: 0.301, at: [-0.583, 0.563] },
  parts: [
    { profile: [[-1.0, 0.12], [0.98, 0.12], [1.0, 0.1], [1.0, 0.51], [0.95, 0.63], [0.85, 0.77], [0.75, 0.85],
                [0.5, 0.91], [0.4, 0.93], [-0.73, 0.99], [-0.95, 1.0], [-0.98, 0.67], [-1.0, 0.6]], across: 1.05, shade: 'body' },
    { profile: [[-0.74, 0.98], [0.4, 0.9], [0.1, 1.28], [-0.3, 1.3], [-0.4, 1.28]], across: 0.85, shade: 'glass' },
    { box: [-0.4, 0.1, 1.28, 1.33, 0.78], shade: 'body' },                      // roof panel
    { box: [-0.97, -0.81, 1.2, 1.27, 0.94], shade: 'body' },                    // rear wing
    ...[-0.34, 0.34].map(x => ({ profile: WING_UPRIGHT, across: 0.03, at: x, shade: 'body' })),
    { box: [0.9, 1.0, 0.06, 0.12, 0.78], shade: 'dark' },                      // splitter
    { box: [1.0, 1.005, 0.24, 0.48, 0.36], shade: 'grille' },                   // big middle intake in the bumper...
    ...pair([1.0, 1.005, 0.26, 0.42, 0.12], 0.33, 'grille'),                   // ...and a smaller one each side
    { profile: LIGHT_ON_NOSE, across: 0.3, shade: 'grille' },                   // upper grille between the headlights
    ...[-0.32, 0.32].map(x => ({ profile: LIGHT_ON_NOSE, across: 0.25, at: x, shade: 'headlight' })),
    { box: [0.55, 0.7, 0.875, 0.905, 0.3], shade: 'dark' },                     // vent in the bonnet
    ...pair([-0.985, -0.975, 0.7, 0.9, 0.19], 0.34, 'tailLight'),
    ...pair([0.15, 0.21, 0.91, 1.04, 0.13], 0.5, 'body') ],                    // mirrors
}
