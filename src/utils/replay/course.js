// The replay's course: a buildRace() race (raceReplay.js) laid on its track's road and land, for drawing the land, the
// road and the cars on them (land.js, scene.js). Pure functions, no DOM and no three.js, so
// `node tools/check-replay-course.mjs` can check them. Every track the game ships has its land extracted
// (tools/extract-track-terrain.py); a race without a road and land (a custom track) gets no course, and no track drawn.
//
// buildCourse(race) -> course, for a race with race.road and race.terrain:
//   race         the race
//   routes       the road as frames (lines across it) with a station (meters along) each; see buildRoute. The road is
//                laid on the land (roadOnLand)
//   terrain      race.terrain: the land around the road (raceReplay's terrainFromStored)
//   racers       race.racers, each with inAir[] (per sample, whether the car was off the ground)
//   rideHeight   how high a car's recorded point usually sits over the land
//   lowestY      the road's lowest height
//   primary      the route the start/finish line is on
//   finish       { station, left, right, center } the drawn line: the road's own cross-section at the finish, or null
// carState(course, racer, t) -> where a car is at time t.
// resetGhostSeconds(race, sizeOf) -> how long each reset leaves its car a ghost.
import { poseAt, hasPos, clamp, median, sampleAfter } from '../raceReplay.js'

export const SURFACE_STEP_METERS = 1      // the road is drawn from points at most this far apart, so its jumps show
const ROAD_SAMPLE_FRACTION = 0.25 // the road's height is measured this far in from each edge (of the way across)
const ROAD_SMOOTHING_METERS = 2   // and averaged over this far either way along it: about one land grid cell, so the
                                   // grid's kinks go but a jump's lip (1 m up in 4) stays
const CLOSE_LOOP_GAP_METERS = 25  // a route whose ends are this close is a circuit (Torsdalen's ends are 3 m apart)
const GRAVITY = 9.81               // m/s², pulling a flying car down between samples
const AIRBORNE_LIFT_METERS = 0.75  // a sample this far over the land under it (past the ride height) is in the air

export const lerp = (a, b, f) => a + (b - a) * f
export const lerpPoint = (p, q, f) => ({ x: lerp(p.x, q.x, f), y: lerp(p.y, q.y, f), z: lerp(p.z, q.z, f) })
const flatDistance = (p, q) => Math.hypot(q.x - p.x, q.z - p.z)
const centerOf = line => lerpPoint(line.left, line.right, 0.5)

// ---------------------------------------------------------------- the road as frames
// One route's lines across the road as frames: { center, left, right, across (unit, left -> right), forward (unit,
// toward the next frame), halfWidth, station (meters along from the first frame) }.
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
      center, left: line.left, right: line.right, station, halfWidth: width / 2,
      across: { x: (line.right.x - line.left.x) / width, z: (line.right.z - line.left.z) / width },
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

