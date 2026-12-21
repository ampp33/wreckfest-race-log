// Look 1, Maquette: the track as an architect's scale model on a tabletop. The road stands on walls that run down to
// the table, so a stretch's height is the height of its wall, and a single sun casts real shadows from the road and
// the cars. No paths: the eye goes to the track's form, then to the toy cars on it.
import * as THREE from 'three'
import { roadGeometry, skirtGeometry, finishLine, groundDisc, badges, boxCarGeometry, carMeshes, carTones, eventRings, resetArcs, together } from '../labKit.js'

const TABLE_DROP_METERS = 5        // from the road's lowest point down to the tabletop, scene meters
const TABLE_RADII = 1.25           // the tabletop's radius, in track radii
const KERB_WIDTH = 0.08           // each kerb's share of the road's half-width
const SUN_INTENSITY = 2.6, SKY_INTENSITY = 1.5
const SHADOW_MAP_SIZE = 4096
const CAR_MIN_PIXELS = 20

export default {
  name: 'Maquette',
  pitch: 'A scale model on a table: the road stands on walls as tall as the ground is high, and one sun casts every shadow.',
  build(ctx) {
    const { scene, palette, world, renderer } = ctx
    const tableY = -TABLE_DROP_METERS

    renderer.shadowMap.enabled = true
    scene.add(new THREE.HemisphereLight(0xffffff, palette.shade(0.5), SKY_INTENSITY))
    const sun = new THREE.DirectionalLight(0xffffff, SUN_INTENSITY)
    sun.position.set(-world.radius, world.radius * 1.4, world.radius * 0.7)
    sun.castShadow = true
    sun.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE)
    const reach = world.radius * 1.3   // the shadow covers the whole track
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: world.radius * 5 })
    sun.shadow.bias = -0.0005
    scene.add(sun)

    groundDisc(ctx, new THREE.MeshLambertMaterial({ color: palette.shade(palette.dark ? 0.07 : 0.04) }), { y: tableY, radii: TABLE_RADII }).receiveShadow = true
    const solid = (geometry, color) => {
      const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }))
      mesh.castShadow = mesh.receiveShadow = true
      scene.add(mesh)
      return mesh
    }
    const roadColor = palette.color('road')
    solid(roadGeometry(ctx), roadColor)
    solid(skirtGeometry(ctx, { baseY: tableY }), palette.mix('road', 'bg', palette.dark ? 0.55 : 0.4))
    const kerbColor = palette.mix('road', palette.dark ? 'bg' : 'panel', 0.8)
    solid(roadGeometry(ctx, { from: -1, to: -1 + KERB_WIDTH, lift: 0.04 }), kerbColor).castShadow = false
    solid(roadGeometry(ctx, { from: 1 - KERB_WIDTH, to: 1, lift: 0.04 }), kerbColor).castShadow = false
    finishLine(ctx)

    return together(
      carMeshes(ctx, boxCarGeometry(), () => new THREE.MeshLambertMaterial(), carTones(ctx, roadColor), { minPx: CAR_MIN_PIXELS, castShadow: true }),
      badges(ctx, { risePx: 14 }),
      eventRings(ctx, { color: palette.color('accent') }),
      resetArcs(ctx, { color: palette.color('fg') }),
    )
  },
}
