// Replay lab kit: the parts the concepts ("looks") are assembled from. Each takes the stage's ctx (see labStage.js).
// Geometry builders return a BufferGeometry in scene coordinates; moving parts add themselves to ctx.scene and return
// an update(frame) to call every frame.
//
// Everything that lies on the road is built from the road's own surface (labData's frames, roadPoint and groundAt),
// lifted a few centimeters and drawn with a depth offset, so it reads as paint on the road and never floats over it.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { SUB } from '../raceReplay.js'
import { roadPoint, roadRows, insideRoad, onSurface, SURFACE_STEP_METERS, groundAt, denseTime, denseIndexAt, lerp, lerpPoint } from './labData.js'

const PAINT_LIFT_METERS = 0.05       // how far paint (finish line, trails, marks) sits over the road's surface
const CHECKER_METERS = 1.5           // one square of the start/finish line
const CHECKER_ROWS = 2
const SLOPE_PROBE_METERS = 2         // how far ahead and to the side the ground is sampled to tilt a car with it
const AIRBORNE_BLEND_METERS = 1     // a car this far over the ground flies level along its path; nearer, eased toward the ground's tilt
const TRAIL_SUBSTEPS = 4             // ground points per dense path step, so a trail follows crests and dips
const LABEL_PIXEL_SCALE = 2          // label canvas pixels per screen pixel, so text stays sharp
const RESET_GHOST_SECONDS = 3        // the game ghosts a car for this long after putting it back
const GAIN_FLASH_SECONDS = 2         // how long a place-gained mark shows over a car
const RESET_SHOW_SECONDS = 4         // how long a reset's arc stays drawn
const RESET_ARC_POINTS = 24
const RESET_ARC_RISE = 0.3           // the arc's height as a share of the distance moved
const CLIP_HALVINGS = 10            // where a clipped strip ends: found to 1/1024 of the gap between two rows
export const CAR_LENGTH_METERS = 4.4
export const CAR_WIDTH_METERS = 1.9

// polygon offset that pulls paint toward the camera in depth, so it wins against the road it lies on
const PAINT_OFFSET = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }
export const paintMaterial = options => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, depthWrite: false, ...PAINT_OFFSET, ...options })

// ---------------------------------------------------------------- the road
function geometryOf(positions, uvs, indices) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  if (uvs) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}
// a route's frames in drawing order: a loop's first frame again at the end, to close it
export const closedFrames = route => (route.loop ? [...route.frames, route.frames[0]] : route.frames)

const lerpRow = (a, b, f) => ({ left: lerpPoint(a.left, b.left, f), right: lerpPoint(a.right, b.right, f), station: lerp(a.station, b.station, f) })

// Rows each marked inside (isInside(row)) or not, with a row added exactly where they go from one to the other (found
// by halving the gap CLIP_HALVINGS times), itself not inside: a strip drawn only between rows that aren't inside
// then ends right at the change.
function clipRows(rows, isInside) {
  const out = []
  rows.forEach((row, k) => {
    const inside = isInside(row)
    const before = out.at(-1)
    if (before && before.inside !== inside) {
      let low = 0, high = 1   // the change lies between these fractions of the way from the row before to this one
      for (let halving = 0; halving < CLIP_HALVINGS; halving++) {
        const middle = (low + high) / 2
        if (isInside(lerpRow(rows[k - 1], row, middle)) === before.inside) low = middle
        else high = middle
      }
      out.push({ ...lerpRow(rows[k - 1], row, (low + high) / 2), inside: false })
    }
    out.push({ ...row, inside })
  })
  return out
}

// The road's surface between two fractions across it (-1 left edge .. 1 right edge), `lift` scene meters above it:
// the whole road by default, a kerb or center strip with a narrower range. uv: x across the strip, y along the route.
// With the land known the road is a grid, columns at most SURFACE_STEP_METERS apart across, every point at the land's
// height (the game's own surface); else one strip, straight across.
// clipMargin (meters): leave out the stretches whose middle lies this far inside another route's road, so where routes
// meet or overlap, a strip along one's edge stops on the other's instead of running across it.
export function roadGeometry(ctx, { from = -1, to = 1, lift = 0, clipMargin = null } = {}) {
  const { lab, world } = ctx
  const positions = [], uvs = [], indices = []
  const middleFraction = (from + to + 2) / 4
  for (const route of lab.routes) {
    const firstVertex = positions.length / 3
    const widest = Math.max(...route.frames.map(frame => frame.halfWidth * (to - from)))
    const columns = lab.terrain ? Math.max(1, Math.ceil(widest / SURFACE_STEP_METERS)) : 1
    const others = lab.routes.filter(other => other !== route)
    const insideOthers = line => others.some(other => insideRoad(other, lerpPoint(line.left, line.right, middleFraction), clipMargin))
    const rows = clipMargin == null ? roadRows(lab, route) : clipRows(roadRows(lab, route), insideOthers)
    rows.forEach((line, row) => {
      for (let column = 0; column <= columns; column++) {
        const across = column / columns
        const point = world.point(onSurface(lab, lerpPoint(line.left, line.right, (from + (to - from) * across + 1) / 2)))
        positions.push(point.x, point.y + lift, point.z)
        uvs.push(across, line.station / route.length)
      }
      if (row === 0 || line.inside || rows[row - 1].inside) return
      for (let column = 0; column < columns; column++) {
        const before = firstVertex + (row - 1) * (columns + 1) + column, here = before + columns + 1
        indices.push(before, before + 1, here, before + 1, here + 1, here)
      }
    })
  }
  return geometryOf(positions, uvs, indices)
}

