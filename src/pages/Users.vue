<template>
  <div class="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
    <h1 class="font-heading font-normal tracking-normal leading-none text-display-lg text-brand-accent dark:text-brand-accent-dark mb-1">
      <em class="signal">Users</em>
    </h1>
    <p class="font-body text-[15px] leading-relaxed text-brand-secondary dark:text-brand-secondary-dark mb-6">Manage registered users' access and standing, ranked by activity.</p>

    <p v-if="loading" class="font-body text-[15px] text-brand-muted dark:text-brand-muted-dark">Loading…</p>

    <p v-else-if="error" class="text-sm text-red-500">{{ error }}</p>

    <div v-else class="space-y-6">
      <div class="flex flex-wrap gap-4">
        <div class="bg-brand-surface dark:bg-brand-surface-dark rounded border border-brand-border dark:border-brand-border-dark p-4 inline-block">
          <div class="font-body font-medium uppercase tracking-widest text-[11px] text-brand-muted dark:text-brand-muted-dark">Registered users</div>
          <div class="mt-1 font-display font-black tracking-tight text-3xl text-brand-text dark:text-brand-text-dark">{{ users.length }}</div>
        </div>

        <div class="bg-brand-surface dark:bg-brand-surface-dark rounded border border-brand-border dark:border-brand-border-dark p-4 inline-block" title="Raced in the last 60 days">
          <div class="font-body font-medium uppercase tracking-widest text-[11px] text-brand-muted dark:text-brand-muted-dark">Active users</div>
          <div class="mt-1 font-display font-black tracking-tight text-3xl text-brand-text dark:text-brand-text-dark">{{ activeUserCount }}</div>
        </div>

        <div class="bg-brand-surface dark:bg-brand-surface-dark rounded border border-brand-border dark:border-brand-border-dark p-4 inline-block">
          <div class="font-body font-medium uppercase tracking-widest text-[11px] text-brand-muted dark:text-brand-muted-dark">Total races logged</div>
          <div class="mt-1 font-display font-black tracking-tight text-3xl text-brand-text dark:text-brand-text-dark">{{ totalRaces }}</div>
        </div>
      </div>

      <!-- User growth chart -->
      <div class="bg-brand-surface dark:bg-brand-surface-dark rounded border border-brand-border dark:border-brand-border-dark p-4">
        <div class="flex items-center justify-between gap-2 flex-wrap mb-3">
          <h2 class="font-heading font-normal tracking-normal leading-none text-display-sm text-brand-accent dark:text-brand-accent-dark">
            User <em class="signal">growth</em>
          </h2>
          <ChartRangePicker v-model="usersRange" />
        </div>
        <div class="relative h-56">
          <canvas ref="growthCanvas"></canvas>
        </div>
      </div>

      <!-- Races logged chart -->
      <div class="bg-brand-surface dark:bg-brand-surface-dark rounded border border-brand-border dark:border-brand-border-dark p-4">
        <div class="flex items-center justify-between gap-2 flex-wrap mb-3">
          <h2 class="font-heading font-normal tracking-normal leading-none text-display-sm text-brand-accent dark:text-brand-accent-dark">
            Races <em class="signal">logged</em>
          </h2>
          <ChartRangePicker v-model="racesRange" />
        </div>
        <div class="relative h-56">
          <canvas ref="racesCanvas"></canvas>
        </div>
      </div>

      <!-- Users table -->
      <div class="bg-brand-surface dark:bg-brand-surface-dark rounded border border-brand-border dark:border-brand-border-dark">
        <p v-if="!users.length" class="p-4 font-body text-[15px] text-brand-muted dark:text-brand-muted-dark">No users found.</p>

        <template v-else>
          <!-- Card layout (mobile) -->
          <div class="sm:hidden divide-y divide-brand-border dark:divide-brand-border-dark">
            <div
              v-for="user in sortedUsers"
              :key="user.id"
              class="p-3"
              :class="{ 'opacity-60': user.banned }"
            >
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="truncate font-medium">
                    {{ user.display_name || user.email }}
                    <span v-if="user.id === currentUserId" class="ml-1 text-xs font-normal text-brand-muted dark:text-brand-muted-dark">(you)</span>
                  </div>
                  <div v-if="user.display_name" class="truncate text-xs text-brand-muted dark:text-brand-muted-dark">{{ user.email }}</div>
                  <div class="text-xs text-brand-muted dark:text-brand-muted-dark mt-0.5">Joined {{ formatDateTime(user.created_at) }}</div>
                  <div class="text-xs text-brand-muted dark:text-brand-muted-dark mt-0.5">Last race {{ formatDateTime(user.last_race_at) }}</div>
                </div>
                <div class="flex flex-col items-end gap-1 shrink-0">
                  <span
                    class="px-2 py-0.5 rounded text-xs font-medium"
                    :class="user.role === 'admin'
                      ? 'bg-brand-accent/10 text-brand-accent'
                      : 'bg-brand-bg dark:bg-brand-bg-dark text-brand-secondary dark:text-brand-secondary-dark'"
                  >
                    {{ user.role }}
                  </span>
                  <span v-if="user.banned" class="px-2 py-0.5 rounded text-xs font-medium bg-red-500/10 text-red-500">
                    Banned
                  </span>
                </div>
              </div>
              <div class="flex items-center justify-between mt-2">
                <div class="flex gap-4 text-xs text-brand-secondary dark:text-brand-secondary-dark">
                  <span>{{ user.race_count }} races</span>
                  <span>{{ user.goal_count }} goals</span>
                  <span>{{ user.annotation_count }} annotations</span>
                </div>
                <div class="text-right shrink-0">
                  <div class="font-semibold tabular-nums text-sm">{{ user.total_activity }}</div>
                  <div class="text-[10px] uppercase tracking-widest text-brand-muted dark:text-brand-muted-dark">Total</div>
                </div>
              </div>
              <div v-if="user.id !== currentUserId" class="mt-1 flex items-center gap-1">
                <button
                  type="button"
                  class="min-h-[44px] min-w-[44px] flex items-center justify-center text-brand-muted dark:text-brand-muted-dark hover:text-brand-accent dark:hover:text-brand-accent-dark"
                  title="Edit name or role"
                  @click="openDialog(user)"
                >
                  <span class="w-4 h-4 inline-block" v-html="editIcon"></span>
                </button>

                <button
                  v-if="user.banned"
                  type="button"
                  class="min-h-[44px] min-w-[44px] flex items-center justify-center text-brand-muted dark:text-brand-muted-dark hover:text-brand-accent dark:hover:text-brand-accent-dark disabled:opacity-50"
                  title="Unban user"
                  :disabled="banningId === user.id"
                  @click="unban(user)"
                >
                  <span class="w-4 h-4 inline-block" v-html="checkIcon"></span>
                </button>
                <template v-else-if="confirmBanId === user.id">
                  <span class="text-xs text-brand-muted dark:text-brand-muted-dark">Sure?</span>
                  <button
                    type="button"
                    class="min-h-[44px] min-w-[44px] flex items-center justify-center text-red-500 hover:opacity-75"
                    title="Confirm ban"
                    @click="confirmBan(user)"
                  >
                    <span class="w-4 h-4 inline-block" v-html="checkIcon"></span>
                  </button>
                  <button
                    type="button"
                    class="min-h-[44px] min-w-[44px] flex items-center justify-center text-brand-muted dark:text-brand-muted-dark hover:text-brand-text dark:hover:text-brand-text-dark"
                    title="Cancel"
                    @click="confirmBanId = null"
                  >
                    <span class="w-4 h-4 inline-block" v-html="closeIcon"></span>
                  </button>
                </template>
                <button
                  v-else
                  type="button"
                  class="min-h-[44px] min-w-[44px] flex items-center justify-center text-brand-muted dark:text-brand-muted-dark hover:text-red-500"
                  title="Ban user"
                  @click="confirmBanId = user.id"
                >
                  <span class="w-4 h-4 inline-block" v-html="banIcon"></span>
                </button>
              </div>
            </div>
          </div>

          <!-- Table layout (desktop) -->
          <div class="hidden sm:block overflow-x-auto">
            <table class="min-w-full text-sm">
              <thead>
                <tr class="text-left font-body font-medium uppercase tracking-widest text-[11px] text-brand-muted dark:text-brand-muted-dark border-b border-brand-border dark:border-brand-border-dark">
                  <th
                    v-for="col in sortColumns"
                    :key="col.key"
                    class="px-4 py-2 font-medium"
                    :class="{ 'text-right': col.numeric }"
                    :aria-sort="sort.directionFor(col.key) === 'asc' ? 'ascending' : sort.directionFor(col.key) === 'desc' ? 'descending' : 'none'"
                  >
                    <button
                      type="button"
                      class="group inline-flex items-center gap-1 uppercase tracking-widest hover:text-brand-text dark:hover:text-brand-text-dark"
                      :class="{ 'justify-end w-full': col.numeric }"
                      :title="sort.titleFor(col.key, col.label)"
                      :aria-label="sort.titleFor(col.key, col.label)"
                      @click="sort.toggle(col.key)"
                    >
                      {{ col.label }}
                      <SortCaret :direction="sort.directionFor(col.key)" />
                    </button>
                  </th>
                  <th class="px-4 py-2 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-brand-border dark:divide-brand-border-dark">
                <tr
                  v-for="user in sortedUsers"
                  :key="user.id"
                  class="hover:bg-brand-bg dark:hover:bg-brand-bg-dark/30"
                  :class="{ 'opacity-60': user.banned }"
                >
                  <td class="px-4 py-2">
                    <div class="font-medium">
                      {{ user.display_name || user.email }}
                      <span v-if="user.id === currentUserId" class="ml-1 text-xs font-normal text-brand-muted dark:text-brand-muted-dark">(you)</span>
                    </div>
                    <div v-if="user.display_name" class="text-xs text-brand-muted dark:text-brand-muted-dark">{{ user.email }}</div>
                  </td>
                  <td class="px-4 py-2 text-brand-muted dark:text-brand-muted-dark whitespace-nowrap">
                    {{ formatDateTime(user.created_at) }}
                  </td>
                  <td class="px-4 py-2 text-brand-muted dark:text-brand-muted-dark whitespace-nowrap">
                    {{ formatDateTime(user.last_race_at) }}
                  </td>
                  <td class="px-4 py-2">
                    <span
                      class="px-2 py-0.5 rounded text-xs font-medium"
                      :class="user.role === 'admin'
                        ? 'bg-brand-accent/10 text-brand-accent'
                        : 'bg-brand-bg dark:bg-brand-bg-dark text-brand-secondary dark:text-brand-secondary-dark'"
                    >
                      {{ user.role }}
                    </span>
                    <span v-if="user.banned" class="ml-1 px-2 py-0.5 rounded text-xs font-medium bg-red-500/10 text-red-500">
                      Banned
                    </span>
                  </td>
                  <td class="px-4 py-2 text-right tabular-nums">{{ user.race_count }}</td>
                  <td class="px-4 py-2 text-right tabular-nums">{{ user.goal_count }}</td>
                  <td class="px-4 py-2 text-right tabular-nums">{{ user.annotation_count }}</td>
                  <td class="px-4 py-2 text-right tabular-nums font-semibold">{{ user.total_activity }}</td>
                  <td class="px-4 py-2 text-right">
                    <span v-if="user.id === currentUserId" class="text-xs text-brand-muted dark:text-brand-muted-dark">—</span>
                    <span v-else class="inline-flex items-center justify-end gap-1">
                      <button
                        type="button"
                        class="min-h-[44px] min-w-[44px] flex items-center justify-center text-brand-muted dark:text-brand-muted-dark hover:text-brand-accent dark:hover:text-brand-accent-dark"
                        title="Edit name or role"
                        @click="openDialog(user)"
                      >
                        <span class="w-4 h-4 inline-block" v-html="editIcon"></span>
                      </button>

                      <button
                        v-if="user.banned"
                        type="button"
                        class="min-h-[44px] min-w-[44px] flex items-center justify-center text-brand-muted dark:text-brand-muted-dark hover:text-brand-accent dark:hover:text-brand-accent-dark disabled:opacity-50"
                        title="Unban user"
                        :disabled="banningId === user.id"
                        @click="unban(user)"
                      >
                        <span class="w-4 h-4 inline-block" v-html="checkIcon"></span>
                      </button>
                      <span v-else-if="confirmBanId === user.id" class="inline-flex items-center gap-1">
                        <span class="text-xs text-brand-muted dark:text-brand-muted-dark mr-1">Sure?</span>
                        <button
                          type="button"
                          class="min-h-[44px] min-w-[44px] flex items-center justify-center text-red-500 hover:opacity-75"
                          title="Confirm ban"
                          @click="confirmBan(user)"
                        >
                          <span class="w-4 h-4 inline-block" v-html="checkIcon"></span>
                        </button>
                        <button
                          type="button"
                          class="min-h-[44px] min-w-[44px] flex items-center justify-center text-brand-muted dark:text-brand-muted-dark hover:text-brand-text dark:hover:text-brand-text-dark"
                          title="Cancel"
                          @click="confirmBanId = null"
                        >
                          <span class="w-4 h-4 inline-block" v-html="closeIcon"></span>
                        </button>
                      </span>
                      <button
                        v-else
                        type="button"
                        class="min-h-[44px] min-w-[44px] flex items-center justify-center text-brand-muted dark:text-brand-muted-dark hover:text-red-500"
                        title="Ban user"
                        @click="confirmBanId = user.id"
                      >
                        <span class="w-4 h-4 inline-block" v-html="banIcon"></span>
                      </button>
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </div>
    </div>

    <!-- Role picker dialog -->
    <teleport to="body">
      <div
        v-if="dialog.open"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
        @click.self="closeDialog"
      >
        <form
          class="bg-brand-surface dark:bg-brand-surface-dark rounded border border-brand-border dark:border-brand-border-dark shadow-xl w-80 max-w-[calc(100vw-2rem)] max-h-[calc(100dvh-2rem)] overflow-y-auto p-5"
          @submit.prevent="confirmChange"
        >
          <h2 class="font-display font-black tracking-tighter leading-none text-display-sm text-brand-accent dark:text-brand-accent-dark mb-1">
            Edit <em class="signal">user</em>
          </h2>
          <p class="font-body text-[15px] text-brand-muted dark:text-brand-muted-dark mb-4 break-all">
            {{ dialog.user?.email }}
          </p>

          <label for="admin-display-name" class="block font-body font-medium uppercase tracking-widest text-[11px] text-brand-muted dark:text-brand-muted-dark mb-1">Display name</label>
          <input
            id="admin-display-name"
            v-model="dialog.displayName"
            type="text"
            maxlength="24"
            autocomplete="off"
            spellcheck="false"
            class="w-full min-h-[44px] px-3 text-base sm:text-sm border border-brand-border dark:border-brand-border-dark bg-brand-bg dark:bg-brand-bg-dark text-brand-text dark:text-brand-text-dark focus:outline-none focus:border-brand-accent dark:focus:border-brand-accent-dark"
            @input="dialog.error = null"
          />
          <p class="mt-1 text-xs" :class="dialog.error ? 'text-red-500' : 'text-brand-muted dark:text-brand-muted-dark'">
            {{ dialog.error || '3–24 characters, unique.' }}
          </p>

          <div class="mt-4 mb-1 font-body font-medium uppercase tracking-widest text-[11px] text-brand-muted dark:text-brand-muted-dark">Role</div>
          <div class="space-y-2 mb-5">
            <label
              v-for="role in availableRoles"
              :key="role.value"
              class="flex items-start gap-3 cursor-pointer"
            >
              <input
                type="radio"
                :value="role.value"
                v-model="dialog.selectedRole"
                class="mt-0.5 accent-brand-accent"
              />
              <span>
                <span class="block text-sm font-medium text-brand-text dark:text-brand-text-dark">{{ role.label }}</span>
                <span class="block font-body text-[15px] text-brand-muted dark:text-brand-muted-dark">{{ role.description }}</span>
              </span>
            </label>
          </div>

          <div class="flex justify-end gap-2">
            <button
              type="button"
              class="px-3 py-1.5 text-sm rounded border border-brand-border dark:border-brand-border-dark hover:bg-brand-bg dark:hover:bg-brand-bg-dark"
              @click="closeDialog"
            >
              Cancel
            </button>
            <button
              type="submit"
              class="font-display font-black uppercase tracking-widest bg-brand-accent text-white px-4 py-1.5 rounded-none hover:opacity-85 active:opacity-70 transition-opacity disabled:opacity-50 text-sm"
              :disabled="saving || !dialogChanged"
            >
              {{ saving ? 'Saving…' : 'OK' }}
            </button>
          </div>
        </form>
      </div>
    </teleport>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted } from 'vue'
