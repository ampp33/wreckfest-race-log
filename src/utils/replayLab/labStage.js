// Replay lab stage: the three.js renderer, orbit camera and frame loop every concept ("look") draws in.
//
// createStage(host, getFrame, getInsets) -> { show({ lab, look, relief, dark, angles }), home(), dispose() }
//   host        the element the canvas fills; its CSS custom properties (--bg, --fg, ...) are the palette
//   getFrame    (secondsSinceLastFrame) -> { t, focus: racer | null, follow: boolean }, called once per frame; the
//               page owns the race clock
//   getInsets   () -> { top, right, bottom, left }: pixels of the host the page's panels cover, so the track is
//               centered in what's left
//   show        builds a look's scene for a race; angles: { pitch, roll, yaw } booleans, which of a car's recorded
//               angles to draw it with (the rest are guessed from the ground and its movement). The camera stays
//               where it is unless the race changed, so two looks can be compared from the same spot.
// A look is { build(ctx) -> update(frame), flies? }. ctx: { scene, camera, renderer, lab, world (point(), height(), ground(): see
// makeWorld), palette, metersPerPixel, labelCache, flies, angles }; a look that flies draws cars at their own height, so
// they leave the ground over a jump (else they sit on it); frame: { t, seconds (since last frame), focus, states[i],
// positions[i] (world, or null) } per racer.
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { carState } from './labData.js'

const ALL_ANGLES = { pitch: true, roll: true, yaw: true }
const FIELD_OF_VIEW_DEGREES = 35
const NEAR_METERS = 2, FAR_METERS = 30000
const MAX_PIXEL_RATIO = 2            // sharper than this costs frames and shows nothing more
const HOME_TILT_DEGREES = 52         // the camera's angle above the ground when a race opens
const HOME_MARGIN = 1.0              // the track's radius, times this, fills half the free area's smaller side
const MIN_ZOOM_METERS = 15           // how close the camera can get to what it looks at
const MAX_ZOOM_RADII = 8             // and how far, in track radii
const LOWEST_CAMERA_DEGREES = 4      // above the ground: the camera never goes under it
const FOLLOW_EASE_PER_SECOND = 6     // how quickly the view catches up with the followed car
const PALETTE_TOKENS = ['bg', 'panel', 'fg', 'muted', 'faint', 'grid', 'accent', 'other', 'road']
const radians = degrees => degrees * Math.PI / 180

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
    font: style.getPropertyValue('--body').trim(),
  }
}

// Game coordinates (meters, y up, left-handed) -> scene: centered on the track, heights measured from the road's
// lowest point and exaggerated by `relief`, z flipped (unflipped, the track would be drawn mirrored).
// The track is the road's own extent, not everywhere a car went: one car driving off into the scenery would shrink
// the track to a corner of the view.
export function makeWorld(lab, relief) {
  const edges = lab.routes.flatMap(route => route.frames.flatMap(frame => [frame.left, frame.right]))
  const xs = edges.map(edge => edge.x), zs = edges.map(edge => edge.z)
  const west = Math.min(...xs), east = Math.max(...xs), south = Math.min(...zs), north = Math.max(...zs)
  const centerX = (west + east) / 2, centerZ = (south + north) / 2
  return {
    relief, radius: Math.hypot(east - west, north - south) / 2,
    point: p => new THREE.Vector3(p.x - centerX, (p.y - lab.lowestY) * relief, -(p.z - centerZ)),
    height: gameY => (gameY - lab.lowestY) * relief,             // a game height (meters) in the scene
    ground: (x, z) => ({ x: x + centerX, z: centerZ - z }),       // a scene point's place in the game (meters)
    top: (lab.highestY - lab.lowestY) * relief,
  }
}

const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 }

