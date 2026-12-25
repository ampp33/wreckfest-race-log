// Hotshot (19_american): a 50s American hardtop: the HotBomb's body as a road car, sitting lower with a taller roof
// and normal tyres. Its wheels sit on the game's own track.
import { lamps, pair } from './shapes.js'

export const HOTSHOT = {
  belt: 1.03, roof: [-0.36, 0.24], top: 1.52, size: [5.12, 1.74, 1.52],
  wheels: { radius: 0.343, width: 0.275, rearWidth: 0.35, track: 1.472, at: [-0.513, 0.628] },
  parts: [
    { profile: [[-1.0, 0.33], [0.98, 0.33], [1.0, 0.5], [1.0, 0.86], [0.95, 0.96], [0.85, 1.0], [0.6, 1.03],
                [0.42, 1.05], [-0.55, 1.03], [-0.7, 1.02], [-0.9, 1.03], [-1.0, 0.97]], across: 1.05, shade: 'body' },
    { box: [-0.33, 0.36, 0.23, 0.4, 0.99], shade: 'body' },                     // low sills, between the wheels
    ...[-0.49, 0.49].map(x => ({ profile: [[-0.3, 1.02], [-1.0, 0.97], [-1.0, 1.12], [-0.9, 1.13]], across: 0.06, at: x,
                                 shade: 'body' })),                             // slight fins rising to the tail
    { profile: [[-0.55, 1.01], [0.42, 1.03], [0.26, 1.44], [-0.35, 1.46], [-0.45, 1.3]], across: 0.86, shade: 'glass' },
    { box: [-0.36, 0.24, 1.46, 1.52, 0.84], shade: 'body' },                    // roof panel
    { box: [0.97, 1.01, 0.5, 0.81, 0.94], shade: 'chrome' },                    // bumpers
    { box: [-1.01, -0.97, 0.32, 0.48, 1.0], shade: 'chrome' },
    ...lamps([1.015, 0.88, 0.09], [-0.42, 0.42], 'headlight'),                    // round lights in the front corners
    ...pair([-1.005, -1.0, 0.55, 0.95, 0.08], 0.45, 'tailLight') ],
}
