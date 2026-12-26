// The race replay's landscape: the game's own land around the road, the road on it with its white edge lines and the
// start/finish line, and the cars (replay/land.js, replay/scene.js) -- drawn with replayMap's three.js renderer, through
// its camera, before the racers' lines go on top.
//
// createReplayLand(renderer, host) -> { show({ race, elevation, dark }), render(camera, { t, focus, compare, hidden, cars, outlined }), carAt(x, y), hide(), dispose() }
//   renderer the map's WebGLRenderer (with a stencil buffer, for carOutline); host: the element whose CSS tokens color it
//   show     builds the scene for a race (which needs its road and land, race.road and race.terrain) in a theme, when
//            either changed; a new elevation just stretches it (land.js's setElevation) and lifts the cars with it
//   render   draws it, without clearing first, through the map's camera (in map space, see replayMap's pos); focus,
//            compare: slots, their cars in the page's --s1 and --s2; hidden: slots whose cars are hidden; cars: false
//            hides them all; outlined: the index of the racer whose car gets an outline, or null
//   carAt    the index of the racer whose car, as last drawn, is at a canvas point (CSS pixels), or null
import * as THREE from 'three'
import { buildCourse, carState } from './replay/course.js'
import { makeWorld, readPalette, carTones, carOutline } from './replay/scene.js'
import { buildLand, landCars } from './replay/land.js'

export function createReplayLand(renderer, host) {
  const canvas = renderer.domElement
  const camera = new THREE.PerspectiveCamera()
  camera.matrixAutoUpdate = false   // set from the map's camera every frame
  let courseOf = { race: null, course: null }, shown = null   // shown: { race, elevation, theme, ctx, scene, land, roles, cars, outline }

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
      if (object.isInstancedMesh) object.dispose()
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
    if (!shown || shown.race !== race || shown.theme !== theme) build(race, theme, dark)
    if (shown.elevation !== elevation) {
      shown.elevation = elevation
      shown.land.setElevation(elevation)
      shown.ctx.world = makeWorld(shown.ctx.course, elevation)   // the cars are placed in the stretched land
    }
  }
  function build(race, theme, dark) {
    clear()
    const style = getComputedStyle(host)
    if (courseOf.race !== race) courseOf = { race, course: buildCourse(race) }
    const course = courseOf.course, scene = new THREE.Scene()
    const palette = readPalette(host, dark)
    const ctx = { scene, camera, renderer, course, world: makeWorld(course, 1), palette, metersPerPixel }
    const land = buildLand(ctx)
    // the focus and compare racers' cars in their line colors, everyone else's in tones that stand off the road
    const roles = { focus: null, compare: null }
    const focusColor = new THREE.Color(style.getPropertyValue('--s1').trim()), compareColor = new THREE.Color(style.getPropertyValue('--s2').trim())
    const baseTone = carTones(ctx, land.roadColor)
    const tone = racer => (racer.slot === roles.focus ? focusColor : racer.slot === roles.compare ? compareColor : baseTone(racer))
    shown = { race, elevation: 1, theme, ctx, scene, land, roles, cars: landCars(ctx, tone), outline: carOutline(ctx) }
  }

  // The map's camera in the land's scene. The map draws a game point (x, y, z) at (x, y·elevation, -z); the scene has
  // it at world.point's (centered on the track, heights from its lowest point), the same but shifted by where the
  // scene's origin is in map space.
  function aim(mapCamera) {
    const { course, world } = shown.ctx
    const origin = world.ground(0, 0)
    const sceneOriginInMap = new THREE.Vector3(origin.x, course.lowestY * world.relief, -origin.z)
    camera.matrix.makeTranslation(sceneOriginInMap.negate()).multiply(mapCamera.matrixWorld)
    camera.updateMatrixWorld(true)
    camera.projectionMatrix.copy(mapCamera.projectionMatrix)
    camera.projectionMatrixInverse.copy(mapCamera.projectionMatrixInverse)
  }

  const raycaster = new THREE.Raycaster()
  function carAt(x, y) {
    if (!shown) return null
    raycaster.setFromCamera(new THREE.Vector2(x / canvas.clientWidth * 2 - 1, 1 - y / canvas.clientHeight * 2), camera)
    const { meshes } = shown.cars
    const [nearest] = raycaster.intersectObjects(meshes.filter(car => car.visible), false)
    return nearest ? meshes.indexOf(nearest.object) : null
  }

  function render(mapCamera, { t, focus, compare, hidden, cars, outlined }) {
    if (!shown) return
    aim(mapCamera)
    const { course, world } = shown.ctx
    Object.assign(shown.roles, { focus, compare })
    if (cars) {
      const states = course.racers.map(racer => carState(course, racer, t))
      // cars at their own height (off the land over a jump), never under it
      const positions = states.map(state => state && world.point({ ...state, y: Math.max(state.y, state.bottomY) }))
      shown.cars({ states, positions })
    }
    shown.cars.meshes.forEach((car, i) => { if (!cars || hidden?.has(course.racers[i].slot)) car.visible = false })
    shown.outline(shown.cars.meshes[outlined])
    renderer.render(shown.scene, camera)
  }

  return { show, render, carAt, hide: clear, dispose: clear }
}
