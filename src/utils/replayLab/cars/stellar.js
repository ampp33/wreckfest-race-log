// Stellar (42_european): an 80s European hatchback coupe: a sloping nose with a slim grille between wide headlights
// over a thin splitter, a long glass hatch down to a tail with a small spoiler, a rounded rear bumper. Sized
// between its tracks (each about 2 cm off).
import { pair } from './shapes.js'

export const STELLAR = {
  belt: 0.92, roof: [-0.33, 0.11], top: 1.34, size: [4.52, 1.7, 1.34],
  wheels: { radius: 0.3, width: 0.25, at: [-0.512, 0.603] },
  parts: [
    { profile: [[-1.0, 0.35], [0.97, 0.35], [1.0, 0.38], [1.0, 0.42], [0.94, 0.74], [0.85, 0.83], [0.7, 0.89],
                [0.5, 0.91], [0.36, 0.92], [-0.77, 0.92], [-0.9, 0.85], [-0.95, 0.83], [-0.96, 0.9], [-1.0, 0.9],
                [-1.0, 0.57]], across: 1.07, shade: 'body' },                    // nose face leaning back; the tail
                // tapers down to a spoiler that kicks up, its top level with the ground
    { profile: [[-0.77, 0.92], [0.37, 0.88], [0.1, 1.28], [-0.3, 1.3], [-0.42, 1.22]], across: 0.86, shade: 'glass' },
    { box: [-0.33, 0.11, 1.28, 1.34, 0.78], shade: 'body' },                    // roof panel
    { box: [0.76, 1.01, 0.31, 0.35, 1.03], shade: 'dark' },                     // splitter
    { profile: [[-0.97, 0.44], [-1.02, 0.46], [-1.035, 0.52], [-1.02, 0.58], [-0.97, 0.6]], across: 1.04, shade: 'body' },   // rounded rear bumper
    // grille and big headlights on the leaning nose face, looking up at the sky
    { box: [0.968, 0.972, 0.55, 0.65, 0.4], tilt: 23, shade: 'grille' },
    ...pair([0.961, 0.966, 0.55, 0.72, 0.24], 0.33, 'headlight').map(part => ({ ...part, tilt: 23 })),
    ...pair([-1.005, -0.995, 0.63, 0.73, 0.25], 0.32, 'tailLight'),
    ...pair([0.19, 0.23, 0.84, 0.98, 0.09], 0.49, 'body') ],                   // mirrors
}
