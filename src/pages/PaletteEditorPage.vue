<template>
  <!-- Palette editor (dev only): every track's replay land colors (tracks.palette) beside its overhead screenshot, to
       review and change them. Click a screenshot to pick its color there; add it, or a hand-picked color, to a surface;
       click a shade to remove it. Edits are kept in this browser (Save) until they're copied out as SQL. -->
  <div class="palette-editor">
    <header class="bar">
      <h1>Track palettes</h1>
      <span class="picked" :title="picked ? `Last picked: ${picked} (click a track image to pick)` : 'Click a track image to pick a color'">
        Picked <i class="chip" :style="{ background: picked ?? 'transparent' }" :class="{ empty: !picked }"></i> <code>{{ picked ?? '—' }}</code>
      </span>
      <span class="note">{{ status }}</span>
    </header>

    <p v-if="loadError" class="error">{{ loadError }}</p>

    <section v-for="track in tracks" :key="track.name" class="track" :class="{ changed: changedNames.has(track.name) }"
             :ref="el => watchTrack(el, track)">
      <div class="pictures">
        <div class="view">
          <template v-if="track.images.length">
            <img :src="track.images[shown[track.name] ?? 0]" crossorigin="anonymous" :alt="`${track.name} from above`"
                 title="Click to pick the color here" @click="pick($event)">
            <div v-if="track.images.length > 1" class="pager">
              <button v-for="(image, k) in track.images" :key="image" :class="{ on: (shown[track.name] ?? 0) === k }" @click="shown[track.name] = k; drawGuide(track)">{{ k + 1 }}</button>
            </div>
          </template>
          <p v-else class="none">No overhead screenshot for this track.</p>
        </div>
        <div class="guide">
          <canvas :ref="el => { guideCanvases[track.name] = el }" :class="{ hidden: !grids[track.name] }"></canvas>
          <p v-if="!grids[track.name]" class="none">{{ guideNotes[track.name] ?? 'Surface map loads when scrolled to.' }}</p>
          <div v-else class="pager">
            <button title="Turn the map a quarter turn" @click="turn(track, 'rotations')">⟲ Turn</button>
            <button title="Flip the map top to bottom" @click="turn(track, 'flips')">⇅ Flip</button>
            <span class="note">{{ turnOf(track) == null ? 'Not turned to match the screenshot: use Turn and Flip' : 'Turned as the palette fit guessed: may be off' }}</span>
          </div>
        </div>
      </div>

      <div class="surfaces">
        <h2>{{ track.name }} <small v-if="changedNames.has(track.name)">edited</small></h2>
        <div v-for="surface in SURFACES" :key="surface" class="surface" :class="{ unused: !track.surfaces[surface] }">
          <span class="label" :title="track.surfaces[surface] ? `${Math.round(track.surfaces[surface] * 100)}% of this track's land` : 'Not on this track'">
            <i class="key" :style="{ background: GUIDE_COLORS[surface] }" title="This surface's color on the surface map"></i>{{ surface }} <small>{{ share(track, surface) }}</small>
          </span>
          <span class="shades">
            <label v-for="(hex, k) in shadesOf(track.name, surface)" :key="hex" class="chip shade" :style="{ background: hex }"
                   :title="`${hex}, ${roleOf(shadesOf(track.name, surface).length, k)}: click to change`">
              <input type="color" :value="hex.toLowerCase()" @change="replace(track.name, surface, hex, $event.target.value)">
              <button class="drop" :title="`Remove ${hex}`" @click.prevent="remove(track.name, surface, hex)">×</button>
            </label>
            <i v-if="!shadesOf(track.name, surface).length" class="chip default" :style="{ background: SURFACE_COLORS[surface] }"
               :title="`No palette: the default ${SURFACE_COLORS[surface]}`"></i>
          </span>
          <span class="adds">
            <label class="add" :class="{ off: full(track.name, surface) }" title="Add a color of your choosing">
              +<input type="color" :disabled="full(track.name, surface)" @change="add(track.name, surface, $event.target.value); $event.target.value = '#000000'">
            </label>
            <button class="add" :disabled="!picked || full(track.name, surface)" :title="picked ? `Add the picked ${picked}` : 'Pick a color from an image first'"
                    @click="add(track.name, surface, picked)">+ picked</button>
          </span>
        </div>
      </div>
    </section>

    <footer class="bar bottom">
      <button class="primary" :disabled="!unsaved" @click="save">Save</button>
      <button :disabled="!edits.size" title="Forget every edit kept in this browser and show the database's palettes" @click="discard">Discard edits</button>
      <button @click="copySql">Copy SQL</button>
      <span class="note">{{ edits.size }} track{{ edits.size === 1 ? '' : 's' }} edited{{ unsaved ? ', unsaved' : '' }}</span>
      <textarea v-if="sql" readonly :value="sql" @focus="$event.target.select()"></textarea>
    </footer>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { getTrackPalettes, getTrackSurfaces } from '../services/trackService.js'
