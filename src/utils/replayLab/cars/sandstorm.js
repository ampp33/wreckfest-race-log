// Sandstorm (buggy): a desert buggy: a short nose with a slim grille, an open-sided cabin (its window holes drawn as
// glass) under a roof sloping back over the engine deck to a flip-up lip, solid bumpers, and big wheels, the rear
// ones wider, standing out past the body. Its wheels sit on the game's own track.
import { pair } from './shapes.js'

export const SANDSTORM = {
  belt: 1.1, roof: [-0.45, 0.18], top: 1.68, size: [4.85, 2.33, 1.68],
  // both axles' centres sit 0.443 m up; the rear tyre's measured 0.548 m radius would put it into the ground
  wheels: { radius: 0.443, width: 0.345, rearWidth: 0.54, track: 1.925, at: [-0.571, 0.714] },
  parts: [
    { profile: [[-0.98, 0.42], [0.97, 0.42], [1.0, 0.59], [0.95, 0.91], [0.9, 0.99], [0.8, 1.06], [0.46, 1.1],
                [-0.8, 1.27], [-0.95, 1.3], [-0.98, 1.1]], across: 0.82, shade: 'body' },
    { profile: [[-0.5, 1.15], [0.46, 1.08], [0.2, 1.51], [0.15, 1.66], [-0.1, 1.62], [-0.3, 1.53], [-0.45, 1.42]],
      across: 0.7, shade: 'glass' },                                             // the cabin's openings
    { profile: [[0.18, 1.6], [0.15, 1.68], [-0.1, 1.64], [-0.3, 1.55], [-0.45, 1.44], [-0.45, 1.4], [-0.3, 1.5],
                [-0.1, 1.59], [0.15, 1.62]], across: 0.72, shade: 'body' },     // roof
    { profile: [[-0.95, 1.27], [-0.8, 1.27], [-0.8, 1.3], [-0.95, 1.41]], across: 0.76, shade: 'body' },   // rear lip
    { box: [0.9, 1.01, 0.4, 0.59, 0.61], shade: 'dark' },                        // bumpers
    { box: [-1.01, -0.9, 0.4, 0.59, 0.61], shade: 'dark' },
    { box: [0.96, 0.97, 0.5, 0.82, 0.18], shade: 'grille' },
    ...pair([0.95, 0.96, 0.8, 0.92, 0.08], 0.22, 'headlight'),
    ...pair([-1.0, -0.99, 0.91, 1.0, 0.07], 0.08, 'tailLight'),
    ...pair([0.29, 0.32, 1.01, 1.18, 0.07], 0.37, 'body') ],                   // mirrors
}
