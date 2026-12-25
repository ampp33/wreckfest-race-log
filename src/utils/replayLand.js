// The race replay's landscape: the replay lab's Land look -- the game's own land around the road (or a guessed one),
// the road on it with its white edge lines, and the toy cars -- drawn by three.js on a canvas under replayMap's
// deck.gl one, through deck's own camera, so the two line up and deck keeps the camera, the input and the lines.
//
// createReplayLand(canvas) -> { show({ race, elevation, dark }), render(viewport, { t, focus, compare, hidden, cars }), dispose() }
//   canvas   the canvas to draw on: deck's size, behind it
//   show     builds the scene for a race (which needs its road, race.road) at an elevation and in a theme, when one
//            of them changed
//   render   draws it through deck's viewport (its viewMatrix and projectionMatrix); focus, compare: slots, their
//            cars in the page's --s1 and --s2; hidden: slots whose cars are hidden; cars: false hides them all
// The start/finish mat is drawn here too, on the road's surface, so the cars pass over it. Throws when the browser
// can't make a WebGL context.
import * as THREE from 'three'
import { buildLab, carState } from './replayLab/labData.js'
import { makeWorld, readPalette } from './replayLab/labStage.js'
import { carTones, finishLine } from './replayLab/labKit.js'
import { buildLand, landCars } from './replayLab/looks/land.js'

const MAX_PIXEL_RATIO = 2
// the camera's clip planes, scene meters: deck's own sit close around its lines and cut the land off past them
const NEAR_METERS = 1, FAR_METERS = 30000
// where a perspective matrix (a column-major 4×4 array) keeps its depth mapping: row 3, columns 3 and 4
const DEPTH_SCALE = 10, DEPTH_OFFSET = 14

export function createReplayLand(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setClearColor(0x000000, 0)   // see-through past the land's edge: the page's background shows
  const camera = new THREE.PerspectiveCamera()
  camera.matrixAutoUpdate = false   // set from deck's camera every frame
  let labOf = { race: null, lab: null }, shown = null   // shown: { race, elevation, theme, ctx, scene, cars }

  const pixelsHigh = () => Math.max(1, canvas.clientHeight)
  // how many scene meters one pixel spans at a point (cars are drawn at least so many pixels long)
  const metersPerPixel = position => {
    const cameraAt = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld)
    const viewHeightPerDistance = 2 / camera.projectionMatrix.elements[5]   // 2·tan(half the field of view)
    return cameraAt.distanceTo(position) * viewHeightPerDistance / pixelsHigh()
  }

  function clear() {
    shown?.scene.traverse(object => {
      object.geometry?.dispose()
      for (const material of [object.material].flat()) {
        if (!material) continue
        material.map?.dispose()
        material.dispose()
      }
    })
    shown = null
  }

  function show({ race, elevation, dark }) {
    // called every frame: the page's tokens are read only on a rebuild. They flip with the site's theme, a class on
    // <html> (prefsStore), which may land after `dark` does: keyed on the class, cheap to read (no style recalc)
    const theme = document.documentElement.className
    if (shown && shown.race === race && shown.elevation === elevation && shown.theme === theme) return
    clear()
    const style = getComputedStyle(canvas)
    if (labOf.race !== race) labOf = { race, lab: buildLab(race, 0) }   // the lap count only matters to the lab's events
    const lab = labOf.lab, scene = new THREE.Scene()
    const palette = readPalette(canvas, dark)
    const ctx = { scene, camera, renderer, lab, world: makeWorld(lab, elevation), palette, metersPerPixel, labelCache: new Map(), flies: true }
    const roadColor = buildLand(ctx)
    finishLine(ctx)   // the checkered mat on the road's own surface, under the cars
    // the focus and compare racers' cars in their line colors, everyone else's as the land look has them
    const roles = { focus: null, compare: null }
    const focusColor = new THREE.Color(style.getPropertyValue('--s1').trim()), compareColor = new THREE.Color(style.getPropertyValue('--s2').trim())
    const baseTone = carTones(ctx, roadColor)
    const tone = racer => (racer.slot === roles.focus ? focusColor : racer.slot === roles.compare ? compareColor : baseTone(racer, null))
    shown = { race, elevation, theme, ctx, scene, roles, cars: landCars(ctx, tone) }
  }

  // deck's camera as three.js's, in the land's scene. Deck draws a game point (x, y, z) at (x, y·elevation, -z); the
  // scene has it at world.point's (centered on the track, heights from its lowest point), the same but shifted by
  // where the scene's origin is in deck's space.
  function aim(viewport) {
    const { lab, world } = shown.ctx
    const origin = world.ground(0, 0)
    const sceneOriginInDeck = new THREE.Vector3(origin.x, lab.lowestY * world.relief, -origin.z)
    const cameraInDeck = new THREE.Matrix4().fromArray(viewport.viewMatrix).invert()
    camera.matrix.makeTranslation(sceneOriginInDeck.negate()).multiply(cameraInDeck)
    camera.updateMatrixWorld(true)
    // deck's field of view and off-center shift, with the land's own depth range
    camera.projectionMatrix.fromArray(viewport.projectionMatrix)
    camera.projectionMatrix.elements[DEPTH_SCALE] = (FAR_METERS + NEAR_METERS) / (NEAR_METERS - FAR_METERS)
    camera.projectionMatrix.elements[DEPTH_OFFSET] = 2 * FAR_METERS * NEAR_METERS / (NEAR_METERS - FAR_METERS)
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  }

  function render(viewport, { t, focus, compare, hidden, cars }) {
    const pixelRatio = Math.min(devicePixelRatio || 1, MAX_PIXEL_RATIO)
    if (renderer.getPixelRatio() !== pixelRatio) renderer.setPixelRatio(pixelRatio)
    const width = Math.max(1, canvas.clientWidth), height = pixelsHigh(), size = renderer.getSize(new THREE.Vector2())
    if (size.x !== width || size.y !== height) renderer.setSize(width, height, false)
    if (!shown || !viewport) { renderer.clear(); return }
    aim(viewport)
    const { lab, world } = shown.ctx
    Object.assign(shown.roles, { focus, compare })
    if (cars) {
      const states = lab.racers.map(racer => carState(lab, racer, t))
      const positions = states.map(state => state && world.point({ ...state, y: Math.max(state.y, state.bottomY) }))
      shown.cars({ t, seconds: 0, focus: null, states, positions })
    }
    shown.cars.meshes.forEach((car, i) => { if (!cars || hidden?.has(lab.racers[i].slot)) car.visible = false })
    renderer.render(shown.scene, camera)
  }

  return {
    show,
    render,
    hide() { clear(); renderer.clear() },
    dispose() { clear(); renderer.dispose(); renderer.forceContextLoss() },
  }
}
