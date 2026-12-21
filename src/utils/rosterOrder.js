// A results roster in finishing order, for display: everyone who did all
// lapCount laps by total time, then the rest (DNF) in the game's order. The
// game's own dnf flag is ignored: it's set on anyone who quits, even after the
// last lap, and not on those timed out short of it. The game's position is kept
// as game_position (races.place matches it). Returns copies: the stored order
// is the replay's slot order.
const byPosition = (a, b) => (a.position ?? Infinity) - (b.position ?? Infinity)

export function rosterOrder(roster, lapCount) {
  const rows = (Array.isArray(roster) ? roster : []).map(r => ({ ...r, game_position: r.position })).sort(byPosition)
  if (!lapCount) return rows
  rows.forEach(r => { r.dnf = !(r.laps_completed >= lapCount) })
  const finished = rows.filter(r => !r.dnf).sort((a, b) => a.total_time_ms - b.total_time_ms)
  const ordered = [...finished, ...rows.filter(r => r.dnf)]
  ordered.forEach((r, i) => { r.position = i + 1 })
  return ordered
}
