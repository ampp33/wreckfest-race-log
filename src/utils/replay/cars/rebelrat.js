// Rebelrat (33_american): a 70s American muscle coupe as a racer: a deep front spoiler, a grille across the whole
// nose, a bonnet rising to a cowl bulge with a scoop, a fastback-ish rear window, thin chrome bumpers, and
// a huge rear wing on two uprights, wider than the car. Its wheels sit on the game's own tracks.
import { pair } from './shapes.js'

const WING_UPRIGHT = [[-0.9, 1.06], [-0.8, 1.06], [-0.8, 1.57], [-0.9, 1.57]]

export const REBELRAT = {
  belt: 0.98, roof: [-0.42, 0.1], top: 1.65, size: [5.31, 1.84, 1.65],
  wheels: { radius: 0.344, width: 0.29, rearWidth: 0.334, track: 1.518, rearTrack: 1.622, at: [-0.55, 0.509] },
  parts: [
    { profile: [[-0.95, 0.3], [0.93, 0.3], [0.95, 0.41], [0.95, 0.78], [0.9, 0.8], [0.8, 0.9], [0.65, 1.01],
                [0.5, 1.07], [0.35, 1.09], [0.3, 0.97], [-0.3, 0.98], [-0.65, 1.09], [-0.7, 1.07], [-0.89, 1.07],
                [-0.93, 0.9], [-0.95, 0.6]], across: 1.08, shade: 'body' },
    { profile: [[-0.66, 1.07], [0.31, 0.95], [0.08, 1.3], [-0.4, 1.3], [-0.45, 1.27]], across: 0.82, shade: 'glass' },
    { box: [-0.42, 0.1, 1.3, 1.37, 0.76], shade: 'body' },                      // roof panel
    { box: [-0.92, -0.74, 1.57, 1.65, 1.36], shade: 'body' },                   // rear wing
    ...[-0.4, 0.4].map(x => ({ profile: WING_UPRIGHT, across: 0.03, at: x, shade: 'body' })),
    { box: [0.95, 1.0, 0.41, 0.49, 0.86], shade: 'chrome' },                    // bumpers
    { box: [-1.0, -0.95, 0.53, 0.61, 0.8], shade: 'chrome' },
    { box: [0.95, 0.955, 0.5, 0.78, 1.0], shade: 'grille' },                    // grille across the whole nose, no lights
    { box: [0.42, 0.7, 0.95, 1.15, 0.3], shade: 'body' },                       // hood scoop
    { box: [0.7, 0.705, 1.0, 1.13, 0.26], shade: 'grille' },
    ...pair([-0.95, -0.94, 0.73, 0.86, 0.27], 0.28, 'tailLight'),
    ...pair([0.07, 0.12, 0.9, 1.05, 0.08], 0.46, 'body') ],                    // mirrors
}
