<template>
  <DriverScope :user-id="userId" class="wide-table-page max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
    <p v-if="loading" class="font-body text-[15px] text-brand-muted dark:text-brand-muted-dark">Loading…</p>

    <div v-else-if="!track">
      <p class="font-body text-[15px] text-brand-muted dark:text-brand-muted-dark">Track not found.</p>
      <router-link :to="`${basePath}/tracks`" class="text-brand-accent text-sm hover:underline">← Back to tracks</router-link>
    </div>

    <div v-else>
      <!-- Hero banner -->
      <img
        v-if="track"
        :src="trackImage"
        :alt="track.name"
        class="w-full h-28 sm:h-40 object-cover border border-brand-border dark:border-brand-border-dark mb-4 cursor-pointer grayscale hover:opacity-90 transition-opacity"
        @click="openImageModal"
      />

      <!-- Track header row -->
      <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-4">
        <div class="min-w-0 flex-1">
          <h1 class="font-heading font-normal tracking-normal leading-none text-display-lg text-brand-text dark:text-brand-text-dark">
            <em class="signal">{{ track.name }}</em>
          </h1>
          <div class="flex flex-wrap gap-2 mt-3">
            <router-link
              v-for="v in track.track_variations"
              :key="v.id"
              :to="`${basePath}/track/${track.slug}/${v.slug}`"
              class="flex items-center gap-2 min-h-[44px] px-4 text-xs border"
              :class="v.id === currentVariation.id
                ? 'bg-brand-accent dark:bg-brand-accent-dark text-white border-brand-accent dark:border-brand-accent-dark'
                : 'border-brand-border dark:border-brand-border-dark text-brand-muted dark:text-brand-muted-dark hover:border-brand-accent'"
            >
              <img
                :src="variationImageUrl(track.slug, v.slug)"
                alt=""
                aria-hidden="true"
                class="w-8 h-6 object-contain map-art"
                loading="lazy"
              />
              <span>{{ v.name }}</span>
            </router-link>
          </div>
        </div>

        <div v-if="isOwnView" class="flex gap-2 w-full sm:w-auto sm:self-start shrink-0">
          <button
            type="button"
            class="flex-1 sm:flex-none min-h-[44px] font-display font-bold text-[13px] bg-brand-accent dark:bg-brand-accent-dark text-white px-6 hover:opacity-85 active:opacity-70 transition-opacity"
            @click="onAddRow"
          >
            + Add race
          </button>
        </div>
      </div>

      <!-- Your own track notes and annotations, on any log you're viewing —
           they're private, and only ever load and save as yours. -->
      <p v-if="isSignedIn && !isOwnView" class="ov text-brand-muted dark:text-brand-muted-dark mb-2">Your notes &amp; annotations — only you can see these</p>

      <!-- Track Notes (private — stored on your goal for this variation) -->
      <div v-if="isSignedIn" class="mb-8 rule-top pt-4">
        <div v-if="!notesEditMode" class="flex items-start gap-2">
          <div
            v-if="trackNotesHtml"
            class="flex-1 text-sm prose prose-sm dark:prose-invert max-w-none"
            v-html="trackNotesHtml"
          />
          <p
            v-else
            class="flex-1 font-body text-[15px] text-brand-muted dark:text-brand-muted-dark italic"
          >Add notes about this track…</p>
          <button
            type="button"
            class="text-brand-muted dark:text-brand-muted-dark hover:text-brand-accent shrink-0 mt-0.5"
            title="Edit notes"
            @click="startEditNotes"
          >
            <span class="w-4 h-4 inline-block" v-html="editIcon"></span>
          </button>
        </div>
        <div v-else class="flex flex-col gap-2">
          <textarea
            ref="notesTextarea"
            v-model="notesInput"
            rows="4"
            class="w-full text-sm rounded border border-brand-border dark:border-brand-border-dark bg-brand-bg dark:bg-brand-bg-dark text-brand-text dark:text-brand-text-dark px-2 py-1.5 resize-y focus:outline-none focus:ring-1 focus:ring-brand-accent"
            placeholder="Notes about this track…"
          />
          <div class="flex gap-2 justify-end">
            <button
              type="button"
              class="px-3 py-1 text-sm rounded border border-brand-border dark:border-brand-border-dark hover:border-brand-secondary dark:hover:border-brand-secondary-dark"
              @click="cancelEditNotes"
            >Cancel</button>
            <button
              type="button"
              class="font-display font-black uppercase tracking-widest bg-brand-accent text-white px-4 py-1 rounded-none hover:opacity-85 active:opacity-70 transition-opacity text-sm"
              @click="saveNotes"
            >Save</button>
          </div>
        </div>
      </div>

      <!-- Turn Annotations (private) -->
      <VariationAnnotations
        v-if="currentVariation && isSignedIn"
        :image-url="variationMapImage"
        :alt="currentVariation.name"
        :track-slug="track.slug"
        :variation-slug="currentVariation.slug"
        :ring-label="`${track.name} — ${currentVariation.name}`"
        :annotations="annotations"
        @save="onSaveAnnotations"
      />

      <VehicleBestLapChart :races="statRaces" :vehicles="vehicles" />

      <div class="grid grid-cols-2 gap-6 mb-8" :class="{ 'lg:grid-cols-4': isOwnView }">
        <div class="rule-top pt-3">
          <div class="ov text-brand-muted dark:text-brand-muted-dark">{{ isCommunity ? 'Best lap' : 'Personal best' }}</div>
          <div class="font-display font-black tracking-tightest text-display-sm tabular text-brand-text dark:text-brand-text-dark mt-2">{{ pbDisplay }}</div>
          <router-link
            v-if="isCommunity && bestRace"
            :to="`/${bestRace.user_id}/track/${track.slug}/${currentVariation.slug}`"
            class="text-xs text-brand-muted dark:text-brand-muted-dark hover:text-brand-accent dark:hover:text-brand-accent-dark"
          >by {{ bestRace.driverName }}</router-link>
        </div>
        <div v-if="isOwnView" class="rule-top pt-3">
          <div class="ov text-brand-muted dark:text-brand-muted-dark">Goal lap time</div>
          <div class="mt-2">
            <LapTimeInput v-model="goalInputMs" @blur="onSaveGoal" />
          </div>
        </div>
        <div v-if="isOwnView" class="pt-3 border-t-2 border-brand-accent dark:border-brand-accent-dark">
          <div class="ov text-brand-accent dark:text-brand-accent-dark">Gap to goal</div>
          <div class="font-display font-black tracking-tightest text-display-sm tabular mt-2"
               :class="gapMs != null && gapMs <= 0 ? 'text-brand-good dark:text-brand-good-dark' : 'text-brand-accent dark:text-brand-accent-dark'">
            {{ gapDisplay }}
          </div>
        </div>
        <div class="rule-top pt-3">
          <div class="ov text-brand-muted dark:text-brand-muted-dark">Races here</div>
          <div class="font-display font-black tracking-tightest text-display-sm tabular text-brand-text dark:text-brand-text-dark mt-2">{{ statRaces.length }}{{ hasMore ? '+' : '' }}</div>
        </div>
      </div>

      <!-- Placement rates describe one driver's results; across everyone
           they'd just average strangers together, so community mode skips them. -->
      <div v-if="!isCommunity" class="grid grid-cols-3 gap-6">
        <div class="rule-top pt-3">
          <div class="ov text-brand-muted dark:text-brand-muted-dark">Top 3 finishes</div>
          <div class="font-display font-black tracking-tightest text-display-sm tabular text-brand-text dark:text-brand-text-dark mt-2">{{ top3Rate.pct }}</div>
          <div class="text-xs tabular text-brand-muted dark:text-brand-muted-dark mt-1">{{ top3Rate.count }} / {{ top3Rate.total }}</div>
        </div>
        <div class="rule-top pt-3">
          <div class="ov text-brand-muted dark:text-brand-muted-dark">Top 5 finishes</div>
          <div class="font-display font-black tracking-tightest text-display-sm tabular text-brand-text dark:text-brand-text-dark mt-2">{{ top5Rate.pct }}</div>
          <div class="text-xs tabular text-brand-muted dark:text-brand-muted-dark mt-1">{{ top5Rate.count }} / {{ top5Rate.total }}</div>
        </div>
        <div class="rule-top pt-3">
          <div class="ov text-brand-muted dark:text-brand-muted-dark">Top 10 finishes</div>
          <div class="font-display font-black tracking-tightest text-display-sm tabular text-brand-text dark:text-brand-text-dark mt-2">{{ top10Rate.pct }}</div>
          <div class="text-xs tabular text-brand-muted dark:text-brand-muted-dark mt-1">{{ top10Rate.count }} / {{ top10Rate.total }}</div>
        </div>
      </div>
      <p v-if="!isCommunity" class="text-xs text-brand-muted dark:text-brand-muted-dark italic mt-2 mb-12">
        Excludes lone races (a race with a roster, but only one racer) and races with no place logged.
      </p>
      <div v-else class="mb-12"></div>

      <!-- Mobile filter drawer — the table's column-header filters have
           nowhere to live once the table becomes cards, so they're
           reproduced here (inline, not popup) behind a side tab. -->
      <FilterDrawer>
        <SortMenu :columns="sortableColumns" :sort="sort" />
        <ColumnFilterMenu v-if="isCommunity" inline label="Driver" v-model="columnFilters.driver" :options="driverOptions" />
        <ColumnFilterMenu inline label="Vehicle" v-model="columnFilters.vehicle" :options="vehicleOptions" />
        <ColumnFilterMenu inline label="Class (PI)" v-model="columnFilters.pi" :options="piOptions">
          <template #option="{ option }"><PerformanceIndexBadge :value="option.value" /></template>
        </ColumnFilterMenu>
        <ColumnFilterMenu inline label="Tune" v-model="columnFilters.tuning" :options="tuningOptions" />
        <ColumnFilterMenu inline label="Place" v-model="columnFilters.place" :options="placeOptions" />
        <ColumnFilterMenu v-if="isSignedIn" inline label="Favorites" v-model="columnFilters.favorite" :options="favoriteOptions" />
        <ColumnFilterMenu
          inline
          label="Columns"
          heading="Columns to Display"
          :searchable="false"
          v-model="columnVisibility.state.hidden"
          exclude
          :options="columnOptions"
        />
      </FilterDrawer>

      <div>
        <div class="flex items-end justify-between border-b-2 border-brand-strong dark:border-brand-strong-dark pb-2.5 mb-1">
          <h2 class="font-heading font-normal tracking-normal leading-none text-display-sm text-brand-text dark:text-brand-text-dark">
            Logged races
          </h2>
          <div class="hidden lg:flex items-center gap-3">
            <span class="ov text-brand-muted dark:text-brand-muted-dark">{{ filteredRaces.length }} at this variation</span>
            <ColumnFilterMenu
              label="Columns"
              heading="Columns to Display"
              title="Filter Columns"
              :icon="columnsIcon"
              icon-size="w-5 h-5"
              :searchable="false"
              :highlight-when-active="false"
              v-model="columnVisibility.state.hidden"
              exclude
              :options="columnOptions"
            />
          </div>
          <span class="lg:hidden ov text-brand-muted dark:text-brand-muted-dark">{{ filteredRaces.length }} at this variation</span>
        </div>

        <!-- Card layout (mobile) -->
        <div class="lg:hidden">
          <RaceRow
            v-for="race in sortedRaces"
            :key="race.id"
            layout="card"
            :race="race"
            :vehicles="vehicles"
            :goal-lap-time-ms="goalLapTimeMs"
            :personal-best-ms="personalBestMs"
            :visible-columns="visibleColumnKeys"
            :read-only="!isOwnRace(race)"
            :driver-path-suffix="`/track/${track.slug}/${currentVariation.slug}`"
            :favoritable="isSignedIn"
            @update="onUpdateRace"
            @delete="onDeleteRace"
          />
          <p v-if="!races.length" class="py-6 text-center font-body text-[15px] text-brand-muted dark:text-brand-muted-dark">
            <template v-if="isOwnView">No races{{ classSuffix }} yet — click <span class="font-semibold">+ Add Race</span> to log one.</template>
            <template v-else-if="isCommunity">No one has logged a race{{ classSuffix }} here yet.</template>
            <template v-else>No races logged{{ classSuffix }} here yet.</template>
          </p>
          <p v-else-if="!filteredRaces.length" class="py-6 text-center font-body text-[15px] text-brand-muted dark:text-brand-muted-dark">
            No races match the current filter.
            <button type="button" class="text-brand-accent dark:text-brand-accent-dark underline" @click="resetColumnFilters">Clear filters</button>
          </p>
        </div>

        <!-- Table layout (desktop) — no scroll box of its own; a table too
             wide for the page widens the page instead (see .wide-table-page). -->
        <div class="hidden lg:block">
          <table class="min-w-full text-sm">
            <thead class="text-left ov ov-lg text-brand-accent dark:text-brand-accent-dark">
              <tr>
                <th v-if="isSignedIn" class="w-px py-2 pl-0 pr-2">
                  <span class="flex w-5 justify-center">
                    <ColumnFilterMenu label="Favorites" :icon="columnFilters.favorite.length ? starFillIcon : starIcon" icon-size="w-4 h-4" v-model="columnFilters.favorite" :options="favoriteOptions" />
                  </span>
                </th>
                <th v-if="isShown('when')" class="py-2.5 pl-0 pr-3">
                  <button type="button" class="group inline-flex items-center gap-1 hover:text-brand-text dark:hover:text-brand-text-dark" :title="sort.titleFor('when', 'Date')" :aria-label="sort.titleFor('when', 'Date')" @click="sort.toggle('when')">
                    Date
                    <SortCaret :direction="sort.directionFor('when')" />
                  </button>
                </th>
                <th v-if="isShown('driver')" class="py-2 pr-3">
                  <span class="inline-flex items-center gap-1">
                    <button type="button" class="group inline-flex items-center gap-1 hover:text-brand-text dark:hover:text-brand-text-dark" :title="sort.titleFor('driver', 'Driver')" :aria-label="sort.titleFor('driver', 'Driver')" @click="sort.toggle('driver')">
                      Driver
                      <SortCaret :direction="sort.directionFor('driver')" />
                    </button>
                    <ColumnFilterMenu label="Driver" icon-size="w-4 h-4" v-model="columnFilters.driver" :options="driverOptions" />
                  </span>
                </th>
                <th v-if="isShown('vehicle')" class="py-2 pr-3">
                  <span class="inline-flex items-center gap-1">
                    <button type="button" class="group inline-flex items-center gap-1 hover:text-brand-text dark:hover:text-brand-text-dark" :title="sort.titleFor('vehicle', 'Vehicle')" :aria-label="sort.titleFor('vehicle', 'Vehicle')" @click="sort.toggle('vehicle')">
                      Vehicle
                      <SortCaret :direction="sort.directionFor('vehicle')" />
                    </button>
                    <ColumnFilterMenu label="Vehicle" icon-size="w-4 h-4" v-model="columnFilters.vehicle" :options="vehicleOptions" />
                  </span>
                </th>
                <th v-if="isShown('pi')" class="py-2 pr-3">
                  <span class="inline-flex items-center gap-1">
                    <button type="button" class="group inline-flex items-center gap-1 hover:text-brand-text dark:hover:text-brand-text-dark" :title="sort.titleFor('pi', 'Class (PI)')" :aria-label="sort.titleFor('pi', 'Class (PI)')" @click="sort.toggle('pi')">
                      Class (PI)
                      <SortCaret :direction="sort.directionFor('pi')" />
                    </button>
                    <ColumnFilterMenu label="Class (PI)" icon-size="w-4 h-4" v-model="columnFilters.pi" :options="piOptions">
                      <template #option="{ option }"><PerformanceIndexBadge :value="option.value" /></template>
                    </ColumnFilterMenu>
                  </span>
                </th>
                <th v-if="isShown('weight')" class="py-2 pr-3 text-right">
                  <button type="button" class="group inline-flex items-center justify-end gap-1 w-full hover:text-brand-text dark:hover:text-brand-text-dark" :title="sort.titleFor('weight', 'Weight')" :aria-label="sort.titleFor('weight', 'Weight')" @click="sort.toggle('weight')">
                    Weight
                    <SortCaret :direction="sort.directionFor('weight')" />
                  </button>
                </th>
                <th v-if="isShown('tune')" class="py-2 pr-3 text-center">
                  <span class="inline-flex items-center justify-center gap-1">
                    <button type="button" class="group inline-flex items-center gap-1 hover:text-brand-text dark:hover:text-brand-text-dark" :title="sort.titleFor('tune', 'Tune')" :aria-label="sort.titleFor('tune', 'Tune')" @click="sort.toggle('tune')">
                      Tune
                      <SortCaret :direction="sort.directionFor('tune')" />
                    </button>
                    <ColumnFilterMenu label="Tune" icon-size="w-4 h-4" v-model="columnFilters.tuning" :options="tuningOptions" />
                  </span>
                </th>
                <th v-if="isShown('assists')" class="py-2 pr-3 text-center">
                  <button type="button" class="group inline-flex items-center justify-center gap-1 w-full hover:text-brand-text dark:hover:text-brand-text-dark" :title="sort.titleFor('assists', 'Assists')" :aria-label="sort.titleFor('assists', 'Assists')" @click="sort.toggle('assists')">
                    Assists
                    <SortCaret :direction="sort.directionFor('assists')" />
                  </button>
                </th>
                <th v-if="isShown('parts')" class="w-px py-2 pr-3 text-center whitespace-nowrap">Parts</th>
                <th v-if="isShown('place')" class="py-2 pr-3 text-center">
                  <span class="inline-flex items-center justify-center gap-1">
                    <button type="button" class="group inline-flex items-center gap-1 hover:text-brand-text dark:hover:text-brand-text-dark" :title="sort.titleFor('place', 'Place')" :aria-label="sort.titleFor('place', 'Place')" @click="sort.toggle('place')">
                      Place
                      <SortCaret :direction="sort.directionFor('place')" />
                    </button>
                    <ColumnFilterMenu label="Place" icon-size="w-4 h-4" v-model="columnFilters.place" :options="placeOptions" />
                  </span>
                </th>
                <th v-if="isShown('laps')" class="py-2 pr-3 text-center">
                  <button type="button" class="group inline-flex items-center justify-center gap-1 w-full hover:text-brand-text dark:hover:text-brand-text-dark" :title="sort.titleFor('laps', 'Laps')" :aria-label="sort.titleFor('laps', 'Laps')" @click="sort.toggle('laps')">
                    Laps
                    <SortCaret :direction="sort.directionFor('laps')" />
                  </button>
                </th>
                <th v-if="isShown('lap')" class="py-2 pr-3">
                  <button type="button" class="group inline-flex items-center gap-1 hover:text-brand-text dark:hover:text-brand-text-dark" :title="sort.titleFor('lap', 'Lap time')" :aria-label="sort.titleFor('lap', 'Lap time')" @click="sort.toggle('lap')">
                    Lap time
                    <SortCaret :direction="sort.directionFor('lap')" />
                  </button>
                </th>
                <th v-if="isShown('gap')" class="py-2 pr-3">
                  <button type="button" class="group inline-flex items-center gap-1 hover:text-brand-text dark:hover:text-brand-text-dark" :title="sort.titleFor('gap', 'Δ goal')" :aria-label="sort.titleFor('gap', 'Δ goal')" @click="sort.toggle('gap')">
                    Δ goal
                    <SortCaret :direction="sort.directionFor('gap')" />
                  </button>
                </th>
                <th v-if="isShown('total')" class="py-2 pr-3">
                  <button type="button" class="group inline-flex items-center gap-1 hover:text-brand-text dark:hover:text-brand-text-dark" :title="sort.titleFor('total', 'Total time')" :aria-label="sort.titleFor('total', 'Total time')" @click="sort.toggle('total')">
                    Total time
                    <SortCaret :direction="sort.directionFor('total')" />
                  </button>
                </th>
                <th class="py-2 pr-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              <RaceRow
                v-for="race in sortedRaces"
                :key="race.id"
                :race="race"
                :vehicles="vehicles"
                :goal-lap-time-ms="goalLapTimeMs"
                :personal-best-ms="personalBestMs"
                :visible-columns="visibleColumnKeys"
                :read-only="!isOwnRace(race)"
                :driver-path-suffix="`/track/${track.slug}/${currentVariation.slug}`"
                :favoritable="isSignedIn"
                @update="onUpdateRace"
                @delete="onDeleteRace"
              />
              <tr v-if="!races.length">
                <td :colspan="tableColspan" class="py-6 text-center font-body text-[15px] text-brand-muted dark:text-brand-muted-dark">
                  <template v-if="isOwnView">No races{{ classSuffix }} yet — click <span class="font-semibold">+ Add Race</span> to log one.</template>
                  <template v-else-if="isCommunity">No one has logged a race{{ classSuffix }} here yet.</template>
                  <template v-else>No races logged{{ classSuffix }} here yet.</template>
                </td>
              </tr>
              <tr v-else-if="!filteredRaces.length">
                <td :colspan="tableColspan" class="py-6 text-center font-body text-[15px] text-brand-muted dark:text-brand-muted-dark">
                  No races match the current filter.
                  <button type="button" class="text-brand-accent dark:text-brand-accent-dark underline" @click="resetColumnFilters">Clear filters</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="hasMore" class="mt-6 flex justify-center">
          <button
            type="button"
            class="ov min-h-[44px] px-6 border border-brand-border dark:border-brand-border-dark text-brand-text dark:text-brand-text-dark hover:border-brand-accent dark:hover:border-brand-accent-dark disabled:opacity-50"
            :disabled="loadingMore"
            @click="loadMoreRaces"
          >{{ loadingMore ? 'Loading…' : `Load ${COMMUNITY_PAGE_SIZE} older races` }}</button>
        </div>
      </div>
    </div>
  </DriverScope>

  <!-- Hero image modal -->
  <Teleport to="body">
    <div
      v-if="showImageModal"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
      @click.self="closeImageModal"
    >
      <div class="relative max-w-4xl w-full mx-4">
        <button
          type="button"
          class="absolute -top-8 right-0 text-white/80 hover:text-white"
          aria-label="Close"
          @click="closeImageModal"
        >
          <span class="w-6 h-6 inline-block" v-html="closeIcon"></span>
        </button>
        <img
          :src="trackImage"
          :alt="track && track.name"
          class="w-full max-h-[85vh] object-contain rounded"
        />
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { useRoute } from 'vue-router'
import RaceRow from '../components/RaceRow.vue'
import DriverScope from '../components/DriverScope.vue'
import VehicleBestLapChart from '../components/VehicleBestLapChart.vue'
import VariationAnnotations from '../components/VariationAnnotations.vue'
import ColumnFilterMenu from '../components/ColumnFilterMenu.vue'
import FilterDrawer from '../components/FilterDrawer.vue'
import PerformanceIndexBadge from '../components/PerformanceIndexBadge.vue'
import { getTrackBySlug, findVariation } from '../services/trackService.js'
import { getVehicles } from '../services/vehicleService.js'
import { getRacesByVariation, getCommunityRaces, COMMUNITY_PAGE_SIZE, updateRace, deleteRace } from '../services/raceService.js'
import { getGoalForVariation, upsertGoal } from '../services/goalService.js'
import { getAnnotationsForVariation, saveAnnotations } from '../services/annotationService.js'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import { authStore } from '../stores/authStore.js'
import { prefsStore } from '../stores/prefsStore.js'
import { pushToast } from '../stores/toastStore.js'
import editIcon from '../assets/icons/edit.svg?raw'
import closeIcon from '../assets/icons/close-filled.svg?raw'
import { quickAddStore, setOnRaceSaved, clearOnRaceSaved, openQuickAdd } from '../stores/quickAddStore.js'
import { formatMsToTime, formatDelta } from '../utils/timeFormat.js'
import LapTimeInput from '../components/LapTimeInput.vue'
import { trackImageUrl, variationImageUrl } from '../utils/imageUrl.js'
import { useEventListener } from '../composables/useEventListener.js'
import { buildOptions, sortOptions, FAVORITE_OPTION_LABELS } from '../utils/filterOptions.js'
import { createColumnVisibility } from '../utils/columnVisibility.js'
import { createSortState, sortRows } from '../utils/sortState.js'
import { useUrlFilters, useUrlSort } from '../utils/urlFilters.js'
import { placementRate } from '../utils/raceStats.js'
import { formatAssists } from '../utils/assistsFormat.js'
import columnsIcon from '../assets/icons/columns.svg?raw'
import starIcon from '../assets/icons/star.svg?raw'
import starFillIcon from '../assets/icons/star-fill.svg?raw'
import { isFavorite } from '../stores/favoritesStore.js'
import SortCaret from '../components/SortCaret.vue'
import SortMenu from '../components/SortMenu.vue'

