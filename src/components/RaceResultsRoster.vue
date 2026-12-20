<template>
  <div v-if="rows.length" class="overflow-x-auto">
    <table class="w-full text-sm border-collapse">
      <thead>
        <tr class="ov text-brand-muted dark:text-brand-muted-dark border-b border-brand-border dark:border-brand-border-dark">
          <th class="py-2 pr-3 text-left font-medium">Pos</th>
          <th class="py-2 pr-3 text-left font-medium">Name</th>
          <th class="py-2 pr-3 text-left font-medium">Car</th>
          <th class="py-2 pr-3 text-left font-medium">Class</th>
          <th v-if="hasTuning" class="py-2 pr-3 text-left font-medium">Tuning</th>
          <th v-if="hasAssists" class="py-2 pr-3 text-left font-medium">Assists</th>
          <th v-if="hasParts" class="w-px py-2 pr-3 text-left font-medium whitespace-nowrap">Parts</th>
          <th class="py-2 pr-3 text-right font-medium">Best lap</th>
          <th class="py-2 pr-3 text-right font-medium">Total</th>
          <th class="py-2 pr-3 text-right font-medium">Laps</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="(row, i) in rows"
          :key="i"
          class="border-t border-brand-border dark:border-brand-border-dark"
        >
          <td class="py-1.5 pr-3 tabular font-semibold text-brand-text dark:text-brand-text-dark">{{ row.position ?? '—' }}</td>
          <td class="py-1.5 pr-3 text-brand-text dark:text-brand-text-dark truncate max-w-[16ch]"><span v-if="row.ai" class="font-bold text-green-600" title="AI driver">*</span>{{ row.name || '—' }}</td>
          <td class="py-1.5 pr-3 text-brand-muted dark:text-brand-muted-dark truncate max-w-[16ch]">{{ row.car || '—' }}</td>
          <td class="py-1.5 pr-3 whitespace-nowrap">
            <template v-if="row.class">
              <span class="font-extrabold" :style="{ color: classColor(row.class) }">{{ classLetter(row.class) }}</span>
              <span class="ml-1 tabular text-brand-muted dark:text-brand-muted-dark">{{ classRest(row.class) }}</span>
            </template>
            <span v-else class="text-brand-muted dark:text-brand-muted-dark">—</span>
          </td>
          <td v-if="hasTuning" class="py-1.5 pr-3 tabular text-brand-muted dark:text-brand-muted-dark">{{ formatTuning(row.tuning) }}</td>
          <td v-if="hasAssists" class="py-1.5 pr-3 tabular whitespace-nowrap text-brand-muted dark:text-brand-muted-dark">{{ formatAssists(row.assists) }}</td>
          <td v-if="hasParts" class="w-px py-1.5 pr-3 whitespace-nowrap"><PartsBadge :parts="row.parts" /></td>
          <td
            class="py-1.5 pr-3 text-right tabular"
            :class="isFastestLap(row) ? 'text-brand-accent dark:text-brand-accent-dark font-semibold' : 'text-brand-text dark:text-brand-text-dark'"
          >{{ formatTime(row.best_lap_ms) }}</td>
          <td class="py-1.5 pr-3 text-right tabular text-brand-muted dark:text-brand-muted-dark">{{ formatTime(row.total_time_ms) }}</td>
          <td class="py-1.5 pr-3 text-right tabular whitespace-nowrap" :class="row.quit ? 'text-black' : row.dnf ? 'text-brand-accent dark:text-brand-accent-dark' : 'text-brand-muted dark:text-brand-muted-dark'">
            <template v-if="row.quit || row.dnf">
              <span :class="row.quit ? 'font-bold' : 'font-semibold'">{{ row.quit ? 'QUIT' : 'DNF' }}</span><template v-if="row.laps_completed != null"> - {{ row.laps_completed }}</template>
            </template>
            <template v-else>{{ row.laps_completed ?? '—' }}</template>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script>
import { formatMsToTime } from '../utils/timeFormat.js'
import { classLetterColor } from '../utils/piInfo.js'
import { formatAssists } from '../utils/assistsFormat.js'
import PartsBadge from './PartsBadge.vue'
import { rosterOrder } from '../utils/rosterOrder.js'

export default {
  name: 'RaceResultsRoster',
  components: { PartsBadge },
  props: {
    // JSON array stored on the race, see README / docs/external-api.md for
    // the entry shape (position, name, car, class, best_lap_ms,
    // total_time_ms, dnf, laps_completed, and optionally tuning, assists and parts).
    roster: { type: Array, default: () => [] },
    // The race's laps: who did them all finished, the rest are DNF.
    lapCount: { type: Number, default: null }
  },
  computed: {
    rows() {
      return rosterOrder(this.roster, this.lapCount)
    },
    hasTuning() {
      return this.rows.some(r => r && 'tuning' in r)
    },
    hasAssists() {
      return this.rows.some(r => r && 'assists' in r)
    },
    hasParts() {
      return this.rows.some(r => r && 'parts' in r)
    },
    fastestLapMs() {
      const times = this.rows
        .map(r => r.best_lap_ms)
        .filter(ms => ms != null && ms > 0)
      return times.length ? Math.min(...times) : null
    }
  },
  methods: {
    formatAssists,
    isFastestLap(row) {
      return row.best_lap_ms != null
        && row.best_lap_ms > 0
        && row.best_lap_ms === this.fastestLapMs
    },
    // `tuning` is { suspension, gear_ratio, differential, brake_balance },
    // shown concatenated in that order, e.g. "5342".
    formatTuning(t) {
      if (!t) return '—'
      const parts = [t.suspension, t.gear_ratio, t.differential, t.brake_balance]
      return parts.some(v => v == null) ? '—' : parts.join('')
    },
    formatTime(ms) {
      if (ms == null || ms === 0) return '—'
      return formatMsToTime(ms)
    },
    // `class` is a string like "A 450" — the leading letter is colored the
    // same as the class letter elsewhere in the app, the rest (rating) is not.
    classLetter(cls) {
      return String(cls).trim().split(/\s+/)[0]
    },
    classRest(cls) {
      return String(cls).trim().split(/\s+/).slice(1).join(' ')
    },
    classColor(cls) {
      return classLetterColor(this.classLetter(cls))
    }
  }
}
</script>
