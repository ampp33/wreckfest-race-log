// Self-check of how long a reset car stays a ghost (course.js's resetGhostSeconds): node tools/check-replay-ghosts.mjs
import assert from 'node:assert/strict'
import { buildRace } from '../src/utils/raceReplay.js'
import { resetGhostSeconds } from '../src/utils/replay/course.js'

const SECONDS = 12, RESET_AT = 2, spot = { x: 0, y: 0, z: 0 }
const sizeOf = () => ({ length: 4, width: 2 })
// a car put back at the origin, facing +z, and another whose pose at each second is otherAt(t)
function ghostSecondsWith(otherAt) {
  const samples = Array.from({ length: SECONDS + 1 }, (_, t) => ({ t, racers: [
    { slot: 0, ...spot, pitch: 0, roll: 0, yaw: 0 }, { slot: 1, y: 0, pitch: 0, roll: 0, yaw: 0, ...otherAt(t) },
  ] }))
  const race = buildRace({ samples, resets: [{ slot: 0, t: RESET_AT, from: spot, to: spot }] })
  return [...resetGhostSeconds(race, sizeOf).values()][0]
}

assert.equal(ghostSecondsWith(() => ({ x: 20, z: 0 })), 3, 'nobody near: the game\'s own time')
assert.equal(ghostSecondsWith(() => ({ x: 0, z: -4.1 })), 3, 'close behind')
assert.equal(ghostSecondsWith(() => ({ x: 0, z: 0, y: 5 })), 3, 'on a bridge over it')
assert.equal(ghostSecondsWith(() => ({ x: 2.6, z: 0 })), 3, 'alongside')
assert(ghostSecondsWith(() => ({ x: 2.6, z: 0, yaw: 90 })) > 3, 'the same place, but turned across: its nose is in it')
// driving through at 1 m/s from z = -5 at t = 0: clear at z = 4, 9 s in
const through = ghostSecondsWith(t => ({ x: 0, z: t - 5 }))
assert(Math.abs(through - (9 - RESET_AT)) < 0.15, `until they part: ${through}`)
console.log('replay ghosts ok')