const route = useRoute()

// Whose races these are — from the /<userId>/track/... URL. The goal tiles
// render (and races are editable) only when that's you; your own track
// notes and annotations show on any log while you're signed in.
const userId = computed(() => route.params.userId)
const isOwnView = computed(() => !!userId.value && authStore.user?.id === userId.value)
// Track notes and annotations are always the viewer's own, on any log.
const isSignedIn = computed(() => !!authStore.user)
// Your own races can be edited wherever they show up, the community page
// included — RLS refuses an edit or delete of anyone else's regardless.
function isOwnRace(race) {
  return !!authStore.user && race.user_id === authStore.user.id
}
// /community/track/...: every public driver's races at this variation.
const isCommunity = computed(() => route.meta.scope === 'community')
// Where variation/back links point: this driver's pages, or the community ones.
const basePath = computed(() => isCommunity.value ? '/community' : `/${userId.value}`)
// The nav's car-class filter narrows every race shown here; " in class C"
// for the empty states while it's on.
const classSuffix = computed(() => prefsStore.piClass ? ` in class ${prefsStore.piClass}` : '')

const TABLE_COLUMNS = [
  { key: 'when', label: 'Date' },
  { key: 'driver', label: 'Driver' },
  { key: 'vehicle', label: 'Vehicle' },
  { key: 'pi', label: 'Class (PI)' },
  { key: 'weight', label: 'Weight' },
  { key: 'tune', label: 'Tune' },
  { key: 'assists', label: 'Assists' },
  { key: 'parts', label: 'Parts' },
  { key: 'place', label: 'Place' },
  { key: 'laps', label: 'Laps' },
  { key: 'lap', label: 'Lap time' },
  { key: 'gap', label: 'Δ goal' },
  { key: 'total', label: 'Total time' }
  // 'Actions' is intentionally left out — it's always shown, since hiding it
  // would remove the row's only in-table way to edit/delete a race.
]
// Δ goal needs your goal, so it doesn't exist on another driver's page —
// not as a column, nor in the column picker. (Notes show in the expanded row.)
// Driver only exists on the community page, where rows come from many drivers.
const OWNER_ONLY_COLUMNS = ['gap']
const COMMUNITY_ONLY_COLUMNS = ['driver']
const availableColumns = computed(() => TABLE_COLUMNS.filter(c => (
  (isOwnView.value || !OWNER_ONLY_COLUMNS.includes(c.key)) &&
  (isCommunity.value || !COMMUNITY_ONLY_COLUMNS.includes(c.key))
)))
const columnOptions = computed(() => availableColumns.value.map(c => ({ value: c.key, label: c.label })))
// Shown only on a first-ever visit, before the column picker has written
// anything to localStorage — after that, whatever the user has chosen wins.
const DEFAULT_HIDDEN_COLUMNS = ['weight', 'tune', 'gap', 'assists', 'parts']
const columnVisibility = createColumnVisibility('wreckfest:columns:trackDetail', TABLE_COLUMNS.map(c => c.key), DEFAULT_HIDDEN_COLUMNS)
const visibleColumnKeys = computed(() => availableColumns.value.map(c => c.key).filter(columnVisibility.isVisible))
// Whether a column's header renders — must agree with what RaceRow renders
// (it gets visibleColumnKeys), so owner-/community-only columns can't leave a
// header with no cells under it.
function isShown(key) {
  return visibleColumnKeys.value.includes(key)
}
// Every visible column, plus Actions, plus the favorite star's when signed in.
const tableColspan = computed(() => visibleColumnKeys.value.length + 1 + (isSignedIn.value ? 1 : 0))
const sort = createSortState()
useUrlSort(sort.state)
// Feeds the mobile filter drawer's SortMenu — only currently-visible,
// sortable columns (Notes and Parts aren't sortable, and a hidden column
// shouldn't be pickable either).
const UNSORTABLE_COLUMNS = ['parts']
const sortableColumns = computed(() => availableColumns.value.filter(c => !UNSORTABLE_COLUMNS.includes(c.key) && columnVisibility.isVisible(c.key)))