import {
  Chart,
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Tooltip,
  Filler
} from 'chart.js'
import { authStore } from '../stores/authStore.js'
import { prefsStore } from '../stores/prefsStore.js'
import { getAllUsers, getRaceLogBins, getUserActivityBins, setUserRole, setUserBanned, setUserDisplayName } from '../services/adminService.js'
import { bucketUnit, growthBuckets, countPerBucket, runningTotalPerBucket, activeUsersPerBucket } from '../utils/chartBuckets.js'
import { getTotalRaceCount } from '../services/publicStatsService.js'
import { pushToast } from '../stores/toastStore.js'
import { formatDateTime } from '../utils/dateFormat.js'
import { createSortState, sortRows } from '../utils/sortState.js'
import SortCaret from '../components/SortCaret.vue'
import { useChart } from '../composables/useChart.js'
import { getChartTheme } from '../utils/chartTheme.js'
import { useEventListener } from '../composables/useEventListener.js'
import ChartRangePicker from '../components/ChartRangePicker.vue'
import editIcon from '../assets/icons/edit.svg?raw'
import banIcon from '../assets/icons/ban.svg?raw'
import checkIcon from '../assets/icons/check.svg?raw'
import closeIcon from '../assets/icons/close-filled.svg?raw'

Chart.register(LineController, LineElement, PointElement, LinearScale, CategoryScale, Tooltip, Filler)

