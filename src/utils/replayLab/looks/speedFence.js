// Look 4, Speed Fence: the track is its own speed chart. A see-through fence runs along the road's outer edge, as
// tall at each spot as the field's usual speed there, so straights are high and braking zones dip. Each car carries its
// number on a stalk as tall as its own speed: a number above the fence is faster than the field at that spot.
import * as THREE from 'three'
import { finishLine, badges, arrowCars, slabRoad, sideLight, closedFrames, denseSpeedKmh, label, makeSprite, showLabel, eventRings, resetArcs, together } from '../labKit.js'
import { median } from '../../raceReplay.js'

const FENCE_HEIGHT_RADII = 0.16      // the fence's height at the race's top speed, in track radii
const SMOOTH_FRAMES = 5              // the field's speed is averaged over this many frames either side
const SCALE_STEP_KMH = 50            // a faint scale line along the fence at every multiple of this
const FENCE_LOW_OPACITY = 0.1, FENCE_HIGH_OPACITY = 0.55

const FENCE_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const FENCE_FRAGMENT_SHADER = `
  uniform vec3 tint;
  uniform float lowOpacity;
  uniform float highOpacity;
  varying vec2 vUv;   // y: 0 at the road, 1 at the fence's top
  void main() {
    gl_FragColor = vec4(tint, mix(lowOpacity, highOpacity, vUv.y * vUv.y));
    #include <colorspace_fragment>
  }`

// The field's usual speed at each frame of the lap: the median of every racer's speed at the path points nearest that
// frame, gaps filled from the nearest frame that has one, then smoothed along the road.
function fieldSpeeds(lab) {
  const route = lab.primary, count = route.frames.length
  const seen = route.frames.map(() => [])
  for (const racer of lab.racers) {
    racer.spots.forEach((spot, j) => {
      if (spot && spot.route === route && Math.abs(spot.across) <= spot.halfWidth) seen[spot.frameIndex].push(denseSpeedKmh(racer, j))
    })
  }
  const medians = seen.map(speeds => (speeds.length ? median(speeds) : null))
  const known = medians.map((speed, k) => (speed == null ? -1 : k)).filter(k => k >= 0)
  if (!known.length) return medians.map(() => 0)
  const filled = medians.map((speed, k) => speed ?? medians[known.reduce((best, j) => (Math.abs(j - k) < Math.abs(best - k) ? j : best))])
  return filled.map((_, k) => {
    let sum = 0, used = 0
    for (let offset = -SMOOTH_FRAMES; offset <= SMOOTH_FRAMES; offset++) {
      const j = route.loop ? (k + offset + count) % count : k + offset
      if (j >= 0 && j < count) { sum += filled[j]; used++ }
    }
    return sum / used
  })
}

export default {
  name: 'Speed Fence',
  pitch: "A fence along the road as tall as the field's usual speed there; each car's number rides at its own speed beside it.",
  build(ctx) {
    const { scene, palette, world, lab } = ctx
    const heightOf = kmh => (kmh / lab.topSpeedKmh) * world.radius * FENCE_HEIGHT_RADII
    sideLight(ctx)
    slabRoad(ctx, { color: palette.color('road'), wallColor: palette.mix('road', 'bg', 0.45) })
    finishLine(ctx)

    // the fence stands on the edge that is, on the whole, further from the track's middle
    const route = lab.primary, frames = closedFrames(route)
    const reach = edge => route.frames.reduce((sum, frame) => sum + world.point(frame[edge]).setY(0).length(), 0)
    const outerEdge = reach('left') >= reach('right') ? 'left' : 'right'
    const speeds = fieldSpeeds(lab)
    const feet = frames.map(frame => world.point(frame[outerEdge]))
    const raised = (kmhAt) => feet.map((foot, row) => foot.clone().setY(foot.y + heightOf(kmhAt(row % route.frames.length))))
    const tops = raised(k => speeds[k])

    const positions = [], uvs = [], indices = []
    feet.forEach((foot, row) => {
      positions.push(foot.x, foot.y, foot.z, tops[row].x, tops[row].y, tops[row].z)
      uvs.push(row / (feet.length - 1), 0, row / (feet.length - 1), 1)
      if (row === 0) return
      const before = (row - 1) * 2, here = before + 2
      indices.push(before, before + 1, here, before + 1, here + 1, here)
    })
    const fenceGeometry = new THREE.BufferGeometry()
    fenceGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    fenceGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    fenceGeometry.setIndex(indices)
    const ink = palette.color('fg')
    scene.add(new THREE.Mesh(fenceGeometry, new THREE.ShaderMaterial({
      vertexShader: FENCE_VERTEX_SHADER, fragmentShader: FENCE_FRAGMENT_SHADER, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { tint: { value: ink }, lowOpacity: { value: FENCE_LOW_OPACITY }, highOpacity: { value: FENCE_HIGH_OPACITY } },
    })))
    const lineAlong = (points, opacity) => scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({ color: ink, transparent: true, opacity })))
    lineAlong(tops, 1)

    // the scale: a faint line at every SCALE_STEP_KMH, named where it passes the start/finish line
    const scaleTags = []
    const finishRow = lab.finish ? lab.locate(lab.finish.center.x, lab.finish.center.z, null).frameIndex : 0
    for (let kmh = SCALE_STEP_KMH; kmh < lab.topSpeedKmh; kmh += SCALE_STEP_KMH) {
      const line = raised(() => kmh)
      lineAlong(line, 0.22)
      scaleTags.push({ sprite: makeSprite(ctx), position: line[finishRow], tag: label(ctx, `${kmh} km/h`, { shape: 'text', sizePx: 16, ink: palette.css.fg, edge: palette.css.bg }) })
    }
    const showScale = () => { for (const { sprite, position, tag } of scaleTags) showLabel(ctx, sprite, tag, position) }

    // each car's stalk: a unit-high line stretched to its speed
    const stalkGeometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0)])
    const stalks = lab.racers.map(() => {
      const stalk = new THREE.Line(stalkGeometry, new THREE.LineBasicMaterial({ transparent: true }))
      scene.add(stalk)
      return stalk
    })
    const red = palette.color('accent')
    const growStalks = frame => stalks.forEach((stalk, i) => {
      const state = frame.states[i]
      stalk.visible = !!state
      if (!state) return
      const isFocus = lab.racers[i] === frame.focus
      stalk.position.copy(frame.positions[i])
      stalk.scale.y = Math.max(heightOf(state.speedKmh), 0.001)
      stalk.material.color.copy(isFocus ? red : ink)
      stalk.material.opacity = isFocus ? 1 : 0.5
    })

    return together(
      showScale,
      growStalks,
      arrowCars(ctx, { minPx: 12 }),
      badges(ctx, { sizePx: 18, risePx: 0, riseMeters: state => heightOf(state.speedKmh) }),
      eventRings(ctx, { color: red }),
      resetArcs(ctx, { color: ink }),
    )
  },
}