import { SURFACE_COLORS, SHADES } from '../utils/replayLab/looks/land.js'
import { TERRAIN_SURFACES } from '../utils/raceReplay.js'
import { TRACK_OVERHEADS, OVERHEAD_TURNS } from './paletteEditor/trackOverheads.js'

const SURFACES = ['land', 'asphalt', 'gravel', 'sand', 'grass', 'mud']
const STORAGE_KEY = 'paletteEditor.edits'
const PICK_RADIUS = 2   // a pick averages the (2·this + 1)² pixels around the click, so one noisy pixel doesn't decide it
const HEX_COLOR = /^#[0-9a-f]{6}$/i

const tracks = ref([])        // [{ name, images, surfaces: { surface: share of its land } }]
const fromDb = reactive({})   // name -> palette as stored ({ surface: [hex] }) or {}
const edits = reactive(new Map())   // name -> edited palette ({ surface: [hex] }); a track only once changed
const shown = reactive({})    // name -> which of its screenshots is shown
const picked = ref(null), loadError = ref(''), status = ref(''), sql = ref('')
const savedJson = ref('[]')   // the edits as last saved, to tell when there are unsaved ones

// a stored palette value (a hex, or a list of them) as a list of valid hexes, darkest first, at most SHADES
const lightness = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); return 0.299 * r + 0.587 * g + 0.114 * b }
const tidy = value => [value].flat().filter(hex => typeof hex === 'string' && HEX_COLOR.test(hex)).map(hex => hex.toUpperCase())
  .sort((a, b) => lightness(a) - lightness(b)).slice(0, SHADES)
const normalize = palette => Object.fromEntries(Object.entries(palette ?? {}).map(([surface, value]) => [surface, tidy(value)]).filter(([, hexes]) => hexes.length))

const paletteOf = name => edits.get(name) ?? fromDb[name] ?? {}
const shadesOf = (name, surface) => paletteOf(name)[surface] ?? []
const full = (name, surface) => shadesOf(name, surface).length >= SHADES
const share = (track, surface) => (track.surfaces[surface] ? `${Math.max(1, Math.round(track.surfaces[surface] * 100))}%` : '')
// what a shade does in the replay's patches (land.js's surface shades: darkest at one end, the middle the most seen)
const ROLES = { 1: ['the only color'], 2: ['the darker half of the patches', 'the lighter half of the patches'],
  3: ['darker patches, seen less', 'the main color, seen most', 'lighter patches, seen less'] }
const roleOf = (count, k) => ROLES[count]?.[k] ?? ''
const changedNames = computed(() => new Set(edits.keys()))
const unsaved = computed(() => JSON.stringify([...edits]) !== savedJson.value)

function change(name, surface, hexes) {
  const next = { ...paletteOf(name), [surface]: tidy(hexes) }
  if (!next[surface].length) delete next[surface]
  edits.set(name, next)
}
const add = (name, surface, hex) => { if (hex && !full(name, surface)) change(name, surface, [...shadesOf(name, surface), hex]) }
const remove = (name, surface, hex) => change(name, surface, shadesOf(name, surface).filter(shade => shade !== hex))
const replace = (name, surface, hex, next) => change(name, surface, shadesOf(name, surface).map(shade => (shade === hex ? next : shade)))

