// Dominator (21_european): a boxy European four-door saloon: a tall upright nose with a narrow grille between wide
// headlights, a long flat bonnet and boot, and plain bumpers. Sized by its track, so the wheels sit where the
// game's do.
import { lamps, pair } from './shapes.js'

export const DOMINATOR = {
  belt: 1.1, roof: [-0.36, 0.22], top: 1.52, size: [4.78, 1.66, 1.52],
  wheels: { radius: 0.334, width: 0.255, at: [-0.538, 0.665] },
  parts: [
    { profile: [[-0.98, 0.25], [0.96, 0.25], [0.97, 0.5], [0.97, 0.97], [0.93, 1.0], [0.8, 1.03], [0.6, 1.07],
                [0.45, 1.1], [-0.56, 1.08], [-0.7, 1.05], [-0.9, 1.0], [-0.95, 0.92], [-0.96, 0.5]],
      across: 1.02, shade: 'body' },
    { profile: [[-0.57, 1.06], [0.45, 1.08], [0.22, 1.48], [-0.36, 1.48]], across: 0.89, shade: 'glass' },
    { box: [-0.36, 0.22, 1.47, 1.52, 0.8], shade: 'body' },                     // roof panel
    { box: [0.96, 1.0, 0.29, 0.5, 0.95], shade: 'chrome' },                     // bumpers
    { box: [-1.0, -0.96, 0.28, 0.48, 0.95], shade: 'chrome' },
    { box: [0.97, 0.975, 0.55, 0.93, 0.46], shade: 'grille' },
    ...lamps([0.98, 0.8, 0.09], [-0.36, 0.36], 'headlight'),                    // a big round light over a small one, each side
    ...lamps([0.98, 0.6, 0.06], [-0.37, 0.37], 'headlight'),
    ...pair([-0.965, -0.955, 0.6, 0.88, 0.08], 0.44, 'tailLight'),              // tall narrow tail lights in the corners
    ...pair([0.25, 0.28, 1.01, 1.11, 0.1], 0.49, 'body') ],                    // mirrors
}
