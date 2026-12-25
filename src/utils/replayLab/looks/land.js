// Look 8, Land: the track set into a landscape. The ground around the road is the game's own (lab.terrain, from
// tools/extract-track-terrain.py) when it's known, else guessed from the road's own heights, and drawn as faceted
// low-poly terrain under a low sun, each facet its own gray, so hills and hollows read the way they do on a relief
// map; the game's land is also toned by what it's made of (asphalt, gravel, sand, ...). The eye goes to the lie of the
// land; the road is inlaid in it.
import * as THREE from 'three'
import { TERRAIN_SURFACES } from '../../raceReplay.js'
import { roadGeometry, skirtGeometry, finishLine, paintMaterial, badges, boxCarGeometry, carMeshes, carTones, eventRings, resetArcs, together } from '../labKit.js'
import { roadRows, lerpPoint, SURFACE_STEP_METERS } from '../labData.js'
import { acrossLimits, racingLine } from '../racingLine.js'
import { carGeometryByName } from '../carModels.js'

const GRID_CELLS = 48                // terrain cells per side: big enough that each facet shows
const REAL_GRID_CELLS = 160          // with the game's own land: finer, so its berms and jumps by the road show without zigzags
const UNDER_ROAD_METERS = 0.15       // with the game's land, land under the road (drawn finer, on the same land) sits this
                                     // much lower, so its coarser facets don't come up through it; the road just lies on
                                     // the land, no walls, no step
const ROAD_ON_TOP = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }   // the road wins where they meet
const EDGE_LINE_WIDTH = 0.05         // each edge line's share of the road's half-width (about half a meter on most roads)
const EDGE_LINE_LIFT_METERS = 0.03   // how far the edge lines sit over the road's surface
const EDGE_LINE_CLIP_METERS = 0.25  // an edge line this far inside another route's road is left out (where routes meet)
// With the game's land the edge lines are painted by the land's and the road's own shader (see roadOutline), so they
// show on whichever is on top, and outline all the routes together: none runs across another's road
const PAINTED_LINE_METERS = 0.5      // each line's width, just inside the outline
const OUTLINE_TEXEL_METERS = 0.5     // the outline's distance grid: a texel this many meters across...
const OUTLINE_MAX_TEXELS = 4096      // ...unless the roads span more texels than this: then wider
const OUTLINE_BAND_METERS = 2        // distances kept this far either side of the outline (the line needs only its width)
// The land paints no lines and, by the road, is drawn as if this much further from the camera: its coarse facets,
// poking up through the road, would cover the road and its lines, so the road wins there; but where the road doesn't
// cover it (seen low, past the road's edge) the land still shows, not a hole into the void under the map. Pushed at
// every land point within ROAD_PUSH_REACH_CELLS land cells of the road, so each facet that may reach under it is
// pushed whole (its corners lie up to 1.5 cells apart, with JITTER); the walls down the road's edges, all of them.
const LAND_PUSH_BACK_METERS = 3
const ROAD_PUSH_REACH_CELLS = 1.5, ROAD_PUSH_PROBES = 5   // probes per side, across that reach either way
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
export const SURFACE_COLORS = { land: '#857B67', grass: '#6e734d', sand: '#B1947C', gravel: '#897162', mud: '#857B67', asphalt: '#42423F' }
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

// A Lambert material that colors what it draws by the game's surfaces, worked out for each pixel on screen: the
// surfaces' shares around the land's grid points (terrain.surfaceShares) go to the GPU as two small textures, read
// between grid points there on a smooth (cubic B-spline) curve through the 16 around, and the surface with the
// biggest share colors the pixel. Its edges are the curves where
// two surfaces' shares are equal, sharp at any zoom, softened across one screen pixel. The rest of the material
// (vertex shades, flat shading) works as usual on top.
const MAX_SURFACES = 8   // two textures' four channels each
const BROAD_PATCH_METERS = 30, FINE_PATCH_METERS = 9   // the shades' patches: a broad layer and a finer one over it
const BROAD_PATCH_WEIGHT = 0.7
const SHADE_CONTRAST = 1.2   // how far the patches stretch a surface's shades apart around its middle one
// Ground detail over the patches (see groundDetail): a fine grain, faded out where a screen pixel covers more than it
const GRAIN_METERS = [2.5, 0.8]      // the grain's two layers' sizes
const GRAIN_STRENGTH = 0.14          // its brightness swing, either way, as a share of the color
const ROCK_FROM_SLOPE = 0.6, ROCK_FULL_SLOPE = 1.2   // rise per meter (about 31° and 50°) where ground turns to bare rock
const ROCK_LIGHTER = 1.12            // bare rock: the color's own gray, this much lighter...
const ROCK_KEEPS_COLOR = 0.35        // ...keeping this share of the color
const HOLLOW_RADIUS_CELLS = 4        // a point is in a hollow by how far it lies under the land this many grid cells around
const HOLLOW_FULL_METERS = 2         // a hollow this deep is darkest; a ridge as high, lightest
const HOLLOW_DARKER = 0.22           // the darkest hollow's share darker (a ridge's: half that, lighter)
const WEAR_DARKER = 0.25             // a route's middle, where the tires pack the ground, this share darker
const WEAR_FULL_ACROSS = 0.55, WEAR_NONE_ACROSS = 1.1    // the worn band: full to this share of the half-width, gone by that
// Tire streaks (see tireStreaks): thin dark strips along each route, each its own car's line
const STREAKS_PER_ROUTE = 140                 // old courses: years of cars
const STREAK_WIDTH_METERS = [0.3, 1.0]        // each streak's width, picked between these
const STREAK_OPACITY = [0.07, 0.2]         // and how dark it is (black over the road at this opacity)
const RACING_LINE_REACH_METERS = 28           // how far along the road the racing line may stray from the middle to bend less (racingLine)
// the share of each half of the road the racing line may use: drivers don't take the perfect line, edge to apex to
// edge (and round a long hairpin the perfect line wraps its inside)
const RACING_LINE_ROOM = 0.6
const STREAK_LANE_REACH_METERS = 15          // and a streak from its own lane around it: shorter, so the streaks stay spread
const STREAK_COMMITMENT = [0.4, 1]            // the share of the racing line's swing a streak's car takes: drivers differ
const STREAK_EDGE_GAP_METERS = 0.75           // and none rides right along an edge
const SOLVE_EVERY = 2                         // lines solved on every this many of the road's rows (a meter apart), for speed
const RACING_EDGE_WINDOW_METERS = 40          // a road's edges looked for this far along it either way (acrossLimits)
const STREAK_SPREAD = 0.7                     // its lane's share of the half-width either side of the racing line, at most
const STREAK_DRIFT = [0.3, 1.2]               // how far its line wanders across, meters either way...
const STREAK_DRIFT_METERS = [80, 240]         // ...over this many meters along the road
const STREAK_GAP_METERS = [30, 120]           // it fades in and out along the road over about this many meters
// the streaks' texture: texels across the road (the narrowest streak, 0.3 m, is ~10 across a 15 m road), and along it
// per meter of the longest route (streaks change slowly along the road); fewer along if that's past the GPU's limit
const STREAK_TEXELS_ACROSS = 512, STREAK_TEXELS_PER_METER = 2
// off asphalt a streak doesn't leave rubber, it packs the ground down darker and deeper in its own color: the surface
// is multiplied by its own middle shade, scaled so that shade's strongest channel is this (brown × brown: a richer,
// darker brown, not a gray one); streaks over one another deepen it further
const DIRT_STREAK_STRONGEST = 0.6
// Corners darker (see cornerness): the road's turn per meter, averaged over this many meters either way, so it
// builds through a corner's entry, peaks in its middle and fades on its exit
const CORNER_SMOOTH_METERS = 15
const CORNER_FULL_DEGREES_PER_METER = 1.5     // a turn this tight (or tighter) is a full corner (about a 40 m radius)
const CORNER_DARKER = 0.22                    // a full corner's whole worn band this much darker (black at this opacity)
const CORNER_STREAKS_DARKER = 1               // and its streaks this share darker again
// The surfaces' shades for a race, by surface: SHADES hex colors each, darkest first: the defaults (one color, so all
// shades alike), with the track's own over them (race.palette, from tracks.palette: per surface a "#rrggbb", or a list
// of up to SHADES of them, darkest first) where it has a valid one.
export const SHADES = 3   // shades a surface can have in a palette
const HEX_COLOR = /^#[0-9a-f]{6}$/i
function surfaceShadesOf(race) {
  // one to SHADES colors spread over SHADES: one is all three; two are dark, between, light
  const spread = hexes => Array.from({ length: SHADES }, (_, k) => {
    const at = k * (hexes.length - 1) / (SHADES - 1), before = Math.floor(at)
    return new THREE.Color(hexes[before]).lerp(new THREE.Color(hexes[Math.min(before + 1, hexes.length - 1)]), at - before)
  })
  const shades = Object.fromEntries(Object.entries(SURFACE_COLORS).map(([surface, hex]) => [surface, spread([hex])]))
  for (const [surface, value] of Object.entries(race.palette ?? {})) {
    const hexes = [value].flat()
    if (surface in SURFACE_COLORS && hexes.length >= 1 && hexes.length <= SHADES && hexes.every(hex => HEX_COLOR.test(hex))) shades[surface] = spread(hexes)
  }
  return shades
}

