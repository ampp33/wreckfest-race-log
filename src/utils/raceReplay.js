// Race replay data: turns a telemetry collector file into per-racer time series, and answers "where was this
// racer, and how were they doing, at time t". Pure functions, no DOM; RaceReplayPage renders, replayMap draws.
//
// File: { track, samples: [{ t, racers: [{ slot, name, car, lap, position, lap_time_ms, last_lap_ms,
//         x, y, z, speed_kmh, gear, slip: [FL, FR, RL, RR], drift?, health?, damage?, pitch?, roll?, yaw?, vy? }] }],
//         resets?, road? }, one sample a second.
//         road: roadFromRoute()'s, the track's road for the map.
//         terrain: terrainFromStored()'s, the land around the road, when it's known.
//         health: 0-100; damage: per sector 0 intact .. 1+ destroyed (see fromStored); both from stored v2 on.
//         resets: [{ slot, t, from: {x, y, z}, to: {x, y, z} }], the plugin's (stored v3 on); none, none shown.
//         pitch (nose up +), roll (right side down +), yaw (0 along +z, 90 along +x): degrees, the car's own
//         orientation (yaw: stored v4's hdg on, pitch and roll v5 on), else null. vy: vertical speed, m/s, up + (stored
//         v5 on), else null.

export const SUB = 6   // curve points per recorded sample (from one sample to the next, whatever the rate)

// ---------------------------------------------------------------- formatting
export const fmtT = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`
export const fmtT2 = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`   // hundredths
export const fmtMs = ms => (ms == null || ms <= 0 ? '—' : fmtT(ms / 1000))
export const gearTxt = g => (g == null ? '—' : g === 0 ? 'N' : g < 0 ? 'R' : String(g))
export const carTxt = c => (c ? c.replace(/_(ai_)?\d+$/, '').replace(/^\d+_/, '').replace(/_/g, ' ') : '')
export const maxSlip = sample => (sample.slip ? Math.max(...sample.slip.map(Math.abs)) : null)
// how sideways the car moves, degrees either way; null before replay format 4
export const driftOf = sample => (sample.drift == null ? null : Math.abs(sample.drift))
// which way the car is sliding, relative to its nose (+ drift is to its right); '' when straight or unknown
// (►/◄ rather than ▶/◀, which phones show as emoji)
export const driftArrow = sample => { const d = Math.round(sample.drift ?? 0); return d > 0 ? '►' : d < 0 ? '◄' : '' }
// "►12°"
export const fmtDrift = sample => (sample.drift == null ? '—' : `${driftArrow(sample)}${Math.abs(Math.round(sample.drift))}°`)
// the value a line is colored by, for the page's "Color lines by" setting
export const traceValue = (mode, sample) => (mode === 'slip' ? maxSlip(sample) : mode === 'drift' ? driftOf(sample) : sample.speed_kmh)
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
export const median = xs => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }

// ---------------------------------------------------------------- building a race
export function buildRace(data) {
  if (!data || !Array.isArray(data.samples) || !data.samples.length) {
    throw new Error('This file has no samples. Pick a race_*.json written by the collector.')
  }
  // data.samples are frames: one moment each, with a sample per racer
  const T = data.samples.map(frame => frame.t)

  // one time series per racer, indexed by sample
  const seen = new Map()
  data.samples.forEach((frame, i) => frame.racers.forEach(sample => {
    if (!seen.has(sample.slot)) seen.set(sample.slot, { slot: sample.slot, name: sample.name, car: sample.car, ai: !!sample.ai, quit: !!sample.quit, rows: new Array(T.length).fill(null) })
    const racer = seen.get(sample.slot)
    racer.rows[i] = sample
    racer.car = racer.car || sample.car
  }))
  const finalPos = new Map(data.samples.at(-1).racers.map(sample => [sample.slot, sample.position]))
  const racers = [...seen.values()].sort((a, b) => (finalPos.get(a.slot) ?? 99) - (finalPos.get(b.slot) ?? 99))

  const race = {
    track: Array.isArray(data.track) ? data.track.filter(Boolean).join(' · ') : (data.track || 'Unknown track'),
    T,
    end: T.at(-1),
    racers,
    road: data.road ?? null,   // roadFromRoute()'s, when the track's route is known
    terrain: data.terrain ?? null,   // terrainFromStored()'s, when the track's land is known
    palette: data.palette ?? null,   // the track's land colors (tracks.palette), when it has its own
    version: data.version ?? 0,      // the stored replay's format (fromStored's); 0 for a dropped collector file
  }
  for (const racer of racers) {
    // each step (sample i to i + 1): the reset in it, if the car was put back on the road then; else driven, if
    // there's data at both ends
    const resets = (data.resets ?? []).filter(reset => reset.slot === racer.slot)
    racer.stepReset = T.slice(0, -1).map((t, i) => resets.find(reset => t < reset.t && reset.t <= T[i + 1]) ?? null)
    racer.joined = racer.stepReset.map((reset, i) => !reset && hasPos(racer.rows[i]) && hasPos(racer.rows[i + 1]))
    // a racer who quit (the results roster says so): gone from the race at the first sample after their last one with
    // a position -- when at() stops placing their car, so the map drops their lines with their dot
    const lastSeen = racer.rows.findLastIndex(hasPos)
    racer.quitAt = racer.quit ? T[lastSeen + 1] ?? T[lastSeen] ?? 0 : null
    racer.dense = spline(racer, T)
    // a stored replay's own lap times: its samples end before the finish line, so crossings never see the last lap
    racer.laps = data.laps?.[racer.slot] ?? lapCrossings(race, racer).map(c => c.lapMs)
  }
  race.bounds = trackBounds(racers)
  if (race.road) race.road = seatRoad(race.road, racers)
  return race
}

