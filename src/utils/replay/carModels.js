// The car models as the car-model workbench (wreckfest-car-models, run in Node) reaches them: every vehicle's own model
// loaded up front (cars/index.js), keyed by its folder code, over carShapes.js's builder. The replay doesn't import
// this: it loads only the cars in a race (carShapes.js's loadCarModels).
import { DRAFTS } from './cars/index.js'
import { STYLES, baseStyleOf, vehicleGeometry as shapedVehicle } from './carShapes.js'
export { SHADES, EXTRAS, STYLES } from './carShapes.js'

// Per-car overrides: used instead of the shared style for that car only. Keyed by the car's folder (`code` in
// the workbench's cars.json); a style here has the same shape as an entry in STYLES. Every vehicle has its own
// hand-built model in cars/, so all of them are here.
export const CUSTOM = Object.fromEntries(DRAFTS.map(model => [model.code, model.style]))
// keyed lower-case: other players' cars arrive with their own casing ("Hammerhead Rs" for Hammerhead RS)
const MODEL_BY_NAME = new Map(DRAFTS.map(model => [model.name.toLowerCase(), model]))

// the shared style, unless the car has its own override
const styleOfCar = car => CUSTOM[car.code] ?? STYLES[car.style]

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

export function vehicleGeometry(styleName, size, extras, proportions, code = null, shape) {
  return shapedVehicle(styleName, size, extras, proportions, code ? CUSTOM[code] : null, shape)
}
