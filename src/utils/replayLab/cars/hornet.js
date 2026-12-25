// Hornet (28_european): an 80s European coupe: deep body-coloured wraparound bumpers and a low air dam, a wedge
// nose dark across its face with two round lights each side, a sloping rear window over a short boot, dark
// rubbing strips along the sides. Sized by its front track, so the wheels sit where the game's do.
import { lamps, pair } from './shapes.js'

export const HORNET = {
  belt: 0.92, roof: [-0.38, 0.1], top: 1.33, size: [4.75, 1.57, 1.33],
  wheels: { radius: 0.324, width: 0.245, rearWidth: 0.26, track: 1.366, rearTrack: 1.404, at: [-0.532, 0.573] },
  parts: [
    { profile: [[-1.0, 0.18], [0.97, 0.18], [1.0, 0.25], [1.0, 0.54], [0.95, 0.56], [0.95, 0.75], [0.85, 0.8],
                [0.6, 0.87], [0.35, 0.92], [-0.65, 0.93], [-0.75, 0.89], [-0.95, 0.88], [-0.95, 0.57], [-1.0, 0.56]],
      across: 1.11, shade: 'body' },
    { profile: [[-0.66, 0.91], [0.37, 0.88], [0.1, 1.29], [-0.38, 1.29]], across: 0.85, shade: 'glass' },
    { box: [-0.38, 0.1, 1.28, 1.33, 0.8], shade: 'body' },                      // roof panel
    { box: [-0.4, 0.44, 0.45, 0.5, 1.13], shade: 'dark' },                      // rubbing strips
    { box: [0.95, 0.955, 0.565, 0.745, 1.06], shade: 'grille' },               // dark over the whole nose face, two round lights each side
    ...lamps([0.955, 0.64, 0.07], [-0.41, -0.28, 0.28, 0.41], 'headlight'),
    ...pair([-0.955, -0.95, 0.6, 0.72, 0.29], 0.35, 'tailLight'),
    ...pair([0.22, 0.29, 0.84, 0.95, 0.15], 0.54, 'body') ],                   // mirrors
}