// A route's heights aren't the road's surface on every track (Dirt Devil's sits flat 3 m above its bowl, Firwood's
// stays flat while the cars climb 7 m), so the road is laid on where the cars drove. Per line across the road: every
// racer's drawn path within SEAT_REACH meters along the road of it, measured across the road (u, from the line's center
// toward its right end), along it (v) and up (y); a plane fitted to them gives the line's height and bank (fitPlane:
// the slope along the road is fitted too, so a hill's points don't drag the line toward one side's height). Lines
// no car came near are filled in between the nearest seated lines on each side. The road is laid at the car paths'
// own height, not the ground under the cars: the map draws it a little lower, a fixed amount on screen (replayMap's
// ROAD_SINK), so the gap doesn't grow with the elevation exaggeration.
// shortcut: a car on a bridge counts for the road under it too (no level check); fine while crossings are near the
// same height (Figure 8s), revisit if a track stacks roads far apart
const SEAT_REACH = 10         // meters along the road either side of a line whose car points shape it
const DROP_REACH = 3          // meters along the road either side of a line whose lowest car can lower it
const BANK_SMOOTH = 30        // meters along the road either side over which a bank is smoothed
const DROP_SMOOTH = 8        // meters along the road either side over which those drops are smoothed
const SEAT_MARGIN = 2         // meters past the road's edges that still count as on it
const MIN_BANK_SPREAD = 4     // meters across the road the cars must cover to measure its bank
const MAX_BANK = 0.6          // rise per meter across: steeper fits are noise (0.6 is about 31°)
const MAX_UNDER_ROAD = 4      // meters: a car further than this under the fitted road is off it, not on a dip in it
function seatRoad(road, racers) {
  // the drawn paths' points, skipping reset steps (their lines cut through the air)
  const points = racers.flatMap(r => r.dense.filter((p, j) => p && (j % SUB === 0 || r.joined[Math.floor(j / SUB)])))
  const routes = road.routes.map(route => seatRoute(route, points))
  if (routes.every(r => r === null)) return road   // no cars on the road: keep the route's own heights
  const seated = joinBranches(routes.map((r, ri) => r ?? { ...road.routes[ri], frames: null }))
  let finish = road.finish
  if (finish) {
    // the finish line takes the height and bank of the nearest seated line across the road
    const c = midpoint(finish.left, finish.right)
    const frame = seated.flatMap(r => r.frames ?? []).reduce((best, f) => (Math.hypot(f.c.x - c.x, f.c.z - c.z) < Math.hypot(best.c.x - c.x, best.c.z - c.z) ? f : best))
    finish = { ...finish, left: { ...finish.left, y: frame.heightAt(finish.left) }, right: { ...finish.right, y: frame.heightAt(finish.right) } }
  }
  return { ...road, routes: seated.map(({ frames, ...route }) => route), finish }
}

const midpoint = (p, q) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, z: (p.z + q.z) / 2 })

// A branch (an open route that leaves another and rejoins it) is seated on its own cars, so where it meets the road
// it leaves its surface can sit a little above or below that road's. Each end that lies on another route's line is
// laid onto that route's surface: fully for as long as any of the branch is still over that road (there the map hides
// the road's edge, so the two must meet), then less and less over JOIN_BLEND meters along the branch.
const JOIN_REACH = 3          // meters between a branch's end line and another route's nearest line that still meet
const JOIN_BLEND = 25         // meters along a branch over which it eases from the road it joins to its own height
const JOIN_EDGE_MARGIN = 0.5  // meters past a road's edge a branch's corner still counts as over it (its ends sit on the edge)
function joinBranches(routes) {
  const centerOf = line => midpoint(line.left, line.right)
  return routes.map((route, ri) => {
    if (route.loop || !route.frames) return route
    const others = routes.filter((r, rj) => rj !== ri && r.frames)
    const flatDistance = (f, p) => Math.hypot(f.c.x - p.x, f.c.z - p.z)
    const nearest = (frames, p) => frames.reduce((best, f) => (flatDistance(f, p) < flatDistance(best, p) ? f : best))
    const lines = route.safe
    const along = [0]
    for (let k = 1; k < lines.length; k++) {
      const a = centerOf(lines[k - 1]), b = centerOf(lines[k])
      along.push(along[k - 1] + Math.hypot(b.x - a.x, b.z - a.z))
    }
    // per end, the route it meets (the one with a line nearest its end line, within JOIN_REACH), each line's
    // distance from that end, and how far from it the branch still overlaps that road (to its first line wholly off it)
    const indexes = lines.map((_, k) => k)
    const ends = [{ order: indexes, from: k => along[k] }, { order: indexes.toReversed(), from: k => along.at(-1) - along[k] }]
      .flatMap(({ order, from }) => {
        const c = centerOf(lines[order[0]])
        const meets = others.map(r => ({ frames: r.frames, gap: flatDistance(nearest(r.frames, c), c) }))
          .filter(m => m.gap <= JOIN_REACH).sort((a, b) => a.gap - b.gap)[0]
        if (!meets) return []
        const onIt = p => nearest(meets.frames, p).pastEdge(p) <= JOIN_EDGE_MARGIN
        const off = order.find(k => !onIt(lines[k].left) && !onIt(lines[k].right)) ?? order.at(-1)
        return [{ frames: meets.frames, from, shared: from(off) }]
      })
    if (!ends.length) return route
    // a point's height eased toward the joined road's surface under it (its nearest line's)
    const ease = (p, k) => ends.reduce((point, end) => {
      const weight = Math.min(1, 1 - (end.from(k) - end.shared) / JOIN_BLEND)
      if (weight <= 0) return point
      const target = nearest(end.frames, point).heightAt(point)
      return { ...point, y: point.y + (target - point.y) * weight }
    }, p)
    // race lines are the same sectors as the safe ones, one for one
    const join = (line, k) => ({ left: ease(line.left, k), right: ease(line.right, k) })
    return { ...route, safe: lines.map(join), race: route.race.map(join) }
  })
}

