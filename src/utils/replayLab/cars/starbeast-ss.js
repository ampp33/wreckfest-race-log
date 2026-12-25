// Starbeast SS (05_american_race_car): the Starbeast with mirrors.
import { pair } from './shapes.js'
import { STARBEAST } from './starbeast.js'

export const STARBEAST_SS = {
  ...STARBEAST,
  parts: [...STARBEAST.parts,
    ...pair([0.18, 0.24, 0.92, 1.08, 0.08], 0.47, 'body') ],                   // mirrors
}
