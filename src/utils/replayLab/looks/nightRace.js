// Look 7, Night Race: the cars light the scene. The road is dark asphalt in both themes; each car throws a fan of
// headlight ahead of it that lies on the road and bends over its crests, so the way every car faces is the brightest
// thing in view. Brake lights (red) come on only while a car is slowing. The eye goes to direction and braking.
import * as THREE from 'three'
import { roadGeometry, finishLine, badges, boxCarGeometry, carMeshes, carTones, slabRoad, eventRings, resetArcs, together, CAR_LENGTH_METERS, CAR_WIDTH_METERS } from '../labKit.js'
import { groundAt } from '../labData.js'
import { at } from '../../raceReplay.js'

const BEAM_METERS = 45               // how far ahead a real-size car's beam reaches
const BEAM_HALF_ANGLE = 0.26         // radians either side of straight ahead (about 15 degrees)
const BEAM_RINGS = 6, BEAM_SPOKES = 6   // the beam is a small grid, each point sat on the ground
const BEAM_LIFT_METERS = 0.08
const BEAM_OPACITY = 0.6
const BRAKING_KMH_PER_SECOND = 10    // slowing faster than this lights the brake lights
const HARD_BRAKING_KMH_PER_SECOND = 45   // and at this, they are at their biggest
const BRAKE_LIGHT_METERS = 0.9
const BRAKE_WINDOW_SECONDS = 0.5     // a car's braking: its speed lost over this long either side of the moment
const RADIANS_PER_DEGREE = Math.PI / 180

// how fast a racer is slowing at t, km/h a second (< 0 while speeding up)
function brakingAt(lab, racer, t) {
  const speedAt = time => at(lab.race, racer, time)?.speed_kmh ?? 0
  return (speedAt(Math.max(0, t - BRAKE_WINDOW_SECONDS)) - speedAt(Math.min(lab.end, t + BRAKE_WINDOW_SECONDS))) / (2 * BRAKE_WINDOW_SECONDS)
}
const KERB_WIDTH = 0.06
const MOON_INTENSITY = 1.6, SKY_INTENSITY = 0.5
const CAR_MIN_PIXELS = 16

const BEAM_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const BEAM_FRAGMENT_SHADER = `
  uniform vec3 tint;
  uniform float opacity;
  varying vec2 vUv;   // x: 0..1 across the fan, y: 0 at the car .. 1 at the beam's end
  void main() {
    float fromAxis = abs(vUv.x * 2.0 - 1.0);
    float reach = (1.0 - vUv.y) * (1.0 - vUv.y);
    gl_FragColor = vec4(tint, opacity * reach * (1.0 - fromAxis * fromAxis));
    #include <colorspace_fragment>
  }`

