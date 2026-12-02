<template>
  <div
    ref="container"
    class="relative select-none overflow-hidden bg-brand-surface dark:bg-brand-surface-dark"
    :class="editMode ? 'cursor-crosshair' : ''"
    :style="sizeStyle"
    @click="onContainerClick"
  >
    <!-- The layout drawn as its own name, set round the racing line. Only
         layouts that enclose one region are traced; everything else falls
         back to the artwork below. -->
    <svg
      v-if="ringPath"
      ref="mapImg"
      :viewBox="viewBox"
      class="block w-full h-auto"
      role="img"
      :aria-label="`${alt} layout`"
    >
      <!-- A layout with junctions has no single loop to write along, so it
           arrives as several strokes — each open or closed, each carrying the
           name on its own. -->
      <template v-for="{ seg, i } in drawOrder" :key="i">
        <path
          :d="seg.d"
          fill="none"
          class="stroke-brand-border dark:stroke-brand-border-dark"
          stroke-width="30"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <path :id="`${pathId}-${i}`" :ref="el => setSegRef(el, i)" :d="seg.d" fill="none" stroke="none" />
        <text
          :ref="el => setTextRef(el, i)"
          :font-family="RING_FAMILY"
          :font-size="BASE_FONT"
          :font-weight="RING_WEIGHT"
          :letter-spacing="tracking[i] ?? BASE_TRACKING"
          :dy="capShift ?? undefined"
          :dominant-baseline="capShift == null ? 'middle' : undefined"
          class="fill-brand-text dark:fill-brand-text-dark"
        >
          <textPath :href="`#${pathId}-${i}`" startOffset="0">{{ ringText(i) }}</textPath>
        </text>
      </template>

      <!-- Race direction, read off the arrow in the source artwork. -->
      <polygon
        v-if="ringPath.arrow"
        :points="ARROW_SHAPE"
        :transform="`translate(${ringPath.arrow.x} ${ringPath.arrow.y}) rotate(${ringPath.arrow.angle})`"
        class="fill-brand-accent dark:fill-brand-accent-dark"
      />
    </svg>

    <img
      v-else
      ref="mapImg"
      :src="imageUrl"
      :alt="alt"
      class="w-full h-auto block pointer-events-none map-art"
      draggable="false"
      @load="e => imgAspect = e.target.naturalWidth / e.target.naturalHeight"
    />

    <!-- Edit mode hint -->
    <div
      v-if="editMode"
      class="ov absolute top-2 left-2 bg-brand-accent text-white px-2 py-1.5 pointer-events-none"
    >
      Click map to add turn
    </div>

    <!-- Controls: pencil in view mode, discard+save in edit mode -->
    <div v-if="editable" class="absolute top-2 right-2 flex gap-1 z-10">
      <template v-if="!editMode">
        <button
          type="button"
          class="min-h-[44px] min-w-[44px] flex items-center justify-center border border-brand-border dark:border-brand-border-dark bg-brand-bg dark:bg-brand-bg-dark text-brand-muted dark:text-brand-muted-dark hover:text-brand-accent dark:hover:text-brand-accent-dark transition-colors"
          title="Edit annotations"
          @click.stop="$emit('toggle-edit')"
        >
          <span class="w-4 h-4 inline-block" v-html="editIcon"></span>
        </button>
      </template>
      <template v-else>
        <button
          type="button"
          class="min-h-[44px] min-w-[44px] flex items-center justify-center border border-brand-border dark:border-brand-border-dark bg-brand-bg dark:bg-brand-bg-dark text-brand-muted dark:text-brand-muted-dark hover:text-brand-accent transition-colors"
          title="Discard changes"
          @click.stop="$emit('discard')"
        >
          <span class="w-4 h-4 inline-block" v-html="closeIcon"></span>
        </button>
        <button
          type="button"
          class="min-h-[44px] min-w-[44px] flex items-center justify-center bg-brand-accent text-white hover:opacity-85 transition-opacity"
          title="Save annotations"
          @click.stop="$emit('save')"
        >
          <span class="w-4 h-4 inline-block" v-html="checkIcon"></span>
        </button>
      </template>
    </div>

    <!-- Turn markers, positioned by normalized percentage coordinates.
         Draggable in edit mode only — pointerdown starts the drag and
         captures the pointer to this marker (setPointerCapture below), so
         every subsequent pointermove/pointerup keeps targeting it no
         matter where the cursor actually is by release time. That capture
         is also what keeps the container's own @click ("click map to add a
         turn") from firing after a drag: the browser dispatches the
         synthesized click at the capturing element, which stops it here
         via .stop, same as an ordinary marker click. touch-none stops the
         browser starting a scroll gesture on touch before JS sees the
         pointerdown. -->
    <div
      v-for="ann in annotations"
      :key="ann.id"
      class="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white tabular touch-none"
      :class="[
        ann.id === selectedId
          ? 'bg-brand-text dark:bg-brand-text-dark text-brand-bg dark:text-brand-bg-dark scale-110'
          : 'bg-brand-accent dark:bg-brand-accent-dark hover:scale-105',
        editMode ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
      ]"
      :style="markerStyle(ann)"
      @click.stop="$emit('select', ann.id)"
      @pointerdown.stop="onMarkerPointerDown($event, ann)"
      @pointermove.stop="onMarkerPointerMove($event, ann)"
      @pointerup.stop="onMarkerPointerUp($event, ann)"
      @pointercancel.stop="onMarkerPointerUp($event, ann)"
    >
      {{ ann.number }}
    </div>
  </div>
