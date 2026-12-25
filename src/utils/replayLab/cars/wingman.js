// Wingman (29_american): a late-50s American saloon with tailfins: a wide nose with paired headlights either side of
// a low grille, a long flat bonnet, a big glasshouse with a small lip at the back of its roof, a long deck between
// two fins rising to tall tail lights, and heavy chrome bumpers. Sized by its track.
import { lamps, pair } from './shapes.js'

const FIN = [[-1.0, 1.05], [-0.45, 1.05], [-0.55, 1.12], [-0.8, 1.2], [-1.0, 1.21]]

export const WINGMAN = {
  belt: 1.06, roof: [-0.32, 0.23], top: 1.61, size: [5.95, 1.79, 1.61],
  wheels: { radius: 0.343, width: 0.275, at: [-0.457, 0.681] },
  parts: [
    { profile: [[-0.98, 0.38], [0.97, 0.38], [1.0, 0.55], [0.98, 0.69], [0.97, 0.91], [0.9, 1.0], [0.8, 1.05],
                [0.45, 1.07], [-0.5, 1.06], [-0.95, 1.08], [-1.0, 1.0], [-1.0, 0.6]], across: 1.13, shade: 'body' },
    { profile: [[-0.5, 1.05], [0.45, 1.05], [0.23, 1.47], [-0.3, 1.47], [-0.45, 1.2]], across: 0.98, shade: 'glass' },
    { box: [-0.32, 0.23, 1.47, 1.53, 0.92], shade: 'body' },                    // roof panel
    { box: [-0.35, -0.27, 1.5, 1.61, 0.98], shade: 'body' },                    // lip at the back of the roof
    ...[-0.47, 0.47].map(x => ({ profile: FIN, across: 0.1, at: x, shade: 'body' })),   // tailfins
    { box: [0.97, 1.01, 0.4, 0.69, 1.22], shade: 'chrome' },                    // bumpers
    { box: [-0.99, -0.95, 0.45, 0.73, 0.95], shade: 'chrome' },
    { box: [0.97, 0.975, 0.69, 0.8, 0.71], shade: 'grille' },
    ...lamps([0.98, 0.8, 0.07], [-0.44, -0.355, 0.355, 0.44], 'headlight'),     // each headlight: two round ones
    ...pair([-1.005, -0.995, 0.6, 1.2, 0.18], 0.47, 'tailLight') ],
}