// Pick from a screenshot: the color under the click, averaged over a few pixels. The image is drawn once into a
// canvas (Steam serves it to any site, so its pixels can be read).
const canvases = new WeakMap()
function pick(event) {
  const img = event.currentTarget
  let canvas = canvases.get(img)
  if (!canvas || canvas.dataset.src !== img.currentSrc) {
    canvas = Object.assign(document.createElement('canvas'), { width: img.naturalWidth, height: img.naturalHeight })
    canvas.dataset.src = img.currentSrc
    canvas.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0)
    canvases.set(img, canvas)
  }
  const x = Math.round(event.offsetX * img.naturalWidth / img.clientWidth), y = Math.round(event.offsetY * img.naturalHeight / img.clientHeight)
  const size = PICK_RADIUS * 2 + 1
  const { data } = canvas.getContext('2d').getImageData(Math.max(0, x - PICK_RADIUS), Math.max(0, y - PICK_RADIUS), size, size)
  const mean = [0, 1, 2].map(channel => { let sum = 0; for (let k = channel; k < data.length; k += 4) sum += data[k]; return Math.round(sum / (data.length / 4)) })
  picked.value = '#' + mean.map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase()
}

function save() {
  try {
    savedJson.value = JSON.stringify([...edits])
    localStorage.setItem(STORAGE_KEY, savedJson.value)
    status.value = `Saved ${new Date().toLocaleTimeString()}`
  } catch (err) { status.value = `Couldn't save: ${err.message}` }
}
function discard() {
  if (!confirm('Forget every edit kept in this browser?')) return
  edits.clear(); localStorage.removeItem(STORAGE_KEY); savedJson.value = '[]'; sql.value = ''; status.value = 'Edits discarded'
}

// SQL for every track, so running it makes the database match this page: each track's palette, or null for none
const sqlText = text => `'${text.replaceAll("'", "''")}'`
async function copySql() {
  const lines = ['-- Track land palettes, from the palette editor. Safe to run again.']
  for (const track of tracks.value) {
    const palette = paletteOf(track.name)
    const value = Object.keys(palette).length ? `${sqlText(JSON.stringify(palette))}::jsonb` : 'null'
    lines.push(`update wf1.tracks set palette = ${value} where name = ${sqlText(track.name)};`)
  }
  sql.value = lines.join('\n') + '\n'
  try { await navigator.clipboard.writeText(sql.value); status.value = 'SQL copied (also shown below)' } catch { status.value = 'SQL shown below: copy it from there' }
}

// The surface map: the track's land grid (its biggest variation's), each surface in a loud color, turned like the
// shown screenshot when the palette fits found how (OVERHEAD_TURNS), plus any turns and flips made here.
const GUIDE_COLORS = { land: '#FFD400', asphalt: '#1E6BFF', gravel: '#FF2D2D', sand: '#FF8A00', grass: '#16C24A', mud: '#B620E0' }
const grids = reactive({})        // name -> { columns, rows, codes: Uint8Array } once loaded
const guideNotes = reactive({})   // name -> why there's no map
const manualTurns = reactive({})  // name -> { rotations, flips } made with the map's buttons
const guideCanvases = {}
const turnOf = track => OVERHEAD_TURNS[track.name]?.[shown[track.name] ?? 0] ?? null

// numpy's rot90 (a quarter turn counterclockwise) and flipud, on a row-major grid
const rotate = ({ columns, rows, codes }) => {
  const out = new Uint8Array(codes.length)
  for (let row = 0; row < columns; row++) for (let column = 0; column < rows; column++) out[row * rows + column] = codes[column * columns + (columns - 1 - row)]
  return { columns: rows, rows: columns, codes: out }
}
const flip = ({ columns, rows, codes }) => {
  const out = new Uint8Array(codes.length)
  for (let row = 0; row < rows; row++) out.set(codes.subarray((rows - 1 - row) * columns, (rows - row) * columns), row * columns)
  return { columns, rows, codes: out }
}
const repeat = (times, step, grid) => { for (let k = 0; k < times; k++) grid = step(grid); return grid }
// the fits' turn k: k % 4 quarter turns, then a flip when k >= 4
const turned = (grid, k) => repeat(k >= 4 ? 1 : 0, flip, repeat(k % 4, rotate, grid))

