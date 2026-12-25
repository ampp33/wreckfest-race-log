// Simple per-vehicle car models for the replay: one merged, low-poly BufferGeometry per Wreckfest vehicle, built
// from boxes, extruded side outlines and the shared wheels. Each vehicle's own model is in cars/; the vehicle data
// (cars.json), the scripts that measure the game install and the review pages are kept outside this repo, in the
// car-model workbench (wreckfest-car-models).
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { DRAFTS as CAR_MODELS } from './cars/index.js'

// Same scheme as scene.js's boxCarGeometry: one merged geometry per car, its parts' shades as vertex colors that the
// racer's tone tints; nose toward +z, wheels on y = 0. The racer's tone multiplies the vertex shades (`body` is
// white, so it shows the racer's color as-is; nothing can come out lighter than the body).
export const SHADES = {
  body: [1, 1, 1], glass: [0.16, 0.18, 0.2], chrome: [0.85, 0.85, 0.85], grille: [0.12, 0.12, 0.12], dark: [0.22, 0.22, 0.22],
  headlight: [1, 1, 0.92], tailLight: [0.95, 0.2, 0.15], tyre: [0.08, 0.08, 0.08], hubcap: [0.7, 0.7, 0.7], seat: [0.3, 0.27, 0.25],
  stripe: [0.22, 0.22, 0.22], blueLight: [0.2, 0.4, 1],
}
// Generic add-ons a car can carry, each a few boxes. part(from, to, bottom, top, across, shade, x): along -1..1 as in
// STYLES, bottom/top in style meters, across and x as shares of the width. s: the style's waist, roof and top.
const BAR = 0.03   // a cage or rack tube, along the car
export const EXTRAS = {
  spoiler: (part, s) => [part(s.tail + 0.01, s.tail + 0.1, s.belt + 0.16, s.belt + 0.2, 0.96, 'body'),
    ...[-0.3, 0.3].map(x => part(s.tail + 0.04, s.tail + 0.07, s.belt, s.belt + 0.16, 0.03, 'dark', x))],
  bigWing: (part, s) => [part(s.tail - 0.02, s.tail + 0.14, s.top + 0.04, s.top + 0.09, 1.0, 'body'),
    ...[-0.5, 0.5].map(x => part(s.tail - 0.02, s.tail + 0.14, s.top - 0.08, s.top + 0.12, 0.02, 'body', x)),
    ...[-0.25, 0.25].map(x => part(s.tail + 0.05, s.tail + 0.08, s.belt, s.top + 0.04, 0.03, 'dark', x))],
  scoop: (part, s) => [part(0.3, 0.6, s.belt, s.belt + 0.1, 0.3, 'body'), part(0.6, 0.61, s.belt + 0.02, s.belt + 0.09, 0.26, 'grille')],
  blower: (part, s) => [part(0.3, 0.52, s.belt, s.belt + 0.24, 0.28, 'chrome'), part(0.34, 0.48, s.belt + 0.24, s.belt + 0.36, 0.2, 'dark')],
  cage: (part, s) => [s.roof[0] - 0.06, s.roof[1] + 0.04].flatMap(at => [
      ...[-0.47, 0.47].map(x => part(at - BAR, at + BAR, s.belt, s.top + 0.08, 0.05, 'dark', x)),
      part(at - BAR, at + BAR, s.top + 0.05, s.top + 0.09, 0.98, 'dark')])
    .concat([-0.47, 0.47].map(x => part(s.roof[0] - 0.06, s.roof[1] + 0.04, s.top + 0.05, s.top + 0.09, 0.05, 'dark', x))),
  rack: (part, s) => [...[-0.4, 0.4].map(x => part(s.roof[0], s.roof[1], s.top + 0.08, s.top + 0.12, 0.04, 'dark', x)),
    ...[0.15, 0.5, 0.85].map(t => { const at = s.roof[0] + (s.roof[1] - s.roof[0]) * t; return part(at - BAR, at + BAR, s.top, s.top + 0.12, 0.84, 'dark') })],
  roofLight: (part, s) => { const mid = (s.roof[0] + s.roof[1]) / 2
    return [part(mid - 0.05, mid + 0.05, s.top, s.top + 0.05, 0.75, 'dark'),
            part(mid - 0.04, mid + 0.04, s.top + 0.05, s.top + 0.13, 0.34, 'tailLight', -0.18),
            part(mid - 0.04, mid + 0.04, s.top + 0.05, s.top + 0.13, 0.34, 'blueLight', 0.18)] },
  bullbar: (part, s) => [...[s.lamps - 0.18, s.lamps + 0.2].map(y => part(s.nose, s.nose + 0.04, y, y + 0.05, 0.96, 'dark')),
    ...[-0.3, 0.3].map(x => part(s.nose, s.nose + 0.04, s.lamps - 0.3, s.lamps + 0.3, 0.05, 'dark', x))],
  stacks: (part, s) => [-0.42, 0.42].map(x => part(s.roof[0] - 0.08, s.roof[0] - 0.04, s.belt, s.top + 0.4, 0.06, 'chrome', x)),
  hoodStacks: (part, s) => [-0.18, -0.06, 0.06, 0.18].map(x => part(0.3, 0.34, s.belt, s.belt + 0.5, 0.05, 'chrome', x)),
  flares: (part, s) => s.wheels.at.flatMap(at => [-0.52, 0.52].map(x =>
    part(at - 0.17, at + 0.17, s.wheels.radius * 1.3, s.wheels.radius * 2.3, 0.07, 'body', x))),
  stripe: (part, s) => [-0.08, 0.08].flatMap(x => [part(0.2, s.nose, s.belt, s.belt + 0.015, 0.07, 'stripe', x),
    part(s.roof[0], s.roof[1], s.top, s.top + 0.015, 0.07, 'stripe', x), part(s.tail, s.roof[0] - 0.1, s.belt, s.belt + 0.015, 0.07, 'stripe', x)]),
  vinylTop: (part, s) => [part(s.roof[0] - 0.01, s.roof[1], s.top, s.top + 0.02, 0.88, 'dark')],
  tailfins: (part, s) => [-0.47, 0.47].map(x => part(s.tail, s.tail + 0.4, s.belt, s.belt + 0.18, 0.04, 'body', x)),
  splitter: (part, s) => [part(s.nose - 0.03, s.nose + 0.04, 0.24, 0.28, 1.0, 'dark')],
  plow: (part, s) => [part(s.nose, s.nose + 0.1, 0.15, 1.2, 1.12, 'dark'), part(s.nose + 0.1, s.nose + 0.12, 0.15, 0.3, 1.12, 'chrome')],
  spareWheel: (part, s) => [part(s.tail - 0.06, s.tail, s.belt - 0.05, s.belt + 0.55, 0.3, 'tyre'), part(s.tail - 0.07, s.tail - 0.06, s.belt + 0.1, s.belt + 0.4, 0.15, 'hubcap')],
}
const LIFT_METERS = 0.3, LIFTED_WHEELS = 1.35   // 'lifted': body this much higher on wheels this much bigger
// A style is drawn for its own typical size (size: length, width, height in m) and stretched to the car's.
// Parts: side profiles pushed out across the car ({ profile: [[along, up], ...], across, shade }) and boxes
// ({ box: [alongFrom, alongTo, upFrom, upTo, across], shade }); along runs -1 (tail) .. 1 (nose), up in meters,
// across is the share of the width. wheels: { radius, at: [along, ...] }. lamps: add bumpers and lights at this height.
export const STYLES = {
  saloon: { belt: 0.8, roof: [-0.36, 0.12], top: 1.35, size: [4.8, 1.85, 1.35], wheels: { radius: 0.32, at: [-0.6, 0.6] }, lamps: 0.62, parts: [
    { profile: [[-1, 0.3], [1, 0.3], [1, 0.72], [0.96, 0.8], [-0.96, 0.8], [-1, 0.72]], across: 1, shade: 'body' },
    { profile: [[-0.48, 0.8], [0.3, 0.8], [0.12, 1.33], [-0.36, 1.33]], across: 0.9, shade: 'glass' },
    { box: [-0.36, 0.12, 1.31, 1.35, 0.86], shade: 'body' } ] },
  coupe: { belt: 0.77, roof: [-0.3, 0.0], top: 1.3, size: [4.8, 1.9, 1.3], wheels: { radius: 0.34, at: [-0.6, 0.6] }, lamps: 0.6, parts: [
    { profile: [[-1, 0.28], [1, 0.28], [1, 0.7], [0.95, 0.76], [-0.97, 0.8], [-1, 0.72]], across: 1, shade: 'body' },
    { profile: [[-0.7, 0.78], [0.18, 0.77], [0.0, 1.28], [-0.3, 1.28]], across: 0.88, shade: 'glass' },
    { box: [-0.3, 0.0, 1.26, 1.3, 0.84], shade: 'body' } ] },
  wedge: { belt: 0.72, roof: [-0.38, 0.0], top: 1.15, size: [4.5, 1.8, 1.15], wheels: { radius: 0.32, at: [-0.6, 0.62] }, lamps: 0.52, parts: [
    { profile: [[-1, 0.26], [1, 0.26], [1, 0.5], [-0.98, 0.8], [-1, 0.76]], across: 1, shade: 'body' },
    { profile: [[-0.55, 0.74], [0.28, 0.6], [0.0, 1.13], [-0.38, 1.13]], across: 0.86, shade: 'glass' },
    { box: [-0.38, 0.0, 1.11, 1.15, 0.82], shade: 'body' } ] },
  hatch: { belt: 0.8, roof: [-0.9, 0.12], top: 1.38, size: [3.6, 1.6, 1.38], wheels: { radius: 0.29, at: [-0.66, 0.64] }, lamps: 0.66, parts: [
    { profile: [[-1, 0.3], [1, 0.3], [1, 0.72], [0.94, 0.8], [-1, 0.84]], across: 1, shade: 'body' },
    { profile: [[-0.96, 0.82], [0.4, 0.8], [0.12, 1.36], [-0.9, 1.36]], across: 0.9, shade: 'glass' },
    { box: [-0.9, 0.12, 1.34, 1.38, 0.86], shade: 'body' } ] },
  // a small rounded car: a nose that curves down to the bumper, a domed cabin, a tail sloping away in one curve, and
  // wings that stand out from a narrow body over each wheel, joined by running boards
  bubble: { belt: 0.84, roof: [-0.42, 0.1], top: 1.48, size: [4.0, 1.6, 1.48], wheels: { radius: 0.33, at: [-0.6, 0.6] }, lamps: 0.6, grille: false, parts: [
    { profile: [[-1, 0.36], [1, 0.36], [1, 0.48], [0.93, 0.64], [0.78, 0.76], [0.5, 0.84], [-0.55, 0.86], [-0.8, 0.8],
                [-0.94, 0.66], [-1, 0.5]], across: 0.8, shade: 'body' },
    { profile: [[-0.66, 0.85], [0.42, 0.84], [0.3, 1.12], [0.17, 1.3], [0.02, 1.4], [-0.18, 1.45], [-0.38, 1.4], [-0.54, 1.26],
                [-0.64, 1.04]], across: 0.78, shade: 'glass' },
    { profile: [[0.1, 1.35], [0.02, 1.41], [-0.18, 1.47], [-0.38, 1.42], [-0.46, 1.36], [-0.36, 1.37], [-0.18, 1.42], [0.01, 1.37]],
      across: 0.8, shade: 'body' },   // the dome's painted top, over the windows' curve
    ...[-0.6, 0.6].flatMap(at => [-0.4, 0.4].map(x => ({ at: x, across: 0.2, shade: 'body', profile:
      [[at - 0.28, 0.4], [at + 0.28, 0.4], [at + 0.26, 0.56], [at + 0.19, 0.69], [at + 0.08, 0.77], [at - 0.08, 0.77],
       [at - 0.19, 0.69], [at - 0.26, 0.56]] }))),
    ...[-0.42, 0.42].map(x => ({ box: [-0.36, 0.36, 0.34, 0.4, 0.1], at: x, shade: 'dark' })) ] },   // running boards
  wagon: { belt: 0.83, roof: [-0.96, 0.14], top: 1.45, size: [4.8, 1.8, 1.45], wheels: { radius: 0.32, at: [-0.6, 0.6] }, lamps: 0.64, parts: [
    { profile: [[-1, 0.3], [1, 0.3], [1, 0.74], [0.96, 0.82], [-1, 0.84]], across: 1, shade: 'body' },
    { profile: [[-0.97, 0.82], [0.32, 0.82], [0.14, 1.42], [-0.96, 1.42]], across: 0.9, shade: 'glass' },
    { box: [-0.96, 0.14, 1.4, 1.45, 0.86], shade: 'body' } ] },
  pickup: { belt: 1.0, roof: [-0.2, 0.18], top: 1.85, size: [5.2, 2.0, 1.85], wheels: { radius: 0.42, at: [-0.6, 0.62] }, lamps: 0.9, parts: [
    { profile: [[-1, 0.45], [1, 0.45], [1, 1.0], [-1, 1.0]], across: 1, shade: 'body' },
    { profile: [[-0.2, 1.0], [0.3, 1.0], [0.18, 1.82], [-0.2, 1.82]], across: 0.94, shade: 'glass' },
    { box: [-0.2, 0.18, 1.8, 1.85, 0.9], shade: 'body' },
    { box: [-1, -0.22, 1.0, 1.25, 1], shade: 'body' },          // the bed's sides and tailgate, around a dark floor
    { box: [-0.97, -0.24, 1.0, 1.02, 0.92], shade: 'dark' } ] },
  suv: { belt: 1.03, roof: [-0.95, 0.16], top: 1.9, size: [4.7, 1.95, 1.9], wheels: { radius: 0.4, at: [-0.6, 0.62] }, lamps: 0.9, parts: [
    { profile: [[-1, 0.45], [1, 0.45], [1, 1.02], [-1, 1.05]], across: 1, shade: 'body' },
    { profile: [[-0.96, 1.04], [0.3, 1.02], [0.16, 1.86], [-0.95, 1.86]], across: 0.94, shade: 'glass' },
    { box: [-0.95, 0.16, 1.84, 1.9, 0.9], shade: 'body' } ] },
  van: { belt: 1.0, roof: [-1.0, 0.5], top: 2.2, size: [5.0, 2.0, 2.2], wheels: { radius: 0.36, at: [-0.6, 0.66] }, lamps: 0.75, parts: [
    { profile: [[-1, 0.35], [1, 0.35], [1, 1.0], [0.72, 1.3], [0.5, 2.2], [-1, 2.2]], across: 1, shade: 'body' },
    { profile: [[0.74, 1.27], [0.81, 1.27], [0.56, 2.05], [0.49, 2.05]], across: 0.9, shade: 'glass' },   // windscreen
    { box: [0.18, 0.62, 1.35, 1.85, 1.02], shade: 'glass' } ] },                                           // cab's side windows
  bus: { belt: 1.5, roof: [-1.0, 0.82], top: 3.0, size: [10, 2.5, 3.0], wheels: { radius: 0.5, at: [-0.55, 0.62] }, lamps: 0.95, parts: [
    { box: [-1, 0.82, 0.5, 3.0, 1], shade: 'body' },
    { box: [0.82, 1, 0.5, 1.5, 0.92], shade: 'body' },                       // the short bonnet
    { box: [-0.95, 0.8, 1.75, 2.5, 1.02], shade: 'glass' },                  // the window band
    { box: [0.8, 0.83, 1.75, 2.6, 0.9], shade: 'glass' },
    { box: [-1, 0.82, 0.5, 0.65, 1.04], shade: 'dark' } ] },                 // rub strip
  truck: { belt: 1.9, roof: [0.12, 0.66], top: 3.0, size: [7.0, 2.5, 3.0], wheels: { radius: 0.55, at: [-0.82, -0.5, 0.72] }, lamps: 1.0, parts: [
    { box: [0.12, 0.66, 0.7, 3.0, 1], shade: 'body' },                       // cab
    { box: [0.66, 1, 0.7, 1.9, 0.75], shade: 'body' },                       // bonnet
    { box: [0.62, 0.67, 2.05, 2.75, 0.9], shade: 'glass' },
    { box: [-1, 0.12, 0.7, 1.15, 0.7], shade: 'dark' },                      // chassis rails
    { box: [-0.4, -0.05, 1.15, 1.3, 0.95], shade: 'chrome' },                // fifth wheel plate
    { box: [0.08, 0.12, 1.2, 3.6, 0.12], shade: 'chrome' } ] },              // stacks, as one bar across
  combine: { belt: 2.7, roof: [0.08, 0.42], top: 3.6, size: [8.0, 3.6, 3.6], wheels: { radius: 0.8, at: [0.25] }, extraWheels: { radius: 0.45, at: [-0.7] }, parts: [
    { box: [-0.85, 0.45, 0.8, 2.7, 0.78], shade: 'body' },
    { box: [0.08, 0.42, 2.7, 3.6, 0.5], shade: 'glass' },                     // cab
    { box: [0.08, 0.42, 3.55, 3.65, 0.55], shade: 'body' },
    { box: [0.62, 1, 0.25, 1.15, 1], shade: 'dark' },                        // the header across the front
    { box: [0.45, 0.62, 0.6, 1.1, 0.25], shade: 'body' } ] },                // feeder joining it to the body
  kart: { size: [2.6, 1.4, 1.1], wheels: { radius: 0.22, at: [-0.7, 0.72] }, parts: [
    { profile: [[-1, 0.12], [1, 0.12], [1, 0.36], [-1, 0.42]], across: 0.85, shade: 'body' },
    { box: [-0.5, -0.05, 0.42, 1.1, 0.4], shade: 'seat' },
    { box: [-0.95, -0.6, 0.42, 0.85, 0.45], shade: 'chrome' } ] },             // engine out back
  sprint: { size: [3.6, 1.8, 1.7], wheels: { radius: 0.38, at: [-0.6, 0.66] }, wideWheels: true, parts: [
    { profile: [[-0.95, 0.25], [0.95, 0.25], [0.95, 0.55], [-0.95, 0.7]], across: 0.55, shade: 'body' },
    { box: [-0.5, 0.05, 0.7, 1.1, 0.5], shade: 'dark' },                      // cage
    { box: [-0.75, 0.15, 1.6, 1.68, 0.95], shade: 'body' },                   // roof wing
    { box: [-0.75, -0.65, 1.1, 1.6, 0.04], shade: 'body' } ] },
  mower: { size: [1.6, 0.85, 1.1], wheels: { radius: 0.2, at: [0.62] }, extraWheels: { radius: 0.3, at: [-0.6] }, parts: [
    { profile: [[-1, 0.18], [1, 0.18], [1, 0.4], [0.2, 0.52], [-1, 0.52]], across: 1, shade: 'body' },
    { box: [-0.6, -0.1, 0.52, 0.65, 0.6], shade: 'seat' },
    { box: [-0.7, -0.55, 0.65, 0.95, 0.6], shade: 'seat' },
    { box: [0.15, 0.22, 0.5, 0.95, 0.06], shade: 'dark' },                    // steering column
    { box: [-0.6, 0.6, 0.12, 0.2, 1.12], shade: 'dark' } ] },                 // cutting deck
  sofa: { size: [1.3, 2.2, 1.0], wheels: { radius: 0.18, at: [-0.7, 0.7] }, parts: [
    { box: [-1, 1, 0.2, 0.55, 1], shade: 'body' },                            // seat base
    { box: [-1, -0.45, 0.55, 1.0, 1], shade: 'body' },                        // back
    { box: [-0.45, 1, 0.55, 0.62, 0.8], shade: 'seat' },                      // cushions
    ...[-1, 1].map(side => ({ box: [-1, 1, 0.55, 0.78, 0.12], shade: 'body', at: side * 0.44 })) ] },   // armrests
  bumper: { size: [2.2, 1.5, 1.6], wheels: null, parts: [
    { profile: [[-1, 0.05], [1, 0.05], [1, 0.3], [-1, 0.3]], across: 1.02, shade: 'dark' },              // rubber ring
    { profile: [[-0.95, 0.3], [0.95, 0.3], [0.85, 0.65], [-0.4, 0.75], [-0.95, 0.7]], across: 0.94, shade: 'body' },
    { box: [-0.5, 0.1, 0.65, 0.8, 0.6], shade: 'seat' },
    { box: [-1, -0.92, 0.7, 1.6, 0.05], shade: 'chrome' } ] },                // the pole
  monster: { base: 'coupe', lift: 0.75, wheels: { radius: 0.75, at: [-0.62, 0.62] }, wideWheels: true },
  stack: { base: 'saloon', stacked: true },
}
// Per-car overrides: used instead of the shared style for that car only. Keyed by the car's folder (`code` in
// the workbench's cars.json); a style here has the same shape as an entry in STYLES. Every vehicle has its own
// hand-built model in cars/, so all of them are here.
export const CUSTOM = Object.fromEntries(CAR_MODELS.map(model => [model.code, model.style]))
// keyed lower-case: other players' cars arrive with their own casing ("Hammerhead Rs" for Hammerhead RS)
const MODEL_BY_NAME = new Map(CAR_MODELS.map(model => [model.name.toLowerCase(), model]))

