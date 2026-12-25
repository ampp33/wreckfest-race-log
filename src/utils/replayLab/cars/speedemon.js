// Speedemon (22_asian): an 80s Japanese liftback coupe: a low sloping nose with wide headlights over a bumper intake,
// a long glass hatch down to a small lip over the tail, and body-coloured bumpers. Sized by its track, so the wheels
// sit where the game's do.
import { pair } from './shapes.js'

export const SPEEDEMON = {
  belt: 0.9, roof: [-0.37, 0.06], top: 1.28, size: [4.58, 1.7, 1.28],
  wheels: { radius: 0.32, width: 0.253, at: [-0.56, 0.575] },
  parts: [
    { profile: [[-1.0, 0.28], [0.97, 0.28], [1.0, 0.3], [1.0, 0.55], [0.97, 0.6], [0.95, 0.68], [0.85, 0.75],
                [0.7, 0.84], [0.5, 0.91], [0.33, 0.9], [-0.84, 0.93], [-0.95, 1.0], [-0.97, 0.6], [-1.0, 0.56]],
      across: 1.0, shade: 'body' },
    { profile: [[-0.85, 0.92], [0.33, 0.88], [0.05, 1.23], [-0.35, 1.25], [-0.4, 1.23]], across: 0.84, shade: 'glass' },
    { box: [-0.37, 0.06, 1.23, 1.28, 0.78], shade: 'body' },                    // roof panel
    { box: [-0.97, -0.83, 0.97, 1.0, 0.76], shade: 'body' },                    // lip over the tail
    { box: [1.0, 1.005, 0.3, 0.42, 0.5], shade: 'grille' },                     // bumper intake
    ...pair([0.96, 0.97, 0.6, 0.69, 0.3], 0.3, 'headlight'),
    ...pair([-0.98, -0.97, 0.62, 0.85, 0.3], 0.3, 'tailLight'),
    ...pair([0.12, 0.22, 0.87, 1.0, 0.14], 0.46, 'body') ],                    // mirrors
}
