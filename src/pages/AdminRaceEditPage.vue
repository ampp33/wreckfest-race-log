<template>
  <div class="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
    <h1 class="font-heading font-normal tracking-normal leading-none text-display-lg text-brand-accent dark:text-brand-accent-dark">
      <em class="signal">Edit race</em>
    </h1>
    <p class="font-body text-[15px] leading-relaxed text-brand-muted dark:text-brand-muted-dark mt-3.5 mb-10 max-w-xl">
      Admin: every column of this race, its private row and its replay. Empty means null; JSON fields must be valid JSON.
      <router-link :to="`/race/${raceId}`" class="text-brand-accent dark:text-brand-accent-dark hover:underline">Race page</router-link>
    </p>

    <p v-if="loading" class="font-body text-[15px] text-brand-muted dark:text-brand-muted-dark">Loading…</p>
    <p v-else-if="loadError" class="text-sm text-brand-accent dark:text-brand-accent-dark">{{ loadError }}</p>

    <form v-else @submit.prevent="askToSave">
      <section v-for="section in SECTIONS" :key="section.key" class="mb-10">
        <h2 class="ov text-brand-muted dark:text-brand-muted-dark mb-3">{{ section.table }}</h2>
        <p v-if="!fieldsBySection[section.key].length" class="font-body text-[15px] text-brand-muted dark:text-brand-muted-dark">
          No row.
        </p>
        <label v-for="f in fieldsBySection[section.key]" :key="f.name" class="block mb-4">
          <span class="flex items-baseline gap-2 text-sm text-brand-text dark:text-brand-text-dark">
            <span class="font-bold" :class="{ 'text-brand-accent dark:text-brand-accent-dark': f.draft !== f.initial }">{{ f.name }}</span>
            <span class="text-xs text-brand-muted dark:text-brand-muted-dark">{{ f.type }}{{ f.readonly ? ' · read-only' : '' }}</span>
          </span>
          <textarea
            v-if="f.json"
            v-model="f.draft"
            :readonly="f.readonly"
            :rows="Math.min(24, f.initial.split('\n').length + 1)"
            spellcheck="false"
            :class="inputClass"
          ></textarea>
          <input v-else v-model="f.draft" :readonly="f.readonly" :class="inputClass" />
        </label>

        <div v-if="section.key === 'replay'" class="mt-2">
          <a
            v-if="data.replay?.storage_url"
            :href="data.replay.storage_url"
            target="_blank"
            rel="noopener noreferrer"
            class="ov text-brand-accent dark:text-brand-accent-dark hover:underline"
          >Open current replay JSON</a>
          <label class="block mt-3 text-sm text-brand-text dark:text-brand-text-dark">
            <span class="font-bold">Replace replay file</span>
            <span class="text-xs text-brand-muted dark:text-brand-muted-dark"> · .json or gzipped .json, re-uploaded by the replay mover</span>
            <input type="file" accept=".json,.gz,application/json" class="block mt-1" @change="replayFile = $event.target.files[0] || null" />
          </label>
        </div>
      </section>

      <p v-if="saveError" class="text-sm text-brand-accent dark:text-brand-accent-dark mb-3 whitespace-pre-wrap">{{ saveError }}</p>
      <button
        type="submit"
        :disabled="saving || !hasChanges"
        class="ov min-h-[44px] px-5 text-white bg-brand-accent dark:bg-brand-accent-dark hover:opacity-85 disabled:opacity-40"
      >{{ saving ? 'Saving…' : 'Save changes…' }}</button>
    </form>

    <ConfirmDialog
      :open="confirming"
      title="Save these changes?"
      :message="confirmMessage"
      confirm-label="Save"
      @confirm="save"
      @cancel="confirming = false"
    />
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useRoute } from 'vue-router'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import { adminGetRace, adminUpdateRace } from '../services/adminService.js'
import { pushToast } from '../stores/toastStore.js'