const box = (sizeX, sizeY, sizeZ, x, y, z) => new THREE.BoxGeometry(sizeX, sizeY, sizeZ).translate(x, y, z)

// a side profile pushed out across the car: the shape drawn in (along, up), turned so along runs nose-ward on z
function extruded(points, halfLength, width) {
  const shape = new THREE.Shape(points.map(([along, up]) => new THREE.Vector2(-along * halfLength, up)))
  return new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-width / 2, 0, 0)
}

const TYRE_SIDES = 8           // an octagonal tyre reads round enough at replay scale
const HUB_SIDES = 6            // a flat hexagonal hubcap disc
const HUB_RADIUS_SHARE = 0.5   // hubcap radius as a share of the tyre's radius
const HUB_LIFT_METERS = 0.01   // the hubcap sits just outside the tyre face, so the two never z-fight

// one wheel: an open tyre sleeve with a face on its outer side only, and a flat hubcap disc over it. 16 + 8 + 6 = 30
// triangles (the old 12-sided tyre and 10-sided hubcap cylinder came to ~88).
function wheel(x, z, radius, width) {
  const outward = Math.sign(x) || 1
  const outerX = x + outward * width / 2
  const faceRotation = outward * Math.PI / 2
  const tyre = new THREE.CylinderGeometry(radius, radius, width, TYRE_SIDES, 1, true).rotateZ(Math.PI / 2).translate(x, radius, z)
  const outerFace = new THREE.CircleGeometry(radius, TYRE_SIDES).rotateY(faceRotation).translate(outerX, radius, z)
  const hubcap = new THREE.CircleGeometry(radius * HUB_RADIUS_SHARE, HUB_SIDES)
    .rotateY(faceRotation).translate(outerX + outward * HUB_LIFT_METERS, radius, z)
  return [[tyre, SHADES.tyre], [outerFace, SHADES.tyre], [hubcap, SHADES.hubcap]]
}

