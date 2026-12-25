// Sunrise Super (13_asian): a 70s Japanese fastback sports coupe: a long bonnet with covered headlights at its
// corners over a wide intake, a short glasshouse, a sloping hatch down to a short tail, and a thin chrome rear
// bumper. Its front nudge bar is left off. Sized by its track, so the wheels sit where the game's do.
import { pair } from './shapes.js'

export const SUNRISE_SUPER = {
  belt: 0.97, roof: [-0.38, -0.08], top: 1.32, size: [4.21, 1.57, 1.32],
  wheels: { radius: 0.318, width: 0.255, at: [-0.55, 0.559] },
  parts: [
    { profile: [[-1.0, 0.3], [0.96, 0.3], [1.0, 0.3], [0.97, 0.5], [0.95, 0.75], [0.85, 0.79], [0.7, 0.87],
                [0.5, 0.92], [0.2, 0.97], [-0.82, 0.97], [-0.9, 0.9], [-0.94, 0.86], [-0.95, 0.92], [-0.99, 0.92],
                [-0.99, 0.6]], across: 1.04, shade: 'body' },   // the tail tapers down to a spoiler, its top level with the ground
    { profile: [[-0.82, 0.97], [0.19, 0.94], [-0.11, 1.27], [-0.35, 1.29], [-0.5, 1.22]], across: 0.88, shade: 'glass' },
    { box: [-0.38, -0.08, 1.27, 1.32, 0.75], shade: 'body' },                   // roof panel
    { box: [-1.01, -0.97, 0.37, 0.54, 0.92], shade: 'chrome' },                 // rear bumper
    { box: [0.985, 0.99, 0.32, 0.46, 0.95], shade: 'grille' },                  // a low grille across the whole nose
    { box: [0.97, 1.01, 0.26, 0.32, 1.0], shade: 'chrome' },                    // thin front bumper under it
    ...pair([0.88, 0.95, 0.68, 0.8, 0.14], 0.4, 'headlight'),                  // white cubes sunk in the bonnet's front corners
    ...pair([0.01, 0.05, 0.86, 1.0, 0.1], 0.5, 'body') ],                      // mirrors
}
