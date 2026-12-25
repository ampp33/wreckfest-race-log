// A hand-built simple-shape model of the Blade (45_american), its CUSTOM entry in carModels.js. It has no 'stripe'
// extra (the stripe floats over this sloping bonnet).
// Proportions measured from the game mesh's outline: 4.84 m long, wheels at +-1.28 m with a 0.344 m radius.
export const BLADE = {
  // long sloping bonnet with a cowl bulge, fastback glass running down to a short ducktail deck
  belt: 0.92, roof: [-0.39, 0.04], top: 1.29, size: [4.84, 1.86, 1.29],
  wheels: { radius: 0.344, width: 0.29, rearWidth: 0.334, track: 1.554, rearTrack: 1.562, at: [-0.527, 0.529] },
  parts: [
    { profile: [[-1, 0.3], [1, 0.3], [1, 0.5], [0.935, 0.74], [0.9, 0.785], [0.83, 0.82], [0.62, 0.93], [0.34, 0.94], [-0.8, 0.93],
                [-0.95, 1.0], [-1, 0.96]], across: 1, shade: 'body' },
    { profile: [[-0.8, 0.92], [0.34, 0.92], [0.04, 1.26], [-0.39, 1.26]], across: 0.89, shade: 'glass' },
    { box: [-0.39, 0.04, 1.25, 1.29, 0.84], shade: 'body' },                                     // roof panel
    { box: [0.36, 0.6, 0.9, 1.01, 0.4], shade: 'body' },                                         // cowl bulge on the bonnet
    // the nose face leans back, so its lights and grille look up at the sky
    ...[-0.32, 0.32].map(x => ({ box: [0.97, 0.978, 0.53, 0.71, 0.25], at: x, tilt: 35, shade: 'headlight' })),
    { box: [0.96, 1.01, 0.33, 0.47, 1.02], shade: 'chrome' },                                    // bumpers
    { box: [-1.01, -0.96, 0.42, 0.55, 1.02], shade: 'chrome' },
    ...[-0.24, 0.24].map(x => ({ box: [-1.005, -1.0, 0.66, 0.9, 0.4], at: x, shade: 'tailLight' })),   // big tail lights, nearly meeting
    ...[-0.49, 0.49].map(x => ({ box: [0.13, 0.21, 0.86, 0.98, 0.09], at: x, shade: 'body' })) ],   // mirrors
}