function shaded(geometry, [red, green, blue]) {
  const part = geometry.index ? geometry.toNonIndexed() : geometry
  part.deleteAttribute('uv')
  const count = part.getAttribute('position').count
  part.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [red, green, blue]).flat(), 3))
  return part
}

// ---------------------------------------------------------------- wheel arches and body details
const ARCH_CLEARANCE = 1.14        // arch radius as a share of the wheel radius
const ARCH_SEGMENTS = 6            // straight segments around each wheel arch

// The body profile's bottom edge (its first segment: tail bottom -> nose bottom) with an arch cut over each wheel.
// axles: [{ z, radius }] in meters, z along the car (nose +), radius from the ground to the wheel centre.
function cutWheelArches(profile, axles, halfLength) {
  const [tail, nose] = profile
  if (!axles.length || tail[0] === nose[0]) return profile
  const bottomAt = along => tail[1] + (nose[1] - tail[1]) * ((along - tail[0]) / (nose[0] - tail[0]))
  const bottom = [tail]
  for (const { z, radius } of [...axles].sort((a, b) => a.z - b.z)) {
    const centerAlong = z / halfLength
    if (centerAlong <= tail[0] || centerAlong >= nose[0]) continue
    const archRadius = radius * ARCH_CLEARANCE
    const dy = bottomAt(centerAlong) - radius        // body bottom above the wheel centre
    if (Math.abs(dy) >= archRadius) continue
    const angleRear = Math.PI - Math.asin(dy / archRadius)
    const angleFront = Math.asin(dy / archRadius)
    for (let k = 0; k <= ARCH_SEGMENTS; k++) {
      const angle = angleRear + (angleFront - angleRear) * (k / ARCH_SEGMENTS)
      const along = centerAlong + (archRadius / halfLength) * Math.cos(angle)
      bottom.push([Math.max(tail[0], Math.min(nose[0], along)), radius + archRadius * Math.sin(angle)])
    }
  }
  bottom.push(nose)
  return [...bottom, ...profile.slice(2)]
}

