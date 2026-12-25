// Little Thrasher (35_american): a small lifted pickup: a tall square front with a full-width grille, a short cab
// with a lip over its back window, an open bed with a floor below its sides, and solid bumpers. Its bed rails and
// chains are left off. Its wheels sit on the game's own front and rear tracks.
import { pair } from './shapes.js'

export const LITTLE_THRASHER = {
  belt: 1.14, roof: [-0.17, 0.24], top: 1.7, size: [4.65, 1.68, 1.7],
  wheels: { radius: 0.345, width: 0.287, track: 1.34, rearTrack: 1.526, at: [-0.579, 0.605] },
  parts: [
    { profile: [[-0.97, 0.43], [0.95, 0.43], [1.0, 0.47], [1.0, 1.1], [0.6, 1.13], [0.4, 1.17], [-0.18, 1.15],
                [-0.2, 0.85], [-0.94, 0.85], [-0.94, 1.12], [-0.97, 1.12]], across: 1.07, shade: 'body' },   // square nose; dips to the bed's floor
    ...pair([-0.97, -0.18, 0.85, 1.12, 0.07], 0.5, 'body'),                    // the bed's sides
    { box: [-0.94, -0.2, 0.85, 0.87, 0.93], shade: 'dark' },                    // its floor
    { profile: [[-0.16, 1.12], [0.4, 1.15], [0.23, 1.55], [-0.14, 1.55]], across: 0.82, shade: 'glass' },
    { box: [-0.17, 0.24, 1.55, 1.61, 0.82], shade: 'body' },                    // cab roof
    { box: [-0.18, -0.09, 1.61, 1.7, 0.69], shade: 'body' },                    // lip over the back window
    { box: [0.97, 1.01, 0.44, 0.76, 0.93], shade: 'chrome' },                   // bumpers
    { box: [-1.0, -0.96, 0.34, 0.51, 0.89], shade: 'chrome' },
    { box: [1.0, 1.005, 0.78, 1.02, 0.88], shade: 'grille' },
    ...[0.82, 0.91].flatMap(y => pair([1.0, 1.01, y, y + 0.07, 0.14], 0.36, 'headlight')),   // each: two thin lights, stacked
    ...pair([-0.985, -0.975, 0.75, 1.0, 0.08], 0.42, 'tailLight'),
    ...pair([0.15, 0.32, 1.1, 1.29, 0.1], 0.5, 'dark') ],                      // mirrors
}
