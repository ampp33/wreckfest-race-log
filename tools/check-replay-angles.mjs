// Self-check of how a replay turns a car between samples (raceReplay.js's poseAt): node tools/check-replay-angles.mjs
import assert from 'node:assert/strict'
import { buildRace, poseAt } from '../src/utils/raceReplay.js'

const RADIANS = Math.PI / 180
const near = (actual, expected, what) => assert(Math.abs(actual - expected) < 1e-6, `${what}: ${actual}, not ${expected}`)
const raceOf = (angles, resets = []) => buildRace({
  samples: angles.map(([pitch, roll, yaw], i) => ({ t: i, racers: [{ slot: 0, x: i, y: 0, z: 0, pitch, roll, yaw }] })), resets,
})
const poseIn = (race, t) => poseAt(race, race.racers[0], t)

// the car's nose and roof directions, worked out from the angles' meaning (nose up +, right side down +, yaw 90 = +x)
function directions({ pitch, roll, yaw }) {
  const sin = degrees => Math.sin(degrees * RADIANS), cos = degrees => Math.cos(degrees * RADIANS)
  return {
    nose: [cos(pitch) * sin(yaw), sin(pitch), cos(pitch) * cos(yaw)],
    roof: [
      cos(yaw) * sin(roll) - sin(pitch) * sin(yaw) * cos(roll),
      cos(pitch) * cos(roll),
      -sin(yaw) * sin(roll) - sin(pitch) * cos(yaw) * cos(roll),
    ],
  }
}
const dot = (p, q) => p.reduce((sum, value, k) => sum + value * q[k], 0)

// one angle at a time changes evenly, the short way round
const single = [
  ['pitch', [10, 0, 0], [30, 0, 0], 20], ['roll', [0, 170, 0], [0, -170, 0], 180], ['yaw', [0, 0, 350], [0, 0, 20], 5],
]
for (const [name, from, to, middle] of single) {
  const turnedBy = poseIn(raceOf([from, to]), 0.5)[name] - middle
  near(Math.cos(turnedBy * RADIANS), 1, name)
}

// Zoey's steps that rolled backwards (race bf8d40ac, 0:35.6, 0:36.4 and 0:37.2): halfway, the nose and the roof are each
// as far from where they started as from where they end, and the car rolls on the way it was rolling (to its right)
const flips = [[[73, -66, 110], [51, -150, 248]], [[-41, 123, 209], [-42, -42, 134]], [[60, -122, 96], [56, 153, 240]]]
for (const [from, to] of flips) {
  const race = raceOf([from, to])
  const [start, soon, middle, end] = [0, 0.01, 0.5, 1].map(t => directions(poseIn(race, t)))
  for (const part of ['nose', 'roof']) near(dot(start[part], middle[part]), dot(middle[part], end[part]), `${part} halfway`)
  const [n, r] = [start.nose, start.roof]
  const right = [r[1] * n[2] - r[2] * n[1], r[2] * n[0] - r[0] * n[2], r[0] * n[1] - r[1] * n[0]]
  assert(dot(soon.roof, right) > 0, 'rolls to its right')
}

// a reset: as it was until then, as it's put down from then on
const spot = { x: 0, y: 0, z: 0 }
const reset = raceOf([[-17, -105, 226], [-1, 1, 289]], [{ slot: 0, t: 0.6, from: spot, to: spot }])
assert.equal(poseIn(reset, 0.59).roll, -105)
assert.equal(poseIn(reset, 0.6).roll, 1)

// replays without pitch and roll (format 4) still have none
assert.equal(poseIn(raceOf([[null, null, 10], [null, null, 20]]), 0.5).pitch, null)
console.log('replay angles ok')