// [geometry, shade] pairs for a style at the car's size, in meters, before merging
const END_MARGIN = 0.03            // outline points this near the nose/tail along count as its end face
const LAMP_BELOW_END_METERS = 0.1  // a light's middle sits at least this far under the end face's top
const BUMPER_HALF_METERS = 0.065   // half a bumper's height: its middle sits this far over the end face's bottom, so it never hangs below the body
const LAMP_SIDES = 8               // a round light: an octagon reads round at replay scale
const LAMP_DEPTH_METERS = 0.04
function styleParts(style, length, width, height, lift = 0, extras = [], axles = []) {
  const baseHeight = style.size[2]
  const half = length / 2, stretchUp = height / baseHeight
  const up = y => y * stretchUp + lift
  const outline = style.parts.find(part => part.profile)?.profile ?? []
  const noseAlong = outline.length ? Math.max(...outline.map(([along]) => along)) : 1
  const tailAlong = outline.length ? Math.min(...outline.map(([along]) => along)) : -1
  const parts = style.parts.map((part, index) => {
    if (part.profile) {
      const points = part.profile.map(([along, y]) => [along, up(y)])
      const shaped = index === 0 ? cutWheelArches(points, axles, half) : points
      return [extruded(shaped, half, width * part.across).translate((part.at ?? 0) * width, 0, 0), SHADES[part.shade]]
    }
    // a round part facing along the car: { disc: [along, up, radius, depth, backRadius] }, meters; a backRadius
    // other than the radius makes it a cone (the radius at its front, toward the nose)
    if (part.disc) {
      const [along, y, radius, depth = LAMP_DEPTH_METERS, backRadius = radius] = part.disc
      const lamp = new THREE.CylinderGeometry(radius, backRadius, depth, part.sides ?? LAMP_SIDES).rotateX(Math.PI / 2)
      return [lamp.translate((part.at ?? 0) * width, up(y), along * half), SHADES[part.shade]]
    }
    const [from, to, bottom, top, across] = part.box
    // optional turns about its own middle, in degrees: tilt leans its top back toward the tail (a nose face looks
    // up at the sky); turn swings its +x end back toward the tail (seen from above)
    const geometry = new THREE.BoxGeometry(width * across, up(top) - up(bottom), (to - from) * half)
      .rotateX(-THREE.MathUtils.degToRad(part.tilt ?? 0)).rotateY(THREE.MathUtils.degToRad(part.turn ?? 0))
      .translate((part.at ?? 0) * width, (up(bottom) + up(top)) / 2, (from + to) / 2 * half)
    return [geometry, SHADES[part.shade]]
  })
  if (style.lamps) {
    // lights and bumpers sit on the body's end face: never above where its outline meets the nose or tail
    const endHeights = nose => outline
      .filter(([along]) => nose ? along >= noseAlong - END_MARGIN : along <= tailAlong + END_MARGIN)
      .map(([, y]) => up(y))
    const endTop = nose => endHeights(nose).length ? Math.max(...endHeights(nose)) : Infinity       // no outline: boxes only
    const endBottom = nose => endHeights(nose).length ? Math.min(...endHeights(nose)) : -Infinity
    const lampAt = nose => Math.min(up(style.lamps), endTop(nose) - LAMP_BELOW_END_METERS * stretchUp)
    const bumperAt = nose => Math.max(lampAt(nose) - 0.2 * stretchUp, endBottom(nose) + BUMPER_HALF_METERS * stretchUp)
    const noseY = lampAt(true), tailY = lampAt(false), nose = noseAlong * half, tail = tailAlong * half
    parts.push([box(width + 0.04, 0.13 * stretchUp, 0.1, 0, bumperAt(true), nose - 0.05), SHADES.chrome],
               [box(width + 0.04, 0.13 * stretchUp, 0.1, 0, bumperAt(false), tail + 0.05), SHADES.chrome],
               ...(style.grille === false ? [] : [[box(width * 0.42, 0.16 * stretchUp, 0.02, 0, noseY, nose + 0.005), SHADES.grille]]))
    for (const side of [-1, 1]) parts.push(
      [box(width * 0.16, 0.16 * stretchUp, 0.02, side * width * 0.36, noseY, nose + 0.005), SHADES.headlight],
      [box(width * 0.2, 0.13 * stretchUp, 0.02, side * width * 0.33, tailY, tail - 0.005), SHADES.tailLight])
  }
  const part = (from, to, bottom, top, across, shade, x = 0) =>
    [box(width * across, up(top) - up(bottom), (to - from) * half, x * width, (up(bottom) + up(top)) / 2, (from + to) / 2 * half), SHADES[shade]]
  const extraStyle = { ...style, nose: noseAlong, tail: tailAlong }
  for (const name of extras) if (EXTRAS[name]) parts.push(...EXTRAS[name](part, extraStyle))
  return parts
}