// The land's detail at each grid point, finer than the mesh it's drawn on, as a half-float texture: its slope (the
// height's rise per meter along the game's x and z), how deep it lies in a hollow (meters under the land
// HOLLOW_RADIUS_CELLS around; a ridge's is below 0), and how worn the ground is by the cars (1 down a route's middle,
// 0 off it: routeWear's, given).
function groundDetail(terrain, wear) {
  const { columns, rows, cell, heights } = terrain.surfaceShares()
  const at = (column, row) => heights[clampIndex(row, rows) * columns + clampIndex(column, columns)]
  const around = boxAverage(heights, columns, rows, HOLLOW_RADIUS_CELLS)
  const texels = new Uint16Array(columns * rows * 4)
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const point = row * columns + column
      const slopeX = (at(column + 1, row) - at(column - 1, row)) / (2 * cell)
      const slopeZ = (at(column, row + 1) - at(column, row - 1)) / (2 * cell)
      const values = [slopeX, slopeZ, around[point] - heights[point], wear[point]]
      values.forEach((value, channel) => { texels[point * 4 + channel] = THREE.DataUtils.toHalfFloat(value) })
    }
  }
  const texture = new THREE.DataTexture(texels, columns, rows, THREE.RGBAFormat, THREE.HalfFloatType)
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}
const clampIndex = (index, count) => Math.max(0, Math.min(count - 1, index))

// how far (x, z) is from the segment a -> b, flat
function segmentDistance(x, z, a, b) {
  const stepX = b.x - a.x, stepZ = b.z - a.z
  const along = THREE.MathUtils.clamp(((x - a.x) * stepX + (z - a.z) * stepZ) / (stepX * stepX + stepZ * stepZ || 1e-9), 0, 1)
  return Math.hypot(x - (a.x + stepX * along), z - (a.z + stepZ * along))
}
// whether (x, z) is inside the polygon through corners (flat): a line from it crosses the polygon's sides an odd
// number of times
function insidePolygon(x, z, corners) {
  let inside = false
  corners.forEach((a, k) => {
    const b = corners[(k + 1) % corners.length]
    if ((a.z > z) !== (b.z > z) && x < a.x + (z - a.z) / (b.z - a.z) * (b.x - a.x)) inside = !inside
  })
  return inside
}

// The outline of all the routes' roads together, for painting the edge lines: { texture, place }. Each texel holds how
// far its point lies outside the nearest road (< 0 inside), in meters, kept to OUTLINE_BAND_METERS either way. Each
// stretch of road between two frames is the four-sided piece the road is drawn as (their lines across, joined at the
// edges); inside one, a point's distance is to its two edges only, not to the lines across it, which run on into the
// next piece. place: the game's (x, z) -> the texture (u, v) as (u = x * place.x + place.y, v = z * place.z + place.w).
// shortcut: flat, so where roads cross at different levels (a bridge) their outlines merge; give each level its own
// texture if a track with an over-under needs it
function roadOutline(lab) {
  const edges = lab.routes.flatMap(route => route.frames.flatMap(frame => [frame.left, frame.right]))
  const pad = OUTLINE_BAND_METERS + OUTLINE_TEXEL_METERS
  const minX = edges.reduce((low, point) => Math.min(low, point.x), Infinity) - pad
  const maxX = edges.reduce((high, point) => Math.max(high, point.x), -Infinity) + pad
  const minZ = edges.reduce((low, point) => Math.min(low, point.z), Infinity) - pad
  const maxZ = edges.reduce((high, point) => Math.max(high, point.z), -Infinity) + pad
  const texel = Math.max(OUTLINE_TEXEL_METERS, (maxX - minX) / OUTLINE_MAX_TEXELS, (maxZ - minZ) / OUTLINE_MAX_TEXELS)
  const columns = Math.ceil((maxX - minX) / texel) + 1, rows = Math.ceil((maxZ - minZ) / texel) + 1
  const outside = new Float32Array(columns * rows).fill(OUTLINE_BAND_METERS)
  for (const route of lab.routes) {
    const frames = route.frames, last = route.loop ? frames.length : frames.length - 1
    for (let k = 0; k < last; k++) {
      const from = frames[k], to = frames[(k + 1) % frames.length]
      const corners = [from.left, to.left, to.right, from.right]   // around the piece: along its left edge, back along its right
      // the texels the piece (and OUTLINE_BAND_METERS past it) covers
      const firstColumn = clampIndex(Math.floor((Math.min(...corners.map(c => c.x)) - OUTLINE_BAND_METERS - minX) / texel), columns)
      const lastColumn = clampIndex(Math.ceil((Math.max(...corners.map(c => c.x)) + OUTLINE_BAND_METERS - minX) / texel), columns)
      const firstRow = clampIndex(Math.floor((Math.min(...corners.map(c => c.z)) - OUTLINE_BAND_METERS - minZ) / texel), rows)
      const lastRow = clampIndex(Math.ceil((Math.max(...corners.map(c => c.z)) + OUTLINE_BAND_METERS - minZ) / texel), rows)
      for (let row = firstRow; row <= lastRow; row++) {
        for (let column = firstColumn; column <= lastColumn; column++) {
          const x = minX + column * texel, z = minZ + row * texel
          const toEdges = Math.min(segmentDistance(x, z, from.left, to.left), segmentDistance(x, z, from.right, to.right))
          const pastEdge = insidePolygon(x, z, corners)
            ? -toEdges
            : Math.min(toEdges, segmentDistance(x, z, from.left, from.right), segmentDistance(x, z, to.left, to.right))
          const point = row * columns + column
          outside[point] = Math.min(outside[point], pastEdge)
        }
      }
    }
  }
  const texels = new Uint16Array(columns * rows)
  outside.forEach((meters, point) => { texels[point] = THREE.DataUtils.toHalfFloat(Math.max(meters, -OUTLINE_BAND_METERS)) })
  const texture = new THREE.DataTexture(texels, columns, rows, THREE.RedFormat, THREE.HalfFloatType)
  texture.magFilter = texture.minFilter = THREE.LinearFilter   // read between texels: the outline runs smooth between them
  texture.needsUpdate = true
  // texel centers at u = (column + 0.5) / columns
  const place = new THREE.Vector4(1 / (texel * columns), (0.5 - minX / texel) / columns, 1 / (texel * rows), (0.5 - minZ / texel) / rows)
  return { texture, place }
}

