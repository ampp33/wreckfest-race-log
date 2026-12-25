// Boomer (07_european_01): a small 70s two-door saloon: short bonnet and boot, tall glasshouse, thin chrome bumpers
// and a low air dam.
import { lamps } from './shapes.js'

export const BOOMER = {
  belt: 0.97, roof: [-0.45, 0.18], top: 1.39, size: [4.05, 1.59, 1.39],
  wheels: { radius: 0.287, width: 0.219, track: 1.362, at: [-0.502, 0.684] },
  parts: [
    { profile: [[-0.97, 0.2], [0.96, 0.2], [0.98, 0.3], [0.98, 0.72], [0.95, 0.77], [0.85, 0.83], [0.6, 0.88],
                [0.42, 0.92], [-0.68, 1.0], [-0.8, 0.97], [-0.98, 0.93], [-1, 0.88], [-0.99, 0.37]], across: 0.98, shade: 'body' },
    { profile: [[-0.68, 0.99], [0.43, 0.9], [0.18, 1.32], [-0.44, 1.32]], across: 0.79, shade: 'glass' },
    { box: [-0.45, 0.18, 1.32, 1.39, 0.76], shade: 'body' },                    // roof panel
    { box: [0.87, 0.99, 0.17, 0.27, 0.75], shade: 'dark' },                     // air dam
    { box: [0.96, 1.0, 0.35, 0.5, 0.82], shade: 'chrome' },                     // bumpers
    { box: [-1.0, -0.96, 0.37, 0.52, 0.82], shade: 'chrome' },
    { box: [0.98, 0.985, 0.5, 0.72, 0.84], shade: 'grille' },                   // full-width grille, round lights in its ends
    ...lamps([0.99, 0.61, 0.075], [-0.33, 0.33], 'headlight'),
    ...lamps([-1.0, 0.64, 0.05], [-0.37, -0.27, 0.27, 0.37], 'tailLight') ],    // two round tail lights each side
}
