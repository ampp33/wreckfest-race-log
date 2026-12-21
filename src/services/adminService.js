import { supabase } from './supabase.js'
import { profileErrorMessage } from './profileService.js'

export async function getAllUsers() {
  const { data, error } = await supabase.rpc('get_all_users_with_roles')
  if (error) throw error
  return data ?? []
}

// Race counts per 15-minute UTC bin, as [{ at, count }] with `at` in epoch
// ms — the caller regroups them by the viewer's local hour or day (see
// src/utils/chartBuckets.js and get_race_log_bins() in supabase/schema.sql).
export async function getRaceLogBins(range = '30d') {
  const { data, error } = await supabase.rpc('get_race_log_bins', { p_range: range })
  if (error) throw error
  return (data ?? []).map(([at, count]) => ({ at, count: Number(count) }))
}

// Distinct (user, 15-minute UTC bin) race pairs as [{ userId, at }], reaching
// 60 days before the range — see get_user_activity_bins() in supabase/schema.sql.
export async function getUserActivityBins(range = '30d') {
  const { data, error } = await supabase.rpc('get_user_activity_bins', { p_range: range })
  if (error) throw error
  return (data ?? []).map(([userId, at]) => ({ userId, at }))
}

export async function setUserRole(userId, role) {
  const { error } = await supabase.rpc('set_user_role', {
    target_user_id: userId,
    new_role: role
  })
  if (error) throw error
}

export async function setUserBanned(userId, banned) {
  const { error } = await supabase.rpc('set_user_banned', {
    target_user_id: userId,
    banned
  })
  if (error) throw error
}

// Renames another user. The database enforces the same name rules as the
// profile settings page, so its errors get the same messages.
export async function setUserDisplayName(userId, displayName) {
  const { error } = await supabase.rpc('set_user_display_name', {
    target_user_id: userId,
    new_display_name: displayName.trim()
  })
  if (error) throw new Error(profileErrorMessage(error))
}

export async function getAllApiKeys() {
  const { data, error } = await supabase.rpc('get_all_api_keys')
  if (error) throw error
  return (data ?? []).map(key => ({ ...key, race_count: Number(key.race_count) || 0 }))
}

export async function adminDeleteApiKey(id) {
  const { error } = await supabase.rpc('admin_delete_api_key', { key_id: id })
  if (error) throw error
}

export async function getAllFeedback() {
  const { data, error } = await supabase.rpc('get_all_feedback')
  if (error) throw error
  return data ?? []
}

// { race, private, replay, columns } — see admin_get_race() in supabase/schema.sql.
export async function adminGetRace(raceId) {
  const { data, error } = await supabase.rpc('admin_get_race', { p_race_id: raceId })
  if (error) throw error
  return data
}

// Each patch holds only the columns to change; null leaves that table alone.
// replayRaw: base64 gzipped replay JSON, replacing the replay file.
export async function adminUpdateRace(raceId, { race = null, priv = null, replay = null, replayRaw = null }) {
  const { error } = await supabase.rpc('admin_update_race', {
    p_race_id: raceId,
    p_race: race,
    p_private: priv,
    p_replay: replay,
    p_replay_raw: replayRaw
  })
  if (error) throw error
}