const loading = ref(true)
const error = ref(null)
const users = ref([])
const growthData = ref([])
const racesData = ref([])
const totalRaces = ref(0)
const usersRange = ref('30d')
const racesRange = ref('30d')
const saving = ref(false)
const dialog = ref({ open: false, user: null, selectedRole: null, displayName: '', error: null })
const confirmBanId = ref(null)
const banningId = ref(null)
const availableRoles = [
  { value: 'user', label: 'User', description: 'Standard access' },
  { value: 'admin', label: 'Admin', description: 'Access to admin pages' }
]

// Unsorted keeps the RPC's order (total activity, descending).
const sort = createSortState()
const sortColumns = [
  { key: 'user', label: 'User', get: u => u.display_name || u.email },
  { key: 'joined', label: 'Joined', get: u => u.created_at && new Date(u.created_at).getTime() },
  { key: 'lastRace', label: 'Last race', get: u => u.last_race_at && new Date(u.last_race_at).getTime() },
  { key: 'role', label: 'Role', get: u => u.role + (u.banned ? ' banned' : '') },
  { key: 'races', label: 'Races', numeric: true, get: u => Number(u.race_count) },
  { key: 'goals', label: 'Goals', numeric: true, get: u => Number(u.goal_count) },
  { key: 'annotations', label: 'Annotations', numeric: true, get: u => Number(u.annotation_count) },
  { key: 'total', label: 'Total', numeric: true, get: u => Number(u.total_activity) }
]
const sortGetters = Object.fromEntries(sortColumns.map(c => [c.key, c.get]))
const sortedUsers = computed(() => sortRows(users.value, sort.state, sortGetters))

