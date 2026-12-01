<template>
  <button
    v-if="visible"
    type="button"
    class="fixed bottom-6 right-6 z-30 w-14 h-14 rounded-full bg-brand-accent hover:opacity-85 active:opacity-70 text-white shadow-lg flex items-center justify-center transition-opacity"
    aria-label="Prep for race (P)"
    title="Prep for race (P)"
    @click="onClick"
  >
    <!-- Checkered flag: white squares filled, dark ones left open so the
         button's red shows through. -->
    <span class="w-6 h-6 inline-block" v-html="flagIcon"></span>
  </button>
</template>

<script>
import { authStore } from '../stores/authStore.js'
import { quickAddStore } from '../stores/quickAddStore.js'
import { openPrepRace, prepRaceStore } from '../stores/prepRaceStore.js'
import flagIcon from '../assets/icons/flag.svg?raw'

export default {
  name: 'FloatingQuickAddButton',
  data() {
    return {
      auth: authStore,
      qa: quickAddStore,
      pr: prepRaceStore,
      flagIcon
    }
  },
  computed: {
    visible() {
      return this.auth.isAuthenticated && !this.qa.open && !this.pr.open
    }
  },
  methods: {
    onClick() {
      openPrepRace()
    }
  }
}
</script>
