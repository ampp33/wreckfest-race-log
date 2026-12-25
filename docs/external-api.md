# External API: submitting races programmatically

Wreckfest Race Log doesn't run a custom backend — the "API" is a direct
call to a Supabase Postgres RPC function over PostgREST. Any external tool
(written in any language) can POST a completed race directly to this
endpoint using only a per-user API key generated from **Settings → API
Keys** in the app. No Supabase session/login is required — the API key
*is* the auth.

The function is named with a `_wf1` suffix since a sibling project
(Wreckfest 2 Race Log) exposes the equivalent endpoint for Wreckfest 2 as
`insert_race_with_api_key_wf2` — don't drop the suffix when wiring up a
client.

## Endpoint

```
POST {SUPABASE_URL}/rest/v1/rpc/insert_race_with_api_key_wf1
```

`{SUPABASE_URL}` is the same value the web app uses (`VITE_SUPABASE_URL`
in `.env`).

## Headers

| Header          | Value                                                              | Required |
|-----------------|---------------------------------------------------------------------|----------|
| `apikey`        | the Supabase **anon/publishable** key (`VITE_SUPABASE_ANON_KEY`)    | yes |
| `Content-Type`  | `application/json`                                                   | yes |
| `Authorization` | —                                                                    | **not required** — this RPC doesn't use a Supabase session. The `api_key` field in the body is the real per-user credential. |

The `apikey` header just identifies the Supabase *project*; it's the
public anon key baked into the deployed site and is not a secret.
Per-user authorization happens entirely inside the function via
`api_key`.

## Request body

All fields are passed as named fields in a JSON object (PostgREST RPC
convention — field names must exactly match the SQL parameter names):

| Field                | Type    | Required | Notes |
|----------------------|---------|----------|-------|
| `api_key`            | string  | yes      | Raw key shown once at creation time in the app. Not the anon key. |
| `track`              | string  | yes      | Matched case-insensitively against the track's exact display name. |
| `variant`            | string  | yes      | Matched case-insensitively against the variation's exact display name, scoped to the resolved track. |
| `vehicle`            | string  | yes      | Case-insensitive match against the vehicle's name. Pass `""` or `null` if unknown — the race is still recorded with no vehicle. |
| `performance_index`  | integer | yes      | Must be `>= 0`. |
| `place`              | integer | yes      | Finishing position. |
| `lap_time_ms`        | integer | yes      | Best lap time in milliseconds. |
| `total_time_ms`      | integer | yes      | Total race time in milliseconds. |
| `suspension`         | integer | no       | Tuning dial position. |
| `gear_ratio`         | integer | no       | Tuning dial position. |
| `differential`       | integer | no       | Tuning dial position. |
| `brake_balance`      | integer | no       | Tuning dial position. |
| `notes`              | string  | no       | Free-form notes stored with the race. Private: only the key's owner can see them, even though the race itself is public. |
| `lap_count`          | integer | no       | Number of laps in the race. Defaults to the length of `lap_times_ms` when omitted. |
| `lap_times_ms`       | array   | no       | JSON array of per-lap times in milliseconds, in lap order — first entry is lap 1, second is lap 2, and so on (e.g. `[19160, 18994, 19340]`). Stored as a JSON object on the race and charted in the race's expand drawer on the track page. |
| `results_roster`     | array   | no       | JSON array of all racers in finishing order. Each entry is an object with the fields described below. Stored verbatim and intended for display as a structured results table in the app. |
| `assists`            | object  | no       | Driving-assist difficulty settings in effect for the race, as a single JSON object — see shape below. Stored verbatim as `jsonb`. |
| `vehicle_weight_kg`  | integer | no       | Vehicle weight in kg at race time. Must be `>= 0`. |
| `server_name`        | string  | no       | Name of the online server the race was run on, exactly as the game reports it — **including** Wreckfest's color codes (`^` followed by one character, e.g. `^2`, `^:`), so the site can strip them or render the colors. Omit it for offline races. At most 256 characters; an empty string is stored as `null`. |
| `plugin_version`     | string  | no       | Version of the companion plugin making the call (e.g. `"1.4.0"`). Stored privately with the race so we can track which plugin versions users are running, and trace bad or missing data back to the plugin release that sent it. Plugins should always send it. At most 64 characters; an empty string is stored as `null`. |
| `parts`              | object  | no       | Engine and armor upgrades on the calling player's car, as a single JSON object — see shape below. Stored verbatim as `jsonb`. The same object may also appear in that player's `results_roster` entry. |
| `replay`             | string  | no       | The race's telemetry for the replay viewer: the replay JSON (below), **gzipped, then base64-encoded**. At most 2 MB gzipped. Stored briefly, then moved to public storage and shown as a camera link on the race. Omit it if the race wasn't recorded. |

