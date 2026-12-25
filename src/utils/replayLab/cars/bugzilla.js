// Bugzilla (12_monster_buggy): the Buggy's body lifted high over huge monster-truck wheels, its wings moved over
// those wheels. Sized by its full width over the wheels, so the wheels sit where the game's do; the tube-frame
// front bar is left off.
import { archAround, pair, wings } from './shapes.js'
import { BUGGY } from './buggy.js'

const WHEEL_RADIUS = 0.51, HALF_LENGTH = 1.857, FRONT_AXLE = 0.594, REAR_AXLE = -0.764
const LIFT = 0.5                          // the Buggy's body, this much higher
const NARROWER = 1.58 / 2.37              // the Buggy's widths are shares of its 1.58 m; these of 2.37 m
const WING_BOTTOM = 0.95
const lifted = profile => profile.map(([along, up]) => [along, up + LIFT])
// the wing's cut-out over the wheel, keeping only the part of the arch above the wing's bottom
const arch = axle => archAround(axle, WHEEL_RADIUS, HALF_LENGTH).filter(([, up]) => up > WING_BOTTOM)
// the Buggy's wings, moved over these wheels
const frontWing = [[0.345, WING_BOTTOM], ...arch(FRONT_AXLE), [0.805, WING_BOTTOM],
                   ...lifted([[0.845, 0.56], [0.835, 0.68], [0.775, 0.8], [0.645, 0.87], [0.505, 0.86], [0.395, 0.76]])]
const rearWing = [[-0.94, WING_BOTTOM], ...arch(REAR_AXLE), [-0.44, WING_BOTTOM],
                  ...lifted([[-0.47, 0.62], [-0.55, 0.78], [-0.67, 0.84], [-0.81, 0.8], [-0.91, 0.68]])]

export const BUGZILLA = {
  belt: 1.5, roof: [-0.36, 0.25], top: 2.03, size: [3.71, 2.37, 2.03],
  wheels: { radius: WHEEL_RADIUS, width: 0.665, at: [REAR_AXLE, FRONT_AXLE] },
  parts: [
    // the Buggy's body, glasshouse and dome
    ...BUGGY.parts.slice(0, 3).map(part => ({ ...part, profile: lifted(part.profile), across: part.across * NARROWER })),
    ...wings(frontWing, 0.22, 0.27),
    ...wings(rearWing, 0.19, 0.27),
    { box: [-0.4, 0.33, 0.8, 0.88, 0.62], shade: 'dark' },                      // running boards
    ...pair([-0.95, -0.92, 1.14, 1.24, 0.07], 0.27, 'tailLight'),
    ...pair([0.23, 0.29, 1.49, 1.68, 0.05], 0.275, 'body') ],                   // mirrors
}
