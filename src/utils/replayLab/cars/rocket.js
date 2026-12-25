// Rocket (18_american): a 70s American sports coupe: a long bonnet, a grille between wide headlights over a low
// front skirt, a sloping rear window over a short deck rising gently at its tail, and chrome bumpers. Sized by its
// track, so the wheels sit where the game's do.
import { pair } from './shapes.js'

export const ROCKET = {
  belt: 0.92, roof: [-0.4, 0.11], top: 1.31, size: [4.64, 1.68, 1.31],
  wheels: { radius: 0.305, width: 0.243, at: [-0.546, 0.623] },
  parts: [
    { profile: [[-0.98, 0.24], [0.97, 0.24], [1.0, 0.38], [1.0, 0.55], [0.98, 0.58], [0.97, 0.76], [0.9, 0.83],
                [0.75, 0.87], [0.5, 0.9], [0.3, 0.92], [-0.6, 0.93], [-0.75, 0.89], [-0.9, 0.88], [-0.95, 0.9],
                [-0.97, 0.6]], across: 1.02, shade: 'body' },
    { profile: [[-0.61, 0.91], [0.3, 0.88], [0.09, 1.25], [-0.38, 1.27], [-0.45, 1.22]], across: 0.83, shade: 'glass' },
    { box: [-0.4, 0.11, 1.25, 1.31, 0.76], shade: 'body' },                     // roof panel
    { box: [0.97, 1.01, 0.36, 0.55, 1.02], shade: 'chrome' },                   // bumpers
    { box: [-1.01, -0.97, 0.42, 0.62, 0.95], shade: 'chrome' },
    { box: [0.975, 0.98, 0.51, 0.74, 0.6], shade: 'grille' },
    ...pair([0.975, 0.985, 0.53, 0.72, 0.21], 0.38, 'headlight'),
    ...pair([0.8, 0.88, 0.84, 0.875, 0.12], 0.11, 'dark'),                     // two holes in the bonnet
    ...[0.645, 0.735].flatMap(y => pair([-0.975, -0.965, y, y + 0.07, 0.15], 0.34, 'tailLight')) ],   // each tail light: two thin bars, stacked
}