// each grid value averaged with those up to radius cells away each way (a box), edges clamped
function boxAverage(values, columns, rows, radius) {
  const pass = (source, step, count, lines, lineStep) => {
    const out = new Float32Array(source.length)
    for (let line = 0; line < lines; line++) {
      for (let k = 0; k < count; k++) {
        let sum = 0
        for (let offset = -radius; offset <= radius; offset++) sum += source[line * lineStep + clampIndex(k + offset, count) * step]
        out[line * lineStep + k * step] = sum / (2 * radius + 1)
      }
    }
    return out
  }
  return pass(pass(values, 1, columns, rows, columns), columns, rows, columns, 1)
}

// How worn each grid point is by the cars, 0..1: the routes stamped onto the grid every half cell, along and across,
// most down the middle (to WEAR_FULL_ACROSS of the half-width), none by WEAR_NONE_ACROSS
function routeWear(routes, { columns, rows, cell, originX, originZ }) {
  const wear = new Float32Array(columns * rows)
  const step = cell / 2
  const stamp = (x, z, amount) => {
    const column = Math.round((x - originX) / cell), row = Math.round((z - originZ) / cell)
    if (column < 0 || column >= columns || row < 0 || row >= rows) return
    wear[row * columns + column] = Math.max(wear[row * columns + column], amount)
  }
  for (const route of routes) {
    const frames = route.frames, last = route.loop ? frames.length : frames.length - 1
    for (let k = 0; k < last; k++) {
      const from = frames[k], to = frames[(k + 1) % frames.length]
      const steps = Math.max(1, Math.ceil(Math.hypot(to.center.x - from.center.x, to.center.z - from.center.z) / step))
      for (let s = 0; s < steps; s++) {
        const along = s / steps
        const centerX = from.center.x + (to.center.x - from.center.x) * along, centerZ = from.center.z + (to.center.z - from.center.z) * along
        const acrossX = from.across.x + (to.across.x - from.across.x) * along, acrossZ = from.across.z + (to.across.z - from.across.z) * along
        const halfWidth = from.halfWidth + (to.halfWidth - from.halfWidth) * along
        for (let across = -halfWidth; across <= halfWidth; across += step) {
          const share = Math.abs(across) / halfWidth
          stamp(centerX + acrossX * across, centerZ + acrossZ * across, 1 - THREE.MathUtils.smoothstep(share, WEAR_FULL_ACROSS, WEAR_NONE_ACROSS))
        }
      }
    }
  }
  return wear
}

