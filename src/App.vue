<template>
  <div class="app-shell min-h-screen flex flex-col bg-brand-bg dark:bg-brand-bg-dark text-brand-text dark:text-brand-text-dark font-body">
    <NavBar v-if="showNavBar" />
    <PluginSetupBar v-if="auth.isAuthenticated && auth.needsPlugin && !isLoginRoute" />
    <!-- <WF2Banner v-if="auth.isAuthenticated && !isLoginRoute" /> -->

    <main class="flex-1">
      <p
        v-if="!auth.ready"
        class="font-body text-[15px] text-brand-muted dark:text-brand-muted-dark px-4 sm:px-6 py-6"
      >
        Loading session…
      </p>
      <router-view v-else />
    </main>

    <AppFooter v-if="!isLoginRoute && !isHomeRoute && !isReplayRoute" />

    <QuickAddModal v-if="auth.isAuthenticated" />
    <TrackSearchModal />
    <PrepRaceModal />
    <FeedbackModal v-if="auth.isAuthenticated" />
    <FloatingQuickAddButton v-if="auth.isAuthenticated && !isLoginRoute && !isReplayRoute" />
    <ToastContainer />
    <NavIntroOverlay v-if="auth.ready && auth.isAuthenticated && showNavBar" />
  </div>
</template>

<script>
import NavBar from './components/NavBar.vue'
import AppFooter from './components/AppFooter.vue'
import WF2Banner from './components/WF2Banner.vue'
import PluginSetupBar from './components/PluginSetupBar.vue'
import QuickAddModal from './components/QuickAddModal.vue'
import TrackSearchModal from './components/TrackSearchModal.vue'
import PrepRaceModal from './components/PrepRaceModal.vue'
import FeedbackModal from './components/FeedbackModal.vue'
import FloatingQuickAddButton from './components/FloatingQuickAddButton.vue'
import ToastContainer from './components/ToastContainer.vue'
import NavIntroOverlay from './components/NavIntroOverlay.vue'
import { authStore } from './stores/authStore.js'
import { prefsStore, applyDarkModeClass } from './stores/prefsStore.js'
import { openQuickAdd, quickAddStore } from './stores/quickAddStore.js'
import { openTrackSearch, trackSearchStore } from './stores/trackSearchStore.js'
import { openPrepRace, prepRaceStore } from './stores/prepRaceStore.js'

export default {
  name: 'App',
  components: { NavBar, AppFooter, WF2Banner, PluginSetupBar, QuickAddModal, TrackSearchModal, PrepRaceModal, FeedbackModal, FloatingQuickAddButton, ToastContainer, NavIntroOverlay },
  data() {
    return {
      auth: authStore,
      prefs: prefsStore
    }
  },
  computed: {
    isLoginRoute() {
      return this.$route && this.$route.name === 'login'
    },
    isHomeRoute() {
      return this.$route && this.$route.name === 'home'
    },
    // The replay fills the window, so no nav, footer or floating button over it.
    isReplayRoute() {
      return this.$route && this.$route.name === 'replay'
    },
    // Every page but sign-in gets the real nav, signed in or not; the replay is full-window, with its own back button.
    showNavBar() {
      return !this.isLoginRoute && !this.isReplayRoute
    }
  },
  watch: {
    // The router guard covers navigation; this covers the profile loading
    // after the page is already showing (fresh sign-in, OAuth return).
    'auth.needsDisplayName'(needs) {
      if (needs && !['profile', 'reset-password'].includes(this.$route.name)) this.$router.replace({ name: 'profile' })
    }
  },
  mounted() {
    applyDarkModeClass()
    document.addEventListener('keydown', this.onGlobalKeydown)
  },
  beforeUnmount() {
    document.removeEventListener('keydown', this.onGlobalKeydown)
  },
  methods: {
    onGlobalKeydown(event) {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (this.isTypingTarget(event.target)) return

      if (event.key === 'q' || event.key === 'Q') {
        // Quick add writes to your own log, so it stays signed-in only.
        if (!authStore.isAuthenticated) return
        if (quickAddStore.open || trackSearchStore.open || prepRaceStore.open) return
        event.preventDefault()
        openQuickAdd()
      } else if (event.key === 't' || event.key === 'T') {
        if (trackSearchStore.open || quickAddStore.open || prepRaceStore.open) return
        event.preventDefault()
        openTrackSearch()
      } else if (event.key === 'p' || event.key === 'P') {
        // Community lap times are public, so like T this works signed out too.
        if (prepRaceStore.open || quickAddStore.open || trackSearchStore.open) return
        event.preventDefault()
        openPrepRace()
      }
    },
    isTypingTarget(el) {
      if (!el) return false
      const tag = (el.tagName || '').toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return true
      if (el.isContentEditable) return true
      return false
    }
  }
}
</script>
