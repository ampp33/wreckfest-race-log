# Race replay (prototype)

A standalone page for replaying a race recorded by the plugin's experimental telemetry
collector: a rotatable 3D track map, live timing, speed and wheel-slip charts, and lap
times for every racer. Not part of the app build yet; it may be folded into the site later.

## Using it

- **From disk:** open `race-replay.html` in a browser, then drop a race `.json` onto the
  page or use **Open race JSON**.
- **Served:** `python3 -m http.server` in this folder, then open
  `http://localhost:8000/race-replay.html`. It loads `example-race.json` automatically
  (browsers block that fetch when the page is opened from disk).

Map controls: drag to rotate, shift-drag or right-drag to pan, scroll or +/− to zoom.
Camera **Follow** keeps the focus racer centred; **Chase** sits behind them. **Theater**
widens the map (Esc exits). Hovering a line shows that racer's details at that moment and
marks the time on the charts.

## Input format

The full collector output (`race_<date>_<time>.json`), one sample per second:

```json
{"recorded_at": "...", "track": ["Boulder Bank Circuit", "Short Route"], "interval_s": 1,
 "samples": [{"t": 0.0, "racers": [
   {"slot": 0, "name": "...", "car": "22_asian_...", "lap": 1, "position": 2,
    "lap_time_ms": 7232, "last_lap_ms": 0, "x": 300.5, "y": -1.1, "z": 89.2,
    "speed_kmh": 100.1, "gear": 3, "slip": [-0.01, -0.007, 0.064, 0.045]}]}]}
```

`gear` -1 = reverse, 0 = neutral. `slip` is per wheel (FL, FR, RL, RR), 0 = gripping,
±1 = sliding. Positions are the game's left-handed coordinates (x right, y up, z forward).

It does **not** read the slimmed storage format (`.tel.json`, which leaves out names and
other fields the race log already has). Reading that needs the matching race-log row
alongside it, which is the natural step when this moves into the site.

The collector, the slimming script, and notes on memory offsets, file sizes and storage
options live in the `wreckfest-telemetry` repo under `telemetry_runs/`.

## Display notes

- Lines between the 1 s samples are drawn as smooth curves through every recorded point;
  speed, gear and grip still change in steps once a second.
- Colour scales are fixed (not derived from the race) so a colour means the same value in
  every race. The **Dark at** slider sets where full dark starts; default 0.50 slip or 200 km/h.
- Only the focus and compare racers' current laps are coloured.
- Lap timers freeze the moment the last human finishes, so the lap in progress at the end
  of an AI race isn't shown.