// edges: { outline (roadOutline's), color, cutRoad }: the edge lines, painted over the lit surface just inside the
// outline; cutRoad: the land's surface: no lines, and pushed back inside the outline (see LAND_PUSH_BACK_METERS)
function surfaceMaterial(terrain, world, surfaceShades, detail, edges, options) {
  const { columns, rows, cell, originX, originZ, shares } = terrain.surfaceShares()
  const codes = [...shares.keys()].slice(0, MAX_SURFACES)
  const packs = [0, 1].map(pack => {
    const texels = new Uint8Array(columns * rows * 4)
    for (let channel = 0; channel < 4; channel++) {
      const share = shares.get(codes[pack * 4 + channel])
      if (!share) continue
      for (let point = 0; point < columns * rows; point++) texels[point * 4 + channel] = Math.round(share[point] * 255)
    }
    const texture = new THREE.DataTexture(texels, columns, rows)
    texture.magFilter = texture.minFilter = THREE.LinearFilter   // read between grid points
    texture.needsUpdate = true
    return texture
  })
  // each surface's SHADES shades, surface by surface (a surface past the codes present: land's)
  const colors = Array.from({ length: MAX_SURFACES }, (_, k) => surfaceShades[TERRAIN_SURFACES[codes[k]]] ?? surfaceShades.land).flat()
  // a scene point (x, z) -> its place on the textures (0..1, grid points at texel centers): the game's x and z
  // (world.ground: x + its center x, its center z - z) less the grid's origin, in cells, plus half a texel
  const origin = world.ground(0, 0)
  const place = new THREE.Vector4(
    1 / (cell * columns), ((origin.x - originX) / cell + 0.5) / columns,
    -1 / (cell * rows), ((origin.z - originZ) / cell + 0.5) / rows,
  )
  // the outline's place, from the game's (x, z) to the scene's (x, z), as the surfaces' above
  const outline = edges.outline.place
  const outlinePlace = new THREE.Vector4(outline.x, origin.x * outline.x + outline.y, -outline.z, origin.z * outline.z + outline.w)
  const material = new THREE.MeshLambertMaterial(options)
  // three.js shares a compiled shader between materials with the same onBeforeCompile: the cut, or the streaks, make it another
  material.customProgramCacheKey = () => (edges.cutRoad ? 'land-cut' : edges.streaks ? 'land-whole-streaks' : 'land-whole')
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      surfaceShares: { value: packs[0] }, moreSurfaceShares: { value: packs[1] }, surfaceShades: { value: colors },
      surfacePlace: { value: place }, surfaceGridSize: { value: new THREE.Vector2(columns, rows) },
      groundDetail: { value: detail }, relief: { value: world.relief },
      roadOutline: { value: edges.outline.texture }, outlinePlace: { value: outlinePlace }, edgeColor: { value: edges.color },
      roadStreaks: { value: edges.streaks ?? null },
    })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec4 surfacePlace;\nuniform float relief;\nattribute float roadPush;\nvarying vec2 vSurfacePlace;\nvarying vec2 vGround;\nvarying vec2 vRoadUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurfacePlace = vec2(transformed.x * surfacePlace.x + surfacePlace.y, transformed.z * surfacePlace.z + surfacePlace.w);\nvGround = transformed.xz;\nvRoadUv = uv;')
      // the cut land's points by the road (roadPush 1) drawn as if LAND_PUSH_BACK_METERS further from the camera, at
      // the same place on screen: done per point rather than per pixel (gl_FragDepth), which would turn off the GPU's
      // early depth test for all of the land
      .replace('#include <project_vertex>', `#include <project_vertex>
${edges.cutRoad ? `if (roadPush > 0.5) {
  vec4 pushedClip = projectionMatrix * vec4(mvPosition.xyz - vec3(0.0, 0.0, ${LAND_PUSH_BACK_METERS.toFixed(1)} * relief), 1.0);   // view space looks down -z
  gl_Position.z = pushedClip.z / pushedClip.w * gl_Position.w;
}` : ''}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D surfaceShares, moreSurfaceShares, groundDetail, roadOutline, roadStreaks;
varying vec2 vRoadUv;   // the road's (see roadGeometry): where it is on roadStreaks
uniform vec4 outlinePlace;
uniform vec3 edgeColor;
uniform float relief;   // the scene's heights per game meter
uniform vec3 surfaceShades[${MAX_SURFACES * SHADES}];
uniform vec2 surfaceGridSize;
varying vec2 vSurfacePlace;
varying vec2 vGround;   // the scene's x, z: meters
// Soft patches over the ground, 0..1: value noise, a broad layer and a finer one, so each surface drifts between its
// shades like worn and fresh ground, mown and long grass.
float scatterAt(vec2 cell) { return fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453); }
float valueNoise(vec2 point) {
  vec2 cell = floor(point), within = fract(point), ease = within * within * (3.0 - 2.0 * within);
  return mix(mix(scatterAt(cell), scatterAt(cell + vec2(1.0, 0.0)), ease.x),
             mix(scatterAt(cell + vec2(0.0, 1.0)), scatterAt(cell + vec2(1.0, 1.0)), ease.x), ease.y);
}
float patches() {
  return ${BROAD_PATCH_WEIGHT.toFixed(2)} * valueNoise(vGround / ${BROAD_PATCH_METERS.toFixed(1)}) + ${(1 - BROAD_PATCH_WEIGHT).toFixed(2)} * valueNoise(vGround / ${FINE_PATCH_METERS.toFixed(1)} + 17.0);
}
// a surface's color where the patches are at amount: its darkest shade at 0, the middle at 0.5, its lightest at 1
vec3 shadeOf(int surface, float amount) {
  vec3 dark = surfaceShades[surface * ${SHADES}], middle = surfaceShades[surface * ${SHADES} + 1], light = surfaceShades[surface * ${SHADES} + 2];
  vec3 shade = amount < 0.5 ? mix(dark, middle, amount * 2.0) : mix(middle, light, amount * 2.0 - 1.0);
  return clamp(middle + (shade - middle) * ${SHADE_CONTRAST.toFixed(2)}, 0.0, 1.0);
}
// the cubic B-spline's weights for the four grid points around, the point being fraction of the way past the second
vec4 splineWeights(float fraction) {
  vec4 distances = vec4(1.0, 2.0, 3.0, 4.0) - fraction;
  vec4 cubes = distances * distances * distances;
  float first = cubes.x, second = cubes.y - 4.0 * cubes.x, third = cubes.z - 4.0 * cubes.y + 6.0 * cubes.x;
  return vec4(first, second, third, 6.0 - first - second - third) / 6.0;
}
// A texture read on the B-spline through the 4x4 texels around: four of the GPU's own in-between reads, each placed
// between a pair of texels so its blend is that pair's weights (the usual trick, GPU Gems 2 ch. 20). Every grid
// texture (the surfaces' shares, the ground's detail) is the same grid read at the same place, so the reads' places
// and blends are worked out once a pixel (placeGridReads) and shared.
vec4 gridReads;          // the four reads' places: (x, x, z, z)
vec2 gridReadBlends;     // and how far toward the first of each pair, along x and z
void placeGridReads() {
  vec2 texel = vSurfacePlace * surfaceGridSize - 0.5;
  vec2 fraction = fract(texel);
  texel -= fraction;
  vec4 acrossX = splineWeights(fraction.x), acrossZ = splineWeights(fraction.y);
  vec4 pairWeights = vec4(acrossX.xz + acrossX.yw, acrossZ.xz + acrossZ.yw);
  gridReads = (texel.xxyy + vec2(-0.5, 1.5).xyxy + vec4(acrossX.yw, acrossZ.yw) / pairWeights) / surfaceGridSize.xxyy;
  gridReadBlends = vec2(pairWeights.x / (pairWeights.x + pairWeights.y), pairWeights.z / (pairWeights.z + pairWeights.w));
}
vec4 smoothRead(sampler2D grid) {
  return mix(mix(texture2D(grid, gridReads.yw), texture2D(grid, gridReads.xw), gridReadBlends.x),
             mix(texture2D(grid, gridReads.yz), texture2D(grid, gridReads.xz), gridReadBlends.x), gridReadBlends.y);
}
// A layer of value noise this many meters across, faded to its middle where a screen pixel covers more than half of it
// (so it doesn't shimmer zoomed out)
float grain(float meters, float seed) {
  float footprint = length(fwidth(vGround));
  float fade = 1.0 - smoothstep(meters * 0.25, meters * 0.5, footprint);
  return (valueNoise(vGround / meters + seed) - 0.5) * fade;
}
// whether this pixel is on the land's grid: past its edge the reads would smear its last row outward
bool onGrid() { return all(greaterThan(vSurfacePlace, vec2(0.0))) && all(lessThan(vSurfacePlace, vec2(1.0))); }
// The surface color with the ground's detail on it (see groundDetail; read once a pixel, at the start of main):
// fine grain, bare rock on steep banks, hollows darker and ridges lighter, the routes' worn middles darker.
vec3 groundTone(vec3 color, vec4 detail) {
  float steep = smoothstep(${ROCK_FROM_SLOPE.toFixed(2)}, ${ROCK_FULL_SLOPE.toFixed(2)}, length(detail.xy));
  vec3 rock = mix(vec3(dot(color, vec3(0.299, 0.587, 0.114)) * ${ROCK_LIGHTER.toFixed(2)}), color, ${ROCK_KEEPS_COLOR.toFixed(2)});
  color = mix(color, rock, steep);
  float hollow = clamp(detail.z / ${HOLLOW_FULL_METERS.toFixed(1)}, -1.0, 1.0);
  color *= 1.0 - ${HOLLOW_DARKER.toFixed(2)} * (hollow > 0.0 ? hollow : hollow * 0.5);
  color *= 1.0 - ${WEAR_DARKER.toFixed(2)} * detail.w;
  float grains = grain(${GRAIN_METERS[0].toFixed(1)}, 41.0) + grain(${GRAIN_METERS[1].toFixed(1)}, 83.0);
  return clamp(color * (1.0 + ${(GRAIN_STRENGTH * 2).toFixed(2)} * grains), 0.0, 1.0);
}
// how much of this pixel the edge lines cover, 0..1: of the stretch of the outline's distances the pixel spans, the
// share on the band PAINTED_LINE_METERS wide just inside the outline. Never wider than the line: far off, where a pixel
// spans meters, it fades instead of spreading onto the land beside the road
float pastRoadEdge() {
  return texture2D(roadOutline, vec2(vGround.x * outlinePlace.x + outlinePlace.y, vGround.y * outlinePlace.z + outlinePlace.w)).r;
}
float edgeLine() {
  float pastEdge = pastRoadEdge();
  float halfPixel = max(fwidth(pastEdge), 1e-5) * 0.5;
  float onLine = min(pastEdge + halfPixel, 0.0) - max(pastEdge - halfPixel, -${PAINTED_LINE_METERS.toFixed(2)});
  return clamp(onLine / (2.0 * halfPixel), 0.0, 1.0);
}
vec3 surfaceColor(vec4 detail) {
  vec4 first = smoothRead(surfaceShares), more = smoothRead(moreSurfaceShares);
  float share[${MAX_SURFACES}] = float[](first.r, first.g, first.b, first.a, more.r, more.g, more.b, more.a);
  float best = -1.0, next = -1.0;
  int bestSurface = 0, nextSurface = 0;
  for (int k = 0; k < ${MAX_SURFACES}; k++) {
    if (share[k] > best) { next = best; nextSurface = bestSurface; best = share[k]; bestSurface = k; }
    else if (share[k] > next) { next = share[k]; nextSurface = k; }
  }
  // the lead over the runner-up is 0 on their edge: blend the two across the one pixel where it is
  float lead = best - next;
  float clear = clamp(lead / max(fwidth(lead), 1e-5), 0.0, 1.0);
  float amount = patches();
  vec3 bestColor = shadeOf(bestSurface, amount), nextColor = shadeOf(nextSurface, amount);
  return groundTone(mix(mix(bestColor, nextColor, 0.5), bestColor, clear), detail);
}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= surfaceColor(gridDetail);')
      // the grid's reads placed, and the ground's detail read, once for the whole pixel
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
placeGridReads();
bool onGridHere = onGrid();
vec4 gridDetail = onGridHere ? smoothRead(groundDetail) : vec4(0.0);`)
      // on the road: its streaks multiplied into the lit color (baked as on-screen sRGB factors, so turned back to the
      // linear color here; see tireStreaks), then the lines unlit, as paint over it was
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
${edges.cutRoad ? '' : `${edges.streaks ? 'gl_FragColor.rgb *= sRGBTransferEOTF(vec4(texture2D(roadStreaks, vRoadUv).rgb, 1.0)).rgb;' : ''}
gl_FragColor.rgb = mix(gl_FragColor.rgb, edgeColor, edgeLine());`}`)
      // lit by the land's own slope there (the detail texture's), not the mesh's coarser facets; past the grid, the mesh's
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (onGridHere) {
  vec2 slope = gridDetail.xy;
  // the scene's z runs against the game's, its heights are relief times the game's
  vec3 sceneNormal = normalize(vec3(-relief * slope.x, 1.0, relief * slope.y));
  normal = normalize((viewMatrix * vec4(sceneNormal, 0.0)).xyz);
}`)
  }
  return material
}

