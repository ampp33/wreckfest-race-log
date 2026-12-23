// Replay lab data: what the lab's eight concepts share, derived from a buildRace() race (raceReplay.js). Pure
// functions, no DOM and no three.js, so `node tools/check-replay-lab.mjs` can check them.
//
// buildLab(race, lapCount) -> lab:
//   routes       the road as frames (lines across it) with a station (meters along) each; see buildRoute. The road is
//                laid on the land first, when the land is known (roadOnLand)
//   terrain      race.terrain: the land around the road (raceReplay's terrainFromStored), or null
//   primary      the route the start/finish line is on; travelDirection: +1 when cars drive toward higher stations
//   finish       { station, left, right, center } the drawn line: the road's own cross-section at the finish, so a lap
//                counted where a car's travel passes a whole lap ends exactly on the line that is drawn
//   racers       race.racers, each with ground[] (its dense path laid on the road surface), travel[] (meters driven
//                past the line, unwrapped) and lapEnds[] (race clock at each lap's end)
//   events       overtakes, hits, resets, laps and finishes, sorted by time, each with where it happened
// carState(lab, racer, t) -> where a car is and what it is doing at time t.
import { SUB, at, hasPos, clamp, median } from '../raceReplay.js'

export const SURFACE_STEP_METERS = 1      // with the land known, the road is drawn from points at most this far apart
const ROAD_SAMPLE_FRACTION = 0.25 // a road laid on the land is measured this far in from each edge (of the way across)
const ROAD_SMOOTHING_METERS = 2   // a road laid on the land takes its height averaged over this far either way along it:
                                   // about one land grid cell, so the grid's kinks go but a jump's lip (1 m up in 4) stays
const CLOSE_LOOP_GAP_METERS = 25  // a route whose ends are this close is a circuit (Torsdalen's ends are 3 m apart)
const HINT_WINDOW_FRAMES = 12      // frames searched either side of a hinted frame (see locateOnRoute)
const LEVEL_TOLERANCE_METERS = 8  // a car further than this above or below a stretch of road isn't on that stretch
const ROAD_BLEND_METERS = 3        // past the road's edge, the ground eases from the road's surface to the car's own height
const OFF_ROAD_HOLD_METERS = 15    // further than this past the road's edge, a car's travel along the road isn't counted
const HEADING_WINDOW_SECONDS = 0.2// a car's heading is its movement over this long either side of the moment
const MIN_HEADING_MOVE_METERS = 0.3   // less movement than this in the window: the car is stopped, use the road's direction
const BRAKE_WINDOW_SECONDS = 0.5
const LAP_TIME_MATCH_SECONDS = 0.5 // the game's lap time and the lap counted on the line are the same lap within this
const HIT_MIN_HEALTH_LOSS = 3     // health points lost between two samples that count as a hit
const METERS_PER_KM = 1000, SECONDS_PER_HOUR = 3600
const GRAVITY = 9.81               // m/s², pulling a flying car down between samples
const AIRBORNE_LIFT_METERS = 0.75  // a sample this far over the ground under it (past the ride height) is in the air

export const lerp = (a, b, f) => a + (b - a) * f
export const lerpPoint =(p, q, f) => ({ x: lerp(p.x, q.x, f), y: lerp(p.y, q.y, f), z: lerp(p.z, q.z, f) })
const flatDistance = (p, q) => Math.hypot(q.x - p.x, q.z - p.z)
const centerOf = line => lerpPoint(line.left, line.right, 0.5)

