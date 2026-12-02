<template>
  <!-- One race-replay chart: value(sample) over race time for the focus and compare racers, with lap dividers,
       the playhead, the map-hover marker, a hover readout and click-to-jump. -->
  <div ref="box" class="chart">
    <svg ref="svg" :viewBox="`0 0 ${W} ${height}`" :height="height" role="img" :aria-label="label"
         @pointerdown="onDown" @pointermove="onMove" @pointerup="scrubbing = false" @pointercancel="scrubbing = false"
         @mousedown.prevent @pointerleave="hoverT = null; emit('hover', null)">
      <g v-for="g in grid" :key="g.v">
        <line :x1="L" :x2="W - RM" :y1="g.y" :y2="g.y" class="rule" />
        <text :x="L - 6" :y="g.y + 3" text-anchor="end">{{ g.label }}</text>
      </g>
      <line v-for="(x, k) in dividers" :key="'d' + k" :x1="x" :x2="x" :y1="TOP" :y2="bottom" class="divider" />
      <template v-if="timeAxis">
        <text v-for="a in axis" :key="'a' + a.s" :x="a.x" :y="height - 4" text-anchor="middle">{{ a.label }}</text>
      </template>
      <path v-for="p in paths" :key="p.key" :d="p.d" class="series" :style="{ stroke: `var(${p.color})`, strokeWidth: p.width }" />
      <line :x1="X(t)" :x2="X(t)" :y1="TOP" :y2="bottom" class="playhead" />
      <line v-if="markT != null" :x1="X(markT)" :x2="X(markT)" :y1="TOP" :y2="bottom" class="mark" />
      <line v-if="hoverT != null" :x1="X(hoverT)" :x2="X(hoverT)" :y1="TOP" :y2="bottom" class="hair" />
    </svg>
    <div v-if="hoverT != null" class="tip" :style="tipStyle">
      <div>{{ fmtT(hoverT) }}</div>
      <div v-for="row in tipRows" :key="row.key">
        <span class="key" :style="{ background: `var(${row.color})` }"></span><b>{{ row.value }}</b>{{ row.who }}
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { fmtT, lapCrossings, at, clamp } from '../utils/raceReplay.js'

const props = defineProps({
  race: { type: Object, required: true },
  series: { type: Array, required: true },     // [{ racer, color: '--s1', off: seconds, width }], focus first
  value: { type: Function, required: true },   // sample -> number | null
  format: { type: Function, required: true },  // number -> readout text
  max: { type: Number, default: null },        // y-axis top; null = data max rounded up to 50s
  percent: { type: Boolean, default: false },  // y labels as percentages
  height: { type: Number, required: true },
  timeAxis: { type: Boolean, default: false },
  t: { type: Number, required: true },         // playhead
  markT: { type: Number, default: null },      // map-hover marker
  label: { type: String, required: true },
})
const emit = defineEmits(['seek', 'hover'])   // hover: the race time under the pointer, or null

const L = 36, RM = 6, TOP = 6
const box = ref(null), svg = ref(null)
const W = ref(300)   // drawn 1:1 with the box's width
const bottom = computed(() => props.height - (props.timeAxis ? 18 : 4))
const X = s => L + (s / props.race.end) * (W.value - L - RM)
const ymax = computed(() => {
  if (props.max != null) return props.max
  const vals = props.series.flatMap(s => s.racer.rows.map(sample => sample && props.value(sample))).filter(v => v != null)
  return Math.ceil(Math.max(10, ...vals) / 50) * 50
})
const Y = v => TOP + (1 - v / ymax.value) * (bottom.value - TOP)

