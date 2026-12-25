// The race replay's 3D track map, drawn by deck.gl (WebGL): the paths go to the GPU once (again only when what's shown
// changes), so moving the camera just changes the view. What's small and changes every frame -- the cars and their
// labels, the start/finish strip and its badges, the hover and chart rings -- is drawn on a 2D canvas laid over it,
// placed with deck.gl's own camera after each frame it renders. Under it all, when the race has its track's road, the
// land around it (replayLand.js, three.js, through the same camera): the land, the road and, in the cars scene, the
// cars themselves in place of the dots and lines.
//
// createReplayMap(canvas, { view, onHover, onTap, onDoubleTap, onLineJump }) -> { draw, zoomBy, setMode, reset, dispose }:
//   view()  -> what to draw, read fresh on every draw: { race, t, focus, compare, spotlight (a slot to magnify), traceMode, inactivePaths, allLaps, highlightAll, scaleMax,
//              hiddenLines, hiddenDots, labeled, hover, chartMarks: [{ ri, tt, color }], elevation, fmtSpeed (km/h -> text),
//              slipApprox (racer -> whether its slip is only an estimate), area: { cx, cy, w, h },
//              scene: 'cars' (3D cars on the land, no lines or dots) or 'path' (the lines and dots on it), dark }.
//              Because draw() reads it, wrapping draw() in a Vue watchEffect redraws whenever any of it changes.
//   onHover(hit, x, y) -> called with { ri, tt } (racer index, exact time) under the mouse, or null: a moment on a
//              line, or in the cars scene a car (at the replay's time).
//   onTap(hit, x, y) -> a touch tap (once it can't be the first half of a double-tap): the line moment under it, or null.
//   onDoubleTap(zone) -> a touch double-tap: on the map's 'left' or 'right' sixth (the skip zones), or else 'middle'.
//   onLineJump(hit) -> a mouse double-click on a line: its moment, { ri, tt }. (Desktop only for now: on touch, a
//              double-tap plays / pauses or skips.)
// Camera: deck.gl's orbit controller (drag rotates, shift- or right-drag pans, wheel / pinch zooms, two fingers pan);
// Up / Down tilt and + / - zoom when the map has focus (Left / Right are the page's 5 s skip).
// Colors come from the canvas's CSS custom properties (--s1, --ramp-lo, ...), so the page's tokens rule.
import { Deck, OrbitView, OrbitViewport } from '@deck.gl/core'
import { PathLayer, ScatterplotLayer, SolidPolygonLayer, TextLayer } from '@deck.gl/layers'
import { SUB, at, hasPos, maxSlip, fmtDrift, traceValue, gearTxt, carTxt, clamp, median, lapCrossings } from './raceReplay.js'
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

const DEG = 180 / Math.PI
// a CSS color token ("#rrggbb", or "rgb(a)(...)") as deck.gl's [r, g, b, a]
function rgba(css) {
  if (css.startsWith('#')) return [1, 3, 5].map(i => parseInt(css.slice(i, i + 2), 16)).concat(255)
  const [r, g, b, a = 1] = css.match(/[\d.]+/g).map(Number)
  return [r, g, b, Math.round(a * 255)]
}
const mixRgba = (a, b, f) => a.map((c, i) => Math.round(c + (b[i] - c) * f))

// deck.gl's orbit viewport pans (and zooms toward the pointer) about the canvas's middle, but our view's center is
// shifted by its padding (it centers the track between the page's bars): every pan started with a jump, and every
// wheel step drifted the view, which a stream of small steps (a Mac wheel) ran off the map. The same math
// (OrbitViewport.panByPosition), about the real center.
// Where a perspective matrix (a column-major 4×4 array) keeps its depth mapping: row 3, columns 3 and 4.
const DEPTH_SCALE = 10    // (far + near) / (near - far)
const DEPTH_OFFSET = 14   // 2·far·near / (near - far)

export class PaddedOrbitViewport extends OrbitViewport {
  // Move the camera so `grabbedPoint` (a world position) ends up under `pointer` (screen pixels).
  panByPosition(grabbedPoint, pointer) {
    const [grabbedX, grabbedY, grabbedDepth] = this.project(grabbedPoint)
    const [centerX, centerY, centerDepth] = this.projectedCenter   // the view's real center, padding included
    // Moving the camera shifts nearer things more pixels than farther ones, so a shift measured at the grabbed
    // point's distance is scaled to the center's.
    const scale = this.distanceFromCamera(grabbedDepth) / this.distanceFromCamera(centerDepth)
    const newCenter = [
      centerX + (grabbedX - pointer[0]) * scale,
      centerY + (grabbedY - pointer[1]) * scale,
      centerDepth,
    ]
    return { target: this.unproject(newCenter) }
  }