#### `replay` file shape (version 6)

About four samples a second for every racer, timed by the race clock. Racers are in the **same order as
`results_roster`** (finishing order), so `racers[i]` is `results_roster[i]`; names, cars and the track come
from the race, not the file.

Samples are packed into strings, which gzip to about half the size of lists of numbers: **one character per
sample**. This one has three samples of one racer:

```json
{"version": 6, "t_ms": "ɻȣȋ", "racers": [{"laps_ms": [700], "resets": []}],
 "x": ["6 \uf2ab"], "y": ["#%#"], "z": ["-,#"], "kmh": ["ë%&"], "hdg": ["\u02f1\u02f0%"], "drift": ["#$'"],
 "vy": ["###"], "pitch": ["###"], "roll": ["###"], "gear": ["$#%"], "pos": ["%#%"], "hp": ["ë 0"],
 "slip": [["# '", "% )"]], "dmg": [[]]}
```

| Field | Order | Notes |
|---|---|---|
| `version` | | Layout of this file, currently `6`. The site checks it before reading the rest. |
| `t_ms` | 1 | Race clock (ms since the green light) at each sample. Each sample's lap and time into the lap are rebuilt from it and `laps_ms`. |
| `x`, `y`, `z` | 2 | Position in decimeters, the game's left-handed coordinates (y up). |
| `kmh`, `pos` | 1 | Speed (km/h, rounded), live race position. |
| `gear` | 0 | -1 reverse, 0 neutral. |
| `hdg` | 1 | Where the car points, whole degrees 0..359: 0 = +z, 90 = +x. |
| `drift` | 1 | Where it moves relative to that, whole degrees -180..180, + to the right. |
| `pitch`, `roll` | 1 | Whole degrees: nose up +, right side down +. |
| `vy` | 1 | Vertical speed, decimeters a second, up +. |
| `slip` | 0 | A string per wheel FL, FR, RL, RR: absolute slip in whole percent (0 gripping, 100 sliding). |
| `hp` | 1 | Health left, whole percent (100 undamaged, 0 wrecked). `null` when unknown. |
| `dmg` | 1 | A string per damage sector, whole percent: 0 intact, 100 is where the game counts the sector destroyed, and damage keeps adding up past it (values over 100 are normal), in the game's sector order: front left, front right, rear left, rear right, side left, side right, engine, then sectors the game doesn't name (usually 11 in all). No strings when unknown throughout. |
| `racers[i].resets` | | Each time the game put the racer's car back on the road (theirs or the game's call), in order: `{"t_ms": 1840, "from": [2871, -11, 896], "to": [2851, -10, 880]}`, `t_ms` the race clock when it landed, `from` where the car was just before (decimeters, as `x`/`y`/`z`), `to` where it was put. Seen as it happens, at the plugin's poll rate, not guessed from the samples. |
| `racers[i].laps_ms` | | Completed lap times in order, the final lap included: the racer's lap times from the race result when the plugin could resolve them all, otherwise the line crossings seen while recording (which miss the final lap, as the game doesn't report a lap time for it). |

Every other field is a list with an entry per racer. To read a string, take its characters by code point:

1. A space is `null`: no data in that sample. Skip the steps below; the next change is from the last value before it.
2. Take the code point; subtract 2048 if it's 57344 or more (the surrogates are skipped), then subtract 35.
3. An even result `c` is `c / 2`, an odd one `-(c + 1) / 2`.
4. By the field's order that number is the value (0), its change since the last value (1), or the change of that change
   (2). The last value and change start at 0.

