// Sofa Car (sofa_car): a sofa on hidden wheels: a low base, two seat cushions, a tall back with its cushions,
// armrests, little mirrors on the armrests, and a coffee table on legs out in front. Sized by its track (1.26 m),
// so the sofa's widths are large shares of it.
import { pair } from './shapes.js'

export const SOFA_CAR = {
  belt: 0.54, roof: [-1.0, -0.67], top: 1.05, size: [1.68, 1.264, 1.05],
  wheels: { radius: 0.175, width: 0.138, at: [-0.844, -0.038] },
  parts: [
    { box: [-1.0, 0.24, 0.05, 0.34, 1.69], shade: 'body' },                     // base, hiding the wheels
    { box: [-0.56, 0.2, 0.34, 0.54, 1.34], shade: 'seat' },                     // seat cushions
    { box: [-1.0, -0.67, 0.34, 1.05, 1.69], shade: 'body' },                    // back
    { box: [-0.67, -0.37, 0.49, 1.05, 1.34], shade: 'seat' },                   // back cushions
    ...pair([-1.0, 0.24, 0.34, 0.8, 0.15], 0.78, 'body'),                      // armrests
    ...pair([0.15, 0.24, 0.8, 0.92, 0.1], 0.8, 'chrome'),                      // mirrors on the armrests
    { box: [0.34, 1.0, 0.64, 0.67, 1.46], shade: 'seat' },                      // coffee table
    ...pair([0.34, 0.38, 0.1, 0.64, 0.03], 0.7, 'dark'),                       // its legs
    ...pair([0.92, 0.96, 0.1, 0.64, 0.03], 0.7, 'dark'),
    { box: [0.22, 0.46, 0.05, 0.1, 1.44], shade: 'dark' } ],                    // footplate
}
