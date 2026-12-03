// Race replay data: turns a telemetry collector file into per-racer time series, and answers "where was this
// racer, and how were they doing, at time t". Pure functions, no DOM; RaceReplayPage renders, replayMap draws.
//
// File: { track, samples: [{ t, racers: [{ slot, name, car, lap, position, lap_time_ms, last_lap_ms,
//         x, y, z, speed_kmh, gear, slip: [FL, FR, RL, RR], health?, damage? }] }] }, one sample a second.
//         health: 0-100; damage: per sector 0 intact .. 1+ destroyed (see fromStored); both from stored v2 only.

export const SUB = 6   // curve points per recorded second

// ---------------------------------------------------------------- formatting
export const fmtT = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`
export const fmtT2 = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`   // hundredths
export const fmtMs = ms => (ms == null || ms <= 0 ? '—' : fmtT(ms / 1000))
export const gearTxt = g => (g == null ? '—' : g === 0 ? 'N' : g < 0 ? 'R' : String(g))
export const carTxt = c => (c ? c.replace(/_(ai_)?\d+$/, '').replace(/^\d+_/, '').replace(/_/g, ' ') : '')
export const maxSlip = sample => (sample.slip ? Math.max(...sample.slip.map(Math.abs)) : null)
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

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
  }
  for (const racer of racers) {
    racer.joined = racer.rows.slice(0, -1).map((_, i) => joinedStep(racer.rows, i, T))
    // a racer who quit (the results roster says so): gone from the race at the first sample after their last one with
    // a position -- when at() stops placing their car, so the map drops their lines with their dot
    const lastSeen = racer.rows.findLastIndex(hasPos)
    racer.quitAt = racer.quit ? T[lastSeen + 1] ?? T[lastSeen] ?? 0 : null
    racer.dense = spline(racer.rows, racer.joined)
    racer.laps = lapCrossings(race, racer).map(c => c.lapMs)
  }
  race.bounds = trackBounds(racers)
  return race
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

// A reset: the game puts a wrecked or stuck car back on the road, rolling slowly, usually behind where it was going.
// In the samples it's a step (sample i to i + 1) that covers more ground than the car's speed allows, coming out slow.
// From real races: normal steps go up to ~13-19 m past what their speeds allow (the readings jitter at speed); long
// resets go 15-217 m past it; every reset comes out at 6-33 km/h, and nearly all in 1st gear. A short one (the car put
// back just a few meters away) shows as a jump of 5+ m more than its average speed covers, backwards, without being in
// reverse: a car rolling forward can't go meters backwards by itself.
const RESET_MAX_KMH_AFTER = 35
const LONG_RESET_EXTRA_M = 15    // past the faster of the two speeds, for the whole step
const SHORT_RESET_EXTRA_M = 5    // past the average of the two speeds
const REVERSE_GEAR = -1
function isReset(rows, i, T) {
  const a = rows[i], b = rows[i + 1], seconds = T[i + 1] - T[i]
  const speedBefore = (a.speed_kmh ?? 0) / 3.6, speedAfter = (b.speed_kmh ?? 0) / 3.6   // m/s
  if ((b.speed_kmh ?? 0) > RESET_MAX_KMH_AFTER) return false
  const movedM = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)
  if (movedM - Math.max(speedBefore, speedAfter) * seconds > LONG_RESET_EXTRA_M) return true
  const inReverse = a.gear === REVERSE_GEAR || b.gear === REVERSE_GEAR
  return !inReverse &&
    movedM - ((speedBefore + speedAfter) / 2) * seconds > SHORT_RESET_EXTRA_M &&
    jumpedBackwards(rows, i)
}
// Did the step from sample i go against the car's last direction of travel at speed (the latest earlier step at over
// 20 km/h, within 15 samples)? Unknown counts as no.
function jumpedBackwards(rows, i) {
  const a = rows[i], b = rows[i + 1], jumpM = Math.hypot(b.x - a.x, b.z - a.z)
  for (let j = i - 1; j >= Math.max(0, i - 15); j--) {
    const p = rows[j], q = rows[j + 1]
    if (!hasPos(p) || !hasPos(q) || (p.speed_kmh ?? 0) <= 20) continue
    const travelM = Math.hypot(q.x - p.x, q.z - p.z)
    if (travelM < 1) continue
    const cosine = ((b.x - a.x) * (q.x - p.x) + (b.z - a.z) * (q.z - p.z)) / (jumpM * travelM)
    return cosine < -0.3   // more backwards than sideways
  }
  return false
}
// Does the car drive from sample i to the next? Not across a gap in the data, nor a reset: there the line breaks and
// the car jumps.
const joinedStep = (rows, i, T) => hasPos(rows[i]) && hasPos(rows[i + 1]) && !isReset(rows, i, T)

