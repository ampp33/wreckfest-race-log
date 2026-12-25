// The replay's three.js scene parts, for the land (land.js) and the cars on it (replayLand.js). Each takes the scene's
// ctx: { scene, camera, renderer, course (course.js), world (makeWorld), palette (readPalette), metersPerPixel }.
// Geometry builders return a BufferGeometry in scene coordinates; moving parts add themselves to ctx.scene and return
// an update(frame) to call every frame.
//
// Everything that lies on the road is built from the road's own surface (the course's frames, roadPoint and
// onSurface), lifted a few centimeters and drawn with a depth offset, so it reads as paint on the road.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { roadPoint, roadRows, onSurface, SURFACE_STEP_METERS, lerpPoint, resetGhostSeconds } from './course.js'

const PAINT_LIFT_METERS = 0.05       // how far paint (the finish line) sits over the road's surface
const CHECKER_METERS = 1.5           // one square of the start/finish line
const CHECKER_ROWS = 2
export const CAR_LENGTH_METERS = 4.4
export const CAR_WIDTH_METERS = 1.9
const PALETTE_TOKENS = ['bg', 'panel', 'fg', 'muted', 'faint', 'grid', 'accent', 'other', 'road']

// polygon offset that pulls paint toward the camera in depth, so it wins against the road it lies on
const PAINT_OFFSET = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }
export const paintMaterial = options => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, depthWrite: false, ...PAINT_OFFSET, ...options })

// ---------------------------------------------------------------- palette and world
// The page's color tokens as three.js colors. shade(f): a gray between the background (0) and the ink (1);
// lightest / darkest: the theme's near-white and near-black, whichever token holds them.
export function readPalette(host, dark) {
  const style = getComputedStyle(host)
  const css = Object.fromEntries(PALETTE_TOKENS.map(name => [name, style.getPropertyValue(`--${name}`).trim()]))
  const color = name => new THREE.Color(css[name])
  const mix = (from, to, fraction) => color(from).lerp(color(to), fraction)
  return {
    css, dark, color, mix,
    shade: fraction => mix('bg', 'fg', fraction),
    lightest: () => color(dark ? 'fg' : 'panel'),
    darkest: () => color(dark ? 'bg' : 'fg'),
  }
}

// Game coordinates (meters, y up, left-handed) -> scene: centered on the track, heights measured from the road's
// lowest point and exaggerated by `relief`, z flipped (unflipped, the track would be drawn mirrored).
// The track is the road's own extent, not everywhere a car went: one car driving off into the scenery would shrink
// the track to a corner of the view.
export function makeWorld(course, relief) {
  const edges = course.routes.flatMap(route => route.frames.flatMap(frame => [frame.left, frame.right]))
  const xs = edges.map(edge => edge.x), zs = edges.map(edge => edge.z)
  const west = Math.min(...xs), east = Math.max(...xs), south = Math.min(...zs), north = Math.max(...zs)
  const centerX = (west + east) / 2, centerZ = (south + north) / 2
  return {
    relief, radius: Math.hypot(east - west, north - south) / 2,
    point: p => new THREE.Vector3(p.x - centerX, (p.y - course.lowestY) * relief, -(p.z - centerZ)),
    height: gameY => (gameY - course.lowestY) * relief,           // a game height (meters) in the scene
    ground: (x, z) => ({ x: x + centerX, z: centerZ - z }),       // a scene point's place in the game (meters)
  }
}

// ---------------------------------------------------------------- the road
function geometryOf(positions, uvs, indices) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  if (uvs) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

// The road's surface: a grid, columns at most SURFACE_STEP_METERS apart across, every point at the land's height (the
// game's own surface). uv: x across the road (0 left edge .. 1 right), y along it, route k (of n) running k/n..(k + 1)/n,
// so one texture holds every route's.
export function roadGeometry(ctx) {
  const { course, world } = ctx
  const positions = [], uvs = [], indices = []
  for (const [routeIndex, route] of course.routes.entries()) {
    const alongUv = station => (routeIndex + station / route.length) / course.routes.length
    const firstVertex = positions.length / 3
    const widest = Math.max(...route.frames.map(frame => frame.halfWidth * 2))
    const columns = Math.max(1, Math.ceil(widest / SURFACE_STEP_METERS))
    const rows = roadRows(course, route)
    rows.forEach((line, row) => {
      for (let column = 0; column <= columns; column++) {
        const across = column / columns
        const point = world.point(onSurface(course, lerpPoint(line.left, line.right, across)))
        positions.push(point.x, point.y, point.z)
        uvs.push(across, alongUv(line.station))
      }
      if (row === 0) return
      for (let column = 0; column < columns; column++) {
        const before = firstVertex + (row - 1) * (columns + 1) + column, here = before + columns + 1
        indices.push(before, before + 1, here, before + 1, here + 1, here)
      }
    })
  }
  return geometryOf(positions, uvs, indices)
}

