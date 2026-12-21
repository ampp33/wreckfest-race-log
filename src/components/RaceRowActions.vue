<template>
  <div :class="grid ? 'flex flex-wrap justify-end content-start w-[88px] [&>*]:w-11 shrink-0 -mr-3.5' : 'inline-flex items-center shrink-0'">
    <!-- Mobile grid: Edit/Delete shown directly instead of behind ⋯. -->
    <template v-if="grid && editable">
      <button type="button" :class="[btnClass, foreign && foreignClass]" :title="foreign ? 'Edit (not your race)' : 'Edit'" aria-label="Edit race" @click.stop="$emit('edit')">
        <span class="w-4 h-4 inline-block" v-html="editIcon"></span>
      </button>
      <button type="button" :class="[btnClass, foreign && foreignClass]" :title="foreign ? 'Delete (not your race)' : 'Delete'" aria-label="Delete race" @click.stop="$emit('delete')">
        <span class="w-4 h-4 inline-block" v-html="trashIcon"></span>
      </button>
    </template>
    <!-- Extra controls that sit before the links — the mobile cards'
         favorite star. -->
    <slot />
    <router-link
      v-if="to"
      :to="to"
      :class="btnClass"
      title="Open race page"
      aria-label="Open race page"
      @click.stop
    >
      <span class="w-4 h-4 inline-block" v-html="openIcon"></span>
    </router-link>
    <router-link
      v-if="replayTo"
      :to="replayTo"
      :class="btnClass"
      title="Watch replay"
      aria-label="Watch replay"
      @click.stop
    >
      <span class="w-4 h-4 inline-block" v-html="cameraIcon"></span>
    </router-link>
    <button
      v-if="showExpand"
      type="button"
      :class="btnClass"
      :title="expanded ? 'Collapse' : 'Expand'"
      @click.stop="$emit('toggle-expand')"
    >
      <span class="w-4 h-4 inline-block" v-html="expanded ? collapseIcon : expandIcon"></span>
    </button>
    <!-- Desktop row: Edit and Delete live behind ⋯ so the column stays narrow. -->
    <button
      v-if="!grid && (editable || adminTo)"
      ref="triggerEl"
      type="button"
      :class="[btnClass, open || foreign ? foreignClass : '']"
      :title="foreign ? 'More actions (not your race)' : 'More actions'"
      aria-label="More actions"
      aria-haspopup="menu"
      :aria-expanded="open"
      @click.stop="toggleOpen"
    >
      <span class="w-4 h-4 inline-block" v-html="moreIcon"></span>
    </button>

    <Teleport to="body">
      <div
        v-if="open"
        ref="panelEl"
        role="menu"
        class="fixed z-30 w-44 py-1 bg-brand-bg dark:bg-brand-bg-dark border border-brand-border dark:border-brand-border-dark shadow-lg"
        :style="panelStyle"
        @click.stop
      >
        <template v-if="editable">
          <button type="button" role="menuitem" :class="itemClass" @click="pick('edit')">
            <span class="w-4 h-4 inline-block text-brand-muted dark:text-brand-muted-dark" v-html="editIcon"></span>Edit race
          </button>
          <button type="button" role="menuitem" :class="[itemClass, '!text-brand-accent dark:!text-brand-accent-dark']" @click="pick('delete')">
            <span class="w-4 h-4 inline-block" v-html="trashIcon"></span>Delete race…
          </button>
        </template>
        <router-link v-if="adminTo" :to="adminTo" role="menuitem" :class="itemClass" @click="open = false">
          <span class="w-4 h-4 inline-block text-brand-muted dark:text-brand-muted-dark" v-html="editIcon"></span>Admin edit…
        </router-link>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, computed, nextTick } from 'vue'
import { useEventListener } from '../composables/useEventListener.js'
import { authStore } from '../stores/authStore.js'
import editIcon from '../assets/icons/edit.svg?raw'
import trashIcon from '../assets/icons/trash.svg?raw'
import expandIcon from '../assets/icons/expand.svg?raw'
import collapseIcon from '../assets/icons/collapse.svg?raw'
import openIcon from '../assets/icons/open.svg?raw'
import cameraIcon from '../assets/icons/camera.svg?raw'

const props = defineProps({
  showExpand: { type: Boolean, default: false },
  expanded: { type: Boolean, default: false },
  // Mobile cards: every button shown, in a two-column grid beside the
  // card's content, instead of the desktop row with its ⋯ menu.
  grid: { type: Boolean, default: false },
  // false on someone else's race: no Edit/Delete (and so no ⋯ menu).
  editable: { type: Boolean, default: true },
  // An admin's Edit/Delete on someone else's race: shown in red, as a warning.
  foreign: { type: Boolean, default: false },
  // The race's own page, e.g. /race/<raceId>; no link when unset.
  to: { type: String, default: null },
  // The race's replay page, e.g. /replay/<raceId>; no link when unset.
  replayTo: { type: String, default: null }
})
const emit = defineEmits(['toggle-expand', 'edit', 'delete'])

// Admins get the full-row editor for any race: /admin/race/<raceId>.
const adminTo = computed(() => (authStore.isAdmin && props.to ? `/admin${props.to}` : null))

const btnClass = 'min-h-[44px] min-w-[36px] flex items-center justify-center text-brand-muted dark:text-brand-muted-dark hover:text-brand-accent dark:hover:text-brand-accent-dark'
const foreignClass = '!text-brand-accent dark:!text-brand-accent-dark'
const itemClass = 'w-full min-h-[44px] px-3 flex items-center gap-3 text-left text-[14px] text-brand-text dark:text-brand-text-dark hover:bg-brand-surface dark:hover:bg-brand-surface-dark'
const moreIcon = '<svg viewBox="0 0 20 20" fill="currentColor" width="100%" height="100%" aria-hidden="true"><circle cx="4" cy="10" r="1.7"/><circle cx="10" cy="10" r="1.7"/><circle cx="16" cy="10" r="1.7"/></svg>'

const open = ref(false)
const triggerEl = ref(null)
const panelEl = ref(null)
const panelStyle = ref({})

// Right-aligned under the trigger; flips above it when there's no room below.
function position() {
  if (!triggerEl.value || !panelEl.value) return
  const rect = triggerEl.value.getBoundingClientRect()
  const { offsetWidth: w, offsetHeight: h } = panelEl.value
  const below = rect.bottom + 4 + h <= window.innerHeight
  panelStyle.value = {
    top: `${below ? rect.bottom + 4 : Math.max(8, rect.top - h - 4)}px`,
    left: `${Math.max(8, Math.min(rect.right - w, window.innerWidth - w - 8))}px`
  }
}

function toggleOpen() {
  open.value = !open.value
  if (open.value) nextTick(position)
}

function pick(action) {
  open.value = false
  emit(action)
}

function onDocPointerDown(e) {
  if (!open.value) return
  if (triggerEl.value?.contains(e.target) || panelEl.value?.contains(e.target)) return
  open.value = false
}

function onKeydown(e) {
  if (open.value && e.key === 'Escape') open.value = false
}

function onReposition() {
  if (open.value) position()
}

useEventListener(document, 'mousedown', onDocPointerDown)
useEventListener(document, 'keydown', onKeydown)
useEventListener(window, 'scroll', onReposition, true)
useEventListener(window, 'resize', onReposition)
</script>
