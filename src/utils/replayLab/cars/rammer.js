// Rammer (03_american_01): a big American four-door muscle saloon: a long bonnet, a full-width grille with headlights
// at its ends, a short roof between raked screens, a long boot and chrome bumpers. Sized by its track, so the wheels
// sit where the game's do.
import { pair } from './shapes.js'

export const RAMMER = {
  belt: 1.05, roof: [-0.32, 0.19], top: 1.46, size: [5.45, 1.9, 1.46],
  wheels: { radius: 0.343, width: 0.275, at: [-0.476, 0.587] },
  parts: [
    { profile: [[-0.98, 0.28], [0.97, 0.28], [1.0, 0.3], [1.0, 0.53], [0.95, 0.56], [0.95, 0.86], [0.85, 0.92],
                [0.6, 0.99], [0.3, 1.05], [-0.6, 1.05], [-0.75, 0.99], [-0.96, 0.96], [-1.0, 0.6], [-1.0, 0.5]],
      across: 1.03, shade: 'body' },                                             // the tail face leans forward, toward the sky
    { profile: [[-0.6, 1.03], [0.3, 1.03], [0.18, 1.41], [-0.32, 1.41], [-0.4, 1.38]], across: 0.85, shade: 'glass' },
    { box: [-0.32, 0.19, 1.41, 1.46, 0.74], shade: 'body' },                    // roof panel
    { box: [0.97, 1.01, 0.28, 0.53, 0.93], shade: 'chrome' },                   // bumpers
    { box: [-1.01, -0.97, 0.31, 0.59, 0.94], shade: 'chrome' },
    { box: [0.95, 0.955, 0.55, 0.8, 0.6], shade: 'grille' },
    ...pair([0.95, 0.96, 0.58, 0.78, 0.15], 0.4, 'headlight'),
    ...[0.33, 0.38, 0.43].flatMap(x => pair([-0.987, -0.981, 0.68, 0.88, 0.035], x, 'tailLight'))
      .map(part => ({ ...part, tilt: -17 })),                                   // each tail light: three thin upright bars
    ...pair([0.19, 0.23, 0.93, 1.09, 0.095], 0.489, 'body') ],                  // mirrors
}
