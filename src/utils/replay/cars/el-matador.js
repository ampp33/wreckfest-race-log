// El Matador (10_american): a 70s coupe-utility: long bonnet, a short cabin with an upright rear window
// between sloping side panels, an open bed behind it, a full-width grille and chrome bumpers. Sized by its
// track, so the wheels sit where the game's do.
import { pair } from './shapes.js'

export const EL_MATADOR = {
  belt: 1.0, roof: [-0.2, 0.15], top: 1.38, size: [5.0, 1.75, 1.38],
  wheels: { radius: 0.33, width: 0.286, at: [-0.504, 0.64] },
  parts: [
    { profile: [[-0.98, 0.35], [0.98, 0.35], [1.0, 0.57], [0.95, 0.58], [0.92, 0.88], [0.85, 0.92], [0.75, 1.0],
                [0.6, 1.04], [0.4, 1.07], [0.36, 1.0], [-0.22, 1.06], [-0.24, 0.75], [-0.95, 0.75], [-0.95, 1.07],
                [-1.0, 1.04], [-1.0, 0.5]], across: 1.05, shade: 'body' },   // dips to the bed's floor behind the cab
    ...pair([-0.98, -0.22, 0.75, 1.07, 0.07], 0.49, 'body'),                   // the bed's sides
    { box: [-0.95, -0.24, 0.75, 0.77, 0.88], shade: 'dark' },                   // its floor
    { profile: [[-0.21, 1.0], [0.36, 0.98], [0.15, 1.33], [-0.18, 1.33], [-0.21, 1.05]], across: 0.86, shade: 'glass' },
    { box: [-0.2, 0.15, 1.33, 1.38, 0.82], shade: 'body' },                     // roof panel
    ...[-0.43, 0.43].map(x => ({ profile: [[-0.4, 1.06], [-0.2, 1.06], [-0.2, 1.33], [-0.25, 1.22]], across: 0.08,
                                 at: x, shade: 'body' })),                     // side panels beside the rear window
    { box: [0.97, 1.01, 0.37, 0.58, 0.97], shade: 'chrome' },                   // bumpers
    { box: [-1.01, -0.97, 0.43, 0.65, 1.0], shade: 'chrome' },
    { box: [0.95, 0.955, 0.6, 0.86, 0.6], shade: 'grille' },
    ...pair([0.95, 0.955, 0.62, 0.84, 0.17], 0.39, 'headlight'),
    ...pair([0.165, 0.215, 0.93, 1.09, 0.1], 0.5, 'body') ],                   // mirrors
}
