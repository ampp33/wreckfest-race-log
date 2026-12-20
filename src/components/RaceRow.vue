<template>
  <!-- Card layout (mobile) -->
  <div v-if="layout === 'card'" class="py-3 border-b border-brand-border dark:border-brand-border-dark last:border-b-0">
    <div class="flex items-start gap-2">
      <div class="min-w-0 flex-1">
        <router-link
          v-if="isColVisible('driver')"
          :to="driverPath"
          class="ov text-brand-accent dark:text-brand-accent-dark hover:underline"
        >{{ race.driverName }}</router-link>
        <div v-if="isColVisible('vehicle')" class="font-bold text-brand-text dark:text-brand-text-dark truncate">{{ vehicleName }}</div>
        <div v-if="isColVisible('when')" class="text-xs text-brand-muted dark:text-brand-muted-dark inline-flex items-center gap-1">
          {{ formattedDate }}
          <span
            v-if="race.source === 'api'"
            class="w-3 h-3 shrink-0 text-brand-accent dark:text-brand-accent-dark"
            :title="apiSourceTitle"
            v-html="apiIcon"
          ></span>
          <OnlineRaceIcon v-if="race.server_name" :server-name="race.server_name" />
        </div>

        <!-- Same fields, in the same order, as the desktop table columns —
             each gated by the same column-visibility picker so a card shows
             only what the table would, instead of always showing everything. -->
        <!-- min-content, not Tailwind's minmax(0,1fr): the parts squares can't wrap, so their column has to grow to fit them -->
        <div class="grid grid-cols-[repeat(3,minmax(min-content,1fr))] gap-x-3 gap-y-3 mt-3 text-sm">
          <div v-if="isColVisible('pi')">
            <div class="ov text-brand-accent dark:text-brand-accent-dark">Class (PI)</div>
            <div><PerformanceIndexBadge :value="race.performance_index" /></div>
          </div>
          <div v-if="isColVisible('weight')">
            <div class="ov text-brand-accent dark:text-brand-accent-dark">Weight</div>
            <div class="tabular text-brand-secondary dark:text-brand-secondary-dark">{{ race.vehicle_weight_kg != null ? race.vehicle_weight_kg + ' kg' : '—' }}</div>
          </div>
          <div v-if="isColVisible('tune')">
            <div class="ov text-brand-accent dark:text-brand-accent-dark">Tune</div>
            <div class="text-brand-secondary dark:text-brand-secondary-dark">{{ race.tuning ?? '—' }}</div>
          </div>
          <div v-if="isColVisible('assists')">
            <div class="ov text-brand-accent dark:text-brand-accent-dark">Assists</div>
            <div class="text-brand-secondary dark:text-brand-secondary-dark">{{ formatAssists(race.assists) }}</div>
          </div>
          <div v-if="isColVisible('parts')">
            <div class="ov text-brand-accent dark:text-brand-accent-dark">Parts</div>
            <div><PartsBadge :parts="race.parts" /></div>
          </div>
          <div v-if="isColVisible('place')">
            <div class="ov text-brand-accent dark:text-brand-accent-dark">Place</div>
            <div>{{ race.place || '—' }}</div>
          </div>
          <div v-if="isColVisible('laps')">
            <div class="ov text-brand-accent dark:text-brand-accent-dark">Laps</div>
            <div>{{ lapCount }}</div>
          </div>
          <div v-if="isColVisible('lap')">
            <div class="ov text-brand-accent dark:text-brand-accent-dark">Lap time</div>
            <div
              class="tabular"
              :class="isPersonalBest ? 'text-brand-accent dark:text-brand-accent-dark' : 'text-brand-text dark:text-brand-text-dark'"
            >{{ formatLap }}</div>
          </div>
          <div v-if="isColVisible('gap')">
            <div class="ov text-brand-accent dark:text-brand-accent-dark">Δ goal</div>
            <div class="tabular" :class="deltaColor">{{ deltaLabel || '—' }}</div>
          </div>
          <div v-if="isColVisible('total')">
            <div class="ov text-brand-accent dark:text-brand-accent-dark">Total time</div>
            <div class="tabular text-brand-muted dark:text-brand-muted-dark">{{ formatTotal }}</div>
          </div>
        </div>
      </div>

      <RaceRowActions
        grid
        :to="`/race/${race.id}`"
        :replay-to="race.replay?.status === 'stored' ? `/replay/${race.id}` : null"
        :show-expand="!!(race.notes || race.server_name || hasLapTimes || hasRoster)"
        :expanded="expanded"
        @toggle-expand="toggleExpanded"
        :editable="!readOnly || isAdmin"
        :foreign="readOnly"
        @edit="editing = true"
        @delete="onDelete"
      >
        <FavoriteStar v-if="favoritable" :race-id="race.id" />
      </RaceRowActions>
    </div>

    <div v-if="expanded && !editing" class="mt-3 px-3 py-3 bg-brand-surface dark:bg-brand-surface-dark">
      <RaceExpandedDetails
        :notes="race.notes || ''"
        :notes-fallback="readOnly ? '' : 'No notes'"
        card-labels
        divider
        :lap-times="lapTimes"
        :roster="roster"
        :lap-count="race.lap_count"
        :server-name="race.server_name || ''"
      />
    </div>

    <RaceForm
      v-if="editing"
      :notes-only="notesOnly"
      class="mt-3"
      :vehicles="vehicles"
      :defaults="editDefaults"
      :saving="saving"
      :autofocus="false"
      @submit="onSave"
      @cancel="editing = false"
    />
  </div>

  <!-- Table row layout (desktop) -->
  <tr
    v-else
    class="border-t border-brand-border dark:border-brand-border-dark hover:bg-brand-surface dark:hover:bg-brand-surface-dark"
  >
    <td v-if="favoritable" class="w-px py-2 pl-0 pr-2">
      <FavoriteStar compact :race-id="race.id" />
    </td>
    <td v-if="isColVisible('when')" class="py-2 pl-0 pr-3 whitespace-nowrap tabular text-xs text-brand-muted dark:text-brand-muted-dark">
      <span class="inline-flex items-center gap-1">
        {{ formattedDate }}
        <span
          v-if="race.source === 'api'"
          class="w-3 h-3 shrink-0 text-brand-accent dark:text-brand-accent-dark"
          :title="apiSourceTitle"
          v-html="apiIcon"
        ></span>
        <OnlineRaceIcon v-if="race.server_name" :server-name="race.server_name" />
      </span>
    </td>
    <td v-if="isColVisible('driver')" class="py-2 pr-3 whitespace-nowrap">
      <router-link
        :to="driverPath"
        class="text-brand-secondary dark:text-brand-secondary-dark hover:text-brand-accent dark:hover:text-brand-accent-dark"
      >{{ race.driverName }}</router-link>
    </td>
    <td v-if="isColVisible('vehicle')" class="py-2 pr-3 text-brand-secondary dark:text-brand-secondary-dark">{{ vehicleName }}</td>
    <td v-if="isColVisible('pi')" class="py-2 pr-3 whitespace-nowrap">
      <PerformanceIndexBadge :value="race.performance_index" />
    </td>
    <td v-if="isColVisible('weight')" class="py-2 pr-3 text-right tabular text-brand-secondary dark:text-brand-secondary-dark">{{ race.vehicle_weight_kg != null ? race.vehicle_weight_kg + ' kg' : '—' }}</td>
    <td v-if="isColVisible('tune')" class="py-2 pr-3 text-center text-brand-secondary dark:text-brand-secondary-dark">{{ race.tuning ?? '—' }}</td>
    <td v-if="isColVisible('assists')" class="py-2 pr-3 text-center text-brand-secondary dark:text-brand-secondary-dark">{{ formatAssists(race.assists) }}</td>
    <td v-if="isColVisible('parts')" class="w-px py-2 pr-3 text-center whitespace-nowrap">
      <PartsBadge :parts="race.parts" />
    </td>
    <td v-if="isColVisible('place')" class="py-2 pr-3 text-center tabular">{{ race.place || '—' }}</td>
    <td v-if="isColVisible('laps')" class="py-2 pr-3 text-center tabular text-brand-secondary dark:text-brand-secondary-dark">{{ lapCount }}</td>
    <td
      v-if="isColVisible('lap')"
      class="py-2 pr-3 tabular"
      :class="isPersonalBest ? 'text-brand-accent dark:text-brand-accent-dark' : 'text-brand-text dark:text-brand-text-dark'"
    >{{ formatLap }}</td>
    <td v-if="isColVisible('gap')" class="py-2 pr-3 tabular" :class="deltaColor">{{ deltaLabel }}</td>
    <td v-if="isColVisible('total')" class="py-2 pr-3 tabular text-brand-muted dark:text-brand-muted-dark">{{ formatTotal }}</td>
    <td class="py-2 pr-3 text-right whitespace-nowrap">
      <RaceRowActions
        :to="`/race/${race.id}`"
        :replay-to="race.replay?.status === 'stored' ? `/replay/${race.id}` : null"
        :show-expand="!!(race.notes || race.server_name || hasLapTimes || hasRoster)"
        :expanded="expanded"
        @toggle-expand="toggleExpanded"
        :editable="!readOnly || isAdmin"
        :foreign="readOnly"
        @edit="editing = true"
        @delete="onDelete"
      />
    </td>
  </tr>

  <tr v-if="layout === 'table' && editing">
    <td :colspan="rowColspan" class="p-5 bg-brand-surface dark:bg-brand-surface-dark">
      <RaceForm
        :notes-only="notesOnly"
        :vehicles="vehicles"
        :defaults="editDefaults"
        :saving="saving"
        :autofocus="false"
        @submit="onSave"
        @cancel="editing = false"
      />
    </td>
  </tr>

  <tr v-if="layout === 'table' && !editing && expanded">
    <td :colspan="rowColspan" class="p-3 bg-brand-surface dark:bg-brand-surface-dark">
      <RaceExpandedDetails
        :notes="race.notes || ''"
        :notes-fallback="readOnly ? '' : 'No notes'"
        accent
        divider
        :lap-times="lapTimes"
        :roster="roster"
        :lap-count="race.lap_count"
        :server-name="race.server_name || ''"
      />
    </td>
  </tr>

  <ConfirmDialog
    :open="confirmingDelete"
    title="Delete this race?"
    message="This can't be undone."
    confirm-label="Delete"
    @confirm="onConfirmDelete"
    @cancel="confirmingDelete = false"
  />
