// Look 8, Land: the track set into a landscape. The ground around the road is the game's own (lab.terrain, from
// tools/extract-track-terrain.py) when it's known, else guessed from the road's own heights, and drawn as faceted
// low-poly terrain under a low sun, each facet its own gray, so hills and hollows read the way they do on a relief
// map; the game's land is also toned by what it's made of (asphalt, gravel, sand, ...). The eye goes to the lie of the
// land; the road is inlaid in it.
import * as THREE from 'three'
import { roadGeometry, skirtGeometry, finishLine, paintMaterial, badges, boxCarGeometry, carMeshes, carTones, eventRings, resetArcs, together } from '../labKit.js'

const GRID_CELLS = 48                // terrain cells per side: big enough that each facet shows
const REAL_GRID_CELLS = 160          // with the game's own land: finer, so its berms and jumps by the road show without zigzags
const UNDER_ROAD_METERS = 0.15       // with the game's land, land under the road (drawn finer, on the same land) sits this
                                     // much lower, so its coarser facets don't come up through it; the road just lies on
                                     // the land, no walls, no step
const ROAD_ON_TOP = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }   // the road wins where they meet
const EDGE_LINE_WIDTH = 0.05         // each edge line's share of the road's half-width (about half a meter on most roads)
const EDGE_LINE_LIFT_METERS = 0.03   // how far the edge lines sit over the road's surface
const LAND_RADII = 1.25              // the land reaches this far from the track's middle, in track radii
const HEIGHT_SAMPLE_EVERY = 3        // every nth road frame is a height sample
const NEARNESS_POWER = 3             // how sharply a sample's pull on the terrain falls with distance
const SMOOTHING_METERS = 12          // distances are padded by this, so the terrain doesn't spike at a sample
const TERRAIN_DROP_METERS = 1.5      // the land sits this far under the road (real meters), so it never pokes through
const JITTER = 0.5                   // each grid point is nudged up to this share of a cell, for an uneven facet pattern
const ROAD_WALL_METERS = 3           // the road's edge walls, real meters, down into the land
const BANK_CARRY_METERS = 25         // how far past each edge the road's cross slope is carried into the land
const LOW_SHADE = 0.1, HIGH_SHADE = 0.45   // the land's gray at the road's lowest and highest, from background (0) to ink (1)
// With the game's land, the road's surfaces in their own colors (tarmac and gravel, sampled from the game's top-down
// view of Clayridge) and all other ground one muted earth tone: the game's surface types are how it drives, not how
// it looks (Clayridge's forest floor is "sand"), so only the road's are worth telling apart.
const SURFACE_COLORS = { land: '#857B67', grass: '#6e734d', sand: '#B1947C', gravel: '#897162', mud: '#857B67', asphalt: '#42423F' }
const LOW_LAND_DARKER = 0.3          // the island's lowest point this much darker than its highest (toward black)
const ROAD_DARKER = 0                // the road's share darker than the same surface in the land: none, the edge lines outline it
                                     // (tarmac and gravel: sampled from the game's own top-down view of Clayridge)
const SUN_INTENSITY = 4, SKY_INTENSITY = 0.5
const CAR_MIN_PIXELS = 18

// a repeatable pseudo-random number in 0..1 for a grid point, so the facets don't change between builds
const HASH_X = 127.1, HASH_Z = 311.7, HASH_SCALE = 43758.5453
function scatter(column, row) {
  const wave = Math.sin(column * HASH_X + row * HASH_Z) * HASH_SCALE
  return wave - Math.floor(wave)
}

// Without the game's land: (x, z) -> a guessed height, scene coordinates: the road's heights averaged, nearer ones
// counting far more. The samples are the road's two edges, and a point past each where the road's own cross slope
// carries on, so a banked corner gets a bank of land outside it and a hollow inside.
function guessedLand(lab, world) {
  const samples = lab.routes.flatMap(route => route.frames.filter((_, k) => k % HEIGHT_SAMPLE_EVERY === 0).flatMap(frame => {
    const carryOn = (edge, direction) => ({
      x: edge.x + frame.across.x * BANK_CARRY_METERS * direction,
      y: edge.y + frame.bank * BANK_CARRY_METERS * direction,
      z: edge.z + frame.across.z * BANK_CARRY_METERS * direction,
    })
    return [frame.left, frame.right, carryOn(frame.left, -1), carryOn(frame.right, 1)].map(world.point)
  }))
  return (x, z) => {
    let weighted = 0, total = 0
    for (const sample of samples) {
      const distance = Math.hypot(x - sample.x, z - sample.z) + SMOOTHING_METERS
      const weight = 1 / distance ** NEARNESS_POWER
      weighted += sample.y * weight
      total += weight
    }
    return weighted / total
  }
}

export default {
  name: 'Land',
  pitch: 'The road inlaid in faceted low-poly terrain under a low sun, like a relief map: the game\'s own land, colored by what it\'s made of.',
  flies: true,   // cars leave the land over a jump, as in the game
  build(ctx) {
    const roadColor = buildLand(ctx)
    finishLine(ctx)
    return together(
      landCars(ctx, carTones(ctx, roadColor)),
      badges(ctx, { risePx: 14 }),
      eventRings(ctx, { color: ctx.palette.color('accent') }),
      resetArcs(ctx, { color: ctx.palette.color('fg') }),
    )
  },
}

// the cars for a land: the toy saloons, at least CAR_MIN_PIXELS long; tone as carMeshes'. -> carMeshes' update
export const landCars = (ctx, tone) => carMeshes(ctx, boxCarGeometry(), () => new THREE.MeshLambertMaterial(), tone, { minPx: CAR_MIN_PIXELS })

