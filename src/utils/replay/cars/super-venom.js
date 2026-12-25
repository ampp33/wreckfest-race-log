// Super Venom (26_race_car): a coke-bottle American sports car as a racer: wide wings over each wheel standing out
// from a narrow waist, a long pointed nose with a low intake, a low glasshouse with sloping panels beside an upright
// rear window, a big rear wing on two uprights, and a thin rear bumper. Its front bars are left off. Sized by its
// track, so the wheels sit where the game's do.
import { archAround, pair, wings } from './shapes.js'

const WHEEL_RADIUS = 0.359, HALF_LENGTH = 2.497, FRONT_AXLE = 0.532, REAR_AXLE = -0.47
const arch = axle => archAround(axle, WHEEL_RADIUS, HALF_LENGTH)
const frontWing = [[0.05, 0.3], ...arch(FRONT_AXLE), [0.86, 0.3], [0.86, 0.68], [0.7, 0.82], [0.5, 0.95], [0.3, 0.93],
                   [0.1, 0.9], [0.05, 0.6]]
const rearWing = [[-0.88, 0.36], ...arch(REAR_AXLE), [-0.3, 0.3], [-0.32, 0.7], [-0.4, 0.92], [-0.55, 0.96],
                  [-0.75, 0.92], [-0.88, 0.8]]
const SAIL = [[-0.62, 0.92], [-0.36, 0.92], [-0.36, 1.22], [-0.45, 1.15]]
const WING_UPRIGHT = [[-0.9, 0.7], [-0.82, 0.85], [-0.84, 1.18], [-0.93, 1.18]]   // standing on the tail
export const REAR_WING = [{ box: [-1.0, -0.8, 1.18, 1.25, 0.62], shade: 'body' },
  ...[-0.28, 0.28].map(x => ({ profile: WING_UPRIGHT, across: 0.03, at: x, shade: 'body' }))]

export const SUPER_VENOM = {
  belt: 0.9, roof: [-0.36, -0.06], top: 1.25, size: [4.99, 1.96, 1.25],
  wheels: { radius: WHEEL_RADIUS, width: 0.33, at: [REAR_AXLE, FRONT_AXLE] },
  parts: [
    { profile: [[-0.92, 0.3], [0.9, 0.3], [0.95, 0.44], [0.92, 0.6], [0.85, 0.68], [0.7, 0.8], [0.5, 0.87],
                [0.3, 0.9], [0.15, 0.96], [0.12, 0.88], [-0.5, 0.96], [-0.65, 0.92], [-0.8, 0.88], [-0.9, 0.75],
                [-0.92, 0.52]], across: 0.85, shade: 'body' },
    { profile: [[-0.52, 0.94], [0.13, 0.86], [-0.08, 1.19], [-0.36, 1.22], [-0.42, 1.18]], across: 0.68, shade: 'glass' },
    { box: [-0.36, -0.06, 1.19, 1.24, 0.6], shade: 'body' },                    // roof panel
    ...[-0.31, 0.31].map(x => ({ profile: SAIL, across: 0.06, at: x, shade: 'body' })),   // panels beside the rear window
    ...wings(frontWing, 0.29, 0.36),
    ...wings(rearWing, 0.29, 0.36),
    ...REAR_WING,
    { box: [-0.93, -0.88, 0.52, 0.57, 0.82], shade: 'chrome' },                 // rear bumper
    { box: [0.93, 0.94, 0.38, 0.52, 0.68], shade: 'grille' },
    ...pair([-0.93, -0.92, 0.61, 0.73, 0.19], 0.22, 'tailLight') ],
}