// An indexed geometry as one with each triangle on its own corners, all three in the color colorAt(x, y, z) gives
// for its middle: one flat shade per facet, where shared corners would blend it across each.
function paintFacets(geometry, colorAt) {
  const facets = geometry.toNonIndexed()
  const corners = facets.getAttribute('position'), colors = new Float32Array(corners.count * 3)
  for (let first = 0; first < corners.count; first += 3) {
    const middle = axis => (corners.getComponent(first, axis) + corners.getComponent(first + 1, axis) + corners.getComponent(first + 2, axis)) / 3
    const [red, green, blue] = colorAt(middle(0), middle(1), middle(2)).toArray()
    for (let corner = first; corner < first + 3; corner++) colors.set([red, green, blue], corner * 3)
  }
  facets.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return facets
}

// Tire streaks and darker corners, baked into a texture over the road (a render target: its uv as roadGeometry's
// stackRoutes lays it out; each texel the factor to multiply the road's color by): dark (streakColorAt) at each point's
// own opacity. Per route, a soft band over its worn middle, as dark as the road there is a corner (cornerness), and STREAKS_PER_ROUTE
// thin strips, each a car's line: from its own place across the road, wandering slowly from side to side, fading in
// and out along it, darker in corners. Each strip is soft-edged: clear at its sides, darkest down its middle.
const STREAK_SMOOTH_METERS = 12  // the road the streaks follow: its edges averaged over this many meters either way

