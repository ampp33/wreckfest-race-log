<template>
  <!-- Replay lab (dev only): eight design concepts for the race replay, switchable over the same race, camera and
       clock. #/replay-lab/<raceId>?look=1..8. The concepts live in utils/replayLab/looks; this page is the shared
       shell: concept, race and theme switchers, the transport, the running order and the event ticker. -->
  <div ref="root" class="replay-lab">
    <div ref="host" class="stage" aria-label="3D replay. Drag to orbit, right-drag to pan, scroll to zoom."></div>

    <header class="bar glass">
      <div class="titles">
        <span class="kicker">Replay lab</span>
        <strong class="track">{{ lab ? lab.race.track : '—' }}</strong>
      </div>
      <nav class="looks" aria-label="Concept">
        <button v-for="(look, index) in LOOKS" :key="look.name" type="button" :class="{ on: index === lookIndex }"
                :title="look.pitch" @click="setLook(index)">
          <b>{{ index + 1 }}</b>{{ look.name }}
        </button>
      </nav>
      <div class="switches">
        <label>Race
          <select :value="route.params.raceId" @change="router.replace({ params: { raceId: $event.target.value }, query: route.query })">
            <option v-for="race in RACES" :key="race.id" :value="race.id">{{ race.label }}</option>
          </select>
        </label>
        <label title="How much hills and dips are exaggerated">Relief
          <select v-model.number="relief">
            <option v-for="times in RELIEF_CHOICES" :key="times" :value="times">{{ times }}×</option>
          </select>
        </label>
        <button type="button" :class="{ on: follow }" title="Keep the focus racer in the middle (F)" @click="follow = !follow">Follow</button>
        <span class="angles" :title="hasAngles ? 'Draw cars with their recorded angle; off, it is guessed from the ground and their movement' : 'This replay has no recorded angles (plugin v4 on)'">
          <button v-for="angle in ANGLES" :key="angle" type="button" :class="{ on: recordedAngles[angle] && angles[angle] }" :disabled="!recordedAngles[angle]" @click="angles[angle] = !angles[angle]">{{ angle }}</button>
        </span>
        <button type="button" title="Whole track in view" @click="stage?.home()">Reset view</button>
        <button type="button" title="Whole track from low down, where hills show most" @click="stage?.home(LOW_VIEW_DEGREES)">Low view</button>
        <button type="button" title="Light / dark (T)" @click="prefsStore.darkMode = !prefsStore.darkMode">{{ prefsStore.darkMode ? 'Light' : 'Dark' }}</button>
      </div>
      <p class="pitch"><b>{{ lookIndex + 1 }} · {{ LOOKS[lookIndex].name }}</b> {{ LOOKS[lookIndex].pitch }}</p>
    </header>

    <p v-if="message" class="message">{{ message }}</p>

    <aside v-if="hud" class="board glass" aria-label="Running order">
      <table>
        <thead><tr><th>P</th><th class="left">Driver</th><th>Gap</th><th>Lap</th><th>km/h</th><th title="Health">HP</th></tr></thead>
        <tbody>
          <tr v-for="row in hud.rows" :key="row.slot" :class="{ focus: row.slot === focusSlot, out: row.out }" @click="focusSlot = row.slot">
            <td><span class="place" :class="{ ai: row.ai }">{{ row.position }}</span></td>
            <td class="left name">{{ row.name }}</td>
            <td>{{ row.gap }}</td>
            <td>{{ row.lap }}</td>
            <td>{{ row.speed }}</td>
            <td><span v-if="row.health != null" class="health" :title="`${Math.round(row.health)}%`"><i :style="{ width: `${row.health}%` }"></i></span></td>
          </tr>
        </tbody>
      </table>
      <p class="key"><span class="place">1</span> human <span class="place ai">1</span> AI · click a driver to focus</p>
    </aside>

    <ol v-if="hud" class="ticker" aria-label="What just happened">
      <li v-for="item in hud.ticker" :key="item.key" :class="{ focus: item.focus }"><time>{{ item.time }}</time>{{ item.text }}</li>
    </ol>

    <footer v-if="hud" class="transport glass">
      <button type="button" class="play" :title="playing ? 'Pause (space)' : 'Play (space)'" @click="togglePlay">{{ playing ? 'Pause' : 'Play' }}</button>
      <span class="clock">{{ fmtT(hud.t) }}<small> / {{ fmtT(lab.end) }}</small></span>
      <div class="scrub">
        <input type="range" min="0" :max="lab.end" step="0.05" :value="hud.t" aria-label="Race time" @input="seek(Number($event.target.value))">
        <div class="marks" aria-hidden="true">
          <i v-for="mark in focusMarks" :key="mark.key" :class="mark.type" :style="{ left: `${mark.at * 100}%` }" :title="mark.title"></i>
        </div>
      </div>
      <label>Speed
        <select v-model.number="rate">
          <option v-for="times in RATE_CHOICES" :key="times" :value="times">{{ times }}×</option>
        </select>
      </label>
    </footer>
  </div>
