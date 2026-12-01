// The race replay's 3D track map. A canvas has no DOM for Vue to render, so the drawing and the orbit camera
// (drag to rotate, shift-drag to pan, scroll/keys to zoom) live here.
//
// createReplayMap(canvas, { view, onHover }):
//   view()  -> what to draw, read fresh on every draw: { race, t, focus, compare, traceMode, greyLines, scaleMax,
//              hiddenLines, labelled, showLabels, hover, chartMarks: [{ ri, tt, color }], elevation, fmtSpeed (km/h -> text), area: { cx, cy, w, h } }.
//              Because draw() reads it, wrapping draw() in a Vue watchEffect redraws whenever any of it changes.
//   onHover(hit, x, y) -> called with { ri, tt } (racer index, exact time) under the pointer, or null.
// Colours come from the canvas's CSS custom properties (--s1, --ramp-lo, ...), so the page's tokens rule.
import { SUB, at, hasPos, maxSlip, gearTxt, clamp } from './raceReplay.js'

export function createReplayMap(canvas, { view, onHover }) {
  const ctx = canvas.getContext('2d')
  // yaw turns around the vertical axis, pitch is the look-down angle; mode: free | follow | chase
  const cam = { yaw: 0, pitch: 1.0, zoom: 1, px: 0, py: 0, mode: 'free', tgt: null }
  const clampPitch = p => clamp(p, 0.05, 1.55)
  let VW = 0, VH = 0                      // canvas size (CSS px)
  let area = { cx: 0, cy: 0, w: 1, h: 1 } // where the view is centred, and the open area's size
  let bounds = null, elevation = 3, lastRace = null
  let screenCurves = []                   // each racer's dense curve projected to the screen, for hover picking

  const token = name => getComputedStyle(canvas).getPropertyValue(name).trim()

  // blend two "#rrggbb" colours, f = 0..1 (canvas strokes can't use CSS color-mix)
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

  // follow / chase: centre on the focus car; chase also turns to its direction of travel (over a 2 s window)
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

  // A test for racer R: is segment i -> i+1 on the lap they're on at the replay time? Either end counting keeps
  // the coloured line joined across the start/finish line. (The lap is looked up once, not per segment.)
  function currentLapTest(v, R) {
    const lap = at(v.race, R, v.t)?.lap
    return i => R.rows[i]?.lap === lap || R.rows[i + 1]?.lap === lap
  }

  // With grey lines hidden, their wide dark border is still drawn under a racer's current lap, so it stands out.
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

  // A racer's current lap (at the replay time), coloured by slip or speed on the fixed scale, on a
  // background-coloured casing with a soft shadow (map-route style) so it lifts off the track.
  function drawTrace(v, ri, lo, hi, width) {
    const R = v.race.racers[ri], pts = screenCurves[ri], rows = R.rows
    const vals = rows.map(r => r && (v.traceMode === 'slip' ? maxSlip(r) : r.speed_kmh))
    const onLap = currentLapTest(v, R)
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

  function drawCar(v, R, colors) {
    const r = at(v.race, R, v.t)
    if (!hasPos(r)) return
    const role = R.slot === v.focus ? '--s1' : R.slot === v.compare ? '--s2' : '--other'
    const rad = role === '--other' ? 11 : 14
    const p = project(r.x, r.y, r.z)
    if (!p) return
    const [x, y] = p
    ctx.beginPath()
    ctx.arc(x, y, rad, 0, 7)
    ctx.fillStyle = token(role)
    ctx.fill()
    ctx.strokeStyle = colors.ground
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.fillStyle = token(role.replace('--', '--on-'))   // number colour that reads on that dot, per theme
    ctx.font = `700 ${rad + 3}px ${colors.font}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(r.position, x, y + 1)

    if (!v.showLabels || !v.labelled.has(R.slot)) return
    const lx = x + rad + 5, s = maxSlip(r)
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
    tag(R.name, y - rad, `700 14px ${colors.font}`, colors.fg)
    tag(`${r.speed_kmh == null ? '—' : v.fmtSpeed(r.speed_kmh)} · G${gearTxt(r.gear)} · ${slip} slip`, y - rad + 16, `500 12.5px ${colors.font}`, colors.muted)
  }

  function draw() {
    const v = view()
    if (VW !== canvas.clientWidth || VH !== canvas.clientHeight) sizeCanvas()
    ctx.clearRect(0, 0, VW, VH)
    if (!v.race) return
    if (v.race !== lastRace) {   // a new race: fresh camera on its track
      lastRace = v.race
      bounds = v.race.bounds
      resetView()
    }
    area = v.area
    elevation = v.elevation
    const racers = v.race.racers, shown = R => !v.hiddenLines.has(R.slot)
    ctx.lineJoin = ctx.lineCap = 'round'
    aimCamera(v, racers.find(R => R.slot === v.focus))
    screenCurves = racers.map(R => R.dense.map(p => p && project(p.x, p.y, p.z)))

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

    // every shown racer's line, faint: together they draw the track (unless grey lines are switched off)
    for (const [color, width] of v.greyLines ? [[token('--grid'), 14], [token('--other'), 2.5]] : []) {
      ctx.strokeStyle = color
      ctx.lineWidth = width
      screenCurves.forEach((pts, ri) => { if (shown(racers[ri])) { path(pts); ctx.stroke() } })
    }

    // compare first and wider, then focus on top and narrower, so the compare line still rims the focus where they overlap
    const ci = racers.findIndex(R => R.slot === v.compare), fi = racers.findIndex(R => R.slot === v.focus)
    // borders first (when grey lines are hidden), so neither racer's border covers the other's coloured line
    if (!v.greyLines) [ci, fi].forEach(ri => { if (ri >= 0 && shown(racers[ri])) drawLapBorder(v, ri) })
    if (ci >= 0 && shown(racers[ci])) drawTrace(v, ci, token('--ramp2-lo'), token('--ramp2-hi'), 8)
    if (fi >= 0 && shown(racers[fi])) drawTrace(v, fi, token('--ramp-lo'), token('--ramp-hi'), 6)

    // hovered moment: a ring where that racer was then
    if (v.hover) {
      const r = at(v.race, racers[v.hover.ri], v.hover.tt), p = hasPos(r) && project(r.x, r.y, r.z)
      if (p) {
        ctx.beginPath()
        ctx.arc(p[0], p[1], 9, 0, 7)
        ctx.strokeStyle = token('--fg')
        ctx.lineWidth = 2
        ctx.stroke()
      }
    }

    // the moment hovered on a chart: a ring in each charted racer's colour, on a background-coloured halo
    for (const m of v.chartMarks ?? []) {
      const r = at(v.race, racers[m.ri], m.tt), p = hasPos(r) && project(r.x, r.y, r.z)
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
    const rank = R => (R.slot === v.focus ? 2 : R.slot === v.compare ? 1 : 0)
    ;[...racers].sort((a, b) => rank(a) - rank(b)).forEach(R => drawCar(v, R, colors))
  }

  // redraw after a camera change; a hover card belongs to the old view, so drop it (that redraws too)
  const changed = () => (view().hover ? onHover(null) : draw())

  // ---------------------------------------------------------------- hover
  // The closest point on any visible line, within 14 px: every shown racer's curve, or with grey lines hidden,
  // just the focus/compare racers' coloured current laps. The curve has SUB points a second, so
  // segment j at fraction u is (j % SUB + u) / SUB of the way from sample floor(j / SUB) to the next.
  function pick(mx, my) {
    const v = view()
    if (!v.race) return null
    let best = null, bestD = 14 * 14
    screenCurves.forEach((pts, ri) => {
      const R = v.race.racers[ri]
      if (v.hiddenLines.has(R.slot)) return
      if (!v.greyLines && R.slot !== v.focus && R.slot !== v.compare) return
      const onLap = currentLapTest(v, R)
      for (let j = 0; j + 1 < pts.length; j++) {
        const a = pts[j], b = pts[j + 1]
        if (!a || !b) continue
        if (!v.greyLines && !onLap(Math.floor(j / SUB))) continue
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
  const local = e => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top } }
  let drag = null
  canvas.addEventListener('pointerdown', e => {
    drag = { x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch, px: cam.px, py: cam.py, pan: e.shiftKey || e.button === 2 }
    canvas.setPointerCapture(e.pointerId)
    canvas.classList.add('dragging')
  })
  canvas.addEventListener('pointermove', e => {
    if (!drag) {
      const { x, y } = local(e)
      onHover(pick(x, y), x, y)
      return
    }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y
    if (drag.pan && cam.mode === 'free') {   // follow/chase own the centre, so no pan there
      cam.px = drag.px + dx
      cam.py = drag.py + dy
    } else {
      if (cam.mode !== 'chase') cam.yaw = drag.yaw - dx * 0.008   // drag right turns the track right; chase owns the heading
      cam.pitch = clampPitch(drag.pitch + dy * 0.008)
    }
    changed()
  })
  const endDrag = () => { drag = null; canvas.classList.remove('dragging') }
  canvas.addEventListener('pointerup', endDrag)
  canvas.addEventListener('pointercancel', endDrag)
  canvas.addEventListener('pointerleave', () => { if (!drag && view().hover) onHover(null) })
  canvas.addEventListener('contextmenu', e => e.preventDefault())

  // zoom by f, keeping the point under (mx, my) where it is
  function zoomBy(f, mx = area.cx, my = area.cy) {
    const z = clamp(cam.zoom * f, 0.3, 40)
    f = z / cam.zoom
    cam.zoom = z
    cam.px = mx - area.cx - (mx - area.cx - cam.px) * f
    cam.py = my - area.cy - (my - area.cy - cam.py) * f
    changed()
  }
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
