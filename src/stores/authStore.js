import { reactive } from 'vue'
import { getSession, onAuthChange } from '../services/authService.js'
import { supabase } from '../services/supabase.js'
import { getApiKeys } from '../services/apiKeyService.js'

export const authStore = reactive({
  session: null,
  ready: false,
  userRoles: [],
  banned: false,
  // { display_name, is_public } from wf1.profiles — the public face of the
  // account. null while signed out or before it loads.
  profile: null,
  // True when no API key has logged a race yet: nudge them to set up the plugin.
  needsPlugin: false,

  get user() {
    return this.session ? this.session.user : null
  },

  get isAuthenticated() {
    return Boolean(this.session)
  },

  get isAdmin() {
    return this.userRoles.some(ur => ur.roles?.name === 'admin')
  },

  get isBanned() {
    return this.banned
  },

  // Still on the auto-assigned "Driver-<hex>" name from wf1.default_display_name():
  // the app keeps them on the profile page until they pick a real one.
  get needsDisplayName() {
    return /^Driver-[0-9a-f]+$/.test(this.profile?.display_name ?? '')
  }
})

// Supabase fires its SIGNED_OUT event asynchronously, so `await signOut()`
// can return while this store still holds the old session. Callers that
// navigate straight after signing out use this to drop it synchronously —
// otherwise the router guard still sees an authenticated visitor and sends
// them somewhere else. The auth-change listener below sets the same fields
// again when the event does land, which is harmless.
export function clearAuthSession() {
  authStore.session = null
  authStore.userRoles = []
  authStore.banned = false
  authStore.profile = null
  authStore.needsPlugin = false
}

// Called after the profile settings page saves, so the rest of the app
// sees the new name/visibility without re-resolving the session.
export function setAuthProfile(profile) {
  authStore.profile = profile
}

async function fetchUserRoles() {
  if (!authStore.user) {
    authStore.userRoles = []
    authStore.banned = false
    authStore.profile = null
    authStore.needsPlugin = false
    return
  }
  const [{ data: roleData }, { data: detailsData }, { data: profileData }] = await Promise.all([
    supabase
      .from('user_roles')
      .select('role_id, roles(name)')
      .eq('user_id', authStore.user.id),
    supabase
      .from('user_details')
      .select('status')
      .eq('user_id', authStore.user.id)
      .maybeSingle(),
    supabase
      .from('profiles')
      .select('display_name, is_public')
      .eq('user_id', authStore.user.id)
      .maybeSingle(),
    refreshNeedsPlugin()
  ])
  authStore.userRoles = roleData ?? []
  authStore.banned = detailsData?.status === 'banned'
  authStore.profile = profileData ?? null
}

// Exported so password sign-in can await it before picking where to land.
export async function refreshNeedsPlugin() {
  try {
    const keys = await getApiKeys()
    authStore.needsPlugin = keys.every(k => k.race_count === 0)
  } catch (err) {
    console.error('Failed to load API keys', err)
    authStore.needsPlugin = false
  }
}

let initialized = false

export async function initAuthStore() {
  if (initialized) return
  initialized = true

  try {
    authStore.session = await getSession()
    await fetchUserRoles()
  } catch (err) {
    console.error('Failed to load session', err)
    authStore.session = null
  } finally {
    authStore.ready = true
  }

  onAuthChange(async (session, event) => {
    // Fired right on subscribing with the session resolved just above —
    // refetching roles for it would only repeat the 3 queries.
    if (event === 'INITIAL_SESSION') return
    authStore.session = session
    await fetchUserRoles()
  })
}
