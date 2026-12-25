// RoadSlayer GT (06_american): the RoadSlayer as a racer: the same body, with two headlights beside a grille instead
// of its covered nose, a small spoiler on the tail, mirrors and wider tyres. Its front tube bumper is left off.
import { pair } from './shapes.js'
import { ROADSLAYER } from './roadslayer.js'

const notNoseGrille = part => !(part.shade === 'grille' && part.box[0] > 0)

export const ROADSLAYER_GT = {
  ...ROADSLAYER,
  wheels: { ...ROADSLAYER.wheels, width: 0.322 },
  parts: [...ROADSLAYER.parts.filter(notNoseGrille),
    { box: [1.0, 1.005, 0.48, 0.66, 0.5], shade: 'grille' },
    ...pair([1.0, 1.008, 0.5, 0.64, 0.14], 0.36, 'headlight'),
    { box: [-0.98, -0.9, 0.86, 0.92, 0.92], shade: 'body' },                    // small spoiler on the tail
    ...pair([0.07, 0.13, 0.8, 0.94, 0.08], 0.48, 'body') ],                    // mirrors
}
