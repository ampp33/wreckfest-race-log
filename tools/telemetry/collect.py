# Samples every racer once a second from race start until the race ends, then writes one JSON file.
from probe import *
from probe import _mem_and_bases, _rd
import struct, math, time, json, os, sys
from datetime import datetime

OUT_DIR = os.path.dirname(os.path.abspath(__file__))  # recordings land next to this script
FROZEN_TICKS = 3        # all lap timers unchanged this many ticks in a row = race over
MAX_SECONDS = 30 * 60

def f32(f, a, n=1): return struct.unpack(f'<{n}f', _rd(f, a, 4 * n))

def read_slots(f, slot0):
    out = {}
    for nn in range(24):
        a = slot0 + nn * 272
        name = rcstr(f, ru64(f, a + 68) or 0)
        if name:
            word = ri32(f, a - 32) or 0
            out[nn] = dict(name=name, lap=(word >> 8) & 0xff, position=(word & 0xff) + 1,
                           lap_time_ms=ri32(f, a + 4), last_lap_ms=ri32(f, a + 8))
    return out

def read_cars(f, mb, tb):
    out = {}
    for i, s in sims(f, mb):
        r = ru64(f, s + 0xb38)
        path = car_path(f, tb, r) if r else None
        if not path or not path.startswith("vehicle/"): continue
        nn = int(path[8:10])
        x, y, z = f32(f, s + 0x7d0, 3)
        v = f32(f, s + 0x7e0, 3)
        out[nn] = dict(car=path.split("/")[2], x=round(x, 2), y=round(y, 2), z=round(z, 2),
                       speed_kmh=round(math.hypot(*v) * 3.6, 1), gear=ri32(f, s + 0xe44),
                       slip=[round(f32(f, s + 0x9e4 + w * 0x10)[0], 3) for w in range(4)])
    return out

print("finding result slots...", flush=True)
while True:
    cl = cluster_sentinel_hits(scan_for_sentinels(PID, anon_writable_regions(PID)))
    if len(cl) >= 10: break
    time.sleep(2)
slot0 = cl[0]
try: track = detect_track_and_variation(PID)
except Exception: track = None

with _mem_and_bases(PID) as (_f, mb, tb), open(f'/proc/{PID}/mem', 'rb', buffering=0) as f:
    print("waiting for race start (lap timers moving)...", flush=True)
    prev = None
    while True:
        slots = read_slots(f, slot0)
        cur = {k: v['lap_time_ms'] for k, v in slots.items()}
        if prev and cur and any(cur[k] != prev.get(k) for k in cur): break
        prev = cur
        time.sleep(0.5)
    print(f"race started: {len(slots)} racers, recording", flush=True)

    samples, frozen, prev, t0 = [], 0, None, time.time()
    while time.time() - t0 < MAX_SECONDS:
        t = round(time.time() - t0, 2)
        slots, cars = read_slots(f, slot0), read_cars(f, mb, tb)
        racers = [dict(slot=nn, **slots[nn], **cars.get(nn, {})) for nn in sorted(slots)]
        samples.append(dict(t=t, racers=racers))
        cur = {k: v['lap_time_ms'] for k, v in slots.items()}
        frozen = frozen + 1 if cur == prev else 0
        prev = cur
        if frozen >= FROZEN_TICKS: break
        time.sleep(max(0, t0 + len(samples) - time.time()))
    samples = samples[:-FROZEN_TICKS] or samples  # drop the frozen post-race ticks

os.makedirs(OUT_DIR, exist_ok=True)
path = os.path.join(OUT_DIR, f"race_{datetime.now():%Y%m%d_%H%M%S}.json")
json.dump(dict(recorded_at=datetime.now().isoformat(timespec="seconds"), track=track, interval_s=1,
               fields=dict(speed_kmh="|velocity| sim+0x7e0", gear="sim+0xe44 (0 = neutral)", x_y_z="sim+0x7d0 metres",
                           slip="per wheel [FL?,FR?,RL?,RR?], 0 grip .. ±1 sliding", lap_time_ms="time into current lap",
                           lap="current lap (1-indexed)", position="live race position"),
               samples=samples), open(path, "w"), indent=1)
print(f"wrote {len(samples)} samples -> {path}", flush=True)