// Walls down both of the road's edges, to the scene height baseY, or `depth` scene meters below each edge.
export function skirtGeometry(ctx, { baseY = null, depth = 1 } = {}) {
  const positions = [], indices = []
  for (const route of ctx.lab.routes) {
    for (const edge of ['left', 'right']) {
      const firstVertex = positions.length / 3
      roadRows(ctx.lab, route).forEach((line, row) => {
        const top = ctx.world.point(onSurface(ctx.lab, line[edge]))
        positions.push(top.x, top.y, top.z, top.x, baseY ?? top.y - depth, top.z)
        if (row === 0) return
        const before = firstVertex + (row - 1) * 2, here = before + 2
        indices.push(before, before + 1, here, before + 1, here + 1, here)
      })
    }
  }
  return geometryOf(positions, null, indices)
}

// The start/finish line: checkered squares painted on the road, edge to edge, right where laps are counted.
export function finishLine(ctx, { dark = '#111111', light = '#FFFFFF' } = {}) {
  const { lab, world } = ctx
  if (!lab.finish) return null
  const roadWidth = Math.hypot(lab.finish.right.x - lab.finish.left.x, lab.finish.right.z - lab.finish.left.z)
  const columns = Math.max(4, Math.round(roadWidth / CHECKER_METERS))
  const positions = [], colors = [], indices = []
  const darkColor = new THREE.Color(dark), lightColor = new THREE.Color(light)
  const corner = (column, row) => {
    const station = lab.finish.station + (row - CHECKER_ROWS / 2) * CHECKER_METERS
    const point = world.point(onSurface(lab, roadPoint(lab.primary, station, (column / columns) * 2 - 1)))
    return [point.x, point.y + PAINT_LIFT_METERS, point.z]
  }
  for (let row = 0; row < CHECKER_ROWS; row++) {
    for (let column = 0; column < columns; column++) {
      const firstVertex = positions.length / 3
      positions.push(...corner(column, row), ...corner(column + 1, row), ...corner(column, row + 1), ...corner(column + 1, row + 1))
      const color = (row + column) % 2 ? darkColor : lightColor
      for (let vertex = 0; vertex < 4; vertex++) colors.push(color.r, color.g, color.b)
      indices.push(firstVertex, firstVertex + 1, firstVertex + 2, firstVertex + 1, firstVertex + 3, firstVertex + 2)
    }
  }
  const geometry = geometryOf(positions, null, indices)
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  const mesh = new THREE.Mesh(geometry, paintMaterial({ vertexColors: true }))
  mesh.renderOrder = 2
  ctx.scene.add(mesh)
  return mesh
}

// a flat disc under the track, at scene height y
export function groundDisc(ctx, material, { radii = 1.6, y = 0 } = {}) {
  const disc = new THREE.Mesh(new THREE.CircleGeometry(ctx.world.radius * radii, 96).rotateX(-Math.PI / 2), material)
  disc.position.y = y
  ctx.scene.add(disc)
  return disc
}

// ---------------------------------------------------------------- labels
// A piece of text as a texture, cached: a numbered disc, a filled tag, or bare text with a halo.
//   style: { shape: 'disc' | 'tag' | 'text', sizePx, fill, ink, edge }   (CSS colors; edge: ring or halo, optional)
// -> { texture, width, height } in screen pixels
export function label(ctx, text, style) {
  const key = JSON.stringify([text, style])
  if (ctx.labelCache.has(key)) return ctx.labelCache.get(key)
  const { shape = 'text', sizePx = 20, fill, ink, edge } = style
  const canvas = document.createElement('canvas'), pen = canvas.getContext('2d')
  const fontSize = shape === 'disc' ? sizePx * 0.58 : sizePx * 0.62
  const font = `700 ${fontSize}px ${ctx.palette.font}`
  pen.font = font
  const edgeWidth = edge ? 2 : 0
  const padding = shape === 'disc' ? 0 : shape === 'tag' ? sizePx * 0.35 : edgeWidth + 1
  const width = shape === 'disc' ? sizePx : Math.ceil(pen.measureText(text).width + padding * 2), height = sizePx
  canvas.width = width * LABEL_PIXEL_SCALE
  canvas.height = height * LABEL_PIXEL_SCALE
  pen.scale(LABEL_PIXEL_SCALE, LABEL_PIXEL_SCALE)
  pen.font = font
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.lineJoin = 'round'
  if (shape !== 'text') {
    pen.beginPath()
    if (shape === 'disc') pen.arc(width / 2, height / 2, sizePx / 2 - edgeWidth / 2 - 0.5, 0, Math.PI * 2)
    else pen.roundRect(edgeWidth / 2, edgeWidth / 2, width - edgeWidth, height - edgeWidth, sizePx * 0.22)
    pen.fillStyle = fill
    pen.fill()
    if (edge) { pen.strokeStyle = edge; pen.lineWidth = edgeWidth; pen.stroke() }
  } else if (edge) {
    pen.strokeStyle = edge
    pen.lineWidth = edgeWidth * 2
    pen.strokeText(text, width / 2, height / 2 + 1)
  }
  pen.fillStyle = ink
  pen.fillText(text, width / 2, height / 2 + 1)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const made = { texture, width, height }
  ctx.labelCache.set(key, made)
  return made
}