// the point f (0..1) of the way from sample i to i+1 (a joined step); the curve's outer points only from joined steps
function curvePos(rows, joined, i, f) {
  const b = rows[i], c = rows[i + 1]
  const a = joined[i - 1] ? rows[i - 1] : b, d = joined[i + 1] ? rows[i + 2] : c
  return { x: cr(a.x, b.x, c.x, d.x, f), y: cr(a.y, b.y, c.y, d.y, f), z: cr(a.z, b.z, c.z, d.z, f) }
}

// dense curve: index k*SUB is sample k; null between samples that aren't joined (a gap or a reset)
function spline(rows, joined) {
  const out = new Array((rows.length - 1) * SUB + 1).fill(null)
  rows.forEach((sample, i) => { if (hasPos(sample)) out[i * SUB] = { x: sample.x, y: sample.y, z: sample.z } })
  for (let i = 0; i + 1 < rows.length; i++) {
    if (!joined[i]) continue
    for (let s = 1; s < SUB; s++) out[i * SUB + s] = curvePos(rows, joined, i, s / SUB)
  }
  return out
}

// A racer at fractional time tt: position on the curve; speed, time into lap and slip linear between samples;
// gear and lap stepped (from the sample at or before tt, so a lap starts at the line, with its timer); race position
// stepped from the nearer sample, so a place change shows when it happened rather than up to a sample late.
export function at(race, racer, tt) {
  const { T } = race
  let i = T.findIndex(x => x > tt)
  if (i === -1) i = T.length
  const i0 = Math.max(0, i - 1), i1 = Math.min(T.length - 1, i)
  const a = racer.rows[i0], b = racer.rows[i1]
  if (!a) return b
  if (!b || i0 === i1) return a
  const f = (tt - T[i0]) / (T[i1] - T[i0] || 1)
  const lerp = k => a[k] + (b[k] - a[k]) * f
  // the lap timer resets at the line: past a reset, keep counting from a instead of blending down to b
  const lapTime = b.lap_time_ms >= a.lap_time_ms ? lerp('lap_time_ms') : a.lap_time_ms + (tt - T[i0]) * 1000
  // across a gap or a reset the car stays put, then jumps at the next sample
  const pos = i1 === i0 + 1 && racer.joined[i0] ? curvePos(racer.rows, racer.joined, i0, f) : { x: a.x, y: a.y, z: a.z }
  const slip = a.slip && b.slip ? a.slip.map((v, k) => v + (b.slip[k] - v) * f) : a.slip
  const position = (f < 0.5 ? a : b).position ?? a.position
  return { ...a, ...pos, position, speed_kmh: lerp('speed_kmh'), lap_time_ms: lapTime, slip }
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
export function fromStored(file, raceRow) {
  const version = file?.version
  if ((version !== 1 && version !== 2) || !Array.isArray(file.t_ms) || !Array.isArray(file.racers)) {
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
        health: racer.hp?.[k] ?? null, damage: racer.dmg?.[k]?.map(v => v / 100) ?? null,
      }]
    }),
  }))
  return { track: [raceRow.variation?.track?.name, raceRow.variation?.name], samples: frames }
}