// Where (x, z) is along a route: the nearest frame, then exactly between it and its neighbor. -> { route, station,
// distance (from the nearest frame's middle) }
function locateOnRoute(route, x, z) {
  let nearest = 0, nearestSquared = Infinity
  route.frames.forEach((frame, k) => {
    const squared = (x - frame.center.x) ** 2 + (z - frame.center.z) ** 2
    if (squared < nearestSquared) { nearestSquared = squared; nearest = k }
  })
  const frame = route.frames[nearest]
  const along = (x - frame.center.x) * frame.forward.x + (z - frame.center.z) * frame.forward.z
  return { route, station: frame.station + along, distance: Math.sqrt(nearestSquared) }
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

// ---------------------------------------------------------------- the course
// The road laid on the land: the land is where the road really is (the route's own heights are the game's AI route's,
// flat on 39 of 129 layouts). These frames only say roughly how high the road is (its lowest point places the scene):
// each edge's height is the land's under it, averaged over ROAD_SMOOTHING_METERS either way along the road. The road's
// surface itself, drawn and driven on, is the land at every point (onSurface, roadRows), jumps and all.
// shortcut: the land is the topmost ground, so where a road passes under a bridge it is laid over the bridge; keep the
// route's own heights there if a layout with a crossing (figure 8s) needs it.
function roadOnLand(road, terrain) {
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

export function buildCourse(race) {
  const { terrain } = race
  const routes = roadOnLand(race.road, terrain).routes.map(buildRoute)
  const course = { race, routes, terrain, racers: race.racers }
  placeFinish(course)
  course.lowestY = Math.min(...routes.flatMap(route => route.frames.flatMap(frame => [frame.left.y, frame.right.y])))

  // the cars' usual height over the land under them is their ride height (the game's car point sits ~0.3-0.4 m up),
  // measured at the recorded samples: the curve's points between them add nothing to a median but sorting time
  const landBelow = point => point.y - terrain.heightAt(point.x, point.z)
  course.rideHeight = median(course.racers.flatMap(racer => racer.rows.filter(hasPos).map(landBelow)))
  for (const racer of course.racers) {
    racer.inAir = racer.rows.map(row => hasPos(row) && landBelow(row) - course.rideHeight > AIRBORNE_LIFT_METERS)
  }
  return course
}

// A point on the road (from roadPoint, or between a frame's edges) on the land, the road's own surface.
export const onSurface = (course, point) => ({ ...point, y: course.terrain.heightAt(point.x, point.z) })

// A route's lines across the road, for drawing it: { left, right, station } at each frame (back to the first on a
// loop), and more between them, at most SURFACE_STEP_METERS apart, so the land's jumps and ruts show.
export function roadRows(course, route) {
  const frames = route.loop ? [...route.frames, route.frames[0]] : route.frames
  return frames.flatMap((frame, k) => {
    const station = k === route.frames.length ? route.length : frame.station
    if (k === 0) return [{ left: frame.left, right: frame.right, station }]
    const before = frames[k - 1], beforeStation = before.station
    const steps = Math.max(1, Math.ceil(flatDistance(before.center, frame.center) / SURFACE_STEP_METERS))
    return Array.from({ length: steps }, (_, s) => {
      const fraction = (s + 1) / steps
      return { left: lerpPoint(before.left, frame.left, fraction), right: lerpPoint(before.right, frame.right, fraction), station: lerp(beforeStation, station, fraction) }
    })
  })
}

// The start/finish line: the game's gate says where along the road it is (on the route nearest it); the line drawn is
// the road's own cross-section there.
function placeFinish(course) {
  const gate = course.race.road.finish
  course.primary = course.routes[0] ?? null
  course.finish = null
  if (!gate || !course.primary) return
  const gateCenter = lerpPoint(gate.left, gate.right, 0.5)
  const spot = course.routes
    .map(route => locateOnRoute(route, gateCenter.x, gateCenter.z))
    .reduce((best, here) => (here.distance < best.distance ? here : best))
  course.primary = spot.route
  course.finish = {
    station: spot.station,
    left: roadPoint(spot.route, spot.station, -1),
    right: roadPoint(spot.route, spot.station, 1),
    center: roadPoint(spot.route, spot.station, 0),
  }
}

// ---------------------------------------------------------------- a car at a moment
// { racer, x, y, z } on the land, reset (the last time it was put back, one of the
// race's resets, or null), resetAge (seconds since then, or null), bottomY, angles. null when
// the car isn't in the race at t.
export function carState(course, racer, t) {
  if (racer.quitAt != null && t >= racer.quitAt) return null
  const pose = poseAt(course.race, racer, t)
  if (!hasPos(pose)) return null
  const groundY = course.terrain.heightAt(pose.x, pose.z)
  const lastReset = racer.stepReset.findLast(reset => reset && reset.t <= t)
  return {
    racer, x: pose.x, y: groundY, z: pose.z,
    reset: lastReset ?? null,
    resetAge: lastReset ? t - lastReset.t : null,
    // the car's own underside height: where it really is, off the ground over a jump
    bottomY: bottomYAt(course, racer, t, pose, groundY),
    // the car's own orientation as recorded (degrees, see raceReplay.js); null on replays from before it was (format
    // 5), or where a sample lacks one: no car is drawn without it
    angles: pose.pitch == null || pose.roll == null || pose.yaw == null ? null : { pitch: pose.pitch, roll: pose.roll, yaw: pose.yaw },
  }
}

// A car's underside height at t, `pose` being poseAt(t)'s. Between two samples on the ground it's the replay's own
// curve; where either is in the air the curve would cut across the jump's landing (or take-off), unseen between
// samples, so the car follows gravity from the flying sample instead and meets the ground under it where it lands.
function bottomYAt(course, racer, t, pose, groundY) {
  const curveBottom = pose.y - course.rideHeight
  const { T } = course.race
  const after = sampleAfter(T, t), before = after - 1
  if (before < 0 || !racer.joined[before]) return curveBottom   // outside the recording, or across a reset or gap
  const startsInAir = racer.inAir[before], endsInAir = racer.inAir[after]
  if (!startsInAir && !endsInAir) return curveBottom
  const fraction = (t - T[before]) / (T[after] - T[before])
  if (startsInAir && endsInAir) return lerp(flightBottom(course, racer, before, t), flightBottom(course, racer, after, t), fraction)
  // one end on the ground: the flight's arc, down to the ground, eased so it's down by the time that end says it is
  const flying = startsInAir ? before : after, landed = startsInAir ? after : before
  const stillAbove = Math.max(0, flightBottom(course, racer, flying, T[landed]) - (racer.rows[landed].y - course.rideHeight))
  const towardLanded = startsInAir ? fraction : 1 - fraction
  return Math.max(groundY, flightBottom(course, racer, flying, t) - stillAbove * towardLanded)
}

// the underside height at t of a car flying through sample i, under gravity alone, from its recorded vertical speed
// (format 5 on; none before, whose cars aren't drawn)
function flightBottom(course, racer, i, t) {
  const since = t - course.race.T[i]
  return racer.rows[i].y - course.rideHeight + (racer.rows[i].vy ?? 0) * since - GRAVITY / 2 * since * since
}

// ---------------------------------------------------------------- ghosts
const RESET_GHOST_SECONDS = 3       // the game ghosts a car for at least this long after putting it back
const GHOST_CHECK_SECONDS = 0.1     // past that, how often it's checked for being clear of the others
const ONE_ABOVE_METERS = 1.5        // cars this far apart in height aren't in each other

// How long each reset leaves its car a ghost: the game's few seconds, and on for as long as it's still inside another
// car then (they were driven into each other as ghosts, and the recording has them pass through).
// sizeOf(racer): its car's { length, width }, meters. -> Map: reset -> seconds
export function resetGhostSeconds(race, sizeOf) {
  const seconds = new Map()
  for (const racer of race.racers) {
    for (const reset of racer.stepReset.filter(Boolean)) {
      let until = reset.t + RESET_GHOST_SECONDS
      while (until < race.end && insideAnother(race, racer, until, sizeOf)) until += GHOST_CHECK_SECONDS
      seconds.set(reset, until - reset.t)
    }
  }
  return seconds
}
function insideAnother(race, racer, t, sizeOf) {
  const outlineAt = other => {
    const pose = other.quitAt != null && t >= other.quitAt ? null : poseAt(race, other, t)
    return hasPos(pose) && pose.yaw != null ? { ...pose, ...sizeOf(other) } : null
  }
  const own = outlineAt(racer)
  return !!own && race.racers.some(other => {
    const theirs = other === racer ? null : outlineAt(other)
    return theirs && Math.abs(theirs.y - own.y) < ONE_ABOVE_METERS && overlapDepth(own, theirs) > 0
  })
}
// How far two cars, rectangles seen from above, are into each other: along whichever car's length or width they
// overlap least (below 0: apart that way, so not touching at all).
function overlapDepth(p, q) {
  const sides = [p, q].flatMap(({ yaw }) => {
    const angle = yaw * Math.PI / 180
    return [{ x: Math.sin(angle), z: Math.cos(angle) }, { x: Math.cos(angle), z: -Math.sin(angle) }]   // forward, right
  })
  const [pForward, pRight, qForward, qRight] = sides
  const dot = (a, b) => Math.abs(a.x * b.x + a.z * b.z)
  const reach = (car, forward, right, side) => car.length / 2 * dot(forward, side) + car.width / 2 * dot(right, side)
  const between = { x: q.x - p.x, z: q.z - p.z }
  return Math.min(...sides.map(side => reach(p, pForward, pRight, side) + reach(q, qForward, qRight, side) - dot(between, side)))
}
