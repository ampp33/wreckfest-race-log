// Honey Pot (toilet_car): an outhouse on a little go-kart: a plank hut open at the front with the toilet (lid up)
// inside, a door in its back wall, a sloping tin roof overhanging it, and the kart's nose sticking out in front.
// Sized by its track (0.72 m), so widths here are large shares of it.
import { pair } from './shapes.js'

export const HONEY_POT = {
  belt: 0.6, roof: [-1.0, 0.24], top: 1.98, size: [1.78, 0.72, 1.98],
  wheels: { radius: 0.191, width: 0.147, at: [-0.471, 0.682] },
  parts: [
    { profile: [[0.09, 0.15], [1.0, 0.15], [1.0, 0.32], [0.88, 0.32], [0.85, 0.58], [0.65, 0.59], [0.62, 0.3],
                [0.09, 0.3]], across: 0.97, shade: 'body' },                     // the kart's nose
    { box: [-0.8, 0.07, 0.3, 0.6, 1.06], shade: 'body' },                       // hut floor
    ...pair([-0.84, 0.07, 0.13, 1.88, 0.06], 0.53, 'body'),                    // side walls
    { box: [-0.84, -0.78, 0.4, 1.75, 1.06], shade: 'body' },                    // back wall
    { box: [-0.88, -0.84, 0.42, 1.46, 0.8], shade: 'dark' },                    // its door
    { box: [0.04, 0.09, 1.55, 1.9, 1.06], shade: 'body' },                      // planks over the open front
    { profile: [[-1.0, 1.62], [0.24, 1.9], [0.24, 1.98], [-1.0, 1.71]], across: 1.58, shade: 'dark' },   // tin roof
    { box: [-0.53, 0.0, 0.58, 0.63, 0.53], shade: 'chrome' },                   // toilet seat
    { box: [-0.64, -0.52, 0.61, 1.05, 0.53], shade: 'chrome' } ],               // its lid, up
}
