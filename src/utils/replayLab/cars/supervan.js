// Supervan (supervan): a three-wheeled little van: a short sloping bonnet, a tall boxy body with windows only in the
// doors, an upright back with a small window, thin chrome bumpers, and one wheel at the front, in the middle.
// The shared wheels come in pairs, so only the rear axle is a wheel axle; the front wheel is drawn here, as an
// eight-sided tyre outline pushed across the car with a hubcap disc standing out of each face. Sized by its rear
// track.
import { lamps, pair } from './shapes.js'

const HALF_LENGTH = 1.696, WHEEL_RADIUS = 0.272, FRONT_WHEEL_AT = 0.724
const HUB_SHARE = 0.5   // the hubcap's radius as a share of the tyre's, as carModels.js' own wheels
// an eight-sided outline around the front wheel's centre, in [along, up]
const octagon = radius => Array.from({ length: 8 }, (_, corner) => {
  const angle = corner * Math.PI / 4
  return [FRONT_WHEEL_AT + radius / HALF_LENGTH * Math.cos(angle), WHEEL_RADIUS + radius * Math.sin(angle)]
})

export const SUPERVAN = {
  belt: 0.95, roof: [-0.95, 0.15], top: 1.41, size: [3.39, 1.25, 1.41],
  wheels: { radius: WHEEL_RADIUS, width: 0.156, at: [-0.479] },
  parts: [
    { profile: [[-0.96, 0.31], [0.98, 0.31], [1.0, 0.39], [1.0, 0.5], [0.97, 0.88], [0.85, 0.9], [0.6, 0.92],
                [0.4, 0.97], [-0.95, 0.97]], across: 1.1, shade: 'body' },
    { profile: [[-0.95, 0.95], [0.37, 0.95], [0.17, 1.36], [0.15, 1.41], [-0.95, 1.41]], across: 1.08, shade: 'body' },
    { profile: [[0.36, 0.96], [0.38, 0.96], [0.18, 1.34], [0.16, 1.34]], across: 0.9, shade: 'glass' },   // windscreen
    { box: [-0.2, 0.25, 0.94, 1.27, 1.1], shade: 'glass' },                     // door windows
    { box: [-0.965, -0.955, 0.98, 1.21, 0.66], shade: 'glass' },                // rear window
    { profile: octagon(WHEEL_RADIUS), across: 0.125, shade: 'tyre' },          // the front wheel
    { profile: octagon(WHEEL_RADIUS * HUB_SHARE), across: 0.14, shade: 'hubcap' },
    { box: [0.97, 1.01, 0.39, 0.5, 1.09], shade: 'chrome' },                    // bumpers
    { box: [-1.0, -0.96, 0.38, 0.47, 1.09], shade: 'chrome' },
    ...lamps([0.99, 0.67, 0.07], [-0.33, 0.33], 'headlight'),                   // round headlights
    ...pair([-0.965, -0.955, 0.55, 0.8, 0.08], 0.45, 'tailLight'),
    ...pair([0.68, 0.74, 0.9, 1.03, 0.14], 0.53, 'body') ],                    // mirrors
}