function drawGuide(track) {
  const canvas = guideCanvases[track.name], grid = grids[track.name]
  if (!canvas || !grid) return
  const { rotations = 0, flips = 0 } = manualTurns[track.name] ?? {}
  const { columns, rows, codes } = repeat(flips % 2, flip, repeat(rotations % 4, rotate, turned(grid, turnOf(track) ?? 0)))
  Object.assign(canvas, { width: columns, height: rows })
  const context = canvas.getContext('2d'), image = context.createImageData(columns, rows)
  const rgb = TERRAIN_SURFACES.map(surface => [1, 3, 5].map(i => parseInt(GUIDE_COLORS[surface].slice(i, i + 2), 16)))
  codes.forEach((code, k) => image.data.set([...(rgb[code] ?? rgb[0]), 255], k * 4))
  context.putImageData(image, 0, 0)
}
function turn(track, kind) {
  manualTurns[track.name] = { rotations: 0, flips: 0, ...manualTurns[track.name] }
  manualTurns[track.name][kind]++
  drawGuide(track)
}

// The grid cut down to the box around every route of the track's variations (road edges, decimeters, like the grid's
// origin and cell), plus CROP_MARGIN of the box's size each way: the land grid runs far past what a screenshot shows.
const CROP_MARGIN = 0.15
const clampTo = (index, count) => Math.max(0, Math.min(count - 1, Math.round(index)))
function cropped(grid, variation, variations) {
  const { columns, rows, codes } = grid
  const [originX, originZ] = variation.origin
  const edges = variations.flatMap(v => (v.routes ?? []).flatMap(route => route.safe ?? []))
    .flatMap(([leftX, , leftZ, rightX, , rightZ]) => [[leftX, leftZ], [rightX, rightZ]])
  if (!edges.length) return grid
  const columnsAt = edges.map(([x]) => (x - originX) / variation.cell), rowsAt = edges.map(([, z]) => (z - originZ) / variation.cell)
  const marginX = (Math.max(...columnsAt) - Math.min(...columnsAt)) * CROP_MARGIN, marginY = (Math.max(...rowsAt) - Math.min(...rowsAt)) * CROP_MARGIN
  const left = clampTo(Math.min(...columnsAt) - marginX, columns), right = clampTo(Math.max(...columnsAt) + marginX, columns)
  const top = clampTo(Math.min(...rowsAt) - marginY, rows), bottom = clampTo(Math.max(...rowsAt) + marginY, rows)
  if (right <= left || bottom <= top) return grid   // the routes are off this grid
  const width = right - left + 1, height = bottom - top + 1, out = new Uint8Array(width * height)
  for (let row = 0; row < height; row++) out.set(codes.subarray((top + row) * columns + left, (top + row) * columns + right + 1), row * width)
  return { columns: width, rows: height, codes: out }
}

async function loadGuide(track) {
  guideNotes[track.name] = 'Loading the surface map…'
  try {
    const variations = (await getTrackSurfaces(track.id)).filter(v => v.columns * v.rows === v.surfaces?.length)
    const biggest = variations.sort((a, b) => b.surfaces.length - a.surfaces.length)[0]
    if (!biggest) { guideNotes[track.name] = 'No land in the database for this track.'; return }
    grids[track.name] = cropped({ columns: biggest.columns, rows: biggest.rows, codes: Uint8Array.from(biggest.surfaces, Number) }, biggest, variations)
    await nextTick()
    drawGuide(track)
  } catch (err) { guideNotes[track.name] = `Couldn't load the surface map: ${err.message}` }
}
// each track's map is loaded when its row first comes near the screen
const observed = new WeakSet()
const seen = new IntersectionObserver(entries => entries.filter(e => e.isIntersecting).forEach(e => {
  seen.unobserve(e.target); loadGuide(e.target.track)
}), { rootMargin: '600px' })
function watchTrack(el, track) {
  if (!el || observed.has(el)) return
  observed.add(el); el.track = track; seen.observe(el)
}

const warnUnsaved = event => { if (unsaved.value) event.preventDefault() }
onMounted(async () => {
  window.addEventListener('beforeunload', warnUnsaved)
  try {
    const rows = await getTrackPalettes()
    for (const row of rows) fromDb[row.name] = normalize(row.palette)
    tracks.value = rows.map(row => ({ id: row.id, name: row.name, ...(TRACK_OVERHEADS[row.name] ?? { images: [], surfaces: {} }) }))
    const kept = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    for (const [name, palette] of kept) if (fromDb[name] !== undefined) edits.set(name, normalize(palette))
    savedJson.value = JSON.stringify([...edits])
    status.value = kept.length ? `${edits.size} saved edit${edits.size === 1 ? '' : 's'} restored from this browser` : ''
  } catch (err) {
    loadError.value = `Couldn't load the palettes: ${err.message}`
  }
})
onBeforeUnmount(() => { window.removeEventListener('beforeunload', warnUnsaved); seen.disconnect() })
</script>