// ---------------------------------------------------------------- the road as frames
// One route's lines across the road as frames: { center, left, right, across (unit, left -> right), forward (unit,
// toward the next frame), halfWidth, bank (rise per meter across), station (meters along from the first frame) }.
function buildRoute(route, index) {
  const lines = route.safe
  const first = centerOf(lines[0]), last = centerOf(lines.at(-1))
  const loop = route.loop || flatDistance(first, last) <= CLOSE_LOOP_GAP_METERS
  let station = 0
  const frames = lines.map((line, k) => {
    const center = centerOf(line)
    if (k > 0) station += flatDistance(centerOf(lines[k - 1]), center)
    const width = flatDistance(line.left, line.right) || 1
    return {
      center, left: line.left, right: line.right, station,
      across: { x: (line.right.x - line.left.x) / width, z: (line.right.z - line.left.z) / width },
      halfWidth: width / 2,
      bank: (line.right.y - line.left.y) / width,
    }
  })
  const built = { index, loop, frames, length: loop ? station + flatDistance(last, first) : station }
  frames.forEach((frame, k) => {
    const before = neighborFrame(built, k, -1) ?? frame, after = neighborFrame(built, k, 1) ?? frame
    const span = flatDistance(before.center, after.center) || 1
    frame.forward = { x: (after.center.x - before.center.x) / span, z: (after.center.z - before.center.z) / span }
  })
  return built
}

// the frame `step` (+1 / -1) along from frame k: around the join on a loop, null past an open route's ends
function neighborFrame(route, k, step) {
  const count = route.frames.length, j = k + step
  if (route.loop) return route.frames[(j + count) % count]
  return route.frames[j] ?? null
}

// Where (x, z) is relative to a route: the nearest frame (on the car's level, when levelY is given), then exactly
// between it and its neighbor. across: meters from the road's center toward its right edge.
// nearIndex: a frame the point is known to be close to (the last point's, along a path): only the frames around it are
// searched, unless the nearest of those is at the window's end (the point has moved on further than the window).
function locateOnRoute(route, x, z, levelY, nearIndex) {
  const count = route.frames.length
  let nearest = -1, nearestSquared = Infinity
  const consider = k => {
    const frame = route.frames[k]
    if (levelY != null && Math.abs(frame.center.y - levelY) > LEVEL_TOLERANCE_METERS) return
    const squared = (x - frame.center.x) ** 2 + (z - frame.center.z) ** 2
    if (squared < nearestSquared) { nearestSquared = squared; nearest = k }
  }
  if (nearIndex != null) {
    const windowFrames = []
    for (let offset = -HINT_WINDOW_FRAMES; offset <= HINT_WINDOW_FRAMES; offset++) {
      const k = route.loop ? (nearIndex + offset + count) % count : nearIndex + offset
      if (k >= 0 && k < count) windowFrames.push(k)
    }
    windowFrames.forEach(consider)
    if (nearest === windowFrames[0] || nearest === windowFrames.at(-1)) { nearest = -1; nearestSquared = Infinity }
  }
  if (nearest < 0) for (let k = 0; k < count; k++) consider(k)
  if (nearest < 0) return null
  const frame = route.frames[nearest]
  const offsetX = x - frame.center.x, offsetZ = z - frame.center.z
  const along = offsetX * frame.forward.x + offsetZ * frame.forward.z
  const neighbor = neighborFrame(route, nearest, along >= 0 ? 1 : -1) ?? frame
  const spacing = flatDistance(frame.center, neighbor.center)
  const blend = spacing ? clamp(Math.abs(along) / spacing, 0, 1) : 0
  return {
    route, frameIndex: nearest,
    station: frame.station + along,
    across: offsetX * frame.across.x + offsetZ * frame.across.z,
    halfWidth: lerp(frame.halfWidth, neighbor.halfWidth, blend),
    bank: lerp(frame.bank, neighbor.bank, blend),
    centerY: lerp(frame.center.y, neighbor.center.y, blend),
    distance: Math.sqrt(nearestSquared),
  }
}

// Whether `point` lies on the route's road, at least `margin` meters in from its edges (and on its level, where roads cross).
export function insideRoad(route, point, margin = 0) {
  const spot = locateOnRoute(route, point.x, point.z, point.y)
  if (!spot) return false
  const pastEnds = !route.loop && (spot.station < 0 || spot.station > route.length)
  return !pastEnds && Math.abs(spot.across) < spot.halfWidth - margin
}

