// Double Decker (doubledecker): a small saloon with a Beetle-shaped second body sat on its roof, facing forward.
// The top body is the Buggy model without its wheels and running boards (the game mesh has no wheels up there).
// Sized by its track, so the wheels sit where the game's do.
import { pair } from './shapes.js'
import { BUGGY } from './buggy.js'

// the Buggy at full size, set down on the lower car's roof and a little back, as the game's top body is
const BUGGY_HALF_LENGTH = 2.055, HALF_LENGTH = 2.285, BUGGY_WIDTH = 1.58, WIDTH = 1.69
const RAISE = 1.0                         // meters: the Buggy's body then sits on this car's roof, as the game's does
const BACK_METERS = 0.49
const raise = ([along, up]) => [(along * BUGGY_HALF_LENGTH - BACK_METERS) / HALF_LENGTH, up + RAISE]
const narrower = share => share * BUGGY_WIDTH / WIDTH
function onTop(part) {
  const at = part.at == null ? {} : { at: narrower(part.at) }
  if (part.profile) return { ...part, ...at, profile: part.profile.map(raise), across: narrower(part.across) }
  const [from, to, bottom, top, across] = part.box
  const [[alongFrom, upFrom], [alongTo, upTo]] = [raise([from, bottom]), raise([to, top])]
  return { ...part, ...at, box: [alongFrom, alongTo, upFrom, upTo, narrower(across)] }
}
const RUNNING_BOARDS = part => part.shade === 'dark'

export const DOUBLE_DECKER = {
  belt: 0.92, roof: [-0.6, 0.12], top: 2.53, size: [4.57, 1.69, 2.53],
  wheels: { radius: 0.32, width: 0.247, at: [-0.56, 0.575] },
  parts: [
    { profile: [[-0.97, 0.28], [0.97, 0.28], [1.0, 0.3], [1.0, 0.54], [0.95, 0.68], [0.85, 0.75], [0.65, 0.87],
                [0.3, 0.92], [-0.4, 0.95], [-0.8, 0.97], [-0.97, 0.97], [-0.98, 0.6]], across: 1.0, shade: 'body' },
    { profile: [[-0.75, 0.95], [0.3, 0.92], [0.12, 1.37], [-0.6, 1.37]], across: 0.88, shade: 'glass' },
    { box: [-0.6, 0.12, 1.36, 1.41, 0.8], shade: 'body' },                       // roof panel
    ...BUGGY.parts.filter(part => !RUNNING_BOARDS(part)).map(onTop),
    { box: [1.0, 1.005, 0.3, 0.5, 0.5], shade: 'grille' },
    ...pair([0.96, 0.98, 0.56, 0.66, 0.2], 0.33, 'headlight'),
    ...pair([-0.985, -0.975, 0.7, 0.85, 0.2], 0.33, 'tailLight'),
    ...pair([0.12, 0.22, 0.86, 1.0, 0.12], 0.47, 'body') ],                     // mirrors
}
