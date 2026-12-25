// Starbeast (05_american): a 70s American coupe: a long bonnet with two holes, dark across the whole nose, a
// fastback roof sloping well back over a deck rising gently into the tail, and chrome bumpers. Sized by its track,
// so the wheels sit where the game's do.
import { pair } from './shapes.js'

export const STARBEAST = {
  belt: 1.0, roof: [-0.36, 0.14], top: 1.42, size: [5.28, 1.88, 1.42],
  wheels: { radius: 0.337, width: 0.292, at: [-0.494, 0.618] },
  parts: [
    { profile: [[-0.95, 0.31], [0.97, 0.31], [1.0, 0.34], [1.0, 0.57], [0.96, 0.6], [0.96, 0.82], [0.9, 0.88],
                [0.8, 0.93], [0.6, 0.97], [0.3, 1.0], [-0.58, 1.05], [-0.7, 1.01], [-0.85, 0.93], [-0.95, 0.92],
                [-1.0, 0.95], [-1.0, 0.8], [-0.97, 0.5]], across: 1.01, shade: 'body' },
    { profile: [[-0.85, 0.93], [0.3, 0.98], [0.13, 1.33], [-0.35, 1.36], [-0.55, 1.22]], across: 0.8,
      shade: 'glass' },                                                           // the roof slopes down well back toward the tail
    { box: [-0.36, 0.14, 1.35, 1.42, 0.75], shade: 'body' },                    // roof panel
    { box: [0.97, 1.01, 0.34, 0.57, 0.9], shade: 'chrome' },                    // bumpers
    { box: [-0.99, -0.95, 0.33, 0.48, 0.93], shade: 'chrome' },
    { box: [0.96, 0.965, 0.6, 0.79, 0.98], shade: 'grille' },                   // dark across the whole nose, no lights
    ...pair([0.63, 0.7, 0.955, 0.985, 0.08], 0.1, 'dark'),                     // two holes in the bonnet
    // each tail light: two thin upright bars low in a rear corner, leaning back with the tail's lower face
    ...[0.27, 0.34].flatMap(x => pair([-0.988, -0.984, 0.5, 0.7, 0.04], x, 'tailLight')).map(part => ({ ...part, tilt: 15 })) ],
}