// A line's height and bank from the car points near it, each { u: across the road, v: along it, y: up } in meters
// from the line's center: the plane y = height + bank·u + slope·v through them, so a hill's points, mostly from one
// side of a line where cars are few, don't pull it toward that side's height. The bank is measured only when the cars
// covered MIN_BANK_SPREAD of the road's width with points at least FIT_SIDE_REACH both left and right of its center
// (else the route's own), the slope only when there are points FIT_SIDE_REACH both behind and ahead of the line (else
// flat): so the line's center height is read between the points, never run out past them, which from a few bouncing
// cars all on one side swings it a meter or more off them (Mudford's Mud Oval: a 0.28 bank read from cars 4-8 m right
// of center put the center 1.4 m under them). Fitted slopes beyond MAX_SLOPE are noise too.
const FIT_SIDE_REACH = 2      // meters each side of a line's center (across, for the bank; along, for the slope) its points must reach
const MAX_SLOPE = 0.6         // rise per meter along: Clayridge's steepest leg is about 0.5
function fitPlane(pts, routeBank) {
  const average = key => pts.reduce((s, p) => s + p[key], 0) / pts.length
  const mean = { u: average('u'), v: average('v'), y: average('y') }
  // sums of products of each point's offsets from those means
  const sum = (a, b) => pts.reduce((s, p) => s + (p[a] - mean[a]) * (p[b] - mean[b]), 0)
  const uu = sum('u', 'u'), vv = sum('v', 'v'), uv = sum('u', 'v'), uy = sum('u', 'y'), vy = sum('v', 'y')
  const spread = key => Math.max(...pts.map(p => p[key])) - Math.min(...pts.map(p => p[key]))
  const along = pts.map(p => p.v)
  const acrossRoad = pts.map(p => p.u)
  const reachesBothSides = offsets => Math.min(...offsets) <= -FIT_SIDE_REACH && Math.max(...offsets) >= FIT_SIDE_REACH
  const hasBank = spread('u') >= MIN_BANK_SPREAD && reachesBothSides(acrossRoad)
  const hasSlope = reachesBothSides(along)
  // the bank: with the slope fitted alongside it (least squares on both), or alone
  const both = uu * vv - uv * uv
  const fittedBank = hasSlope && both > 0 ? (uy * vv - vy * uv) / both : uy / uu
  const bank = hasBank ? clamp(fittedBank, -MAX_BANK, MAX_BANK) : routeBank
  // the slope, for that bank: what's left of the points' rise along the road
  const slope = hasSlope ? clamp((vy - bank * uv) / vv, -MAX_SLOPE, MAX_SLOPE) : 0
  return { height: mean.y - bank * mean.u - slope * mean.v, bank }   // height at the line's center
}