</template>

<script>
import { loadTrackPaths, getTrackPath } from '../utils/trackPath.js'
import editIcon from '../assets/icons/edit.svg?raw'
import closeIcon from '../assets/icons/close-filled.svg?raw'
import checkIcon from '../assets/icons/check.svg?raw'

let uid = 0

// The ring is set in an 18px face; tracking is quoted in the same user units.
const BASE_FONT = 18
const RING_FAMILY = 'Switzer, Helvetica, Arial, sans-serif'
const RING_WEIGHT = 800
const BASE_TRACKING = 0.18
// Venue and layout nouns: meaningless as a label on their own. Mirrored in
// tools/line-editor-shell.html so the editor's Name preview matches.
const GENERIC_WORDS = new Set(['CIRCUIT', 'RACEWAY', 'SPEEDWAY', 'RING', 'STADIUM', 'MOTORPARK',
  'MOTOCENTER', 'RACEPARK', 'ROUTE', 'TRACK', 'RACE', 'RACING', 'OVAL', 'STAGE'])
// A stroke too short for even one pass of the name gets a smaller face rather
// than crushed letter-spacing. Below this it would be unreadable anyway, so the
// tail is allowed to run off the end instead.
// Direction marker, drawn pointing along +x and rotated into place.
const ARROW_SHAPE = '20,0 -10,13 -10,-13'

// The name is all caps, so it sits centered on the line when dropped half a
// capital's height below it. dominant-baseline can't do that portably —
// WebKit (so every iOS browser) ignores it on a textPath and sets the caps
// wholly to one side — so the cap height is read off the loaded face itself.
// Shared by every map; null where canvas text metrics aren't available, and
// the template falls back to dominant-baseline.
let capShiftPromise = null
function measureCapShift() {
  capShiftPromise ??= (async () => {
    const font = `${RING_WEIGHT} ${BASE_FONT}px ${RING_FAMILY}`
    try {
      await document.fonts?.load(font)
      const ctx = document.createElement('canvas').getContext('2d')
      ctx.font = font
      const capHeight = ctx.measureText('H').actualBoundingBoxAscent
      return capHeight > 0 ? capHeight / 2 : null
    } catch {
      return null
    }
  })()
  return capShiftPromise
}

