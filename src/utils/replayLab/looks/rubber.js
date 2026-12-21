// Look 6, Rubber: the road remembers the race. It starts clean; every car lays a faint dark track where it drives, so
// the racing line builds up lap by lap, with heavy black marks where wheels slid and red marks where cars were hit or
// had to be reset. Painted into the road's own texture, so it can't float. The eye goes to where the race is driven.
import * as THREE from 'three'
import { roadGeometry, skirtGeometry, finishLine, badges, boxCarGeometry, carMeshes, carTones, sideLight, resetArcs, together } from '../labKit.js'
import { denseTime } from '../labData.js'
import { SUB } from '../../raceReplay.js'

const TEXTURE_ACROSS_PIXELS = 128
const TEXTURE_PIXELS_PER_METER = 3       // along the road
const MAX_TEXTURE_ALONG_PIXELS = 8192
const TRACK_WIDTH_METERS = 1.7           // the mark one car leaves
const GRIP_OPACITY = 0.07                // one pass of a gripping car; passes add up
const SKID_OPACITY = 0.45                // one pass of a sliding car
const SKID_SLIP = 0.5                    // wheel slip (0..1) from which a pass counts as a skid
const HIT_MARK_METERS = 1.4, RESET_MARK_METERS = 2.6
const WALL_DEPTH_METERS = 2

// Everything that marks the road, in time order: { t, draw(pen) }. Positions are in texture pixels: x across the road
// (0 at the left edge), y along it (0 at the route's first frame).
function paintJobs(ctx, size) {
  const { lab, palette } = ctx
  const route = lab.primary
  const place = spot => ({ x: (spot.across / spot.halfWidth + 1) / 2 * size.across, y: spot.station / route.length * size.along })
  const acrossPixelsPerMeter = spot => size.across / (2 * spot.halfWidth)
  const onRoad = spot => spot && spot.route === route && Math.abs(spot.across) <= spot.halfWidth
  const rubber = opacity => `rgba(${palette.dark ? '0, 0, 0' : '22, 21, 15'}, ${opacity})`
  const jobs = []
  for (const racer of lab.racers) {
    for (let j = 0; j + 1 < racer.dense.length; j++) {
      const from = racer.spots[j], to = racer.spots[j + 1]
      if (!racer.dense[j] || !racer.dense[j + 1] || !onRoad(from) || !onRoad(to)) continue
      const start = place(from), end = place(to)
      if (Math.abs(end.y - start.y) > size.along / 2) continue   // over the join of the loop: the texture's two ends
      const slips = racer.rows[Math.floor(j / SUB)]?.slip
      const skidding = slips ? Math.max(...slips.map(Math.abs)) >= SKID_SLIP : false
      const width = TRACK_WIDTH_METERS * acrossPixelsPerMeter(from)
      jobs.push({ t: denseTime(lab, j + 1), draw(pen) {
        pen.strokeStyle = rubber(skidding ? SKID_OPACITY : GRIP_OPACITY)
        pen.lineWidth = skidding ? width * 0.6 : width
        pen.beginPath()
        pen.moveTo(start.x, start.y)
        pen.lineTo(end.x, end.y)
        pen.stroke()
      } })
    }
  }
  // hits: a red dot; resets: a red cross where the car left the road. Ellipses in pixels, round on the road.
  const mark = (point, meters, drawShape) => {
    const spot = lab.locate(point.x, point.z, null)
    if (!onRoad(spot)) return null
    const center = place(spot)
    return pen => drawShape(pen, center, meters * acrossPixelsPerMeter(spot) / 2, meters * TEXTURE_PIXELS_PER_METER / 2)
  }
  for (const event of lab.events) {
    const draw = event.type === 'hit' ? mark(event.where, HIT_MARK_METERS, (pen, center, radiusAcross, radiusAlong) => {
      pen.fillStyle = palette.css.accent
      pen.beginPath()
      pen.ellipse(center.x, center.y, radiusAcross, radiusAlong, 0, 0, Math.PI * 2)
      pen.fill()
    }) : event.type === 'reset' ? mark(event.from, RESET_MARK_METERS, (pen, center, radiusAcross, radiusAlong) => {
      pen.strokeStyle = palette.css.accent
      pen.lineWidth = radiusAcross * 0.5
      pen.beginPath()
      pen.moveTo(center.x - radiusAcross, center.y - radiusAlong); pen.lineTo(center.x + radiusAcross, center.y + radiusAlong)
      pen.moveTo(center.x + radiusAcross, center.y - radiusAlong); pen.lineTo(center.x - radiusAcross, center.y + radiusAlong)
      pen.stroke()
    }) : null
    if (draw) jobs.push({ t: event.t, draw })
  }
  return jobs.sort((a, b) => a.t - b.t)
}

export default {
  name: 'Rubber',
  pitch: 'The road starts clean and every car leaves its mark: the racing line builds up, skids go black, hits and resets red.',
  build(ctx) {
    const { scene, palette, lab, renderer } = ctx
    sideLight(ctx)
    const size = { across: TEXTURE_ACROSS_PIXELS, along: Math.min(MAX_TEXTURE_ALONG_PIXELS, Math.ceil(lab.primary.length * TEXTURE_PIXELS_PER_METER)) }
    const canvas = document.createElement('canvas')
    canvas.width = size.across
    canvas.height = size.along
    const pen = canvas.getContext('2d')
    pen.lineCap = 'butt'
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.flipY = false   // the texture's y runs along the road, as the road's uv does
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy()

    // a pale road in both themes, for the dark marks to show on
    // shortcut: only the route with the start/finish line is marked; give each route its own texture when a track
    // with alternate routes needs it
    const roadColor = palette.dark ? palette.color('road') : palette.shade(0.1)
    scene.add(new THREE.Mesh(roadGeometry(ctx), new THREE.MeshLambertMaterial({ map: texture, side: THREE.DoubleSide })))
    scene.add(new THREE.Mesh(skirtGeometry(ctx, { depth: WALL_DEPTH_METERS }), new THREE.MeshLambertMaterial({ color: palette.shade(palette.dark ? 0.35 : 0.45), side: THREE.DoubleSide })))
    finishLine(ctx)

    const jobs = paintJobs(ctx, size)
    let painted = 0, paintedUntil = -1
    const clean = () => {
      pen.fillStyle = `#${roadColor.getHexString()}`
      pen.fillRect(0, 0, size.across, size.along)
      painted = 0
    }
    clean()
    function paint(frame) {
      if (frame.t < paintedUntil) clean()   // scrubbed back: start over and paint up to now
      const before = painted
      while (painted < jobs.length && jobs[painted].t <= frame.t) jobs[painted++].draw(pen)
      if (painted !== before || frame.t < paintedUntil) texture.needsUpdate = true
      paintedUntil = frame.t
    }

    return together(
      paint,
      carMeshes(ctx, boxCarGeometry(), () => new THREE.MeshLambertMaterial(), carTones(ctx, roadColor), { minPx: 18 }),
      badges(ctx, { risePx: 14 }),
      resetArcs(ctx, { color: palette.color('fg') }),
    )
  },
}
