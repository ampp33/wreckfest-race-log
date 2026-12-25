// Wildking (36_american): a late-60s American muscle coupe: a long bonnet, a full-width grille with its headlights
// at the ends, a fastback rear window over a short deck, and chrome bumpers. Sized by its track, so the wheels sit
// where the game's do.
import { lamps, pair } from './shapes.js'

export const WILDKING = {
  belt: 0.95, roof: [-0.42, 0.08], top: 1.29, size: [4.78, 1.79, 1.29],
  wheels: { radius: 0.325, width: 0.282, at: [-0.55, 0.591] },
  parts: [
    { profile: [[-0.98, 0.31], [0.97, 0.31], [1.0, 0.47], [0.97, 0.52], [0.97, 0.77], [0.9, 0.84], [0.75, 0.92],
                [0.5, 0.96], [0.3, 0.95], [-0.8, 1.04], [-0.9, 0.99], [-0.94, 0.97], [-0.96, 1.02], [-0.99, 1.02],
                [-0.99, 0.62]], across: 1.02, shade: 'body' },                   // the tail tapers down to a spoiler,
                                                                                  // its top level with the ground
    { profile: [[-0.81, 1.04], [0.31, 0.92], [0.1, 1.24], [-0.25, 1.29], [-0.45, 1.23]], across: 0.83, shade: 'glass' },
    { box: [-0.42, 0.08, 1.24, 1.29, 0.78], shade: 'body' },                    // roof panel
    { box: [0.97, 1.01, 0.42, 0.54, 0.87], shade: 'chrome' },                   // bumpers
    { box: [-1.01, -0.97, 0.49, 0.62, 0.96], shade: 'chrome' },
    { box: [0.97, 0.975, 0.53, 0.76, 0.92], shade: 'grille' },                  // one long dark grille
    ...lamps([0.98, 0.645, 0.08], [-0.37, 0.37], 'body'),                       // round headlight covers in the body colour
    ...[0.23, 0.36].flatMap(x => pair([-0.995, -0.985, 0.68, 0.78, 0.12], x, 'tailLight')),   // each tail light: two short ones side by side
    ...pair([0.06, 0.13, 0.91, 1.03, 0.07], 0.46, 'body') ],                   // mirrors
}