// One route's lines seated on the points (see seatRoad), with each line's frame { c, pastEdge(point), heightAt(point) }
// for the finish line and joinBranches; null when no point is on it.
function seatRoute(route, points) {
  const lines = route.safe, n = lines.length
  // each line's frame: center, unit vector across (left -> right), half-width, distance along the road
  let along = 0
  const frames = lines.map((line, k) => {
    const c = midpoint(line.left, line.right)
    if (k > 0) { const p = midpoint(lines[k - 1].left, lines[k - 1].right); along += Math.hypot(c.x - p.x, c.z - p.z) }
    const width = Math.hypot(line.right.x - line.left.x, line.right.z - line.left.z) || 1
    return { c, ax: (line.right.x - line.left.x) / width, az: (line.right.z - line.left.z) / width, half: width / 2, along,
             routeBank: (line.right.y - line.left.y) / width }
  })
  const length = route.loop ? along + Math.hypot(frames[0].c.x - frames[n - 1].c.x, frames[0].c.z - frames[n - 1].c.z) : along
  const across = (f, p) => (p.x - f.c.x) * f.ax + (p.z - f.c.z) * f.az

  // each point goes to its nearest line, if it's on the road there
  const near = frames.map(() => [])
  for (const p of points) {
    let best = -1, bestD = Infinity
    frames.forEach((f, k) => { const d = (p.x - f.c.x) ** 2 + (p.z - f.c.z) ** 2; if (d < bestD) { bestD = d; best = k } })
    const u = across(frames[best], p)
    if (Math.abs(u) <= frames[best].half + SEAT_MARGIN) near[best].push({ u, y: p.y, p })
  }
  if (!near.some(list => list.length)) return null

  // the fit per line, from the points on lines within SEAT_REACH of it along the road
  // (v: a point's distance along the road from the line, + ahead, - behind)
  const signedGap = (k, j) => {
    const d = frames[j].along - frames[k].along
    return route.loop && Math.abs(d) > length / 2 ? d - Math.sign(d) * length : d
  }
  const gap = (a, b) => Math.abs(signedGap(a, b))
  const fits = frames.map((f, k) => {
    const pts = frames.flatMap((_, j) => (gap(j, k) <= SEAT_REACH ? near[j].map(p => ({ ...p, v: signedGap(k, j) })) : []))
    return pts.length ? fitPlane(pts, f.routeBank) : null
  })

  // lines with no fit: between the nearest fitted lines before and after, by distance along the road
  const fitted = fits.map((fit, k) => (fit ? k : -1)).filter(k => k >= 0)
  const filled = fits.map((fit, k) => {
    if (fit) return fit
    const after = fitted.find(j => j > k) ?? (route.loop ? fitted[0] : null)
    const before = fitted.findLast(j => j < k) ?? (route.loop ? fitted.at(-1) : null)
    if (before == null || after == null) return fits[before ?? after]   // past an open route's ends: the nearest
    const toBefore = gap(before, k), toAfter = gap(k, after), w = toBefore / (toBefore + toAfter || 1)
    return { height: fits[before].height + (fits[after].height - fits[before].height) * w,
             bank: fits[before].bank + (fits[after].bank - fits[before].bank) * w }
  })

  // then smoothed along the road: each line's height averaged over the lines within SEAT_REACH and its bank over
  // BANK_SMOOTH (a bank comes and goes over a whole corner), nearer ones weighing more (a tent), so neighboring fits
  // from different handfuls of points don't crinkle the surface
  const tent = (k, reach, value) => {
    let w = 0, sum = 0
    frames.forEach((_, j) => {
      const weight = reach - gap(j, k)
      if (weight > 0) { w += weight; sum += value(j) * weight }
    })
    return sum / w
  }
  const smooth = frames.map((_, k) => ({ height: tent(k, SEAT_REACH, j => filled[j].height), bank: tent(k, BANK_SMOOTH, j => filled[j].bank) }))
  // then lowered so no car goes under it: each line drops by the most any point within DROP_REACH of it sits below its
  // surface (but a point more than MAX_UNDER_ROAD below is a car off the road -- falling off the world, mid-air -- and
  // doesn't count)
  const surface = (k, p) => smooth[k].height + smooth[k].bank * across(frames[k], p)
  // a point is measured against the road under it: its own line's surface, run along the road's slope there (from the
  // lines either side) to where the point is -- on a hill a point a meter past its line is well off that line's height
  const neighbor = (k, step) => (route.loop ? (k + step + n) % n : clamp(k + step, 0, n - 1))
  const slopeAt = k => {
    const back = neighbor(k, -1), ahead = neighbor(k, 1), run = signedGap(back, ahead)
    return run ? (smooth[ahead].height - smooth[back].height) / run : 0
  }
  const alongFrom = (k, p) => {
    const back = frames[neighbor(k, -1)].c, ahead = frames[neighbor(k, 1)].c
    const dx = ahead.x - back.x, dz = ahead.z - back.z, run = Math.hypot(dx, dz) || 1
    return ((p.x - frames[k].c.x) * dx + (p.z - frames[k].c.z) * dz) / run
  }
  const surfaceUnder = (k, p) => surface(k, p) + slopeAt(k) * alongFrom(k, p)
  const drop = frames.map((_, k) => {
    let most = 0
    frames.forEach((_, j) => {
      if (gap(j, k) > DROP_REACH) return
      for (const point of near[j]) {
        if (Math.abs(point.u) > frames[j].half) continue   // past the road's edge (on a hillside, below it): no road to hide it
        const under = surfaceUnder(j, point.p) - point.y
        if (under > most && under <= MAX_UNDER_ROAD) most = under
      }
    })
    return most
  })
  // the drops smoothed along the road so it isn't bumpy, but never shallower than a line's own (or a car would show
  // under it): each line first takes the deepest drop within DROP_SMOOTH of it, then those are averaged over the same
  // reach, nearer weighing more (a tent) -- every value averaged is at least the line's own drop, so the average is too
  const within = (k, f) => frames.forEach((_, j) => { const d = gap(j, k); if (d <= DROP_SMOOTH) f(j, d) })
  const deepest = frames.map((_, k) => { let most = 0; within(k, j => { most = Math.max(most, drop[j]) }); return most })
  const smoothDrop = frames.map((_, k) => {
    let w = 0, sum = 0
    within(k, (j, d) => { const weight = DROP_SMOOTH + 1 - d; w += weight; sum += deepest[j] * weight })
    return sum / w
  })
  const heightAt = (k, p) => surface(k, p) - smoothDrop[k]
  // race lines are the same sectors as the safe ones, one for one
  const seat = (line, k) => ({ left: { ...line.left, y: heightAt(k, line.left) }, right: { ...line.right, y: heightAt(k, line.right) } })
  return {
    ...route,
    safe: route.safe.map(seat),
    race: route.race.map(seat),
    frames: frames.map((f, k) => ({ c: f.c, pastEdge: p => Math.abs(across(f, p)) - f.half, heightAt: p => heightAt(k, p) })),
  }
}

function trackBounds(racers) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity
  for (const racer of racers) {
    for (const sample of racer.rows) {
      if (!hasPos(sample)) continue
      x0 = Math.min(x0, sample.x); x1 = Math.max(x1, sample.x)
      y0 = Math.min(y0, sample.y); y1 = Math.max(y1, sample.y)
      z0 = Math.min(z0, sample.z); z1 = Math.max(z1, sample.z)
    }
  }
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, cz: (z0 + z1) / 2, rad: Math.max(10, Math.hypot(x1 - x0, z1 - z0) / 2) }
}

