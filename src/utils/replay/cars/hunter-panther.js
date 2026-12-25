// Hunter Panther (15_race_car): a low 70s coupe as a racer: a long sloping bonnet, a small glasshouse with a steep
// rear window, a short deck rising gently into a ducktail, a low air dam and thin chrome bumpers. Sized by its
// track, so the wheels sit where the game's do.
import { lamps, pair } from './shapes.js'

export const HUNTER_PANTHER = {
  belt: 0.88, roof: [-0.32, 0.07], top: 1.24, size: [4.81, 1.72, 1.24],
  wheels: { radius: 0.334, width: 0.268, at: [-0.483, 0.593] },
  parts: [
    { profile: [[-0.97, 0.22], [0.95, 0.22], [1.0, 0.29], [1.0, 0.46], [0.96, 0.5], [0.95, 0.7], [0.85, 0.75],
                [0.6, 0.82], [0.28, 0.88], [-0.56, 0.92], [-0.7, 0.92], [-0.85, 0.9], [-0.92, 0.96], [-0.96, 0.89],
                [-0.98, 0.5]], across: 1.03, shade: 'body' },
    { profile: [[-0.56, 0.9], [0.28, 0.87], [0.08, 1.19], [-0.3, 1.2], [-0.45, 1.15]], across: 0.81, shade: 'glass' },
    { box: [-0.32, 0.07, 1.19, 1.24, 0.76], shade: 'body' },                    // roof panel
    { box: [0.97, 1.01, 0.29, 0.46, 0.91], shade: 'chrome' },                   // bumpers
    { box: [-1.0, -0.96, 0.33, 0.5, 0.91], shade: 'chrome' },
    // a wide pill-shaped headlight at each corner (a box with round ends), a low grille between them
    ...pair([0.962, 0.968, 0.53, 0.67, 0.16], 0.32, 'headlight'),
    ...lamps([0.965, 0.6, 0.07], [-0.4, -0.24, 0.24, 0.4], 'headlight'),
    { box: [0.955, 0.962, 0.5, 0.6, 0.3], shade: 'grille' },
    // tall tail lights in the rear corners
    ...pair([-0.98, -0.97, 0.55, 0.8, 0.12], 0.42, 'tailLight'),
    ...pair([0.08, 0.12, 0.81, 0.96, 0.09], 0.49, 'body') ],                   // mirrors
}
