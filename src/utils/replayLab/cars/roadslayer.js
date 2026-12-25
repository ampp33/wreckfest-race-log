// RoadSlayer (06_american_01): a late-60s American muscle coupe: a long low bonnet, a full-width grille hiding its
// headlights, a sloping rear window into a short deck, and chrome bumpers. Sized by its track, so the wheels sit
// where the game's do.
import { pair } from './shapes.js'

export const ROADSLAYER = {
  belt: 0.88, roof: [-0.37, 0.11], top: 1.27, size: [4.8, 1.84, 1.27],
  wheels: { radius: 0.325, width: 0.282, at: [-0.531, 0.624] },
  parts: [
    { profile: [[-0.98, 0.22], [0.97, 0.22], [1.0, 0.3], [1.0, 0.65], [0.95, 0.79], [0.85, 0.82], [0.6, 0.84],
                [0.3, 0.87], [-0.7, 0.95], [-0.85, 0.88], [-0.97, 0.84], [-0.99, 0.5]], across: 1.0, shade: 'body' },
    { profile: [[-0.71, 0.93], [0.3, 0.86], [0.1, 1.23], [-0.35, 1.24], [-0.45, 1.2]], across: 0.84, shade: 'glass' },
    { box: [-0.37, 0.11, 1.22, 1.27, 0.78], shade: 'body' },                    // roof panel
    { box: [0.97, 1.01, 0.32, 0.48, 0.93], shade: 'chrome' },                   // bumpers
    { box: [-1.01, -0.97, 0.41, 0.57, 0.93], shade: 'chrome' },
    // a dark grille over the whole nose, headlights hidden: up its face, then up the slope above
    { box: [1.0, 1.005, 0.48, 0.66, 0.96], shade: 'grille' },
    { box: [0.976, 0.98, 0.66, 0.79, 0.94], tilt: 40, shade: 'grille' },
    // a dark panel across the tail, with a row of four small lights in each end
    { box: [-0.99, -0.98, 0.62, 0.78, 0.84], shade: 'dark' },
    ...[0.2, 0.27, 0.34, 0.41].flatMap(x => pair([-0.996, -0.99, 0.65, 0.75, 0.055], x, 'tailLight')) ],
}
