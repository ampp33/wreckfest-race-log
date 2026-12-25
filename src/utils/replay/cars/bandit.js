// Bandit (23_american): a boxy two-door saloon with a long flat bonnet and boot, upright glasshouse, chrome bumpers.
import { pair } from './shapes.js'

export const BANDIT = {
  belt: 0.97, roof: [-0.46, 0.1], top: 1.35, size: [4.82, 1.84, 1.35],
  wheels: { radius: 0.33, width: 0.275, rearRadius: 0.37, rearWidth: 0.32,   // big rear tyres, as its rear arches
            track: 1.516, rearTrack: 1.542, at: [-0.557, 0.603] },
  parts: [
    { profile: [[-0.97, 0.3], [0.97, 0.3], [0.99, 0.5], [0.99, 0.8], [0.95, 0.84], [0.8, 0.9], [0.6, 0.95], [0.3, 0.97],
                [-0.66, 1.02], [-0.8, 0.99], [-0.97, 0.99], [-1, 0.9], [-1, 0.56]], across: 1, shade: 'body' },
    { profile: [[-0.66, 1.0], [0.31, 0.95], [0.1, 1.31], [-0.46, 1.31]], across: 0.84, shade: 'glass' },
    { box: [-0.47, 0.11, 1.3, 1.35, 0.8], shade: 'body' },                       // roof panel
    { box: [0.96, 1.01, 0.5, 0.62, 0.92], shade: 'chrome' },                     // bumpers
    { box: [-1.01, -0.96, 0.46, 0.6, 0.93], shade: 'chrome' },
    { box: [0.99, 1.0, 0.6, 0.78, 0.9], shade: 'grille' },                       // one wide grille
    ...[-0.36, -0.18, 0, 0.18, 0.36].map(x => ({ box: [-1.01, -1.0, 0.72, 0.86, 0.15], at: x, shade: 'dark' })),   // 5 rear panels
    ...pair([0.07, 0.13, 0.89, 1.04, 0.08], 0.47, 'body') ],                    // mirrors
}
