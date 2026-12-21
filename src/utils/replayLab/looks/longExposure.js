// Look 3, Long Exposure: the race as a long-exposure photograph. The road is a quiet slab; every car drags a streak
// of light (ink on the light theme) painted on the road behind it, brighter the faster it went and fading over a few
// seconds. The eye goes to motion: who is fast, who just braked, who is nose to tail.
import * as THREE from 'three'
import { finishLine, badges, trails, arrowGeometry, carMeshes, paintMaterial, slabRoad, sideLight, eventRings, resetArcs, together } from '../labKit.js'

const TAIL_SECONDS = 7
const STREAK_PIXELS = 5, STREAK_MIN_METERS = 1.2
const STANDSTILL_OPACITY = 0.25     // a stopped car's streak, as a share of a flat-out one
const AI_OPACITY = 0.5, HUMAN_OPACITY = 0.9

export default {
  name: 'Long Exposure',
  pitch: 'Every car drags a streak painted on the road, longer and brighter with speed, so pace and gaps show as light.',
  build(ctx) {
    const { palette } = ctx
    sideLight(ctx)
    slabRoad(ctx, { color: palette.shade(palette.dark ? 0.2 : 0.17), wallColor: palette.shade(palette.dark ? 0.1 : 0.32) })
    finishLine(ctx)
    const ink = palette.color('fg'), red = palette.color('accent')
    const tint = (racer, isFocus) => (isFocus ? red : ink)
    return together(
      trails(ctx, {
        tailSeconds: TAIL_SECONDS, widthPx: STREAK_PIXELS, minWidthMeters: STREAK_MIN_METERS, slowOpacity: STANDSTILL_OPACITY,
        tint, opacity: (racer, isFocus) => (isFocus ? 1 : racer.ai ? AI_OPACITY : HUMAN_OPACITY),
        blending: palette.dark ? THREE.AdditiveBlending : THREE.NormalBlending,
      }),
      carMeshes(ctx, arrowGeometry(), () => paintMaterial(), (racer, focus) => tint(racer, racer === focus), { minPx: 11 }),
      badges(ctx, { sizePx: 16, risePx: 9 }),
      eventRings(ctx, { color: red }),
      resetArcs(ctx, { color: ink }),
    )
  },
}