const loading = ref(true)
const track = ref(null)
const currentVariation = ref(null)
const vehicles = ref([])
const races = ref([])
const goal = ref(null)
const goalInputMs = ref(null)
const annotations = ref([])
const showImageModal = ref(false)
const notesEditMode = ref(false)
const notesInput = ref('')
const notesTextarea = ref(null)

const columnFilters = ref({ driver: [], vehicle: [], pi: [], tuning: [], place: [], favorite: [] })
useUrlFilters(columnFilters)
// Community mode pages through races COMMUNITY_PAGE_SIZE at a time, like /community/races.
const hasMore = ref(false)
const loadingMore = ref(false)
let fetchedCount = 0

// Non-reactive: just tracks whether *this page* was the one that opened the
// quick-add modal, so its "saved" callback below only refreshes races when
// closing a modal it opened itself (not one opened from somewhere else).
let quickAddOpenedHere = false

const trackImage = computed(() => track.value ? trackImageUrl(track.value.slug) : '')
const goalLapTimeMs = computed(() => goal.value ? goal.value.goal_lap_time_ms : null)
const personalBestMs = computed(() => {
  // A 0 lap_time_ms means no completed lap was recorded (same convention
  // VehicleBestLapChart.vue uses), not an actual zero-millisecond lap — treat it
  // like a missing time rather than letting it win every "personal best".
  const valid = statRaces.value.map(r => r.lap_time_ms).filter(v => !!v)
  if (!valid.length) return null
  return Math.min(...valid)
})
// The race that set the best lap — community mode credits its driver.
const bestRace = computed(() => (
  personalBestMs.value == null ? null : statRaces.value.find(r => r.lap_time_ms === personalBestMs.value)
))
const pbDisplay = computed(() => personalBestMs.value != null ? formatMsToTime(personalBestMs.value) : '—')
const gapMs = computed(() => {
  if (personalBestMs.value == null || goalLapTimeMs.value == null) return null
  return personalBestMs.value - goalLapTimeMs.value
})
const gapDisplay = computed(() => gapMs.value == null ? '—' : formatDelta(gapMs.value))
const trackNotes = computed(() => goal.value ? (goal.value.notes || '') : '')
const trackNotesHtml = computed(() => trackNotes.value ? DOMPurify.sanitize(marked.parse(trackNotes.value)) : '')
const variationMapImage = computed(() => (
  track.value && currentVariation.value
    ? variationImageUrl(track.value.slug, currentVariation.value.slug)
    : ''
))