`unpackReplay` in `src/utils/raceReplay.js` does this.

Versions 1 to 5, still read, have plain lists of numbers in each racer instead (`"racers": [{"x": [2870, 2871], ...}]`,
`slip` and `dmg` a list per sample). Version 5 has the same fields, 4 lacks `pitch`, `roll` and `vy`, 3 also `hdg` and
`drift`, 2 also `resets`, and 1 also `hp` and `dmg`.

Change the layout → bump `version`, and teach the site's reader (`fromStored` in
`src/utils/raceReplay.js`) the new version before plugins send it.

**Invalid `replay`:** `replay must be base64`, `replay must be gzip data`, or `replay must be at most 2 MB`.

#### `results_roster` entry shape

| Field            | Type    | Notes |
|------------------|---------|-------|
| `position`       | integer | Finishing position (1-based). |
| `name`           | string  | Player name (color codes already stripped). |
| `car`            | string  | Vehicle display name. |
| `class`          | string  | Class letter + rating, e.g. `"A 450"`. |
| `best_lap_ms`    | integer | Best lap time in milliseconds. `0` if the player completed zero laps. |
| `total_time_ms`  | integer | Total race time in milliseconds. `0` if the player completed zero laps. |
| `dnf`            | boolean | `true` if the engine's own DNF flag is set for this player. |
| `laps_completed` | integer | Number of laps actually completed (0 for a DNF with no laps). |
| `ai`             | boolean | Optional. `true` for AI-driven cars; shown as a green `*` before the name in the roster. |
| `tuning`         | object  | Optional. That racer's tuning dials, 1-5 each: `{"suspension": 5, "gear_ratio": 3, "differential": 4, "brake_balance": 2}`. Omit it when unknown (e.g. AI cars). Shown in the roster's Tuning column as `5342`. |

If all four tuning fields are provided, they're combined server-side into
a single `tuning` code as `suspension*1000 + gear_ratio*100 +
differential*10 + brake_balance` (e.g. `3, 2, 4, 1` → `3241`). If any are
omitted, `tuning` is left `null`.

#### `assists` shape

Unlike the tuning dials, `assists` is not combined into a code — it's
stored as-is. All keys are optional; a key that's missing or unknown
is simply absent from the stored object.

| Key                    | Value                                 |
|-------------------------|----------------------------------------|
| `shifting`              | `"automatic"`, `"manual"`, or `"manual_clutch"` |
| `abs`                   | `"off"`, `"half"`, or `"full"` |
| `traction_control`      | `"off"`, `"half"`, or `"full"` |
| `stability_control`     | `"off"`, `"half"`, or `"full"` |

Example: `{"shifting": "manual", "abs": "half", "traction_control": "off", "stability_control": "half"}`.

#### `parts` shape

Stored as-is. All keys are optional; anything the plugin couldn't
resolve is simply absent.

| Key            | Value |
|----------------|-------|
| `engine`       | `"street"`, `"sport"` or `"race"`, or the raw engine part name for engines that don't fit that pattern (e.g. `"bigrig"`). |
| `engine_parts` | Object of engine sub-part → raw preset name, e.g. `{"air_filter": "racing", "pistons": "sport"}`. Sub-parts seen: `air_filter`, `cooling`, `intake_manifold`, `fuel_system`, `ignition`, `exhaust`, `exhaust_manifold`, `valves`, `camshaft`, `pistons`. Presets seen: `"stock"`, `"street"`, `"sport"`, `"racing"`. |
| `armor`        | Object of armor slot → `{"name": <display name in the game's language, or null>, "weight_kg": <integer kg the part adds to the car — 0 for "None" parts — or null>}`. Slots: `front_bumper`, `rear_bumper`, `roll_cage`, `side_protector`, `window_bars`. |
| `visual`       | Object of cosmetic slot → display name in the game's language, or null. Slots: `front_wheels`, `rear_wheels` (separate parts; they can differ). Sent by plugin builds from 2026-12-12 on. |
| `stats`        | The car's garage stats: `{"power_hp", "power_rpm", "torque_nm", "torque_rpm", "weight_kg"}`, each a number. |