// Walls down both of the road's edges, `depth` scene meters below each edge.
export function skirtGeometry(ctx, { depth = 1 } = {}) {
  const { course, world } = ctx
  const positions = [], indices = []
  for (const route of course.routes) {
    for (const edge of ['left', 'right']) {
      const firstVertex = positions.length / 3
      roadRows(course, route).forEach((line, row) => {
        const top = world.point(onSurface(course, line[edge]))
        positions.push(top.x, top.y, top.z, top.x, top.y - depth, top.z)
        if (row === 0) return
        const before = firstVertex + (row - 1) * 2, here = before + 2
        indices.push(before, before + 1, here, before + 1, here + 1, here)
      })
    }
  }
  return geometryOf(positions, null, indices)
}

// The start/finish line: checkered squares painted on the road, edge to edge.
export function finishLine(ctx, { dark = '#111111', light = '#FFFFFF' } = {}) {
  const { course, world } = ctx
  if (!course.finish) return null
  const roadWidth = Math.hypot(course.finish.right.x - course.finish.left.x, course.finish.right.z - course.finish.left.z)
  const columns = Math.max(4, Math.round(roadWidth / CHECKER_METERS))
  const positions = [], colors = [], indices = []
  const darkColor = new THREE.Color(dark), lightColor = new THREE.Color(light)
  const corner = (column, row) => {
    const station = course.finish.station + (row - CHECKER_ROWS / 2) * CHECKER_METERS
    const point = world.point(onSurface(course, roadPoint(course.primary, station, (column / columns) * 2 - 1)))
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

// ---------------------------------------------------------------- cars
// Car colors by kind of racer, for cars on a surface of `surfaceColor`: humans the theme's extreme that stands off the
// surface, AI halfway back toward the surface. -> racer => THREE.Color
const HALF_LIGHTNESS = 0.5, AI_TOWARD_SURFACE = 0.45
export function carTones(ctx, surfaceColor) {
  const { palette } = ctx
  // the theme's near-white or near-black, whichever stands off the surface
  const human = surfaceColor.getHSL({}).l < HALF_LIGHTNESS ? palette.lightest() : palette.darkest()
  const ai = human.clone().lerp(surfaceColor, AI_TOWARD_SURFACE)
  return racer => (racer.ai ? ai : human)
}

// Sit an object at a car's place, nose (its +z) forward, at least minPx long on screen (a real-size car is a speck from
// above), turned to its recorded pitch, roll and yaw (state.angles: a car without them isn't placed, see carMeshes).
function placeCar(ctx, object, state, position, minPx) {
  const { pitch, roll, yaw } = state.angles
  const scale = Math.max(1, minPx * ctx.metersPerPixel(position) / CAR_LENGTH_METERS)
  object.quaternion.copy(orientationInWorld(ctx.world, state, pitch, roll, yaw))
  object.scale.setScalar(scale)
  // the car turns about the game's own point for it, its ride height over the wheels' bottom, so a car on its roof
  // lies on its roof instead of swinging the body down from where its wheels were
  const pivot = new THREE.Vector3(0, ctx.course.rideHeight * scale, 0)
  object.position.copy(position).add(pivot).sub(pivot.applyQuaternion(object.quaternion))
  object.position.y += Math.max(0, buriedDepth(ctx, object, scale))
}

// How far the top of a car (its roof's corners, or a side's, rolled over) is under the land, or < 0 when it's clear.
// The recorded point sits a little off the model's on a car lying on its roof or side (the model isn't the game's
// car), and an enlarged car is taller than the land expects; this keeps either out of the ground. Only the top
// corners count: the wheels already sit on the ground as placed.
function buriedDepth(ctx, object, scale) {
  const { course, world } = ctx
  const bounds = object.geometry.boundingBox ?? (object.geometry.computeBoundingBox(), object.geometry.boundingBox)
  let deepest = -Infinity
  for (const x of [bounds.min.x, bounds.max.x]) for (const z of [bounds.min.z, bounds.max.z]) {
    const corner = new THREE.Vector3(x, bounds.max.y, z).multiplyScalar(scale).applyQuaternion(object.quaternion).add(object.position)
    const place = world.ground(corner.x, corner.z)
    deepest = Math.max(deepest, world.height(course.terrain.heightAt(place.x, place.z)) - corner.y)
  }
  return deepest
}

const RADIANS_PER_DEGREE = Math.PI / 180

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

// A toy car after an old boxy 70s saloon, for a vehicle with no model of its own: a slab body with a flat bonnet and
// boot, an upright glasshouse with a pale roof, chrome bumpers, a dark grille between square headlights, red tail
// lights and four small wheels. One shape, so one draw call a car; its parts' shades are vertex colors, which the
// racer's tone (the material's color) tints. Nose toward +z, wheels on y = 0, under 500 triangles.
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

// One mesh per racer, sat on the ground at its car each frame and colored by tone(racer); a car the game has just
// reset is see-through (resetGhostSeconds). geometryOf(racer): that racer's car; material: () => a material, one per car.
// -> update(frame: { states[i], positions[i] }), with .meshes
export function carMeshes(ctx, geometryOf, material, tone, { minPx = 16 } = {}) {
  const cars = ctx.course.racers.map(racer => {
    const car = new THREE.Mesh(geometryOf(racer), material())
    car.material.vertexColors = car.geometry.hasAttribute('color')   // a car's parts shaded, the racer's tone over them
    car.renderOrder = 5
    ctx.scene.add(car)
    return car
  })
  const { race, racers } = ctx.course
  const ghostSeconds = resetGhostSeconds(race, racer => {
    const { geometry } = cars[racers.indexOf(racer)]
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    const size = geometry.boundingBox.getSize(new THREE.Vector3())
    return { length: size.z, width: size.x }
  })
  const update = frame => cars.forEach((car, i) => {
    const state = frame.states[i]
    car.visible = !!state?.angles   // no recorded angles (an older replay, or a sample without them): no car
    if (!car.visible) return
    placeCar(ctx, car, state, frame.positions[i], minPx)
    car.material.color.copy(tone(ctx.course.racers[i]))
    // see-through only while ghosted, so the rest are drawn as opaque (no sorting, depth written)
    const ghosted = state.reset != null && state.resetAge < ghostSeconds.get(state.reset)
    if (car.material.transparent !== ghosted) {
      car.material.transparent = ghosted
      car.material.needsUpdate = true
    }
    car.material.opacity = ghosted ? 0.4 : 1
  })
  update.meshes = cars
  return update
}

// A thick line in the accent color around one car (the hovered one), the same width on screen all round whatever its
// shape: the car's silhouette is marked in the stencil buffer, then copies of it in that color, each shifted
// OUTLINE_PIXELS another way across the screen, are drawn where it isn't. Drawn over everything, so the ground doesn't
// hide the line under the wheels. (The renderer needs a stencil buffer.)
// -> update(car): the mesh to outline, already placed, or null for none.
const OUTLINE_PIXELS = 4, OUTLINE_COPIES = 16
export function carOutline(ctx) {
  // transparent only so they're drawn after everything solid, in renderOrder
  const onTop = { side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, stencilWrite: true, stencilRef: 1 }
  const silhouette = new THREE.Mesh(undefined, new THREE.MeshBasicMaterial({ ...onTop, colorWrite: false, stencilZPass: THREE.ReplaceStencilOp }))
  const line = new THREE.InstancedMesh(undefined, new THREE.MeshBasicMaterial({ ...onTop, color: ctx.palette.color('accent'), stencilFunc: THREE.NotEqualStencilFunc }), OUTLINE_COPIES)
  silhouette.renderOrder = 6   // after the cars
  line.renderOrder = 7
  for (const mesh of [silhouette, line]) {
    mesh.visible = mesh.matrixAutoUpdate = mesh.frustumCulled = false
    ctx.scene.add(mesh)
  }
  return car => {
    silhouette.visible = line.visible = !!car?.visible
    if (!line.visible) return
    silhouette.geometry = line.geometry = car.geometry
    car.updateMatrix()
    silhouette.matrix.copy(car.matrix)
    silhouette.matrixWorldNeedsUpdate = true
    const reach = OUTLINE_PIXELS * ctx.metersPerPixel(car.position)
    const screenRight = new THREE.Vector3().setFromMatrixColumn(ctx.camera.matrixWorld, 0).setLength(reach)
    const screenUp = new THREE.Vector3().setFromMatrixColumn(ctx.camera.matrixWorld, 1).setLength(reach)
    for (let k = 0; k < OUTLINE_COPIES; k++) {
      const angle = k / OUTLINE_COPIES * 2 * Math.PI
      const shifted = car.matrix.clone()
      const place = car.position.clone().addScaledVector(screenRight, Math.cos(angle)).addScaledVector(screenUp, Math.sin(angle))
      line.setMatrixAt(k, shifted.setPosition(place))
    }
    line.instanceMatrix.needsUpdate = true
  }
}
