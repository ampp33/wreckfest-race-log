// Bumper Car (bumper_car): a fairground bumper car: a rubber ring round the bottom, a tub with a raised cowl in front
// and a high seat back, a chrome grille and a fin along the bonnet. Its small wheels hide under the ring; the grab
// bars are left off. Sized by its track (0.5 m), so widths here are large shares of it.
import { pair } from './shapes.js'

export const BUMPER_CAR = {
  belt: 0.5, roof: [-0.8, 0.1], top: 0.74, size: [1.6, 0.5, 0.74],
  wheels: { radius: 0.131, width: 0.104, at: [-0.522, 0.491] },
  parts: [
    // a box first: carModels.js cuts wheel arches into the first part only when it's an outline, and these wheels hide
    { box: [-0.35, -0.05, 0.38, 0.42, 1.1], shade: 'seat' },
    { profile: [[-1, 0.03], [1, 0.03], [1, 0.17], [-1, 0.17]], across: 1.88, shade: 'dark' },   // rubber ring
    { profile: [[-0.95, 0.17], [0.95, 0.17], [0.92, 0.5], [0.85, 0.58], [0.5, 0.66], [0.15, 0.74], [0.03, 0.74],
                [-0.05, 0.45], [-0.35, 0.4], [-0.45, 0.62], [-0.6, 0.71], [-0.8, 0.73], [-0.88, 0.68], [-0.93, 0.5]],
      across: 1.8, shade: 'body' },
    { profile: [[0.14, 0.72], [0.18, 0.74], [0.85, 0.6], [0.85, 0.56]], across: 0.08, shade: 'chrome' },   // bonnet fin
    { box: [0.93, 0.96, 0.15, 0.34, 1.16], shade: 'chrome' },
    { box: [0.96, 0.965, 0.18, 0.32, 0.8], shade: 'grille' },
    ...pair([0.92, 0.94, 0.38, 0.49, 0.22], 0.39, 'headlight'),
    ...pair([-0.96, -0.94, 0.31, 0.4, 0.18], 0.45, 'tailLight') ],
}
