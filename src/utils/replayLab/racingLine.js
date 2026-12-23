// A racing line: down a road, where across it a car's line runs so that it bends as little as it can, staying on the
// road and, where bending costs it nothing (a straight), in its own lane. In a corner it swings wide, clips the
// inside and runs wide again, as far as the road lets it; where the road's own edge is sharp, the line still curves.
//
// The road is a run of points down its middle, about a meter apart, each with the direction across it; the line is how
// far across from each (one number each), so it can't leave its row. It minimizes the line's bend (the squared second
// differences of its points, which for evenly spaced points is its squared curvature) plus a weak pull toward its lane,
// with the road's edges as hard limits: a banded linear system, solved directly, and again with the points that would
// cross an edge pinned to it until none do (see racingLine for how the bend is weighed, and solvePinned for the pins).

// Ray from (x, z) along (dx, dz) against segment p-q: how far along the ray it crosses, or null.
function rayHit(x, z, dx, dz, p, q) {
  const sx = q.x - p.x, sz = q.z - p.z
  const denominator = dx * sz - dz * sx
  if (Math.abs(denominator) < 1e-12) return null
  const ox = p.x - x, oz = p.z - z
  const along = (ox * sz - oz * sx) / denominator
  const onSegment = (ox * dz - oz * dx) / denominator
  return onSegment >= 0 && onSegment <= 1 ? along : null
}

// How far each road point may go across before it leaves the road: points [{ x, z, acrossX, acrossZ, station }] (the
// road's middle, a unit direction across it, + toward the right edge) and its real edges, left and right, as lines
// of { x, z, station }. Each is its nearest edge crossings either way within `window` meters along the road (so a
// road crossing itself, or a hairpin's other side, isn't taken for this one's edge). -> { low (< 0), high (> 0) }
// meters across, per point; fallback ±fallback[k] where no edge is hit.
export function acrossLimits(points, left, right, window, fallback) {
  const low = [], high = []
  let from = 0, to = 0
  for (const [k, point] of points.entries()) {
    while (to < left.length && left[to].station <= point.station + window) to++
    while (from < to && left[from].station < point.station - window) from++
    let below = -Infinity, above = Infinity
    for (const edge of [left, right]) {
      for (let j = Math.max(from, 1); j < to; j++) {
        const along = rayHit(point.x, point.z, point.acrossX, point.acrossZ, edge[j - 1], edge[j])
        if (along == null) continue
        if (along >= 0) above = Math.min(above, along)
        else below = Math.max(below, along)
      }
    }
    low.push(Number.isFinite(below) ? below : -fallback[k])
    high.push(Number.isFinite(above) ? above : fallback[k])
  }
  return { low, high }
}

// Solve the symmetric pentadiagonal system (diagonal a0, a1[i] = (i, i + 1), a2[i] = (i, i + 2)) for b, by LDLᵀ.
function solveBanded(a0, a1, a2, b) {
  const n = b.length
  const d = new Float64Array(n), l1 = new Float64Array(n), l2 = new Float64Array(n), x = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    l2[i] = i >= 2 ? a2[i - 2] / d[i - 2] : 0
    l1[i] = i >= 1 ? (a1[i - 1] - (i >= 2 ? l2[i] * d[i - 2] * l1[i - 1] : 0)) / d[i - 1] : 0
    d[i] = a0[i] - (i >= 2 ? l2[i] * l2[i] * d[i - 2] : 0) - (i >= 1 ? l1[i] * l1[i] * d[i - 1] : 0)
  }
  for (let i = 0; i < n; i++) x[i] = b[i] - (i >= 1 ? l1[i] * x[i - 1] : 0) - (i >= 2 ? l2[i] * x[i - 2] : 0)
  for (let i = 0; i < n; i++) x[i] /= d[i]
  for (let i = n - 1; i >= 0; i--) x[i] -= (i + 1 < n ? l1[i + 1] * x[i + 1] : 0) + (i + 2 < n ? l2[i + 2] * x[i + 2] : 0)
  return x
}

