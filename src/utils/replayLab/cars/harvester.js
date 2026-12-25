// Harvester (harvester): a combine harvester: a tall body with the grain tank on top, a glass cab at its front, the
// wide cutting header and its reel ahead of the cab on a feeder, the unloading pipe along the left of the tank, and
// the straw chopper at the back. Big drive wheels in front, small steering wheels behind. Sized by the drive
// wheels' track, so they sit where the game's do.
import { pair } from './shapes.js'

export const HARVESTER = {
  belt: 2.7, roof: [0.02, 0.42], top: 3.54, size: [9.16, 2.54, 3.54],
  wheels: { radius: 0.788, width: 0.499, rearRadius: 0.402, rearWidth: 0.317, track: 2.08, rearTrack: 2.306,
            at: [-0.562, 0.197] },
  parts: [
    { box: [-0.92, 0.3, 0.6, 2.7, 0.75], shade: 'body' },
    { box: [-0.85, -0.15, 2.7, 3.45, 0.8], shade: 'body' },                     // grain tank
    { box: [0.04, 0.4, 1.95, 2.85, 0.6], shade: 'glass' },                      // cab
    { box: [0.02, 0.42, 2.85, 2.95, 0.64], shade: 'body' },                     // cab roof
    ...pair([0.42, 0.43, 2.75, 2.85, 0.08], 0.2, 'headlight'),
    { box: [0.3, 0.5, 0.8, 1.3, 0.44], shade: 'dark' },                         // feeder
    { box: [0.5, 1.0, 0.57, 1.3, 1.3], shade: 'body' },                         // header
    { box: [0.44, 0.52, 0.57, 1.83, 1.3], shade: 'body' },                      // its back wall
    { box: [0.6, 0.8, 1.3, 1.85, 1.2], shade: 'dark' },                         // reel
    { box: [-0.87, -0.17, 2.95, 3.15, 0.2], at: -0.41, shade: 'chrome' },       // unloading pipe, left side
    { box: [-1.0, -0.8, 0.6, 1.25, 0.6], shade: 'dark' } ],                     // straw chopper
}