const grid = computed(() => [0, 1, 2].map(k => {
  const v = (ymax.value * k) / 2
  return { v, y: Y(v), label: props.percent ? `${Math.round(v * 100)}%` : v }
}))
// the focus racer's lap starts, as faint dividers
const dividers = computed(() => (props.series[0] ? lapCrossings(props.race, props.series[0].racer).map(c => X(c.start)) : []))
const axis = computed(() => {
  const step = props.race.end > 240 ? 60 : 30, out = []
  for (let s = 0; s <= props.race.end; s += step) out.push({ s, x: X(s), label: fmtT(s).replace(/\.0$/, '') })
  return out
})
// compare under focus; points shifted past either end are clipped
const paths = computed(() => props.series.slice().reverse().map(s => {
  let d = '', penDown = false
  s.racer.rows.forEach((sample, i) => {
    const v = sample && props.value(sample), x = props.race.T[i] + s.off
    if (v == null || x < 0 || x > props.race.end) { penDown = false; return }
    d += `${penDown ? 'L' : 'M'}${X(x).toFixed(1)},${Y(v).toFixed(1)}`
    penDown = true
  })
  return { key: s.racer.slot, d, color: s.color, width: s.width }
}))

// hover readout
const hoverT = ref(null)   // exact race time under the pointer (not snapped to a sample, so the map marker glides)
const tipLeft = ref(0)
function toTime(e) {
  const p = svg.value.getBoundingClientRect()
  return clamp((((e.clientX - p.left) * W.value) / p.width - L) / (W.value - L - RM) * props.race.end, 0, props.race.end)
}
// click or drag to scrub: the playhead follows the pointer until it's released
const scrubbing = ref(false)
function onDown(e) {
  if (e.button !== 0) return
  scrubbing.value = true
  svg.value.setPointerCapture(e.pointerId)   // keeps the drag going past the chart's edges
  onMove(e)
}
function onMove(e) {
  hoverT.value = toTime(e)
  if (scrubbing.value) emit('seek', hoverT.value)
  emit('hover', hoverT.value)
  const p = svg.value.getBoundingClientRect(), px = (X(hoverT.value) / W.value) * p.width
  tipLeft.value = px + 12 + 200 > p.width ? px - 212 : px + 12
}
const tipStyle = computed(() => ({ left: `${tipLeft.value}px`, bottom: `${props.height + 6}px` }))
const tipRows = computed(() => props.series.map(s => {
  const src = hoverT.value - s.off
  const sample = src >= 0 && src <= props.race.end ? at(props.race, s.racer, src) : null   // between samples, as the line is drawn
  const v = sample && props.value(sample)
  return { key: s.racer.slot, color: s.color, value: v != null ? props.format(v) : '—', who: s.racer.name + (s.off ? ` at ${fmtT(src)}` : '') }
}))

let resize = null
onMounted(() => {
  const measure = () => { W.value = Math.max(300, box.value.clientWidth) }
  measure()   // right away, so the first paint is already the right width
  resize = new ResizeObserver(measure)
  resize.observe(box.value)
})
onBeforeUnmount(() => resize?.disconnect())
</script>

<style scoped>
.chart { position: relative; min-width: 0; user-select: none; }   /* clicks and drags here scrub, so never select text */
svg { width: 100%; display: block; overflow: visible; cursor: crosshair; touch-action: pan-y; }   /* a sideways touch drag scrubs */
text { fill: var(--faint); font: 11.5px var(--body); font-variant-numeric: tabular-nums; }
.rule { stroke: var(--rule); stroke-width: 1; }
.divider { stroke: var(--line); stroke-width: 1; }
.series { fill: none; stroke-linejoin: round; }
.playhead { stroke: var(--fg); stroke-width: 1.5; }
.mark { stroke: var(--accent); stroke-width: 1.5; stroke-dasharray: 2 3; }
.hair { stroke: var(--muted); stroke-width: 1; stroke-dasharray: 3 3; }
.tip { position: absolute; z-index: 4; pointer-events: none; background: rgba(var(--glass-rgb), .94); border: 1px solid var(--line);
  padding: 8px 10px; font-size: 14px; white-space: nowrap; color: var(--muted); }
.tip b { font-weight: 700; color: var(--fg); margin-right: 4px; }
.key { display: inline-block; width: 14px; height: 3px; vertical-align: middle; margin-right: 6px; }
</style>
