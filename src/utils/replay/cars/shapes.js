// Shared helpers for the hand-built car models in this folder.

const ARCH_CLEARANCE = 1.14                   // carModels.js' own, so a wing's cut matches the body's
const ARCH_ANGLES_DEGREES = [160, 120, 90, 60, 20]

// the cut-out under a wing: points around a wheel from its rear to its front, in [along, up].
// axle: the wheel's along; halfLength: meters per along unit
export function archAround(axle, wheelRadius, halfLength) {
  const archRadius = wheelRadius * ARCH_CLEARANCE
  return ARCH_ANGLES_DEGREES.map(degrees => {
    const angle = degrees * Math.PI / 180
    const along = axle + archRadius / halfLength * Math.cos(angle)
    const up = wheelRadius + archRadius * Math.sin(angle)
    return [along, up]
  })
}

// one wing outline on each side of the car, its middle at ±at (share of the width)
export const wings = (outline, across, at) => [-at, at].map(x => ({ profile: outline, across, at: x, shade: 'body' }))

// the same box on each side of the car (mirrors, lights, ...), its middle at ±at (share of the width)
export const pair = (box, at, shade) => [-at, at].map(x => ({ box, at: x, shade }))

// round lights facing along the car, one at each x in xs (shares of the width): [along, up, radius in m]
export const lamps = (disc, xs, shade) => xs.map(x => ({ disc, at: x, shade }))
