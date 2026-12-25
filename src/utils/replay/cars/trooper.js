// Trooper (47_american): a square off-roader with a hard top: a flat bonnet, an upright grille with round headlights
// over a valance, an upright windscreen, a tall hard top with side windows and a small lip on its roof, side steps,
// dark beam bumpers, and big wheels standing out past the body. Sized by its track.
import { pair } from './shapes.js'

export const TROOPER = {
  belt: 1.25, roof: [-0.98, 0.02], top: 2.03, size: [3.82, 1.93, 2.03],
  wheels: { radius: 0.399, width: 0.365, at: [-0.615, 0.614] },
  parts: [
    { profile: [[-0.98, 0.5], [0.8, 0.5], [0.81, 1.19], [0.75, 1.23], [0.15, 1.28], [-0.98, 1.25], [-0.99, 0.85]],
      across: 0.8, shade: 'body' },
    { profile: [[-0.98, 1.25], [0.12, 1.27], [0.02, 1.84], [0.0, 1.9], [-0.88, 1.95], [-0.98, 1.9]], across: 0.81,
      shade: 'body' },                                                           // hard top
    { box: [-0.81, 0.02, 1.25, 1.77, 0.82], shade: 'glass' },                   // side windows
    { profile: [[0.1, 1.3], [0.12, 1.3], [0.04, 1.78], [0.02, 1.78]], across: 0.73, shade: 'glass' },   // windscreen
    { box: [-0.99, -0.98, 1.23, 1.8, 0.51], shade: 'glass' },                   // rear window
    { box: [-0.88, -0.76, 1.95, 2.03, 0.75], shade: 'body' },                   // lip on the roof
    { box: [0.81, 1.0, 0.35, 0.59, 0.72], shade: 'body' },                      // front valance
    { box: [0.81, 0.96, 0.58, 0.74, 0.89], shade: 'dark' },                     // bumpers
    { box: [-1.0, -0.96, 0.51, 0.63, 0.67], shade: 'dark' },
    { box: [0.81, 0.815, 0.71, 1.17, 0.57], shade: 'grille' },
    ...pair([0.815, 0.82, 0.98, 1.12, 0.11], 0.2, 'headlight'),
    ...pair([-0.46, 0.36, 0.48, 0.62, 0.21], 0.4, 'dark'),                     // side steps
    ...pair([-0.99, -0.98, 0.9, 1.1, 0.08], 0.36, 'tailLight'),
    ...pair([-0.01, 0.05, 1.25, 1.53, 0.11], 0.46, 'dark') ],                  // mirrors
}