const WHEEL_WIDTH_SHARE = 0.7   // tyre width as a share of its radius when the style doesn't give one
function axleSpec(wheels, along) {
  const rear = along < 0
  return {
    radius: rear && wheels.rearRadius != null ? wheels.rearRadius : wheels.radius,
    width: rear && wheels.rearWidth != null ? wheels.rearWidth : wheels.width,
    track: rear && wheels.rearTrack != null ? wheels.rearTrack : wheels.track,
  }
}
function wheelParts(wheels, length, width, sizeScale, wide) {
  if (!wheels) return []
  return wheels.at.flatMap(along => {
    const spec = axleSpec(wheels, along)
    const radius = spec.radius * sizeScale
    const tyreWidth = spec.width != null ? spec.width * sizeScale : Math.max(0.12, radius * WHEEL_WIDTH_SHARE)
    // a style's own track (meters between the tyres' middles, as the game has it), else the tyres at its sides
    const x = spec.track != null ? spec.track / 2 : wide ? width / 2 + tyreWidth / 2 : width / 2 - tyreWidth / 2 + 0.02
    return [-1, 1].flatMap(side => wheel(side * x, along * length / 2, radius, tyreWidth))
  })
}

// The style's three-box body and glasshouse, re-placed by the car's measured proportions (meters from the game's own
// origin, nose +z): where the roof starts and ends, where the windscreen and rear window meet the body, and the
// bonnet's, boot's and roof's heights. Still the style's plain boxes, now at the car's own proportions.
const GROUND_METERS = 0.3   // the game's car origin sits about this far over the ground
const SILL_METERS = 0.3
const MAIN_PARTS = 3   // a car style's body, glasshouse and roof come first in its parts; the rest (wings, a bed) stay
function measuredStyle(style, p, length, width) {
  const half = length / 2, along = z => Math.max(-1, Math.min(1, z / half)), up = y => y + GROUND_METERS
  const bonnet = up(p.bonnetY), boot = up(p.bootY), roof = up(p.roofY)
  const [back, screen, roofRear, roofFront] = [p.backBase, p.screenBase, p.roofRear, p.roofFront].map(along)
  return { ...style, size: [length, width, roof], belt: bonnet, roof: [roofRear, roofFront], top: roof, lamps: bonnet - 0.15,
    parts: [
      { profile: [[-1, SILL_METERS], [1, SILL_METERS], [1, bonnet - 0.06], [screen, bonnet], [back, boot], [-1, boot]], across: style.parts[0].across, shade: 'body' },
      { profile: [[back, boot], [screen, bonnet], [roofFront, roof - 0.02], [roofRear, roof - 0.02]], across: style.parts[1].across, shade: 'glass' },
      { box: [roofRear, roofFront, roof - 0.04, roof, style.parts[1].across - 0.04], shade: 'body' },
      ...style.parts.slice(MAIN_PARTS)] }
}

