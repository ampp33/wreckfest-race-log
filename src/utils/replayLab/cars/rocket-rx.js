// Rocket RX (18_race_car): the Rocket as a racer: the same body on wide wheels that stand out past it under small
// flares, with one hole further back on the bonnet instead of the Rocket's two. Its wheels sit on the game's
// own track; the Rocket's widths are narrowed to shares of this car's 1.9 m.
import { archAround } from './shapes.js'
import { ROCKET } from './rocket.js'

const WHEEL_RADIUS = 0.33, HALF_LENGTH = 2.297, FRONT_AXLE = 0.626, REAR_AXLE = -0.56
const NARROWER = 1.68 / 1.9               // the Rocket's widths are shares of its 1.68 m; these of 1.9 m
// a flare hugging a wheel's arch: the arch from rear to front, then back over a band above it
const flare = axle => [...archAround(axle, WHEEL_RADIUS, HALF_LENGTH), [axle + 0.2, 0.6], [axle + 0.07, 0.78],
                       [axle - 0.07, 0.78], [axle - 0.2, 0.6]]
const isBonnetHole = part => part.shade === 'dark' && part.box?.[0] > 0
const narrowed = part => ({ ...part, ...(part.at == null ? {} : { at: part.at * NARROWER }),
  ...(part.box ? { box: [...part.box.slice(0, 4), part.box[4] * NARROWER] } : { across: part.across * NARROWER }) })

export const ROCKET_RX = {
  ...ROCKET, size: [4.59, 1.9, 1.32],
  wheels: { radius: WHEEL_RADIUS, width: 0.273, rearWidth: 0.357, track: 1.63, at: [REAR_AXLE, FRONT_AXLE] },
  parts: [...ROCKET.parts.filter(part => !isBonnetHole(part)).map(narrowed),
    ...[FRONT_AXLE, REAR_AXLE].flatMap(axle => [-0.475, 0.475].map(x =>
      ({ profile: flare(axle), across: 0.06, at: x, shade: 'body' }))),        // flares
    { box: [0.5, 0.6, 0.88, 0.915, 0.12], shade: 'dark' } ],                    // one hole, further back on the bonnet
}