// A point on a route's surface: `station` meters along it, `acrossFraction` from -1 (left edge) to 1 (right edge).
export function roadPoint(route, station, acrossFraction) {
  const { frames, length, loop } = route
  const along = loop ? ((station % length) + length) % length : clamp(station, 0, length)
  let k = frames.length - 1
  while (k > 0 && frames[k].station > along) k--
  const frame = frames[k], next = neighborFrame(route, k, 1) ?? frame
  const nextStation = next.station > frame.station ? next.station : length   // the loop's last frame runs to the join
  const span = nextStation - frame.station
  const blend = span > 0 ? (along - frame.station) / span : 0
  const left = lerpPoint(frame.left, next.left, blend), right = lerpPoint(frame.right, next.right, blend)
  return lerpPoint(left, right, (acrossFraction + 1) / 2)
}

// ---------------------------------------------------------------- the lab
// The road laid on the land, when the land is known: the land is where the road really is (the route's own heights
// are the game's AI route's, flat on 39 of 129 layouts). These frames only say roughly how high the road is and how
// it banks (which level a car is on, where roads stack; how a car tilts): each edge's height is the land's under it,
// averaged over ROAD_SMOOTHING_METERS either way along the road. The road's surface itself, drawn and driven on, is the
// land at every point (surfaceY, roadRows), jumps and all.
// shortcut: the land is the topmost ground, so where a road passes under a bridge it is laid over the bridge; keep the
// route's own heights there if a layout with a crossing (figure 8s) needs it.
function roadOnLand(road, terrain) {
  if (!terrain) return road
  return { ...road, routes: road.routes.map(route => ({ ...route, safe: smoothedOnLand(route.safe, route.loop, terrain) })) }
}

function smoothedOnLand(lines, loop, terrain) {
  const count = lines.length
  // the land a quarter of the way in from each edge, carried on out to the edges: the road's height and its bank where
  // cars drive, not the berms the drivable area's edges often climb (Dirt Devil's speedway)
  const landUnder = lines.map(line => {
    const inLeft = lerpPoint(line.left, line.right, ROAD_SAMPLE_FRACTION), inRight = lerpPoint(line.right, line.left, ROAD_SAMPLE_FRACTION)
    const leftY = terrain.heightAt(inLeft.x, inLeft.z), rightY = terrain.heightAt(inRight.x, inRight.z)
    const outward = (rightY - leftY) * ROAD_SAMPLE_FRACTION / (1 - 2 * ROAD_SAMPLE_FRACTION)   // the bank's rise from a sample to its edge
    return { left: leftY - outward, right: rightY + outward }
  })
  // meters along the road at each line's middle
  const along = [0]
  for (let k = 1; k < count; k++) along.push(along[k - 1] + flatDistance(centerOf(lines[k - 1]), centerOf(lines[k])))
  const length = loop ? along[count - 1] + flatDistance(centerOf(lines[count - 1]), centerOf(lines[0])) : along[count - 1]
  // the lines within the smoothing distance of line k: walk out each way (around the join on a loop)
  const apart = (k, j) => {
    const gap = Math.abs(along[j] - along[k])
    return loop ? Math.min(gap, length - gap) : gap
  }
  return lines.map((line, k) => {
    let left = 0, right = 0, used = 0
    for (const step of [-1, 1]) {
      for (let offset = step === -1 ? 0 : 1; offset < count; offset++) {
        const j = loop ? (k + step * offset + count) % count : k + step * offset
        if (j < 0 || j >= count || apart(k, j) > ROAD_SMOOTHING_METERS) break
        left += landUnder[j].left
        right += landUnder[j].right
        used++
      }
    }
    return { left: { ...line.left, y: left / used }, right: { ...line.right, y: right / used } }
  })
}

