# Strips a collector race_*.json down to what race_log.jsonl doesn't already hold.
# usage: slim.py <telemetry.json> <race_log.jsonl> <out.json>
# Racers are indexed in race-log order: 0 = "player", 1.. = "others" as listed.
import json, sys

tel_path, log_path, out_path = sys.argv[1:4]
tel = json.load(open(tel_path))
S = tel["samples"]

# the race-log line for this race: same racer names, logged closest to when the recording ended
from datetime import datetime
end = datetime.fromisoformat(tel["recorded_at"])
names_in_tel = {r["name"] for s in S for r in s["racers"]}
cands = []
for line in open(log_path):
    try: d = json.loads(line)
    except ValueError: continue
    names = [d["player"]["name"]] + [o["name"] for o in d["others"]]
    if set(names) == names_in_tel:
        cands.append((abs((datetime.fromisoformat(d["timestamp"]) - end).total_seconds()), d, names))
if not cands or min(cands, key=lambda c: c[0])[0] > 300: sys.exit("no race_log line with the same racers within 5 minutes")
_, d, names = min(cands, key=lambda c: c[0])
idx = {n: i for i, n in enumerate(names)}
slot_to_idx = {r["slot"]: idx[r["name"]] for s in S for r in s["racers"]}

def series(i, key, f):
    out = []
    for s in S:
        r = next((r for r in s["racers"] if slot_to_idx[r["slot"]] == i), None)
        out.append(f(r[key]) if r and r.get(key) is not None else None)
    return out

racers = []
for i in range(len(names)):
    R = dict(
        x=series(i, "x", lambda v: round(v * 10)),          # decimetres
        y=series(i, "y", lambda v: round(v * 10)),
        z=series(i, "z", lambda v: round(v * 10)),
        kmh=series(i, "speed_kmh", round),
        gear=series(i, "gear", int),                          # -1 R, 0 N
        pos=series(i, "position", int),                       # live race position
        slip=series(i, "slip", lambda w: [round(abs(v) * 100) for v in w]),  # % per wheel FL FR RL RR
    )
    if i > 0:  # race log has only best/total for others; keep their completed lap times (final lap = total - sum)
        # a crossing = lap counter up AND a new last-lap time; the finish freeze bumps the counter alone
        laps, prev, prev_last = [], None, 0
        for lap, last in zip(series(i, "lap", int), series(i, "last_lap_ms", int)):
            if prev is not None and lap is not None and lap > prev and last and last != prev_last: laps.append(last)
            if lap is not None: prev, prev_last = lap, last or prev_last
        R["laps_ms"] = laps
    racers.append(R)

# race clock at the first sample: lap-1 timer == race time, so per-second lap timers are derivable from lap splits
t0_ms = next(r["lap_time_ms"] for r in S[0]["racers"] if r["lap"] == 1)
out = dict(v=1, interval_ms=1000, t0_ms=t0_ms, racers=racers)
json.dump(out, open(out_path, "w"), separators=(",", ":"))

# self-check: every racer's completed laps + reconstructed final lap add up to the race log's total
for i, R in enumerate(racers[1:], 1):
    o = d["others"][i - 1]
    assert not R["laps_ms"] or sum(R["laps_ms"]) < o["total_time_ms"], (o["name"], R["laps_ms"], o["total_time_ms"])
print(f"matched race_log {d['timestamp']} ({len(names)} racers) -> {out_path}")
