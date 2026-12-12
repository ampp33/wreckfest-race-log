<template>
  <!-- Net-new. The page ends on a black slab in both themes, with the wordmark
       set huge and cropped by the bottom edge — the one place the grid is
       deliberately ignored. -->
  <footer class="relative mt-12 overflow-hidden bg-brand-slab text-[#F5F4F0] border-t-2 border-brand-accent dark:border-brand-accent-dark">
    <div class="max-w-7xl mx-auto px-4 sm:px-10 py-4">
      <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-x-8 gap-y-3">
        <div v-for="col in columns" :key="col.title">
          <div class="ov text-brand-accent-dark mb-1">{{ col.title }}</div>
          <div class="flex" :class="col.iconOnly ? 'flex-row gap-1 -ml-2.5' : 'flex-col'">
            <!-- Two shapes here, picked per link: a real link (router-link
                 or <a>) for navigation, and a <button> for the feedback
                 modal. The plain <span> case stays for the keyboard-shortcut
                 hints, which aren't clickable, so they get no cursor-pointer.
                 The v-for sits on the <template> wrapper because v-if/else-if
                 only chain across sibling elements. An iconOnly column shows
                 just big icons, with the label as hover text and aria-label. -->
            <template v-for="link in col.links" :key="link.label">
              <component
                v-if="!link.action"
                :is="link.to ? 'router-link' : (link.href ? 'a' : 'span')"
                :to="link.to"
                :href="link.href"
                :target="link.href ? '_blank' : undefined"
                :rel="link.href ? 'noopener noreferrer' : undefined"
                :title="col.iconOnly ? link.label : undefined"
                :aria-label="col.iconOnly ? link.label : undefined"
                class="flex items-center gap-1.5 text-[13px] sm:text-[15px] text-white/70 hover:text-white"
                :class="[col.iconOnly ? 'justify-center min-w-[44px] min-h-[44px]' : 'min-h-[24px]', { 'cursor-pointer': link.to || link.href }]"
              ><span v-if="link.icon" class="inline-block shrink-0" :class="col.iconOnly ? 'w-6 h-6' : 'w-[13px] h-[13px]'" v-html="link.icon"></span><template v-if="!col.iconOnly">{{ link.label }}</template></component>
              <button
                v-else-if="link.action === 'feedback' && auth.isAuthenticated"
                type="button"
                :title="col.iconOnly ? link.label : undefined"
                :aria-label="col.iconOnly ? link.label : undefined"
                class="flex items-center gap-1.5 text-[13px] sm:text-[15px] text-white/70 hover:text-white cursor-pointer"
                :class="col.iconOnly ? 'justify-center min-w-[44px] min-h-[44px]' : 'min-h-[24px]'"
                @click="openFeedback"
              ><span class="inline-block shrink-0" :class="col.iconOnly ? 'w-6 h-6' : 'w-[13px] h-[13px]'" v-html="link.icon"></span><template v-if="!col.iconOnly">{{ link.label }}</template></button>
            </template>
          </div>
        </div>
      </div>

      <div class="flex flex-col sm:flex-row justify-between sm:items-end gap-3 mt-3">
        <div class="max-w-md">
          <p class="text-[11px] sm:text-[13px] leading-relaxed text-white/55 m-0">
            A personal timing archive for Wreckfest. Not affiliated with Bugbear Entertainment or
            THQ Nordic — track names, layouts and vehicle names are theirs.
          </p>
          <div class="flex items-center gap-3 mt-2">
            <span class="ov text-white/40">Powered by</span>
            <a
              href="https://supabase.com"
              target="_blank"
              rel="noopener noreferrer"
              class="text-white/45 hover:text-white transition-colors"
              aria-label="Supabase"
            >
              <span class="inline-block w-[15px] h-[15px]" v-html="supabaseIcon"></span>
            </a>
            <a
              href="https://github.com/ampp33/wreckfest-race-log"
              target="_blank"
              rel="noopener noreferrer"
              class="text-white/45 hover:text-white transition-colors"
              aria-label="GitHub"
            >
              <span class="inline-block w-[15px] h-[15px]" v-html="githubIcon"></span>
            </a>
          </div>
        </div>
        <div v-if="totals" class="ov tabular text-brand-accent-dark whitespace-nowrap sm:text-right">
          {{ totals }}
        </div>
      </div>
    </div>
  </footer>
</template>

<script>
import { authStore } from '../stores/authStore.js'
import { openFeedback } from '../stores/feedbackStore.js'
import supabaseIcon from '../assets/icons/supabase.svg?raw'
import githubIcon from '../assets/icons/github.svg?raw'
import emailIcon from '../assets/icons/email.svg?raw'
import discordIcon from '../assets/icons/discord.svg?raw'
import feedbackIcon from '../assets/icons/feedback.svg?raw'

export default {
  name: 'AppFooter',
  props: {
    // e.g. "247 races · 38 tracks · 89 podiums" — omitted when not yet loaded
    totals: { type: String, default: '' }
  },
  data() {
    return {
      auth: authStore,
      supabaseIcon,
      githubIcon,
      columns: [
        { title: 'Log', links: [
          { label: 'Tracks', to: '/tracks' },
          { label: 'Races', to: '/races' },
          { label: 'Stats', to: '/stats' }
        ] },
        { title: 'Keyboard', links: [
          { label: 'Q — quick add a race' },
          { label: 'T — search tracks' },
          { label: 'P — prep for a race' }
        ] },
        { title: 'Your data', links: [
          { label: 'Profile', to: '/settings/profile' },
          { label: 'API keys', to: '/settings/api-keys' }
        ] },
        { title: 'Telemetry Plugin', links: [
          { label: 'Setup guide', to: '/plugin' }
        ] },
        { title: 'Contact Us', iconOnly: true, links: [
          { label: 'Email', href: 'mailto:ampp33@gmail.com', icon: emailIcon },
          { label: 'Discord', href: 'https://discord.gg/j7c4JCtxVs', icon: discordIcon },
          // Only rendered when signed in, since the feedback modal only exists then.
          { label: 'Send feedback', action: 'feedback', icon: feedbackIcon }
        ] }
      ]
    }
  },
  methods: {
    openFeedback
  }
}
</script>