// ---------------------------------------------------------------- curves and interpolation
// Positions between the 1 s samples follow a Catmull-Rom curve through every sample, so the map's lines and
// moving dots are smooth and agree with each other.
const cr = (a, b, c, d, f) => 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f)
export const hasPos = sample => sample && sample.x != null

const lerpPos = (p, q, f) => ({ x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, z: p.z + (q.z - p.z) * f })

// A step with a reset in it: the car drives from sample a to where it was taken from until the reset, then from where
// it was put down on to sample b. Where it is at time tt in that step.
function resetStepPos(a, b, reset, t0, t1, tt) {
  if (tt < reset.t) return lerpPos(a, reset.from, (tt - t0) / (reset.t - t0))
  return lerpPos(reset.to, b, (tt - reset.t) / (t1 - reset.t || 1))
}

// the point f (0..1) of the way from sample i to i+1 (a joined step); the curve's outer points only from joined steps.
// Catmull-Rom with tangents scaled by the steps' real lengths, so a short step (the plugin's sample at a lap line, a
// few ms from a poll) doesn't wobble; with even steps it's the plain curve.
function curvePos(rows, T, joined, i, f) {
  const b = rows[i], c = rows[i + 1], h = T[i + 1] - T[i]
  const [a, ta] = joined[i - 1] ? [rows[i - 1], T[i - 1]] : [b, T[i] - h]
  const [d, td] = joined[i + 1] ? [rows[i + 2], T[i + 2]] : [c, T[i + 1] + h]
  const sb = h / (T[i + 1] - ta || 1), sc = h / (td - T[i] || 1)
  const f2 = f * f, f3 = f2 * f
  const hermite = k => (2 * f3 - 3 * f2 + 1) * b[k] + (f3 - 2 * f2 + f) * (c[k] - a[k]) * sb +
    (3 * f2 - 2 * f3) * c[k] + (f3 - f2) * (d[k] - b[k]) * sc
  return { x: hermite('x'), y: hermite('y'), z: hermite('z') }
}

// dense curve: index k*SUB is sample k; null between samples with a gap in the data
function spline(racer, T) {
  const { rows, joined, stepReset } = racer
  const out = new Array((rows.length - 1) * SUB + 1).fill(null)
  rows.forEach((sample, i) => { if (hasPos(sample)) out[i * SUB] = { x: sample.x, y: sample.y, z: sample.z } })
  for (let i = 0; i + 1 < rows.length; i++) {
    if (joined[i]) {
      for (let s = 1; s < SUB; s++) out[i * SUB + s] = curvePos(rows, T, joined, i, s / SUB)
    } else if (stepReset[i] && hasPos(rows[i]) && hasPos(rows[i + 1])) {
      resetCurve(out, i, rows[i], rows[i + 1], stepReset[i], T)
    }
  }
  return out
}

// A reset step's points: the line runs from sample i to exactly where the car was taken from, breaks (one null point,
// at the sub-step nearest the reset), then runs from exactly where it was put down to sample i + 1. Hit tests time a
// point by its index, so those times are off by up to a sub-step here; at() moves the car by the real reset time.
function resetCurve(out, i, a, b, reset, T) {
  const resetFraction = (reset.t - T[i]) / (T[i + 1] - T[i])   // how far through the step the car was put back
  const lastBefore = clamp(Math.round(resetFraction * SUB) - 1, 0, SUB - 2)   // 0: the line stops at sample i
  const firstAfter = lastBefore + 2                                            // SUB: it restarts at sample i + 1
  for (let s = 1; s <= lastBefore; s++) out[i * SUB + s] = lerpPos(a, reset.from, s / lastBefore)
  for (let s = firstAfter; s < SUB; s++) out[i * SUB + s] = lerpPos(reset.to, b, (s - firstAfter) / (SUB - firstAfter))
}

// A racer at fractional time tt: position on the curve; speed, time into lap, slip and drift linear between samples;
// gear and lap stepped (from the sample at or before tt, so a lap starts at the line, with its timer); race position
// stepped from the nearer sample, so a place change shows when it happened rather than up to a sample late.
// from one angle toward another the short way round, so 179 to -179 passes 180, not 0
const DEGREES_AROUND = 360
const lerpDegrees = (from, to, f) => {
  const turn = ((to - from) % DEGREES_AROUND + DEGREES_AROUND * 1.5) % DEGREES_AROUND - DEGREES_AROUND / 2
  return from + turn * f
}
// the first sample after time tt (T.length if none): a binary search, as this runs many times a frame
export function sampleAfter(T, tt) {
  let lo = 0, hi = T.length
  while (lo < hi) { const mid = (lo + hi) >> 1; if (T[mid] > tt) hi = mid; else lo = mid + 1 }
  return lo
}
export function at(race, racer, tt) {
  const { T } = race
  const i = sampleAfter(T, tt)
  const i0 = Math.max(0, i - 1), i1 = Math.min(T.length - 1, i)
  const a = racer.rows[i0], b = racer.rows[i1]
  if (!a) return b
  if (!b || i0 === i1) return a
  const f = (tt - T[i0]) / (T[i1] - T[i0] || 1)
  const lerp = k => a[k] + (b[k] - a[k]) * f
  // the lap timer resets at the line: past a reset, keep counting from a instead of blending down to b
  const lapTime = b.lap_time_ms >= a.lap_time_ms ? lerp('lap_time_ms') : a.lap_time_ms + (tt - T[i0]) * 1000
  // across a reset the car is taken off and put down at the reset's time; across a gap it stays put, then jumps at the
  // next sample
  const step = i1 === i0 + 1 ? i0 : -1
  const pos = racer.joined[step] ? curvePos(racer.rows, T, racer.joined, i0, f)
    : racer.stepReset[step] ? resetStepPos(a, b, racer.stepReset[step], T[i0], T[i1], tt)
    : { x: a.x, y: a.y, z: a.z }
  const slip = a.slip && b.slip ? a.slip.map((v, k) => v + (b.slip[k] - v) * f) : a.slip
  const drift = a.drift != null && b.drift != null ? lerp('drift') : a.drift
  const position = (f < 0.5 ? a : b).position ?? a.position
  const angle = k => (a[k] == null || b[k] == null ? a[k] : lerpDegrees(a[k], b[k], f))
  return { ...a, ...pos, position, speed_kmh: lerp('speed_kmh'), lap_time_ms: lapTime, slip, drift, pitch: angle('pitch'), roll: angle('roll'), yaw: angle('yaw') }
}

