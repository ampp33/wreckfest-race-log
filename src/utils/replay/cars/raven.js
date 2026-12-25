// Raven (44_american): a late-70s American coupe: a chin spoiler reaching forward under a flat nose with a slim
// grille between wide headlights, a long bonnet, a small spoiler on the boot's edge, a wide tail-light band, and
// body-coloured bumpers. Sized by its track, so the wheels sit where the game's do.
import { pair } from './shapes.js'

export const RAVEN = {
  belt: 1.03, roof: [-0.42, 0.12], top: 1.44, size: [5.22, 1.81, 1.44],
  wheels: { radius: 0.35, width: 0.303, at: [-0.538, 0.522] },
  parts: [
    { profile: [[-1.0, 0.3], [1.0, 0.3], [1.0, 0.44], [0.95, 0.6], [0.93, 0.86], [0.85, 0.89], [0.7, 0.95],
                [0.5, 1.03], [0.35, 1.04], [-0.55, 1.06], [-0.7, 1.03], [-0.9, 1.0], [-0.92, 0.86], [-0.95, 0.74],
                [-1.0, 0.65]], across: 1.02, shade: 'body' },
    { profile: [[-0.55, 1.04], [0.35, 1.02], [0.1, 1.38], [-0.4, 1.4], [-0.45, 1.35]], across: 0.92, shade: 'glass' },
    { box: [-0.42, 0.12, 1.39, 1.44, 0.8], shade: 'body' },                     // roof panel
    { box: [-0.93, -0.91, 1.0, 1.08, 0.84], shade: 'body' },                    // spoiler on the boot's edge
    ...pair([0.945, 0.95, 0.62, 0.8, 0.2], 0.13, 'grille'),                    // split grille, a half each side of the middle
    ...pair([0.945, 0.95, 0.63, 0.8, 0.22], 0.356, 'headlight'),
    ...pair([-0.95, -0.94, 0.69, 0.9, 0.39], 0.28, 'tailLight'),
    ...pair([0.12, 0.19, 0.91, 1.09, 0.09], 0.5, 'body') ],                    // mirrors
}
