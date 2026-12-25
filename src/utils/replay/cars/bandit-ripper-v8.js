// Bandit Ripper V8 (23_american_01): the Bandit with blades: a fin along the roof, teeth under the front bumper and
// a blade along the top of each front wing.
import { pair } from './shapes.js'   // (used for the teeth)
import { BANDIT } from './bandit.js'

const TOOTH = [0.88, 0.99, 0.29, 0.5, 0.07]   // one tooth: along, up, across

export const BANDIT_RIPPER_V8 = {
  ...BANDIT, size: [4.84, 1.84, 1.54],
  parts: [...BANDIT.parts,
    { profile: [[-0.44, 1.34], [0.11, 1.34], [0.05, 1.43], [-0.18, 1.54], [-0.3, 1.47]], across: 0.03, shade: 'chrome' },
    { box: TOOTH, shade: 'chrome' }, ...pair(TOOTH, 0.12, 'chrome'), ...pair(TOOTH, 0.27, 'chrome'),
    ...[-0.42, 0.42].map(x => ({ profile: [[0.36, 0.92], [0.91, 0.82], [0.91, 0.88], [0.36, 0.99]], across: 0.02, at: x,
                                 shade: 'chrome' })) ],   // blades along the wings' tops, sloping down with them
}