</template>

<script>
import RaceForm from './RaceForm.vue'
import ConfirmDialog from './ConfirmDialog.vue'
import PerformanceIndexBadge from './PerformanceIndexBadge.vue'
import RaceRowActions from './RaceRowActions.vue'
import RaceExpandedDetails from './RaceExpandedDetails.vue'
import OnlineRaceIcon from './OnlineRaceIcon.vue'
import PartsBadge from './PartsBadge.vue'
import FavoriteStar from './FavoriteStar.vue'
import { formatMsToTime, formatDelta } from '../utils/timeFormat.js'
import { formatAssists } from '../utils/assistsFormat.js'
import apiIcon from '../assets/icons/api.svg?raw'
import { getRaceDetails } from '../services/raceService.js'
import { pushToast } from '../stores/toastStore.js'
import { authStore } from '../stores/authStore.js'

function toLocalIsoMinute(isoString) {
  const d = new Date(isoString)
  const tzOffset = d.getTimezoneOffset() * 60_000
  return new Date(d.getTime() - tzOffset).toISOString().slice(0, 16)
}

export default {
  name: 'RaceRow',
  components: { RaceForm, ConfirmDialog, PerformanceIndexBadge, RaceRowActions, RaceExpandedDetails, OnlineRaceIcon, PartsBadge, FavoriteStar },
  props: {
    race: { type: Object, required: true },
    vehicles: { type: Array, required: true },
    goalLapTimeMs: { type: Number, default: null },
    personalBestMs: { type: Number, default: null },
    layout: { type: String, default: 'table' },
    // The set of toggleable column keys currently visible, per
    // TrackDetailPage's column-visibility picker — used by both the table
    // and card layouts. 'actions' isn't included since it's always shown.
    visibleColumns: { type: Array, required: true },
    // Someone else's race: no notes (they're private), and no edit/delete
    // unless you're an admin (then shown in red).
    readOnly: { type: Boolean, default: false },
    // Community track page: where a driver's name links, under their prefix —
    // e.g. '/track/<t>/<v>' to open that driver's page for this variation.
    // Only used when the 'driver' column is visible.
    driverPathSuffix: { type: String, default: '/races' },
    // Signed in: shows the favorite star, in its own always-on first column
    // (and just above the expand button on cards).
    favoritable: { type: Boolean, default: false }
  },
  emits: ['update', 'delete'],
  data() {
    return {
      editing: false,
      saving: false,
      expanded: false,
      // Splits + roster fetched on first expand, for a race loaded `light`.
      details: null,
      confirmingDelete: false,
      apiIcon
    }
  },
  computed: {
    // Admins can edit/delete anyone's race (RLS allows it too).
    isAdmin() {
      return authStore.isAdmin
    },
    driverPath() {
      return `/${this.race.user_id}${this.driverPathSuffix}`
    },
    rowColspan() {
      // +1 for the always-shown Actions column, +1 more for the favorite star's
      return this.visibleColumns.length + 1 + (this.favoritable ? 1 : 0)
    },
    apiSourceTitle() {
      return this.race.api_key?.name
        ? `Logged via API — key: ${this.race.api_key.name}`
        : 'Logged via API'
    },
    vehicleName() {
      const v = this.vehicles.find(x => x.id === this.race.vehicle_id)
      return v ? v.name : '—'
    },
    formattedDate() {
      const d = new Date(this.race.datetime)
      return d.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    },
    // A race loaded `light` (see LIST_SELECT in raceService.js) has no splits
    // or roster until expanded; the first-entry probes stand in till then.
    isLight() {
      return !('results_roster' in this.race) && !this.details
    },
    lapTimes() {
      return 'lap_times_ms' in this.race ? this.race.lap_times_ms : this.details?.lap_times_ms
    },
    roster() {
      return 'results_roster' in this.race ? this.race.results_roster : this.details?.results_roster
    },
    hasLapTimes() {
      if (this.isLight) return this.race.first_lap_ms != null
      return Array.isArray(this.lapTimes) && this.lapTimes.some(ms => ms != null)
    },
    hasRoster() {
      if (this.isLight) return this.race.first_roster_entry != null
      return Array.isArray(this.roster) && this.roster.length > 0
    },
    lapCount() {
      if (this.race.lap_count != null) return this.race.lap_count
      // Older races may only carry the splits array.
      if (Array.isArray(this.lapTimes)) return this.lapTimes.length
      return '—'
    },
    isPersonalBest() {
      return this.race.lap_time_ms != null
        && this.personalBestMs != null
        && this.race.lap_time_ms === this.personalBestMs
    },
    // 0 means no time was recorded (e.g. a DNF), same as null
    formatLap() {
      if (!this.race.lap_time_ms) return '—'
      return this.isPersonalBest ? `★ ${formatMsToTime(this.race.lap_time_ms)}` : formatMsToTime(this.race.lap_time_ms)
    },
    formatTotal() {
      return this.race.total_time_ms
        ? formatMsToTime(this.race.total_time_ms)
        : '—'
    },
    deltaLabel() {
      if (!this.race.lap_time_ms || this.goalLapTimeMs == null) return ''
      return formatDelta(this.race.lap_time_ms - this.goalLapTimeMs)
    },
    deltaColor() {
      if (!this.deltaLabel) return ''
      const diff = this.race.lap_time_ms - this.goalLapTimeMs
      if (diff < 0) return 'text-brand-good dark:text-brand-good-dark'
      if (diff > 0) return 'text-brand-accent dark:text-brand-accent-dark'
      return 'text-brand-muted dark:text-brand-muted-dark'
    },
    notesOnly() {
      return this.race.source === 'api'
    },
    editDefaults() {
      return {
        datetime: toLocalIsoMinute(this.race.datetime),
        vehicleId: this.race.vehicle_id,
        tuning: this.race.tuning,
        place: this.race.place || '',
        lapTimeMs: this.race.lap_time_ms,
        totalTimeMs: this.race.total_time_ms,
        performanceIndex: this.race.performance_index != null ? String(this.race.performance_index) : '0',
        notes: this.race.notes || ''
      }
    }
  },
  methods: {
    isColVisible(key) {
      return this.visibleColumns.includes(key)
    },
    async onSave(payload) {
      this.saving = true
      try {
        await this.$emit('update', { id: this.race.id, patch: payload })
        this.editing = false
      } finally {
        this.saving = false
      }
    },
    onDelete() {
      this.confirmingDelete = true
    },
    onConfirmDelete() {
      this.confirmingDelete = false
      this.$emit('delete', this.race.id)
    },
    async toggleExpanded() {
      this.expanded = !this.expanded
      if (!this.expanded || !this.isLight) return
      try {
        this.details = await getRaceDetails(this.race.id)
      } catch (err) {
        pushToast(err.message || 'Failed to load race details', 'error')
      }
    },
    formatAssists
  }
}
</script>