export default {
  name: 'AnnotationMap',
  props: {
    imageUrl: { type: String, required: true },
    alt: { type: String, default: 'Track map' },
    annotations: { type: Array, default: () => [] },
    editMode: { type: Boolean, default: false },
    // false shows the map alone, with no pencil (e.g. the prep for race dialog).
    editable: { type: Boolean, default: true },
    selectedId: { type: String, default: null },
    trackSlug: { type: String, default: '' },
    variationSlug: { type: String, default: '' },
    // Caps the map's height (px) by narrowing the box to the track's own
    // shape, so markers never land on letterboxing.
    maxHeight: { type: Number, default: null },
    // What gets written round the line. Defaults to the variation's own name.
    ringLabel: { type: String, default: '' }
  },
  emits: ['toggle-edit', 'add-annotation', 'select', 'update', 'save', 'discard'],
  data() {
    return {
      editIcon,
      closeIcon,
      checkIcon,
      ringPath: null,
      // [x, y, w, h] hugging the drawn line; only used when not editable.
      cropBox: null,
      imgAspect: null,
      // One entry per stroke — a junction layout carries several.
      reps: [],
      tracking: [],
      units: [],
      segEls: [],
      textEls: [],
      pathId: `ring-${++uid}`,
      BASE_TRACKING,
      BASE_FONT,
      RING_FAMILY,
      RING_WEIGHT,
      ARROW_SHAPE,
      // How far to drop the name to center it on the line; see measureCapShift.
      capShift: null,
      // id of the annotation currently being dragged, or null. Only ever
      // one at a time — pointer capture (see the marker's pointerdown
      // handler) makes concurrent drags a non-issue in practice.
      draggingId: null
    }
  },
  computed: {
    // Turn markers sit at percentages of the full artwork, so only a map
    // that can't carry them is cropped to the line itself.
    viewBox() {
      return this.frame.join(' ')
    },
    // [x, y, w, h] of the artwork currently on screen.
    frame() {
      if (!this.editable && this.cropBox) return this.cropBox
      return [0, 0, this.ringPath.w, this.ringPath.h]
    },
    sizeStyle() {
      const aspect = this.ringPath ? this.frame[2] / this.frame[3] : this.imgAspect
      if (!this.maxHeight || !aspect) return null
      return { maxWidth: `${this.maxHeight * aspect}px`, marginLeft: 'auto', marginRight: 'auto' }
    },
    ringUnit() {
      const label = (this.ringLabel || this.alt || 'Track').toUpperCase()
      return `${label} · `
    },
    // Painted back to front: SVG draws in document order, so emitting the last
    // stroke first leaves line 1 on top of line 2, and so on down.
    drawOrder() {
      if (!this.ringPath) return []
      return this.ringPath.paths
        .map((seg, i) => ({ seg, i }))
        .reverse()
    },
    // Shorter things to write when a stroke has no room for the full label.
    // A spur off the main loop does not need to repeat the track name — the
    // loop beside it already carries it — so the variation alone reads fine.
    unitLadder() {
      const full = (this.ringLabel || this.alt || 'Track').toUpperCase()
      const parts = full.split('—').map(t => t.trim()).filter(Boolean)
      const out = [full]
      if (parts.length > 1) {
        out.push(parts[parts.length - 1])
        out.push(parts[0])
      }
      // Last resort for short spurs: single words, longest first so the most
      // distinctive one that fits wins. Venue and layout nouns say nothing on
      // their own, so they are skipped.
      const words = full.split(/[\s—]+/).filter(w => w.length > 2 && !GENERIC_WORDS.has(w))
      words.sort((a, b) => b.length - a.length)
      out.push(...words)
      return out.filter((v, i, a) => v && a.indexOf(v) === i).map(v => `${v} · `)
    }
  },
  watch: {
    // the detail page swaps variation without remounting
    variationSlug() { this.resolvePath() },
    ringUnit() { this.$nextTick(this.fitRing) }
  },
  beforeUpdate() {
    this.segEls = []
    this.textEls = []
  },
  async mounted() {
    measureCapShift().then(shift => { this.capShift = shift })
    await loadTrackPaths()
    this.resolvePath()
  },
  methods: {
    // Markers are stored as percentages of the full artwork; a cropped ring
    // shows only part of it, so map them into the visible frame.
    markerStyle(ann) {
      if (!this.ringPath) return { left: ann.x + '%', top: ann.y + '%' }
      const [fx, fy, fw, fh] = this.frame
      return {
        left: (ann.x / 100 * this.ringPath.w - fx) / fw * 100 + '%',
        top: (ann.y / 100 * this.ringPath.h - fy) / fh * 100 + '%'
      }
    },
    setSegRef(el, i) { if (el) this.segEls[i] = el },
    setTextRef(el, i) { if (el) this.textEls[i] = el },
    // One repeat count per stroke; the template asks for these before fitRing
    // has measured anything, so a missing entry means "one pass".
    unitFor(i) {
      return this.units[i] ?? this.ringUnit
    },
    ringText(i) {
      return this.unitFor(i).repeat(this.reps[i] ?? 1)
    },
    resolvePath() {
      const found = getTrackPath(this.trackSlug, this.variationSlug)
      // Older data carries a single `d`; newer carries `paths`. Normalize here
      // so the template only ever deals with a list.
      this.ringPath = found
        ? { ...found, paths: found.paths?.length ? found.paths : (found.d ? [{ d: found.d, closed: true }] : []) }
        : null
      if (this.ringPath && !this.ringPath.paths.length) this.ringPath = null
      const n = this.ringPath ? this.ringPath.paths.length : 0
      this.reps = new Array(n).fill(1)
      this.tracking = new Array(n).fill(BASE_TRACKING)
      this.units = new Array(n).fill(this.ringUnit)
      this.segEls = []
      this.textEls = []
      if (this.ringPath) this.$nextTick(this.fitRing)
    },
    // Fit the name to each stroke.
    //
    // Runs as explicit passes because getComputedTextLength() reports the text
    // WITH its current size and spacing — measuring while a previous fit is
    // applied reads back the wrong width. Pass 0 resets to the base face and
    // full label; the middle passes pick a label and size that fit; the last
    // settles the repeat count and letter-spacing. The pass counter is what
    // stops the reset and the re-measure chasing each other.
    fitRing() {
      if (!this.ringPath) return
      if (!this.editable) this.measureCrop()
      const n = this.ringPath.paths.length
      this.reps = new Array(n).fill(1)
      this.tracking = new Array(n).fill(BASE_TRACKING)
      this.units = new Array(n).fill(this.ringUnit)
      this.$nextTick(() => this.fitPass(0))
    },
    fitPass(pass) {
      if (!this.ringPath) return
      const reps = this.reps.slice()
      const units = this.units.slice()
      let shrank = false

      this.ringPath.paths.forEach((seg, i) => {
        const path = this.segEls[i]
        const text = this.textEls[i]
        if (!path || !text || typeof path.getTotalLength !== 'function') return
        const total = path.getTotalLength()
        const drawn = text.getComputedTextLength()
        if (!total || !drawn) return
        const perRep = drawn / (this.reps[i] || 1)
        if (perRep <= 0) return

        if (perRep > total && pass < 2) {
          // A spur too short for the full label gets a shorter one. The face
          // never changes size — mixed type sizes across one map read as a
          // mistake — so a line with no room for even the shortest label
          // carries no text at all. The ribbon and the arrow still show it.
          const perChar = perRep / this.unitFor(i).length
          const fits = this.unitLadder.find(u => u.length * perChar <= total)
          if (fits && fits !== this.unitFor(i)) {
            units[i] = fits
            reps[i] = 1
            shrank = true
            return
          }
          if (this.unitFor(i) !== '') { units[i] = ''; shrank = true }
          reps[i] = 1
          return
        }

        // Whichever repeat count needs the least distortion to close the line.
        const low = Math.max(1, Math.floor(total / perRep))
        const chars = this.unitFor(i).length
        const cost = k => Math.abs((total - k * perRep) / Math.max(1, k * chars - 1))
        reps[i] = cost(low + 1) < cost(low) ? low + 1 : low
      })

      this.reps = reps
      this.units = units
      // A shorter label may now fit several times, so measure again before
      // settling; otherwise go straight to spacing.
      this.$nextTick(() => (shrank ? this.fitPass(pass + 1) : this.applyTracking()))
    },
    measureCrop() {
      const boxes = this.segEls.filter(Boolean).map(el => el.getBBox())
      if (!boxes.length) return
      // Half the 30-wide ribbon, plus a little air.
      const pad = 25
      const x = Math.min(...boxes.map(b => b.x)) - pad
      const y = Math.min(...boxes.map(b => b.y)) - pad
      const r = Math.max(...boxes.map(b => b.x + b.width)) + pad
      const b = Math.max(...boxes.map(b => b.y + b.height)) + pad
      this.cropBox = [x, y, r - x, b - y]
    },
    applyTracking() {
      if (!this.ringPath) return
      const tracking = this.tracking.slice()
      this.ringPath.paths.forEach((seg, i) => {
        const path = this.segEls[i]
        const text = this.textEls[i]
        if (!path || !text || typeof path.getTotalLength !== 'function') return
        const total = path.getTotalLength()
        const filled = text.getComputedTextLength()
        const chars = this.ringText(i).length
        if (!filled || chars < 2) return
        const want = BASE_TRACKING + (total - filled) / (chars - 1)
        // Never crush below a readable minimum; a slight overrun clips instead.
        tracking[i] = Math.max(want, -0.08 * BASE_FONT)
      })
      this.tracking = tracking
    },
    onContainerClick(event) {
      if (!this.editMode) return
      const el = this.$refs.mapImg
      if (!el) return
      const rect = el.getBoundingClientRect()
      if (
        event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom
      ) return
      const x = ((event.clientX - rect.left) / rect.width) * 100
      const y = ((event.clientY - rect.top) / rect.height) * 100
      this.$emit('add-annotation', { x, y })
    },
    // Shared with onContainerClick's own math, but clamped rather than
    // bailing outside the image — a drag that runs the cursor past the
    // map's edge should pin the marker to that edge, not ignore the move.
    percentFromEvent(event) {
      const rect = this.$refs.mapImg.getBoundingClientRect()
      const x = ((event.clientX - rect.left) / rect.width) * 100
      const y = ((event.clientY - rect.top) / rect.height) * 100
      return { x: Math.min(100, Math.max(0, x)), y: Math.min(100, Math.max(0, y)) }
    },
    onMarkerPointerDown(event, ann) {
      if (!this.editMode) return
      event.preventDefault()
      event.currentTarget.setPointerCapture(event.pointerId)
      this.draggingId = ann.id
    },
    onMarkerPointerMove(event, ann) {
      if (this.draggingId !== ann.id || !this.$refs.mapImg) return
      const { x, y } = this.percentFromEvent(event)
      this.$emit('update', { id: ann.id, field: 'x', value: x })
      this.$emit('update', { id: ann.id, field: 'y', value: y })
    },
    onMarkerPointerUp(event, ann) {
      if (this.draggingId !== ann.id) return
      this.draggingId = null
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
    }
  }
}
</script>
