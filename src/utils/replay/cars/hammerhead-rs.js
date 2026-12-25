// Hammerhead RS (16_race_car): the Hammerhead estate as a racer: a grille band across the whole nose with the
// headlights in its ends, a body-coloured front skirt with three round driving lights, and mirrors.
import { lamps, pair } from './shapes.js'
import { HAMMERHEAD } from './hammerhead.js'

export const HAMMERHEAD_RS = {
  ...HAMMERHEAD,
  parts: [...HAMMERHEAD.parts.filter(part => part.shade !== 'grille' && part.shade !== 'headlight'),
    { box: [0.95, 0.96, 0.62, 0.86, 0.85], shade: 'grille' },
    ...pair([0.955, 0.965, 0.66, 0.82, 0.16], 0.33, 'headlight'),
    { box: [0.9, 0.99, 0.24, 0.44, 1.04], shade: 'body' },                      // front skirt
    ...lamps([0.995, 0.34, 0.04], [-0.07, 0, 0.07], 'headlight'),
    ...pair([0.24, 0.3, 1.06, 1.21, 0.16], 0.51, 'body') ],                    // mirrors
}