// Lines across the road ({ left, right, station }) with their kinks smoothed out: each one's middle, direction across
// and width averaged over the lines within STREAK_SMOOTH_METERS of it along the road (smoothAlong), so streaks placed
// between the edges run smooth where the edges jut
function smoothRows(rows) {
  const smoothed = values => smoothAlong(rows, values, STREAK_SMOOTH_METERS)
  const middles = rows.map(row => lerpPoint(row.left, row.right, 0.5))
  const widths = rows.map(row => Math.hypot(row.right.x - row.left.x, row.right.z - row.left.z) || 1)
  const [x, y, z] = ['x', 'y', 'z'].map(axis => smoothed(middles.map(middle => middle[axis])))
  const [acrossX, acrossZ] = ['x', 'z'].map(axis => smoothed(rows.map((row, k) => (row.right[axis] - row.left[axis]) / widths[k])))
  const halfWidths = smoothed(widths.map(width => width / 2))
  return rows.map((row, k) => {
    const middle = { x: x[k], y: y[k], z: z[k] }
    const length = Math.hypot(acrossX[k], acrossZ[k]) || 1
    const offset = { x: acrossX[k] / length * halfWidths[k], z: acrossZ[k] / length * halfWidths[k] }
    return {
      station: row.station,
      left: { x: middle.x - offset.x, y: middle.y, z: middle.z - offset.z },
      right: { x: middle.x + offset.x, y: middle.y, z: middle.z + offset.z },
    }
  })
}
function tireStreaks(ctx, surfaceShades) {
  const { lab, renderer } = ctx
  const positions = [], colors = [], indices = []
  // the streaks' color by what the road is made of there, multiplied into the road (see the material below): black on
  // asphalt (rubber), else the surface's own color, deepening it (packed dirt; DIRT_STREAK_STRONGEST)
  const { shares } = lab.terrain.surfaceShares()
  const ownTint = surface => {
    const shade = surfaceShades[surface][1].toArray(), strongest = Math.max(...shade) || 1
    return shade.map(channel => channel / strongest * DIRT_STREAK_STRONGEST)
  }
  // as the screen has them (sRGB): the bake multiplies them in as the streaks once did over the drawn road
  const onScreen = ([red, green, blue]) => {
    const color = {}
    new THREE.Color().setRGB(red, green, blue, THREE.LinearSRGBColorSpace).getRGB(color, THREE.SRGBColorSpace)
    return [color.r, color.g, color.b]
  }
  const streakColors = TERRAIN_SURFACES.map(surface => onScreen(surface === 'asphalt' ? [0, 0, 0] : ownTint(surface)))
  // each surface's color by its share there, blended between the land's grid points: the nearest point's main surface
  // alone switched the color in square blocks, one per grid cell, where a streak runs from asphalt onto dirt
  const streakColorAt = ({ x, z }) => {
    const color = [0, 0, 0]
    let total = 0
    for (const code of shares.keys()) {
      const share = lab.terrain.shareAt(code, x, z), own = streakColors[code] ?? streakColors[0]
      total += share
      for (let i = 0; i < 3; i++) color[i] += share * own[i]
    }
    return total > 0 ? color.map(channel => channel / total) : streakColors[0]
  }
  const random = seededRandom(lab.routes.length * 7919 + lab.routes[0].frames.length)
  const between = ([low, high]) => low + (high - low) * random()
  // a strip through rows (each { left, right, station }): at each, points at `across` (-1 left edge .. 1 right) and
  // opacities. Laid out on the road's texture (the road's uv: x across, y along; alongUv: a station's y)
  const addStrip = (rows, alongUv, acrossAndOpacity) => {
    let first = -1, columns = 0
    rows.forEach((row, k) => {
      const points = acrossAndOpacity(row, k)
      if (k === 0) { first = positions.length / 3; columns = points.length }
      for (const { across, opacity } of points) {
        positions.push((across + 1) / 2, alongUv(row.station), 0)
        colors.push(...streakColorAt(lerpPoint(row.left, row.right, (across + 1) / 2)), opacity)
      }
      if (k === 0) return
      const before = first + (k - 1) * columns, here = before + columns
      for (let column = 0; column < columns - 1; column++) indices.push(before + column, before + column + 1, here + column, before + column + 1, here + column + 1, here + column)
    })
  }
  for (const [routeIndex, route] of lab.routes.entries()) {
    // as roadGeometry's stackRoutes lays the routes on the texture
    const alongUv = station => (routeIndex + station / route.length) / lab.routes.length
    // every one of roadRows' lines (a meter apart), as the road has. A loop's are padded with the road either side of
    // its join, so the smoothing sees across it and the ends meet.
    const roadLines = roadRows(lab, route)
    const pad = route.loop ? STREAK_SMOOTH_METERS + 2 * CORNER_SMOOTH_METERS + 3 * RACING_LINE_REACH_METERS : 0
    const before = roadLines.slice(0, -1).filter(row => row.station > route.length - pad).map(row => ({ ...row, station: row.station - route.length }))
    const after = roadLines.slice(1).filter(row => row.station < pad).map(row => ({ ...row, station: row.station + route.length }))
    const rawPadded = [...before, ...roadLines, ...after]
    const padded = smoothRows(rawPadded)
    const unpad = list => list.slice(before.length, before.length + roadLines.length)
    const rows = unpad(padded), corner = unpad(cornerness(padded))
    // a loop's waves fit it a whole number of times, so a streak meets itself at the join
    const fit = meters => (route.loop ? route.length / Math.max(1, Math.round(route.length / meters)) : meters)
    // the road as racingLine takes it: the smoothed rows' middles and directions across, limited by the real edges
    const halfWidths = padded.map(row => Math.hypot(row.right.x - row.left.x, row.right.z - row.left.z) / 2)
    const points = padded.map((row, k) => ({
      x: (row.left.x + row.right.x) / 2, z: (row.left.z + row.right.z) / 2, station: row.station,
      acrossX: (row.right.x - row.left.x) / (2 * halfWidths[k]), acrossZ: (row.right.z - row.left.z) / (2 * halfWidths[k]),
    }))
    const edge = side => rawPadded.map(row => ({ x: row[side].x, z: row[side].z, station: row.station }))
    const limits = acrossLimits(points, edge('left'), edge('right'), RACING_EDGE_WINDOW_METERS, halfWidths)
    // a line through lanes (meters across, per padded row), keeping its middle keepOff(k) meters off the edges at row k
    // (or on the middle of a stretch narrower than that), straying up to about `reach` meters along the road from its
    // lanes to bend less (racingLine): meters across, per padded row
    const lineThrough = (lanes, keepOff, reach) => {
      const low = [], high = []
      limits.low.forEach((edgeLow, k) => {
        const from = edgeLow + keepOff(k), to = limits.high[k] - keepOff(k)
        low.push(from <= to ? from : (from + to) / 2)
        high.push(from <= to ? to : (from + to) / 2)
      })
      // solved on every SOLVE_EVERY-th row (and the last), for speed; the rows between on straight lines between them
      const solved = points.map((_, k) => k).filter(k => k % SOLVE_EVERY === 0 || k === points.length - 1)
      const pick = list => solved.map(k => list[k])
      const coarse = racingLine(pick(points), pick(low), pick(high), pick(lanes), reach)
      const line = new Array(points.length)
      solved.forEach((k, j) => {
        line[k] = coarse[j]
        for (let m = k + 1; j + 1 < solved.length && m < solved[j + 1]; m++) {
          const f = (m - k) / (solved[j + 1] - k)
          line[m] = Math.min(high[m], Math.max(low[m], coarse[j] + (coarse[j + 1] - coarse[j]) * f))
        }
      })
      return line
    }
    const shareOfWidth = meters => unpad(meters.map((across, k) => across / halfWidths[k]))   // -1..1 of each row's
    // the road's racing line, each streak's around it
    const racingMeters = lineThrough(points.map(() => 0), k => (1 - RACING_LINE_ROOM) * halfWidths[k], RACING_LINE_REACH_METERS)
    const racing = shareOfWidth(racingMeters)
    // the darker band follows the racing line: clear at the edges, darkest at its middle, with a point
    // every SURFACE_STEP_METERS across, as the road has, so it lies on the road's bumps rather than cutting under them
    const widest = Math.max(...rows.map(row => Math.hypot(row.right.x - row.left.x, row.right.z - row.left.z)))
    const bandPoints = Math.max(3, Math.ceil(widest / SURFACE_STEP_METERS) + 1)
    addStrip(rows, alongUv, (_, k) => {
      const middle = Math.max(-1, Math.min(1, racing[k])), darkest = CORNER_DARKER * corner[k]
      return Array.from({ length: bandPoints }, (_, p) => {
        const across = -1 + 2 * p / (bandPoints - 1)
        const toEdge = across < middle ? middle + 1 : 1 - middle   // the band fades out linearly to the road's edge
        return { across, opacity: toEdge > 0 ? darkest * (1 - Math.abs(across - middle) / toEdge) : darkest }
      })
    })
    for (let streak = 0; streak < STREAKS_PER_ROUTE; streak++) {
      const middle = (random() * 2 - 1) * STREAK_SPREAD, drift = between(STREAK_DRIFT), opacity = between(STREAK_OPACITY)
      const driftMeters = fit(between(STREAK_DRIFT_METERS)), gapMeters = fit(between(STREAK_GAP_METERS)), widthMeters = between(STREAK_WIDTH_METERS)
      const [driftPhase, gapPhase] = [random(), random()].map(phase => phase * 2 * Math.PI)
      const commitment = between(STREAK_COMMITMENT)
      const turn = (station, meters) => 2 * Math.PI * station / meters   // a row's place in a wave this long
      // its lane: its own place off its share of the racing line, wandering slowly meters either way (a share of the
      // width would swing far on a wide road), smoothed and kept STREAK_EDGE_GAP_METERS off the edges
      const lanes = points.map((point, k) => commitment * racingMeters[k] + middle * halfWidths[k] + drift * Math.sin(turn(point.station, driftMeters) + driftPhase))
      const line = shareOfWidth(lineThrough(lanes, () => widthMeters / 2 + STREAK_EDGE_GAP_METERS, STREAK_LANE_REACH_METERS))
      addStrip(rows, alongUv, (row, k) => {
        const halfWidth = Math.hypot(row.right.x - row.left.x, row.right.z - row.left.z) / 2
        const showing = THREE.MathUtils.smoothstep(0.5 + 0.5 * Math.sin(turn(row.station, gapMeters) + gapPhase), 0.25, 0.6)
        const darkest = opacity * showing * (1 + CORNER_STREAKS_DARKER * corner[k])
        const side = widthMeters / 2 / halfWidth, at = line[k]   // the line keeps the streak on the road (lineThrough)
        return [{ across: at - side, opacity: 0 }, { across: at, opacity: darkest }, { across: at + side, opacity: 0 }]
      })
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
  geometry.setIndex(indices)
  // Each streak is multiplied into the road rather than laid over it: the road is lit (a low sun can make a dirt road as
  // dark as a streak's own color, and a streak laid over it then barely showed), so each darkens it by its share,
  // tinted by its color, however it's lit: road × (1 - opacity + opacity × color). Baked once: drawn with that blend
  // onto white, the texture holds every streak's factors multiplied together, for the road's shader to multiply in.
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    premultipliedAlpha: true,   // the shader's color × opacity, for the factors below
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.DstColorFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  })
  const longest = Math.max(...lab.routes.map(route => route.length))
  const target = new THREE.WebGLRenderTarget(STREAK_TEXELS_ACROSS,
    Math.min(renderer.capabilities.maxTextureSize, Math.ceil(longest * STREAK_TEXELS_PER_METER) * lab.routes.length),
    { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter })
  target.texture.anisotropy = renderer.capabilities.getMaxAnisotropy()
  const scene = new THREE.Scene()
  scene.add(new THREE.Mesh(geometry, material))
  const before = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha() }
  renderer.setRenderTarget(target)
  renderer.setClearColor(0xffffff, 1)
  renderer.render(scene, new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1))   // the texture's (u, v) square
  renderer.setRenderTarget(before.target)
  renderer.setClearColor(before.color, before.alpha)
  geometry.dispose()
  material.dispose()
  return target
}