// These mirror RaceRow's own display fallbacks exactly (`??` for tuning,
// `||` for place, and vehicle lookup falling back to '—' for both a null
// vehicle_id and one that no longer resolves against `vehicles`), so a race
// bucketed under "—" here is always one that visually shows "—" in the table.
// Filter keys are readable strings, since they end up in the URL (useUrlFilters).
function vehicleLabel(race) {
  const v = vehicles.value.find(x => x.id === race.vehicle_id)
  return v ? v.name : '—'
}
function piKey(race) {
  return race.performance_index != null ? String(race.performance_index) : '—'
}
function tuneKey(race) {
  // `tuning` is a numeric slider-config code (see RaceForm.vue), not text —
  // stringify it so it sorts/compares consistently with the other columns.
  return race.tuning != null ? String(race.tuning) : '—'
}
function placeKey(race) {
  return race.place ? String(race.place) : '—'
}
function driverKey(race) {
  return race.driverName
}
function favoriteKey(race) {
  return isFavorite(race.id) ? 'favorite' : 'other'
}

// One value-getter per sortable column (everything but Notes/Parts/Actions), fed
// to sortRows() — each returns either a number (or a date's timestamp) or a
// display string, so sortRows can compare by the right datatype instead of
// always doing a string compare.
function lapCountValue(race) {
  if (race.lap_count != null) return race.lap_count
  if (Array.isArray(race.lap_times_ms)) return race.lap_times_ms.length
  return null
}
const SORT_VALUE_GETTERS = {
  when: race => new Date(race.datetime).getTime(),
  driver: race => race.driverName,
  vehicle: vehicleLabel,
  pi: race => race.performance_index,
  weight: race => race.vehicle_weight_kg,
  tune: race => race.tuning,
  assists: race => formatAssists(race.assists),
  place: race => race.place,
  laps: lapCountValue,
  // 0 = no time recorded: null sorts it last
  lap: race => race.lap_time_ms || null,
  gap: race => (race.lap_time_ms && goalLapTimeMs.value != null) ? race.lap_time_ms - goalLapTimeMs.value : null,
  total: race => race.total_time_ms || null
}

