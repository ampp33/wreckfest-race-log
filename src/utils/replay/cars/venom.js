// Venom (26_american): the road car the Super Venom is built from: the same body, without its rear wing, on its own
// narrower tyres and track. Without the wing (which reached the tail) the body spans 4.61 m, the game Venom's
// length, and its wheelbase comes out at the game's 2.48 m.
import { REAR_WING, SUPER_VENOM } from './super-venom.js'

export const VENOM = {
  ...SUPER_VENOM,
  size: [4.91, 1.74, 1.26],
  wheels: { ...SUPER_VENOM.wheels, radius: 0.339, width: 0.294, track: 1.43, rearTrack: 1.448 },
  parts: SUPER_VENOM.parts.filter(part => !REAR_WING.includes(part)),
}
