// Cardinal (40_american): a big four-door saloon: long bonnet and boot, body-coloured bumpers, wide headlights
// beside a small grille. The brush guard and push bar are left off. Sized by its track, so the wheels sit where
// the game's do.
import { pair } from './shapes.js'

export const CARDINAL = {
  belt: 0.99, roof: [-0.45, 0.12], top: 1.48, size: [5.49, 1.86, 1.48],
  wheels: { radius: 0.34, width: 0.283, track: 1.618, rearTrack: 1.68, at: [-0.504, 0.561] },
  parts: [
    { profile: [[-1, 0.26], [0.95, 0.26], [0.96, 0.61], [0.92, 0.62], [0.92, 0.84], [0.85, 0.87], [0.6, 0.95],
                [0.36, 0.99], [-0.62, 1.05], [-0.8, 1.03], [-0.95, 1.03], [-0.96, 0.68], [-1, 0.64]],
      across: 1.05, shade: 'body' },
    { profile: [[-0.62, 1.03], [0.37, 0.98], [0.11, 1.4], [-0.46, 1.4]], across: 0.86, shade: 'glass' },
    { box: [-0.45, 0.12, 1.39, 1.48, 0.82], shade: 'body' },                    // roof panel
    { box: [0.92, 0.925, 0.58, 0.8, 0.44], shade: 'grille' },
    ...pair([0.92, 0.925, 0.6, 0.75, 0.26], 0.355, 'headlight'),
    ...pair([-0.965, -0.955, 0.7, 0.95, 0.33], 0.28, 'tailLight'),
    ...pair([0.18, 0.23, 0.98, 1.12, 0.11], 0.52, 'body') ],                   // mirrors
}
