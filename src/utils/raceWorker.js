// Reads a replay and turns it into raceReplay.js's race (buildRace) off the page's main thread, so opening a long race
// doesn't freeze the page. Message in: { url, row } (a stored replay's file and the race row fields fromStored reads)
// or { text } (a dropped collector file). Message out: { race } (without the track's road, land and palette, which the
// page adds), or { error }.
import { buildRace, fromStored } from './raceReplay.js'

self.onmessage = async ({ data: { url, row, text } }) => {
  try {
    if (text != null) {
      self.postMessage({ race: buildRace(JSON.parse(text)) })
      return
    }
    const res = await fetch(url)
    if (!res.ok) throw new Error(`replay download failed (${res.status})`)
    self.postMessage({ race: buildRace(fromStored(await res.json(), row)) })
  } catch (err) {
    self.postMessage({ error: err.message })
  }
}
