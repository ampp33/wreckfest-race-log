// The race replay's 3D track map. A canvas has no DOM for Vue to render, so the drawing and the orbit camera
// (drag to rotate, shift-drag to pan, scroll/keys to zoom) live here.
//
// createReplayMap(canvas, { view, onHover }):
//   view()  -> what to draw, read fresh on every draw: { race, t, focus, compare, traceMode, inactivePaths, allLaps, highlightAll, scaleMax,
//              hiddenLines, hiddenDots, labeled, hover, chartMarks: [{ ri, tt, color }], elevation, fmtSpeed (km/h -> text), area: { cx, cy, w, h } }.
//              Because draw() reads it, wrapping draw() in a Vue watchEffect redraws whenever any of it changes.
//   onHover(hit, x, y) -> called with { ri, tt } (racer index, exact time) under the mouse, or null.
//   onTap(hit, x, y) -> a touch tap (once it can't be the first half of a double-tap): the line moment under it, or null.
//   onDoubleTap(zone) -> a touch double-tap: on the map's 'left' or 'right' sixth (the skip zones), or else 'middle'.
// Colors come from the canvas's CSS custom properties (--s1, --ramp-lo, ...), so the page's tokens rule.
import { SUB, at, hasPos, maxSlip, gearTxt, clamp, lapCrossings } from './raceReplay.js'
import flagSvg from '../assets/icons/flag.svg?raw'

// Where the start/finish line is, from every racer's lap crossings: placed at the median crossing point (a mean gets
// dragged off the road by the odd stray crossing, e.g. a car mid-reset) and turned across the median direction of
// travel. Cars bunch on the racing line, though, so the median isn't mid-road: the line is then slid across and sized
// to the band every racer's drawn path covers there. null for a race with no completed laps (point to point).
const median = xs => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const quantile = (sorted, f) => sorted[Math.round(f * (sorted.length - 1))]
export function finishLine(race) {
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
  return { c, dx, dz, half }   // center, unit direction of travel, half the road's width there
}

