// Self-check of the replay's course (src/utils/replay/course.js) against real races.
//   node tools/check-replay-course.mjs <folder with row-<raceId>.json and replay-<raceId>.json>
// row-*.json: the race row as the REST API returns it ([{ results_roster, variation: { route, ... } }]);
// replay-*.json: its stored replay file. The variation's land comes from tools/track-terrain/ (see
// tools/extract-track-terrain.py); a race whose track has none there is skipped, as the replay draws no course for it.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { buildRace, fromStored, roadFromRoute, terrainFromStored, median } from '../src/utils/raceReplay.js'
import { buildCourse, carState, roadPoint } from '../src/utils/replay/course.js'

const RIDE_OVER_LAND_METERS = [0, 1]    // a car's usual height over the land (its reference point is ~0.3-0.4 m up)
const MOST_OVER_LAND_METERS = 2.5       // and 95% of its moments within this of the land (jumps, bumps, the grid's coarseness)
const STATE_EVERY_SECONDS = 7.3         // how often a car's state is checked through the race
const TERRAIN_FOLDER = path.join(path.dirname(new URL(import.meta.url).pathname), 'track-terrain')
const slug = name => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')   // as the extractors'

const folder = process.argv[2]
assert(folder, 'usage: node tools/check-replay-course.mjs <data folder>')
for (const name of fs.readdirSync(folder).filter(file => file.startsWith('row-'))) {
  const row = JSON.parse(fs.readFileSync(path.join(folder, name)))[0]
  const file = JSON.parse(fs.readFileSync(path.join(folder, name.replace('row-', 'replay-'))))
  const title = `${row.variation.track.name} / ${row.variation.name}`
  const terrainFile = path.join(TERRAIN_FOLDER, `${slug(row.variation.track.name)}--${slug(row.variation.name)}.json`)
  const terrain = fs.existsSync(terrainFile) ? terrainFromStored(JSON.parse(fs.readFileSync(terrainFile)).terrain) : null
  const road = roadFromRoute(row.variation.route)
  if (!terrain || !road) { console.log(`--  ${title}: no ${terrain ? 'route' : 'land'}, no course`); continue }
  const race = buildRace({ ...fromStored(file, row), road, terrain })
  const course = buildCourse(race)

  // the cars drove on the land: a little over it, nearly all the time
  const overLand = course.racers.flatMap(racer => racer.dense.filter(Boolean).map(point => point.y - terrain.heightAt(point.x, point.z)))
  const usual = median(overLand), most = median(overLand.map(Math.abs).sort((a, b) => a - b).slice(Math.floor(overLand.length * 0.9)))
  assert(usual >= RIDE_OVER_LAND_METERS[0] && usual <= RIDE_OVER_LAND_METERS[1], `${title}: cars ride ${usual.toFixed(2)} m over the land`)
  assert(most <= MOST_OVER_LAND_METERS, `${title}: cars are ${most.toFixed(2)} m off the land at the 95th percentile`)

  // the drawn finish line is the road's cross-section
  if (course.finish) {
    const onLine = roadPoint(course.primary, course.finish.station, 0)
    assert(Math.hypot(onLine.x - course.finish.center.x, onLine.z - course.finish.center.z) < 1e-6)
  }

  // a car sits on the land, never under it, and its recorded angles, when it has them, are numbers
  let statesChecked = 0
  for (const racer of course.racers) {
    for (let t = 0; t <= race.end; t += STATE_EVERY_SECONDS) {
      const state = carState(course, racer, t)
      if (!state) continue
      statesChecked++
      assert(state.angles == null || Object.values(state.angles).every(Number.isFinite), 'recorded angles are numbers')
      assert(state.y === terrain.heightAt(state.x, state.z), `${title}: ${racer.name} isn't on the land at ${t}`)
    }
  }
  console.log(`ok  ${title}: ${course.racers.length} racers, ${course.routes.length} route(s), ride height ${course.rideHeight.toFixed(2)} m, ` +
    `${statesChecked} states; cars ${usual.toFixed(2)} m over the land (95%: ${most.toFixed(2)} m)`)
}