// a sprite that shows labels at a fixed size on screen, always facing the camera, over everything
export function makeSprite(ctx, { anchorX = 0.5, anchorY = 0.5 } = {}) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false }))
  sprite.center.set(anchorX, anchorY)
  sprite.renderOrder = 10
  sprite.visible = false
  ctx.scene.add(sprite)
  return sprite
}
export function showLabel(ctx, sprite, shown, position, opacity = 1) {
  if (sprite.material.map !== shown.texture) { sprite.material.map = shown.texture; sprite.material.needsUpdate = true }
  const metersPerPixel = ctx.metersPerPixel(position)
  sprite.position.copy(position)
  sprite.scale.set(shown.width * metersPerPixel, shown.height * metersPerPixel, 1)
  sprite.material.opacity = opacity
  sprite.visible = true
}

// The three kinds of racer, told apart without hue: the focus racer is the one red thing, humans are solid, AI hollow.
// onDark: the badge sits over a dark surface (so "solid" is light).
export function badgeStyle(ctx, racer, focus, sizePx) {
  const { css } = ctx.palette
  if (racer === focus) return { shape: 'disc', sizePx: sizePx + 4, fill: css.accent, ink: '#FFFFFF', edge: css.bg }
  if (racer.ai) return { shape: 'disc', sizePx, fill: css.bg, ink: css.fg, edge: css.fg }
  return { shape: 'disc', sizePx, fill: css.fg, ink: css.bg, edge: css.bg }
}

export const isGhosted = state => state.resetAge != null && state.resetAge < RESET_GHOST_SECONDS

// Car colors by kind of racer, for cars on a surface of `surfaceColor`: the focus racer red, humans the theme's
// extreme that stands off the surface, AI halfway back toward the surface. -> (racer, focus) => THREE.Color
const HALF_LIGHTNESS = 0.5, AI_TOWARD_SURFACE = 0.45
// the theme's near-white or near-black, whichever stands off a surface of `surfaceColor`
export const standsOff = (ctx, surfaceColor) => (surfaceColor.getHSL({}).l < HALF_LIGHTNESS ? ctx.palette.lightest() : ctx.palette.darkest())
export function carTones(ctx, surfaceColor) {
  const { palette } = ctx
  const human = standsOff(ctx, surfaceColor)
  const ai = human.clone().lerp(surfaceColor, AI_TOWARD_SURFACE), focusColor = palette.color('accent')
  return (racer, focus) => (racer === focus ? focusColor : racer.ai ? ai : human)
}