// Light the scene and lay the land, the road on it and its white edge lines (no finish line, no cars): the scenery
// the race replay page draws too. -> the road's color, for car tones that stand off it
export function buildLand(ctx) {
  const { scene, palette, world, lab } = ctx
  scene.add(new THREE.HemisphereLight(0xffffff, palette.shade(0.6), SKY_INTENSITY))
  const sun = new THREE.DirectionalLight(0xffffff, SUN_INTENSITY)
  sun.position.set(-world.radius, world.radius * 0.3, world.radius * 0.5)
  scene.add(sun)

  const cells = lab.terrain ? REAL_GRID_CELLS : GRID_CELLS
  const reach = world.radius * LAND_RADII, cell = reach * 2 / cells
  // the land's height at a scene point: the game's land, or guessed from the road. Under the road the game's sits
  // UNDER_ROAD_METERS lower: the road is drawn on the same land from points a meter apart, and the land's coarser
  // facets, cutting straight across a dip, would otherwise come up through it. Everywhere else it's the land's own.
  const gameLand = (x, z) => {
    const ground = world.ground(x, z)
    const height = lab.terrain.heightAt(ground.x, ground.z)
    const spot = lab.locate(ground.x, ground.z, height)
    const underRoad = spot && Math.abs(spot.across) <= spot.halfWidth
    return world.height(height - (underRoad ? UNDER_ROAD_METERS : 0))
  }
  const heightAt = lab.terrain ? gameLand : guessedLand(lab, world)
  const drop = lab.terrain ? 0 : TERRAIN_DROP_METERS * world.relief   // the game's land is where the road is: no drop
  const pointsPerSide = cells + 1
  const positions = [], surfaces = []
  for (let row = 0; row < pointsPerSide; row++) {
    for (let column = 0; column < pointsPerSide; column++) {
      const gridX = -reach + (column + (scatter(column, row) - 0.5) * JITTER) * cell
      const gridZ = -reach + (row + (scatter(row, column) - 0.5) * JITTER) * cell
      // a round island: points past its rim are pulled in onto the rim
      const pullIn = Math.min(1, reach / Math.hypot(gridX, gridZ))
      const x = gridX * pullIn, z = gridZ * pullIn
      positions.push(x, heightAt(x, z) - drop, z)
      const ground = world.ground(x, z)
      surfaces.push(lab.terrain ? lab.terrain.surfaceAt(ground.x, ground.z) : 'land')
    }
  }
  // each point's color: with the game's land, its surface's, darker the lower it lies; else a gray from the
  // island's lowest point to its highest
  const heights = positions.filter((_, k) => k % 3 === 1)
  const lowest = Math.min(...heights), span = Math.max(...heights) - lowest || 1
  const black = new THREE.Color('#000000')
  const tones = heights.flatMap((height, k) => {
    const rise = (height - lowest) / span
    if (!lab.terrain) return palette.shade(LOW_SHADE + (HIGH_SHADE - LOW_SHADE) * rise).toArray()
    return new THREE.Color(SURFACE_COLORS[surfaces[k]]).lerp(black, LOW_LAND_DARKER * (1 - rise)).toArray()
  })
  const indices = []
  for (let row = 0; row < cells; row++) {
    for (let column = 0; column < cells; column++) {
      const corner = row * pointsPerSide + column, below = corner + pointsPerSide
      indices.push(corner, below, corner + 1, corner + 1, below, below + 1)
    }
  }
  const landGeometry = new THREE.BufferGeometry()
  landGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  landGeometry.setAttribute('color', new THREE.Float32BufferAttribute(tones, 3))
  landGeometry.setIndex(indices)
  landGeometry.computeVertexNormals()
  scene.add(new THREE.Mesh(landGeometry, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide })))

  const roadColor = palette.color('road')
  // faceted like the land, so each jump's face and back catch the sun differently; with the game's land, each point
  // painted by what the road is made of there
  const road = roadGeometry(ctx)
  if (lab.terrain) {
    const corners = road.getAttribute('position')
    const paints = Array.from({ length: corners.count }, (_, k) => {
      const ground = world.ground(corners.getX(k), corners.getZ(k))
      return new THREE.Color(SURFACE_COLORS[lab.terrain.surfaceAt(ground.x, ground.z)]).lerp(black, ROAD_DARKER).toArray()
    })
    road.setAttribute('color', new THREE.Float32BufferAttribute(paints.flat(), 3))
  }
  scene.add(new THREE.Mesh(road, new THREE.MeshLambertMaterial(lab.terrain
    ? { vertexColors: true, flatShading: true, side: THREE.DoubleSide, ...ROAD_ON_TOP }
    : { color: roadColor, flatShading: true, side: THREE.DoubleSide })))
  // walls down the road's edges into a guessed land, which may lie a little off; the game's land needs none
  if (!lab.terrain) scene.add(new THREE.Mesh(skirtGeometry(ctx, { depth: ROAD_WALL_METERS * world.relief }), new THREE.MeshLambertMaterial({ color: palette.mix('road', 'bg', 0.3), side: THREE.DoubleSide })))
  // thin painted lines along both edges, flat on the road's surface: with no walls or step, they outline a road
  // that's the same stuff as the land beside it (gravel on gravel)
  const edgeLine = paintMaterial({ color: palette.lightest() })
  scene.add(new THREE.Mesh(roadGeometry(ctx, { from: -1, to: -1 + EDGE_LINE_WIDTH, lift: EDGE_LINE_LIFT_METERS * world.relief }), edgeLine))
  scene.add(new THREE.Mesh(roadGeometry(ctx, { from: 1 - EDGE_LINE_WIDTH, to: 1, lift: EDGE_LINE_LIFT_METERS * world.relief }), edgeLine))
  return roadColor
}
