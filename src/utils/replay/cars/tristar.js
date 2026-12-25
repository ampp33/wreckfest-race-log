// Tristar (08_asian): an 80s Japanese four-door: a low sloping nose with a grille between wide headlights over an air
// dam, a sloping rear window over a short boot, four round tail lights, and thin bumpers. Sized by its track, so the
// wheels sit where the game's do.
import { lamps, pair } from './shapes.js'

export const TRISTAR = {
  belt: 0.91, roof: [-0.35, 0.13], top: 1.35, size: [4.6, 1.58, 1.35],
  wheels: { radius: 0.31, width: 0.2, at: [-0.497, 0.683] },
  parts: [
    { profile: [[-0.98, 0.2], [0.97, 0.2], [1.0, 0.38], [0.97, 0.5], [0.97, 0.7], [0.9, 0.76], [0.75, 0.81],
                [0.55, 0.86], [0.4, 0.91], [-0.66, 0.93], [-0.75, 0.89], [-0.95, 0.91], [-0.99, 0.5]],
      across: 1.03, shade: 'body' },
    { profile: [[-0.67, 0.91], [0.4, 0.88], [0.17, 1.28], [-0.3, 1.33], [-0.4, 1.27]], across: 0.91, shade: 'glass' },
    { box: [-0.35, 0.13, 1.29, 1.35, 0.82], shade: 'body' },                    // roof panel
    { box: [0.97, 1.01, 0.38, 0.44, 0.84], shade: 'chrome' },                   // bumpers
    { box: [-1.01, -0.97, 0.37, 0.51, 0.91], shade: 'chrome' },
    { box: [0.97, 0.975, 0.5, 0.63, 0.51], shade: 'grille' },
    ...pair([0.97, 0.975, 0.5, 0.67, 0.22], 0.36, 'headlight'),
    ...lamps([-0.985, 0.645, 0.055], [-0.38, -0.29, 0.29, 0.38], 'tailLight'),
    ...pair([0.33, 0.4, 0.82, 0.97, 0.08], 0.49, 'body') ],                    // mirrors
}
