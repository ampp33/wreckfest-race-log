// Rammer RS (03_american): the Rammer with a narrower grille between separate headlights, and an intake in the front
// bumper.
import { pair } from './shapes.js'
import { RAMMER } from './rammer.js'

const notFrontLights = part => part.shade !== 'grille' && part.shade !== 'headlight'

export const RAMMER_RS = {
  ...RAMMER,
  parts: [...RAMMER.parts.filter(notFrontLights),
    { box: [0.95, 0.955, 0.58, 0.74, 0.53], shade: 'grille' },
    ...pair([0.95, 0.96, 0.61, 0.77, 0.16], 0.36, 'headlight'),
    { box: [1.01, 1.015, 0.36, 0.44, 0.44], shade: 'grille' } ],               // bumper intake
}
