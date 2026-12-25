// Firefly (20_european): a small fastback coupe: a short sloping nose, a rounded roof running down a long rear
// window into a short tail, and chrome bumpers. Sized by its track, so the wheels sit where the game's do.
import { pair } from './shapes.js'

export const FIREFLY = {
  belt: 1.02, roof: [-0.42, 0.15], top: 1.45, size: [4.1, 1.44, 1.45],
  wheels: { radius: 0.318, width: 0.195, track: 1.28, rearTrack: 1.22, at: [-0.581, 0.637] },
  parts: [
    { profile: [[-0.98, 0.28], [0.97, 0.28], [1.0, 0.3], [1.0, 0.56], [0.95, 0.86], [0.85, 0.94], [0.7, 1.0],
                [0.45, 1.04], [0.38, 1.04], [-0.75, 1.01], [-0.85, 0.87], [-0.95, 0.74], [-1.0, 0.6], [-1.0, 0.35]],
      across: 1.08, shade: 'body' },
    { profile: [[-0.76, 0.99], [0.38, 1.02], [0.17, 1.4], [-0.42, 1.4], [-0.5, 1.3]], across: 0.77, shade: 'glass' },
    { box: [-0.42, 0.15, 1.38, 1.45, 0.74], shade: 'body' },                    // roof panel
    { box: [0.97, 1.01, 0.35, 0.57, 1.03], shade: 'chrome' },                   // bumpers
    { box: [-1.01, -0.97, 0.29, 0.49, 1.0], shade: 'chrome' },
    { box: [0.979, 0.983, 0.57, 0.81, 0.92], tilt: 18, shade: 'grille' },       // a grille over nearly all the nose's face
    ...pair([-0.995, -0.985, 0.5, 0.66, 0.07], 0.38, 'tailLight'),              // small upright tail lights at the corners
    ...pair([0.25, 0.31, 1.01, 1.1, 0.08], 0.44, 'body') ],                    // mirrors
}