// Matches a race against every column filter except `exceptKey` — used to
// build each column's own option list off what's visible once every *other*
// filter is applied (real cross-filtering, like Excel's AutoFilter), while
// never narrowing a column by its own selection so its own checked/unchecked
// values don't vanish from its own list.
function matchesFilters(race, exceptKey) {
  const f = columnFilters.value
  if (exceptKey !== 'driver' && (f.driver.length && !f.driver.includes(driverKey(race)))) return false
  if (exceptKey !== 'vehicle' && (f.vehicle.length && !f.vehicle.includes(vehicleLabel(race)))) return false
  if (exceptKey !== 'pi' && (f.pi.length && !f.pi.includes(piKey(race)))) return false
  if (exceptKey !== 'tuning' && (f.tuning.length && !f.tuning.includes(tuneKey(race)))) return false
  if (exceptKey !== 'place' && (f.place.length && !f.place.includes(placeKey(race)))) return false
  if (exceptKey !== 'favorite' && (f.favorite.length && !f.favorite.includes(favoriteKey(race)))) return false
  return true
}

const driverOptions = computed(() => sortOptions(
  buildOptions(races.value.filter(r => matchesFilters(r, 'driver')), driverKey, race => race.driverName)
))
const vehicleOptions = computed(() => sortOptions(
  buildOptions(races.value.filter(r => matchesFilters(r, 'vehicle')), vehicleLabel, vehicleLabel)
))
const piOptions = computed(() => sortOptions(
  buildOptions(
    races.value.filter(r => matchesFilters(r, 'pi')),
    piKey,
    race => race.performance_index != null ? String(race.performance_index) : '—'
  ),
  { numeric: true }
))
const tuningOptions = computed(() => sortOptions(
  buildOptions(races.value.filter(r => matchesFilters(r, 'tuning')), tuneKey, tuneKey),
  { numeric: true }
))
const placeOptions = computed(() => sortOptions(
  buildOptions(races.value.filter(r => matchesFilters(r, 'place')), placeKey, placeKey),
  { numeric: true }
))