const growthCanvas = ref(null)
const { render: renderGrowth } = useChart(growthCanvas)
const racesCanvas = ref(null)
const { render: renderRaces } = useChart(racesCanvas)

const ACTIVE_WINDOW_MS = 60 * 24 * 60 * 60 * 1000
const activityBins = ref([])
const activeUserCount = computed(() =>
  users.value.filter(u => u.last_race_at && Date.now() - new Date(u.last_race_at).getTime() <= ACTIVE_WINDOW_MS).length
)

const isDark = computed(() => prefsStore.darkMode)
const currentUserId = computed(() => authStore.user?.id ?? null)

// Past a few months of daily points, 3px markers overlap into a solid
// blob — drop them for dense ranges (1y/all) and let the line carry it.
const DENSE_POINT_COUNT = 60

function bucketLabel(bucket, unit) {
  return unit === 'hour'
    ? bucket.toLocaleTimeString(undefined, { hour: 'numeric' })
    : bucket.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function renderGrowthChart() {
  if (!growthCanvas.value || !growthData.value.length) return

  const dark = isDark.value
  const theme = getChartTheme(dark)
  const color = dark ? '#E5332F' : '#C41E1E'
  const activeColor = dark ? '#FF6B61' : '#F0443A'
  const dense = growthData.value.length > DENSE_POINT_COUNT

  const unit = bucketUnit(usersRange.value)
  const labels = growthData.value.map(row => bucketLabel(row.bucket, unit))
  const counts = growthData.value.map(row => row.user_count)
  const activeCounts = growthData.value.map(row => row.active_count)

  renderGrowth({
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Total users',
        data: counts,
        borderColor: color,
        backgroundColor: color + '22',
        borderWidth: 2.5,
        pointRadius: dense ? 0 : 3,
        pointHoverRadius: dense ? 4 : 6,
        pointBackgroundColor: color,
        pointBorderColor: '#fff',
        pointBorderWidth: 2,
        tension: 0.35,
        fill: true
      }, {
        label: 'Active users',
        data: activeCounts,
        borderColor: activeColor,
        backgroundColor: activeColor + '33',
        borderWidth: 2.5,
        pointRadius: dense ? 0 : 3,
        pointHoverRadius: dense ? 4 : 6,
        pointBackgroundColor: activeColor,
        pointBorderColor: '#fff',
        pointBorderWidth: 2,
        tension: 0.35,
        fill: true
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: true, align: 'end', labels: { color: theme.tickColor, boxHeight: 2, font: { size: 11 } } },
        tooltip: {
          ...theme.tooltip,
          callbacks: {
            label: ctx => `  ${ctx.parsed.y} ${ctx.dataset.label.toLowerCase()}`
          }
        }
      },
      scales: {
        x: {
          grid: { color: theme.gridColor },
          border: { display: false },
          ticks: { color: theme.tickColor, font: { size: 11 }, maxRotation: 45, maxTicksLimit: 10 }
        },
        y: {
          grid: { color: theme.gridColor },
          border: { display: false },
          beginAtZero: true,
          ticks: {
            color: theme.tickColor,
            font: { size: 11 },
            precision: 0
          }
        }
      }
    }
  })
}

