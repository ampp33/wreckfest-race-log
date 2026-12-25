// Gorbie (46_european): an 80s European four-door: a short boot, an upright rear window under a spoiler kicking up
// off the roof, a grille with round headlights in its ends, and bumpers. Its wheels sit on the game's own front and
// rear tracks.
import { lamps, pair } from './shapes.js'

export const GORBIE = {
  belt: 0.88, roof: [-0.38, 0.3], top: 1.35, size: [4.05, 1.71, 1.35],
  wheels: { radius: 0.28, width: 0.259, track: 1.418, rearTrack: 1.562, at: [-0.493, 0.694] },
  parts: [
    { profile: [[-1.0, 0.22], [0.98, 0.22], [1.0, 0.32], [1.0, 0.76], [0.95, 0.78], [0.8, 0.83], [0.6, 0.87],
                [0.5, 0.9], [-0.65, 0.88], [-0.8, 0.83], [-1.0, 0.77]], across: 0.95, shade: 'body' },
    { profile: [[-0.65, 0.86], [0.5, 0.88], [0.3, 1.3], [-0.35, 1.3], [-0.47, 1.24]], across: 0.77, shade: 'glass' },
    { box: [-0.35, 0.3, 1.3, 1.35, 0.74], shade: 'body' },                      // roof panel, over the windows only
    // spoiler kicking up off the roof's back edge, its tip no higher than the roof (the game car is 1.35 m tall)
    { profile: [[-0.35, 1.26], [-0.47, 1.26], [-0.55, 1.34], [-0.5, 1.35], [-0.42, 1.3], [-0.35, 1.3]], across: 0.72,
      shade: 'body' },
    { box: [0.97, 1.0, 0.31, 0.48, 0.88], shade: 'chrome' },                    // bumpers
    { box: [-1.0, -0.97, 0.25, 0.43, 0.84], shade: 'chrome' },
    { box: [1.0, 1.005, 0.53, 0.72, 0.84], shade: 'grille' },                  // grille across the nose, round lights in its ends
    ...lamps([1.01, 0.625, 0.075], [-0.35, 0.35], 'headlight'),
    ...[0.53, 0.61].flatMap(y => pair([-1.005, -1.0, y, y + 0.06, 0.2], 0.29, 'tailLight')),   // each tail light: two thin bars, stacked
    ...pair([0.35, 0.4, 0.86, 0.98, 0.13], 0.45, 'body') ],                    // mirrors
}