const favoriteOptions = computed(() => sortOptions(
  buildOptions(races.value.filter(r => matchesFilters(r, 'favorite')), favoriteKey, r => FAVORITE_OPTION_LABELS[favoriteKey(r)])
))

const filteredRaces = computed(() => races.value.filter(race => matchesFilters(race)))
const sortedRaces = computed(() => sortRows(filteredRaces.value, sort.state, SORT_VALUE_GETTERS))

// Stats and the chart skip races with no vehicle_id (modded cars, invalid races).
const statRaces = computed(() => filteredRaces.value.filter(r => r.vehicle_id))

const top3Rate = computed(() => placementRate(statRaces.value, 3))
const top5Rate = computed(() => placementRate(statRaces.value, 5))
const top10Rate = computed(() => placementRate(statRaces.value, 10))

function resetColumnFilters() {
  columnFilters.value = { driver: [], vehicle: [], pi: [], tuning: [], place: [], favorite: [] }
}

// Switching variation or class mid-load starts another load; only the newest
// one lands (and an older page from loadMoreRaces() is dropped).
let loadToken = 0
async function loadRaces() {
  const token = ++loadToken
  const piClass = prefsStore.piClass
  if (isCommunity.value) {
    const page = await getCommunityRaces({ variationId: currentVariation.value.id, piClass, light: true })
    if (token !== loadToken) return
    races.value = page
    fetchedCount = page.length
    hasMore.value = page.length === COMMUNITY_PAGE_SIZE
    return
  }
  const rows = await getRacesByVariation(currentVariation.value.id, userId.value, { piClass })
  if (token !== loadToken) return
  races.value = rows
  hasMore.value = false
}
// Same offset paging (and overlap de-dupe) as RacesPage's loadMore().
async function loadMoreRaces() {
  loadingMore.value = true
  const token = loadToken
  try {
    const page = await getCommunityRaces({ variationId: currentVariation.value.id, piClass: prefsStore.piClass, offset: fetchedCount, light: true })
    if (token !== loadToken) return
    const seen = new Set(races.value.map(r => r.id))
    races.value = races.value.concat(page.filter(r => !seen.has(r.id)))
    fetchedCount += page.length
    hasMore.value = page.length === COMMUNITY_PAGE_SIZE
  } catch (err) {
    pushToast(err.message || 'Failed to load older races', 'error')
  } finally {
    loadingMore.value = false
  }
}
// Goals and annotations are RLS-scoped to the signed-in user, so these always
// fetch *yours*, even on another driver's page — where only your track notes
// and annotations show, but your goal must still load so saving notes keeps it.
async function loadGoal() {
  goal.value = isSignedIn.value ? await getGoalForVariation(currentVariation.value.id) : null
  goalInputMs.value = goal.value ? goal.value.goal_lap_time_ms : null
}
async function loadAnnotations() {
  annotations.value = isSignedIn.value ? await getAnnotationsForVariation(currentVariation.value.id) : []
}
async function loadAll() {
  loading.value = true
  const slug = route.params.trackSlug
  const variationSlug = route.params.variationSlug
  try {
    const [trackData, vehicleList] = await Promise.all([
      getTrackBySlug(slug),
      getVehicles()
    ])
    track.value = trackData
    vehicles.value = vehicleList
    currentVariation.value = findVariation(trackData, variationSlug)
    if (!currentVariation.value) {
      pushToast('Variation not found', 'error')
      return
    }
    quickAddStore.currentPageVariationId = currentVariation.value.id
    await Promise.all([loadRaces(), loadGoal(), loadAnnotations()])
  } catch (err) {
    pushToast(err.message || 'Failed to load track', 'error')
  } finally {
    loading.value = false
  }
}

