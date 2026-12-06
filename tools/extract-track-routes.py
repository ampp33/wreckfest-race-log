#!/usr/bin/env python3
"""Extract every track variation's road and finish line from a Wreckfest install, for the replay viewer.

  python3 tools/extract-track-routes.py <Wreckfest folder>

Writes tools/track-routes/<track>--<variation>.json for every variation, and tools/track-routes/load.sql, which sets
track_variations.route for each (matched by track and variation name, like the race API). Run load.sql in the Supabase
SQL editor; it's safe to run again.

Where the data comes from (all loose files in the install's data folder):
  data/property/event/events.pckd   every event: its track (ENVIRONMENT_TITLE) and variation (EVENT_TITLE) display
                                    names, and its level folder (data/art/levels/<env>/<level>/)
  <level folder>/<level>.scne       the layout's scene, with chunks (tags stored reversed in the file):
    airt  u32 version, u32 route count, then each route's aisc chunk
    aisc  u32 version, u32 sector count, then per sector 10 floats: left xyz, right xyz (meters), safe area from/to,
          race area from/to (fractions of the way from left to right), then i32 main-route sector it branches off at,
          i32 sector it rejoins at (both -1 on the main route), u32 0. The game's AI route, which its minimap is
          drawn from; a closed route repeats its first sector at the end
    trcp  u32 version, u32 checkpoint count, then per checkpoint: u16 flags, u8, then 3 points xyz: the gate's center
          and its two ends. The start/finish line is the first checkpoint with no alternate route number in its
          flags' high byte (checked against lap crossings in stored replays on 12 variations)
Both files are Bugbear's compressed format: u32 version, 4-char tag, u32, u32 first chunk length, [u32], then LZ4
blocks (each later one after a u32 length) that may refer back into earlier output.

Saved shape (version 1), positions in decimeters in the game's coordinates, like the replays:
  {"version": 1,
   "routes": [{"loop": true, "safe": [[left x, y, z, right x, y, z], ...], "race": [...]}],
   "finish": {"line": [left x, y, z, right x, y, z], "forward": [x, z]}}
safe: the drivable road, race: where the racing lines go, one line across it per sector. finish: the start/finish
line across the safe area, and the direction of travel over it (a unit vector); null when the level has none.
"""
import json
import math
import os
import re
import struct
import sys

OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "track-routes")
EVENTS_FILE = "data/property/event/events.pckd"
EVENTS_DATA_START = 20       # events.pckd's header has one more u32 than a scene's
SCENE_DATA_START = 16
LZ4_MIN_MATCH = 4
SECTOR_FLOATS = 10
ROUTE_TRAILER_BYTES = 3 * 4  # after an aisc's sectors: i32 main-route sector it leaves at, i32 rejoins at (-1 on the main route), u32 0
CHECKPOINT_BYTES = 2 + 1 + 9 * 4
ALT_ROUTE_FLAGS = 0xFF00     # a checkpoint copied onto an alternate route: never the start/finish line
SAME_POINT_M = 1.0           # a route whose last sector is this close to its first is a closed loop
DECIMETERS_PER_METER = 10
ROUTE_FORMAT_VERSION = 1


# ---------------------------------------------------------------- Bugbear's compressed files
def lz4_block(src, history):
    out = bytearray(history)
    start = len(out)
    i = 0
    while i < len(src):
        token = src[i]
        i += 1
        literals = token >> 4
        if literals == 15:
            while True:
                literals += src[i]
                i += 1
                if src[i - 1] != 255:
                    break
        out += src[i:i + literals]
        i += literals
        if i >= len(src):
            break
        offset = src[i] | src[i + 1] << 8
        i += 2
        length = token & 15
        if length == 15:
            while True:
                length += src[i]
                i += 1
                if src[i - 1] != 255:
                    break
        for _ in range(length + LZ4_MIN_MATCH):
            out.append(out[-offset])
    return bytes(out[start:])


def decompress(path, data_start):
    buf = open(path, "rb").read()
    first_len = struct.unpack_from("<I", buf, 12)[0]
    out = lz4_block(buf[data_start:data_start + first_len], b"")
    off = data_start + first_len
    while off + 4 <= len(buf):
        length = struct.unpack_from("<I", buf, off)[0]
        off += 4
        if length == 0 or off + length > len(buf):
            break
        out += lz4_block(buf[off:off + length], out)
        off += length
    return out


