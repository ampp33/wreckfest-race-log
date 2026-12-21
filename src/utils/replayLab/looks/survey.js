// Look 2, Survey: the track as a surveyor's drawing. No lighting at all: the road's gray steps darker (lighter on
// black) with every contour interval it climbs, a thin contour line at each step, and it stands on stilts over its own
// footprint on the datum plane. The eye goes to elevation first: where the track climbs, crests and dips.
import * as THREE from 'three'
import { roadGeometry, finishLine, badges, arrowCars, label, makeSprite, showLabel, eventRings, resetArcs, together } from '../labKit.js'

const CONTOUR_STEPS_METERS = [0.5, 1, 2, 5, 10, 20]   // the interval is the smallest of these that needs at most MAX_BANDS
const MAX_BANDS = 12
const CONTOUR_LINE_PIXELS = 1.2
const DATUM_DROP_METERS = 4          // the datum plane, scene meters under the road's lowest point
const STILT_SPACING_METERS = 40
const LOW_SHADE = 0.24, HIGH_SHADE = 0.9   // the road's gray at its lowest and highest, from background (0) to ink (1)

const ROAD_VERTEX_SHADER = `
  uniform float relief;
  varying float vMeters;   // true meters above the road's lowest point
  void main() {
    vMeters = position.y / relief;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`
const ROAD_FRAGMENT_SHADER = `
  uniform vec3 low;
  uniform vec3 high;
  uniform vec3 contour;
  uniform float interval;   // meters between contour lines
  uniform float bands;
  uniform float linePixels;
  varying float vMeters;
  void main() {
    float level = vMeters / interval;
    vec3 tone = mix(low, high, clamp(floor(level) / max(bands - 1.0, 1.0), 0.0, 1.0));
    float toLine = min(fract(level), 1.0 - fract(level));
    float levelPerPixel = fwidth(level);
    float onLine = (1.0 - smoothstep(0.5, 1.0, toLine / max(levelPerPixel * linePixels, 1e-6))) * step(1e-5, levelPerPixel);
    gl_FragColor = vec4(mix(tone, contour, onLine), 1.0);
    #include <colorspace_fragment>
  }`

export default {
  name: 'Survey',
  pitch: 'A contour drawing: the road darkens a step with every few meters it climbs and stands on stilts over its own footprint.',
  build(ctx) {
    const { scene, palette, world, lab } = ctx
    const climb = lab.highestY - lab.lowestY
    const interval = CONTOUR_STEPS_METERS.find(step => climb / step <= MAX_BANDS) ?? CONTOUR_STEPS_METERS.at(-1)
    const datumY = -DATUM_DROP_METERS

    scene.add(new THREE.Mesh(roadGeometry(ctx), new THREE.ShaderMaterial({
      vertexShader: ROAD_VERTEX_SHADER, fragmentShader: ROAD_FRAGMENT_SHADER, side: THREE.DoubleSide,
      uniforms: {
        relief: { value: world.relief }, interval: { value: interval }, bands: { value: Math.max(1, Math.ceil(climb / interval)) },
        low: { value: palette.shade(LOW_SHADE) }, high: { value: palette.shade(HIGH_SHADE) }, contour: { value: palette.color('bg') },
        linePixels: { value: CONTOUR_LINE_PIXELS },
      },
    })))

    // the road's footprint on the datum plane, and stilts from its edges down to it
    const footprint = roadGeometry(ctx)
    const footprintPositions = footprint.getAttribute('position')
    for (let vertex = 0; vertex < footprintPositions.count; vertex++) footprintPositions.setY(vertex, datumY)
    scene.add(new THREE.Mesh(footprint, new THREE.MeshBasicMaterial({ color: palette.shade(0.08), side: THREE.DoubleSide })))
    const stiltPoints = []
    for (const route of lab.routes) {
      let nextStiltAt = 0
      for (const frame of route.frames) {
        if (frame.station < nextStiltAt) continue
        nextStiltAt = frame.station + STILT_SPACING_METERS
        for (const edge of [frame.left, frame.right]) {
          const top = world.point(edge)
          stiltPoints.push(top, new THREE.Vector3(top.x, datumY, top.z))
        }
      }
    }
    scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(stiltPoints),
      new THREE.LineBasicMaterial({ color: palette.shade(0.4), transparent: true, opacity: 0.55 })))
    finishLine(ctx)

    // the highest and lowest points, labeled in meters over the lowest
    const frames = lab.routes.flatMap(route => route.frames)
    const byHeight = [...frames].sort((a, b) => a.center.y - b.center.y)
    const tagStyle = { shape: 'tag', sizePx: 18, fill: palette.css.bg, ink: palette.css.fg, edge: palette.css.fg }
    const heightTags = [byHeight[0], byHeight.at(-1)].map(frame => ({
      sprite: makeSprite(ctx, { anchorY: 0 }),
      position: world.point(frame.left),
      tag: label(ctx, frame === byHeight[0] ? 'Low 0 m' : `High +${(frame.center.y - lab.lowestY).toFixed(1)} m · a line every ${interval} m`, tagStyle),
    }))
    const showHeights = () => { for (const { sprite, position, tag } of heightTags) showLabel(ctx, sprite, tag, position) }

    return together(
      showHeights,
      arrowCars(ctx),
      badges(ctx),
      eventRings(ctx, { color: palette.color('accent') }),
      resetArcs(ctx, { color: palette.color('fg') }),
    )
  },
}
