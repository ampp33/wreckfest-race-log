<template>
  <div class="wide-table-page max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
    <ScopeKicker />
    <h1 class="font-heading font-normal tracking-normal leading-none text-display-lg text-brand-text dark:text-brand-text-dark mb-1">
      <em class="signal">Users</em>
    </h1>
    <p class="font-body text-[15px] leading-relaxed text-brand-secondary dark:text-brand-secondary-dark mb-10 max-w-2xl">
      Every driver on the site. Pick a name to see their races.
    </p>

    <p v-if="loading" class="font-body text-[15px] text-brand-muted dark:text-brand-muted-dark">Loading…</p>
    <p v-else-if="error" class="text-sm text-brand-accent dark:text-brand-accent-dark">{{ error }}</p>
    <template v-else>
    <!-- Card layout (mobile) -->
    <div class="lg:hidden divide-y divide-brand-border dark:divide-brand-border-dark border-y border-brand-border dark:border-brand-border-dark">
      <div v-for="u in users" :key="u.user_id" class="py-3">
        <div class="flex items-baseline justify-between gap-3">
          <router-link
            :to="`/${u.user_id}/races`"
            class="font-bold text-brand-text dark:text-brand-text-dark hover:text-brand-accent dark:hover:text-brand-accent-dark min-w-0"
          >{{ u.display_name }}</router-link>
          <span class="tabular font-semibold text-brand-accent dark:text-brand-accent-dark shrink-0">{{ u.race_count.toLocaleString() }} {{ u.race_count === 1 ? 'race' : 'races' }}</span>
        </div>
        <div class="grid grid-cols-2 gap-x-3 gap-y-1.5 mt-2 text-sm">
          <div>
            <div class="ov text-brand-accent dark:text-brand-accent-dark">Joined</div>
            <div class="text-brand-secondary dark:text-brand-secondary-dark">{{ formatDate(u.joined_at) }}</div>
          </div>
          <div>
            <div class="ov text-brand-accent dark:text-brand-accent-dark">Last race</div>
            <div class="text-brand-secondary dark:text-brand-secondary-dark">{{ formatDate(u.last_race_at) }}</div>
          </div>
          <div class="col-span-2 min-w-0">
            <div class="ov text-brand-accent dark:text-brand-accent-dark">Most raced server</div>
            <div class="text-brand-secondary dark:text-brand-secondary-dark"><ServerName v-if="u.top_server" class="mt-1" :name="u.top_server" /><template v-else>—</template></div>
          </div>
        </div>
      </div>
    </div>

    <!-- Table layout (desktop) -->
    <div class="hidden lg:block">
      <table class="w-full text-sm">
        <thead>
          <tr class="text-left ov ov-lg text-brand-accent dark:text-brand-accent-dark border-b-2 border-brand-strong dark:border-brand-strong-dark">
            <th class="pr-3.5 pb-2.5 font-medium">Driver</th>
            <th class="px-3.5 pb-2.5 font-medium">Joined</th>
            <th class="px-3.5 pb-2.5 font-medium text-right">Races</th>
            <th class="px-3.5 pb-2.5 font-medium">Last race</th>
            <th class="pl-3.5 pb-2.5 font-medium">Most raced server</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-brand-border dark:divide-brand-border-dark border-b border-brand-border dark:border-brand-border-dark">
          <tr v-for="u in users" :key="u.user_id">
            <td class="pr-3.5 py-2 whitespace-nowrap">
              <router-link
                :to="`/${u.user_id}/races`"
                class="font-semibold text-brand-text dark:text-brand-text-dark hover:text-brand-accent dark:hover:text-brand-accent-dark"
              >{{ u.display_name }}</router-link>
            </td>
            <td class="px-3.5 py-2 whitespace-nowrap">{{ formatDate(u.joined_at) }}</td>
            <td class="px-3.5 py-2 text-right tabular">{{ u.race_count.toLocaleString() }}</td>
            <td class="px-3.5 py-2 whitespace-nowrap">{{ formatDate(u.last_race_at) }}</td>
            <td class="pl-3.5 py-2 min-w-0"><ServerName v-if="u.top_server" :name="u.top_server" /><template v-else>—</template></td>
          </tr>
        </tbody>
      </table>
    </div>
    </template>
  </div>
</template>

<script>
import ScopeKicker from '../components/ScopeKicker.vue'
import ServerName from '../components/ServerName.vue'
import { getPublicUsers } from '../services/leaderboardService.js'
import { formatDate } from '../utils/dateFormat.js'

export default {
  name: 'CommunityUsersPage',
  components: { ScopeKicker, ServerName },
  data() {
    return { loading: true, error: null, users: [] }
  },
  async mounted() {
    try {
      this.users = await getPublicUsers()
    } catch (err) {
      this.error = err.message || 'Failed to load users'
    } finally {
      this.loading = false
    }
  },
  methods: { formatDate }
}
</script>