const MAX_ROUNDS = 30          // pin and let go rounds in a solve; a few usually do
const TOLERANCE_METERS = 0.001 // past a limit, or pulling off it, by less than this isn't worth another round
const SOLVES = 5    // solves, each taking the line's bend as it is around the line before (see racingLine)

// The line across each point (meters, + right): points as for acrossLimits, low/high the limits it keeps within,
// lanes where it would run on a straight, reach (meters) how far along the road it may stray from its lane to bend
// less: larger, a racing line that uses more of the road.
//
// What it minimizes is the line's squared curvature along its length plus reach⁻⁴ × its squared distance from its lane
// along its length. Curvature at a point is how much the line's heading turns there over its spacing, so each
// point's turn² counts / spacing and the lane's pull × spacing. The turn, not the second difference of the points:
// that shrinks with the radius on a circle, and made every smaller circle look cheaper, so a long loop's line wrapped
// round its inside. The turn isn't straight-line in where the points are, so each solve takes it as it changes around
// the last solve's line (Gauss-Newton), SOLVES times.
export function racingLine(points, low, high, lanes, reach) {
  const n = points.length
  if (n < 3) return lanes.map((lane, k) => Math.min(high[k], Math.max(low[k], lane)))
  const pull = reach ** -4
  const pinned = new Int8Array(n)   // -1 held at its low limit, 1 at its high, 0 free; kept from solve to solve
  let line = Float64Array.from(lanes, (lane, k) => Math.min(high[k], Math.max(low[k], lane)))
  for (let solve = 0; solve < SOLVES; solve++) line = solvePinned(points, low, high, lanes, pull, line, pinned)
  return Array.from(line, (across, k) => Math.min(high[k], Math.max(low[k], across)))
}

