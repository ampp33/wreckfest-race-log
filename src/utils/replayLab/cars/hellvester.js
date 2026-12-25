// Hellvester (harvester_super): the Harvester on enormous wide drive wheels standing out past its sides, with its
// header and reel carried lower. Its wheels stand outside its 2.2 m width, on the game's own front and rear
// tracks.
import { pair } from './shapes.js'

export const HELLVESTER = {
  belt: 2.7, roof: [0.02, 0.42], top: 3.24, size: [9.04, 2.2, 3.24], wideWheels: true,
  wheels: { radius: 0.73, width: 1.01, rearRadius: 0.401, rearWidth: 0.335, track: 3.188, rearTrack: 2.306,
            at: [-0.556, 0.212] },
  parts: [
    { box: [-0.92, 0.3, 0.6, 2.7, 0.87], shade: 'body' },
    { box: [-0.85, -0.15, 2.7, 3.2, 0.92], shade: 'body' },                     // grain tank
    { box: [0.04, 0.4, 1.95, 2.85, 0.69], shade: 'glass' },                     // cab
    { box: [0.02, 0.42, 2.85, 2.95, 0.74], shade: 'body' },                     // cab roof
    ...pair([0.42, 0.43, 2.75, 2.85, 0.09], 0.23, 'headlight'),
    { box: [0.3, 0.5, 0.79, 1.13, 0.51], shade: 'dark' },                       // feeder
    { box: [0.5, 1.0, 0.15, 0.9, 1.5], shade: 'body' },                         // header
    { box: [0.44, 0.52, 0.15, 1.29, 1.5], shade: 'body' },                      // its back wall
    { box: [0.6, 0.82, 0.9, 1.48, 1.39], shade: 'dark' },                       // reel
    { box: [-0.87, -0.16, 2.95, 3.15, 0.23], at: -0.47, shade: 'chrome' },      // unloading pipe, left side
    { box: [-1.0, -0.8, 0.6, 1.23, 0.69], shade: 'dark' } ],                    // straw chopper
}