// The car's body and glasshouse side profiles come from its game mesh (see the workbench's shapes.py):
// body and glass are closed [along, up] outlines in ground meters, plus the measured roof span, widths and wheel
// sizes. The shared style still supplies the add-ons and wheel positions.
const ROOF_THICKNESS = 0.05   // the painted roof box sits this thick over the glass top
function shapeStyle(style, shape, length, width, height) {
  const verticalScale = height / shape.top
  const up = y => y * verticalScale
  const roofHeight = up(shape.top)
  const wheels = shape.wheels && style.wheels
    ? { ...style.wheels,
        radius: shape.wheels.radius * verticalScale, width: shape.wheels.width * verticalScale,
        rearRadius: shape.wheels.rearRadius * verticalScale, rearWidth: shape.wheels.rearWidth * verticalScale,
        exact: true }
    : style.wheels
  return { ...style, size: [length, width, height], belt: up(shape.belt), roof: shape.roof, top: roofHeight,
    lamps: up(shape.lamps), wheels,
    parts: [
      { profile: shape.body.map(([along, y]) => [along, up(y)]), across: 1, shade: 'body' },
      { profile: shape.glass.map(([along, y]) => [along, up(y)]), across: shape.glassAcross, shade: 'glass' },
      { box: [shape.roof[0], shape.roof[1], roofHeight - ROOF_THICKNESS * verticalScale, roofHeight, shape.roofAcross], shade: 'body' },
      ...style.parts.slice(MAIN_PARTS)] }
}