// index of the sample nearest time tt
export const nearestIndex = (race, tt) => race.T.reduce((best, x, k) => (Math.abs(x - tt) < Math.abs(race.T[best] - tt) ? k : best), 0)

// A racer's real line crossings: the lap counter goes up AND a new lap time appears. (When the last human
// finishes, the game bumps every counter without a lap time; those aren't crossings.)
// start = race-clock time the new lap began: sample time minus time into the lap.
export function lapCrossings(race, racer) {
  const out = []
  let prev = null
  racer.rows.forEach((sample, i) => {
    if (sample && prev && sample.lap > prev.lap && sample.last_lap_ms > 0 && sample.last_lap_ms !== prev.last_lap_ms) {
      out.push({ lap: sample.lap, start: race.T[i] - sample.lap_time_ms / 1000, lapMs: sample.last_lap_ms })
    }
    if (sample) prev = sample
  })
  return out
}

// race-clock time a racer started lap L: first sample on that lap minus its time into the lap
export function lapStart(race, racer, L) {
  const i = racer.rows.findIndex(sample => sample && sample.lap === L)
  return i < 0 ? null : race.T[i] - racer.rows[i].lap_time_ms / 1000
}

// ---------------------------------------------------------------- stored replays
// A stored replay (the plugin's file, docs/external-api.md `replay`) plus its race row -> the collector shape
// buildRace() reads. The file's `version` says how it's laid out.
//
// Version 1: t_ms = race clock at each sample (about one a second); racers[i] is results_roster[i] (names, cars
// come from the race row); each second's lap and time into lap are rebuilt from the clock and the lap times.
// Positions are decimeters, slip whole percent per wheel.
// Version 2 adds per sample `hp` (health, whole percent) and `dmg` (damage per sector, whole percent, in sector
// order: front left, front right, rear left, rear right, side left, side right, engine, then unnamed ones).
// Version 3 adds per racer `resets`: [{ t_ms, from, to }], race clock and decimeter positions, seen by the plugin as
// they happen. Earlier versions have none, and none are shown: guessing them from the samples was too unreliable.
// Version 4 adds per sample `hdg` (where the car points, whole degrees 0..359, 0 = +z, 90 = +x) and `drift` (where it
// moves relative to that, -180..180, + right, 0 below 5 km/h). Lines can be colored by drift; hdg is the replay lab's
// cars' heading. Version 5 adds `pitch`, `roll` (whole degrees) and `vy` (vertical speed, decimeters a second).
// Version 6 is version 5 laid out to gzip to half the size; unpackReplay() turns it back.
const DECIMETERS_PER_METER = 10
const metersOf = ([x, y, z]) => ({ x: x / DECIMETERS_PER_METER, y: y / DECIMETERS_PER_METER, z: z / DECIMETERS_PER_METER })
// Version 6's fields and what their characters say: 0 the values, 1 their changes, 2 the changes of their changes. The
// plugin's PackReplay has the same table: changing it needs a new version.
const PACKED_FIELDS = { x: 2, y: 2, z: 2, kmh: 1, hdg: 1, drift: 1, vy: 1, pitch: 1, roll: 1, gear: 0, pos: 1, hp: 1, slip: 0, dmg: 1 }

// one string -> its values: a character per sample, a space for null
function unpackSeries(text, order) {
  let last = 0, lastChange = 0
  return Array.from(text, char => {   // by code point, so characters past U+FFFF stay whole
    if (char === ' ') return null
    let code = char.codePointAt(0)
    if (code >= 0xe000) code -= 0x800   // the surrogates are skipped
    code -= 35                          // counted from '#': 0, -1, 1, -2, 2...
    const n = code % 2 ? -(code + 1) / 2 : code / 2
    const value = order === 0 ? n : order === 1 ? last + n : last + lastChange + n
    lastChange = value - last
    last = value
    return value
  })
}