export function buildLab(race, lapCount) {
  const road = race.road && roadOnLand(race.road, race.terrain)
  const routes = (road?.routes ?? []).map(buildRoute)
  const lab = { race, routes, terrain: race.terrain, lapCount: lapCount || 0, racers: race.racers, end: race.end, rideHeight: 0 }

  // nearest road to a point, over every route. hint: the spot of a point just before it on the same path, which
  // makes the search quick while the point stays on or near that stretch of road
  lab.locate = (x, z, levelY, hint) => {
    if (hint) {
      const spot = locateOnRoute(hint.route, x, z, levelY, hint.frameIndex)
      if (spot && Math.abs(spot.across) <= spot.halfWidth + ROAD_BLEND_METERS) return spot
    }
    return routes
      .map(route => locateOnRoute(route, x, z, levelY))
      .reduce((best, spot) => (spot && (!best || spot.distance < best.distance) ? spot : best), null)
  }

  placeFinish(lab)
  const heights = routes.flatMap(route => route.frames.flatMap(frame => [frame.left.y, frame.right.y]))
  lab.lowestY = heights.length ? Math.min(...heights) : race.bounds.cy
  lab.highestY = heights.length ? Math.max(...heights) : race.bounds.cy

  // every racer's dense path located on the road once; the cars' usual height over its surface is their ride height
  for (const racer of lab.racers) racer.spots = racer.dense.map(point => point && lab.locate(point.x, point.z, point.y))
  const heightsOverRoad = lab.racers.flatMap(racer => racer.dense.flatMap((point, j) => {
    const spot = racer.spots[j]
    return spot && Math.abs(spot.across) <= spot.halfWidth ? [point.y - surfaceY(lab, spot, point.x, point.z)] : []
  }))
  lab.rideHeight = heightsOverRoad.length ? median(heightsOverRoad) : 0

  for (const racer of lab.racers) {
    racer.ground = racer.dense.map((point, j) => point && groundUnder(lab, point, racer.spots[j]))
    racer.inAir = racer.rows.map(row => hasPos(row) && row.y - lab.rideHeight - groundAt(lab, row).y > AIRBORNE_LIFT_METERS)
    measureTravel(lab, racer)
  }
  lab.events = findEvents(lab)
  lab.topSpeedKmh = Math.max(1, ...lab.racers.flatMap(racer => racer.rows.map(sample => sample?.speed_kmh ?? 0)))
  return lab
}

// The road's surface height at (x, z), `spot` being where that is on the road (lab.locate's): the land there when the
// land is known (the game's own road mesh: every jump and rut, across the whole width), else the route's straight
// line across the road at that point.
export function surfaceY(lab, spot, x, z) {
  if (lab.terrain) return lab.terrain.heightAt(x, z)
  return spot.centerY + spot.bank * clamp(spot.across, -spot.halfWidth, spot.halfWidth)
}

// A point on the road (from roadPoint, or between a frame's edges) at the road's surface height: the land's there when
// the land is known, else as it is.
export const onSurface = (lab, point) => (lab.terrain ? { ...point, y: lab.terrain.heightAt(point.x, point.z) } : point)

// A route's lines across the road, for drawing it: { left, right, station } at each frame (back to the first on a
// loop), and with the land known more between them, at most SURFACE_STEP_METERS apart, so its jumps and ruts show.
export function roadRows(lab, route) {
  const frames = route.loop ? [...route.frames, route.frames[0]] : route.frames
  return frames.flatMap((frame, k) => {
    const station = k === route.frames.length ? route.length : frame.station
    if (k === 0) return [{ left: frame.left, right: frame.right, station }]
    const before = frames[k - 1], beforeStation = before.station
    const steps = lab.terrain ? Math.max(1, Math.ceil(flatDistance(before.center, frame.center) / SURFACE_STEP_METERS)) : 1
    return Array.from({ length: steps }, (_, s) => {
      const fraction = (s + 1) / steps
      return { left: lerpPoint(before.left, frame.left, fraction), right: lerpPoint(before.right, frame.right, fraction), station: lerp(beforeStation, station, fraction) }
    })
  })
}

