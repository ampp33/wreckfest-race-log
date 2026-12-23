// Self-check of the replay's racing line solver (src/utils/replayLab/racingLine.js) on made-up roads.
//   node tools/check-racing-line.mjs
import assert from 'node:assert/strict'
import { acrossLimits, racingLine } from '../src/utils/replayLab/racingLine.js'

const HALF_WIDTH = 8
// a road down a middle line (points { x, z } a meter apart, heading changes in radians per point): its points with the
// direction across (to the right of the way it runs) and its edges
function road(turns) {
  const points = []
  let x = 0, z = 0, heading = 0
  turns.forEach((turn, k) => {
    heading += turn
    x += Math.sin(heading); z += Math.cos(heading)
    points.push({ x, z, station: k, acrossX: Math.cos(heading), acrossZ: -Math.sin(heading) })
  })
  const edge = sign => points.map(p => ({ x: p.x + sign * HALF_WIDTH * p.acrossX, z: p.z + sign * HALF_WIDTH * p.acrossZ, station: p.station }))
  return { points, left: edge(-1), right: edge(1) }
}
const ENDS_METERS = 30   // left out of sharpestTurn: an open road's ends
// degrees per meter of the line's own path, at its sharpest: the path resampled every meter along itself (its points
// crowd on a corner's inside, where the turn between two a few cm apart says little)
const sharpestTurn = (points, line) => {
  const path = points.map((p, k) => ({ x: p.x + p.acrossX * line[k], z: p.z + p.acrossZ * line[k] }))
  const even = [path[0]]
  let since = 0   // meters from the last resampled point to path[k - 1]
  for (let k = 1; k < path.length; k++) {
    let from = path[k - 1], left = Math.hypot(path[k].x - from.x, path[k].z - from.z)
    while (since + left >= 1) {
      const f = (1 - since) / left
      from = { x: from.x + (path[k].x - from.x) * f, z: from.z + (path[k].z - from.z) * f }
      even.push(from)
      left -= 1 - since
      since = 0
    }
    since += left
  }
  let most = 0
  for (let k = ENDS_METERS; k + ENDS_METERS < even.length; k++) {
    const a = Math.atan2(even[k].x - even[k - 1].x, even[k].z - even[k - 1].z), b = Math.atan2(even[k + 1].x - even[k].x, even[k + 1].z - even[k].z)
    most = Math.max(most, Math.abs(((b - a + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) * 180 / Math.PI)
  }
  return most
}
const REACH = 28   // as land.js's RACING_LINE_REACH_METERS

// a straight: the line keeps its lane
{
  const { points, left, right } = road(new Array(200).fill(0))
  const { low, high } = acrossLimits(points, left, right, 40, points.map(() => HALF_WIDTH))
  assert(Math.abs(low[100] + HALF_WIDTH) < 1e-9 && Math.abs(high[100] - HALF_WIDTH) < 1e-9, 'limits are the edges')
  const line = racingLine(points, low, high, points.map(() => 2.5), REACH)
  assert(line.every(across => Math.abs(across - 2.5) < 1e-6), 'a straight keeps its lane')
}

// a tight right-hander, 90 degrees in 19 m (the middle on a 12 m radius, so the inside edge on 4 m): the line cuts it
// on a far gentler curve, wide in, inside at its middle, wide out, and never off the road
{
  const corner = Math.PI / 2 / 19
  const turns = [...new Array(150).fill(0), ...new Array(19).fill(corner), ...new Array(150).fill(0)]
  const { points, left, right } = road(turns)
  const { low, high } = acrossLimits(points, left, right, 40, points.map(() => HALF_WIDTH))
  const margin = 0.5
  const line = racingLine(points, low.map(v => v + margin), high.map(v => v - margin), points.map(() => 0), REACH)
  line.forEach((across, k) => assert(across >= low[k] + margin - 1e-9 && across <= high[k] - margin + 1e-9, `on the road at ${k}`))
  const middle = sharpestTurn(points, points.map(() => 0)), raced = sharpestTurn(points, line)
  assert(raced < middle * 0.6, `the line turns at most ${raced.toFixed(2)} deg/m, the road's middle ${middle.toFixed(2)}`)
  // right-hander: + is the right, the inside. Out wide (left, -) before it, at the inside at its middle, wide after:
  // each over half the way to its edge
  const halfway = (HALF_WIDTH - margin) / 2
  assert(line[110] < -halfway && line[158] > halfway && line[210] < -halfway, `wide-in-wide: ${[110, 158, 210].map(k => line[k].toFixed(1))}`)
  // with no corner in sight the lane's pull wins back
  assert(Math.abs(line[0]) < 2 && Math.abs(line[line.length - 1]) < 2, 'back toward its lane far from the corner')
  console.log(`racing line: corner ${middle.toFixed(2)} deg/m on the road's middle, ${raced.toFixed(2)} on the line`)
}
console.log('racing line checks passed')