# ---------------------------------------------------------------- events: names -> level folders
def events(game):
    """[(track, variation, level folder)] for every event"""
    data = decompress(os.path.join(game, EVENTS_FILE), EVENTS_DATA_START)
    marks = sorted([(m.start(), "track", m) for m in re.finditer(rb"ENVIRONMENT_TITLE_\d+_\d+", data)] +
                   [(m.start(), "variation", m) for m in re.finditer(rb"EVENT_TITLE_\d+_\d+", data)] +
                   [(m.start(), "level", m) for m in re.finditer(rb"data/art/levels/[a-z0-9_]+/[a-z0-9_]+/", data)])

    def title(m):
        # the title key is followed by a u32 length and the English text
        length = struct.unpack_from("<I", data, m.end())[0]
        return data[m.end() + 4:m.end() + 4 + length].decode("utf-8", "replace")

    out, track, variation = [], None, None
    for _, kind, m in marks:
        if kind == "track":
            track = title(m)
        elif kind == "variation":
            variation = title(m)
        elif track and variation:
            out.append((track, variation, m.group().decode()))
            variation = None
    return out


# ---------------------------------------------------------------- a level's route and finish line
def chunk(data, tag):
    at = data.find(tag[::-1].encode())
    return at + 4 if at >= 0 else -1


def read_routes(data):
    at = chunk(data, "airt")
    if at < 0:
        return []
    _version, count = struct.unpack_from("<II", data, at)
    routes, pos = [], at + 8
    for _ in range(count):
        if data[pos:pos + 4] != b"aisc"[::-1]:
            break
        _version, sectors = struct.unpack_from("<II", data, pos + 4)
        pos += 12
        rows = [struct.unpack_from(f"<{SECTOR_FLOATS}f", data, pos + s * SECTOR_FLOATS * 4) for s in range(sectors)]
        pos += sectors * SECTOR_FLOATS * 4 + ROUTE_TRAILER_BYTES
        loop = len(rows) > 2 and math.dist(rows[0][:3], rows[-1][:3]) < SAME_POINT_M
        routes.append({"loop": loop, "sectors": rows[:-1] if loop else rows})   # a loop's repeated first sector
    return routes


def read_checkpoints(data):
    at = chunk(data, "trcp")
    if at < 0:
        return []
    _version, count = struct.unpack_from("<II", data, at)
    out = []
    for k in range(count):
        pos = at + 8 + k * CHECKPOINT_BYTES
        flags = struct.unpack_from("<H", data, pos)[0]
        center, end1, end2 = (struct.unpack_from("<3f", data, pos + 3 + p * 12) for p in range(3))
        out.append({"flags": flags, "center": center, "ends": (end1, end2)})
    return out


def across(row, fraction):
    """the point `fraction` of the way from a sector's left point to its right"""
    return tuple(row[k] + (row[3 + k] - row[k]) * fraction for k in range(3))


def edges(sectors, area):
    """(left edge, right edge) point lists of the safe (area 0) or race (area 1) area"""
    lo, hi = 6 + area * 2, 7 + area * 2
    return [across(r, r[lo]) for r in sectors], [across(r, r[hi]) for r in sectors]


def line_hit(center, direction, polyline, loop):
    """where the infinite line through `center` along `direction` (x, z) meets the polyline nearest to `center`:
    (signed distance along `direction`, point), or None"""
    best = None
    segments = len(polyline) if loop else len(polyline) - 1
    for k in range(segments):
        a, b = polyline[k], polyline[(k + 1) % len(polyline)]
        ex, ez = b[0] - a[0], b[2] - a[2]
        denom = direction[0] * ez - direction[1] * ex
        if abs(denom) < 1e-9:
            continue
        # center + t * direction = a + u * (b - a)
        wx, wz = a[0] - center[0], a[2] - center[2]
        t = (wx * ez - wz * ex) / denom
        u = (wx * direction[1] - wz * direction[0]) / denom
        if 0 <= u <= 1 and (best is None or abs(t) < abs(best[0])):
            best = (t, tuple(a[i] + (b[i] - a[i]) * u for i in range(3)))
    return best