export function unpackReplay(file) {
  const t_ms = unpackSeries(file.t_ms, 1)
  const racers = file.racers.map((racer, i) => {
    const out = { ...racer }
    for (const [name, order] of Object.entries(PACKED_FIELDS)) {
      const packed = file[name][i]
      if (typeof packed === 'string') {
        out[name] = unpackSeries(packed, order)
        continue
      }
      const parts = packed.map(text => unpackSeries(text, order))   // per wheel or damage sector
      out[name] = t_ms.map((_, k) => (parts.length && parts[0][k] != null ? parts.map(part => part[k]) : null))
    }
    return out
  })
  return { version: 5, t_ms, racers }
}

export function fromStored(file, raceRow) {
  const storedVersion = file?.version
  if (storedVersion === 6) file = unpackReplay(file)
  const version = file?.version
  if (![1, 2, 3, 4, 5].includes(version) || !Array.isArray(file.t_ms) || !Array.isArray(file.racers)) {
    throw new Error(`replay format ${version} isn't one this page can read; try reloading for a newer version of the site`)
  }
  const roster = raceRow.results_roster || []
  const racers = file.racers.map((racer, i) => {
    let sum = 0
    return { racer, entry: roster[i] || {}, ends: racer.laps_ms.map(ms => (sum += ms)) }   // race clock at each lap's end
  })
  const frames = file.t_ms.map((clock, k) => ({
    t: clock / 1000,
    racers: racers.flatMap(({ racer, entry, ends }, slot) => {
      if (racer.x[k] == null) return []
      const done = ends.filter(e => e <= clock).length
      return [{
        slot, name: entry.name ?? `Racer ${slot + 1}`, car: entry.car ?? '', ai: !!entry.ai, quit: !!entry.quit, lap: done + 1, position: racer.pos[k],
        lap_time_ms: clock - (ends[done - 1] ?? 0), last_lap_ms: racer.laps_ms[done - 1] ?? 0,
        x: racer.x[k] / 10, y: racer.y[k] / 10, z: racer.z[k] / 10, speed_kmh: racer.kmh[k], gear: racer.gear[k], slip: racer.slip[k]?.map(v => v / 100),
        drift: racer.drift?.[k] ?? null,
        health: racer.hp?.[k] ?? null, damage: racer.dmg?.[k]?.map(v => v / 100) ?? null,
        // yaw: the plugin's hdg (0..359)
        pitch: racer.pitch?.[k] ?? null, roll: racer.roll?.[k] ?? null, yaw: racer.hdg?.[k] ?? null,
        vy: racer.vy?.[k] != null ? racer.vy[k] / 10 : null,
      }]
    }),
  }))
  const resets = file.racers.flatMap((racer, slot) =>
    (racer.resets ?? []).map(reset => ({ slot, t: reset.t_ms / 1000, from: metersOf(reset.from), to: metersOf(reset.to) })))
  return { version: storedVersion, track: [raceRow.variation?.track?.name, raceRow.variation?.name], samples: frames, resets, laps: file.racers.map(racer => racer.laps_ms) }
}

// A variation's track route (track_variations.route; its shape in tools/extract-track-routes.py) -> the road for the
// map: { routes: per route, whether it's a loop, and lines across its safe area (the drivable road) and race area as
// { left, right } points in meters; finish: the start/finish line across the road, { left, right, forward } with
// forward the unit (x, z) direction of travel, or null }. The route's sectors are 10-20 m apart, so each edge is run
// through a curve (ROAD_SUB lines per sector), as roads bend smoothly. null when there's none, or it's a version this
// page can't read.
const ROAD_SUB = 6
export function roadFromRoute(trackRoute) {
  if (trackRoute?.version !== 1 || !Array.isArray(trackRoute.routes)) return null
  const lines = (sectors, loop) => {
    const left = smoothChain(sectors.map(([x, y, z]) => metersOf([x, y, z])), loop)
    const right = smoothChain(sectors.map(([, , , x, y, z]) => metersOf([x, y, z])), loop)
    return left.map((p, k) => ({ left: p, right: right[k] }))
  }
  const finish = trackRoute.finish
  return {
    routes: trackRoute.routes.map(route => ({ loop: !!route.loop, safe: lines(route.safe, route.loop), race: lines(route.race, route.loop) })),
    finish: finish && {
      left: metersOf(finish.line.slice(0, 3)),
      right: metersOf(finish.line.slice(3, 6)),
      forward: { x: finish.forward[0], z: finish.forward[1] },
    },
  }
}