// the shared style, unless the car has its own override; a style that names a base builds on that shared style
const styleOfCar = car => CUSTOM[car.code] ?? STYLES[car.style]
const baseStyleOf = style => (style.base ? STYLES[style.base] : style)

// the car's size in meters: measured from the game mesh, else the real car's published size, else the style's typical size
export function carSize(car) {
  const own = CUSTOM[car.code]?.size   // a car's own model keeps its size: cars.json's older sizes would stretch it
  if (own) return { length: own[0], width: own[1], height: own[2] }
  const base = baseStyleOf(styleOfCar(car))
  const measured = car.measured, spec = car.spec
  return {
    length: measured?.length ?? spec?.length ?? base.size[0],
    width: measured?.width ?? spec?.width ?? base.size[1],
    height: measured?.height ?? spec?.height ?? base.size[2],
  }
}

// the merged geometry of a vehicle by its in-game display name (a replay racer's `car`), at its model's own size;
// null for a name with no model
export function carGeometryByName(name) {
  const model = MODEL_BY_NAME.get(name?.toLowerCase())
  return model ? carGeometry({ code: model.code, extras: model.extras ?? [] }) : null
}

// the merged geometry for a car entry from the workbench's cars.json
export function carGeometry(car) {
  return vehicleGeometry(car.style, carSize(car), car.extras, car.proportions, car.code, car.shape)
}