function isTypingTarget(el) {
  if (!el) return false
  const tag = (el.tagName || '').toLowerCase()
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true
  if (el.isContentEditable) return true
  return false
}

function onAddRow() {
  quickAddOpenedHere = true
  openQuickAdd(currentVariation.value.id)
}

function onAddRaceKeydown(event) {
  if (event.ctrlKey || event.metaKey || event.altKey) return
  if (isTypingTarget(event.target)) return
  if (event.key !== 'a' && event.key !== 'A') return
  if (quickAddStore.open || showImageModal.value) return
  if (!currentVariation.value || !isOwnView.value) return
  event.preventDefault()
  onAddRow()
}

function openImageModal() {
  showImageModal.value = true
}
function closeImageModal() {
  showImageModal.value = false
}

function startEditNotes() {
  notesInput.value = trackNotes.value
  notesEditMode.value = true
  nextTick(() => notesTextarea.value?.focus())
}
function cancelEditNotes() {
  notesEditMode.value = false
}
async function saveNotes() {
  try {
    const userId = authStore.user && authStore.user.id
    goal.value = await upsertGoal({
      variationId: currentVariation.value.id,
      goalLapTimeMs: goalLapTimeMs.value,
      notes: notesInput.value,
      userId
    })
    notesEditMode.value = false
    pushToast('Notes saved', 'success', 1500)
  } catch (err) {
    pushToast(err.message || 'Failed to save notes', 'error')
  }
}

