import { supabase } from './supabase.js'
import { cachedCatalog } from '../utils/catalogCache.js'

const TRACKS_SELECT = 'id, name, slug, track_variations(id, name, slug)'

// Memoized as a promise so callers on the same page share one request; a
// failed one is forgotten so the next call retries.
let _tracks = null

export function getTracks() {
  _tracks ??= cachedCatalog(`wf.tracks:${TRACKS_SELECT}`, async () => {
    const { data, error } = await supabase
      .from('tracks')
      .select(TRACKS_SELECT)
      .order('name', { ascending: true })
    if (error) throw error
    return data || []
  }).catch(err => { _tracks = null; throw err })
  return _tracks
}

// Every track's replay land colors (tracks.palette: surface -> hex or list of up to 3 hexes, darkest first; null for
// the defaults), by name, for the palette editor. Not cached: the editor wants what's in the database now.
export async function getTrackPalettes() {
  const { data, error } = await supabase.from('tracks').select('id, name, palette').order('name', { ascending: true })
  if (error) throw error
  return data || []
}

// The surface grid of each of a track's variations with land (no heights), and its routes, for the palette editor's
// surface map
export async function getTrackSurfaces(trackId) {
  const { data, error } = await supabase.from('track_variations')
    .select('columns:terrain->columns, rows:terrain->rows, origin:terrain->origin, cell:terrain->cell, surfaces:terrain->>surfaces, routes:route->routes')
    .eq('track_id', trackId).not('terrain', 'is', null)
  if (error) throw error
  return data || []
}

export async function getTrackBySlug(slug) {
  const tracks = await getTracks()
  return tracks.find(t => t.slug === slug) ?? null
}

export function findVariation(track, variationSlug) {
  if (!track || !track.track_variations) return null
  return track.track_variations.find(v => v.slug === variationSlug) || null
}