// The ground under a car at `point`: the land when it's known, on the road or off it; else the road's surface while
// the car is on the road, easing to the car's own height (less its ride height) past the road's edge. Cars and their
// trails are drawn here, so nothing floats over the road.
function groundUnder(lab, point, spot) {
  const carBottom = point.y - lab.rideHeight
  if (!spot) return { x: point.x, y: lab.terrain ? lab.terrain.heightAt(point.x, point.z) : carBottom, z: point.z, bank: 0, onRoad: false, spot: null }
  const pastEdge = Math.abs(spot.across) - spot.halfWidth
  const offRoad = clamp(pastEdge / ROAD_BLEND_METERS, 0, 1)
  const y = lab.terrain ? surfaceY(lab, spot, point.x, point.z) : lerp(surfaceY(lab, spot, point.x, point.z), carBottom, offRoad)
  return { x: point.x, y, z: point.z, bank: spot.bank * (1 - offRoad), onRoad: pastEdge <= 0, spot }
}
// point.y is the car's own height there (it picks the level, where roads cross); hint as lab.locate's
export const groundAt = (lab, point, hint) => groundUnder(lab, point, lab.locate(point.x, point.z, point.y, hint))

// The start/finish line: the game's gate says where along the road it is and which way cars cross it; the line drawn
// (and counted) is the road's own cross-section there.
function placeFinish(lab) {
  const gate = lab.race.road?.finish
  lab.primary = lab.routes[0] ?? null
  lab.travelDirection = 1
  lab.finish = null
  if (!gate || !lab.primary) return
  const gateCenter = lerpPoint(gate.left, gate.right, 0.5)
  const spot = lab.locate(gateCenter.x, gateCenter.z, null)
  const frame = spot.route.frames[spot.frameIndex]
  lab.primary = spot.route
  lab.travelDirection = frame.forward.x * gate.forward.x + frame.forward.z * gate.forward.z >= 0 ? 1 : -1
  lab.finish = {
    station: spot.station,
    left: roadPoint(spot.route, spot.station, -1),
    right: roadPoint(spot.route, spot.station, 1),
    center: roadPoint(spot.route, spot.station, 0),
  }
}

// ---------------------------------------------------------------- travel, laps and gaps
// A racer's travel at each dense point: meters driven past the start/finish line in the race's direction, counted on
// from point to point (a circuit's stations wrap, travel doesn't), so lap n ends where travel reaches n laps. Starts
// negative for a car on the grid behind the line. travelMax is the furthest reached so far, which never goes back, so
// a time can be looked up from a travel.
function measureTravel(lab, racer) {
  const route = lab.primary
  racer.travel = new Array(racer.dense.length).fill(null)
  racer.travelMax = new Array(racer.dense.length).fill(null)
  racer.lapEnds = []
  if (!route) return
  const lapLength = route.length
  const wrapToHalfLap = meters => (route.loop ? meters - lapLength * Math.round(meters / lapLength) : meters)
  let travel = null, previousStation = null, furthest = -Infinity
  racer.dense.forEach((point, j) => {
    if (!point) { racer.travelMax[j] = travel == null ? null : furthest; return }
    const spot = locateOnRoute(route, point.x, point.z, point.y) ?? locateOnRoute(route, point.x, point.z, null)
    // far off the road (cutting across the infield) the nearest stretch of road flips about: travel waits there
    const farOffRoad = Math.abs(spot.across) - spot.halfWidth > OFF_ROAD_HOLD_METERS
    if (farOffRoad && travel != null) { racer.travel[j] = travel; racer.travelMax[j] = furthest; return }
    const fromLine = lab.finish ? spot.station - lab.finish.station : spot.station
    travel = travel == null
      ? wrapToHalfLap(fromLine * lab.travelDirection)
      : travel + wrapToHalfLap((spot.station - previousStation) * lab.travelDirection)
    previousStation = spot.station
    furthest = Math.max(furthest, travel)
    racer.travel[j] = travel
    racer.travelMax[j] = furthest
  })
  if (!route.loop || !lab.finish) return
  for (let lap = 1; lap * lapLength <= furthest; lap++) racer.lapEnds.push(timeAtTravel(lab, racer, lap * lapLength))
  racer.finishedAt = lab.lapCount ? racer.lapEnds[lab.lapCount - 1] ?? null : null
}