  // A projected depth (-1 at the near clip plane, 1 at the far one, not linear in between) as a distance from the
  // camera. The planes' distances come back out of the perspective matrix (as deck.gl's own getProjectionParameters
  // does): it stores (far + near) / (near - far) and 2·far·near / (near - far), which solve for near and far.
  distanceFromCamera(projectedDepth) {
    const m = this.projectionMatrix
    const depthScale = m[DEPTH_SCALE], depthOffset = m[DEPTH_OFFSET]
    const near = depthOffset / (depthScale - 1), far = depthOffset / (depthScale + 1)
    return (near * far) / (far - projectedDepth * (far - near))
  }
}
class PaddedOrbitView extends OrbitView {
  getViewportType() { return PaddedOrbitViewport }
}

// onError(err): the map can't run, e.g. the browser couldn't create a WebGL context (hardware acceleration off, GPU
// blocklisted, or Chrome's GPU process wedged); the map stops drawing after it.
export function createReplayMap(canvas, { view, onHover, onTap, onDoubleTap, onLineJump, onError }) {
  let failed = false
  // the 2D layer over the map, for the cars, labels, start/finish strip, badges and rings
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
  // the land under the map, on its own canvas behind deck's; without it (no WebGL for a second context) the map is
  // drawn as it was before the land, its own road and all
  const under = document.createElement('canvas')
  under.setAttribute('aria-hidden', 'true')
  under.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
  canvas.before(under)
  let land = null
  try { land = createReplayLand(under) } catch (err) { console.error(err); under.remove() }
  let landShown = false   // the land is drawn this race (it has its road)
  const carsScene = v => landShown && v.scene === 'cars'

  let race = null, elevation = 1, finish = null, finishBadges = []   // badges: [[x, y]] on screen, for hover
  let dots = []   // [{ ri, x, y, rad }] the cars' dots on screen as last drawn, topmost last, for hover
  let hoveredSlot = null   // the car whose dot is under the mouse: it grows like the roster's spotlit one
  let hoveredMark = null   // the reset marker under the mouse (markKey), grown the same way
  const markKey = m => `${m.ri}:${m.tt}:${m.landing}`
  let mode = 'free', viewState = null, baseZoom = 0, lastV = null
  let grayKey = '', grayRuns = [], lapKey = '', lapRuns = [], borderRuns = [], resetMarks = []
  let roadFor = null, roadElevation = null, roadSafe = [], roadRace = [], roadEdges = [], roadSides = []   // rebuilt per race and elevation

  // world position: elevation exaggerated, z flipped (the game is left-handed: unflipped, the track renders mirrored)
  const pos = (x, y, z) => [x, y * elevation, -z]
  // world -> overlay pixels, or null when behind the camera
  function toScreen(x, y, z) {
    const vp = deck.getViewports()[0]
    if (!vp) return null
    const w = pos(x, y, z), m = vp.viewMatrix
    if (m[2] * w[0] + m[6] * w[1] + m[10] * w[2] + m[14] >= 0) return null
    const p = vp.project(w)
    return [p[0], p[1]]
  }

  // ---------------------------------------------------------------- camera
  const CHASE_TILT = 17, CHASE_ZOOM = Math.log2(6)   // degrees above the road; zoomed in 6x
  function homeView(v) {
    const b = v.race.bounds
    baseZoom = Math.log2(Math.min(v.area.w, v.area.h) / (2.15 * b.rad))
    return {
      target: pos(b.cx, b.cy, b.cz), rotationOrbit: 0, rotationX: mode === 'chase' ? CHASE_TILT : 57,
      zoom: baseZoom + (mode === 'chase' ? CHASE_ZOOM : 0),
      minZoom: baseZoom + Math.log2(0.3), maxZoom: baseZoom + Math.log2(40), minRotationX: 3, maxRotationX: 89,
    }
  }
  // follow / chase: center on the focus car; chase also turns to its direction of travel (over a 2 s window)
  function aim(vs) {
    const v = lastV, F = v && v.race.racers.find(r => r.slot === v.focus)
    if (mode === 'free' || !F) return vs
    const s = at(v.race, F, v.t)
    if (!hasPos(s)) return vs
    vs = { ...vs, target: pos(s.x, s.y, s.z) }
    if (mode !== 'chase') return vs
    const a = at(v.race, F, Math.max(0, v.t - 1)), b = at(v.race, F, Math.min(v.race.end, v.t + 1))
    if (a && b && Math.hypot(b.x - a.x, b.z - a.z) > 0.5) vs.rotationOrbit = Math.atan2(b.x - a.x, b.z - a.z) * DEG
    return vs
  }
  // the view centers on the open area between the page's bars (side panels float, so they don't shift it); chase
  // sits the car lower, with the road ahead above it
  let paddingKey = ''
  function setPadding(area) {
    const top = area.cy - area.h / 2 + (mode === 'chase' ? area.h * 0.36 : 0)
    const bottom = Math.max(0, canvas.clientHeight - (area.cy + area.h / 2))
    const key = `${top}|${bottom}`
    if (key === paddingKey) return
    paddingKey = key
    deck.setProps({ views: new PaddedOrbitView({ orbitAxis: 'Y', fovy: 35, padding: { top, bottom } }) })
  }
  function setView(vs) {
    const zoomed = vs.zoom !== viewState?.zoom
    viewState = aim(vs)
    // the racers' lines scale with zoom (lineScale), so a zoom redraws them
    deck.setProps(zoomed && lastV?.race ? { viewState, layers: layers(lastV) } : { viewState })
  }

  // The racers' lines scale with zoom like the road does, so they don't swamp it zoomed out: the gray band around a path
  // is LINE_BAND_METERS across (narrower than the narrowest roads, ~10 m), at most its full LINE_BAND_PX up close and at
  // least MIN_LINE_SCALE of every width far out. An orbit view draws 2^zoom pixels per meter.
  const LINE_BAND_METERS = 4, LINE_BAND_PX = 14, MIN_LINE_SCALE = 0.25
  const lineScale = () => clamp(2 ** viewState.zoom * LINE_BAND_METERS / LINE_BAND_PX, MIN_LINE_SCALE, 1)

  // ---------------------------------------------------------------- input
  const DOUBLE_MS = 320, DOUBLE_MOVE = 40
  const SKIP_ZONE = 1 / 6   // each side's double-tap skip zone, as a fraction of the map's width (the page's flash matches)
  const BADGE_R = 12
  let lastTap = null, tapTimer = null

  // The moment under a picked line: the closest spot on its run on screen, between points, not just at them. The run
  // has SUB points a second, so a spot `along` (0..1) of the way through segment k is (start + k + along) / SUB samples in.
  function hitOf(info) {
    const run = info.object
    if (!run?.path || !lastV) return null
    const screen = run.path.map(p => info.viewport.project(p))
    let bestSegment = 0, bestAlong = 0, bestDistance = Infinity
    for (let k = 0; k + 1 < screen.length; k++) {
      const [ax, ay] = screen[k], [bx, by] = screen[k + 1]
      const dx = bx - ax, dy = by - ay, lengthSquared = dx * dx + dy * dy
      const along = lengthSquared ? clamp(((info.x - ax) * dx + (info.y - ay) * dy) / lengthSquared, 0, 1) : 0
      const distance = (ax + along * dx - info.x) ** 2 + (ay + along * dy - info.y) ** 2
      if (distance < bestDistance) { bestDistance = distance; bestSegment = k; bestAlong = along }
    }
    const T = lastV.race.T, samples = (run.start + bestSegment + bestAlong) / SUB, i = Math.floor(samples)
    return { ri: run.ri, tt: T[i] + (samples - i) * ((T[i + 1] ?? T[i]) - T[i]) }
  }
  // a car's dot under the pointer is that racer now; it sits over the lines, so it wins over them
  function dotOrLine(info) {
    const dot = lastV && dots.findLast(d => Math.hypot(info.x - d.x, info.y - d.y) <= d.rad)
    const slot = dot ? lastV.race.racers[dot.ri].slot : null
    if (slot !== hoveredSlot) {
      hoveredSlot = slot
      drawOverlay()   // starts it growing (or shrinking back), paused or not
    }
    // a reset marker (over the lines, under the dots): that racer at the moment it marks
    const mark = !dot && info.object?.landing !== undefined ? info.object : null
    hoverMark(mark ? markKey(mark) : null)
    return dot ? { ri: dot.ri, tt: lastV.t } : mark ? { ri: mark.ri, tt: mark.tt } : hitOf(info)
  }
  function hoverMark(key) {
    if (key === hoveredMark) return
    hoveredMark = key
    drawOverlay()   // the hover ring isn't drawn over a marker
    if (!markFrame) stepMarks()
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
    if (lastV?.race) deck.setProps({ layers: layers(lastV) })
    markFrame = moving ? requestAnimationFrame(stepMarks) : 0
  }

  // In the cars scene: the car within CAR_PICK_PX of a screen point (the nearest), at the replay's time, or null.
  const CAR_PICK_PX = 22
  function carHit(x, y) {
    const v = lastV
    if (!v?.race || !carsScene(v)) return null
    let best = null, bestDistance = CAR_PICK_PX
    v.race.racers.forEach((racer, ri) => {
      if (v.hiddenDots?.has(racer.slot)) return
      const sample = at(v.race, racer, v.t), p = hasPos(sample) && toScreen(sample.x, sample.y, sample.z)
      const distance = p ? Math.hypot(p[0] - x, p[1] - y) : Infinity
      if (distance < bestDistance) { best = { ri, tt: v.t }; bestDistance = distance }
    })
    return best
  }
  const hitAt = info => (lastV && carsScene(lastV) ? carHit(info.x, info.y) : dotOrLine(info))

  const deck = new Deck({
    canvas,
    views: new PaddedOrbitView({ orbitAxis: 'Y', fovy: 35 }),
    controller: { doubleClickZoom: false, inertia: false, keyboard: false },
    pickingRadius: 8,
    // on touch screens, at most 1.5 device pixels per CSS pixel: a 3x phone screen would draw 4x the pixels for
    // little visible gain, and its GPU can't keep up; mouse-driven screens draw at their full resolution
    useDevicePixels: matchMedia('(hover: none) and (pointer: coarse)').matches ? Math.min(devicePixelRatio || 1, 1.5) : true,
    // fatal only when deck never got a GPU device (no WebGL); a later error (a layer's) is logged and drawing goes on
    onError: err => {
      console.error(err)
      if (deck.device) return
      failed = true
      onError?.(err)
    },
    getCursor: ({ isDragging }) => (isDragging ? 'grabbing' : 'grab'),
    onViewStateChange: ({ viewState: vs }) => {
      setView({ ...viewState, ...vs, rotationOrbit: mode === 'chase' ? viewState.rotationOrbit : vs.rotationOrbit })
      if (view().hover) onHover(null)   // a hover card belongs to the old view
    },
    onHover: (info, event) => {
      if (event?.pointerType === 'touch') return
      const onBadge = finishBadges.some(b => Math.hypot(info.x - b[0], info.y - b[1]) <= BADGE_R + 2)
      canvas.title = onBadge ? 'Start / finish line' : ''
      if (lastV && carsScene(lastV)) return   // the cars are hovered from the pointer (below)
      const hit = onBadge ? null : dotOrLine(info)
      if (hit || view().hover) onHover(hit, info.x, info.y)
    },
    // touch taps: a single tap waits until it can't be the first half of a double-tap
    onClick: (info, event) => {
      if (event.pointerType !== 'touch') return
      const t = performance.now(), { x, y } = info
      clearTimeout(tapTimer)
      if (lastTap && t - lastTap.t < DOUBLE_MS && Math.hypot(x - lastTap.x, y - lastTap.y) < DOUBLE_MOVE) {
        lastTap = null
        onHover(null)
        const f = x / canvas.clientWidth   // the skip zones are the outer SKIP_ZONE of each side; the rest plays / pauses
        onDoubleTap(f < SKIP_ZONE ? 'left' : f > 1 - SKIP_ZONE ? 'right' : 'middle')
        return
      }
      lastTap = { x, y, t }
      const hit = hitAt(info)
      tapTimer = setTimeout(() => onTap(hit, x, y), DOUBLE_MS)
    },
    onAfterRender: () => drawOverlay(),
  })

  // the cars scene has no deck layers to pick, so the cars are hovered from the pointer itself
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch' || !lastV || !carsScene(lastV)) return
    const hit = carHit(e.offsetX, e.offsetY)
    canvas.title = ''
    if (hit || view().hover) onHover(hit, e.offsetX, e.offsetY)
  })
  canvas.addEventListener('pointerleave', () => { if (lastV && carsScene(lastV) && view().hover) onHover(null) })

  // a mouse double-click on a line jumps to its moment
  canvas.addEventListener('dblclick', e => {
    const hit = hitOf(deck.pickObject({ x: e.offsetX, y: e.offsetY, radius: 8 }) ?? {})
    if (hit) onLineJump(hit)
  })
  canvas.addEventListener('pointerleave', () => {
    hoverMark(null)
    if (hoveredSlot == null) return
    hoveredSlot = null
    drawOverlay()
  })
  // right-drag pans (deck.gl's controller); no context menu, or it opens and takes the drag
  canvas.addEventListener('contextmenu', e => e.preventDefault())
  canvas.addEventListener('keydown', e => {
    if (!viewState) return
    const tilt = d => setView({ ...viewState, rotationX: clamp(viewState.rotationX + d, 3, 89) })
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
    if (view().hover) onHover(null)
  })
  function zoomBy(f) {
    if (viewState) setView({ ...viewState, zoom: clamp(viewState.zoom + Math.log2(f), viewState.minZoom, viewState.maxZoom) })
  }

  // ---------------------------------------------------------------- the paths (deck.gl layers)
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
  // Is point j on the colored stretch? Every point with Color all laps on; otherwise the lap the racer is on at the
  // replay time. A segment counts by either end, which keeps the line joined across the start/finish line -- unless
  // its end is the plugin's sample exactly at the line (time into lap 0), so the lap starts and ends on the line.
  function onLapPoint(v, racer) {
    if (v.highlightAll) return () => true
    const lap = at(v.race, racer, v.t)?.lap, rows = racer.rows
    const on = i => rows[i]?.lap === lap || (rows[i + 1]?.lap === lap && rows[i + 1].lap_time_ms !== 0)
    return j => (j > 0 && on(Math.floor((j - 1) / SUB))) || on(Math.floor(j / SUB))
  }

  // the dashed ground ring under the track, for a sense of the plane while rotating: RING_DASHES dashes, each 60% of its
  // stretch of the circle
  const RING_DASHES = 64
  // the road's opacities (0-255) in the page's --road color: clear to see, but see-through so the racers' lines on it
  // stay what stands out
  const ROAD_ALPHA = 255, ROAD_RACE_ALPHA = 0, ROAD_EDGE_ALPHA = 255   // trial: solid road, no race-area shade on it
  function groundRing(b) {
    const ringAt = a => { const ang = (a / RING_DASHES) * 2 * Math.PI; return pos(b.cx + Math.cos(ang) * b.rad * 1.08, b.cy - 2, b.cz + Math.sin(ang) * b.rad * 1.08) }
    return Array.from({ length: RING_DASHES }, (_, k) => ({ path: [ringAt(k), ringAt(k + 0.6)] }))
  }

  // The road hides the racers' lines that pass under it (seen from below, or under a bridge): it's depth-tested and
  // the lines are tested against it. It's seated at the lowest car path over it (raceReplay's seatRoad) and drawn
  // ROAD_SINK meters lower (on screen, at any elevation), so those lowest lines lie just on top of it, not in it.
  const ROAD_SINK = 0.3
  const roadPos = p => { const w = pos(p.x, p.y, p.z); w[1] -= ROAD_SINK; return w }

  // The track's road from its route (race.road): per sector, the quad from its line across the road to the next
  // sector's (the last back to the first on a loop), for the safe area or the race area; and the safe area's edges.
  function roadQuads(road, area) {
    return road.flatMap(route => {
      const lines = route[area], count = route.loop ? lines.length : lines.length - 1
      return Array.from({ length: count }, (_, s) => {
        const a = lines[s], b = lines[(s + 1) % lines.length]
        return { polygon: [a.left, a.right, b.right, b.left].map(roadPos) }
      })
    })
  }
  // Where routes meet (a branch leaving the main loop and rejoining it) each one's road runs over the other's: the
  // stretches of an edge that lie on another route's road are left out, so the roads read as one with a fork in it.
  // Each run is a list of route points (meters), cut where it crosses onto another road.
  const JOIN_MARGIN = 0.3   // meters inside another road's edges a point must be to count as on it
  const JOIN_HEIGHT = 3     // meters apart two roads can be in height and still be one surface (not a bridge over it)
  const JOIN_STEPS = 10     // halvings to find where an edge crosses onto another road
  const lerpPoint = (p, q, f) => ({ x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, z: p.z + (q.z - p.z) * f })
  const turn = (a, b, c) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)
  // each stretch of a route's road between two lines across it: its corners (left, right, next right, next left),
  // which way they wind, and its box (x, z) padded by JOIN_MARGIN, to skip the far ones fast
  const quadsOfRoute = route => {
    const lines = route.safe, count = route.loop ? lines.length : lines.length - 1
    return Array.from({ length: count }, (_, s) => {
      const a = lines[s], b = lines[(s + 1) % lines.length], corners = [a.left, a.right, b.right, b.left]
      const xs = corners.map(c => c.x), zs = corners.map(c => c.z)
      return { corners, y: corners.reduce((sum, c) => sum + c.y, 0) / 4,
               winding: Math.sign(turn(a.left, a.right, b.right) + turn(a.left, b.right, b.left)) || 1,
               minX: Math.min(...xs) - JOIN_MARGIN, maxX: Math.max(...xs) + JOIN_MARGIN,
               minZ: Math.min(...zs) - JOIN_MARGIN, maxZ: Math.max(...zs) + JOIN_MARGIN }
    })
  }
  // Is p at least `margin` meters inside the quad's road edges (the lines across the road, shared with the next
  // stretch, always count as inside, or a point on one would fall between two stretches), and at its height?
  const ROAD_EDGE_SIDES = [1, 3]   // corners k -> k + 1 along the road's right edge and back along its left
  function inQuad(q, p, margin) {
    if (p.x < q.minX || p.x > q.maxX || p.z < q.minZ || p.z > q.maxZ || Math.abs(p.y - q.y) > JOIN_HEIGHT) return false
    return q.corners.every((a, k) => {
      const b = q.corners[(k + 1) % 4], length = Math.hypot(b.x - a.x, b.z - a.z)
      const need = ROAD_EDGE_SIDES.includes(k) ? margin : -JOIN_MARGIN
      return length === 0 || (q.winding * turn(a, b, p)) / length >= need
    })
  }
  function edgeRuns(road) {
    const quads = road.map(quadsOfRoute)
    const onOther = (ri, p, margin) => quads.some((qs, rj) => rj !== ri && qs.some(q => inQuad(q, p, margin)))
    // the point between p (off other roads) and q (on one) where the edge crosses
    const crossing = (ri, p, q) => {
      let lo = 0, hi = 1
      for (let k = 0; k < JOIN_STEPS; k++) { const mid = (lo + hi) / 2; if (onOther(ri, lerpPoint(p, q, mid), JOIN_MARGIN)) hi = mid; else lo = mid }
      return lerpPoint(p, q, lo)
    }
    return road.flatMap((route, ri) => ['left', 'right'].flatMap(side => {
      const points = route.safe.map(line => line[side])
      if (route.loop) points.push(points[0])
      if (road.length === 1) return [points]
      const runs = []
      let run = null
      points.forEach((p, k) => {
        const prev = points[k - 1]
        if (onOther(ri, p, JOIN_MARGIN)) {
          if (run) { run.push(crossing(ri, prev, p)); run = null }
          return
        }
        if (!run) runs.push(run = k > 0 ? [crossing(ri, p, prev)] : [])
        run.push(p)
      })
      return runs.filter(r => r.length > 1)
    }))
  }
  function roadEdgesOf(road) {
    return edgeRuns(road).map(run => ({ path: run.map(roadPos) }))
  }
  // The road's thickness, so it reads as a slab and not a sheet seen edge-on: a wall ROAD_THICKNESS meters deep (on
  // screen, at any elevation) down each edge of the drivable area, and across each end of a route that isn't a loop;
  // and a bottom, closing it, so a stretch of road seen from below (a bank raised above the camera by the elevation
  // exaggeration) shows its underside rather than both walls and the top through the open slab.
  const ROAD_THICKNESS = 2
  // reset markers: the ring's radius and its R's size (pixels), and the least of that they're drawn at on screen
  const MARK_RADIUS = 10, MARK_TEXT = 13, MARK_MIN_SCALE = 0.75
  const MARK_ZOOM_GROWTH = 0.15, MARK_MAX_GROWTH = 1.6   // free view: size added per zoom doubling past home, and the most
  const MARK_HOVER_SCALE = 1.6   // a hovered marker's size
  function roadSidesOf(road) {
    const below = p => { const w = roadPos(p); w[1] -= ROAD_THICKNESS; return w }
    const wall = (p, q) => ({ polygon: [roadPos(p), roadPos(q), below(q), below(p)] })
    // the walls follow the edges where they show (edgeRuns); an end on another route's road (a branch rejoining it)
    // gets no wall across it
    const sides = edgeRuns(road).flatMap(run => run.slice(1).map((q, k) => wall(run[k], q)))
    const quads = road.map(quadsOfRoute)
    const endShows = (ri, line) => !quads.some((qs, rj) => rj !== ri && qs.some(q => inQuad(q, lerpPoint(line.left, line.right, 0.5), -JOIN_MARGIN)))
    return [...sides, ...road.flatMap((route, ri) => {
      const lines = route.safe, count = route.loop ? lines.length : lines.length - 1
      const ends = route.loop ? [] : [lines[0], lines.at(-1)].filter(line => endShows(ri, line)).map(line => wall(line.left, line.right))
      const bottom = Array.from({ length: count }, (_, s) => {
        const a = lines[s], b = lines[(s + 1) % lines.length]
        return { polygon: [a.left, a.right, b.right, b.left].map(below), bottom: true }
      })
      return [...ends, ...bottom]
    })]
  }

  function layers(v) {
    if (carsScene(v)) return []   // the cars scene has no lines or dots: nothing below is needed
    const racers = v.race.racers
    if (v.race !== roadFor || v.elevation !== roadElevation) {
      roadFor = v.race; roadElevation = v.elevation
      const road = v.race.road?.routes ?? []
      roadSafe = roadQuads(road, 'safe'); roadRace = roadQuads(road, 'race'); roadEdges = roadEdgesOf(road); roadSides = roadSidesOf(road)
    }
    // a racer's lines show unless hidden by the viewer, or the racer has quit by the replay time
    const quitBy = r => r.quitAt != null && v.t >= r.quitAt
    const shown = r => !v.hiddenLines.has(r.slot) && !quitBy(r)
    const ci = racers.findIndex(r => r.slot === v.compare), fi = racers.findIndex(r => r.slot === v.focus)
    // gray paths: rebuilt (and re-sent to the GPU) only when what's shown changes, not every frame
    const gk = [v.race.end, v.elevation, v.focus, v.compare, v.inactivePaths, v.allLaps, v.highlightAll, [...v.hiddenLines],
                racers.filter(quitBy).map(r => r.slot)].join('|')
    if (gk !== grayKey) {
      grayKey = gk
      grayRuns = racers.flatMap((r, ri) => (shown(r) && wholePath(v, r) ? runsOf(r, ri) : []))
    }
    // colored laps (compare first and wider, then focus on top and narrower, so the compare line rims the focus where
    // they overlap): rebuilt when a lap changes or the coloring does
    const lapOf = ri => (ri >= 0 ? at(v.race, racers[ri], v.t)?.lap : null)
    const lk = [gk, lapOf(ci), lapOf(fi), v.traceMode, v.scaleMax, token('--ramp-hi'), token('--ramp2-hi')].join('|')
    if (lk !== lapKey) {
      lapKey = lk
      const laps = [[ci, '--ramp2-lo', '--ramp2-hi', 8], [fi, '--ramp-lo', '--ramp-hi', 6]].filter(([ri]) => ri >= 0 && shown(racers[ri]))
      lapRuns = laps.flatMap(([ri, lo, hi, width]) => {
        const racer = racers[ri], lo4 = rgba(token(lo)), hi4 = rgba(token(hi))
        const val = i => { const s = racer.rows[i]; return s ? traceValue(v.traceMode, s) : null }
        return runsOf(racer, ri, onLapPoint(v, racer)).map(run => ({
          ...run, width,
          colors: run.path.map((_, k) => {
            const j = run.start + k, i = Math.floor(j / SUB), va = val(i) ?? 0, vb = val(i + 1) ?? va
            return mixRgba(lo4, hi4, Math.min(1, (va + (vb - va) * ((j % SUB) / SUB)) / v.scaleMax))
          }),
        }))
      })
      // a racer whose gray path is off keeps its wide gray border under the colored lap, so it stands out
      borderRuns = lapRuns.filter(run => !wholePath(v, racers[run.ri]))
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

    const line = (id, data, props) => new PathLayer({
      id, data, getPath: d => d.path, widthUnits: 'pixels', jointRounded: true, capRounded: true,
      billboard: true,                       // each line faces the camera, so it keeps its width from any angle
      // painted in layer order (no depth written, so lines don't hide each other), but hidden behind the road
      parameters: { depthCompare: 'less-equal', depthWriteEnabled: false },
      ...props,
    })
    // a racer's line: its widths scaled with zoom (lineScale), never under a pixel
    const scale = lineScale()
    const racerLine = (id, data, props) => line(id, data, { widthScale: scale, widthMinPixels: 1, ...props })
    const grid = rgba(token('--grid')), other = rgba(token('--other')), bg = rgba(token('--bg')), onOther = rgba(token('--on-other'))
    // Reset markers, each racer's on top of their own line (which ends at the marker's edge, not across the R) and
    // under every line drawn after it: where the car was taken from, a hollow ring with a gray R; where it was put back,
    // the inverse, a gray disc with a white R.
    // deck.gl draws a billboard's pixel size true only at the camera's focal distance (the orbit's center), scaled by
    // that over the marker's own depth: from the low follow and chase cameras, a marker down the track (2-3x deeper
    // than the car the camera orbits) shrinks to a speck. The shrink with depth is kept, but each marker is grown back
    // to at least MARK_MIN_SCALE of its size. In the free view they also grow a little as it zooms in past the home view
    // (MARK_ZOOM_GROWTH per doubling, up to MARK_MAX_GROWTH), so they keep up with the road and lines growing around them.
    const vp = deck.getViewports()[0], m = vp?.viewProjectionMatrix
    const growth = mode === 'free' && viewState ? clamp(1 + MARK_ZOOM_GROWTH * (viewState.zoom - baseZoom), 1, MARK_MAX_GROWTH) : 1
    const depthScale = p => Math.max(1, MARK_MIN_SCALE * (m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]) / vp.focalDistance)
    const markScale = p => growth * (m ? depthScale(p) : 1)
    const viewKey = m ? m.join() + growth : ''
    // the hovered marker grows like a hovered car's dot (stepMarks)
    const grown = d => markGrowth.get(markKey(d)) ?? 1
    const growthKey = [...markGrowth].join()
    const markers = (id, data) => [
      new ScatterplotLayer({
        id: `${id}-dots`, data, getPosition: d => d.p, radiusUnits: 'pixels', getRadius: d => MARK_RADIUS * markScale(d.p) * grown(d), billboard: true,
        getFillColor: d => (d.landing ? other : bg), stroked: true, getLineColor: other, lineWidthUnits: 'pixels', getLineWidth: 2,
        pickable: true, parameters: { depthCompare: 'always' },
        updateTriggers: { getFillColor: [other, bg], getRadius: [viewKey, growthKey] },
      }),
      new TextLayer({
        id: `${id}-r`, data, getPosition: d => d.p, getText: () => 'R', characterSet: ['R'], getSize: d => MARK_TEXT * markScale(d.p) * grown(d),
        fontFamily: token('--body'), fontWeight: 700, getColor: d => (d.landing ? onOther : other), parameters: { depthCompare: 'always' },
        updateTriggers: { getColor: [other, onOther], getSize: [viewKey, growthKey] },
      }),
    ]
    // the road: quads across it, triangulated in 3D (the map's up is y, so a flat 2D triangulation would see each quad
    // edge-on), writing depth so it hides the lines under it (see ROAD_SINK)
    const roadColor = rgba(token('--road'))
    // the road's walls and bottom: its color darkened, the bottom most, so the slab's top, sides and underside read apart
    const ROAD_SIDE_SHADE = 0.7, ROAD_BOTTOM_SHADE = 0.25
    const shade = f => roadColor.map((c, i) => (i < 3 ? Math.round(c * f) : 255))
    const roadSideColor = shade(ROAD_SIDE_SHADE), roadBottomColor = shade(ROAD_BOTTOM_SHADE)
    const roadArea = (id, data, color) => new SolidPolygonLayer({
      id, data, getPolygon: d => d.polygon, getFillColor: color, _full3d: true, material: false,
      parameters: { depthCompare: 'less-equal', depthWriteEnabled: true }, updateTriggers: { getFillColor: [roadColor.join()] },
    })
    const marksOf = ri => resetMarks.filter(m => m.ri === ri)
    const lapRunsOf = ri => lapRuns.filter(run => run.ri === ri)
    // on the land, the land draws the road (and there's no plane to ring)
    if (landShown) return racerLines()
    return [
      // the ring: the page's ink a little stronger than its --line rules (.3 vs .18)
      line('ground-ring', groundRing(v.race.bounds), { getColor: rgba(token('--line')).with(3, 77), getWidth: 1, capRounded: false }),
      // the road under everything else: the drivable (safe) area, the race area a shade darker inside it, and edges
      roadArea('road-sides', roadSides, d => (d.bottom ? roadBottomColor : roadSideColor)),
      roadArea('road-safe', roadSafe, roadColor.with(3, ROAD_ALPHA)),
      roadArea('road-race', roadRace, roadColor.with(3, ROAD_RACE_ALPHA)),
      line('road-edges', roadEdges, { getColor: roadColor.with(3, ROAD_EDGE_ALPHA), getWidth: 1.5, updateTriggers: { getColor: [roadColor.join()] } }),
      ...racerLines(),
    ]
    // shortcut: no drop shadow under the colored laps (a translucent wide line darkens wherever it overlaps itself on
    // the GPU); add one as a separate soft-edged layer if it's missed
    function racerLines() { return [
      racerLine('gray-band', grayRuns, { getColor: grid, getWidth: 14, pickable: true }),
      racerLine('lap-border', borderRuns, { getColor: grid, getWidth: 14, pickable: true }),
      racerLine('gray-line', grayRuns, { getColor: rgba(token('--other')), getWidth: 2.5 }),
      ...markers('reset-others', resetMarks.filter(m => m.ri !== ci && m.ri !== fi)),
      // both casings first, so the compare lap (wider) still rims the focus lap where they overlap
      racerLine('lap-casing', lapRuns, { getColor: bg, getWidth: d => d.width + 3 }),
      racerLine('lap-compare', lapRunsOf(ci), { getColor: d => d.colors, getWidth: d => d.width, pickable: true }),
      ...markers('reset-compare', marksOf(ci)),
      racerLine('lap-focus', lapRunsOf(fi), { getColor: d => d.colors, getWidth: d => d.width, pickable: true }),
      ...markers('reset-focus', marksOf(fi)),
    ] }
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
    const sample = at(v.race, v.race.racers[ri], tt), p = hasPos(sample) && toScreen(sample.x, sample.y, sample.z)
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
    const v = lastV
    if (landShown) {
      land.render(deck.getViewports()[0], { t: v.t, focus: v.focus, compare: v.compare, hidden: v.hiddenDots, cars: v.scene === 'cars' })
    }
    if (!v?.race || !deck.getViewports()[0]) return
    ctx.lineJoin = ctx.lineCap = 'round'
    drawFinish()
    if (v.hover && !hoveredMark) ring(v, v.hover.ri, v.hover.tt, token('--fg'), false)   // a marker is its own mark
    for (const m of v.chartMarks ?? []) ring(v, m.ri, m.tt, token(m.color), true)
    // cars, focus and compare last so they sit on top
    const colors = { ground: token('--bg'), fg: token('--fg'), muted: token('--muted'), accent: token('--accent'), other: token('--other'), font: token('--body') }
    stepDotScales(v)
    const rank = racer => (scaleOf(racer) > 1 ? 3 : racer.slot === v.focus ? 2 : racer.slot === v.compare ? 1 : 0)
    ;[...v.race.racers].sort((a, b) => rank(a) - rank(b)).forEach(racer => drawCar(v, racer, colors))
    for (const b of finishBadges) drawFinishBadge(colors, b)
  }

  // ---------------------------------------------------------------- draw
  function draw() {
    const v = view()   // read in full, so the page's watchEffect sees every input
    if (failed) return
    lastV = v
    if (!v.race) { landShown = false; land?.hide(); deck.setProps({ layers: [] }); drawOverlay(); return }
    elevation = v.elevation
    setPadding(v.area)
    landShown = !!(land && v.race.road)
    if (landShown) land.show({ race: v.race, elevation: v.elevation, dark: v.dark })
    else land?.hide()
    if (v.race !== race) {   // a new race: fresh camera on its track
      race = v.race
      finish = finishLine(v.race)
      grayKey = lapKey = ''
      setView(homeView(v))
    } else if (mode !== 'free') {
      setView(viewState)   // follow / chase: the car moved
    }
    deck.setProps({ layers: layers(v) })
    // One render per change, deck's now: its onAfterRender draws the land and the overlay through the same camera (the
    // cars move every frame). Drawing them here as well drew the land twice whenever deck also redrew on its own.
    if (deck.isInitialized) deck.redraw('replay frame')
    else drawOverlay()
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
      paddingKey = ''
      draw()
    },
    reset() { if (lastV?.race) setView(homeView(lastV)) },
    // let go of the GPU: a browser allows only a few WebGL contexts at once, and each map holds two
    dispose() {
      failed = true   // no more drawing
      land?.dispose()
      deck.finalize()
    },
  }
}