export default {
  name: 'Night Race',
  pitch: 'Each car lights the road ahead of it, so which way everyone faces is the brightest thing in view; red means braking.',
  build(ctx) {
    const { scene, palette, world, lab } = ctx
    scene.add(new THREE.HemisphereLight(0xffffff, palette.shade(0.5), SKY_INTENSITY))
    const moon = new THREE.DirectionalLight(0xffffff, MOON_INTENSITY)
    moon.position.set(-world.radius, world.radius * 0.5, world.radius * 0.3)
    scene.add(moon)

    // asphalt in both themes, with pale kerbs that keep the road's shape readable on black
    const asphalt = palette.dark ? palette.shade(0.16) : palette.color('road')
    slabRoad(ctx, { color: asphalt, wallColor: palette.dark ? palette.shade(0.06) : palette.mix('road', 'bg', 0.45) })
    const kerbMaterial = new THREE.MeshLambertMaterial({ color: palette.dark ? palette.shade(0.42) : palette.color('panel'), side: THREE.DoubleSide })
    scene.add(new THREE.Mesh(roadGeometry(ctx, { from: -1, to: -1 + KERB_WIDTH, lift: 0.04 }), kerbMaterial))
    scene.add(new THREE.Mesh(roadGeometry(ctx, { from: 1 - KERB_WIDTH, to: 1, lift: 0.04 }), kerbMaterial))
    finishLine(ctx)

    // one beam per car: a grid of points fanned out ahead, re-seated on the ground every frame
    const beamUvs = [], beamIndices = []
    for (let ring = 0; ring <= BEAM_RINGS; ring++) {
      for (let spoke = 0; spoke <= BEAM_SPOKES; spoke++) {
        beamUvs.push(spoke / BEAM_SPOKES, ring / BEAM_RINGS)
        if (ring === 0 || spoke === 0) continue
        const here = ring * (BEAM_SPOKES + 1) + spoke, inward = here - (BEAM_SPOKES + 1)
        beamIndices.push(inward - 1, inward, here - 1, inward, here, here - 1)
      }
    }
    const beamMaterial = new THREE.ShaderMaterial({
      vertexShader: BEAM_VERTEX_SHADER, fragmentShader: BEAM_FRAGMENT_SHADER,
      uniforms: { tint: { value: new THREE.Color('#FFFFFF') }, opacity: { value: BEAM_OPACITY } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    })
    const beams = lab.racers.map(() => {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array((BEAM_RINGS + 1) * (BEAM_SPOKES + 1) * 3), 3))
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(beamUvs, 2))
      geometry.setIndex(beamIndices)
      const beam = new THREE.Mesh(geometry, beamMaterial)
      beam.frustumCulled = false   // its points move every frame
      beam.renderOrder = 3
      scene.add(beam)
      return beam
    })
    function aimBeams(frame) {
      beams.forEach((beam, i) => {
        const state = frame.states[i]
        beam.visible = !!state?.angles
        if (!beam.visible) return
        const positions = beam.geometry.getAttribute('position')
        // the recorded yaw is from +z toward +x; the beam's angles from +x toward +z
        const carHeight = state.y + lab.rideHeight, heading = Math.PI / 2 - state.angles.yaw * RADIANS_PER_DEGREE
        // the cars are placed first. A car drawn bigger (zoomed out) throws a longer beam, but by the square root of
        // its size, or a far-off pack's beams would cover the track
        const carScale = cars.meshes[i].scale.x
        const beamMeters = BEAM_METERS * Math.sqrt(carScale)
        let hint = null, vertex = 0
        for (let ring = 0; ring <= BEAM_RINGS; ring++) {
          const distance = CAR_LENGTH_METERS / 2 * carScale + (ring / BEAM_RINGS) * beamMeters
          for (let spoke = 0; spoke <= BEAM_SPOKES; spoke++) {
            const angle = heading + (spoke / BEAM_SPOKES * 2 - 1) * BEAM_HALF_ANGLE
            const ground = groundAt(lab, { x: state.x + Math.cos(angle) * distance, y: carHeight, z: state.z + Math.sin(angle) * distance }, hint)
            hint = ground.spot
            const point = world.point(ground)
            positions.setXYZ(vertex++, point.x, point.y + BEAM_LIFT_METERS, point.z)
          }
        }
        positions.needsUpdate = true
      })
    }

    // brake lights: two red discs on each car's tail, shown only while it slows, bigger the harder it brakes
    const lightGeometry = new THREE.CircleGeometry(BRAKE_LIGHT_METERS / 2, 16)
      .rotateX(-Math.PI / 2).translate(0, 1.1, -CAR_LENGTH_METERS / 2)
    const brakeMaterial = new THREE.MeshBasicMaterial({ color: palette.color('accent'), side: THREE.DoubleSide, depthTest: false })
    const brakeLights = lab.racers.map(() => {
      const pair = new THREE.Group()
      for (const side of [-1, 1]) {
        const light = new THREE.Mesh(lightGeometry, brakeMaterial)
        light.position.x = side * CAR_WIDTH_METERS * 0.32
        light.renderOrder = 7
        pair.add(light)
      }
      scene.add(pair)
      return pair
    })
    const cars = carMeshes(ctx, boxCarGeometry(), () => new THREE.MeshLambertMaterial(), carTones(ctx, asphalt), { minPx: CAR_MIN_PIXELS })
    function lightBrakes(frame) {
      brakeLights.forEach((pair, i) => {
        const state = frame.states[i]
        const braking = state?.angles ? brakingAt(lab, state.racer, frame.t) : 0
        pair.visible = braking >= BRAKING_KMH_PER_SECOND
        if (!pair.visible) return
        // the pair rides with its car: same place, tilt and scale (the cars are placed first)
        const car = cars.meshes[i]
        pair.position.copy(car.position)
        pair.quaternion.copy(car.quaternion)
        const hardness = Math.min(1, (braking - BRAKING_KMH_PER_SECOND) / (HARD_BRAKING_KMH_PER_SECOND - BRAKING_KMH_PER_SECOND))
        pair.scale.setScalar(car.scale.x * (1 + hardness))
      })
    }

    return together(
      cars,
      aimBeams,
      lightBrakes,
      badges(ctx, { risePx: 14 }),
      eventRings(ctx, { color: palette.color('accent') }),
      resetArcs(ctx, { color: palette.color('fg') }),
    )
  },
}
