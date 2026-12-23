import { supabase } from './supabase.js'

// races is publicly readable (see supabase/schema.sql), so none of these
// queries is scoped to the signed-in user by RLS alone — every read here
// filters on user_id explicitly. The owner-only fields (notes, API key)
// live in races_private and come back through the embed below, which is
// null for anyone else's race; flattenRace() lifts them back onto the race
// so callers keep reading race.notes / race.api_key like before.
const RACE_COLUMNS =
  'id, user_id, datetime, track_variation_id, vehicle_id, tuning, assists, place, lap_time_ms, total_time_ms, performance_index, vehicle_weight_kg, server_name, parts, lap_count, lap_times_ms, results_roster, created_at, source'
const PRIVATE_EMBED = 'races_private(notes, api_key_id, api_key:api_keys(name))'
// the race's telemetry replay, null when it has none (see wf1.replays); shown once status is 'stored'
const REPLAY_EMBED = 'replay:replays(status, storage_url)'
const SELECT = `${RACE_COLUMNS}, ${PRIVATE_EMBED}, ${REPLAY_EMBED}`
// grabs the small race row records instead of ALL that data including the roster.
// The first_* probes only say whether splits/a roster exist; first_roster_entry
// is just the first entry's position (every entry has one), not the ~700-byte entry.
const LIST_SELECT =
  'id, user_id, datetime, track_variation_id, vehicle_id, tuning, assists, place, lap_time_ms, total_time_ms, performance_index, vehicle_weight_kg, server_name, parts, lap_count, created_at, source, ' +
  `first_lap_ms:lap_times_ms->0, first_roster_entry:results_roster->0->position, ${PRIVATE_EMBED}, ${REPLAY_EMBED}`

function flattenRace({ races_private: priv, ...race }) {
  return {
    ...race,
    notes: priv?.notes ?? null,
    api_key_id: priv?.api_key_id ?? null,
    api_key: priv?.api_key ?? null
  }
}

// PostgREST caps every response at 1000 rows (Supabase's max-rows) and
// silently drops the rest, so a driver's full history is read a page at a
// time until one comes back short. buildQuery() makes a fresh query per page,
// since a query can only run once; it must have a total order so the pages
// don't overlap or skip rows. Pages go out PAGES_AT_ONCE at a time, so up to
// 2000 rows is one round trip instead of two — at the cost of one empty
// request for shorter histories.
const PAGE_SIZE = 1000
const PAGES_AT_ONCE = 2

async function fetchAllPages(buildQuery) {
  const rows = []
  for (let from = 0; ; from += PAGE_SIZE * PAGES_AT_ONCE) {
    const pages = await Promise.all(Array.from({ length: PAGES_AT_ONCE }, (_, i) => {
      const start = from + i * PAGE_SIZE
      return buildQuery().range(start, start + PAGE_SIZE - 1)
    }))
    for (const { data, error } of pages) {
      if (error) throw error
      rows.push(...data)
      if (data.length < PAGE_SIZE) return rows
    }
  }
}

// Writes the owner-only half of a race. An upsert, so a race logged through
// the API keeps its api_key_id when its notes are edited later — only the
// columns sent here are touched on conflict.
async function saveRaceNotes(raceId, userId, notes) {
  const { error } = await supabase
    .from('races_private')
    .upsert({ race_id: raceId, user_id: userId, notes: notes || null }, { onConflict: 'race_id' })
  if (error) throw error
}

// `piClass` ('A'..'D') keeps just that car class, as in getAllRaces(). Always
// light (see LIST_SELECT): RaceRow fetches splits/roster on expand.
export async function getRacesByVariation(variationId, userId, { piClass } = {}) {
  const rows = await fetchAllPages(() => {
    let query = supabase
      .from('races')
      .select(LIST_SELECT)
      .eq('user_id', userId)
      .eq('track_variation_id', variationId)
      .order('datetime', { ascending: false }).order('created_at', { ascending: false }).order('id')
    if (piClass) query = query.eq('pi_class', piClass)
    return query
  })
  return rows.map(flattenRace)
}

// `piClass` ('A'..'D') keeps just that car class — a race with no PI has
// none, so it drops out. `light` leaves out lap splits and rosters (see
// LIST_SELECT).
export async function getAllRaces({ userId, source, apiKeyId, piClass, light = false } = {}) {
  const select = light ? LIST_SELECT : SELECT
  // Filtering on a key means filtering on the embedded table, which needs
  // an inner join — otherwise PostgREST keeps every race and just nulls the
  // embed on the ones that don't match.
  const rows = await fetchAllPages(() => {
    let query = supabase
      .from('races')
      .select(apiKeyId ? select.replace('races_private(', 'races_private!inner(') : select)
      .eq('user_id', userId)
      .order('datetime', { ascending: false }).order('created_at', { ascending: false }).order('id')
    if (source) query = query.eq('source', source)
    if (apiKeyId) query = query.eq('races_private.api_key_id', apiKeyId)
    if (piClass) query = query.eq('pi_class', piClass)
    return query
  })
  return rows.map(flattenRace)
}

// Community feeds come in pages this size — "load older races" fetches the next.
export const COMMUNITY_PAGE_SIZE = 500

