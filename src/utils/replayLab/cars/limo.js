// Limo (27_american): a stretched American saloon: a long bonnet, a very long glasshouse ending in a small upright
// rear window, a short boot, a grille between wide headlights, and chrome bumpers. Sized by its track, so the wheels
// sit where the game's do.
import { pair } from './shapes.js'

export const LIMO = {
  belt: 0.95, roof: [-0.56, 0.31], top: 1.39, size: [6.71, 1.73, 1.39],
  wheels: { radius: 0.33, width: 0.286, at: [-0.573, 0.686] },
  parts: [
    { profile: [[-0.98, 0.29], [0.97, 0.29], [1.0, 0.28], [1.0, 0.53], [0.96, 0.56], [0.96, 0.83], [0.85, 0.85],
                [0.6, 0.91], [0.45, 0.95], [-0.62, 0.98], [-0.9, 0.97], [-0.96, 0.87], [-0.98, 0.6]],
      across: 1.09, shade: 'body' },
    { profile: [[-0.6, 0.97], [0.46, 0.93], [0.3, 1.34], [-0.55, 1.34], [-0.6, 1.1]], across: 0.88, shade: 'glass' },
    { box: [-0.56, 0.31, 1.33, 1.39, 0.84], shade: 'body' },                    // roof panel
    { box: [0.97, 1.01, 0.26, 0.53, 1.09], shade: 'chrome' },                   // bumpers
    { box: [-1.01, -0.97, 0.37, 0.58, 1.04], shade: 'chrome' },
    { box: [0.96, 0.965, 0.55, 0.8, 0.49], shade: 'grille' },
    ...pair([0.96, 0.965, 0.55, 0.76, 0.24], 0.38, 'headlight'),
    ...pair([-0.975, -0.965, 0.56, 0.87, 0.07], 0.46, 'tailLight'),
    ...pair([0.35, 0.39, 0.86, 1.01, 0.09], 0.506, 'body') ],                  // mirrors
}