</template>

<script setup>
import { ref, shallowRef, reactive, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getRace, getTrackRoute, getTrackLand } from '../services/raceService.js'
import { prefsStore } from '../stores/prefsStore.js'
import { buildRace, fromStored, roadFromRoute, terrainFromStored, fmtT, fmtT2, clamp } from '../utils/raceReplay.js'
import { buildLab, carState, gapTo } from '../utils/replayLab/labData.js'
import { createStage } from '../utils/replayLab/labStage.js'
import { LOOKS } from '../utils/replayLab/looks/index.js'

const RACES = [
  { id: '515db9c0-8308-4dab-a943-ce5044d855a6', label: 'Dirt Devil Stadium · 24 cars, resets, damage' },
  { id: '37242883-fdff-4fad-97f1-b42f27984ea9', label: 'Torsdalen Circuit · 22 cars' },
  { id: 'c9a8b459-dd16-49b6-9871-e935aa303602', label: 'Clayridge Circuit · 5 cars, damage' },
]
const RELIEF_CHOICES = [1, 2, 3, 5]
const RATE_CHOICES = [0.25, 0.5, 1, 2, 4, 8]
const HUD_SECONDS = 0.12        // the panels refresh this often; the 3D view every frame
const TICKER_SECONDS = 7        // how long an event stays in the ticker
const TICKER_LINES = 6
const SKIP_SECONDS = 5
const LOW_VIEW_DEGREES = 18     // the Low view button's camera angle above the ground

const route = useRoute(), router = useRouter()
const root = ref(null), host = ref(null)
const lab = shallowRef(null)    // buildLab()'s; shallow: thousands of samples don't need to be reactive
// which angles the replay recorded: v4 has yaw only, v5 on all three
const recordedAngles = computed(() => Object.fromEntries(['pitch', 'roll', 'yaw'].map(angle =>
  [angle, !!lab.value?.racers.some(racer => racer.rows.some(row => row?.[angle] != null))])))
const hasAngles = computed(() => recordedAngles.value.yaw)
const message = ref('')
const playing = ref(true), rate = ref(1), follow = ref(false), relief = ref(2)
const ANGLES = ['pitch', 'roll', 'yaw']
const angles = reactive({ pitch: true, roll: true, yaw: true })   // which recorded angles cars are drawn with
const focusSlot = ref(null)
const hud = shallowRef(null)     // what the panels show: { t, rows, ticker }
const clock = { t: 0 }           // the race clock; not reactive, it moves every frame
const opened = new Map()         // raceId -> { lab, focusSlot }
let stage = null, sinceHud = 0

const lookIndex = computed(() => clamp(Math.round(Number(route.query.look)) || 1, 1, LOOKS.length) - 1)
const setLook = index => router.replace({ params: route.params, query: { ...route.query, look: index + 1 } })
const focusRacer = () => lab.value?.racers.find(racer => racer.slot === focusSlot.value) ?? null

// ---------------------------------------------------------------- loading
// the race row (names, cars, track) plus its replay file and the track's route, as RaceReplayPage's openStored
async function open(id) {
  lab.value = hud.value = null
  message.value = 'Loading replay…'
  try {
    if (!opened.has(id)) {
      const row = await getRace(id)
      if (!row) throw new Error('race not found, or its driver is private')
      if (row.replay?.status !== 'stored') throw new Error('this race has no replay yet')
      const [response, trackRoute, { terrain, palette }] = await Promise.all([fetch(row.replay.storage_url), getTrackRoute(row.track_variation_id), getTrackLand(row.track_variation_id).catch(() => ({}))])
      if (!response.ok) throw new Error(`replay download failed (${response.status})`)
      const race = buildRace({ ...fromStored(await response.json(), row), road: roadFromRoute(trackRoute), terrain: terrainFromStored(terrain), palette })
      if (!race.road) throw new Error("this track's route hasn't been loaded")
      opened.set(id, { lab: buildLab(race, row.lap_count), focusSlot: Number(row.place) - 1 })
    }
    if (route.params.raceId !== id) return   // another race was picked while this one loaded
    clock.t = 0
    playing.value = true
    focusSlot.value = opened.get(id).focusSlot
    lab.value = opened.get(id).lab
    message.value = ''
  } catch (error) {
    message.value = `Couldn't open this replay: ${error.message}`
  }
}
watch(() => route.params.raceId, id => {
  if (id) open(id)
  else router.replace({ params: { raceId: RACES[0].id }, query: route.query })
}, { immediate: true })

