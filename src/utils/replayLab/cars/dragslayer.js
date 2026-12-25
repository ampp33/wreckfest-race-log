// DragSlayer (06_drag_car): a drag-racing coupe: a pointed nose cone, a low flat bonnet, a fastback cabin, a tall
// wing on sloping end plates over the tail, skinny front wheels and fat rear slicks. Sized by its rear track, so
// both axles' wheels sit where the game's do.
import { pair } from './shapes.js'

const END_PLATE = [[-0.95, 0.98], [-0.75, 0.98], [-0.9, 1.33], [-1.0, 1.39], [-0.98, 1.0]]

export const DRAGSLAYER = {
  belt: 0.92, roof: [-0.41, 0.06], top: 1.39, size: [5.18, 1.74, 1.39],
  wheels: { radius: 0.325, width: 0.201, rearRadius: 0.401, rearWidth: 0.438, at: [-0.538, 0.52] },
  parts: [
    { profile: [[-0.96, 0.3], [0.7, 0.3], [0.85, 0.35], [0.95, 0.53], [1.0, 0.6], [1.0, 0.68], [0.95, 0.74],
                [0.85, 0.83], [0.7, 0.89], [0.45, 0.9], [0.2, 0.93], [-0.7, 1.02], [-0.8, 0.99], [-0.96, 0.98]],
      across: 1.06, shade: 'body' },
    { profile: [[-0.7, 1.0], [0.21, 0.92], [0.05, 1.29], [-0.4, 1.29], [-0.46, 1.25]], across: 0.9, shade: 'glass' },
    { box: [-0.41, 0.06, 1.28, 1.33, 0.82], shade: 'body' },                    // roof panel
    { box: [-1.0, -0.88, 1.33, 1.39, 0.88], shade: 'body' },                    // rear wing
    ...[-0.44, 0.44].map(x => ({ profile: END_PLATE, across: 0.02, at: x, shade: 'body' })),
    { box: [1.0, 1.005, 0.61, 0.68, 0.32], shade: 'grille' },
    ...pair([0.93, 0.95, 0.6, 0.68, 0.12], 0.3, 'headlight'),
    ...pair([-0.965, -0.955, 0.75, 0.9, 0.25], 0.3, 'tailLight'),
    ...pair([0.03, 0.08, 0.86, 1.0, 0.08], 0.5, 'body') ],                     // mirrors
}