// Every racer's race position as a numbered badge riding over its car (risePx above it on screen, plus riseMeters in
// the scene: a number, or (state) => meters), a red arrow over it for a moment when it gains a place, and the focus
// racer's name beside it (names: 'all' for everyone's).
export function badges(ctx, { sizePx = 20, risePx = 16, riseMeters = 0, names = 'focus' } = {}) {
  const riseOf = typeof riseMeters === 'function' ? riseMeters : () => riseMeters
  const { lab, palette } = ctx
  const parts = lab.racers.map(() => ({ number: makeSprite(ctx), name: makeSprite(ctx, { anchorX: 0 }), gain: makeSprite(ctx, { anchorY: 0 }) }))
  const gainTimes = lab.racers.map(racer => lab.events.filter(event => event.type === 'overtake' && event.racer === racer).map(event => event.t))
  const gainMark = label(ctx, '▲', { shape: 'text', sizePx: 16, ink: palette.css.accent, edge: palette.css.bg })
  const cameraRight = new THREE.Vector3()
  return frame => {
    cameraRight.setFromMatrixColumn(ctx.camera.matrixWorld, 0)
    lab.racers.forEach((racer, i) => {
      const state = frame.states[i], { number, name, gain } = parts[i]
      number.visible = name.visible = gain.visible = false
      if (!state) return
      const isFocus = racer === frame.focus
      const metersPerPixel = ctx.metersPerPixel(frame.positions[i])
      const style = badgeStyle(ctx, racer, frame.focus, sizePx)
      const anchor = frame.positions[i].clone()
      anchor.y += riseOf(state) + (risePx + style.sizePx / 2) * metersPerPixel
      const opacity = isGhosted(state) ? 0.4 : 1
      showLabel(ctx, number, label(ctx, String(state.position), style), anchor, opacity)
      number.renderOrder = name.renderOrder = isFocus ? 12 : 10
      if (isFocus || names === 'all') {
        const beside = anchor.clone().addScaledVector(cameraRight, (style.sizePx / 2 + 5) * metersPerPixel)
        showLabel(ctx, name, label(ctx, racer.name, { shape: 'text', sizePx: isFocus ? 22 : 18, ink: palette.css.fg, edge: palette.css.bg }), beside, opacity)
      }
      const lastGain = gainTimes[i].findLast(time => time <= frame.t)
      if (lastGain != null && frame.t - lastGain < GAIN_FLASH_SECONDS) {
        const above = anchor.clone()
        above.y += (style.sizePx / 2 + 1) * metersPerPixel
        showLabel(ctx, gain, gainMark, above, 1 - (frame.t - lastGain) / GAIN_FLASH_SECONDS)
      }
    })
  }
}

// ---------------------------------------------------------------- cars
// Sit an object at a car's place, nose (its +z) forward, at least minPx long on screen (a real-size car is a speck from
// above). Its pitch, roll and yaw are the car's own, as recorded, where ctx.angles turns them on; otherwise guessed:
// tilted with the slope and bank of the ground under it (in the air, along its path and level), pointed along its
// movement.
export function placeCar(ctx, object, state, position, { minPx = 14, lengthMeters = CAR_LENGTH_METERS } = {}) {
  const guessed = guessedAngles(ctx, state)
  const recorded = state.angles
  const use = angle => (recorded && ctx.angles?.[angle] ? recorded[angle] : guessed[angle])
  const scale = Math.max(1, minPx * ctx.metersPerPixel(position) / lengthMeters)
  object.quaternion.copy(orientationInWorld(ctx.world, state, use('pitch'), use('roll'), use('yaw')))
  object.scale.setScalar(scale)
  // the car turns about the game's own point for it, its ride height over the wheels' bottom, so a car on its roof
  // lies on its roof instead of swinging the body down from where its wheels were
  const pivot = new THREE.Vector3(0, ctx.lab.rideHeight * scale, 0)
  object.position.copy(position).add(pivot).sub(pivot.applyQuaternion(object.quaternion))
  object.position.y += Math.max(0, buriedDepth(ctx, object, scale))
  object.visible = true
}

// How far the top of a car (its roof's corners, or a side's, rolled over) is under the land, or < 0 when it's clear.
// The recorded point sits a little off the model's on a car lying on its roof or side (the model isn't the game's
// car), and an enlarged car is taller than the land expects; this keeps either out of the ground. Only the top
// corners count: the wheels already sit on the ground as placed.
function buriedDepth(ctx, object, scale) {
  const { lab, world } = ctx
  const bounds = object.geometry.boundingBox ?? (object.geometry.computeBoundingBox(), object.geometry.boundingBox)
  let deepest = -Infinity
  for (const x of [bounds.min.x, bounds.max.x]) for (const z of [bounds.min.z, bounds.max.z]) {
    const corner = new THREE.Vector3(x, bounds.max.y, z).multiplyScalar(scale).applyQuaternion(object.quaternion).add(object.position)
    const place = world.ground(corner.x, corner.z)
    const landY = lab.terrain ? lab.terrain.heightAt(place.x, place.z) : groundAt(lab, { x: place.x, y: lab.lowestY + corner.y / world.relief, z: place.z }).y
    deepest = Math.max(deepest, world.height(landY) - corner.y)
  }
  return deepest
}

const RADIANS_PER_DEGREE = Math.PI / 180

// a car's pitch, roll and yaw in degrees (as raceReplay.js has them) from what's known without the recorded ones
function guessedAngles(ctx, state) {
  const { lab } = ctx
  const carHeight = state.y + lab.rideHeight   // groundAt takes the car's own height, to pick the level
  const groundYToward = (x, z) => groundAt(lab, { x: state.x + x * SLOPE_PROBE_METERS, y: carHeight, z: state.z + z * SLOPE_PROBE_METERS }).y
  const riseAhead = groundYToward(state.facing.x, state.facing.z) - state.y
  const dropToRight = state.y - groundYToward(state.facing.z, -state.facing.x)
  const groundPitch = Math.atan2(riseAhead, SLOPE_PROBE_METERS) / RADIANS_PER_DEGREE
  const groundRoll = Math.atan2(dropToRight, SLOPE_PROBE_METERS) / RADIANS_PER_DEGREE
  // in the air: along its own path, level side to side, easing in as it leaves the ground
  const airborne = ctx.flies ? Math.min(1, Math.max(0, (state.bottomY - state.y) / AIRBORNE_BLEND_METERS)) : 0
  const pathPitch = Math.atan(state.climb) / RADIANS_PER_DEGREE
  return {
    pitch: groundPitch + (pathPitch - groundPitch) * airborne,
    roll: groundRoll * (1 - airborne),
    yaw: Math.atan2(state.facing.x, state.facing.z) / RADIANS_PER_DEGREE,
  }
}