def finish_line(checkpoints, route):
    """the start/finish gate trimmed to the road's safe area, and the direction of travel over it"""
    gate = next((c for c in checkpoints if not c["flags"] & ALT_ROUTE_FLAGS), None)
    if gate is None:
        return None
    (x1, _, z1), (x2, _, z2) = gate["ends"]
    length = math.hypot(x2 - x1, z2 - z1)
    if length == 0:
        return None
    side = ((x2 - x1) / length, (z2 - z1) / length)
    ends = gate["ends"]
    sectors = route["sectors"]
    left, right = edges(sectors, 0)
    hits = [line_hit(gate["center"], side, edge, route["loop"]) for edge in (left, right)]
    if all(hits):
        ends = (hits[0][1], hits[1][1])
    # travel: the route runs in driving order, so from the sector nearest the gate to the next (an open route's last
    # sector has none: from the one before it instead)
    nearest = min(range(len(sectors)), key=lambda s: math.dist(across(sectors[s], 0.5), gate["center"]))
    has_next = route["loop"] or nearest + 1 < len(sectors)
    here, there = (nearest, (nearest + 1) % len(sectors)) if has_next else (nearest - 1, nearest)
    a, b = across(sectors[here], 0.5), across(sectors[there], 0.5)
    fx, fz = b[0] - a[0], b[2] - a[2]
    norm = math.hypot(fx, fz) or 1
    return {"line": [dm(v) for p in ends for v in p], "forward": [round(fx / norm, 4), round(fz / norm, 4)]}


def dm(meters):
    return round(meters * DECIMETERS_PER_METER)


def level_route(game, folder):
    level = folder.rstrip("/").rsplit("/", 1)[1]
    path = os.path.join(game, folder, level + ".scne")
    if not os.path.exists(path):
        return None
    data = decompress(path, SCENE_DATA_START)
    routes = read_routes(data)
    if not routes:
        return None
    shaped = []
    for route in routes:
        safe_left, safe_right = edges(route["sectors"], 0)
        race_left, race_right = edges(route["sectors"], 1)
        shaped.append({"loop": route["loop"],
                       "safe": [[dm(v) for v in l + r] for l, r in zip(safe_left, safe_right)],
                       "race": [[dm(v) for v in l + r] for l, r in zip(race_left, race_right)]})
    return {"version": ROUTE_FORMAT_VERSION, "routes": shaped,
            "finish": finish_line(read_checkpoints(data), routes[0])}


# ---------------------------------------------------------------- output
def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def sql_text(s):
    return "'" + s.replace("'", "''") + "'"


def main(game):
    os.makedirs(OUT_DIR, exist_ok=True)
    statements, saved, skipped, seen = [], 0, [], set()
    for track, variation, folder in events(game):
        # a few names have two events with their own copy of the level (e.g. a career event's): the first listed is
        # the one checked against replays (Devil's Canyon / Race Track: crm02_1, not crm02_3)
        if (track, variation) in seen:
            continue
        seen.add((track, variation))
        route = level_route(game, folder)
        if route is None:
            skipped.append(f"{track} / {variation}")
            continue
        entry = {"track": track, "variation": variation, "level": folder, "route": route}
        with open(os.path.join(OUT_DIR, f"{slug(track)}--{slug(variation)}.json"), "w") as f:
            json.dump(entry, f, separators=(",", ":"))
        saved += 1
        statements.append(
            f"update wf1.track_variations tv\n"
            f"set route = $route${json.dumps(route, separators=(',', ':'))}$route$::jsonb\n"
            f"from wf1.tracks t\n"
            f"where tv.track_id = t.id and lower(t.name) = lower({sql_text(track)}) "
            f"and lower(tv.name) = lower({sql_text(variation)});\n")
    with open(os.path.join(OUT_DIR, "load.sql"), "w") as f:
        f.write("-- Written by tools/extract-track-routes.py: every variation's road and finish line. Safe to run again.\n\n")
        f.write("\n".join(statements))
    print(f"{saved} variations saved to {OUT_DIR}, load.sql written")
    if skipped:
        print(f"no route in their level: {', '.join(skipped)}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