// ---------------------------------------------------------------- the stage
// called by the stage once per frame: move the clock, refresh the panels now and then
function nextFrame(seconds) {
  // while another race loads, the stage still shows the last one: hold it still
  if (!lab.value) return { t: clock.t, focus: null, follow: false }
  if (playing.value) {
    clock.t += seconds * rate.value
    if (clock.t >= lab.value.end) { clock.t = lab.value.end; playing.value = false }
  }
  sinceHud += seconds
  if (sinceHud >= HUD_SECONDS) refreshHud()
  return { t: clock.t, focus: focusRacer(), follow: follow.value }
}
// Rebuilt after the DOM has the theme's class (the looks read the page's color tokens) and the panels (the stage
// centers the track in the area they leave free).
async function showLook() {
  if (!lab.value || !stage) return
  refreshHud()
  await nextTick()
  if (lab.value) stage.show({ lab: lab.value, look: LOOKS[lookIndex.value], relief: relief.value, dark: prefsStore.darkMode, angles: { ...angles } })
}
watch([lab, lookIndex, relief, () => prefsStore.darkMode, angles], showLook, { flush: 'post' })

// what the panels cover of the stage, in pixels from each side
function panelInsets() {
  const box = selector => root.value?.querySelector(selector)?.getBoundingClientRect()
  const bar = box('.bar'), board = box('.board'), transport = box('.transport')
  return {
    top: bar?.bottom ?? 0,
    bottom: transport ? window.innerHeight - transport.top : 0,
    right: board?.width ? window.innerWidth - board.left : 0,   // (hidden on a narrow window)
    left: 0,
  }
}

function seek(t) {
  clock.t = clamp(t, 0, lab.value.end)
  refreshHud()
}
function togglePlay() {
  if (!playing.value && clock.t >= lab.value.end) clock.t = 0   // play again from the start
  playing.value = !playing.value
}
function onKey(event) {
  if (!lab.value || event.target.closest('input, select, textarea') || event.metaKey || event.ctrlKey || event.altKey) return
  const number = Number(event.key)
  const actions = {
    ' ': togglePlay,
    ArrowLeft: () => seek(clock.t - SKIP_SECONDS),
    ArrowRight: () => seek(clock.t + SKIP_SECONDS),
    f: () => { follow.value = !follow.value },
    t: () => { prefsStore.darkMode = !prefsStore.darkMode },
  }
  const action = number >= 1 && number <= LOOKS.length ? () => setLook(number - 1) : actions[event.key]
  if (!action) return
  event.preventDefault()
  action()
}
onMounted(() => {
  stage = createStage(host.value, nextFrame, panelInsets)
  showLook()
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  stage?.dispose()
})