// one solve of racingLine's sum with the turns taken around `around` (a line across each point), pinning points to
// their limits as needed (pinned: in and out)
function solvePinned(points, low, high, lanes, pull, around, pinned) {
  const n = points.length
  const path = points.map((p, k) => ({ x: p.x + p.acrossX * around[k], z: p.z + p.acrossZ * around[k] }))
  const step = k => Math.max(0.05, Math.hypot(path[k + 1].x - path[k].x, path[k + 1].z - path[k].z))   // k to k + 1
  const spacing = k => (k === 0 ? step(0) : k === n - 1 ? step(n - 2) : (step(k - 1) + step(k)) / 2)
  const a0 = new Float64Array(n), a1 = new Float64Array(n), a2 = new Float64Array(n), b = new Float64Array(n)
  for (let k = 0; k < n; k++) {
    a0[k] = pull * spacing(k)
    b[k] = pull * spacing(k) * lanes[k]
  }
  // each run of three points k-1, k, k+1: the turn there, from the way k-1 to k to the way k to k+1, and how it
  // changes as each of the three moves across (a way's heading turns by its sideways shift over its length², + to the
  // left, as atan2(z, x) turns); taken straight-line around `around`: turn ≈ turnThere + Σ change × (across - there)
  const sideways = (from, to) => {   // how the heading of from→to turns per meter `to` moves, as { x, z }
    const x = to.x - from.x, z = to.z - from.z, lengthSquared = Math.max(0.0025, x * x + z * z)
    return { x: -z / lengthSquared, z: x / lengthSquared }
  }
  for (let k = 1; k + 1 < n; k++) {
    const a = path[k - 1], here = path[k], c = path[k + 1]
    const ux = here.x - a.x, uz = here.z - a.z, vx = c.x - here.x, vz = c.z - here.z
    const turnThere = Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz)
    const into = sideways(a, here), outOf = sideways(here, c)
    // d(turn)/d(point): k-1 moving turns the way in back (+into), k turns both (-outOf - into), k+1 the way out (+outOf)
    const byPoint = [into, { x: -outOf.x - into.x, z: -outOf.z - into.z }, outOf]
    const change = byPoint.map((d, p) => d.x * points[k - 1 + p].acrossX + d.z * points[k - 1 + p].acrossZ)
    const constant = turnThere - change.reduce((sum, c, p) => sum + c * around[k - 1 + p], 0)
    const weight = 1 / spacing(k)
    for (let p = 0; p < 3; p++) {
      const i = k - 1 + p
      b[i] -= weight * change[p] * constant
      for (let q = p; q < 3; q++) {
        const term = weight * change[p] * change[q]
        if (q === p) a0[i] += term
        else if (q === p + 1) a1[i] += term
        else a2[i] += term
      }
    }
  }
  let line = null
  for (let round = 0; round < MAX_ROUNDS; round++) {
    // the system with the pinned points held: their columns moved to the right-hand side, their rows the identity
    const c0 = Float64Array.from(a0), c1 = Float64Array.from(a1), c2 = Float64Array.from(a2), rhs = Float64Array.from(b)
    const held = k => (pinned[k] > 0 ? high[k] : low[k])
    for (let i = 0; i < n; i++) {
      if (!pinned[i]) continue
      const v = held(i)
      if (i >= 1 && !pinned[i - 1]) rhs[i - 1] -= a1[i - 1] * v
      if (i >= 2 && !pinned[i - 2]) rhs[i - 2] -= a2[i - 2] * v
      if (i + 1 < n && !pinned[i + 1]) rhs[i + 1] -= a1[i] * v
      if (i + 2 < n && !pinned[i + 2]) rhs[i + 2] -= a2[i] * v
    }
    for (let i = 0; i < n; i++) {
      if (!pinned[i]) continue
      c0[i] = 1; rhs[i] = held(i)
      if (i >= 1) c1[i - 1] = 0
      if (i >= 2) c2[i - 2] = 0
      c1[i] = 0; c2[i] = 0
    }
    line = solveBanded(c0, c1, c2, rhs)
    // pin the free point furthest past a limit in each run of them past it; when none is, let go of pins that hold the
    // line back from the road's middle. Only the furthest: the line mostly touches an edge rather than running along
    // it, and pinning a whole run left most of it to be let go one end point a round. Both by more than
    // TOLERANCE_METERS: a pin at its limit with next to no pull either way would else flip back and forth
    let changed = false, worst = -1, worstBy = 0, worstSide = 0
    for (let i = 0; i <= n; i++) {
      const by = i < n && !pinned[i] ? Math.max(line[i] - high[i], low[i] - line[i]) : 0
      const side = i < n && line[i] > high[i] ? 1 : -1
      if (by > TOLERANCE_METERS && (worst < 0 || side === worstSide)) {
        if (by > worstBy) { worst = i; worstBy = by; worstSide = side }
        continue
      }
      if (worst >= 0) { pinned[worst] = worstSide; changed = true; worst = -1; worstBy = 0 }   // the run ended
      if (by > TOLERANCE_METERS) { worst = i; worstBy = by; worstSide = side }   // and another began, across the road
    }
    if (changed) continue
    for (let i = 0; i < n; i++) {
      if (!pinned[i]) continue
      // the sum's slope at i over its own stiffness: about how far, and which way, i would move if let go (+ right)
      const move = -((i >= 2 ? a2[i - 2] * line[i - 2] : 0) + (i >= 1 ? a1[i - 1] * line[i - 1] : 0) + a0[i] * line[i]
        + (i + 1 < n ? a1[i] * line[i + 1] : 0) + (i + 2 < n ? a2[i] * line[i + 2] : 0) - b[i]) / a0[i]
      if ((pinned[i] > 0 && move < -TOLERANCE_METERS) || (pinned[i] < 0 && move > TOLERANCE_METERS)) { pinned[i] = 0; changed = true }
    }
    if (!changed) break
  }
  return Array.from(line, (across, k) => Math.min(high[k], Math.max(low[k], across)))
}
