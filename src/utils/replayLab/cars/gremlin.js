// Gremlin (04_european): a 70s European fastback coupe: long bonnet, a rear window sloping in one line to a short
// rounded tail, a grille between square headlights, and solid chrome bumpers. Sized by its track, so the wheels sit
// where the game's do.
import { pair } from './shapes.js'

export const GREMLIN = {
  belt: 0.92, roof: [-0.22, 0.16], top: 1.34, size: [4.42, 1.65, 1.34],
  wheels: { radius: 0.304, width: 0.236, at: [-0.515, 0.65] },
  parts: [
    { profile: [[-0.97, 0.24], [0.98, 0.24], [1.0, 0.33], [1.0, 0.52], [0.97, 0.6], [0.97, 0.84], [0.85, 0.87],
                [0.6, 0.9], [0.38, 0.92], [-0.72, 1.0], [-0.8, 0.98], [-0.9, 0.93], [-0.96, 0.86], [-0.98, 0.55]],
      across: 1.05, shade: 'body' },
    { profile: [[-0.73, 0.99], [0.38, 0.91], [0.16, 1.29], [-0.22, 1.29], [-0.4, 1.26], [-0.6, 1.12]],
      across: 0.82, shade: 'glass' },
    { box: [-0.22, 0.16, 1.29, 1.34, 0.8], shade: 'body' },                     // roof panel
    { box: [0.97, 1.01, 0.31, 0.52, 0.99], shade: 'chrome' },                   // bumpers
    { box: [-1.01, -0.97, 0.34, 0.54, 0.93], shade: 'chrome' },
    { box: [0.97, 0.975, 0.5, 0.76, 0.56], shade: 'grille' },
    ...pair([0.97, 0.975, 0.52, 0.8, 0.2], 0.38, 'headlight'),
    ...[-0.42, -0.35, 0.35, 0.42].map(x => ({ box: [-0.985, -0.975, 0.57, 0.77, 0.04], at: x, shade: 'tailLight' })) ],   // each: two thin upright bars
}