// The rotation that turns a car's model (nose +z, roof +y) to the given angles at the car's place. The car's forward
// and rightward directions are built in the game's space, then carried into the world's, so the relief that stretches
// the land's heights tilts the car with it. (Directions along the car stretch with the land; its roof, square to the
// land, wouldn't.)
function orientationInWorld(world, state, pitchDegrees, rollDegrees, yawDegrees) {
  const pitch = pitchDegrees * RADIANS_PER_DEGREE, roll = rollDegrees * RADIANS_PER_DEGREE, yaw = yawDegrees * RADIANS_PER_DEGREE
  const forward = { x: Math.cos(pitch) * Math.sin(yaw), y: Math.sin(pitch), z: Math.cos(pitch) * Math.cos(yaw) }
  const levelRight = { x: Math.cos(yaw), y: 0, z: -Math.sin(yaw) }
  const unrolledRoof = { x: -Math.sin(pitch) * Math.sin(yaw), y: Math.cos(pitch), z: -Math.sin(pitch) * Math.cos(yaw) }
  // rolled right: the right side drops, away from the unrolled roof
  const right = {
    x: levelRight.x * Math.cos(roll) - unrolledRoof.x * Math.sin(roll),
    y: levelRight.y * Math.cos(roll) - unrolledRoof.y * Math.sin(roll),
    z: levelRight.z * Math.cos(roll) - unrolledRoof.z * Math.sin(roll),
  }
  const here = world.point(state)
  const inWorld = direction => world.point({ x: state.x + direction.x, y: state.y + direction.y, z: state.z + direction.z }).sub(here)
  const forwardInWorld = inWorld(forward).normalize()
  const side = inWorld(right).negate()   // the model's +x is the car's left, in the world's flipped z
  const up = new THREE.Vector3().crossVectors(forwardInWorld, side).normalize()
  side.crossVectors(up, forwardInWorld)   // square to forward again, after the relief's stretch
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, up, forwardInWorld))
}

// a flat arrowhead lying on the ground, nose toward +z, one car long
export function arrowGeometry() {
  const half = CAR_LENGTH_METERS / 2, wing = CAR_WIDTH_METERS * 0.75, notch = CAR_LENGTH_METERS * 0.22
  const outline = new THREE.Shape([
    new THREE.Vector2(0, half), new THREE.Vector2(wing, -half), new THREE.Vector2(0, -half + notch), new THREE.Vector2(-wing, -half),
  ])
  return new THREE.ShapeGeometry(outline).rotateX(Math.PI / 2).translate(0, PAINT_LIFT_METERS * 2, 0)
}

// A toy car after an old boxy 70s saloon: a slab body with a flat bonnet and boot, an upright glasshouse with a pale
// roof, chrome bumpers, a dark grille between square headlights, red tail lights and four small wheels. One shape,
// so one draw call a car; its parts' shades are vertex colors, which the racer's tone (the material's color) tints.
// Nose toward +z, wheels on y = 0, under 500 triangles.
const CAR_SHADES = {
  body: [1, 1, 1], glass: [0.16, 0.18, 0.2], chrome: [0.85, 0.85, 0.85], grille: [0.12, 0.12, 0.12],
  headlight: [1, 1, 0.92], tailLight: [0.95, 0.2, 0.15], tyre: [0.08, 0.08, 0.08], hubcap: [0.7, 0.7, 0.7],
}
export function boxCarGeometry() {
  const length = CAR_LENGTH_METERS, width = CAR_WIDTH_METERS * 0.9
  const nose = length / 2, tail = -length / 2
  const wheelRadius = 0.3, wheelWidth = 0.22, axleZ = length * 0.29
  const sillY = 0.3, beltY = 0.85, roofY = 1.25   // about 1.3 m to the roof's top, like the game's cars
  const box = (sizeX, sizeY, sizeZ, x, y, z) => new THREE.BoxGeometry(sizeX, sizeY, sizeZ).translate(x, y, z)
  const parts = [
    [box(width, beltY - sillY, length - 0.16, 0, (sillY + beltY) / 2, 0), CAR_SHADES.body],
    [glasshouse(width * 0.92, beltY, roofY), CAR_SHADES.glass],
    [box(width * 0.9, 0.05, 1.05, 0, roofY + 0.02, -0.28), CAR_SHADES.body],                      // roof panel
    [box(width + 0.04, 0.13, 0.1, 0, 0.42, nose - 0.05), CAR_SHADES.chrome],                      // bumpers
    [box(width + 0.04, 0.13, 0.1, 0, 0.42, tail + 0.05), CAR_SHADES.chrome],
    [box(width * 0.42, 0.18, 0.02, 0, 0.65, nose - 0.07), CAR_SHADES.grille],
    ...[-1, 1].flatMap(side => [
      [box(0.3, 0.18, 0.02, side * width * 0.36, 0.65, nose - 0.07), CAR_SHADES.headlight],
      [box(0.36, 0.14, 0.02, side * width * 0.33, 0.67, tail + 0.07), CAR_SHADES.tailLight],
      ...[-axleZ, axleZ].flatMap(z => wheel(side * (width / 2 - wheelWidth / 2 + 0.02), z, wheelRadius, wheelWidth)),
    ]),
  ]
  return mergeGeometries(parts.map(([geometry, shade]) => shaded(geometry, shade)))
}

