<template>
  <div class="flex flex-col">
    <div class="filter-heading px-3 py-2 text-xs font-semibold uppercase tracking-wide text-brand-muted dark:text-brand-muted-dark border-b border-brand-border dark:border-brand-border-dark shrink-0">
      {{ heading }}
    </div>
    <div v-if="searchable" class="px-2 py-2 border-b border-brand-border dark:border-brand-border-dark shrink-0">
      <input
        ref="searchInput"
        v-model="searchText"
        type="text"
        placeholder="Search…"
        class="w-full text-sm px-2 py-1 border border-brand-border dark:border-brand-border-dark bg-brand-bg dark:bg-brand-bg-dark text-brand-text dark:text-brand-text-dark focus:outline-none focus:ring-1 focus:ring-brand-accent"
      />
    </div>
    <div class="flex-1 min-h-0 max-h-56 overflow-y-auto py-1">
      <p v-if="!visibleOptions.length" class="px-3 py-1.5 text-sm text-brand-muted dark:text-brand-muted-dark">No matches</p>
      <div
        v-for="option in visibleOptions"
        :key="String(option.value)"
        class="flex items-center gap-2 px-3 py-1.5 text-sm hover:bg-brand-surface dark:hover:bg-brand-surface-dark"
      >
        <input
          type="checkbox"
          class="accent-brand-accent dark:accent-brand-accent-dark w-4 h-4 shrink-0 cursor-pointer"
          :checked="isChecked(option.value)"
          :disabled="isLastChecked(option.value)"
          @change="toggleOption(option.value)"
        />
        <button
          type="button"
          class="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
          :title="`Show only this`"
          @click="isolateOption(option.value)"
        >
          <span class="flex-1 min-w-0 truncate text-brand-text dark:text-brand-text-dark">
            <slot name="option" :option="option">{{ option.label }}</slot>
          </span>
          <span v-if="option.count != null" class="text-xs tabular text-brand-muted dark:text-brand-muted-dark shrink-0">{{ option.count }}</span>
        </button>
      </div>
    </div>
    <div class="border-t border-brand-border dark:border-brand-border-dark px-3 py-2 shrink-0">
      <button
        type="button"
        class="text-xs font-semibold text-brand-accent dark:text-brand-accent-dark hover:underline disabled:opacity-40 disabled:no-underline disabled:cursor-default"
        :disabled="!isActive"
        @click="clearFilter"
      >Clear filter</button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'

// The actual filter UI — search box, checkbox list, clear button — shared by
// ColumnFilterMenu's popup (desktop table headers) and inline (mobile filter
// drawer) presentations, which differ only in what wraps this content.
const props = defineProps({
  heading: { type: String, required: true },
  // See ColumnFilterMenu.vue.
  modelValue: { type: Array, default: () => [] },
  exclude: { type: Boolean, default: false },
  options: { type: Array, required: true }, // [{ value, label, count? }]
  searchable: { type: Boolean, default: true }
})
const emit = defineEmits(['update:modelValue'])

const searchInput = ref(null)
const searchText = ref('')

const isActive = computed(() => props.modelValue.length > 0)

const visibleOptions = computed(() => {
  const q = searchText.value.trim().toLowerCase()
  if (!q) return props.options
  return props.options.filter(o => String(o.label).toLowerCase().includes(q))
})

function isChecked(value) {
  if (props.exclude) return !props.modelValue.includes(value)
  return !props.modelValue.length || props.modelValue.includes(value)
}

// Unchecking the only checked value would leave [], which means "no filter"
// and would check everything again — so that box can't be unchecked.
function isLastChecked(value) {
  return !props.exclude && props.modelValue.length === 1 && props.modelValue[0] === value
}

function toggleOption(value) {
  if (props.exclude) {
    const next = props.modelValue.includes(value)
      ? props.modelValue.filter(v => v !== value)
      : [...props.modelValue, value]
    emit('update:modelValue', next)
    return
  }
  const all = props.options.map(o => o.value)
  const selected = props.modelValue.length ? props.modelValue : all
  const next = selected.includes(value) ? selected.filter(v => v !== value) : [...selected, value]
  // Every listed value checked looks the same as no filter, so store it as none.
  emit('update:modelValue', all.every(v => next.includes(v)) ? [] : next)
}

function clearFilter() {
  emit('update:modelValue', [])
}

// Clicking a value's name isolates the filter to just that value; clicking
// the name again when it's already the only one shown reverts to no filter.
function isolateOption(value) {
  if (!props.exclude) {
    emit('update:modelValue', isLastChecked(value) ? [] : [value])
    return
  }
  const others = props.options.map(o => o.value).filter(v => v !== value)
  const alreadyIsolated = isChecked(value) && others.every(v => props.modelValue.includes(v))
  emit('update:modelValue', alreadyIsolated ? [] : others)
}

// Called by ColumnFilterMenu when its popup opens (not used inline — there's
// no single moment to "just opened" when the panel is always on screen).
function focusSearch() {
  searchInput.value?.focus()
}
defineExpose({ focusSearch })
</script>
