// The race replay's 3D track map, drawn by three.js (WebGL) on one canvas: when the race has its track's road and land,
// the land around it (replayLand.js: the land, the road and, in the cars scene, the cars themselves in place of the
// dots and lines), then the racers' lines on top. The lines go to the GPU once (again only when what's shown changes),
// so moving the camera just changes the view. What's small and changes every frame -- the cars' dots and their labels,
// the reset markers, the start/finish strip and its badges, the hover and chart rings -- is drawn on a 2D canvas laid
// over it, placed through the same camera. A track without road and land (a custom one) gets no track drawn.
//
// createReplayMap(canvas, { view, onHover, onTap, onDoubleTap, onLineJump }) -> { draw, zoomBy, setMode, reset, dispose }:
//   view()  -> what to draw, read fresh on every draw: { race, t, focus, compare, spotlight (a slot to magnify), traceMode, inactivePaths, allLaps, highlightAll, scaleMax,
//              hiddenLines, hiddenDots, labeled, hover, chartMarks: [{ ri, tt, color }], elevation, fmtSpeed (km/h -> text),
//              slipApprox (racer -> whether its slip is only an estimate), area: { cx, cy, w, h },
//              scene: 'cars' (3D cars on the land, no lines or dots) or 'path' (the lines and dots on it), dark,
//              playing (the replay is playing: the lines and reset markers can't be hovered, tapped or double-clicked
//              then; the dots still hover) }.
//              Because draw() reads it, wrapping draw() in a Vue watchEffect redraws whenever any of it changes.
//   onHover(hit, x, y) -> called with { ri, tt } (racer index, exact time) under the mouse, or null: a moment on a
//              line, or in the cars scene a car (at the replay's time).
//   onTap(hit, x, y) -> a touch tap (once it can't be the first half of a double-tap): the line moment under it, or null.
//   onDoubleTap(zone) -> a touch double-tap: on the map's 'left' or 'right' sixth (the skip zones), or else 'middle'.
//   onLineJump(hit) -> a mouse double-click on a line: its moment, { ri, tt }. (Desktop only for now: on touch, a
//              double-tap plays / pauses or skips.)
// Camera: an orbit about a target (drag rotates, shift- or right-drag pans, wheel / pinch zooms, two fingers pan);
// Up / Down tilt and + / - zoom when the map has focus (Left / Right are the page's 5 s skip).
// Colors come from the canvas's CSS custom properties (--s1, --ramp-lo, ...), so the page's tokens rule.
import * as THREE from 'three'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'
import { SUB, at, poseAt, lapAt, hasPos, maxSlip, fmtDrift, traceValue, gearTxt, carTxt, clamp, median, lapCrossings } from './raceReplay.js'
import { createReplayLand } from './replayLand.js'
import flagSvg from '../assets/icons/flag.svg?raw'

// Where the start/finish line is: the game's own (the track's route, race.road.finish) when it's known, as
// { c: center, dx, dz: unit direction of travel, half: half the line's length across the road }.
//
// Otherwise estimated from every racer's lap crossings: placed at the median crossing point (a mean gets dragged off
// the road by the odd stray crossing, e.g. a car mid-reset) and turned across the median direction of travel. Cars
// bunch on the racing line, though, so the median isn't mid-road: the line is then slid across and sized to the band
// every racer's drawn path covers there. null for a race with no completed laps (point to point).
const quantile = (sorted, f) => sorted[Math.round(f * (sorted.length - 1))]
export function finishLine(race) {
  const known = race.road?.finish
  if (known) {
    const { left, right, forward } = known
    const c = { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2, z: (left.z + right.z) / 2 }
    return { c, dx: forward.x, dz: forward.z, half: Math.hypot(right.x - left.x, right.z - left.z) / 2 }
  }
  return estimatedFinishLine(race)
}

// the estimate measures where cars drove, narrower than the road: widened by this to reach the road's edges
const ESTIMATE_REACH = 1.8
function estimatedFinishLine(race) {
  const hits = []
  for (const racer of race.racers) {
    for (const c of lapCrossings(race, racer)) {
      const p = at(race, racer, c.start), a = at(race, racer, c.start - 0.5), b = at(race, racer, c.start + 0.5)
      if (!hasPos(p) || !hasPos(a) || !hasPos(b)) continue
      const len = Math.hypot(b.x - a.x, b.z - a.z)
      if (len > 0.1) hits.push({ x: p.x, y: p.y, z: p.z, dx: (b.x - a.x) / len, dz: (b.z - a.z) / len })
    }
  }
  if (!hits.length) return null
  const c = { x: median(hits.map(h => h.x)), y: median(hits.map(h => h.y)), z: median(hits.map(h => h.z)) }
  let dx = median(hits.map(h => h.dx)), dz = median(hits.map(h => h.dz))
  const len = Math.hypot(dx, dz)
  if (!len) return null
  dx /= len; dz /= len
  // across-road offsets (meters) where each drawn path crosses the line, heading the same way at about the same
  // height (so another stretch of a track that passes nearby doesn't count), or failing that, of the crossings
  const across = (x, z) => (x - c.x) * -dz + (z - c.z) * dx, along = (x, z) => (x - c.x) * dx + (z - c.z) * dz
  let band = []
  for (const racer of race.racers) {
    for (let i = 0; i + 1 < racer.dense.length; i++) {
      const p = racer.dense[i], q = racer.dense[i + 1]
      if (!p || !q || Math.abs(p.y - c.y) > 6) continue
      const wp = along(p.x, p.z), wq = along(q.x, q.z)
      if (!(wp < 0 && wq >= 0)) continue   // forwards over the line (a backwards pass is a spin or a reset)
      const f = wp / (wp - wq), u = across(p.x + (q.x - p.x) * f, p.z + (q.z - p.z) * f)
      if (Math.abs(u) < 40) band.push(u)
    }
  }
  if (band.length < 5) band = hits.map(h => across(h.x, h.z))
  band.sort((a, b) => a - b)
  const lo = quantile(band, 0.02), hi = quantile(band, 0.98), mid = (lo + hi) / 2   // 2% trimmed, so one stray path can't stretch it
  c.x += -dz * mid; c.z += dx * mid
  const half = Math.max(4, (hi - lo) / 2 + 1)   // + 1 m: the lines are car centers, the road reaches past them
  return { c, dx, dz, half: half * ESTIMATE_REACH }
}

const DEG = 180 / Math.PI, RADIANS = Math.PI / 180
// a CSS color token ("#rrggbb", or "rgb(a)(...)") as [r, g, b, a], 0..255
function rgba(css) {
  if (css.startsWith('#')) return [1, 3, 5].map(i => parseInt(css.slice(i, i + 2), 16)).concat(255)
  const [r, g, b, a = 1] = css.match(/[\d.]+/g).map(Number)
  return [r, g, b, Math.round(a * 255)]
}

// The camera: an orbit about `target` (map space), FOV degrees high, `rotationX` degrees above the horizon and turned
// `rotationOrbit` degrees about the vertical, at the distance where a meter at the target is 2^zoom pixels.
const FOV = 35
const NEAR_METERS = 1, FAR_METERS = 30000
// where a perspective matrix (a column-major 4×4 array) keeps how far off the canvas's middle the view's center sits
const CENTER_SHIFT_Y = 9