// ---------------------------------------------------------------- the panels
function gapText(racer, leader, state, t) {
  if (racer === leader) return state.finished ? 'Finished' : 'Leader'
  const gap = gapTo(lab.value, racer, leader, t)
  if (!gap) return '—'
  if (gap.laps >= 1 && !state.finished) return `+${gap.laps} lap${gap.laps > 1 ? 's' : ''}`
  return `+${gap.seconds.toFixed(1)}`
}
const eventText = event => {
  const name = event.racer.name
  switch (event.type) {
    case 'overtake': return `${name} takes P${event.position} from ${event.passed.map(racer => racer.name).join(', ')}`
    case 'hit': return `${name} takes a hit, −${Math.round(event.loss)}% health`
    case 'reset': return `${name} is reset to the track`
    case 'lap': return `${name} lap ${event.lap}: ${fmtT2(event.seconds)}${event.fastest ? ' · fastest lap' : ''}`
    case 'finish': return `${name} finishes P${event.position}`
    default: return name
  }
}
function refreshHud() {
  sinceHud = 0
  const current = lab.value, t = clock.t
  const running = current.racers.map(racer => ({ racer, state: carState(current, racer, t) })).filter(entry => entry.state)
    .sort((a, b) => a.state.position - b.state.position)
  const leader = running[0]?.racer
  const rows = running.map(({ racer, state }) => ({
    slot: racer.slot, name: racer.name, ai: racer.ai, position: state.position,
    gap: gapText(racer, leader, state, t),
    lap: state.finished ? 'FIN' : current.lapCount ? `${state.lap}/${current.lapCount}` : state.lap,
    speed: Math.round(state.speedKmh),
    health: state.health,
    out: state.health === 0,
  }))
  const ticker = current.events
    .map((event, index) => ({ event, index }))
    .filter(({ event }) => event.t <= t && t - event.t < TICKER_SECONDS)
    .slice(-TICKER_LINES)
    .map(({ event, index }) => ({ key: index, time: fmtT(event.t), text: eventText(event), focus: event.racer.slot === focusSlot.value }))
  hud.value = { t, rows, ticker }
}

// the focus racer's race on the scrub bar: lap ends, hits and resets
const focusMarks = computed(() => {
  const current = lab.value, racer = focusRacer()
  if (!current || !racer) return []
  return current.events
    .map((event, index) => ({ event, index }))
    .filter(({ event }) => event.racer === racer && ['lap', 'hit', 'reset'].includes(event.type))
    .map(({ event, index }) => ({ key: index, type: event.type, at: event.t / current.end, title: `${fmtT(event.t)} ${eventText(event)}` }))
})
</script>

<style scoped>
/* The site's replay tokens (RaceReplayPage's .replay), so every concept is judged in the real palette: red, black,
   white and grays, light by default and the black slab under the site's .dark class. */
.replay-lab {
  color-scheme: light;
  --bg: #EFEFED; --panel: #FFFFFF; --fg: #16150F; --muted: #3B3B39; --faint: #5F5F5D;
  --ink-rgb: 22, 21, 15; --glass-rgb: 239, 239, 237;
  --line: rgba(var(--ink-rgb), .18); --grid: #D9D9D6; --rule: rgba(var(--ink-rgb), .1);
  --accent: #C41E1E; --other: #7A7A76; --road: #3A3833;
  --display: "Hey November", "Switzer", "Helvetica Neue", Helvetica, Arial, sans-serif;
  --body: "Switzer", "Helvetica Neue", Helvetica, Arial, sans-serif;
  position: fixed; inset: 0; z-index: 1000; overflow: hidden; background: var(--bg); color: var(--fg); font: 14px/1.35 var(--body);
}
:global(.dark .replay-lab) {
  color-scheme: dark;
  --bg: #000000; --panel: #0A0A0A; --fg: #F5F4F0; --muted: #B4B2A9; --faint: #93918A;
  --ink-rgb: 245, 244, 240; --glass-rgb: 10, 10, 10;
  --grid: #232321; --accent: #E5332F; --other: #7A7872; --road: #C9C6BC;
}
.replay-lab *, .replay-lab *::before, .replay-lab *::after { box-sizing: border-box; }
.stage { position: absolute; inset: 0; cursor: grab; }
.stage:active { cursor: grabbing; }
.glass { position: absolute; background: rgba(var(--glass-rgb), .86); backdrop-filter: blur(10px); border: 1px solid var(--line); border-radius: 6px; }
.message { position: absolute; inset: 50% 0 auto; text-align: center; color: var(--muted); }

button, select { font: inherit; color: inherit; background: transparent; border: 1px solid var(--line); border-radius: 4px; padding: 4px 9px; cursor: pointer; }
button:hover, select:hover { border-color: var(--fg); }
button.on { background: var(--fg); color: var(--bg); border-color: var(--fg); }
.angles { display: inline-flex; gap: 2px; }
.angles button { text-transform: capitalize; }
button:disabled { opacity: 0.4; cursor: default; }
button:focus-visible, select:focus-visible, input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
select { padding-right: 4px; }
label { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--faint); }
label select { font-size: 13px; letter-spacing: 0; text-transform: none; color: var(--fg); }

