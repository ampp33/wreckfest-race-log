// Look 5, Stopwatch: gaps you can read off the road. Behind the leader, a line is painted across the road where the
// leader was one second ago, two seconds ago, and so on, each with its number: any car's gap to the leader is the
// line it has just passed. The eye goes to the order and the gaps; the track itself stays plain.
import * as THREE from 'three'
import { finishLine, badges, arrowCars, slabRoad, sideLight, paintMaterial, standsOff, label, makeSprite, showLabel, eventRings, resetArcs, together } from '../labKit.js'
import { roadPoint, onSurface, travelAt, gapTo } from '../labData.js'

const RULER_SECONDS = 15             // how far back the ruler runs
const BOLD_EVERY_SECONDS = 5         // every fifth line is heavier, with a bigger number
const LINE_PIXELS = 1.5, LINE_MIN_METERS = 0.3
const BOLD_TIMES = 2.5
const LINE_LIFT_METERS = 0.06
const LABEL_ACROSS = 1.35            // the numbers sit this far across from the road's center, in half-widths
const GAP_TAG_RISE_PIXELS = 28, GAP_TAG_LEFT_PIXELS = 18   // the focus racer's gap tag: up to its badge, left of it

export default {
  name: 'Stopwatch',
  pitch: "Lines across the road mark where the leader was 1, 2, 3… seconds ago, so every car's gap reads straight off the track.",
  build(ctx) {
    const { scene, palette, world, lab } = ctx
    sideLight(ctx)
    const roadColor = palette.color('road')
    slabRoad(ctx, { color: roadColor, wallColor: palette.mix('road', 'bg', 0.45) })
    finishLine(ctx)

    // one quad per second of ruler, moved every frame
    const lineColor = standsOff(ctx, roadColor)
    const corners = new Float32Array(RULER_SECONDS * 4 * 3)
    const indices = []
    for (let line = 0; line < RULER_SECONDS; line++) {
      const first = line * 4
      indices.push(first, first + 1, first + 2, first + 1, first + 3, first + 2)
    }
    const rulerGeometry = new THREE.BufferGeometry()
    rulerGeometry.setAttribute('position', new THREE.BufferAttribute(corners, 3))
    rulerGeometry.setIndex(indices)
    const ruler = new THREE.Mesh(rulerGeometry, paintMaterial({ color: lineColor }))
    ruler.frustumCulled = false   // its corners move every frame
    ruler.renderOrder = 2
    scene.add(ruler)
    const numbers = Array.from({ length: RULER_SECONDS }, (_, line) => {
      const seconds = line + 1, bold = seconds % BOLD_EVERY_SECONDS === 0
      return { sprite: makeSprite(ctx), tag: label(ctx, `+${seconds}`, { shape: 'text', sizePx: bold ? 22 : 16, ink: palette.css.fg, edge: palette.css.bg }) }
    })
    const gapSprite = makeSprite(ctx, { anchorX: 1 })
    const cameraRight = new THREE.Vector3()

    function drawRuler(frame) {
      const running = frame.states.filter(Boolean)
      const leaderState = running.reduce((best, state) => (!best || state.position < best.position ? state : best), null)
      const leader = leaderState?.racer
      const lineStart = lab.finish?.station ?? 0
      numbers.forEach(({ sprite, tag }, line) => {
        const seconds = line + 1, past = frame.t - seconds
        const travelled = leader && past >= 0 ? travelAt(lab, leader, past) : null
        sprite.visible = false
        const first = line * 12
        if (travelled == null) { corners.fill(0, first, first + 12); return }   // not that far into the race yet
        const station = lineStart + travelled * lab.travelDirection
        const middle = world.point(onSurface(lab, roadPoint(lab.primary, station, 0)))
        const bold = seconds % BOLD_EVERY_SECONDS === 0
        const thickness = Math.max(LINE_MIN_METERS, LINE_PIXELS * ctx.metersPerPixel(middle)) * (bold ? BOLD_TIMES : 1)
        const cornerAt = (along, across) => world.point(onSurface(lab, roadPoint(lab.primary, station + along * thickness / 2, across)))
        ;[cornerAt(-1, -1), cornerAt(-1, 1), cornerAt(1, -1), cornerAt(1, 1)].forEach((corner, k) => {
          corners[first + k * 3] = corner.x
          corners[first + k * 3 + 1] = corner.y + LINE_LIFT_METERS
          corners[first + k * 3 + 2] = corner.z
        })
        // the number, just off the road's edge, pushed out from the road's center
        const edge = world.point(onSurface(lab, roadPoint(lab.primary, station, 1)))
        showLabel(ctx, sprite, tag, middle.clone().lerp(edge, LABEL_ACROSS))
      })
      rulerGeometry.getAttribute('position').needsUpdate = true

      // the focus racer's own gap, as a tag beside its badge
      const focusIndex = lab.racers.indexOf(frame.focus), focusState = frame.states[focusIndex]
      const gap = focusState && leader && frame.focus !== leader ? gapTo(lab, frame.focus, leader, frame.t) : null
      gapSprite.visible = false
      if (!gap) return
      const text = gap.laps >= 1 ? `+${gap.laps} lap` : `+${gap.seconds.toFixed(1)} s`
      const position = frame.positions[focusIndex].clone(), metersPerPixel = ctx.metersPerPixel(position)
      cameraRight.setFromMatrixColumn(ctx.camera.matrixWorld, 0)
      position.y += GAP_TAG_RISE_PIXELS * metersPerPixel
      position.addScaledVector(cameraRight, -GAP_TAG_LEFT_PIXELS * metersPerPixel)
      showLabel(ctx, gapSprite, label(ctx, text, { shape: 'tag', sizePx: 20, fill: palette.css.accent, ink: '#FFFFFF' }), position)
    }

    return together(
      drawRuler,
      arrowCars(ctx),
      badges(ctx),
      eventRings(ctx, { color: palette.color('accent') }),
      resetArcs(ctx, { color: palette.color('fg') }),
    )
  },
}