// the windows' block, seen from the side a trapezoid: an upright windscreen and rear window over the body's middle
function glasshouse(width, baseY, topY) {
  const profile = [[-1.0, baseY], [0.62, baseY], [0.22, topY], [-0.8, topY]]   // (along the car, up), nose +
  // the shape is drawn in (x, y) and pushed out along z; turned a quarter about y, its x runs along the car
  const shape = new THREE.Shape(profile.map(([along, up]) => new THREE.Vector2(-along, up)))
  return new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-width / 2, 0, 0)
}

// a tyre with a hubcap on its outer face, axle across the car
function wheel(x, z, radius, width) {
  const tyre = new THREE.CylinderGeometry(radius, radius, width, 12).rotateZ(Math.PI / 2).translate(x, radius, z)
  const hubcap = new THREE.CylinderGeometry(radius * 0.5, radius * 0.5, 0.02, 10).rotateZ(Math.PI / 2)
    .translate(x + Math.sign(x) * width / 2, radius, z)
  return [[tyre, CAR_SHADES.tyre], [hubcap, CAR_SHADES.hubcap]]
}

// a part ready to merge with the others: unindexed, normals and positions only, and one shade on every vertex
function shaded(geometry, [red, green, blue]) {
  const part = geometry.index ? geometry.toNonIndexed() : geometry
  part.deleteAttribute('uv')
  const count = part.getAttribute('position').count
  part.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [red, green, blue]).flat(), 3))
  return part
}

// a racer's speed at dense path point j (may be fractional), between its samples
export function denseSpeedKmh(racer, j) {
  const sample = Math.floor(j / SUB), within = j / SUB - sample
  const here = racer.rows[sample]?.speed_kmh ?? 0, next = racer.rows[sample + 1]?.speed_kmh ?? here
  return here + (next - here) * within
}

// ---------------------------------------------------------------- trails
const TRAIL_VERTEX_SHADER = `
  attribute vec3 lateral;   // unit vector across the path, in the road's surface
  attribute float side;     // -1 / +1: which edge of the ribbon this vertex is
  attribute float time;     // race clock when the car was here
  attribute float speed;    // 0..1 of the race's top speed
  uniform float halfWidth;
  varying float vTime;
  varying float vSpeed;
  void main() {
    vTime = time;
    vSpeed = speed;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position + lateral * side * halfWidth, 1.0);
  }`
const TRAIL_FRAGMENT_SHADER = `
  uniform vec3 tint;
  uniform float now;          // race clock
  uniform float tail;         // seconds of path shown behind the car
  uniform float opacity;
  uniform float slowOpacity;  // opacity multiplier at a standstill (1: speed doesn't show)
  varying float vTime;
  varying float vSpeed;
  void main() {
    float age = now - vTime;
    if (age < 0.0 || age > tail) discard;
    float fresh = 1.0 - age / tail;
    gl_FragColor = vec4(tint, opacity * fresh * fresh * mix(slowOpacity, 1.0, vSpeed));
    #include <colorspace_fragment>
  }`