// How much of a corner the road is at each of its lines across (rows: { left, right, station }), 0..1: its turn per
// meter (how fast the line across swings round), averaged over CORNER_SMOOTH_METERS either way, as a share of
// CORNER_FULL_DEGREES_PER_METER; smoothed again as far, since it tops out at a full corner and would else jump there.
function cornerness(rows) {
  const flat = (p, q) => Math.hypot(q.x - p.x, q.z - p.z)
  // Over a stretch of road the outer edge runs longer than the inner by the road's width times the angle it turns
  // through, so the edges' difference is the turn, and jitter in the edges cancels out (where summing each step's own
  // swing, either way, would add it up and see corners on every straight).
  const leftLonger = rows.map((row, k) => (k === 0 ? 0 : flat(rows[k - 1].left, row.left) - flat(rows[k - 1].right, row.right)))
  const width = rows.map(row => flat(row.left, row.right))
  let from = 0, to = 0, longer = 0, widths = 0
  const corner = []
  for (const row of rows) {
    while (to < rows.length && rows[to].station <= row.station + CORNER_SMOOTH_METERS) { longer += leftLonger[to]; widths += width[to]; to++ }
    while (rows[from].station < row.station - CORNER_SMOOTH_METERS) { longer -= leftLonger[from]; widths -= width[from]; from++ }
    const meters = Math.max(rows[to - 1].station - rows[from].station, 1)
    const turnDegrees = THREE.MathUtils.radToDeg(longer / (widths / (to - from)))
    corner.push(Math.min(1, Math.abs(turnDegrees) / meters / CORNER_FULL_DEGREES_PER_METER))
  }
  return smoothAlong(rows, corner, CORNER_SMOOTH_METERS)
}

// values (one per row, rows in station order) averaged over `meters` either way along the road, each counting less
// the farther it is and nothing at the window's edge, so the average has no jumps where rows come in or leave
function smoothAlong(rows, values, meters) {
  let from = 0, to = 0
  return rows.map(row => {
    while (to < rows.length && rows[to].station <= row.station + meters) to++
    while (rows[from].station < row.station - meters) from++
    let total = 0, weights = 0
    for (let k = from; k < to; k++) {
      const weight = 1 - Math.abs(rows[k].station - row.station) / meters   // 1 for the row itself
      total += weight * values[k]
      weights += weight
    }
    return total / weights
  })
}