// onError(err): the map can't run, e.g. the browser couldn't create a WebGL context (hardware acceleration off, GPU
// blocklisted, or Chrome's GPU process wedged); the map stops drawing after it.
export function createReplayMap(canvas, { view, onHover, onTap, onDoubleTap, onLineJump, onError }) {
  let failed = false, renderer = null, land = null
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: true })   // stencil: for carOutline
    renderer.setClearColor(0x000000, 0)   // see-through past the land's edge: the page's background shows
    land = createReplayLand(renderer, canvas)
  } catch (err) {
    console.error(err)
    failed = true
    onError?.(err)
  }
  // on touch screens, at most 1.5 device pixels per CSS pixel: a 3x phone screen would draw 4x the pixels for little
  // visible gain, and its GPU can't keep up; mouse-driven screens draw at up to 2
  const MAX_PIXEL_RATIO = matchMedia('(hover: none) and (pointer: coarse)').matches ? 1.5 : 2
  const camera = new THREE.PerspectiveCamera(FOV, 1, NEAR_METERS, FAR_METERS)
  const linesScene = new THREE.Scene()

  // the 2D layer over the map, for the dots, labels, reset markers, start/finish strip, badges and rings
  const over = document.createElement('canvas')
  over.setAttribute('aria-hidden', 'true')
  over.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
  canvas.after(over)
  const ctx = over.getContext('2d')
  // The page's color tokens, read once per theme: getComputedStyle every frame forces a style recalc right after Vue
  // has updated the page. The site's theme is a class on <html> (prefsStore), so a change of its classes clears them.
  const tokens = new Map()
  let tokensFor = null
  const token = name => {
    const theme = document.documentElement.className
    if (theme !== tokensFor) { tokens.clear(); tokensFor = theme }
    let value = tokens.get(name)
    if (value === undefined) tokens.set(name, value = getComputedStyle(canvas).getPropertyValue(name).trim())
    return value
  }
  let landShown = false   // the land is drawn this race (it has its road and land)
  const carsScene = v => landShown && v.scene === 'cars'

  let race = null, elevation = 1, finish = null, finishBadges = []   // badges: [[x, y]] on screen, for hover
  let dots = []    // [{ ri, x, y, rad }] the cars' dots on screen as last drawn, topmost last, for hover
  let marks = []   // [{ mark, x, y, rad }] the reset markers on screen as last drawn, topmost last, for hover
  let hoveredSlot = null   // the car whose dot is under the mouse: it grows like the roster's spotlit one
  let hoveredMark = null   // the reset marker under the mouse (markKey), grown the same way
  const markKey = m => `${m.ri}:${m.tt}:${m.landing}`
  let mode = 'free', viewState = null, baseZoom = 0, lastV = null
  let grayInputs = null, grayRuns = [], ringRuns = [], lapInputs = null, resetMarks = []   // see updateLines
  const sameInputs = (now, before) => before != null && now.every((input, k) => input === before[k])

  // world position: elevation exaggerated, z flipped (the game is left-handed: unflipped, the track renders mirrored)
  const pos = (x, y, z) => [x, y * elevation, -z]
  // map space -> overlay pixels, or null when behind the camera
  const scratch = new THREE.Vector3()
  function project([x, y, z]) {
    scratch.set(x, y, z).applyMatrix4(camera.matrixWorldInverse)
    if (scratch.z >= 0) return null
    scratch.applyMatrix4(camera.projectionMatrix)
    return [(scratch.x + 1) / 2 * canvas.clientWidth, (1 - scratch.y) / 2 * canvas.clientHeight]
  }
  const toScreen = (x, y, z) => project(pos(x, y, z))

  // ---------------------------------------------------------------- camera
  // zoom limits, from the whole track's view (baseZoom): out to 0.3x it, in to 40x
  const MIN_ZOOM = Math.log2(0.3), MAX_ZOOM = Math.log2(40)
  const clampZoom = zoom => clamp(zoom, baseZoom + MIN_ZOOM, baseZoom + MAX_ZOOM)
  const MIN_TILT = 3, MAX_TILT = 89                    // degrees above the horizon: never flat, never straight down
  const clampTilt = tilt => clamp(tilt, MIN_TILT, MAX_TILT)
  const CHASE_TILT = 17, CHASE_ZOOM = Math.log2(32)   // degrees above the road; nearly as close as it goes
  function homeView(v) {
    const b = v.race.bounds
    baseZoom = Math.log2(Math.min(v.area.w, v.area.h) / (2.15 * b.rad))
    return {
      target: pos(b.cx, b.cy, b.cz), rotationOrbit: 0, rotationX: mode === 'chase' ? CHASE_TILT : 57,
      zoom: baseZoom + (mode === 'chase' ? CHASE_ZOOM : 0),
    }
  }
  // follow / chase: center on the focus car; chase also turns to its direction of travel (over a 2 s window)
  function aim(vs) {
    const v = lastV, F = v && v.race.racers.find(r => r.slot === v.focus)
    if (mode === 'free' || !F) return vs
    const s = poseAt(v.race, F, v.t)
    if (!hasPos(s)) return vs
    vs = { ...vs, target: pos(s.x, s.y, s.z) }
    if (mode !== 'chase') return vs
    const a = poseAt(v.race, F, Math.max(0, v.t - 1)), b = poseAt(v.race, F, Math.min(v.race.end, v.t + 1))
    if (a && b && Math.hypot(b.x - a.x, b.z - a.z) > 0.5) vs.rotationOrbit = Math.atan2(b.x - a.x, b.z - a.z) * DEG
    return vs
  }
  // the view centers on the open area between the page's bars (side panels float, so they don't shift it); chase
  // sits the car lower, with the road ahead above it
  let padding = { top: 0, bottom: 0 }
  function setPadding(area) {
    padding = {
      top: area.cy - area.h / 2 + (mode === 'chase' ? area.h * 0.36 : 0),
      bottom: Math.max(0, canvas.clientHeight - (area.cy + area.h / 2)),
    }
  }
  const viewCenterY = () => canvas.clientHeight / 2 + (padding.top - padding.bottom) / 2
  const cameraTurn = vs => new THREE.Quaternion().setFromEuler(new THREE.Euler(-vs.rotationX * RADIANS, -vs.rotationOrbit * RADIANS, 0, 'YXZ'))

  // The camera placed for viewState and the canvas's size. viewCount goes up whenever that changed, for what's cached
  // on screen (onScreen).
  let viewCount = 0, placedFor = ''
  function placeCamera() {
    if (!viewState) return
    const width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight)
    const key = [...viewState.target, viewState.rotationX, viewState.rotationOrbit, viewState.zoom, width, height, padding.top, padding.bottom].join()
    if (key === placedFor) return
    placedFor = key
    viewCount++
    const distance = height / (2 * Math.tan(FOV / 2 * RADIANS) * 2 ** viewState.zoom)
    camera.quaternion.copy(cameraTurn(viewState))
    camera.position.set(0, 0, distance).applyQuaternion(camera.quaternion).add(new THREE.Vector3(...viewState.target))
    camera.updateMatrixWorld()
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    camera.projectionMatrix.elements[CENTER_SHIFT_Y] = (padding.top - padding.bottom) / height
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  }
  function setView(vs) {
    viewState = aim(vs)
    placeCamera()
  }
  // a change the viewer made: chase keeps its own heading, and a hover card belongs to the old view
  function changeView(vs) {
    setView({ ...vs, rotationOrbit: mode === 'chase' ? viewState.rotationOrbit : vs.rotationOrbit })
    if (view().hover) onHover(null)
    requestRender()
  }
  // vs moved so a point `dx`, `dy` pixels across the screen from it, at the target's distance, is where the target was
  function panned(vs, dx, dy) {
    const turn = cameraTurn(vs), metersPerPixel = 2 ** -vs.zoom
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(turn), up = new THREE.Vector3(0, 1, 0).applyQuaternion(turn)
    const target = new THREE.Vector3(...vs.target).addScaledVector(right, dx * metersPerPixel).addScaledVector(up, -dy * metersPerPixel)
    return { ...vs, target: target.toArray() }
  }
  // vs zoomed to `zoom` (clamped) about a screen point: what's under it, at the target's distance, stays under it
  function zoomedAt(vs, x, y, zoom) {
    zoom = clampZoom(zoom)
    const grow = 2 ** (zoom - vs.zoom)
    const dx = x - canvas.clientWidth / 2, dy = y - viewCenterY()
    return { ...panned(vs, dx * (1 - 1 / grow), dy * (1 - 1 / grow)), zoom }
  }
  function zoomBy(f) {
    if (viewState) changeView(zoomedAt(viewState, canvas.clientWidth / 2, viewCenterY(), viewState.zoom + Math.log2(f)))
  }

  // The racers' lines scale with zoom like the road does, so they don't swamp it zoomed out: the gray band around a path
  // is LINE_BAND_METERS across (narrower than the narrowest roads, ~10 m), at most its full LINE_BAND_PX up close and at
  // least MIN_LINE_SCALE of every width far out.
  const LINE_BAND_METERS = 4, LINE_BAND_PX = 14, MIN_LINE_SCALE = 0.25
  const lineScale = () => clamp(2 ** viewState.zoom * LINE_BAND_METERS / LINE_BAND_PX, MIN_LINE_SCALE, 1)
  const drawnWidth = layer => (layer.scaled ? Math.max(1, layer.width * lineScale()) : layer.width)

  // ---------------------------------------------------------------- input
  const DOUBLE_MS = 320, DOUBLE_MOVE = 40, TAP_MOVE = 10
  const SKIP_ZONE = 1 / 6   // each side's double-tap skip zone, as a fraction of the map's width (the page's flash matches)
  const BADGE_R = 12
  const PICK_PX = 8   // how near a line the pointer counts as on it
  const ROTATE_PER_WIDTH = 180, TILT_PER_HEIGHT = 180   // degrees for a drag across the whole canvas
  const WHEEL_SPEED = 0.01, WHEEL_LINE_PX = 40
  let lastTap = null, tapTimer = null

  // The moment under the pointer on a line: the closest spot on its run on screen, between points, not just at them.
  // The run has SUB points a second, so a spot `along` (0..1) of the way through segment k is (start + k + along) / SUB
  // samples in. Each run's points on screen, with their bounding box, are kept while the view stays the same, so a
  // mouse moving along a line doesn't project its whole path again at every step.
  let screenRuns = { count: -1, runs: new WeakMap() }
  function onScreen(run) {
    if (screenRuns.count !== viewCount) screenRuns = { count: viewCount, runs: new WeakMap() }
    let screen = screenRuns.runs.get(run)
    if (!screen) {
      const points = run.path.map(project), shown = points.filter(Boolean)
      const xs = shown.map(p => p[0]), ys = shown.map(p => p[1])
      screen = { points, left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }
      screenRuns.runs.set(run, screen)
    }
    return screen
  }
  function nearestOnRun(run, x, y, reach) {
    const { points, left, right, top, bottom } = onScreen(run)
    if (x < left - reach || x > right + reach || y < top - reach || y > bottom + reach) return null
    let best = null
    for (let k = 0; k + 1 < points.length; k++) {
      if (!points[k] || !points[k + 1]) continue
      const [ax, ay] = points[k], [bx, by] = points[k + 1]
      const dx = bx - ax, dy = by - ay, lengthSquared = dx * dx + dy * dy
      const along = lengthSquared ? clamp(((x - ax) * dx + (y - ay) * dy) / lengthSquared, 0, 1) : 0
      const distance = Math.hypot(ax + along * dx - x, ay + along * dy - y)
      if (distance <= reach && (!best || distance < best.distance)) best = { run, segment: k, along, distance }
    }
    return best
  }
  // the topmost pickable line within PICK_PX of its drawn edge at a point -> its moment, or null. None while the
  // replay plays, or in the cars scene.
  function lineHit(x, y) {
    const v = lastV
    if (!v?.race || v.playing || carsScene(v) || !viewState) return null
    for (const layer of [...lineLayers].reverse()) {
      if (!layer.pickable) continue
      const reach = drawnWidth(layer) / 2 + PICK_PX
      let best = null
      for (const part of layer.parts) {
        if (!part.visible) continue
        for (const run of part.runs) {
          const hit = nearestOnRun(run, x, y, reach)
          if (hit && (!best || hit.distance < best.distance)) best = hit
        }
      }
      if (!best) continue
      const T = v.race.T, samples = (best.run.start + best.segment + best.along) / SUB, i = Math.floor(samples)
      return { ri: best.run.ri, tt: T[i] + (samples - i) * ((T[i + 1] ?? T[i]) - T[i]) }
    }
    return null
  }
  // a car's dot under the pointer is that racer now; it sits over the markers and lines, so it wins over them
  // (while the replay plays only the dots count)
  function dotOrLine(x, y) {
    const dot = lastV && dots.findLast(d => Math.hypot(x - d.x, y - d.y) <= d.rad)
    const slot = dot ? lastV.race.racers[dot.ri].slot : null
    if (slot !== hoveredSlot) {
      hoveredSlot = slot
      drawOverlay()   // starts it growing (or shrinking back), paused or not
    }
    // a reset marker (over the lines, under the dots): that racer at the moment it marks
    const mark = !dot && !lastV?.playing ? marks.findLast(m => Math.hypot(x - m.x, y - m.y) <= m.rad)?.mark : null
    hoverMark(mark ? markKey(mark) : null)
    return dot ? { ri: dot.ri, tt: lastV.t } : mark ? { ri: mark.ri, tt: mark.tt } : lineHit(x, y)
  }
  function hoverMark(key) {
    if (key === hoveredMark) return
    hoveredMark = key
    if (!markFrame) stepMarks()   // draws the overlay: the hover ring isn't drawn over a marker
  }
  // markers growing toward MARK_HOVER_SCALE or back to 1 over SPOTLIGHT_MS, like the car dots (stepDotScales), a frame at a time
  const markGrowth = new Map()   // markKey -> the size it's drawn at now, 1 = normal (absent)
  let markFrame = 0, lastMarkStep = 0
  function stepMarks() {
    const now = performance.now()
    const elapsed = markFrame ? Math.min(now - lastMarkStep, MAX_FRAME_MS) : 0
    lastMarkStep = now
    const step = (elapsed / SPOTLIGHT_MS) * (MARK_HOVER_SCALE - 1)
    if (hoveredMark && !markGrowth.has(hoveredMark)) markGrowth.set(hoveredMark, 1)
    let moving = false
    for (const [key, size] of markGrowth) {
      const target = key === hoveredMark ? MARK_HOVER_SCALE : 1
      const next = size < target ? Math.min(target, size + step) : Math.max(target, size - step)
      if (next === 1 && key !== hoveredMark) markGrowth.delete(key)
      else markGrowth.set(key, next)
      if (next !== target) moving = true
    }
    drawOverlay()
    markFrame = moving ? requestAnimationFrame(stepMarks) : 0
  }

  // In the cars scene, at the replay's time: the car drawn at a screen point, else the nearest within CAR_PICK_PX of it (a
  // far car is small), or null.
  const CAR_PICK_PX = 22
  function carHit(x, y) {
    const v = lastV
    if (!v?.race || !carsScene(v)) return null
    const drawn = land.carAt(x, y)
    if (drawn != null) return { ri: drawn, tt: v.t }
    let best = null, bestDistance = CAR_PICK_PX
    v.race.racers.forEach((racer, ri) => {
      if (v.hiddenDots?.has(racer.slot)) return
      const sample = poseAt(v.race, racer, v.t), p = hasPos(sample) && toScreen(sample.x, sample.y, sample.z)
      const distance = p ? Math.hypot(p[0] - x, p[1] - y) : Infinity
      if (distance < bestDistance) { best = { ri, tt: v.t }; bestDistance = distance }
    })
    return best
  }
  const hitAt = (x, y) => (lastV && carsScene(lastV) ? carHit(x, y) : dotOrLine(x, y))

  function hover(x, y) {
    const onBadge = finishBadges.some(b => Math.hypot(x - b[0], y - b[1]) <= BADGE_R + 2)
    canvas.title = onBadge ? 'Start / finish line' : ''
    const hit = onBadge ? null : hitAt(x, y)
    if (hit || view().hover) onHover(hit, x, y)
  }

  // Drags: one pointer rotates (shift or the right button: pans); two fingers pinch-zoom and pan. A touch that hardly
  // moved is a tap. `drag` holds where it started: { view, x, y, pan, pinch: { spread } | null, moved, touch }.
  const pointers = new Map()   // pointerId -> [x, y] on the canvas
  let drag = null
  const pointOf = e => [e.offsetX, e.offsetY]
  const middleOf = () => {
    const [a, b] = pointers.values()
    return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, spread: Math.hypot(a[0] - b[0], a[1] - b[1]) }
  }
  function startDrag(e) {
    if (pointers.size === 2) {
      const middle = middleOf()
      drag = { view: viewState, x: middle.x, y: middle.y, pinch: { spread: Math.max(1, middle.spread) }, moved: true, touch: true }
    } else {
      const [x, y] = pointOf(e)
      drag = { view: viewState, x, y, pan: e.button === 2 || e.shiftKey, pinch: null, moved: false, touch: e.pointerType === 'touch' }
    }
  }
  canvas.addEventListener('pointerdown', e => {
    if (!viewState || pointers.size >= 2) return
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, pointOf(e))
    startDrag(e)
  })
  canvas.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId)) {
      if (e.pointerType !== 'touch' && !e.buttons) hover(e.offsetX, e.offsetY)
      return
    }
    pointers.set(e.pointerId, pointOf(e))
    if (drag.pinch) {
      const middle = middleOf()
      const zoomed = zoomedAt(drag.view, drag.x, drag.y, drag.view.zoom + Math.log2(middle.spread / drag.pinch.spread))
      changeView(panned(zoomed, drag.x - middle.x, drag.y - middle.y))
      return
    }
    const [x, y] = pointOf(e), dx = x - drag.x, dy = y - drag.y
    if (!drag.moved && Math.hypot(dx, dy) < TAP_MOVE) return
    if (!drag.moved) canvas.classList.add('dragging')
    drag.moved = true
    if (drag.pan) changeView(panned(drag.view, -dx, -dy))
    else {
      const { rotationX, rotationOrbit } = drag.view
      changeView({
        ...viewState,
        rotationX: clampTilt(rotationX + dy / canvas.clientHeight * TILT_PER_HEIGHT),
        rotationOrbit: rotationOrbit + dx / canvas.clientWidth * ROTATE_PER_WIDTH,
      })
    }
  })
  function endPointer(e) {
    if (!pointers.delete(e.pointerId)) return
    const ended = drag
    if (pointers.size === 1) {   // one finger of a pinch lifted: the other drags on from where it is
      const [[x, y]] = pointers.values()
      drag = { view: viewState, x, y, pan: false, pinch: null, moved: true, touch: true }
      return
    }
    drag = null
    canvas.classList.remove('dragging')
    if (e.type === 'pointerup' && ended?.touch && !ended.moved) tap(e.offsetX, e.offsetY)
  }
  canvas.addEventListener('pointerup', endPointer)
  canvas.addEventListener('pointercancel', endPointer)
  // touch taps: a single tap waits until it can't be the first half of a double-tap
  function tap(x, y) {
    const t = performance.now()
    clearTimeout(tapTimer)
    if (lastTap && t - lastTap.t < DOUBLE_MS && Math.hypot(x - lastTap.x, y - lastTap.y) < DOUBLE_MOVE) {
      lastTap = null
      onHover(null)
      const f = x / canvas.clientWidth   // the skip zones are the outer SKIP_ZONE of each side; the rest plays / pauses
      onDoubleTap(f < SKIP_ZONE ? 'left' : f > 1 - SKIP_ZONE ? 'right' : 'middle')
      return
    }
    lastTap = { x, y, t }
    const hit = hitAt(x, y)
    tapTimer = setTimeout(() => onTap(hit, x, y), DOUBLE_MS)
  }
  canvas.addEventListener('wheel', e => {
    if (!viewState) return
    e.preventDefault()
    const delta = -e.deltaY * (e.deltaMode === WheelEvent.DOM_DELTA_LINE ? WHEEL_LINE_PX : 1)
    const scale = 2 / (1 + Math.exp(-Math.abs(delta * WHEEL_SPEED)))   // 1..2, more the harder the wheel turns
    changeView(zoomedAt(viewState, e.offsetX, e.offsetY, viewState.zoom + Math.log2(delta < 0 ? 1 / scale : scale)))
  }, { passive: false })

  // a mouse double-click on a line jumps to its moment
  canvas.addEventListener('dblclick', e => {
    const hit = lineHit(e.offsetX, e.offsetY)
    if (hit) onLineJump(hit)
  })
  canvas.addEventListener('pointerleave', e => {
    if (e.pointerType === 'touch') return
    hoverMark(null)
    if (hoveredSlot != null) {
      hoveredSlot = null
      drawOverlay()
    }
    if (view().hover) onHover(null)
  })
  // right-drag pans; no context menu, or it opens and takes the drag
  canvas.addEventListener('contextmenu', e => e.preventDefault())
  canvas.addEventListener('keydown', e => {
    if (!viewState) return
    const tilt = d => changeView({ ...viewState, rotationX: clampTilt(viewState.rotationX + d) })
    const keys = {
      ArrowUp: () => tilt(4.6),
      ArrowDown: () => tilt(-4.6),
      '+': () => zoomBy(1.3),
      '=': () => zoomBy(1.3),
      '-': () => zoomBy(1 / 1.3),
    }
    const act = keys[e.key]
    if (!act) return
    e.preventDefault()
    act()
  })

  // ---------------------------------------------------------------- the lines (three.js, over the land)
  // A racer's dense curve as runs between gaps, kept to the points `keep(j)` allows; each run remembers its first index.
  function runsOf(racer, ri, keep = () => true) {
    const out = []
    let run = null
    racer.dense.forEach((p, j) => {
      if (!p || !keep(j)) { run = null; return }
      if (!run) out.push(run = { ri, start: j, path: [] })
      run.path.push(pos(p.x, p.y, p.z))
    })
    return out.filter(r => r.path.length > 1)
  }
  // Is a racer's whole path drawn in gray? Focus/compare with Show (or Color) all laps, everyone else with
  // Inactive racer paths.
  const wholePath = (v, racer) => (racer.slot === v.focus || racer.slot === v.compare ? v.allLaps || v.highlightAll : v.inactivePaths)
  // Is point j on a lap? A segment counts by either end, which keeps the line joined across the start/finish line --
  // unless its end is the plugin's sample exactly at the line (time into lap 0), so the lap starts and ends on the line.
  function onLap(racer, lap) {
    const rows = racer.rows
    const on = i => rows[i]?.lap === lap || (rows[i + 1]?.lap === lap && rows[i + 1].lap_time_ms !== 0)
    return j => (j > 0 && on(Math.floor((j - 1) / SUB))) || on(Math.floor(j / SUB))
  }
  // Is point j on the colored stretch? Every point with Color all laps on; otherwise the lap the racer is on at the
  // replay time.
  const onLapPoint = (v, racer) => (v.highlightAll ? () => true : onLap(racer, lapAt(v.race, racer, v.t)))

  // the dashed ground ring under the track, for a sense of the plane while rotating: RING_DASHES dashes, each 60% of its
  // stretch of the circle
  const RING_DASHES = 64
  function groundRing(b) {
    const ringAt = a => { const ang = (a / RING_DASHES) * 2 * Math.PI; return pos(b.cx + Math.cos(ang) * b.rad * 1.08, b.cy - 2, b.cz + Math.sin(ang) * b.rad * 1.08) }
    return Array.from({ length: RING_DASHES }, (_, k) => ({ path: [ringAt(k), ringAt(k + 0.6)] }))
  }
  // reset markers: the ring's radius and its R's size (pixels), and the least of that they're drawn at on screen
  // (never past their own size, so never bigger than a car's dot, 11px)
  const MARK_RADIUS = 10, MARK_TEXT = 13, MARK_MIN_SCALE = 0.75
  const MARK_HOVER_SCALE = 1.6   // a hovered marker's size

  // What's drawn, bottom first: [{ id, width (pixels), scaled (by lineScale), pickable, color: { name (a token), alpha
  // (0..255, else the token's) } or ramp: { lo, hi } (tokens: each point colored between them by its value, see
  // lineMaterial), parts: [{ runs, visible }] }] (see updateLines). Each part is a mesh, kept while its runs are the
  // same; runs several layers draw (a lap's casing and its color) share one geometry.
  let lineLayers = []
  const layerMeshes = new Map()   // layer id -> { material, meshes: Map(runs -> mesh) }
  const geometries = new Map()    // runs -> their LineSegmentsGeometry
  // runs' segments, and their points' values (run.values, when they have them) in the color attribute's red channel
  function geometryOf(runs) {
    let geometry = geometries.get(runs)
    if (geometry) return geometry
    const positions = [], values = []
    for (const run of runs) {
      for (let k = 0; k + 1 < run.path.length; k++) {
        positions.push(...run.path[k], ...run.path[k + 1])
        if (run.values) values.push(run.values[k], 0, 0, run.values[k + 1], 0, 0)
      }
    }
    geometry = new LineSegmentsGeometry().setPositions(positions)
    if (values.length) geometry.setColors(values)
    geometries.set(runs, geometry)
    return geometry
  }
  // Painted in layer order over the land, none hiding another (no depth test or write). A ramp layer colors each point
  // on the GPU, mixed between the ramp's ends (in sRGB, as CSS mixes) by its value over rampTop: a new darkest-color
  // setting or theme just sets the uniforms.
  function lineMaterial(layer) {
    const material = new LineMaterial({ vertexColors: !!layer.ramp, transparent: true, depthTest: false, depthWrite: false })
    if (!layer.ramp) return material
    Object.assign(material.uniforms, { rampLo: { value: new THREE.Vector3() }, rampHi: { value: new THREE.Vector3() }, rampTop: { value: 1 } })
    const rampColor = 'diffuseColor.rgb = sRGBTransferEOTF(vec4(mix(rampLo, rampHi, clamp(vColor.r / rampTop, 0.0, 1.0)), 1.0)).rgb;'
    material.fragmentShader = 'uniform vec3 rampLo, rampHi;\nuniform float rampTop;\n' + material.fragmentShader.replace('#include <color_fragment>', rampColor)
    return material
  }
  const srgbOf = name => rgba(token(name)).slice(0, 3).map(c => c / 255)
  // rampTop: the value that gets a ramp's darkest color (scaleMax)
  function showLines(layers, rampTop) {
    lineLayers = layers
    const ids = new Set(layers.map(layer => layer.id))
    for (const [id, entry] of layerMeshes) {
      if (ids.has(id)) continue
      for (const mesh of entry.meshes.values()) linesScene.remove(mesh)
      entry.material.dispose()
      layerMeshes.delete(id)
    }
    layers.forEach((layer, order) => {
      let entry = layerMeshes.get(layer.id)
      if (!entry) layerMeshes.set(layer.id, entry = { material: lineMaterial(layer), meshes: new Map() })
      const parts = new Map(layer.parts.filter(part => part.runs.length).map(part => [part.runs, part.visible]))
      for (const [runs, mesh] of entry.meshes) {
        if (parts.has(runs)) continue
        linesScene.remove(mesh)
        entry.meshes.delete(runs)
      }
      for (const [runs, visible] of parts) {
        let mesh = entry.meshes.get(runs)
        if (!mesh) {
          entry.meshes.set(runs, mesh = new LineSegments2(geometryOf(runs), entry.material))
          mesh.frustumCulled = false
          linesScene.add(mesh)
        }
        mesh.visible = visible
        mesh.renderOrder = order
      }
      const { material } = entry
      if (layer.color) {
        const [r, g, b, a] = rgba(token(layer.color.name))
        material.color.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace)
        material.opacity = (layer.color.alpha ?? a) / 255
      } else {
        material.uniforms.rampLo.value.fromArray(srgbOf(layer.ramp.lo))
        material.uniforms.rampHi.value.fromArray(srgbOf(layer.ramp.hi))
        material.uniforms.rampTop.value = rampTop
      }
    })
    // the geometries no layer draws any more
    const drawn = new Set(layers.flatMap(layer => layer.parts.map(part => part.runs)))
    for (const [runs, geometry] of geometries) {
      if (drawn.has(runs)) continue
      geometry.dispose()
      geometries.delete(runs)
    }
  }

  // A colored racer's laps, built once per racer and coloring (trace mode): { all: the whole path's runs (for Color
  // all laps), laps: Map(lap -> its runs) }, each run with its points' values (run.values). A new lap then only
  // changes which of them are visible.
  const lapSets = { compare: null, focus: null }   // role -> { inputs, all, laps }
  function lapSetOf(v, role, ri) {
    if (ri < 0) return null
    const racer = v.race.racers[ri], inputs = [v.race, v.elevation, racer, v.traceMode]
    if (sameInputs(inputs, lapSets[role]?.inputs)) return lapSets[role]
    const val = i => { const s = racer.rows[i]; return s ? traceValue(v.traceMode, s) : null }
    // each point's value, between its samples' (SUB points per sample)
    const valued = runs => runs.map(run => ({
      ...run,
      values: run.path.map((_, k) => {
        const j = run.start + k, i = Math.floor(j / SUB), va = val(i) ?? 0, vb = val(i + 1) ?? va
        return va + (vb - va) * ((j % SUB) / SUB)
      }),
    }))
    const lapNumbers = new Set(racer.rows.map(row => row?.lap))
    const laps = new Map([...lapNumbers].map(lap => [lap, valued(runsOf(racer, ri, onLap(racer, lap)))]))
    return (lapSets[role] = { inputs, all: valued(runsOf(racer, ri)), laps })
  }

  function updateLines(v) {
    if (carsScene(v)) { lineLayers = []; return }   // the cars scene has no lines or dots: nothing below is needed
    const racers = v.race.racers
    // a racer's lines show unless hidden by the viewer, or the racer has quit by the replay time
    const quitBy = r => r.quitAt != null && v.t >= r.quitAt
    const shown = r => !v.hiddenLines.has(r.slot) && !quitBy(r)
    const ci = racers.findIndex(r => r.slot === v.compare), fi = racers.findIndex(r => r.slot === v.focus)
    // Gray paths: rebuilt (and re-sent to the GPU) only when what's shown changes, not every frame. Its inputs are
    // compared one by one each frame (no key strings built); who has quit is told by how many have, as racers quit in
    // time order.
    const quitCount = racers.reduce((count, r) => count + (quitBy(r) ? 1 : 0), 0)
    const gray = [v.race, v.elevation, v.focus, v.compare, v.inactivePaths, v.allLaps, v.highlightAll, [...v.hiddenLines].join(), quitCount]
    const grayChanged = !sameInputs(gray, grayInputs)
    if (grayChanged) {
      grayInputs = gray
      grayRuns = racers.flatMap((r, ri) => (shown(r) && wholePath(v, r) ? runsOf(r, ri) : []))
      ringRuns = groundRing(v.race.bounds)
    }
    // colored laps (compare first and wider, then focus on top and narrower, so the compare line rims the focus where
    // they overlap): every lap built once (lapSetOf), the one the racer is on at the replay time shown, or with Color
    // all laps the whole path
    const lapParts = (role, ri) => {
      const set = lapSetOf(v, role, ri)
      if (!set) return []
      const showing = shown(racers[ri]), lap = lapAt(v.race, racers[ri], v.t)
      return [{ runs: set.all, visible: showing && v.highlightAll },
              ...[...set.laps].map(([number, runs]) => ({ runs, visible: showing && !v.highlightAll && number === lap }))]
    }
    const compareParts = lapParts('compare', ci), focusParts = lapParts('focus', fi)
    // a racer whose gray path is off keeps its wide gray border under the colored lap, so it stands out
    const bordered = (parts, ri) => parts.map(part => ({ ...part, visible: part.visible && !wholePath(v, racers[ri]) }))
    const borderParts = [...bordered(compareParts, ci), ...bordered(focusParts, fi)]
    // the reset markers on the lines: again when a lap changes
    const lapOf = ri => (ri >= 0 ? lapAt(v.race, racers[ri], v.t) : null)
    const lap = [lapOf(ci), lapOf(fi)]
    if (grayChanged || !sameInputs(lap, lapInputs)) {
      lapInputs = lap
      // resets on the lines being drawn: where each car was taken from, and where it was put back
      resetMarks = racers.flatMap((r, ri) => {
        const whole = wholePath(v, r), colored = ri === ci || ri === fi
        if (!shown(r) || (!whole && !colored)) return []
        const onLine = whole ? () => true : onLapPoint(v, r)
        return r.stepReset.flatMap((reset, i) => {
          if (!reset || !(onLine(i * SUB) || onLine((i + 1) * SUB))) return []   // no reset, or off the line
          const { from, to } = reset
          // tt: the moment each stands for, for hover: the last sample before it was moved, and the reset itself
          return [{ ri, p: pos(from.x, from.y, from.z), landing: false, tt: v.race.T[i] },
                  { ri, p: pos(to.x, to.y, to.z), landing: true, tt: reset.t }]
        })
      })
    }

    const COMPARE_WIDTH = 8, FOCUS_WIDTH = 6, CASING = 3
    const grayParts = [{ runs: grayRuns, visible: true }]
    const racerLayers = [
      { id: 'gray-band', parts: grayParts, width: 14, scaled: true, color: { name: '--grid' }, pickable: true },
      { id: 'lap-border', parts: borderParts, width: 14, scaled: true, color: { name: '--grid' }, pickable: true },
      { id: 'gray-line', parts: grayParts, width: 2.5, scaled: true, color: { name: '--other' } },
      // both casings first, so the compare lap (wider) still rims the focus lap where they overlap
      { id: 'casing-compare', parts: compareParts, width: COMPARE_WIDTH + CASING, scaled: true, color: { name: '--bg' } },
      { id: 'casing-focus', parts: focusParts, width: FOCUS_WIDTH + CASING, scaled: true, color: { name: '--bg' } },
      { id: 'lap-compare', parts: compareParts, width: COMPARE_WIDTH, scaled: true, ramp: { lo: '--ramp2-lo', hi: '--ramp2-hi' }, pickable: true },
      { id: 'lap-focus', parts: focusParts, width: FOCUS_WIDTH, scaled: true, ramp: { lo: '--ramp-lo', hi: '--ramp-hi' }, pickable: true },
    ]
    // shortcut: no drop shadow under the colored laps; add one as a wider, soft layer under them if it's missed
    // on the land, the land is the ground; a track without one (a custom track) gets a ring for the plane instead:
    // the page's ink a little stronger than its --line rules (.3 vs .18)
    const groundLayer = { id: 'ground-ring', parts: [{ runs: ringRuns, visible: true }], width: 1, color: { name: '--line', alpha: 77 } }
    showLines(landShown ? racerLayers : [groundLayer, ...racerLayers], v.scaleMax)
  }

  // ---------------------------------------------------------------- the overlay (2D)
  // The start/finish line as a 3D object: a checkered mat lying on the road, each square a world-space quad run
  // through toScreen(), so it foreshortens and turns with the camera. See-through and over every racing line, so it's
  // always visible without hiding them. Zoomed far out it's scaled up about its center (same shape and perspective)
  // until it's FINISH_MIN_PX across, or it would shrink to nothing.
  const FINISH_MIN_PX = 40, FINISH_SQUARE = 1.2   // square: meters
  function drawFinish() {
    finishBadges = []
    if (!finish || landShown) return   // on the land the mat is the land's (replayLand: on the road, under the cars), with no badges
    const { c, dx, dz } = finish, ax = -dz, az = dx   // across the road
    const y = c.y + 0.3                              // a hair above the surface
    const at = (u, w) => toScreen(c.x + ax * u + dx * w, y, c.z + az * u + dz * w)   // u across, w along, meters
    let half = finish.half
    const e0 = at(-half, 0), e1 = at(half, 0)
    if (!e0 || !e1) return
    const k = Math.max(1, FINISH_MIN_PX / Math.max(1, Math.hypot(e1[0] - e0[0], e1[1] - e0[1])))
    half *= k
    const sq = FINISH_SQUARE * k, cols = Math.max(4, Math.round((2 * half) / sq)), cw = (2 * half) / cols
    const quad = (u0, w0, u1, w1) => {
      const q = [at(u0, w0), at(u1, w0), at(u1, w1), at(u0, w1)]
      if (q.some(p => !p)) return false
      ctx.moveTo(...q[0]); q.slice(1).forEach(p => ctx.lineTo(...p)); ctx.closePath()
      return true
    }
    ctx.save()
    ctx.globalAlpha = 0.8
    // white mat, then the black squares on it (one fill each, so no hairline seams between neighbors)
    ctx.beginPath()
    if (quad(-half, -sq, half, sq)) { ctx.fillStyle = '#FFFFFF'; ctx.fill() }
    ctx.beginPath()
    for (let i = 0; i < cols; i++) for (let j = 0; j < 2; j++) {
      if ((i + j) % 2) quad(-half + i * cw, (j - 1) * sq, -half + (i + 1) * cw, j * sq)
    }
    ctx.fillStyle = '#111111'
    ctx.fill()
    ctx.restore()
    // a badge just past each end of the mat on screen; drawn later, over the cars (drawFinishBadge)
    const [p, q] = [at(-half, 0), at(half, 0)]
    if (!p || !q) return
    const d = Math.max(1, Math.hypot(q[0] - p[0], q[1] - p[1])), ux = (q[0] - p[0]) / d, uy = (q[1] - p[1]) / d, gap = BADGE_R + 6
    finishBadges = [[p[0] - ux * gap, p[1] - uy * gap], [q[0] + ux * gap, q[1] + uy * gap]]
  }

  // A racer-style bubble with a checkered flag in it, marking the start/finish line (hover: canvas title).
  let flag = null   // { color, img }: the flag icon as an image in the badge's color (remade when the theme flips)
  function drawFinishBadge(colors, [x, y]) {
    ctx.beginPath()
    ctx.arc(x, y, BADGE_R, 0, 7)
    ctx.fillStyle = colors.fg
    ctx.fill()
    ctx.strokeStyle = colors.ground
    ctx.lineWidth = 2
    ctx.stroke()
    // the Prep for race button's flag icon, 16 px, in the bubble's outline color (an <img> can't inherit currentColor)
    if (flag?.color !== colors.ground) {
      const img = new Image()
      img.onload = () => drawOverlay()
      // fixed size too: Firefox won't draw an SVG image that has only percentage dimensions
      const svg = flagSvg.replaceAll('currentColor', colors.ground).replace('width="100%" height="100%"', 'width="24" height="24"')
      img.src = 'data:image/svg+xml,' + encodeURIComponent(svg)
      flag = { color: colors.ground, img }
    }
    if (flag.img.complete) ctx.drawImage(flag.img, x - 8.5, y - 8, 16, 16)
  }

  // Reset markers, a racer's focus and compare ones last: where the car was taken from, a hollow ring with a gray R;
  // where it was put back, the inverse, a gray disc with a white R. Their size shrinks with distance past the orbit's
  // center (they'd stay one size otherwise, crowding a low view down the track), to no less than MARK_MIN_SCALE; one
  // nearer than the center is held to its own size.
  function drawMarks(v, colors) {
    marks = []
    const cameraDistance = camera.position.distanceTo(scratch.set(...viewState.target))
    const fi = v.race.racers.findIndex(r => r.slot === v.focus), ci = v.race.racers.findIndex(r => r.slot === v.compare)
    const rank = m => (m.ri === fi ? 2 : m.ri === ci ? 1 : 0)
    for (const mark of [...resetMarks].sort((a, b) => rank(a) - rank(b))) {
      const p = project(mark.p)
      if (!p) continue
      const depth = -scratch.set(...mark.p).applyMatrix4(camera.matrixWorldInverse).z / cameraDistance
      const size = clamp(1 / depth, MARK_MIN_SCALE, 1) * (markGrowth.get(markKey(mark)) ?? 1)
      const rad = MARK_RADIUS * size
      marks.push({ mark, x: p[0], y: p[1], rad })
      ctx.beginPath()
      ctx.arc(p[0], p[1], rad, 0, 7)
      ctx.fillStyle = mark.landing ? colors.other : colors.ground
      ctx.fill()
      ctx.strokeStyle = colors.other
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.fillStyle = mark.landing ? token('--on-other') : colors.other
      ctx.font = `700 ${MARK_TEXT * size}px ${colors.font}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('R', p[0], p[1] + 1)
    }
  }

  // the spotlit racer's dot (hovered in the roster, or on the map) eases up to SPOTLIGHT_SCALE, and back down, over SPOTLIGHT_MS
  const SPOTLIGHT_SCALE = 2.2, SPOTLIGHT_MS = 150, MAX_FRAME_MS = 34
  const dotScale = new Map()   // slot -> the size its dot is drawn at now, 1 = normal
  const scaleOf = racer => dotScale.get(racer.slot) ?? 1
  let lastStepAt = 0, stepFrame = 0
  function stepDotScales(v) {
    const now = performance.now()
    const elapsed = Math.min(now - lastStepAt, MAX_FRAME_MS)   // capped, so the first frame after an idle spell doesn't jump
    lastStepAt = now
    const step = (elapsed / SPOTLIGHT_MS) * (SPOTLIGHT_SCALE - 1)
    let moving = false
    for (const racer of v.race.racers) {
      const lit = racer.slot === v.spotlight || racer.slot === hoveredSlot
      const target = lit ? SPOTLIGHT_SCALE : 1, current = scaleOf(racer)
      const next = current < target ? Math.min(target, current + step) : Math.max(target, current - step)
      dotScale.set(racer.slot, next)
      if (next !== target) moving = true
    }
    // keep drawing while a dot is still growing or shrinking, even when the replay is paused
    if (moving && !stepFrame) stepFrame = requestAnimationFrame(() => { stepFrame = 0; drawOverlay() })
  }

  function drawCar(v, racer, colors) {
    if (v.hiddenDots?.has(racer.slot)) return   // and with it, the label
    const sample = at(v.race, racer, v.t)
    if (!hasPos(sample)) return
    const role = racer.slot === v.focus ? '--s1' : racer.slot === v.compare ? '--s2' : '--other'
    const rad = (role === '--other' ? 11 : 14) * scaleOf(racer)
    const p = toScreen(sample.x, sample.y, sample.z)
    if (!p) return
    const [x, y] = p
    if (carsScene(v)) { drawTags(v, racer, sample, x, y, rad, colors); return }   // the 3D car is the dot
    dots.push({ ri: v.race.racers.indexOf(racer), x, y, rad })
    ctx.beginPath()
    ctx.arc(x, y, rad, 0, 7)
    ctx.fillStyle = token(role)
    ctx.fill()
    ctx.strokeStyle = colors.ground
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.fillStyle = token(role.replace('--', '--on-'))   // number color that reads on that dot, per theme
    ctx.font = `700 ${rad + 3}px ${colors.font}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(sample.position, x, y + 1)
    drawTags(v, racer, sample, x, y, rad, colors)
  }

  // a labeled racer's name, and speed, gear and slip, beside its dot (rad: the dot's radius) at (x, y)
  function drawTags(v, racer, sample, x, y, rad, colors) {
    if (!v.labeled.has(racer.slot)) return
    const lx = x + rad + 5, s = maxSlip(sample)
    // trial: in the cars scene the tags are inverted, light text on a dark halo, to stand off the land and the cars
    const inverted = carsScene(v)
    const halo = inverted ? colors.fg : colors.ground, ink = inverted ? colors.ground : colors.fg
    const quiet = inverted ? colors.ground : colors.muted   // the stats line: set apart by its lighter weight and size
    // text at (from, ly) on a halo; -> where the next text on the line starts
    const tag = (text, ly, font, color, from = lx) => {
      ctx.font = font
      ctx.textAlign = 'left'
      ctx.lineWidth = inverted ? 4 : 3
      ctx.strokeStyle = halo
      ctx.strokeText(text, from, ly)
      ctx.fillStyle = color
      ctx.fillText(text, from, ly)
      return from + ctx.measureText(text).width
    }
    // ≈: another human's slip, estimated by the recording player's game (see slipApprox on the page)
    const slip = s == null ? '—' : (v.slipApprox(racer) ? '≈' : '') + Math.round(s * 100) + '%'
    const drift = sample.drift == null ? '' : ` · ${fmtDrift(sample)} drift`   // none before replay format 4
    const LINE_PX = 16, statsFont = `500 12.5px ${colors.font}`, statsY = y - rad + LINE_PX
    tag(racer.name, y - rad, `700 14px ${colors.font}`, ink)
    // in the cars scene there's no dot to carry the race position: it leads the stats line, in the accent color
    let statsAt = lx
    if (carsScene(v) && sample.position != null) {
      statsAt = tag(`P${sample.position}`, statsY, `700 12.5px ${colors.font}`, colors.accent)
      statsAt = tag(' · ', statsY, statsFont, colors.other, statsAt)
    }
    tag(`${sample.speed_kmh == null ? '—' : v.fmtSpeed(sample.speed_kmh)} · G${gearTxt(sample.gear)} · ${slip} slip${drift}`, statsY, statsFont, quiet, statsAt)
    const car = carTxt(racer.car)
    if (car) tag(car, statsY + LINE_PX, statsFont, quiet)
  }

  // a ring where a racer was at a moment: the hovered one in ink, a chart's in its racer's color on a halo
  function ring(v, ri, tt, color, halo) {
    const sample = poseAt(v.race, v.race.racers[ri], tt), p = hasPos(sample) && toScreen(sample.x, sample.y, sample.z)
    if (!p) return
    ctx.beginPath()
    ctx.arc(p[0], p[1], 9, 0, 7)
    if (halo) { ctx.strokeStyle = token('--bg'); ctx.lineWidth = 6; ctx.stroke() }
    ctx.strokeStyle = color
    ctx.lineWidth = halo ? 3 : 2
    ctx.stroke()
  }

  function drawOverlay() {
    if (failed) return   // the map can't draw, or was disposed
    const dpr = devicePixelRatio || 1, W = canvas.clientWidth, H = canvas.clientHeight
    if (over.width !== Math.round(W * dpr) || over.height !== Math.round(H * dpr)) {
      over.width = Math.round(W * dpr)
      over.height = Math.round(H * dpr)
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)
    dots = []
    marks = []
    const v = lastV
    if (!v?.race || !viewState) return
    ctx.lineJoin = ctx.lineCap = 'round'
    const colors = { ground: token('--bg'), fg: token('--fg'), muted: token('--muted'), accent: token('--accent'), other: token('--other'), font: token('--body') }
    drawFinish()
    if (!carsScene(v)) drawMarks(v, colors)
    // a marker is its own mark, and a hovered car in the cars scene has its outline (replayLand)
    if (v.hover && !hoveredMark && !carsScene(v)) ring(v, v.hover.ri, v.hover.tt, token('--fg'), false)
    for (const m of v.chartMarks ?? []) ring(v, m.ri, m.tt, token(m.color), true)
    // cars, focus and compare last so they sit on top
    stepDotScales(v)
    const rank = racer => (scaleOf(racer) > 1 ? 3 : racer.slot === v.focus ? 2 : racer.slot === v.compare ? 1 : 0)
    ;[...v.race.racers].sort((a, b) => rank(a) - rank(b)).forEach(racer => drawCar(v, racer, colors))
    for (const b of finishBadges) drawFinishBadge(colors, b)
  }

  // ---------------------------------------------------------------- render
  // The land (and its cars), the lines over it, then the overlay: all through the camera as placed now.
  let frame = 0
  const requestRender = () => { frame ||= requestAnimationFrame(render) }
  const drawingSize = new THREE.Vector2()
  function render() {
    cancelAnimationFrame(frame)
    frame = 0
    if (failed) return
    const pixelRatio = Math.min(devicePixelRatio || 1, MAX_PIXEL_RATIO)
    if (renderer.getPixelRatio() !== pixelRatio) renderer.setPixelRatio(pixelRatio)
    const width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight)
    renderer.getSize(drawingSize)
    if (drawingSize.x !== width || drawingSize.y !== height) renderer.setSize(width, height, false)
    placeCamera()
    renderer.autoClear = false   // one clear, then the land and the lines into the same frame
    renderer.clear()
    const v = lastV
    if (v?.race && viewState) {
      if (landShown) land.render(camera, { t: v.t, focus: v.focus, compare: v.compare, hidden: v.hiddenDots, cars: v.scene === 'cars', outlined: v.hover?.ri ?? null })
      if (lineLayers.length) {
        for (const layer of lineLayers) {
          const { material } = layerMeshes.get(layer.id)
          material.linewidth = drawnWidth(layer)
          material.resolution.set(width, height)   // linewidth is in these pixels: CSS ones
        }
        renderer.render(linesScene, camera)
      }
    }
    renderer.autoClear = true   // the land's own off-screen bakes (land.js's tire streaks) expect it
    drawOverlay()
  }

  // ---------------------------------------------------------------- draw
  // What only the overlay shows: when nothing else changed (a hover moving, the roster's spotlight, a chart's marks,
  // the labels and dots shown), the path scene redraws just the overlay, not the land and lines under it. Not the cars
  // scene: its hovered car has an outline in the 3D scene.
  const OVERLAY_ONLY = new Set(['hover', 'chartMarks', 'spotlight', 'labeled', 'hiddenDots', 'fmtSpeed', 'slipApprox'])
  const AREA_KEYS = ['cx', 'cy', 'w', 'h']
  let drawnHiddenLines = ''   // the hidden lines at the last full draw (the page keeps one Set, changed in place)
  const onlyOverlayChanged = (v, before) => before?.race && !carsScene(v) && Object.keys(v).every(key => (
    OVERLAY_ONLY.has(key) ||
    (key === 'area' ? AREA_KEYS.every(k => v.area[k] === before.area[k])
      : key === 'hiddenLines' ? [...v.hiddenLines].join() === drawnHiddenLines
      : v[key] === before[key])))
  // full: draw it all even if view() didn't change (a new camera mode, which isn't in it)
  function draw(full = false) {
    const v = view()   // read in full, so the page's watchEffect sees every input
    if (failed) return
    if (!full && onlyOverlayChanged(v, lastV)) {
      lastV = v
      drawOverlay()
      return
    }
    lastV = v
    drawnHiddenLines = [...v.hiddenLines].join()
    if (!v.race) { landShown = false; land.hide(); showLines([]); render(); return }
    elevation = v.elevation
    setPadding(v.area)
    landShown = !!(v.race.road && v.race.terrain)
    if (landShown) land.show({ race: v.race, elevation: v.elevation, dark: v.dark })
    else land.hide()
    if (v.race !== race) {   // a new race: fresh camera on its track
      race = v.race
      finish = finishLine(v.race)
      grayInputs = lapInputs = null
      setView(homeView(v))
    } else if (mode !== 'free') {
      setView(viewState)   // follow / chase: the car moved
    }
    updateLines(v)
    render()
  }

  return {
    draw,
    zoomBy,
    setMode(m) {
      const was = mode
      mode = m
      if (!viewState) return
      if (m === 'chase') setView({ ...viewState, rotationX: CHASE_TILT, zoom: Math.max(viewState.zoom, baseZoom + CHASE_ZOOM) })   // low and close behind the car
      else if (was === 'chase') setView(homeView(lastV))
      else setView(viewState)
      draw(true)
    },
    reset() { if (lastV?.race) { setView(homeView(lastV)); requestRender() } },
    // let go of the GPU: a browser allows only a few WebGL contexts at once
    dispose() {
      if (failed && !renderer) return
      failed = true   // no more drawing
      cancelAnimationFrame(frame)
      land?.dispose()
      showLines([])
      renderer?.dispose()
      renderer?.forceContextLoss()
    },
  }
}