// the race clock at dense point j (may be fractional): SUB points per sample
export function denseTime(lab, j) {
  const { T } = lab.race
  const sample = Math.min(Math.floor(j / SUB), T.length - 1), within = j / SUB - sample
  return T[sample] + within * ((T[sample + 1] ?? T[sample]) - T[sample])
}
// the (fractional) dense point at race clock t
export function denseIndexAt(lab, t) {
  const { T } = lab.race
  let sample = T.findIndex(time => time > t) - 1
  if (sample === -2) sample = T.length - 1   // past the end
  if (sample < 0) return 0
  const step = (T[sample + 1] ?? T[sample]) - T[sample]
  return (sample + (step ? clamp((t - T[sample]) / step, 0, 1) : 0)) * SUB
}

export function travelAt(lab, racer, t) {
  const index = denseIndexAt(lab, t), j = Math.floor(index)
  const here = racer.travel[j], next = racer.travel[j + 1]
  if (here == null) return racer.travelMax[j]
  return next == null ? here : lerp(here, next, index - j)
}

// when the racer first got `meters` of travel: null if they never did
function timeAtTravel(lab, racer, meters) {
  const reached = racer.travelMax
  let low = 0, high = reached.length - 1
  if (reached[high] == null || reached[high] < meters) return null
  while (low < high) {   // first point at or past `meters`
    const middle = (low + high) >> 1
    if (reached[middle] != null && reached[middle] >= meters) high = middle
    else low = middle + 1
  }
  const before = reached[low - 1]
  if (low === 0 || before == null) return denseTime(lab, low)
  const partWay = (meters - before) / (reached[low] - before || 1)
  return denseTime(lab, low - 1 + partWay)
}

export const lapAt = (lab, racer, t) => {
  const lap = 1 + racer.lapEnds.filter(end => end <= t).length
  return lab.lapCount ? Math.min(lap, lab.lapCount) : lap
}
export const hasFinished = (racer, t) => racer.finishedAt != null && t >= racer.finishedAt

// How far behind `leader` a racer is at t: { seconds, laps } -- seconds since the leader was where the racer is now,
// and whole laps down. Frozen at the finishing gap once the racer has finished.
export function gapTo(lab, racer, leader, t) {
  if (racer === leader) return { seconds: 0, laps: 0 }
  if (hasFinished(racer, t) && leader.finishedAt != null) return { seconds: racer.finishedAt - leader.finishedAt, laps: 0 }
  const travelled = travelAt(lab, racer, t), leaderTravelled = travelAt(lab, leader, t)
  if (travelled == null || leaderTravelled == null) return null
  const leaderWasHere = timeAtTravel(lab, leader, travelled)
  const lapLength = lab.primary?.loop ? lab.primary.length : Infinity
  return {
    seconds: leaderWasHere == null ? 0 : Math.max(0, t - leaderWasHere),
    laps: Math.max(0, Math.floor((leaderTravelled - travelled) / lapLength)),
  }
}

