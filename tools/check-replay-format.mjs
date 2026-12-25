// Self-check of the packed replay format (version 6): node tools/check-replay-format.mjs
// The same example as the plugin's TestReplayEncode (test/unit_tests.cpp) and docs/external-api.md.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { unpackReplay } from '../src/utils/raceReplay.js'

const docs = fs.readFileSync(new URL('../docs/external-api.md', import.meta.url), 'utf8')
const example = JSON.parse(docs.match(/```json\n(\{"version": 6.*?)```/s)[1])
assert.deepEqual(unpackReplay(example), {
  version: 5, t_ms: [300, 556, 800], racers: [{
    x: [-10, null, 30000], y: [0, 1, 2], z: [5, 5, 5], kmh: [100, 101, 99], hdg: [359, 0, 1], drift: [0, -1, 1],
    vy: [0, 0, 0], pitch: [0, 0, 0], roll: [0, 0, 0], gear: [-1, 0, 1], pos: [1, 1, 2], hp: [100, null, 93],
    slip: [[0, 1], null, [2, 3]], dmg: [null, null, null], laps_ms: [700], resets: [],
  }],
})
console.log('replay format ok')