function renderRacesChart() {
  if (!racesCanvas.value || !racesData.value.length) return

  const dark = isDark.value
  const theme = getChartTheme(dark)
  const color = dark ? '#E5332F' : '#C41E1E'
  const dense = racesData.value.length > DENSE_POINT_COUNT

  const unit = bucketUnit(racesRange.value)
  const labels = racesData.value.map(row => bucketLabel(row.bucket, unit))
  const counts = racesData.value.map(row => row.race_count)

  renderRaces({
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Races logged',
        data: counts,
        borderColor: color,
        backgroundColor: color + '22',
        borderWidth: 2.5,
        pointRadius: dense ? 0 : 3,
        pointHoverRadius: dense ? 4 : 6,
        pointBackgroundColor: color,
        pointBorderColor: '#fff',
        pointBorderWidth: 2,
        tension: 0.35,
        fill: true
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          ...theme.tooltip,
          callbacks: {
            label: ctx => `  ${ctx.parsed.y} race${ctx.parsed.y !== 1 ? 's' : ''}`
          }
        }
      },
      scales: {
        x: {
          grid: { color: theme.gridColor },
          border: { display: false },
          ticks: { color: theme.tickColor, font: { size: 11 }, maxRotation: 45, maxTicksLimit: 10 }
        },
        y: {
          grid: { color: theme.gridColor },
          border: { display: false },
          beginAtZero: true,
          ticks: {
            color: theme.tickColor,
            font: { size: 11 },
            precision: 0
          }
        }
      }
    }
  })
}