// ---------------------------------------------------------------- a car at a moment
// { x, y, z } on the ground, facing (unit x, z: the way the car points -- its movement, turned around in reverse
// gear), speedKmh, brakingKmhPerSecond (> 0 while slowing), gear, slip (worst wheel, 0..1), health (0..100 or null),
// position, lap, finished, onRoad, bank, resetAge (seconds since it was last put back, or null), bottomY, climb, angles. null when the car
// isn't in the race at t.
export function carState(lab, racer, t) {
  if (racer.quitAt != null && t >= racer.quitAt) return null
  const sample = at(lab.race, racer, t)
  if (!hasPos(sample)) return null
  const ground = groundAt(lab, sample)
  const before = at(lab.race, racer, Math.max(0, t - HEADING_WINDOW_SECONDS))
  const after = at(lab.race, racer, Math.min(lab.end, t + HEADING_WINDOW_SECONDS))
  let moving = { x: after.x - before.x, z: after.z - before.z }
  const moved = Math.hypot(moving.x, moving.z)
  if (moved >= MIN_HEADING_MOVE_METERS) {
    moving = { x: moving.x / moved, z: moving.z / moved }
  } else {
    const frame = ground.spot?.route.frames[ground.spot.frameIndex]
    const roadDirection = ground.spot?.route === lab.primary ? lab.travelDirection : 1
    moving = frame ? { x: frame.forward.x * roadDirection, z: frame.forward.z * roadDirection } : { x: 1, z: 0 }
  }
  const reversing = sample.gear < 0 && moved >= MIN_HEADING_MOVE_METERS
  const speedBefore = at(lab.race, racer, Math.max(0, t - BRAKE_WINDOW_SECONDS))?.speed_kmh ?? sample.speed_kmh
  const speedAfter = at(lab.race, racer, Math.min(lab.end, t + BRAKE_WINDOW_SECONDS))?.speed_kmh ?? sample.speed_kmh
  const lastReset = racer.stepReset.findLast(reset => reset && reset.t <= t)
  return {
    racer, x: ground.x, y: ground.y, z: ground.z, bank: ground.bank, onRoad: ground.onRoad,
    facing: reversing ? { x: -moving.x, z: -moving.z } : moving,
    moving, reversing,
    speedKmh: sample.speed_kmh ?? 0,
    brakingKmhPerSecond: (speedBefore - speedAfter) / (2 * BRAKE_WINDOW_SECONDS),
    gear: sample.gear,
    slip: sample.slip ? Math.max(...sample.slip.map(Math.abs)) : 0,
    health: sample.health ?? null,
    position: sample.position,
    lap: lapAt(lab, racer, t),
    finished: hasFinished(racer, t),
    resetAge: lastReset ? t - lastReset.t : null,
    // the car's own underside height and its path's climb per meter: where it really is, off the ground over a jump
    bottomY: bottomYAt(lab, racer, t, sample, ground.y),
    climb: moved >= MIN_HEADING_MOVE_METERS ? (bottomYAt(lab, racer, t + HEADING_WINDOW_SECONDS, after) - bottomYAt(lab, racer, t - HEADING_WINDOW_SECONDS, before)) / moved : 0,
    // the car's own orientation as recorded (degrees, see raceReplay.js), or null on replays from before it was
    angles: sample.yaw == null ? null : { pitch: sample.pitch, roll: sample.roll, yaw: sample.yaw },
  }
}

// A car's underside height at t, `sample` being at(t)'s. Between two samples on the ground it's the replay's own
// curve; where either is in the air the curve would cut across the jump's landing (or take-off), half a second unseen,
// so the car follows gravity from the flying sample instead and meets the ground under it where it lands.
function bottomYAt(lab, racer, t, sample, groundY = groundAt(lab, sample).y) {
  const curveBottom = sample.y - lab.rideHeight
  const { T } = lab.race
  const after = T.findIndex(time => time > t), before = after - 1
  if (before < 0 || !racer.joined[before]) return curveBottom   // outside the recording, or across a reset or gap
  const startsInAir = racer.inAir[before], endsInAir = racer.inAir[after]
  if (!startsInAir && !endsInAir) return curveBottom
  const fraction = (t - T[before]) / (T[after] - T[before])
  if (startsInAir && endsInAir) return lerp(flightBottom(lab, racer, before, t), flightBottom(lab, racer, after, t), fraction)
  // one end on the ground: the flight's arc, down to the ground, eased so it's down by the time that end says it is
  const flying = startsInAir ? before : after, landed = startsInAir ? after : before
  const stillAbove = Math.max(0, flightBottom(lab, racer, flying, T[landed]) - (racer.rows[landed].y - lab.rideHeight))
  const towardLanded = startsInAir ? fraction : 1 - fraction
  return Math.max(groundY, flightBottom(lab, racer, flying, t) - stillAbove * towardLanded)
}

// the underside height at t of a car flying through sample i, under gravity alone
function flightBottom(lab, racer, i, t) {
  const since = t - lab.race.T[i]
  return racer.rows[i].y - lab.rideHeight + verticalSpeed(lab, racer, i) * since - GRAVITY / 2 * since * since
}

