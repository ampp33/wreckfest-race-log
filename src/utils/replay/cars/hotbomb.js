// HotBomb (19_race_car): a 50s American hardtop as a racer: a tall body with high ends and low sills, an upright
// windscreen, a long flat boot, cone headlights at the front corners, a missile on the bonnet, tall tail lights,
// chrome bumpers and fat rear tyres. Its wheels sit on the game's own front and rear tracks.
import { lamps, pair } from './shapes.js'

export const HOTBOMB = {
  belt: 1.08, roof: [-0.37, 0.22], top: 1.48, size: [5.12, 1.73, 1.48],
  wheels: { radius: 0.394, width: 0.317, rearWidth: 0.403, track: 1.41, rearTrack: 1.42, at: [-0.513, 0.628] },
  parts: [
    { profile: [[-1.0, 0.38], [0.98, 0.38], [1.0, 0.55], [1.0, 0.91], [0.95, 1.01], [0.85, 1.05], [0.6, 1.08],
                [0.42, 1.1], [-0.55, 1.08], [-0.7, 1.07], [-0.9, 1.07], [-1.0, 1.02]], across: 1.06, shade: 'body' },
    { box: [-0.33, 0.36, 0.16, 0.42, 1.0], shade: 'body' },                     // low sills, between the wheels
    ...[-0.49, 0.49].map(x => ({ profile: [[-0.3, 1.07], [-1.0, 1.02], [-1.0, 1.17], [-0.9, 1.18]], across: 0.06, at: x,
                                 shade: 'body' })),                             // slight fins rising to the tail
    { profile: [[-0.55, 1.06], [0.42, 1.08], [0.26, 1.4], [-0.36, 1.42], [-0.45, 1.3]], across: 0.87, shade: 'glass' },
    { box: [-0.37, 0.22, 1.42, 1.48, 0.85], shade: 'body' },                    // roof panel
    { box: [0.97, 1.01, 0.55, 0.86, 0.95], shade: 'chrome' },                   // bumpers
    { box: [-1.01, -0.97, 0.37, 0.53, 1.0], shade: 'chrome' },
    ...lamps([1.03, 0.87, 0.09, 0.24, 0.15], [-0.43, 0.43], 'headlight'),        // cone headlights poking out of the corners
    { disc: [0.7, 1.22, 0.16, 0.77], shade: 'chrome' },                         // a missile lying along the bonnet
    { disc: [0.909, 1.22, 0.01, 0.3, 0.16], shade: 'dark' },                    // its nose cone
    ...pair([-1.005, -1.0, 0.6, 1.0, 0.08], 0.45, 'tailLight') ],
}