// Every public driver's races, newest first, one page at a time — optionally
// for a single variation or car class. Only races the Telemetry plugin logged
// (source = 'api'), like the leaderboards: hand-entered races only ever show on
// their driver's own pages. The races_private embed is there so your own races
// can be edited here without losing their notes — RLS keeps it null on everyone
// else's. RLS also leaves out drivers who've opted out (other than you). The
// driver's display name comes along via the races → profiles foreign key.
export async function getCommunityRaces({ variationId, piClass, offset = 0, limit = COMMUNITY_PAGE_SIZE, light = false } = {}) {
  let query = supabase
    .from('races')
    .select(`${light ? LIST_SELECT : SELECT}, driver:profiles(display_name)`)
    .eq('source', 'api')
    .order('datetime', { ascending: false }).order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)
  if (variationId) query = query.eq('track_variation_id', variationId)
  if (piClass) query = query.eq('pi_class', piClass)
  const { data, error } = await query
  if (error) throw error
  return (data || []).map(({ driver, ...race }) => ({ ...flattenRace(race), driverName: driver?.display_name ?? '—' }))
}

// The quickest lap per PI class + vehicle on a variation, quickest first,
// from the races and everyone in their results rosters — see
// get_fastest_laps_per_vehicle_on_variation in supabase/schema.sql.
// Plugin-logged races only, like getCommunityRaces().
export async function getFastestLapsPerVehicleOnVariation(variationId) {
  const { data, error } = await supabase.rpc('get_fastest_laps_per_vehicle_on_variation', { p_variation_id: variationId })
  if (error) throw error
  return data || []
}

// One race in full, with its track, car and driver names, for the race page.
// null when it doesn't exist or RLS hides it (a driver who's gone private).
export async function getRace(id) {
  const { data, error } = await supabase
    .from('races')
    .select(`${SELECT}, driver:profiles(display_name), vehicle:vehicles(name), variation:track_variations(name, slug, track:tracks(name, slug))`)
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  return data && flattenRace(data)
}

// A variation's track route (its road and start/finish line; see tools/extract-track-routes.py), null when it hasn't
// been loaded.
export async function getTrackRoute(variationId) {
  const { data, error } = await supabase
    .from('track_variations')
    .select('route')
    .eq('id', variationId)
    .maybeSingle()
  if (error) throw error
  return data?.route ?? null
}

// A variation's land around its road (see tools/extract-track-terrain.py) and its track's colors for it
// (tracks.palette: surface -> hex): { terrain, palette }, each null when there's none. Kept apart from getTrackRoute:
// the land is a few hundred KB, fetched only by the replay.
export async function getTrackLand(variationId) {
  const { data, error } = await supabase
    .from('track_variations')
    .select('terrain, track:tracks(palette)')
    .eq('id', variationId)
    .maybeSingle()
  if (error) throw error
  return { terrain: data?.terrain ?? null, palette: data?.track?.palette ?? null }
}

// The lap splits and results roster a `light` list fetch left out.
export async function getRaceDetails(id) {
  const { data, error } = await supabase
    .from('races')
    .select('lap_times_ms, results_roster')
    .eq('id', id)
    .single()
  if (error) throw error
  return data
}

export async function createRace(race, userId) {
  const { notes, ...publicFields } = race
  const { data, error } = await supabase
    .from('races')
    .insert({ ...publicFields, user_id: userId })
    .select(SELECT)
    .single()
  if (error) throw error
  if (notes) {
    // Two requests, so not atomic: if the notes don't save, take the race
    // back out rather than leave it half-saved for the user to retry into
    // a duplicate.
    try {
      await saveRaceNotes(data.id, userId, notes)
    } catch (err) {
      await deleteRace(data.id).catch(() => {})
      throw err
    }
  }
  return { ...flattenRace(data), notes: notes || null }
}

export async function updateRace(id, patch) {
  const { notes, ...publicFields } = patch
  const query = Object.keys(publicFields).length
    ? supabase.from('races').update(publicFields).eq('id', id).select(SELECT)
    : supabase.from('races').select(SELECT).eq('id', id)
  const { data, error } = await query.single()
  if (error) throw error
  const race = flattenRace(data)
  // An admin editing someone else's race: their notes are private (RLS refuses), leave them be.
  const { data: { session } } = await supabase.auth.getSession()
  if (notes !== undefined && race.user_id === session?.user.id) {
    await saveRaceNotes(id, race.user_id, notes)
    race.notes = notes || null
  }
  return race
}

export async function deleteRace(id) {
  // races_private goes with it via on delete cascade.
  const { error } = await supabase.from('races').delete().eq('id', id)
  if (error) throw error
}

// { vehicle_id: latest performance_index } over the driver's whole history —
// see get_vehicle_pi_map in supabase/schema.sql.
export async function getVehiclePiMap(userId) {
  const { data, error } = await supabase.rpc('get_vehicle_pi_map', { p_user_id: userId })
  if (error) throw error
  return Object.fromEntries((data || []).map(r => [r.vehicle_id, r.performance_index]))
}

export async function bulkInsertRaces(races, userId) {
  // Ids are generated here rather than by the database so each race's notes
  // can be matched to it without relying on the order rows come back in.
  const withIds = races.map(r => ({ ...r, id: crypto.randomUUID() }))
  const payload = withIds.map(({ notes, ...r }) => ({ ...r, user_id: userId }))
  const { data, error } = await supabase
    .from('races')
    .insert(payload)
    .select(SELECT)
  if (error) throw error

  const privateRows = withIds
    .filter(r => r.notes)
    .map(r => ({ race_id: r.id, user_id: userId, notes: r.notes }))
  if (privateRows.length) {
    const { error: notesError } = await supabase.from('races_private').insert(privateRows)
    if (notesError) {
      // Same reasoning as createRace: undo the races so a retried import
      // doesn't double them up.
      await supabase.from('races').delete().in('id', withIds.map(r => r.id))
      throw notesError
    }
  }

  const notesById = Object.fromEntries(withIds.map(r => [r.id, r.notes || null]))
  return (data || []).map(r => ({ ...flattenRace(r), notes: notesById[r.id] }))
}