function renderCharts() {
  renderGrowthChart()
  renderRacesChart()
}

watch(isDark, () => nextTick(renderCharts))
// The charts' canvases only enter the DOM once `loading` flips false (see
// the template's v-else), so the first render is triggered from here rather
// than onMounted, which would run before that.
watch(loading, (isLoading) => {
  if (!isLoading) nextTick(renderCharts)
})

// Both charts are bucketed here, by the viewer's local hour (1D) or day (see
// src/utils/chartBuckets.js). User growth is a running total built from the
// signup dates the users list already carries; active users (raced in the
// trailing 60 days) from the per-user activity bins.
function buildUserGrowth() {
  const signups = users.value.map(u => u.created_at)
  const unit = bucketUnit(usersRange.value)
  const buckets = growthBuckets(usersRange.value, signups)
  const active = activeUsersPerBucket(activityBins.value, buckets, unit, ACTIVE_WINDOW_MS)
  growthData.value = runningTotalPerBucket(signups, buckets, unit)
    .map(({ bucket, count }, i) => ({ bucket, user_count: count, active_count: active[i].count }))
}
// Races logged is a per-bucket count, not a running total.
function buildRaceGrowth(bins) {
  const unit = bucketUnit(racesRange.value)
  const buckets = growthBuckets(racesRange.value, bins.map(b => b.at))
  racesData.value = countPerBucket(bins, buckets, unit).map(({ bucket, count }) => ({ bucket, race_count: count }))
}
async function onUsersRangeChange() {
  try {
    activityBins.value = await getUserActivityBins(usersRange.value)
    buildUserGrowth()
    nextTick(renderGrowthChart)
  } catch (err) {
    pushToast(err.message || 'Failed to load user growth', 'error')
  }
}
async function loadRaceGrowth() {
  try {
    buildRaceGrowth(await getRaceLogBins(racesRange.value))
    nextTick(renderRacesChart)
  } catch (err) {
    pushToast(err.message || 'Failed to load race growth', 'error')
  }
}
watch(usersRange, onUsersRangeChange)
watch(racesRange, loadRaceGrowth)

