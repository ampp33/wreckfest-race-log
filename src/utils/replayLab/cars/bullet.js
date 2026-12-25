// Bullet (39_american): a long, low 70s coupe: flat bonnet and deck, a recessed rear window between the roof's
// side panels, a small wing on the roof's back edge, and chrome bumpers. Sized by its track, so the wheels sit
// where the game's do.
import { lamps, pair } from './shapes.js'

export const BULLET = {
  belt: 0.91, roof: [-0.41, 0.16], top: 1.31, size: [5.33, 1.8, 1.31],
  wheels: { radius: 0.353, width: 0.294, at: [-0.506, 0.608] },
  parts: [
    { profile: [[-0.98, 0.25], [0.97, 0.25], [0.99, 0.4], [1.0, 0.72], [0.95, 0.8], [0.7, 0.87], [0.36, 0.91],
                [-0.58, 0.95], [-0.7, 0.92], [-0.9, 0.85], [-0.98, 0.8], [-1, 0.6]], across: 1.08, shade: 'body' },
    { profile: [[-0.72, 0.91], [0.36, 0.9], [0.16, 1.27], [-0.4, 1.27], [-0.46, 1.19]], across: 0.81, shade: 'glass' },
    { box: [-0.41, 0.16, 1.26, 1.31, 0.74], shade: 'body' },                    // roof panel
    ...[-0.42, 0.42].map(x => ({ profile: [[-0.74, 0.91], [-0.4, 0.95], [-0.4, 1.29], [-0.47, 1.2], [-0.62, 1.03]],
                                 across: 0.08, at: x, shade: 'body' })),       // the roof's side panels, beside the rear window
    { box: [-0.42, -0.31, 1.31, 1.39, 0.71], shade: 'body' },                   // wing on the roof's back edge
    { box: [0.97, 1.01, 0.36, 0.51, 1.02], shade: 'chrome' },                   // bumpers
    { box: [-1.01, -0.97, 0.43, 0.6, 1.02], shade: 'chrome' },
    { box: [1.0, 1.005, 0.52, 0.72, 0.92], shade: 'grille' },                  // full-width grille, two round lights each end
    ...lamps([1.005, 0.62, 0.065], [-0.38, -0.3, 0.3, 0.38], 'headlight'),
    ...pair([-1.005, -1.0, 0.6, 0.7, 0.25], 0.32, 'tailLight'),
    ...pair([0.15, 0.21, 0.83, 0.96, 0.05], 0.51, 'body') ],                   // mirrors
}