// key: its field in admin_get_race()'s result and in adminUpdateRace()'s patches.
const SECTIONS = [
  { key: 'race', table: 'races', primaryKey: 'id' },
  { key: 'priv', table: 'races_private', primaryKey: 'race_id', resultKey: 'private' },
  { key: 'replay', table: 'replays', primaryKey: 'race_id' }
]
const inputClass = 'block w-full mt-1 px-2 py-1.5 font-mono text-[13px] bg-brand-surface dark:bg-brand-surface-dark text-brand-text dark:text-brand-text-dark border border-brand-border dark:border-brand-border-dark read-only:opacity-60'

const raceId = useRoute().params.raceId
const data = ref(null)
const fields = ref([])
const replayFile = ref(null)
const loading = ref(true)
const loadError = ref(null)
const saving = ref(false)
const saveError = ref(null)
const confirming = ref(false)

const toDraft = (value, json) => (value == null ? '' : json ? JSON.stringify(value, null, 2) : String(value))

const fieldsBySection = computed(() =>
  Object.fromEntries(SECTIONS.map(s => [s.key, fields.value.filter(f => f.section === s.key)]))
)
const changed = computed(() => fields.value.filter(f => f.draft !== f.initial))
const hasChanges = computed(() => changed.value.length > 0 || !!replayFile.value)
const confirmMessage = computed(() => {
  const names = changed.value.map(f => `${SECTIONS.find(s => s.key === f.section).table}.${f.name}`)
  if (replayFile.value) names.push(`replay file → ${replayFile.value.name}`)
  return `This writes straight to the database: ${names.join(', ')}.`
})

async function load() {
  loading.value = true
  loadError.value = null
  try {
    data.value = await adminGetRace(raceId)
    if (!data.value) throw new Error('Race not found')
    fields.value = SECTIONS.flatMap(s => {
      const row = data.value[s.resultKey ?? s.key]
      if (!row) return []
      return data.value.columns[s.table].map(c => {
        const json = c.type === 'jsonb' || c.type === 'json'
        const initial = toDraft(row[c.name], json)
        return { section: s.key, name: c.name, type: c.type, json, readonly: c.generated || c.name === s.primaryKey, initial, draft: initial }
      })
    })
    replayFile.value = null
  } catch (err) {
    loadError.value = err.message || 'Failed to load race'
  } finally {
    loading.value = false
  }
}

// Changed fields as { race, priv, replay } patches; throws naming the first bad JSON field.
function buildPatches() {
  const patches = {}
  for (const f of changed.value) {
    let value = null
    if (f.draft.trim() !== '') {
      try {
        value = f.json ? JSON.parse(f.draft) : f.draft
      } catch (err) {
        throw new Error(`${f.name}: ${err.message}`)
      }
    }
    patches[f.section] = { ...patches[f.section], [f.name]: value }
  }
  return patches
}

// Base64 of the gzipped file; plain JSON is checked, then gzipped here.
async function replayBase64(file) {
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer())
  let gz = file
  if (!(head[0] === 0x1f && head[1] === 0x8b)) {
    JSON.parse(await file.text())
    gz = await new Response(file.stream().pipeThrough(new CompressionStream('gzip'))).blob()
  }
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(gz)
  })
  return dataUrl.slice(dataUrl.indexOf(',') + 1)
}

function askToSave() {
  saveError.value = null
  try {
    buildPatches()
  } catch (err) {
    saveError.value = err.message
    return
  }
  confirming.value = true
}

async function save() {
  confirming.value = false
  saving.value = true
  saveError.value = null
  try {
    const patches = buildPatches()
    if (replayFile.value) patches.replayRaw = await replayBase64(replayFile.value)
    await adminUpdateRace(raceId, patches)
    pushToast('Race saved', 'success')
    await load()
  } catch (err) {
    saveError.value = err.message || 'Failed to save'
  } finally {
    saving.value = false
  }
}

load()
</script>
