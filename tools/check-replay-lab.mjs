// Self-check of the replay lab's derived data (src/utils/replayLab/labData.js) against real races.
//   node tools/check-replay-lab.mjs <folder with row-<raceId>.json and replay-<raceId>.json>
// row-*.json: the race row as the REST API returns it ([{ lap_count, results_roster, variation: { route, ... } }]);
// replay-*.json: its stored replay file. The variation's land, when tools/track-terrain/ has it (see
// tools/extract-track-terrain.py), is checked against where the cars drove.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { buildRace, fromStored, roadFromRoute, terrainFromStored, median } from '../src/utils/raceReplay.js'
import { buildLab, carState, gapTo, roadPoint, surfaceY } from '../src/utils/replayLab/labData.js'

const MAX_CAR_OVER_ROAD_METERS = 0.01   // a car on the road sits on its surface
const MAX_LAP_TIME_DRIFT_SECONDS = 0.5  // a lap counted on the line vs the game's time for it
const MAX_MISMATCHED_LAPS = 0.05        // share of laps allowed to differ by more (a file's lap list can miss a lap)
const RIDE_OVER_LAND_METERS = [0, 1]    // a car's usual height over the land (its reference point is ~0.3-0.4 m up)
const MOST_OVER_LAND_METERS = 2.5       // and 95% of its moments within this of the land (jumps, bumps, the grid's coarseness)
const TERRAIN_FOLDER = path.join(path.dirname(new URL(import.meta.url).pathname), 'track-terrain')
const slug = name => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')   // as the extractors'

const folder = process.argv[2]
assert(folder, 'usage: node tools/check-replay-lab.mjs <data folder>')
for (const name of fs.readdirSync(folder).filter(file => file.startsWith('row-'))) {
  const row = JSON.parse(fs.readFileSync(path.join(folder, name)))[0]
  const file = JSON.parse(fs.readFileSync(path.join(folder, name.replace('row-', 'replay-'))))
  const title = `${row.variation.track.name} / ${row.variation.name}`
  const terrainFile = path.join(TERRAIN_FOLDER, `${slug(row.variation.track.name)}--${slug(row.variation.name)}.json`)
  const terrain = fs.existsSync(terrainFile) ? terrainFromStored(JSON.parse(fs.readFileSync(terrainFile)).terrain) : null
  const race = buildRace({ ...fromStored(file, row), road: roadFromRoute(row.variation.route), terrain })
  const lab = buildLab(race, row.lap_count)

  // the cars drove on the land: a little over it, nearly all the time
  let landNote = 'no land'
  if (terrain) {
    const overLand = lab.racers.flatMap(racer => racer.dense.filter(Boolean).map(point => point.y - terrain.heightAt(point.x, point.z)))
    const usual = median(overLand), most = median(overLand.map(Math.abs).sort((a, b) => a - b).slice(Math.floor(overLand.length * 0.9)))
    assert(usual >= RIDE_OVER_LAND_METERS[0] && usual <= RIDE_OVER_LAND_METERS[1], `${title}: cars ride ${usual.toFixed(2)} m over the land`)
    assert(most <= MOST_OVER_LAND_METERS, `${title}: cars are ${most.toFixed(2)} m off the land at the 95th percentile`)
    landNote = `cars ${usual.toFixed(2)} m over the land (95%: ${most.toFixed(2)} m)`
  }

  // the drawn finish line is the road's cross-section, and travel is 0 on it
  assert(lab.finish && lab.primary.loop, `${title}: a circuit with a finish line`)
  const onLine = roadPoint(lab.primary, lab.finish.station, 0)
  assert(Math.hypot(onLine.x - lab.finish.center.x, onLine.z - lab.finish.center.z) < 1e-6)

  let drift = 0, laps = 0, mismatched = 0, statesChecked = 0
  for (const racer of lab.racers) {
    // laps counted on the drawn line agree with the laps the game timed
    assert(racer.lapEnds.length >= racer.laps.length, `${title}: ${racer.name} counted ${racer.lapEnds.length} laps, game timed ${racer.laps.length}`)
    racer.laps.forEach((lapMs, k) => {
      const counted = racer.lapEnds[k] - (racer.lapEnds[k - 1] ?? 0), difference = Math.abs(counted - lapMs / 1000)
      laps++
      if (difference > MAX_LAP_TIME_DRIFT_SECONDS) mismatched++   // the file's lap list missed a lap (seen in version 1)
      else drift = Math.max(drift, difference)
    })
    // and never more than the race has (plus the lap a finisher drives on into)
    assert(racer.lapEnds.length <= row.lap_count + 1, `${title}: ${racer.name} counted ${racer.lapEnds.length} laps of ${row.lap_count}`)
    for (let t = 0; t <= lab.end; t += 7.3) {
      const state = carState(lab, racer, t)
      if (!state) continue
      statesChecked++
      assert(state.angles == null || Object.values(state.angles).every(Number.isFinite), 'recorded angles are numbers')
      const spot = lab.locate(state.x, state.z, state.y)
      if (spot && Math.abs(spot.across) <= spot.halfWidth) {   // on the road
        const surface = surfaceY(lab, spot, state.x, state.z)
        assert(Math.abs(state.y - surface) <= MAX_CAR_OVER_ROAD_METERS, `${title}: ${racer.name} floats ${state.y - surface} m at ${t}`)
      }
      const gap = gapTo(lab, racer, lab.racers[0], t)
      assert(gap == null || gap.seconds >= 0)
    }
  }
  assert(mismatched <= laps * MAX_MISMATCHED_LAPS, `${title}: ${mismatched} of ${laps} counted laps don't match the game's lap times`)
  assert(lab.events.every((event, k) => k === 0 || event.t >= lab.events[k - 1].t), 'events are in time order')
  const count = type => lab.events.filter(event => event.type === type).length
  console.log(`ok  ${title}: ${lab.racers.length} racers, lap ${lab.primary.length.toFixed(0)} m, ride height ${lab.rideHeight.toFixed(2)} m, ` +
    `${laps} timed laps within ${drift.toFixed(2)} s, ${statesChecked} states; events: ${count('overtake')} overtakes, ${count('hit')} hits, ` +
    `${count('reset')} resets, ${count('lap')} laps, ${count('finish')} finishes; ${landNote}`)
}
