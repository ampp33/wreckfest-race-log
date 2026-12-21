<template>
  <div class="min-h-[70vh] flex items-center justify-center px-6">
    <div class="rule-top w-full max-w-md pt-6">
      <div class="ov text-brand-accent dark:text-brand-accent-dark mb-4">Wreckfest Race Log</div>
      <h1 class="font-heading font-normal tracking-normal leading-[0.86] text-display-sm text-brand-text dark:text-brand-text-dark mb-4">
        Set a new password
      </h1>

      <p v-if="checking" class="font-body text-[15px] text-brand-muted dark:text-brand-muted-dark">Checking your reset link...</p>

      <template v-else-if="invalidLink">
        <p class="font-body text-[15px] leading-relaxed text-brand-accent dark:text-brand-accent-dark mb-6">
          This reset link is invalid or has expired. Reset links only work once, and only for a limited time.
        </p>
        <router-link to="/login" class="text-brand-accent dark:text-brand-accent-dark hover:underline">
          Back to sign in to request a new one
        </router-link>
      </template>

      <form v-else @submit.prevent="onSubmit" class="space-y-4">
        <div>
          <label for="new-password" class="ov block text-brand-muted dark:text-brand-muted-dark mb-2">New password</label>
          <input
            id="new-password"
            v-model="password"
            type="password"
            required
            minlength="6"
            autocomplete="new-password"
            class="w-full min-h-[44px] border border-brand-border dark:border-brand-border-dark bg-brand-bg dark:bg-brand-surface-dark px-3 focus:outline-none focus:border-brand-accent dark:focus:border-brand-accent-dark"
            placeholder="••••••••"
          />
        </div>
        <div>
          <label for="confirm-password" class="ov block text-brand-muted dark:text-brand-muted-dark mb-2">Confirm new password</label>
          <input
            id="confirm-password"
            v-model="confirm"
            type="password"
            required
            minlength="6"
            autocomplete="new-password"
            class="w-full min-h-[44px] border border-brand-border dark:border-brand-border-dark bg-brand-bg dark:bg-brand-surface-dark px-3 focus:outline-none focus:border-brand-accent dark:focus:border-brand-accent-dark"
            placeholder="••••••••"
          />
        </div>
        <button
          type="submit"
          :disabled="submitting"
          class="ov w-full min-h-[44px] flex items-center justify-center bg-brand-accent dark:bg-brand-accent-dark text-white hover:opacity-85 disabled:opacity-60"
        >
          {{ submitting ? 'Saving...' : 'Save new password' }}
        </button>
        <p v-if="errorMessage" class="text-sm text-brand-accent dark:text-brand-accent-dark">{{ errorMessage }}</p>
      </form>
    </div>
  </div>
</template>

<script>
// Where the password-reset email lands. Two ways in:
// - Supabase's default email template: the link goes through Supabase and
//   back here with ?code=, which supabase-js exchanges for a session on load
//   (PKCE). Only works in the browser that asked for the reset.
// - A custom template linking to {{ .RedirectTo }}?token_hash={{ .TokenHash }}:
//   lands here with ?token_hash in the route query, verified below. Works
//   from any browser or device.
import { verifyRecoveryToken, updatePassword } from '../services/authService.js'
import { authStore } from '../stores/authStore.js'
import { pushToast } from '../stores/toastStore.js'
import { signedInHomeRoute } from '../router/index.js'

export default {
  name: 'ResetPasswordPage',
  data() {
    return {
      checking: true,
      invalidLink: false,
      password: '',
      confirm: '',
      submitting: false,
      errorMessage: ''
    }
  },
  async mounted() {
    const tokenHash = this.$route.query.token_hash
    let signedIn = authStore.isAuthenticated
    if (typeof tokenHash === 'string') {
      try {
        signedIn = Boolean(await verifyRecoveryToken(tokenHash))
      } catch {
        signedIn = false
      }
      // One-time token: drop it from the address bar either way.
      this.$router.replace({ query: {} })
    }
    this.invalidLink = !signedIn
    this.checking = false
  },
  methods: {
    async onSubmit() {
      this.errorMessage = ''
      if (this.password !== this.confirm) {
        this.errorMessage = "The passwords don't match."
        return
      }
      this.submitting = true
      try {
        await updatePassword(this.password)
        pushToast('Password updated', 'success')
        this.$router.replace(signedInHomeRoute())
      } catch (err) {
        this.errorMessage = err.message || 'Failed to update password.'
      } finally {
        this.submitting = false
      }
    }
  }
}
</script>