function openDialog(user) {
  dialog.value = { open: true, user, selectedRole: user.role, displayName: user.display_name ?? '', error: null }
}
function closeDialog() {
  dialog.value = { open: false, user: null, selectedRole: null, displayName: '', error: null }
}
const nameChanged = computed(() => {
  const { user, displayName } = dialog.value
  return !!user && displayName.trim() !== (user.display_name ?? '')
})
const dialogChanged = computed(() => nameChanged.value || dialog.value.selectedRole !== dialog.value.user?.role)
// Saves the name first: it's the change most likely to be refused (taken or
// badly formed), and a refusal keeps the dialog open with the reason under
// the field, before the role has been touched.
async function confirmChange() {
  if (!dialogChanged.value || saving.value) return
  const { user, selectedRole } = dialog.value
  const newName = dialog.value.displayName.trim()
  saving.value = true
  try {
    if (nameChanged.value) {
      try {
        await setUserDisplayName(user.id, newName)
      } catch (err) {
        dialog.value.error = err.message
        return
      }
      pushToast(`${user.display_name || user.email} is now named ${newName}`, 'success')
      user.display_name = newName
    }
    if (selectedRole !== user.role) {
      await setUserRole(user.id, selectedRole)
      user.role = selectedRole
      pushToast(`${user.display_name || user.email} is now ${selectedRole}`, 'success')
    }
    closeDialog()
  } catch (err) {
    pushToast(err.message || 'Failed to update role', 'error')
  } finally {
    saving.value = false
  }
}

async function confirmBan(user) {
  confirmBanId.value = null
  banningId.value = user.id
  try {
    await setUserBanned(user.id, true)
    user.banned = true
    pushToast(`${user.display_name || user.email} has been banned`, 'success')
  } catch (err) {
    pushToast(err.message || 'Failed to ban user', 'error')
  } finally {
    banningId.value = null
  }
}
async function unban(user) {
  banningId.value = user.id
  try {
    await setUserBanned(user.id, false)
    user.banned = false
    pushToast(`${user.display_name || user.email} has been unbanned`, 'success')
  } catch (err) {
    pushToast(err.message || 'Failed to unban user', 'error')
  } finally {
    banningId.value = null
  }
}

useEventListener(window, 'keydown', e => { if (e.key === 'Escape') closeDialog() })

onMounted(async () => {
  try {
    const [allUsers, raceLogBins, raceCount, userActivityBins] = await Promise.all([
      getAllUsers(),
      getRaceLogBins(racesRange.value),
      getTotalRaceCount(),
      getUserActivityBins(usersRange.value)
    ])
    users.value = allUsers
    activityBins.value = userActivityBins
    buildUserGrowth()
    buildRaceGrowth(raceLogBins)
    totalRaces.value = raceCount
  } catch (err) {
    error.value = err.message || 'Failed to load users'
  } finally {
    loading.value = false
  }
})
</script>