// Each racer's recent path as a ribbon painted on the ground behind it, fading with age. Built once for the whole
// race; each frame only moves the shader's clock and the range drawn.
//   tailSeconds   how much path shows; widthPx / minWidthMeters: the ribbon's width on screen, never under real width
//   tint(racer, isFocus) -> THREE.Color; opacity(racer, isFocus); slowOpacity: see the shader
export function trails(ctx, { tailSeconds = 6, widthPx = 3, minWidthMeters = 0.6, tint, opacity = () => 1, slowOpacity = 1, blending = THREE.NormalBlending }) {
  const { lab, world } = ctx
  const indicesPerStep = TRAIL_SUBSTEPS * 6
  const meshes = lab.racers.map(racer => {
    const positions = [], laterals = [], sides = [], times = [], speeds = [], indices = []
    let hint = null
    for (let j = 0; j + 1 < racer.dense.length; j++) {
      const from = racer.dense[j], to = racer.dense[j + 1]
      if (!from || !to) { for (let k = 0; k < indicesPerStep; k++) indices.push(0); continue }   // a gap: nothing drawn
      const length = Math.hypot(to.x - from.x, to.z - from.z) || 1
      const acrossPath = { x: (to.z - from.z) / length, z: -(to.x - from.x) / length }
      const firstVertex = positions.length / 3
      for (let step = 0; step <= TRAIL_SUBSTEPS; step++) {
        const fraction = step / TRAIL_SUBSTEPS
        const ground = groundAt(lab, lerpPoint(from, to, fraction), hint)
        hint = ground.spot
        const point = world.point(ground)
        // across the path, the surface rises with the road's bank
        const roadAcross = ground.spot ? ground.spot.route.frames[ground.spot.frameIndex].across : acrossPath
        const riseAcross = ground.bank * (acrossPath.x * roadAcross.x + acrossPath.z * roadAcross.z)
        const lateral = new THREE.Vector3(acrossPath.x, riseAcross * world.relief, -acrossPath.z)
        for (const side of [-1, 1]) {
          positions.push(point.x, point.y + PAINT_LIFT_METERS, point.z)
          laterals.push(lateral.x, lateral.y, lateral.z)
          sides.push(side)
          times.push(denseTime(lab, j + fraction))
          speeds.push(denseSpeedKmh(racer, j + fraction) / lab.topSpeedKmh)
        }
        if (step === 0) continue
        const before = firstVertex + (step - 1) * 2, here = before + 2
        indices.push(before, before + 1, here, before + 1, here + 1, here)
      }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('lateral', new THREE.Float32BufferAttribute(laterals, 3))
    geometry.setAttribute('side', new THREE.Float32BufferAttribute(sides, 1))
    geometry.setAttribute('time', new THREE.Float32BufferAttribute(times, 1))
    geometry.setAttribute('speed', new THREE.Float32BufferAttribute(speeds, 1))
    geometry.setIndex(indices)
    const material = new THREE.ShaderMaterial({
      vertexShader: TRAIL_VERTEX_SHADER, fragmentShader: TRAIL_FRAGMENT_SHADER,
      uniforms: { tint: { value: new THREE.Color() }, now: { value: 0 }, tail: { value: tailSeconds }, opacity: { value: 1 }, slowOpacity: { value: slowOpacity }, halfWidth: { value: 1 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending, ...PAINT_OFFSET,
    })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.frustumCulled = false   // the shader moves the vertices; the whole race's path is always "in view"
    mesh.renderOrder = 3
    ctx.scene.add(mesh)
    return mesh
  })
  return frame => {
    lab.racers.forEach((racer, i) => {
      const mesh = meshes[i], position = frame.positions[i]
      mesh.visible = !!position
      if (!position) return
      const isFocus = racer === frame.focus
      const { uniforms } = mesh.material
      uniforms.tint.value.copy(tint(racer, isFocus))
      uniforms.opacity.value = opacity(racer, isFocus)
      uniforms.now.value = frame.t
      uniforms.halfWidth.value = Math.max(minWidthMeters, widthPx * ctx.metersPerPixel(position)) / 2
      const firstStep = Math.floor(denseIndexAt(lab, frame.t - tailSeconds)), lastStep = Math.ceil(denseIndexAt(lab, frame.t))
      mesh.geometry.setDrawRange(firstStep * indicesPerStep, (lastStep - firstStep) * indicesPerStep)
      mesh.renderOrder = isFocus ? 4 : 3
    })
  }
}

// ---------------------------------------------------------------- events on the track
// A ring on the ground that spreads and fades where each recent event of `type` happened (hits, by default).
export function eventRings(ctx, { type = 'hit', color, seconds = 0.9, fromPx = 5, toPx = 24, poolSize = 12 }) {
  const events = ctx.lab.events.filter(event => event.type === type)
  const ringGeometry = new THREE.RingGeometry(0.8, 1, 40).rotateX(-Math.PI / 2)
  const rings = Array.from({ length: poolSize }, () => {
    const ring = new THREE.Mesh(ringGeometry, new THREE.MeshBasicMaterial({ color, transparent: true, depthTest: false, side: THREE.DoubleSide }))
    ring.renderOrder = 6
    ctx.scene.add(ring)
    return ring
  })
  return frame => {
    const active = events.filter(event => frame.t >= event.t && frame.t - event.t < seconds).slice(-poolSize)
    rings.forEach((ring, k) => {
      const event = active[k]
      ring.visible = !!event
      if (!event) return
      const age = (frame.t - event.t) / seconds
      ring.position.copy(ctx.world.point(event.where))
      ring.scale.setScalar((fromPx + (toPx - fromPx) * age) * ctx.metersPerPixel(ring.position))
      ring.material.opacity = 1 - age
    })
  }
}

// Each reset, for a few seconds after it: a dashed arc from where the car was taken to where it was put back, and a
// RESET tag at the top of the arc.
export function resetArcs(ctx, { color }) {
  const { lab, world, palette } = ctx
  const tag = label(ctx, 'RESET', { shape: 'tag', sizePx: 16, fill: palette.css.fg, ink: palette.css.bg })
  const material = new THREE.LineDashedMaterial({ color, dashSize: 3, gapSize: 2, depthTest: false, transparent: true })
  const arcs = lab.events.filter(event => event.type === 'reset').map(event => {
    const from = world.point(event.from), to = world.point(event.to)
    const top = from.clone().lerp(to, 0.5)
    top.y += from.distanceTo(to) * RESET_ARC_RISE
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(new THREE.QuadraticBezierCurve3(from, top, to).getPoints(RESET_ARC_POINTS)), material)
    line.computeLineDistances()
    line.renderOrder = 6
    line.visible = false
    ctx.scene.add(line)
    // the curve's own top is halfway to its control point
    const apex = from.clone().lerp(to, 0.5).lerp(top, 0.5)
    return { event, line, apex, sprite: makeSprite(ctx, { anchorY: 0 }) }
  })
  return frame => {
    for (const { event, line, apex, sprite } of arcs) {
      const shown = frame.t >= event.t && frame.t - event.t < RESET_SHOW_SECONDS
      line.visible = sprite.visible = shown
      if (shown) showLabel(ctx, sprite, tag, apex)
    }
  }
}

// One mesh per racer of `geometry`, sat on the ground at its car each frame and colored by tone(racer, focus); a car
// the game has just reset is see-through. material: () => a material, one per car. geometry: one for every car, or
// racer => that racer's own.
export function carMeshes(ctx, geometry, material, tone, { minPx = 16, lengthMeters = CAR_LENGTH_METERS, castShadow = false, order = 5 } = {}) {
  const geometryOf = typeof geometry === 'function' ? geometry : () => geometry
  const cars = ctx.lab.racers.map(racer => {
    const car = new THREE.Mesh(geometryOf(racer), material())
    car.material.transparent = true
    car.material.vertexColors = car.geometry.hasAttribute('color')   // a car's parts shaded, the racer's tone over them
    car.castShadow = castShadow
    car.renderOrder = order
    ctx.scene.add(car)
    return car
  })
  const update = frame => cars.forEach((car, i) => {
    const state = frame.states[i]
    car.visible = !!state
    if (!state) return
    placeCar(ctx, car, state, frame.positions[i], { minPx, lengthMeters })
    car.material.color.copy(tone(ctx.lab.racers[i], frame.focus))
    car.material.opacity = isGhosted(state) ? 0.4 : 1
  })
  update.meshes = cars   // for a look that hangs something on the cars
  return update
}

// Cars as flat arrowheads painted on the ground, in the badges' scheme: a human solid ink with a paper rim, AI paper
// with an ink rim, the focus racer red. Reads on a surface of any gray.
const ARROW_RIM_SCALE = 1.45
export function arrowCars(ctx, { minPx = 15 } = {}) {
  const { palette } = ctx
  const paper = palette.color('bg'), ink = palette.color('fg'), red = palette.color('accent')
  const fill = (racer, focus) => (racer === focus ? red : racer.ai ? paper : ink)
  const rim = (racer, focus) => (racer === focus || !racer.ai ? paper : ink)
  const rimGeometry = arrowGeometry().scale(ARROW_RIM_SCALE, 1, ARROW_RIM_SCALE)
  return together(
    carMeshes(ctx, rimGeometry, () => paintMaterial(), rim, { minPx, order: 5 }),
    carMeshes(ctx, arrowGeometry(), () => paintMaterial(), fill, { minPx, order: 6 }),
  )
}

// a lit road with walls down its edges: what most looks start from. -> the road's mesh
export function slabRoad(ctx, { color, wallColor, wallDepth = 2 }) {
  const road = new THREE.Mesh(roadGeometry(ctx), new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }))
  const walls = new THREE.Mesh(skirtGeometry(ctx, { depth: wallDepth }), new THREE.MeshLambertMaterial({ color: wallColor, side: THREE.DoubleSide }))
  ctx.scene.add(road, walls)
  return road
}

// daylight from one low side, so slopes and banks facing it are lighter than those facing away
export function sideLight(ctx, { sun = 2.4, sky = 1.3 } = {}) {
  const { scene, world, palette } = ctx
  scene.add(new THREE.HemisphereLight(0xffffff, palette.shade(0.5), sky))
  const light = new THREE.DirectionalLight(0xffffff, sun)
  light.position.set(-world.radius, world.radius * 0.6, world.radius * 0.4)
  scene.add(light)
  return light
}

// run several parts' updates as one
export const together = (...updates) => frame => { for (const update of updates) update?.(frame) }