export function createReplayMap(canvas, { view, onHover, onDoubleTap, onTap }) {
  const ctx = canvas.getContext('2d')
  // yaw turns around the vertical axis, pitch is the look-down angle; mode: free | follow | chase
  const cam = { yaw: 0, pitch: 1.0, zoom: 1, px: 0, py: 0, mode: 'free', tgt: null }
  const clampPitch = p => clamp(p, 0.05, 1.55)
  let VW = 0, VH = 0                      // canvas size (CSS px)
  let area = { cx: 0, cy: 0, w: 1, h: 1 } // where the view is centered, and the open area's size
  let bounds = null, elevation = 3, lastRace = null, finish = null, finishBadges = []   // [[x, y]] on screen, for hover
  let screenCurves = []                   // each racer's dense curve projected to the screen, for hover picking

  const token = name => getComputedStyle(canvas).getPropertyValue(name).trim()

  // blend two "#rrggbb" colors, f = 0..1 (canvas strokes can't use CSS color-mix)
  function mix(a, b, f) {
    const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))
    const A = rgb(a), B = rgb(b)
    return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * f)).join(',')})`
  }

  function resetView() {
    Object.assign(cam, cam.mode === 'chase' ? { pitch: 0.3, zoom: 6 } : { yaw: 0, pitch: 1.0, zoom: 1, px: 0, py: 0 })
  }

  function sizeCanvas() {
    const dpr = devicePixelRatio || 1
    VW = canvas.clientWidth
    VH = canvas.clientHeight
    canvas.width = Math.round(VW * dpr)
    canvas.height = Math.round(VH * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  // world (x, y, z) -> screen [x, y], or null when behind the camera
  function project(x, y, z) {
    const c = cam.tgt || { x: bounds.cx, y: bounds.cy, z: bounds.cz }
    const dx = x - c.x, dy = (y - c.y) * elevation
    const dz = c.z - z   // the game is left-handed (z forward): flip z or the track renders mirrored
    const cyw = Math.cos(cam.yaw), syw = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch)
    const x1 = dx * cyw - dz * syw, z1 = dx * syw + dz * cyw
    const y2 = dy * cp - z1 * sp, depth = dy * sp + z1 * cp   // depth > 0 = towards the camera
    // chase: zoom dollies the camera in (real perspective); otherwise a fixed, distant camera
    const dist = (bounds.rad * 3.2) / (cam.mode === 'chase' ? cam.zoom : 1)
    if (dist - depth < dist * 0.05) return null
    const scale = (Math.min(area.w, area.h) / (2.15 * bounds.rad)) * cam.zoom * (dist / (dist - depth))
    return [area.cx + cam.px + x1 * scale, area.cy + cam.py - y2 * scale]
  }

  // stroke-ready path through screen points, broken at nulls
  function path(points) {
    ctx.beginPath()
    let penDown = false
    for (const p of points) {
      if (!p) { penDown = false; continue }
      if (penDown) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1])
      penDown = true
    }
  }

  // follow / chase: center on the focus car; chase also turns to its direction of travel (over a 2 s window)
  function aimCamera(v, F) {
    const fr = cam.mode !== 'free' && F ? at(v.race, F, v.t) : null
    cam.tgt = hasPos(fr) ? { x: fr.x, y: fr.y, z: fr.z } : null
    if (!cam.tgt) return
    cam.px = 0
    cam.py = cam.mode === 'chase' ? area.h * 0.18 : 0
    if (cam.mode !== 'chase') return
    const a = at(v.race, F, Math.max(0, v.t - 1)), b = at(v.race, F, Math.min(v.race.end, v.t + 1))
    if (a && b && Math.hypot(b.x - a.x, b.z - a.z) > 0.5) cam.yaw = Math.atan2(-(b.x - a.x), b.z - a.z)
  }

  // A test for a racer: is segment i -> i+1 colored? Every segment with Color all laps on; otherwise only the
  // lap they're on at the replay time. Either end counting keeps the colored line joined across the start/finish
  // line. (The lap is looked up once, not per segment.)
  function currentLapTest(v, racer) {
    if (v.highlightAll) return () => true
    const lap = at(v.race, racer, v.t)?.lap
    return i => racer.rows[i]?.lap === lap || racer.rows[i + 1]?.lap === lap
  }

  // Is a racer's whole path drawn in gray? Focus/compare with Show (or Color) all laps, everyone else with
  // Inactive racer paths.
  const wholePath = (v, racer) => (racer.slot === v.focus || racer.slot === v.compare ? v.allLaps || v.highlightAll : v.inactivePaths)

  // When a racer's gray path isn't drawn, its wide dark border is still drawn under their colored lap, so it stands out.
  function lapPath(v, ri) {
    const onLap = currentLapTest(v, v.race.racers[ri])
    path(screenCurves[ri].map((p, j) => ((j > 0 && onLap(Math.floor((j - 1) / SUB))) || onLap(Math.floor(j / SUB)) ? p : null)))
  }

  function drawLapBorder(v, ri) {
    lapPath(v, ri)
    ctx.strokeStyle = token('--grid')
    ctx.lineWidth = 14
    ctx.stroke()
  }

  // The start/finish line as a 3D object: a checkered mat lying on the road, each square a world-space quad run
  // through project(), so it foreshortens and turns with the camera. See-through and over every racing line, so it's
  // always visible without hiding them. Zoomed far out it's scaled up about its center (same shape and perspective)
  // until it's FINISH_MIN_PX across, or it would shrink to nothing.
  const FINISH_MIN_PX = 40, FINISH_REACH = 1.8, FINISH_SQUARE = 1.2   // reach: × the road's width; square: meters
  function drawFinish() {
    finishBadges = []
    if (!finish) return
    const { c, dx, dz } = finish, ax = -dz, az = dx   // across the road
    const y = c.y + 0.3                              // a hair above the surface
    const at = (u, w) => project(c.x + ax * u + dx * w, y, c.z + az * u + dz * w)   // u across, w along, meters
    let half = finish.half * FINISH_REACH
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
    // a badge just past each end of the mat on screen; drawn later, over the cars (drawFinishBadges)
    const [p, q] = [at(-half, 0), at(half, 0)]
    if (!p || !q) return
    const d = Math.max(1, Math.hypot(q[0] - p[0], q[1] - p[1])), ux = (q[0] - p[0]) / d, uy = (q[1] - p[1]) / d, gap = BADGE_R + 6
    finishBadges = [[p[0] - ux * gap, p[1] - uy * gap], [q[0] + ux * gap, q[1] + uy * gap]]
  }

  // A racer-style bubble with a checkered flag in it, marking the start/finish line (hover: canvas title).
  const BADGE_R = 12
  let flag = null   // { color, img }: the flag icon as an image in the badge's color (remade when the theme flips)
  function drawFinishBadges(colors) {
    for (const b of finishBadges) drawFinishBadge(colors, b)
  }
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
      img.onload = () => draw()
      // fixed size too: Firefox won't draw an SVG image that has only percentage dimensions
      const svg = flagSvg.replaceAll('currentColor', colors.ground).replace('width="100%" height="100%"', 'width="24" height="24"')
      img.src = 'data:image/svg+xml,' + encodeURIComponent(svg)
      flag = { color: colors.ground, img }
    }
    if (flag.img.complete) ctx.drawImage(flag.img, x - 8.5, y - 8, 16, 16)
  }

  // A racer's current lap (at the replay time), colored by slip or speed on the fixed scale, on a
  // background-colored casing with a soft shadow (map-route style) so it lifts off the track.
  function drawTrace(v, ri, lo, hi, width) {
    const racer = v.race.racers[ri], pts = screenCurves[ri], rows = racer.rows
    const vals = rows.map(sample => sample && (v.traceMode === 'slip' ? maxSlip(sample) : sample.speed_kmh))
    const onLap = currentLapTest(v, racer)
    lapPath(v, ri)
    ctx.save()
    ctx.shadowColor = 'rgba(0, 0, 0, .35)'
    ctx.shadowBlur = 8
    ctx.shadowOffsetY = 2
    ctx.strokeStyle = token('--bg')
    ctx.lineWidth = width + 3
    ctx.stroke()
    ctx.restore()
    ctx.lineWidth = width
    for (let j = 1; j < pts.length; j++) {
      if (!pts[j - 1] || !pts[j]) continue
      const i = Math.floor((j - 1) / SUB)
      if (!onLap(i)) continue
      const f = (((j - 1) % SUB) + 0.5) / SUB, va = vals[i] ?? 0, vb = vals[i + 1] ?? va
      ctx.strokeStyle = mix(lo, hi, Math.min(1, (va + (vb - va) * f) / v.scaleMax))
      ctx.beginPath()
      ctx.moveTo(...pts[j - 1])
      ctx.lineTo(...pts[j])
      ctx.stroke()
    }
  }

  function drawCar(v, racer, colors) {
    if (v.hiddenDots?.has(racer.slot)) return   // and with it, the label
    const sample = at(v.race, racer, v.t)
    if (!hasPos(sample)) return
    const role = racer.slot === v.focus ? '--s1' : racer.slot === v.compare ? '--s2' : '--other'
    const rad = role === '--other' ? 11 : 14
    const p = project(sample.x, sample.y, sample.z)
    if (!p) return
    const [x, y] = p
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

    if (!v.labeled.has(racer.slot)) return
    const lx = x + rad + 5, s = maxSlip(sample)
    const tag = (text, ly, font, color) => {
      ctx.font = font
      ctx.textAlign = 'left'
      ctx.lineWidth = 3
      ctx.strokeStyle = colors.ground
      ctx.strokeText(text, lx, ly)
      ctx.fillStyle = color
      ctx.fillText(text, lx, ly)
    }
    const slip = s == null ? '—' : Math.round(s * 100) + '%'
    tag(racer.name, y - rad, `700 14px ${colors.font}`, colors.fg)
    tag(`${sample.speed_kmh == null ? '—' : v.fmtSpeed(sample.speed_kmh)} · G${gearTxt(sample.gear)} · ${slip} slip`, y - rad + 16, `500 12.5px ${colors.font}`, colors.muted)
  }

  function draw() {
    const v = view()
    if (VW !== canvas.clientWidth || VH !== canvas.clientHeight) sizeCanvas()
    ctx.clearRect(0, 0, VW, VH)
    if (!v.race) return
    if (v.race !== lastRace) {   // a new race: fresh camera on its track
      lastRace = v.race
      bounds = v.race.bounds
      finish = finishLine(v.race)
      resetView()
    }
    area = v.area
    elevation = v.elevation
    const racers = v.race.racers, shown = racer => !v.hiddenLines.has(racer.slot)
    ctx.lineJoin = ctx.lineCap = 'round'
    aimCamera(v, racers.find(racer => racer.slot === v.focus))
    screenCurves = racers.map(racer => racer.dense.map(p => p && project(p.x, p.y, p.z)))

    // dashed ground ring under the track, for a sense of the plane while rotating
    path(Array.from({ length: 65 }, (_, a) => {
      const ang = (a / 64) * 2 * Math.PI
      return project(bounds.cx + Math.cos(ang) * bounds.rad * 1.08, bounds.cy - 2, bounds.cz + Math.sin(ang) * bounds.rad * 1.08)
    }))
    ctx.strokeStyle = token('--line')
    ctx.lineWidth = 1
    ctx.setLineDash([4, 6])
    ctx.stroke()
    ctx.setLineDash([])

    // whole paths, faint: together they draw the track (see wholePath for whose)
    for (const [color, width] of [[token('--grid'), 14], [token('--other'), 2.5]]) {
      ctx.strokeStyle = color
      ctx.lineWidth = width
      screenCurves.forEach((pts, ri) => { if (shown(racers[ri]) && wholePath(v, racers[ri])) { path(pts); ctx.stroke() } })
    }

    // compare first and wider, then focus on top and narrower, so the compare line still rims the focus where they overlap
    const ci = racers.findIndex(racer => racer.slot === v.compare), fi = racers.findIndex(racer => racer.slot === v.focus)
    // borders first (when their gray path is off), so neither racer's border covers the other's colored line
    ;[ci, fi].forEach(ri => { if (ri >= 0 && shown(racers[ri]) && !wholePath(v, racers[ri])) drawLapBorder(v, ri) })
    if (ci >= 0 && shown(racers[ci])) drawTrace(v, ci, token('--ramp2-lo'), token('--ramp2-hi'), 8)
    if (fi >= 0 && shown(racers[fi])) drawTrace(v, fi, token('--ramp-lo'), token('--ramp-hi'), 6)
    drawFinish()

    // hovered moment: a ring where that racer was then
    if (v.hover) {
      const sample = at(v.race, racers[v.hover.ri], v.hover.tt), p = hasPos(sample) && project(sample.x, sample.y, sample.z)
      if (p) {
        ctx.beginPath()
        ctx.arc(p[0], p[1], 9, 0, 7)
        ctx.strokeStyle = token('--fg')
        ctx.lineWidth = 2
        ctx.stroke()
      }
    }

    // the moment hovered on a chart: a ring in each charted racer's color, on a background-colored halo
    for (const m of v.chartMarks ?? []) {
      const sample = at(v.race, racers[m.ri], m.tt), p = hasPos(sample) && project(sample.x, sample.y, sample.z)
      if (!p) continue
      ctx.beginPath()
      ctx.arc(p[0], p[1], 9, 0, 7)
      ctx.strokeStyle = token('--bg')
      ctx.lineWidth = 6
      ctx.stroke()
      ctx.strokeStyle = token(m.color)
      ctx.lineWidth = 3
      ctx.stroke()
    }

    // cars, focus and compare last so they sit on top
    const colors = { ground: token('--bg'), fg: token('--fg'), muted: token('--muted'), font: token('--body') }
    const rank = racer => (racer.slot === v.focus ? 2 : racer.slot === v.compare ? 1 : 0)
    ;[...racers].sort((a, b) => rank(a) - rank(b)).forEach(racer => drawCar(v, racer, colors))
    drawFinishBadges(colors)
  }

  // redraw after a camera change; a hover card belongs to the old view, so drop it (that redraws too)
  const changed = () => (view().hover ? onHover(null) : draw())

  // ---------------------------------------------------------------- hover
  // The closest point on any visible line, within radius px (14 for a mouse): every shown racer's whole gray path, plus the
  // focus/compare racers' colored laps. The curve has SUB points a second, so
  // segment j at fraction u is (j % SUB + u) / SUB of the way from sample floor(j / SUB) to the next.
  function pick(mx, my, radius = 14) {
    const v = view()
    if (!v.race) return null
    let best = null, bestD = radius * radius
    screenCurves.forEach((pts, ri) => {
      const racer = v.race.racers[ri]
      if (v.hiddenLines.has(racer.slot)) return
      const whole = wholePath(v, racer)
      if (!whole && racer.slot !== v.focus && racer.slot !== v.compare) return
      const onLap = currentLapTest(v, racer)
      for (let j = 0; j + 1 < pts.length; j++) {
        const a = pts[j], b = pts[j + 1]
        if (!a || !b) continue
        if (!whole && !onLap(Math.floor(j / SUB))) continue
        const dx = b[0] - a[0], dy = b[1] - a[1], len2 = dx * dx + dy * dy
        const u = len2 ? clamp(((mx - a[0]) * dx + (my - a[1]) * dy) / len2, 0, 1) : 0
        const qx = a[0] + u * dx - mx, qy = a[1] + u * dy - my, d = qx * qx + qy * qy
        if (d >= bestD) continue
        bestD = d
        const i = Math.floor(j / SUB), f = (j % SUB + u) / SUB, T = v.race.T
        best = { ri, tt: T[i] + f * ((T[i + 1] ?? T[i]) - T[i]) }
      }
    })
    return best
  }

  // ---------------------------------------------------------------- camera input
  // Mouse: drag rotates (shift- or right-drag pans), the wheel zooms, hovering a line shows that moment.
  // Touch: one finger rotates; two fingers pan (their midpoint) and pinch-zoom (their spread) at once. A tap shows the
  // moment under it (onTap, once it can't be the first half of a double-tap); a double-tap is onDoubleTap(zone).
  const local = e => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top } }
  // drag right turns the track right; chase owns the heading, follow/chase own the center
  function rotateFrom(start, dx, dy) {
    if (cam.mode !== 'chase') cam.yaw = start.yaw - dx * 0.008
    cam.pitch = clampPitch(start.pitch + dy * 0.008)
  }
  function panBy(dx, dy) {
    if (cam.mode !== 'free') return
    cam.px += dx
    cam.py += dy
  }
  // zoom by f, keeping the point under (mx, my) where it is
  function zoomAt(f, mx = area.cx, my = area.cy) {
    const z = clamp(cam.zoom * f, 0.3, 40)
    f = z / cam.zoom
    cam.zoom = z
    cam.px = mx - area.cx - (mx - area.cx - cam.px) * f
    cam.py = my - area.cy - (my - area.cy - cam.py) * f
  }
  const zoomBy = (f, mx, my) => { zoomAt(f, mx, my); changed() }

  // mouse (and pen)
  let drag = null   // { x, y, yaw, pitch, pan, lx, ly }: where the drag started, the camera then, the last position
  function mouseDown(e) {
    drag = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, yaw: cam.yaw, pitch: cam.pitch, pan: e.shiftKey || e.button === 2 }
    canvas.setPointerCapture(e.pointerId)
    canvas.classList.add('dragging')
  }
  function mouseMove(e) {
    if (!drag) {
      const { x, y } = local(e)
      const onBadge = finishBadges.some(b => Math.hypot(x - b[0], y - b[1]) <= BADGE_R + 2)
      canvas.title = onBadge ? 'Start / finish line' : ''
      onHover(onBadge ? null : pick(x, y), x, y)
      return
    }
    if (drag.pan && cam.mode === 'free') panBy(e.clientX - drag.lx, e.clientY - drag.ly)   // (pan-drag rotates in follow/chase)
    else rotateFrom(drag, e.clientX - drag.x, e.clientY - drag.y)
    drag.lx = e.clientX
    drag.ly = e.clientY
    changed()
  }
  function mouseUp() {
    drag = null
    canvas.classList.remove('dragging')
  }

  // touch
  const fingers = new Map()   // pointerId -> { x, y } in canvas pixels
  let one = null              // one-finger rotate: { x, y, t, yaw, pitch, tap }, tap while it hasn't moved
  let two = null              // two-finger gesture: last { mx, my, spread }
  let lastTap = null          // { x, y, t }, for double-taps
  let tapTimer = null
  const TAP_MOVE = 10, TAP_MS = 300, DOUBLE_MS = 320, DOUBLE_MOVE = 40, TAP_RADIUS = 24   // a finger gets a bigger pick radius
  const SKIP_ZONE = 1 / 6   // each side's double-tap skip zone, as a fraction of the map's width (the page's flash matches)
  const pair = () => { const [a, b] = [...fingers.values()]; return { mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, spread: Math.hypot(a.x - b.x, a.y - b.y) } }
  const startOne = (p, tap) => { one = { x: p.x, y: p.y, t: performance.now(), yaw: cam.yaw, pitch: cam.pitch, tap } }
  function touchDown(e) {
    canvas.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, local(e))
    if (fingers.size === 1) startOne(local(e), true)
    else if (fingers.size === 2) { one = null; two = pair() }   // a second finger makes it pan + pinch, never a tap
  }
  function touchMove(e) {
    if (!fingers.has(e.pointerId)) return
    fingers.set(e.pointerId, local(e))
    if (two && fingers.size >= 2) {
      const now = pair()
      panBy(now.mx - two.mx, now.my - two.my)
      if (two.spread > 0 && now.spread > 0) zoomAt(now.spread / two.spread, now.mx, now.my)
      two = now
    } else if (one && fingers.size === 1) {
      const p = local(e), dx = p.x - one.x, dy = p.y - one.y
      if (one.tap && Math.hypot(dx, dy) < TAP_MOVE) return
      one.tap = false
      rotateFrom(one, dx, dy)
    } else return
    changed()
  }
  function touchUp(e) {
    if (!fingers.has(e.pointerId)) return
    const p = fingers.get(e.pointerId)
    fingers.delete(e.pointerId)
    if (fingers.size === 1) { two = null; startOne([...fingers.values()][0], false); return }   // back to rotating, no jump
    if (fingers.size) return
    const wasTap = one?.tap && e.type === 'pointerup' && performance.now() - one.t < TAP_MS
    one = two = null
    if (!wasTap) return
    const t = performance.now()
    clearTimeout(tapTimer)
    if (lastTap && t - lastTap.t < DOUBLE_MS && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < DOUBLE_MOVE) {
      lastTap = null
      onHover(null)
      const f = p.x / canvas.clientWidth   // the skip zones are the outer SKIP_ZONE of each side; the rest plays / pauses
      onDoubleTap(f < SKIP_ZONE ? 'left' : f > 1 - SKIP_ZONE ? 'right' : 'middle')
      return
    }
    lastTap = { x: p.x, y: p.y, t }
    tapTimer = setTimeout(() => onTap(pick(p.x, p.y, TAP_RADIUS), p.x, p.y), DOUBLE_MS)   // picked then: the view may have moved
  }

  const byPointer = (mouse, touch) => e => (e.pointerType === 'touch' ? touch : mouse)(e)
  canvas.addEventListener('pointerdown', byPointer(mouseDown, touchDown))
  canvas.addEventListener('pointermove', byPointer(mouseMove, touchMove))
  canvas.addEventListener('pointerup', byPointer(mouseUp, touchUp))
  canvas.addEventListener('pointercancel', byPointer(mouseUp, touchUp))
  // (a lifted finger also "leaves", which would drop the card its tap just opened)
  canvas.addEventListener('pointerleave', byPointer(() => { if (!drag && view().hover) onHover(null) }, () => {}))
  canvas.addEventListener('contextmenu', e => e.preventDefault())
  canvas.addEventListener('wheel', e => {
    e.preventDefault()
    const p = local(e)
    zoomBy(Math.exp(-e.deltaY * 0.0015), p.x, p.y)
  }, { passive: false })
  canvas.addEventListener('keydown', e => {
    const keys = {
      // Left / Right are the page's 5 s skip
      ArrowUp: () => { cam.pitch = clampPitch(cam.pitch + 0.08) },
      ArrowDown: () => { cam.pitch = clampPitch(cam.pitch - 0.08) },
      '+': () => zoomBy(1.3),
      '=': () => zoomBy(1.3),
      '-': () => zoomBy(1 / 1.3),
    }
    const act = keys[e.key]
    if (!act) return
    e.preventDefault()
    act()
    draw()
  })

  function setMode(mode) {
    const was = cam.mode
    cam.mode = mode
    if (mode === 'chase') Object.assign(cam, { pitch: 0.3, zoom: Math.max(cam.zoom, 6) })   // low and close behind the car
    else if (was === 'chase') resetView()
    if (mode === 'free') cam.tgt = null
    changed()
  }

  return {
    draw,
    zoomBy,
    setMode,
    reset() { resetView(); draw() },
  }
}
