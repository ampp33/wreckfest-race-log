# Live race telemetry: notes

Experiment from 2026-11-28: sample every racer once a second during a race (speed, gear,
position on the map, wheel grip, time into the lap), to see whether it's useful and cheap
enough to store alongside each logged race.

Replay viewer: [`../race-replay/race-replay.html`](../race-replay/race-replay.html) (source of truth; an older copy lives at the private artifact https://claude.ai/artifact/MVFoXyqfCeLrMC4mtxPGA6).
Design explorations for the replay screen: https://claude.ai/artifact/Q1NgfKeSaBGhCu7Vvig7sL (private canvas).

## Files here

| File | What it is |
|---|---|
| `race_20261128_223225.json` | Full collector output: 132 samples, 4 racers, Boulder Bank Circuit (Short Route). The viewer reads this format. |
| `race_20261128_223225.tel.json` | Same race with everything the race log already holds removed (the format we'd store). |
| `race_20261129_001537.json` / `.tel.json` | 14 racers (you + 13 AI), 256 s, 4 laps, same track. The bigger test; slim version is 36 KB zlib. |
| `collect.py` | Collector. Start it while on the grid; it records from the green light until the lap timers freeze, then writes `race_<date>_<time>.json` here. |
| `slim.py` | `slim.py <race_*.json> <race_log.jsonl> <out.tel.json>`: strips a collector file down to the stored format, matched to its race-log line. |
| `probe.py` | Shared helpers (finds the game process, reads the per-car sim array). Imports `wreckfest_telemetry.py` from the sibling `wreckfest-telemetry` repo (expects the repos side by side). |

Run with `python3 tools/telemetry/collect.py` (from anywhere; recordings are written next to the script). Linux/Proton only (reads `/proc/<pid>/mem`), and the game must be running.

## Where the data lives in game memory

Per car: `sim = [module + 0x183c2c8 + i*8]`, i = 0..23 (same array the plugin uses for assists).
The car's slot NN comes from its `vehicle/NN/...` assembly path, not from i.

| Value | Location | Notes |
|---|---|---|
| Position x, y, z (m) | `sim + 0x7d0`, 3 × float | y is height. Part of a 4×4 transform starting at `sim + 0x7a0`. |
| Velocity x, y, z (m/s) | `sim + 0x7e0`, 3 × float | Speed = length × 3.6 km/h. Matches position change within ~0.5 m/s. |
| Gear | `sim + 0xe44`, int32 | 0 = neutral (shows during hard braking), -1 = reverse. Checked against real shift points. |
| Wheel slip | `sim + 0x9e4 + w*0x10`, float | w 0-1 = front, 2-3 = rear. ~0 = gripping, ±1 = sliding. Confirmed with an e-brake slide (only the rears hit 1.0). |
| Time into lap | result slot `+4` (`OFF_CURRENT_LAP`) | Per racer, resets at each racer's own line crossing. Lap number = byte 1 of slot-32, live position = byte 0. |

Gotchas:
- Open `/proc/<pid>/mem` with `buffering=0` when polling, or repeated small reads return stale data.
- The sentinel scan already returns the slot's anchor address; don't subtract 20 again.
- When the last human finishes, every lap timer freezes at once and the game simulates the
  remaining AI finishes. AI cars keep driving, but their slot data stops being live, and their
  race-log total times are simulated (so lap splits rebuilt from them can be wrong).
- At the finish, lap counters go up without a new lap time; count a lap only when both change.

## Stored format (`.tel.json`)

Anything the race-log entry already has is left out (track, time, names, cars, final positions,
totals, best laps, the player's lap splits). Racers are indexed in race-log order:
0 = `player`, 1.. = `others` as listed.

```json
{"v":1, "interval_ms":1000, "t0_ms":2224,
 "racers":[
   {"x":[...], "y":[...], "z":[...],      // decimetres
    "kmh":[...], "gear":[...],            // -1 R, 0 N
    "pos":[...],                          // live race position
    "slip":[[0,0,5,5], ...]},             // % per wheel: FL FR RL RR
   {..., "laps_ms":[66083]}]}             // others only: completed lap times the race log lacks
```

`t0_ms` = race clock at the first sample, so time into the lap can be rebuilt each second
from the lap splits. `null` = racer not present that second.

## Size

This race (4 racers, 132 s):

| Version | zlib | xz |
|---|---|---|
| Original collector JSON | 15.5 KB | 12.1 KB |
| Rounded values, one array per field, names kept | 6.0 KB | 5.0 KB |
| Stored format above | **5.9 KB** | **4.9 KB** |

Roughly 11 bytes per racer per second compressed. Removing race-log duplicates only saved
~2-3% once compressed; the bulk is the per-second numbers themselves.

Further cuts, if ever needed: store position changes as differences between seconds (~8%),
drop height, keep only the worst wheel's slip, or sample every 2-5 s.

Compared to today's race rows (`race_log.jsonl`, last 50 races): median line 10.4 KB,
24 racers ~20.5 KB, median race 344 s. Telemetry for every racer at 1 s would be about
**65 KB per median race** (~80 KB for a full 24-racer, 5-minute lobby), i.e. 4-6× a race row.
Decision (for now): everyone, 1 s intervals.

## Where to store it

Keep telemetry out of the Supabase database. Store one gzipped file per race and keep only
the race id / a `has_telemetry` flag on the race row.

| Option | Free storage | Downloads | Races before paying | Verdict |
|---|---|---|---|---|
| **Cloudflare R2** | 10 GB | Free, unlimited | ~150,000 | Best |
| Backblaze B2 | 10 GB | Free up to 3× stored/month; unlimited via Cloudflare | ~150,000 | Close second |
| Supabase Storage | 1 GB (separate from the 500 MB DB) | 5 GB/month, shared with the site's DB traffic | ~15,000 | Easiest, smallest |
| AWS S3 | No permanent free tier | ~$0.09/GB | - | Downloads cost money |
| Google Drive | - | - | - | Not made for serving files to a website |

Past R2's free tier: ~$0.015/GB-month, so a million races (~65 GB) ≈ $1/month, downloads still free.

Plan:
1. The plugin never holds storage keys (anyone can unpack the `.asi`). It POSTs the gzipped
   telemetry to a small upload endpoint (Cloudflare Worker with an R2 binding, free tier 100k
   requests/day, or a Supabase Edge Function), which checks the same API key as the race RPC
   and writes `telemetry/<race_id>.json.gz`.
2. The race row stores only the id/flag.
3. wfracelog.com fetches the file from R2's public URL (ideally a custom subdomain such as
   `telemetry.wfracelog.com`; the default `r2.dev` URL is rate-limited). Serve it with
   `Content-Encoding: gzip` so browsers unzip it automatically.
4. Remember the deploy order: a new payload key needs the `schema.sql` RPC param deployed first.

Prices are from 2026 third-party write-ups plus Backblaze's own page; check the official
pricing pages before committing:
[R2 (Flarelog)](https://flarelog.dev/cloudflare-r2-pricing),
[R2 (Upstash)](https://upstash.com/kb/cloudflare-r2-pricing-in-2026-storage-operations-and-real-monthly-bills),
[Backblaze B2](https://www.backblaze.com/cloud-storage/pricing),
[Supabase limits (Free Cloud Zone)](https://freecloudzone.com/articles/supabase-free-tier-limits-2026/),
[Supabase egress (Axon Build)](https://axonbuild.com/blog/supabase-egress-limit/).

## Not yet verified

- Online lobbies with other humans (offsets for their cars, timers running until the last human finishes).
- The friend's Windows/Epic build.
- Size of a busy 24-racer lobby (all numbers above are scaled from one 4-racer race).