export function createStage(host, getFrame, getInsets = () => NO_INSETS) {
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO))
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;outline:none;touch-action:none'
  host.appendChild(renderer.domElement)
  const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW_DEGREES, 1, NEAR_METERS, FAR_METERS)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.maxPolarAngle = radians(90 - LOWEST_CAMERA_DEGREES)
  controls.minDistance = MIN_ZOOM_METERS

  let scene = null, update = null, lab = null, world = null, context = null
  let lastFrameAt = 0, frameRequest = 0

  // meters one screen pixel covers at a point in the scene: what keeps cars and labels a readable size zoomed out
  const viewHeightFactor = 2 * Math.tan(radians(FIELD_OF_VIEW_DEGREES) / 2)
  const metersPerPixel = position => camera.position.distanceTo(position) * viewHeightFactor / Math.max(1, host.clientHeight)

  // The page's panels cover the view's edges (getInsets: pixels covered on each side). The picture is shifted so its
  // middle is the middle of the area left free, and freeSide is that area's smaller side.
  let freeSide = 1
  function resize() {
    const width = Math.max(1, host.clientWidth), height = Math.max(1, host.clientHeight)
    const insets = getInsets()
    const shiftRight = (insets.left - insets.right) / 2, shiftDown = (insets.top - insets.bottom) / 2
    freeSide = Math.max(1, Math.min(width - insets.left - insets.right, height - insets.top - insets.bottom))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.setViewOffset(width, height, -shiftRight, -shiftDown, width, height)   // also updates the projection
  }
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(host)
  resize()

  // the whole track in the free area, from tiltDegrees above the ground, looking along the scene's -z
  function home(tiltDegrees = HOME_TILT_DEGREES) {
    if (!world) return
    resize()   // the panels may have changed size since the window last did
    // at `distance`, half the view's height spans distance * tan(half the field of view) meters
    const halfViewTangent = Math.tan(radians(FIELD_OF_VIEW_DEGREES) / 2)
    const distance = world.radius * HOME_MARGIN * host.clientHeight / (freeSide * halfViewTangent)
    const tilt = radians(tiltDegrees)
    controls.target.set(0, world.top / 2, 0)
    camera.position.set(0, controls.target.y + distance * Math.sin(tilt), distance * Math.cos(tilt))
    controls.maxDistance = world.radius * MAX_ZOOM_RADII
    controls.update()
  }

  function clear() {
    if (!scene) return
    scene.traverse(object => {
      object.geometry?.dispose()
      for (const material of [object.material].flat()) {
        if (!material) continue
        material.map?.dispose()
        material.dispose()
      }
    })
    for (const label of context.labelCache.values()) label.texture.dispose()
    scene = update = null
  }

  function show({ lab: nextLab, look, relief, dark, angles = ALL_ANGLES }) {
    clear()
    const raceChanged = nextLab !== lab
    lab = nextLab
    world = makeWorld(lab, relief)
    const palette = readPalette(host, dark)
    scene = new THREE.Scene()
    scene.background = palette.color('bg')
    renderer.shadowMap.enabled = false   // a look that casts shadows turns them on
    if (raceChanged) home()
    context = { scene, camera, renderer, lab, world, palette, metersPerPixel, labelCache: new Map(), flies: !!look.flies, angles }
    update = look.build(context)
  }

  function drawFrame(now) {
    frameRequest = requestAnimationFrame(drawFrame)
    const seconds = Math.min(0.1, (now - lastFrameAt) / 1000)   // a stalled tab doesn't jump the race ahead
    lastFrameAt = now
    if (!update) return   // nothing shown yet, or a look that failed to build
    const { t, focus, follow } = getFrame(seconds)
    const states = lab.racers.map(racer => carState(lab, racer, t))
    const positions = states.map(state => state && world.point(context.flies ? { ...state, y: Math.max(state.y, state.bottomY) } : state))
    const focusPosition = follow && focus ? positions[lab.racers.indexOf(focus)] : null
    if (focusPosition) {
      // the camera and what it looks at move together, so the orbit angle and zoom stay the viewer's
      const catchUp = 1 - Math.exp(-FOLLOW_EASE_PER_SECOND * seconds)
      const shift = focusPosition.clone().sub(controls.target).multiplyScalar(catchUp)
      controls.target.add(shift)
      camera.position.add(shift)
    }
    controls.update()
    update({ t, seconds, focus, states, positions })
    renderer.render(scene, camera)
  }
  frameRequest = requestAnimationFrame(drawFrame)

  return {
    show, home,
    dispose() {
      cancelAnimationFrame(frameRequest)
      resizeObserver.disconnect()
      clear()
      controls.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
