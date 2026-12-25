// Grand Duke (34_american): a big American four-door: long bonnet and boot, a formal roof with a near-upright rear
// window and a raised lip on its back edge, a full-width grille and heavy chrome bumpers. Sized by its track, so the
// wheels sit where the game's do.
import { lamps, pair } from './shapes.js'

export const GRAND_DUKE = {
  belt: 1.07, roof: [-0.38, 0.27], top: 1.7, size: [5.53, 1.83, 1.7],
  wheels: { radius: 0.354, width: 0.295, at: [-0.495, 0.66] },
  parts: [
    { profile: [[-0.98, 0.33], [0.98, 0.33], [1.0, 0.5], [1.0, 0.95], [0.9, 0.99], [0.7, 1.04], [0.45, 1.07],
                [-0.46, 1.07], [-0.7, 1.07], [-0.96, 1.0], [-0.98, 0.65]], across: 1.11, shade: 'body' },
    { profile: [[-0.46, 1.05], [0.45, 1.06], [0.27, 1.5], [-0.37, 1.5]], across: 0.91, shade: 'glass' },
    { box: [-0.38, 0.27, 1.5, 1.56, 0.86], shade: 'body' },                     // roof panel
    { box: [-0.4, -0.3, 1.56, 1.7, 0.86], shade: 'body' },                      // lip on the roof's back edge
    { box: [0.97, 1.01, 0.36, 0.6, 1.03], shade: 'chrome' },                    // bumpers
    { box: [-1.01, -0.97, 0.41, 0.76, 1.07], shade: 'chrome' },
    { box: [1.0, 1.005, 0.62, 0.86, 0.89], shade: 'grille' },
    ...lamps([1.01, 0.74, 0.09], [-0.37, -0.265, 0.265, 0.37], 'headlight'),    // two round lights each side, in the grille
    ...pair([0.4, 0.45, 1.0, 1.19, 0.06], 0.53, 'body') ],                     // mirrors
}