<style scoped>
.palette-editor {
  --bg: #EFEFED; --panel: #FFFFFF; --fg: #16150F; --muted: #5F5F5D; --line: rgba(22, 21, 15, .18); --accent: #C41E1E;
  position: fixed; inset: 0; z-index: 1000; overflow: auto; background: var(--bg); color: var(--fg);
  font: 14px/1.35 "Switzer", "Helvetica Neue", Helvetica, Arial, sans-serif; padding-bottom: 80px;
}
.palette-editor *, .palette-editor *::before, .palette-editor *::after { box-sizing: border-box; }
.bar { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; gap: 16px; flex-wrap: wrap; padding: 10px 20px; background: rgba(239, 239, 237, .94); border-bottom: 1px solid var(--line); backdrop-filter: blur(6px); }
.bar.bottom { position: fixed; top: auto; bottom: 0; left: 0; right: 0; border-top: 1px solid var(--line); border-bottom: 0; }
h1 { margin: 0; font-size: 18px; }
h2 { margin: 0 0 8px; font-size: 16px; }
h2 small { color: var(--accent); font-weight: 600; font-size: 12px; margin-left: 6px; }
.note { color: var(--muted); }
.error { color: var(--accent); padding: 20px; }
.picked { display: inline-flex; align-items: center; gap: 6px; }
code { font-size: 12px; }

.track { display: grid; grid-template-columns: 1fr 470px; gap: 20px; padding: 18px 20px; border-bottom: 1px solid var(--line); }
.pictures { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; align-items: start; min-width: 0; }
.guide canvas { width: 100%; max-height: 460px; object-fit: contain; object-position: left top; display: block; image-rendering: pixelated; border-radius: 4px; }
.guide canvas.hidden { display: none; }
.pager .note { margin-left: 6px; font-size: 12px; }
.track.changed { background: rgba(196, 30, 30, .04); }
.view img { width: 100%; display: block; cursor: crosshair; border-radius: 4px; }
.view .none { color: var(--muted); }
.pager { display: flex; gap: 4px; margin-top: 6px; }

.surface { display: grid; grid-template-columns: 110px 1fr auto; align-items: center; gap: 10px; padding: 5px 0; border-top: 1px solid rgba(22, 21, 15, .06); }
.surface.unused { opacity: .45; }
.label small { color: var(--muted); }
.key { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 6px; vertical-align: baseline; }
.shades { display: flex; gap: 6px; min-height: 28px; align-items: center; }
.chip { display: inline-block; width: 28px; height: 28px; border-radius: 4px; border: 1px solid var(--line); }
.chip.empty { background-image: linear-gradient(45deg, transparent 45%, var(--line) 45% 55%, transparent 55%) !important; }
.chip.shade { padding: 0; cursor: pointer; position: relative; }
.chip.shade input[type=color] { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.chip.shade .drop { position: absolute; top: -7px; right: -7px; width: 16px; height: 16px; padding: 0; border-radius: 50%; font-size: 12px; line-height: 14px; display: none; }
.chip.shade:hover .drop, .chip.shade .drop:focus-visible { display: block; }
.chip.default { opacity: .5; border-style: dashed; }
.adds { display: flex; gap: 6px; }

button, .add { font: inherit; color: inherit; background: var(--panel); border: 1px solid var(--line); border-radius: 4px; padding: 4px 10px; cursor: pointer; }
button:hover:not(:disabled), .add:hover { border-color: var(--fg); }
button:disabled, .add.off { opacity: .4; cursor: default; }
button.on { background: var(--fg); color: var(--bg); }
button.primary { background: var(--fg); color: var(--bg); }
.add { position: relative; display: inline-flex; align-items: center; }
.add input[type=color] { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
textarea { flex-basis: 100%; height: 120px; font: 12px ui-monospace, monospace; }
</style>
