<template>
  <div :class="vertical ? 'flex flex-col items-center shrink-0 -mr-3.5' : 'inline-flex items-center shrink-0'">
    <button
      v-if="editable"
      type="button"
      class="min-h-[44px] min-w-[36px] flex items-center justify-center text-brand-muted dark:text-brand-muted-dark hover:text-brand-accent dark:hover:text-brand-accent-dark"
      title="Edit"
      @click.stop="$emit('edit')"
    >
      <span class="w-4 h-4 inline-block" v-html="editIcon"></span>
    </button>
    <button
      v-if="editable"
      type="button"
      class="min-h-[44px] min-w-[36px] flex items-center justify-center text-brand-muted dark:text-brand-muted-dark hover:text-brand-accent dark:hover:text-brand-accent-dark"
      title="Delete"
      @click.stop="$emit('delete')"
    >
      <span class="w-4 h-4 inline-block" v-html="trashIcon"></span>
    </button>
    <!-- Extra controls that sit between delete and expand — the mobile cards'
         favorite star. -->
    <slot />
    <router-link
      v-if="to"
      :to="to"
      class="min-h-[44px] min-w-[36px] flex items-center justify-center text-brand-muted dark:text-brand-muted-dark hover:text-brand-accent dark:hover:text-brand-accent-dark"
      title="Open race page"
      aria-label="Open race page"
      @click.stop
    >
      <span class="w-4 h-4 inline-block" v-html="openIcon"></span>
    </router-link>
    <router-link
      v-if="replayTo"
      :to="replayTo"
      class="min-h-[44px] min-w-[36px] flex items-center justify-center text-brand-muted dark:text-brand-muted-dark hover:text-brand-accent dark:hover:text-brand-accent-dark"
      title="Watch replay"
      aria-label="Watch replay"
      @click.stop
    >
      <span class="w-4 h-4 inline-block" v-html="cameraIcon"></span>
    </router-link>
    <button
      v-if="showExpand"
      type="button"
      class="min-h-[44px] min-w-[36px] flex items-center justify-center text-brand-muted dark:text-brand-muted-dark hover:text-brand-accent dark:hover:text-brand-accent-dark"
      :title="expanded ? 'Collapse' : 'Expand'"
      @click.stop="$emit('toggle-expand')"
    >
      <span class="w-4 h-4 inline-block" v-html="expanded ? collapseIcon : expandIcon"></span>
    </button>
  </div>
</template>

<script>
import editIcon from '../assets/icons/edit.svg?raw'
import trashIcon from '../assets/icons/trash.svg?raw'
import expandIcon from '../assets/icons/expand.svg?raw'
import collapseIcon from '../assets/icons/collapse.svg?raw'
import openIcon from '../assets/icons/open.svg?raw'
import cameraIcon from '../assets/icons/camera.svg?raw'

export default {
  name: 'RaceRowActions',
  props: {
    showExpand: { type: Boolean, default: false },
    expanded: { type: Boolean, default: false },
    // Stacks the buttons in a column instead of a row — used on mobile
    // cards, where the actions sit beside the card's content rather than
    // in its header row.
    vertical: { type: Boolean, default: false },
    // false on someone else's race: only the expand toggle is shown.
    editable: { type: Boolean, default: true },
    // The race's own page, e.g. /race/<raceId>; no link when unset.
    to: { type: String, default: null },
    // The race's replay page, e.g. /replay/<raceId>; no link when unset.
    replayTo: { type: String, default: null }
  },
  emits: ['toggle-expand', 'edit', 'delete'],
  data() {
    return { editIcon, trashIcon, expandIcon, collapseIcon, openIcon, cameraIcon }
  }
}
</script>