async function onSaveAnnotations(newAnnotations) {
  try {
    const userId = authStore.user && authStore.user.id
    annotations.value = await saveAnnotations({
      variationId: currentVariation.value.id,
      annotations: newAnnotations,
      userId
    })
    pushToast('Annotations saved', 'success', 1500)
  } catch (err) {
    pushToast(err.message || 'Failed to save annotations', 'error')
  }
}

async function onUpdateRace({ id, patch }) {
  try {
    const updated = await updateRace(id, patch)
    const idx = races.value.findIndex(r => r.id === id)
    // updateRace() doesn't bring the driver's name back; the community view shows it.
    if (idx !== -1) races.value.splice(idx, 1, { ...updated, driverName: races.value[idx].driverName })
    pushToast('Race updated', 'success', 1500)
  } catch (err) {
    pushToast(err.message || 'Failed to update race', 'error')
  }
}
async function onDeleteRace(id) {
  try {
    await deleteRace(id)
    races.value = races.value.filter(r => r.id !== id)
    pushToast('Race deleted', 'success', 1500)
  } catch (err) {
    pushToast(err.message || 'Failed to delete race', 'error')
  }
}
async function onSaveGoal() {
  const ms = goalInputMs.value
  if (!ms) return
  if (goal.value && goal.value.goal_lap_time_ms === ms) return
  try {
    const userId = authStore.user && authStore.user.id
    goal.value = await upsertGoal({
      variationId: currentVariation.value.id,
      goalLapTimeMs: ms,
      notes: trackNotes.value,
      userId
    })
    pushToast('Goal saved', 'success', 1500)
  } catch (err) {
    pushToast(err.message || 'Failed to save goal', 'error')
  }
}

// By value: route.params is a new object on every navigation, including the
// query-only replaces useUrlFilters makes, which mustn't reset or reload.
watch(() => JSON.stringify(route.params), () => {
  if (!route.params.trackSlug) return // navigating away to another page
  resetColumnFilters()
  loadAll()
})
watch(() => prefsStore.piClass, () => {
  if (!currentVariation.value) return
  resetColumnFilters()
  loadRaces().catch(err => pushToast(err.message || 'Failed to load races', 'error'))
})
watch(() => quickAddStore.open, (isOpen) => {
  if (!isOpen && quickAddOpenedHere) {
    quickAddOpenedHere = false
    loadRaces()
  }
})

useEventListener(document, 'keydown', (e) => { if (e.key === 'Escape') closeImageModal() })
useEventListener(document, 'keydown', onAddRaceKeydown)

onMounted(() => {
  setOnRaceSaved((variationId) => {
    if (variationId === currentVariation.value?.id) loadRaces()
  })
  loadAll()
})

onUnmounted(() => {
  quickAddStore.currentPageVariationId = null
  clearOnRaceSaved()
})
</script>