export function vehicleGeometry(styleName, { length, width, height } = {}, extras = [], proportions = null, code = null, shape = null) {
  const override = code ? CUSTOM[code] : null
  const source = override ?? STYLES[styleName]
  const base = baseStyleOf(source)
  let style = source
  if (!override && shape) {
    length ??= base.size[0]; width ??= base.size[1]; height ??= base.size[2]
    style = shapeStyle(style, shape, length, width, height)
    height = style.top
  } else if (!override && proportions) {
    length ??= style.size[0]; width ??= style.size[1]
    style = measuredStyle(style, proportions, length, width); height = style.size[2]
  }
  const look = style.base ? { ...base, ...style, parts: base.parts } : style
  length ??= base.size[0]; width ??= base.size[1]; height ??= base.size[2]
  if (style.stacked) height /= 2   // the measured height covers both bodies
  const sizeScale = Math.sqrt(length / base.size[0] * height / base.size[2])   // wheels grow with the car, not stretch
  const lifted = extras.includes('lifted')
  const lift = (look.lift ?? 0) + (lifted ? LIFT_METERS : 0)
  const wheels = lifted ? { ...look.wheels, radius: look.wheels.radius * LIFTED_WHEELS } : look.wheels
  const wheelScale = wheels?.exact ? 1 : (style.lift ? 1 : sizeScale)
  const axles = wheels ? wheels.at.map(along => ({ z: along * length / 2, radius: axleSpec(wheels, along).radius * wheelScale })) : []
  const parts = [...styleParts(look, length, width, height, lift, extras, axles),
                 ...wheelParts(wheels, length, width, wheelScale, look.wideWheels || lifted),
                 ...wheelParts(look.extraWheels, length, width, sizeScale, look.wideWheels)]
  if (look.stacked) {   // a second body on the first, roof to roof
    const top = styleParts(look, length, width, height).map(([g, s]) => [g.rotateZ(Math.PI).translate(0, height * 2 + 0.05, 0), s])
    parts.push(...top, ...wheelParts(look.wheels, length, width, sizeScale).map(([g, s]) => [g.rotateZ(Math.PI).translate(0, height * 2 + 0.05, 0), s]))
  }
  return mergeGeometries(parts.map(([geometry, shade]) => shaded(geometry, shade)))
}
