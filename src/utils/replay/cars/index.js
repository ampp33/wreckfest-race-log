// Every vehicle's own car model, all loaded up front, for the car-model workbench (carModels.js puts each into
// CUSTOM): catalog.js's entries, each with its style (same shape as a STYLES entry in carShapes.js) in place of load.
// The replay itself loads only the cars in a race (carShapes.js's loadCarModels) and never imports this.
// Each is built from simple shapes measured from the car's game mesh (the car-model workbench's measure_draft.py,
// kept outside this repo), with no game data in it: along runs -1 (tail) .. 1 (nose) from the middle of the
// mesh's length, up is meters over the ground. Open tube-frame bars (nudge bars, bull bars) are left off; solid
// bumpers stay.
// Top-level await: fine in Node, the workbench's runtime; the site's build would reject it, a guard against the replay
// importing every model again.
import { CATALOG } from './catalog.js'

export const DRAFTS = await Promise.all(CATALOG.map(async ({ load, ...model }) => ({ ...model, style: await load() })))