// A car's vertical speed (m/s, up +) at sample i: the recorded one, else the one whose gravity arc runs from sample i
// to its neighbor in the air (both neighbors', averaged, when both are; either, when neither is).
function verticalSpeed(lab, racer, i) {
  const row = racer.rows[i]
  if (row.vy != null) return row.vy
  const { T } = lab.race
  const fromPrevious = racer.joined[i - 1] ? (row.y - racer.rows[i - 1].y) / (T[i] - T[i - 1]) - GRAVITY * (T[i] - T[i - 1]) / 2 : null
  const fromNext = racer.joined[i] ? (racer.rows[i + 1].y - row.y) / (T[i + 1] - T[i]) + GRAVITY * (T[i + 1] - T[i]) / 2 : null
  const flying = [racer.inAir[i - 1] && fromPrevious, racer.inAir[i + 1] && fromNext].filter(speed => speed != null && speed !== false)
  const estimates = flying.length ? flying : [fromPrevious, fromNext].filter(speed => speed != null)
  return estimates.length ? estimates.reduce((sum, speed) => sum + speed, 0) / estimates.length : 0
}

export const metersPerSecond = kmh => kmh * METERS_PER_KM / SECONDS_PER_HOUR

// ---------------------------------------------------------------- events
// Everything that happened, sorted by time: { t, type, racer, where: { x, y, z } on the ground, ... }
//   overtake  position: the place taken, passed: the racers passed (the game's own positions, compared sample to sample)
//   hit       loss: health points lost since the sample before
//   reset     from, to: where the car was taken from and put back (on the ground)
//   lap       lap: the lap just finished, seconds: its time, fastest: the race's fastest so far
//   finish    position: the place finished in
function findEvents(lab) {
  const { race, racers } = lab
  const events = []
  const add = (t, type, racer, more) => {
    const state = carState(lab, racer, t)
    if (state) events.push({ t, type, racer, where: { x: state.x, y: state.y, z: state.z }, ...more })
  }
  for (let i = 1; i < race.T.length; i++) {
    for (const racer of racers) {
      const was = racer.rows[i - 1], now = racer.rows[i]
      if (!was || !now) continue
      if (now.position < was.position) {
        const passed = racers.filter(other => {
          const otherWas = other.rows[i - 1], otherNow = other.rows[i]
          return otherWas && otherNow && otherWas.position < was.position && otherNow.position > now.position
        })
        if (passed.length) add(race.T[i], 'overtake', racer, { position: now.position, passed })
      }
      if (was.health != null && now.health != null && was.health - now.health >= HIT_MIN_HEALTH_LOSS) {
        add(race.T[i], 'hit', racer, { loss: was.health - now.health })
      }
    }
  }
  for (const racer of racers) {
    for (const reset of racer.stepReset) {
      if (!reset) continue
      events.push({ t: reset.t, type: 'reset', racer, from: groundAt(lab, reset.from), to: groundAt(lab, reset.to), where: groundAt(lab, reset.to) })
    }
  }
  // laps, in time order so "fastest so far" is right. A lap's time is the game's own (to the millisecond) when it
  // agrees with the lap counted on the line; a replay's lap list can miss one, and then the counted time stands.
  const laps = racers.flatMap(racer => racer.lapEnds.map((end, k) => {
    const counted = end - (racer.lapEnds[k - 1] ?? 0), timed = racer.laps[k] / 1000
    return { racer, t: end, lap: k + 1, seconds: Math.abs(timed - counted) <= LAP_TIME_MATCH_SECONDS ? timed : counted }
  })).sort((a, b) => a.t - b.t)
  let fastest = Infinity, finishers = 0
  for (const { racer, t, lap, seconds } of laps) {
    if (lab.lapCount && lap > lab.lapCount) continue   // driving on after the flag
    const isFastest = seconds < fastest
    fastest = Math.min(fastest, seconds)
    add(t, 'lap', racer, { lap, seconds, fastest: isFastest })
    if (lap === lab.lapCount) add(t, 'finish', racer, { position: ++finishers })
  }
  return events.sort((a, b) => a.t - b.t)
}
