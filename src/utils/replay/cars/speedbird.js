// Speedbird (01_american): a late-60s American fastback coupe: a long bonnet, a dark opening each side of the
// nose, a roof sloping in one line to a short tail with a dark panel across it, and chrome bumpers. Sized by its
// track, so the wheels sit where the game's do.
import { pair } from './shapes.js'

export const SPEEDBIRD = {
  belt: 0.99, roof: [-0.4, 0.07], top: 1.35, size: [4.68, 1.73, 1.35],
  wheels: { radius: 0.321, width: 0.255, at: [-0.568, 0.593] },
  parts: [
    { profile: [[-0.98, 0.25], [0.97, 0.25], [1.0, 0.5], [0.98, 0.86], [0.9, 0.89], [0.75, 0.97], [0.5, 0.99],
                [0.3, 0.99], [-0.7, 1.05], [-0.8, 0.97], [-0.9, 0.89], [-0.97, 0.88], [-0.99, 0.5]],
      across: 1.05, shade: 'body' },
    { profile: [[-0.71, 1.03], [0.3, 0.96], [0.1, 1.29], [-0.2, 1.33], [-0.45, 1.27], [-0.6, 1.13]], across: 0.84,
      shade: 'glass' },
    { box: [-0.4, 0.07, 1.29, 1.35, 0.8], shade: 'body' },                      // roof panel
    { box: [0.97, 1.01, 0.48, 0.63, 1.0], shade: 'chrome' },                    // bumpers
    { box: [-1.01, -0.97, 0.5, 0.66, 1.0], shade: 'chrome' },
    ...pair([0.99, 1.0, 0.6, 0.82, 0.4], 0.22, 'grille'),                      // a dark opening each side, light and grille in one
    { box: [-0.995, -0.985, 0.68, 0.86, 0.84], shade: 'dark' } ],               // one long dark panel across the tail
}