Example: `{"engine": "street", "engine_parts": {"air_filter": "racing", "pistons": "sport"}, "armor": {"front_bumper": {"name": "Mesh Guard", "weight_kg": 20}, "side_protector": {"name": "Combat Bars", "weight_kg": 120}}}`.

The race's timestamp is always set to the server's current time — there
is no way to submit a backdated race through this endpoint.

### Example request

```bash
curl -X POST "{SUPABASE_URL}/rest/v1/rpc/insert_race_with_api_key_wf1" \
  -H "apikey: {SUPABASE_ANON_KEY}" \
  -H "Content-Profile: wf1" \
  -H "Content-Type: application/json" \
  -d '{
    "api_key": "PASTE_YOUR_RAW_API_KEY_HERE",
    "track": "Bloomfield Speedway",
    "variant": "Figure 8",
    "vehicle": "RoadSlayer",
    "performance_index": 163,
    "suspension": 3,
    "gear_ratio": 2,
    "differential": 4,
    "brake_balance": 1,
    "place": 1,
    "lap_time_ms": 19160,
    "total_time_ms": 42154,
    "lap_count": 3,
    "lap_times_ms": [19160, 18994, 19340],
    "assists": {
      "shifting": "manual",
      "abs": "half",
      "traction_control": "off",
      "stability_control": "half"
    },
    "vehicle_weight_kg": 1069,
    "server_name": "^7WWF ^1| ^7Wednesday Wreck Fest ^1| ^7No Rules ^1| ^7Voting ^1",
    "plugin_version": "1.4.0",
    "parts": {
      "engine": "street",
      "engine_parts": { "air_filter": "racing", "pistons": "sport" },
      "armor": {
        "front_bumper": { "name": "Mesh Guard", "weight_kg": 20 },
        "roll_cage": { "name": "Driver Cage", "weight_kg": 30 }
      }
    }
  }'
```

## Responses

All responses are `HTTP 200` with a JSON body describing success/failure
(the function never raises a Postgres error for expected failure cases —
only truly unexpected conditions would surface as a non-200 PostgREST
error).

**Success:**
```json
{ "success": true, "race_id": "b3f1... (uuid)" }
```

**Invalid API key** (key doesn't exist, was deleted, or is malformed):
```json
{ "success": false, "error": "Invalid API key" }
```

**Unknown track/variant:**
```json
{ "success": false, "error": "Track/variant not found: Bloomfield Speedway/Figure 8" }
```

**Negative performance index:**
```json
{ "success": false, "error": "performance_index must be >= 0" }
```

**`lap_times_ms` sent as something other than a JSON array:**
```json
{ "success": false, "error": "lap_times_ms must be a JSON array" }
```

**`results_roster` sent as something other than a JSON array:**
```json
{ "success": false, "error": "results_roster must be a JSON array" }
```

**`assists` sent as something other than a JSON object:**
```json
{ "success": false, "error": "assists must be a JSON object" }
```

**`parts` sent as something other than a JSON object:**
```json
{ "success": false, "error": "parts must be a JSON object" }
```

**Negative lap count:**
```json
{ "success": false, "error": "lap_count must be >= 0" }
```

**Negative vehicle weight:**
```json
{ "success": false, "error": "vehicle_weight_kg must be >= 0" }
```

**Server name too long:**
```json
{ "success": false, "error": "server_name must be at most 256 characters" }
```

**Plugin version too long:**
```json
{ "success": false, "error": "plugin_version must be at most 64 characters" }
```

**Unknown vehicle name:** not an error — the race is still inserted with
`vehicle_id = null`.

## Known gaps (v1)

- No duplicate-submission protection — calling this twice with identical
  data inserts two races.
- No public "list valid track/variant/vehicle names" endpoint — the
  calling tool is expected to already know what to send.
- Track/variant matching is **exact name only** (case-insensitive, no
  fuzzy matching).
