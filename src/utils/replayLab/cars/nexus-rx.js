// Nexus RX (17_asian): a small Japanese hot hatch: a low wedge nose with headlights flush on its slope over a deep
// air dam with fog lights, a long glass hatch sloping down to a high cut-off tail with a spoiler and a little
// upright window, a light band across the whole tail, and body-coloured bumpers. Sized by its track, so the wheels
// sit where the game's do.
import { pair } from './shapes.js'

// a thin strip on the nose's slope, running down to the top edge of the bumper face
const LIGHT_ON_NOSE = [[0.92, 0.62], [0.95, 0.59], [0.995, 0.527], [0.997, 0.545], [0.952, 0.608], [0.922, 0.638]]

export const NEXUS_RX = {
  belt: 0.85, roof: [-0.42, 0.03], top: 1.23, size: [3.68, 1.6, 1.23],
  wheels: { radius: 0.289, width: 0.211, rearWidth: 0.215, at: [-0.625, 0.625] },
  parts: [
    { profile: [[-1.0, 0.18], [0.97, 0.18], [1.0, 0.22], [1.0, 0.52], [0.95, 0.59], [0.85, 0.69], [0.7, 0.76],
                [0.5, 0.84], [0.44, 0.86], [-0.4, 0.85], [-0.9, 0.83], [-0.97, 0.82], [-0.97, 0.66], [-1.0, 0.65]],
      across: 1.03, shade: 'body' },
    // the hatch slopes down to a high, cut-off tail; its glass carries on down the tail as a little upright window
    { profile: [[-0.97, 0.83], [0.44, 0.84], [0.02, 1.2], [-0.42, 1.2], [-0.97, 0.99]], across: 0.85, shade: 'glass' },
    { box: [-0.42, 0.03, 1.18, 1.23, 0.8], shade: 'body' },                     // roof panel
    { box: [-0.99, -0.9, 0.98, 1.02, 0.88], shade: 'body' },                    // spoiler over the hatch's tail edge
    { box: [-0.98, -0.965, 0.67, 0.8, 1.04], shade: 'tailLight' },              // a light band across the whole tail...
    ...pair([-0.975, -0.9, 0.67, 0.8, 0.012], 0.516, 'tailLight'),             // ...wrapping a little round the sides
    ...pair([-1.005, -1.0, 0.3, 0.4, 0.25], 0.3, 'dark'),                      // recesses in the rear bumper
    ...[-0.36, 0.36].map(x => ({ profile: LIGHT_ON_NOSE, across: 0.27, at: x, shade: 'headlight' })),
    ...pair([1.0, 1.006, 0.4, 0.45, 0.1], 0.36, 'headlight'),                  // fog lights under the headlights
    { box: [1.0, 1.005, 0.38, 0.5, 0.5], shade: 'grille' },                     // bumper grille
    ...pair([0.22, 0.3, 0.82, 0.94, 0.16], 0.5, 'body') ],                     // mirrors
}