// a repeatable 0..1 random number generator (mulberry32), so the streaks are the same every build
function seededRandom(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6D2B79F5) >>> 0
    let mixed = Math.imul(state ^ (state >>> 15), state | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

// An indexed geometry with each corner in the color colorAt(x, y, z) gives for it, blended across the triangles
function paintCorners(geometry, colorAt) {
  const corners = geometry.getAttribute('position'), colors = new Float32Array(corners.count * 3)
  for (let corner = 0; corner < corners.count; corner++) {
    colors.set(colorAt(corners.getX(corner), corners.getY(corner), corners.getZ(corner)).toArray(), corner * 3)
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return geometry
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

// the cars for a land: each racer's own vehicle model (the toy saloon for a car with none), at least CAR_MIN_PIXELS
// long; tone as carMeshes'. Racers in the same car share one geometry. -> carMeshes' update
export function landCars(ctx, tone) {
  const geometries = new Map()
  const geometryOf = name => {
    if (!geometries.has(name)) geometries.set(name, carGeometryByName(name) ?? boxCarGeometry())
    return geometries.get(name)
  }
  return carMeshes(ctx, racer => geometryOf(racer.car), () => new THREE.MeshLambertMaterial(), tone, { minPx: CAR_MIN_PIXELS })
}

// Light the scene and lay the land, the road on it and its white edge lines (no finish line, no cars): the scenery
// the race replay page draws too. -> the road's color, for car tones that stand off it
export function buildLand(ctx) {
  const { scene, palette, world, lab } = ctx
  scene.add(new THREE.HemisphereLight(0xffffff, palette.shade(0.6), SKY_INTENSITY))
  const sun = new THREE.DirectionalLight(0xffffff, SUN_INTENSITY)
  sun.position.set(-world.radius, world.radius * 0.3, world.radius * 0.5)
  scene.add(sun)

  const reach = world.radius * LAND_RADII
  const landGrid = lab.terrain?.surfaceShares()
  const cells = lab.terrain ? REAL_GRID_CELLS : GRID_CELLS
  const cell = reach * 2 / cells
  // the road's footprint on the land's grid (routeWear's: worn is on the road)
  const wear = lab.terrain && routeWear(lab.routes, landGrid)
  const onRoad = (x, z) => {
    const column = Math.round((x - landGrid.originX) / landGrid.cell), row = Math.round((z - landGrid.originZ) / landGrid.cell)
    return column >= 0 && column < landGrid.columns && row >= 0 && row < landGrid.rows && wear[row * landGrid.columns + column] > 0
  }
  // the land's height at a scene point: the game's land, or guessed from the road. Under the road the game's sits
  // UNDER_ROAD_METERS lower: the road is drawn on the same land from points a meter apart, and the land's coarser
  // facets, cutting straight across a dip, would otherwise come up through it. Everywhere else it's the land's own.
  const gameLand = (x, z) => {
    const ground = world.ground(x, z)
    const height = lab.terrain.heightAt(ground.x, ground.z)
    return world.height(height - (onRoad(ground.x, ground.z) ? UNDER_ROAD_METERS : 0))
  }
  const heightAt = lab.terrain ? gameLand : guessedLand(lab, world)
  const drop = lab.terrain ? 0 : TERRAIN_DROP_METERS * world.relief   // the game's land is where the road is: no drop
  // with the game's land: whether the land is pushed back behind the road at a scene point (see
  // LAND_PUSH_BACK_METERS): the road within ROAD_PUSH_REACH_CELLS land cells of it, on a square of probes
  const probeReach = ROAD_PUSH_REACH_CELLS * cell, probeStep = 2 * probeReach / (ROAD_PUSH_PROBES - 1)
  const nearRoad = (x, z) => {
    for (let across = 0; across < ROAD_PUSH_PROBES; across++) {
      for (let along = 0; along < ROAD_PUSH_PROBES; along++) {
        const ground = world.ground(x - probeReach + across * probeStep, z - probeReach + along * probeStep)
        if (onRoad(ground.x, ground.z)) return true
      }
    }
    return false
  }
  const pointsPerSide = cells + 1
  const positions = [], roadPush = []
  for (let row = 0; row < pointsPerSide; row++) {
    for (let column = 0; column < pointsPerSide; column++) {
      const gridX = -reach + (column + (scatter(column, row) - 0.5) * JITTER) * cell
      const gridZ = -reach + (row + (scatter(row, column) - 0.5) * JITTER) * cell
      // a round island: points past its rim are pulled in onto the rim
      const pullIn = Math.min(1, reach / Math.hypot(gridX, gridZ))
      const x = gridX * pullIn, z = gridZ * pullIn
      positions.push(x, heightAt(x, z) - drop, z)
      if (lab.terrain) roadPush.push(nearRoad(x, z) ? 1 : 0)
    }
  }
  let lowest = Infinity, highest = -Infinity   // (a loop: too many points to spread into Math.min)
  for (let k = 1; k < positions.length; k += 3) { lowest = Math.min(lowest, positions[k]); highest = Math.max(highest, positions[k]) }
  const span = highest - lowest || 1
  // each facet's shade: with the game's land, darker the lower it lies (over the surfaces' colors, painted on by
  // surfaceMaterial); else a gray from the island's lowest point to its highest
  const black = new THREE.Color('#000000'), white = new THREE.Color('#FFFFFF')
  const landShade = (x, y) => {
    const rise = (y - lowest) / span
    if (!lab.terrain) return palette.shade(LOW_SHADE + (HIGH_SHADE - LOW_SHADE) * rise)
    return white.clone().lerp(black, LOW_LAND_DARKER * (1 - rise))
  }
  const indices = []
  for (let row = 0; row < cells; row++) {
    for (let column = 0; column < cells; column++) {
      const corner = row * pointsPerSide + column, below = corner + pointsPerSide
      indices.push(corner, below, corner + 1, corner + 1, below, below + 1)
    }
  }
  const gridGeometry = new THREE.BufferGeometry()
  gridGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  if (lab.terrain) gridGeometry.setAttribute('roadPush', new THREE.Float32BufferAttribute(roadPush, 1))
  gridGeometry.setIndex(indices)
  // the game's land is smooth, its shade blended between corners (surfaceMaterial lights it by the land's own finer
  // slopes); a guessed land keeps its facets
  const landGeometry = lab.terrain ? paintCorners(gridGeometry, landShade) : paintFacets(gridGeometry, landShade)
  landGeometry.computeVertexNormals()
  const surfaceShades = surfaceShadesOf(lab.race)
  const detail = lab.terrain && groundDetail(lab.terrain, wear)
  const landLook = { vertexColors: true, flatShading: !lab.terrain, side: THREE.DoubleSide }
  // thin lines along the roads' edges: with no walls or step, they outline a road that's the same stuff as the land
  // beside it (gravel on gravel). With the game's land, painted by the land's and the road's shader alike
  const edges = { outline: lab.terrain && roadOutline(lab), color: palette.lightest() }
  scene.add(new THREE.Mesh(landGeometry, lab.terrain ? surfaceMaterial(lab.terrain, world, surfaceShades, detail, { ...edges, cutRoad: true }, landLook) : new THREE.MeshLambertMaterial(landLook)))

  const roadColor = palette.color('road')
  // faceted like the land, so each jump's face and back catch the sun differently; with the game's land, painted by
  // what the road is made of there and lit by its slopes (worked out as the land's are)
  // its tire streaks, baked (tireStreaks), with the land; the texture goes when the road's material does
  const streaks = lab.terrain && tireStreaks(ctx, surfaceShades)
  const roadMaterial = lab.terrain
    ? surfaceMaterial(lab.terrain, world, surfaceShades, detail, { ...edges, streaks: streaks.texture }, { color: white.clone().lerp(black, ROAD_DARKER), side: THREE.DoubleSide, ...ROAD_ON_TOP })
    : new THREE.MeshLambertMaterial({ color: roadColor, flatShading: true, side: THREE.DoubleSide })
  if (streaks) roadMaterial.addEventListener('dispose', () => streaks.dispose())
  scene.add(new THREE.Mesh(roadGeometry(ctx, { stackRoutes: true }), roadMaterial))
  // walls down the road's edges into the land, so no gap shows between them: a guessed land may lie a little off; the
  // game's land, coarser than the road laid on it, dips under the road's edge in places. There, the land's own colors
  // and light, so the wall reads as the bank under the road
  const wall = skirtGeometry(ctx, { depth: ROAD_WALL_METERS * world.relief })
  wall.computeVertexNormals()
  wall.setAttribute('roadPush', new THREE.Float32BufferAttribute(new Float32Array(wall.getAttribute('position').count).fill(1), 1))
  scene.add(new THREE.Mesh(wall, lab.terrain
    ? surfaceMaterial(lab.terrain, world, surfaceShades, detail, { ...edges, cutRoad: true }, { side: THREE.DoubleSide })
    : new THREE.MeshLambertMaterial({ color: palette.mix('road', 'bg', 0.3), side: THREE.DoubleSide })))
  // else as strips flat on the road's surface
  if (lab.terrain) return roadColor
  const edgeLine = paintMaterial({ color: edges.color })
  scene.add(new THREE.Mesh(roadGeometry(ctx, { from: -1, to: -1 + EDGE_LINE_WIDTH, lift: EDGE_LINE_LIFT_METERS * world.relief, clipMargin: EDGE_LINE_CLIP_METERS }), edgeLine))
  scene.add(new THREE.Mesh(roadGeometry(ctx, { from: 1 - EDGE_LINE_WIDTH, to: 1, lift: EDGE_LINE_LIFT_METERS * world.relief, clipMargin: EDGE_LINE_CLIP_METERS }), edgeLine))
  return roadColor
}