// A variation's land (its shape in tools/extract-track-terrain.py: a square grid of heights in decimeters) ->
// { heightAt(x, z): the land's height in meters at a point in meters, read between the four grid points around it
// (past the grid's edge, its edge's), surfaceAt(x, z): what the land is made of at the grid point nearest, one of
// TERRAIN_SURFACES, surfaceShares(): each surface's share around each grid point, to round off the grid's square
// steps (see below) }. null when there's none, or it's a version this page can't read.
export const TERRAIN_SURFACES = ['land', 'asphalt', 'gravel', 'sand', 'grass', 'mud']   // by the file's digit
const EDGE_REACH = 2                      // the extractor's: points this near another surface have edgeDistances
const DISTANCE_DIGIT_BASE = 36            // an edgeDistances distance: two characters, 0-9 then a-z...
const DISTANCE_STEPS = 36 * 36 - 1        // ...0..1295 across its range
export function terrainFromStored(stored) {
  if (stored?.version !== 1 || !Array.isArray(stored.heights)) return null
  const { columns, rows } = stored
  const cell = stored.cell / DECIMETERS_PER_METER
  const [originX, originZ] = stored.origin.map(dm => dm / DECIMETERS_PER_METER)
  const heights = stored.heights.map(dm => dm / DECIMETERS_PER_METER)
  const surfaces = stored.surfaces ?? ''
  const codeAt = (column, row) => Number(surfaces[row * columns + column] ?? 0)
  // the surfaces within EDGE_REACH points of a point each way, sorted (as tools/extract-track-terrain.py's near_edges)
  const codesAround = (column, row) => {
    const codes = new Set()
    for (let nearRow = Math.max(0, row - EDGE_REACH); nearRow <= Math.min(rows - 1, row + EDGE_REACH); nearRow++) {
      for (let nearColumn = Math.max(0, column - EDGE_REACH); nearColumn <= Math.min(columns - 1, column + EDGE_REACH); nearColumn++) {
        codes.add(codeAt(nearColumn, nearRow))
      }
    }
    return [...codes].sort((a, b) => a - b)
  }
  // edgeDistances (see the extractor) into the shares: points near an edge, one share per surface around; every other
  // point all its own surface. false, and the shares half made, when it doesn't fit the grid.
  const readEdgeDistances = (text, shareOf) => {
    let next = 0   // where the next distance starts in text
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const here = row * columns + column, codes = codesAround(column, row)
        if (codes.length === 1) {
          shareOf(codes[0])[here] = 1
          continue
        }
        for (const code of codes) {
          if (next + 2 > text.length) return false
          const step = parseInt(text.slice(next, next + 2), DISTANCE_DIGIT_BASE)
          if (Number.isNaN(step)) return false
          shareOf(code)[here] = 1 - step / DISTANCE_STEPS   // -range (inside) -> 1, the edge -> 1/2, +range -> 0
          next += 2
        }
      }
    }
    return next === text.length
  }
  // Each surface's share around each point, made on first use: read between grid points and compared, the surface
  // with the biggest share there has curved edges, not the grid's squares. From the file's edgeDistances where it
  // has them: near an edge a share falls evenly with the distance into the surface, from 1 inside to 0 out, 1/2 on
  // the edge, so the reader's B-spline (which keeps an even slope even) draws a straight edge straight. Else the grid
  // points within one cell (a 3×3 average), which rounds a straight edge into waves a few cells long.
  let shares = null
  const shareGrids = () => {
    if (shares) return shares
    shares = new Map()
    const shareOf = code => shares.get(code) ?? shares.set(code, new Float32Array(columns * rows)).get(code)
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) shareOf(codeAt(column, row))
    }
    if (stored.edgeDistances && readEdgeDistances(stored.edgeDistances, shareOf)) return shares
    shares = new Map()
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) shareOf(codeAt(column, row))
    }
    for (const [code, share] of shares) {
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          let same = 0, counted = 0
          for (let nearRow = Math.max(0, row - 1); nearRow <= Math.min(rows - 1, row + 1); nearRow++) {
            for (let nearColumn = Math.max(0, column - 1); nearColumn <= Math.min(columns - 1, column + 1); nearColumn++) {
              same += codeAt(nearColumn, nearRow) === code
              counted++
            }
          }
          share[row * columns + column] = same / counted
        }
      }
    }
    return shares
  }
  // where (x, z) falls among the grid points: the one before it on each axis, and how far on toward the next
  const gridPlace = (x, z) => {
    const gridX = clamp((x - originX) / cell, 0, columns - 1), gridZ = clamp((z - originZ) / cell, 0, rows - 1)
    const column = Math.min(Math.floor(gridX), columns - 2), row = Math.min(Math.floor(gridZ), rows - 2)
    return { column, row, acrossX: gridX - column, acrossZ: gridZ - row }
  }
  const between = (grid, { column, row, acrossX, acrossZ }) => {
    const at = (c, r) => grid[r * columns + c]
    const near = at(column, row) + (at(column + 1, row) - at(column, row)) * acrossX
    const far = at(column, row + 1) + (at(column + 1, row + 1) - at(column, row + 1)) * acrossX
    return near + (far - near) * acrossZ
  }
  return {
    // the grid and each surface's shares (by TERRAIN_SURFACES index): { columns, rows, cell, originX, originZ,
    // shares: Map(index -> Float32Array, row by row), heights: meters, row by row }, for drawing the surfaces' edges as
    // curves and lighting the land finer than its mesh
    surfaceShares: () => ({ columns, rows, cell, originX, originZ, shares: shareGrids(), heights }),
    // surface `code`'s share (0..1) at (x, z), blended between the grid points as heightAt is; 0 where it has none
    shareAt(code, x, z) {
      const grid = shareGrids().get(code)
      return grid ? between(grid, gridPlace(x, z)) : 0
    },
    heightAt(x, z) {
      return between(heights, gridPlace(x, z))
    },
  }
}

// Points on a Catmull-Rom curve through a chain of points, ROAD_SUB per segment: a loop's last segment runs back to
// the first point; an open chain ends at its last point.
function smoothChain(points, loop) {
  const n = points.length
  const at = i => points[loop ? (i + n) % n : clamp(i, 0, n - 1)]
  const segments = loop ? n : n - 1
  const out = []
  for (let i = 0; i < segments; i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2)
    for (let s = 0; s < ROAD_SUB; s++) {
      const f = s / ROAD_SUB
      out.push({ x: cr(a.x, b.x, c.x, d.x, f), y: cr(a.y, b.y, c.y, d.y, f), z: cr(a.z, b.z, c.z, d.z, f) })
    }
  }
  if (!loop) out.push(points[n - 1])
  return out
}