.bar { top: 10px; left: 10px; right: 10px; display: grid; grid-template-columns: auto 1fr auto; gap: 8px 18px; align-items: center; padding: 8px 12px; }
.titles { display: flex; flex-direction: column; line-height: 1.15; }
.kicker { font-size: 10px; letter-spacing: .14em; text-transform: uppercase; color: var(--accent); font-weight: 700; }
.track { font: 700 19px/1.1 var(--display); }
.looks { display: flex; flex-wrap: wrap; gap: 4px; }
.looks button { display: inline-flex; gap: 6px; align-items: baseline; font-weight: 600; font-size: 13px; }
.looks button b { font-weight: 700; color: var(--faint); font-variant-numeric: tabular-nums; }
.looks button.on b { color: var(--bg); }
.switches { display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; justify-content: flex-end; }
.switches select { max-width: 210px; }
.pitch { grid-column: 1 / -1; margin: 0; padding-top: 6px; border-top: 1px solid var(--rule); color: var(--muted); font-size: 13.5px; }
.pitch b { color: var(--fg); margin-right: 6px; }

.board { top: 118px; right: 10px; bottom: 78px; width: 372px; overflow: auto; padding: 4px 0 6px; }
.board table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.board th { position: sticky; top: 0; font-size: 10px; letter-spacing: .1em; text-transform: uppercase; color: var(--faint); font-weight: 600; padding: 5px 6px; text-align: right; background: rgba(var(--glass-rgb), .95); }
.board td { padding: 3px 6px; text-align: right; white-space: nowrap; border-top: 1px solid var(--rule); }
.board .left { text-align: left; }
.board .name { max-width: 128px; overflow: hidden; text-overflow: ellipsis; font-weight: 600; }
.board tbody tr { cursor: pointer; }
.board tbody tr:hover { background: rgba(var(--ink-rgb), .06); }
.board tr.focus { box-shadow: inset 3px 0 0 var(--accent); }
.board tr.focus .name { color: var(--accent); }
.board tr.out { color: var(--faint); }
/* the same marks as the badges over the cars: solid for a human, hollow for AI, red for the focus racer */
.place { display: inline-grid; place-items: center; min-width: 21px; height: 21px; border-radius: 50%; background: var(--fg); color: var(--bg); border: 1.5px solid var(--fg); font-weight: 700; font-size: 11.5px; }
.place.ai { background: transparent; color: var(--fg); }
.board tr.focus .place { background: var(--accent); border-color: var(--accent); color: #FFFFFF; }
.health { display: inline-block; width: 34px; height: 5px; background: rgba(var(--ink-rgb), .16); border-radius: 3px; overflow: hidden; vertical-align: middle; }
.health i { display: block; height: 100%; background: var(--fg); }
.key { margin: 8px 10px 2px; font-size: 11.5px; color: var(--faint); display: flex; gap: 6px; align-items: center; }
.key .place { min-width: 16px; height: 16px; font-size: 9px; }

.ticker { position: absolute; left: 14px; bottom: 80px; margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 3px; pointer-events: none; max-width: min(520px, 50vw); }
.ticker li { font-size: 13px; color: var(--muted); background: rgba(var(--glass-rgb), .8); padding: 2px 8px; border-radius: 3px; width: fit-content; }
.ticker li.focus { color: var(--fg); font-weight: 600; box-shadow: inset 3px 0 0 var(--accent); }
.ticker time { color: var(--faint); margin-right: 8px; font-variant-numeric: tabular-nums; }

.transport { left: 10px; right: 10px; bottom: 10px; display: flex; align-items: center; gap: 14px; padding: 10px 14px; }
.play { min-width: 68px; font-weight: 700; }
.clock { font: 700 20px/1 var(--body); font-variant-numeric: tabular-nums; min-width: 9ch; }
.clock small { font: 500 12px var(--body); color: var(--faint); }
.scrub { position: relative; flex: 1; }
.scrub input { width: 100%; accent-color: var(--accent); display: block; margin: 0; }
.marks { position: relative; height: 8px; margin: 3px 8px 0; }
.marks i { position: absolute; top: 0; width: 2px; height: 8px; margin-left: -1px; background: var(--fg); pointer-events: auto; }
.marks i.hit { background: var(--accent); height: 5px; }
.marks i.reset { width: 6px; height: 6px; margin-left: -3px; border-radius: 50%; background: transparent; border: 1.5px solid var(--fg); }

@media (max-width: 900px) {
  .bar { grid-template-columns: 1fr; }
  .switches { justify-content: flex-start; }
  .board { display: none; }
}
</style>
