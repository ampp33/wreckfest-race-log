// WarDigger (25_military_pickup): a lifted military pickup on big wheels (doubles at the back): a tall square front
// with a full-width grille, an upright cab with a rocket launcher on its roof, an open bed with an ammunition box,
// jerry cans on its sides, and dark bumpers. Its roll cages and racks are left off, and the front bumper stops at
// its beam (the guard above it is left off). Sized by its tracks, so the wheels sit where the game's do.
import { pair } from './shapes.js'

export const WARDIGGER = {
  belt: 1.5, roof: [-0.17, 0.12], top: 2.16, size: [5.33, 2.09, 2.16],
  wheels: { radius: 0.453, width: 0.359, rearWidth: 0.61, at: [-0.499, 0.532] },
  parts: [
    { profile: [[-0.95, 0.63], [0.95, 0.63], [1.0, 0.7], [0.97, 1.0], [0.9, 1.38], [0.8, 1.43], [0.31, 1.5],
                [-0.16, 1.5], [-0.18, 1.1], [-0.86, 1.1], [-0.86, 1.47], [-0.88, 1.47], [-0.9, 0.97]], across: 0.88,
      shade: 'body' },                                                            // dips to the bed's floor behind the cab
    ...pair([-0.88, -0.17, 1.1, 1.48, 0.06], 0.41, 'body'),                    // the bed's sides
    { box: [-0.86, -0.18, 1.1, 1.12, 0.78], shade: 'dark' },                    // its floor
    { box: [-0.52, -0.31, 1.1, 1.4, 0.31], shade: 'seat' },                     // ammunition box, in the bed
    { profile: [[-0.17, 1.48], [0.31, 1.49], [0.13, 1.96], [0.12, 1.99], [-0.17, 1.99]], across: 0.86, shade: 'body' },   // cab
    { profile: [[0.3, 1.5], [0.32, 1.5], [0.15, 1.94], [0.13, 1.94]], across: 0.72, shade: 'glass' },   // windscreen
    { box: [-0.13, 0.26, 1.55, 1.92, 0.87], shade: 'glass' },                   // side windows
    { box: [-0.18, -0.17, 1.55, 1.9, 0.7], shade: 'glass' },                    // back window
    { box: [-0.32, 0.28, 2.0, 2.16, 0.12], at: -0.19, shade: 'dark' },          // rocket launcher on the roof
    ...pair([-0.28, -0.14, 0.87, 1.39, 0.067], 0.49, 'dark'),                  // jerry cans
    ...pair([-0.83, -0.7, 0.91, 1.43, 0.067], 0.5, 'dark'),
    { box: [0.95, 1.0, 0.62, 1.0, 0.8], shade: 'dark' },                        // bumpers
    { box: [-1.0, -0.93, 0.52, 0.91, 0.84], shade: 'dark' },
    { box: [0.97, 0.975, 1.0, 1.28, 0.74], shade: 'grille' },
    ...pair([0.97, 0.98, 1.05, 1.25, 0.1], 0.3, 'headlight'),
    ...pair([-0.905, -0.895, 1.1, 1.3, 0.06], 0.4, 'tailLight'),
    ...pair([0.02, 0.13, 1.43, 1.92, 0.05], 0.42, 'dark') ],                    // mirrors
}
