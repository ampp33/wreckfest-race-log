#!/usr/bin/env python3
"""Extract the lie of the land around every track variation's road from a Wreckfest install, for the replay viewer.

  python3 tools/extract-track-terrain.py <Wreckfest folder> [track name ...]

Writes tools/track-terrain/<track>--<variation>.json for every variation (or only those of the tracks named), and
tools/track-terrain/load.sql, which sets track_variations.terrain for each (matched by track and variation name, like
tools/extract-track-routes.py's load.sql). Run load.sql in the Supabase SQL editor; it's safe to run again.

Where the land comes from: the level's render meshes (the game has no separate height map). A layout's scene
(data/art/levels/<env>/<level>/<level>.scne, decompressed like the route extractor's) holds its own meshes and refers
to other scenes ("xrefs": the environment's <env>NN_base.scne with the terrain, and props). An xref's record starts
with the matrix placing it: a 4x4 matrix, a scale (3 floats), 2 u32, then a u32 name length and the name, a 4-byte
type tag (encs), a u32 path length and the path. (The matrix after the path is the next record's.) Most bases sit
where they are; Clayridge's are moved 300 m east and south, Savolax's turned half round, FinnCross's main layout's moved
100 m south. Scenes under data/art/levels/ are read; props (data/art/objects/) are not.
In a scene (tags stored reversed in the file):
  node   a 4x4 matrix (row-major, position in the last row) and a bounding box, then its pmsh chunk: the matrix sits
         NODE_BEFORE_PMSH bytes before the tag. A node's closing pmsh has no matrix before it (skipped).
  batch  one material's part of a node's mesh: a 40-byte header (center xyz, scale, bounding box min xyz, max xyz)
         right before its mtrl chunk (u32 version, u32, u32 name length, name), then a vert chunk (u32 version, u32
         count, 32-byte vertices starting with int16 x, y, z) and a tria chunk (u32 version, u32 count, u16 corner
         triples). A vertex is center + int16 * scale, placed by its node's matrix, then by its xref's.
Checked against one stored replay each of 85 variations: on 74 the cars ride a steady 0.3-0.4 m over the land found
here; the rest have bridges (the road under one gets its deck's height) or stunt structures that aren't land.

Which meshes are land, by their material's #tags (names are free-form; the tags are the game's surface types):
  near   a drivable surface (asphalt, gravel..., offroad..., mud, slowdown) or the terrain blend shader, and no decal
         or tree
  far    the distant scenery (lofi, noshadow, or a vista/terrain/filler/background name): used only where there's no
         near land, so a house in the backdrop never stands in for the ground by the road
The sky dome (#horizon) and ground-cover meshes (a "foliage" name) are never land; backdrop meshes (a "distant" name)
are far land whatever their tags. Where both miss, the height is filled in from the points around it.

Saved shape (version 1), in decimeters in the game's coordinates, like the replays and routes:
  {"version": 1, "origin": [x, z], "cell": c, "columns": n, "rows": m, "heights": [h, ...], "surfaces": "0012..."}
heights: the land's height at origin + (column * cell, row * cell), row by row (row 0 first, each row's columns in
order). surfaces: what the land is there, one digit per point in the same order (SURFACE_CODES: 0 plain land or
unknown, 1 asphalt, 2 gravel, 3 sand, 4 grass, 5 mud), from the material's surface tag. edgeDistances (optional, older
files lack it), so the reader can draw an edge where it is between grid points, straight where it's straight: for each
point with another surface within EDGE_REACH points each way (a 5 x 5 square), in grid order, and for each surface in
that square, in code order, two base-36 characters (0-9 then a-z): n, 0..1295, for the point's signed distance to
that surface's edge, (n / 1295 * 2 - 1) * EDGE_RANGE_CELLS cells, < 0 inside it. The grid is a square on the
roads' middle reaching AREA_RADII road radii each way (the radius: half the diagonal of every AI route's extent, branches
included, so it covers the replay viewer's land, which is drawn around the routes it shows).
"""
import bisect
import importlib.util
import json
import math
import os
import re
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "track-terrain")
_spec = importlib.util.spec_from_file_location("routes", os.path.join(HERE, "extract-track-routes.py"))
routes = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(routes)

LEVEL_SCENE = re.compile(rb"data/art/levels/[a-z0-9_/]+\.scne")
MATRIX_FLOATS = 16
IDENTITY = (1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)
NODE_BEFORE_PMSH = 88        # the node's matrix (64 bytes) and bounding box (24) come before its pmsh tag
BATCH_HEADER_BYTES = 40      # center xyz, scale, bounding box min xyz, max xyz, before the batch's mtrl tag
MATERIAL_NAME_AT = 12        # in mtrl: u32 version, u32, u32 name length, then the name
XREF_MATRIX_BEFORE_NAME = 84  # in an xref's record: its matrix (64 bytes), scale (12) and 2 u32 (8), then the name length
XREF_TYPE_TAG_BYTES = 4       # between an xref's name and its path's length: the scene type's tag
LONGEST_XREF_NAME = 200
COUNT_AT = 8                # in vert and tria: u32 version, then u32 count
VERTEX_BYTES = 32
TERRAIN_FORMAT_VERSION = 1

NEAR_TAGS = {"asphalt", "gravel", "graveldark", "gravelredclay", "offroadfoliage", "offroadsand", "mud", "slowdown",
             "blend"}
NOT_LAND_TAGS = {"decal", "xtree", "horizon"}
NOT_LAND_NAMES = ("foliage",)  # ground-cover meshes that scatter grass and bushes, floating metres over Savolax's pit
DISTANT_NAMES = ("distant",)   # backdrop terrain, far whatever its surface tag (Rockfield's lies over the track)
FAR_TAGS = {"lofi", "noshadow"}
FAR_NAMES = ("vista", "terrain", "filler", "background", "desert", "mountain")
NEAR, FAR = 2, 1             # a land kind's rank: a nearer kind always wins over a farther one
# what the land is made of, by its material's first surface tag; saved as one digit per grid point
PLAIN_LAND = 0
SURFACE_CODES = {"asphalt": 1, "gravel": 2, "graveldark": 2, "gravelredclay": 2, "offroadsand": 3,
                 "offroadfoliage": 4, "mud": 5}
ASPHALT = SURFACE_CODES["asphalt"]
EDGE_REACH = 2               # points with another surface this many points away (the reader's B-spline's reach) get
                             # their distances to the edges saved
EDGE_RANGE_CELLS = 2.5       # distances saved between -this and this many cells (EDGE_REACH points diagonally away, ~2.8,
                             # weigh next to nothing in the B-spline)
DISTANCE_DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz"   # a distance: two of these, 0..1295 across the range
BISECT_STEPS = 12            # halvings of a grid side to find where an edge crosses it (a 3 m side: under 1 mm)

AREA_RADII = 1.3             # the grid reaches this many road radii from the road's middle (the replay's land: 1.25)
GRID_POINTS = 385            # points per side at most (fine enough for jumps' lips: Dirt Devil's rise 1 m in 4 m) ...
MIN_CELL_METERS = 2.0        # ... unless that makes cells smaller than this
DECIMETERS_PER_METER = 10


# ---------------------------------------------------------------- a scene's land, as triangles
def land_kind(material):
    """(NEAR or FAR, surface code) for a material name, None when it isn't land"""
    name, *tag_list = material.lower().split("#")
    tags = set(tag_list)
    surface = next((SURFACE_CODES[tag] for tag in tag_list if tag in SURFACE_CODES), PLAIN_LAND)
    if tags & NOT_LAND_TAGS or any(word in name for word in NOT_LAND_NAMES):
        return None
    if any(word in name for word in DISTANT_NAMES):
        return FAR, PLAIN_LAND
    if tags & NEAR_TAGS:
        return NEAR, surface
    if tags & FAR_TAGS or any(word in name for word in FAR_NAMES):
        return FAR, PLAIN_LAND
    return None


def transform(m, x, y, z):
    """a point times a row-major 4x4 matrix (position in the last row)"""
    return (x * m[0] + y * m[4] + z * m[8] + m[12],
            x * m[1] + y * m[5] + z * m[9] + m[13],
            x * m[2] + y * m[6] + z * m[10] + m[14])


def is_node_matrix(m):
    return m[15] == 1 and m[3] == m[7] == m[11] == 0


def tag_offsets(data, tag):
    """where a chunk tag is, as stored (reversed) in the file"""
    return [m.start() for m in re.finditer(re.escape(tag[::-1].encode()), data)]


def scene_land(data):
    """[((kind, surface), (a, b, c))]: every land triangle in a scene, in the scene's own coordinates (meters)"""
    nodes = [p for p in tag_offsets(data, "pmsh") if p >= NODE_BEFORE_PMSH
             and is_node_matrix(struct.unpack_from(f"<{MATRIX_FLOATS}f", data, p - NODE_BEFORE_PMSH))]
    verts, trias = tag_offsets(data, "vert"), tag_offsets(data, "tria")
    out = []
    for material_at in tag_offsets(data, "mtrl"):
        name_length = struct.unpack_from("<I", data, material_at + MATERIAL_NAME_AT)[0]
        name_at = material_at + MATERIAL_NAME_AT + 4
        kind = land_kind(data[name_at:name_at + name_length].decode("latin1"))
        if kind is None:
            continue
        cx, cy, cz, scale = struct.unpack_from("<4f", data, material_at - BATCH_HEADER_BYTES)
        node = bisect.bisect(nodes, material_at) - 1
        matrix = struct.unpack_from(f"<{MATRIX_FLOATS}f", data, nodes[node] - NODE_BEFORE_PMSH) if node >= 0 else IDENTITY
        vert = verts[bisect.bisect(verts, material_at)]
        tria = trias[bisect.bisect(trias, vert)]
        points = []
        for k in range(struct.unpack_from("<I", data, vert + COUNT_AT)[0]):
            qx, qy, qz = struct.unpack_from("<3h", data, vert + COUNT_AT + 4 + k * VERTEX_BYTES)
            points.append(transform(matrix, cx + qx * scale, cy + qy * scale, cz + qz * scale))
        triangle_count = struct.unpack_from("<I", data, tria + COUNT_AT)[0]
        corners = struct.unpack_from(f"<{triangle_count * 3}H", data, tria + COUNT_AT + 4)
        out += [(kind, (points[corners[i]], points[corners[i + 1]], points[corners[i + 2]]))
                for i in range(0, len(corners), 3)]
    return out


def xref_matrix(layout, path_at):
    """the matrix at the start of the xref record whose path starts at `path_at`, walking back over its name"""
    name_end = path_at - 4 - XREF_TYPE_TAG_BYTES
    for name_length in range(1, LONGEST_XREF_NAME):
        name_length_at = name_end - name_length - 4
        matrix_at = name_length_at - XREF_MATRIX_BEFORE_NAME
        if matrix_at >= 0 and struct.unpack_from("<I", layout, name_length_at)[0] == name_length:
            return struct.unpack_from(f"<{MATRIX_FLOATS}f", layout, matrix_at)
    return IDENTITY


def xrefs(layout):
    """[(scene path, placing matrix)] for the level scenes a layout refers to"""
    return [(m.group().decode(), xref_matrix(layout, m.start())) for m in LEVEL_SCENE.finditer(layout)
            if struct.unpack_from("<I", layout, m.start() - 4)[0] == len(m.group())]   # a length-prefixed reference


_scene_cache = {}


def base_land(game, path):
    """a base scene's land triangles in its own coordinates; reverse and alternate layouts share their environment's"""
    if path not in _scene_cache:
        _scene_cache[path] = scene_land(routes.decompress(os.path.join(game, path), routes.SCENE_DATA_START))
    return _scene_cache[path]


def layout_land(game, layout):
    """every land triangle of a layout and the scenes it refers to, in the game's coordinates"""
    land = scene_land(layout)
    for path, matrix in xrefs(layout):
        land += [(kind, tuple(transform(matrix, *p) for p in corners)) for kind, corners in base_land(game, path)]
    return land


# ---------------------------------------------------------------- the grid
def grid_area(sectors):
    """(origin x, origin z, cell, points per side): a square on the roads' middle, AREA_RADII road radii each way.
    sectors: every route's, so the square covers whatever part of the roads the replay viewer draws land around."""
    xs = [v for row in sectors for v in (row[0], row[3])]
    zs = [v for row in sectors for v in (row[2], row[5])]
    middle_x, middle_z = (min(xs) + max(xs)) / 2, (min(zs) + max(zs)) / 2
    radius = math.hypot(max(xs) - min(xs), max(zs) - min(zs)) / 2
    reach = radius * AREA_RADII
    # a whole number of decimeters, as it's saved: a rounded cell would drift the far points meters off over 384 cells
    cell = max(MIN_CELL_METERS, math.ceil(2 * reach / (GRID_POINTS - 1) * DECIMETERS_PER_METER) / DECIMETERS_PER_METER)
    points = math.ceil(2 * reach / cell) + 1
    on_decimeter = lambda meters: math.floor(meters * DECIMETERS_PER_METER) / DECIMETERS_PER_METER   # as it's saved
    return on_decimeter(middle_x - reach), on_decimeter(middle_z - reach), cell, points


def height_in(triangle, det, x, z):
    """the triangle's height over (x, z), None when (x, z) is outside it seen from above. det: its determinant
    seen from above (the barycentric weights' denominator)"""
    a, b, c = triangle
    weight_a = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / det
    weight_b = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / det
    weight_c = 1 - weight_a - weight_b
    if weight_a < 0 or weight_b < 0 or weight_c < 0:
        return None
    return weight_a * a[1] + weight_b * b[1] + weight_c * c[1]


def flat_det(triangle):
    """the triangle's determinant seen from above, None for an upright one (no area from above)"""
    a, b, c = triangle
    det = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
    return None if abs(det) < 1e-9 else det


def grid_span(triangle, origin_x, origin_z, cell, points, margin=0.0):
    """(columns, rows): the ranges of grid points within `margin` meters of the triangle's extent"""
    xs, zs = [corner[0] for corner in triangle], [corner[2] for corner in triangle]
    columns = range(max(0, math.ceil((min(xs) - margin - origin_x) / cell)),
                    min(points - 1, math.floor((max(xs) + margin - origin_x) / cell)) + 1)
    rows = range(max(0, math.ceil((min(zs) - margin - origin_z) / cell)),
                 min(points - 1, math.floor((max(zs) + margin - origin_z) / cell)) + 1)
    return columns, rows


def rasterize(land, origin_x, origin_z, cell, points):
    """(heights, surfaces): the topmost height of the nearest kind of land at each grid point, None where there's none,
    and that land's surface code (PLAIN_LAND where there's none)"""
    best = [None] * (points * points)   # (kind, height, surface)
    for (kind, surface), triangle in land:
        det = flat_det(triangle)
        if det is None:
            continue
        columns, rows = grid_span(triangle, origin_x, origin_z, cell, points)
        for row in rows:
            z = origin_z + row * cell
            for column in columns:
                height = height_in(triangle, det, origin_x + column * cell, z)
                here = row * points + column
                if height is not None and (best[here] is None or (kind, height) > best[here][:2]):
                    best[here] = (kind, height, surface)
    return [entry and entry[1] for entry in best], [entry[2] if entry else PLAIN_LAND for entry in best]


# ---------------------------------------------------------------- the surfaces' edges, as distances
def near_edges(surfaces, points):
    """[(index, codes)]: the grid points with another surface within EDGE_REACH points each way, in grid order, and the
    surfaces there (sorted codes)"""
    near = []
    for row in range(points):
        for column in range(points):
            codes = {surfaces[near_row * points + near_column]
                     for near_row in range(max(0, row - EDGE_REACH), min(points, row + EDGE_REACH + 1))
                     for near_column in range(max(0, column - EDGE_REACH), min(points, column + EDGE_REACH + 1))}
            if len(codes) > 1:
                near.append((row * points + column, sorted(codes)))
    return near


def mixed_squares(surfaces, points):
    """the grid squares (each by its first corner's index) whose four corners aren't all one surface"""
    squares = []
    for row in range(points - 1):
        for column in range(points - 1):
            first = row * points + column
            corner_codes = {surfaces[first], surfaces[first + 1], surfaces[first + points], surfaces[first + points + 1]}
            if len(corner_codes) > 1:
                squares.append(first)
    return squares


def surface_lookup(land, origin_x, origin_z, cell, points, squares):
    """surface_at(x, z): the surface rasterize would find at any point of the given grid squares"""
    buckets = {square: [] for square in squares}
    for (kind, surface), triangle in land:
        det = flat_det(triangle)
        if det is None:
            continue
        # a square's first corner is within a cell before the triangle's extent if the square overlaps it
        columns, rows = grid_span(triangle, origin_x, origin_z, cell, points, margin=cell)
        for row in rows:
            for column in columns:
                bucket = buckets.get(row * points + column)
                if bucket is not None:
                    bucket.append((kind, surface, triangle, det))

    def surface_at(x, z):
        column = min(points - 2, int((x - origin_x) // cell))
        row = min(points - 2, int((z - origin_z) // cell))
        best = None
        for kind, surface, triangle, det in buckets[row * points + column]:
            height = height_in(triangle, det, x, z)
            if height is not None and (best is None or (kind, height) > best[:2]):
                best = (kind, height, surface)
        return best[2] if best else PLAIN_LAND
    return surface_at


def edge_pieces(surface_at, surfaces, origin_x, origin_z, cell, points, squares):
    """{(code, square): [(start, end)]}: each surface's edge through each mixed square, as straight pieces between
    where it crosses the square's sides (found by halving the side BISECT_STEPS times): marching squares, one surface
    at a time, inside or not"""
    place = lambda index: (origin_x + index % points * cell, origin_z + index // points * cell)
    crossings = {}

    def crossing(code, inside_corner, outside_corner):
        key = (code, inside_corner, outside_corner)
        if key not in crossings:
            (inside_x, inside_z), (outside_x, outside_z) = place(inside_corner), place(outside_corner)
            toward_inside, toward_outside = 0.0, 1.0   # how far along the side, from the inside corner
            for _ in range(BISECT_STEPS):
                middle = (toward_inside + toward_outside) / 2
                at = surface_at(inside_x + (outside_x - inside_x) * middle, inside_z + (outside_z - inside_z) * middle)
                if at == code:
                    toward_inside = middle
                else:
                    toward_outside = middle
            along = (toward_inside + toward_outside) / 2
            crossings[key] = (inside_x + (outside_x - inside_x) * along, inside_z + (outside_z - inside_z) * along)
        return crossings[key]

    pieces = {}
    for square in squares:
        corners = (square, square + 1, square + points + 1, square + points)   # around the square
        for code in {surfaces[corner] for corner in corners}:
            inside = [surfaces[corner] == code for corner in corners]
            # side k runs from corner k to corner k + 1; where it changes inside to out, the edge crosses it
            crossed = [crossing(code, *((corners[k], corners[(k + 1) % 4]) if inside[k] else (corners[(k + 1) % 4], corners[k])))
                       for k in range(4) if inside[k] != inside[(k + 1) % 4]]
            if len(crossed) == 2:
                pieces[(code, square)] = [tuple(crossed)]
            elif len(crossed) == 4:
                # a saddle: opposite corners alike; the square's middle says whether corners 0 and 2 join across it
                # (then corner 1 is cut off by sides 0 and 1) or 1 and 3 do (corner 0, by sides 3 and 0)
                (x, z) = place(square)
                middle_inside = surface_at(x + cell / 2, z + cell / 2) == code
                pairs = ((0, 1), (2, 3)) if middle_inside == inside[0] else ((3, 0), (1, 2))
                pieces[(code, square)] = [(crossed[a], crossed[b]) for a, b in pairs]
    return pieces


def distance_to_piece(x, z, start, end):
    """from (x, z) to the nearest point of the straight piece start..end"""
    along_x, along_z = end[0] - start[0], end[1] - start[1]
    length_squared = along_x * along_x + along_z * along_z
    share = 0.0 if length_squared == 0 else max(0.0, min(1.0, ((x - start[0]) * along_x + (z - start[1]) * along_z) / length_squared))
    return math.hypot(x - start[0] - along_x * share, z - start[1] - along_z * share)


def edge_distances(land, surfaces, origin_x, origin_z, cell, points):
    """edgeDistances (see the docstring): for each point near_edges finds, each surface there's signed distance from
    the point to its edge, in EDGE_RANGE_CELLS either way, as two DISTANCE_DIGITS characters"""
    squares = mixed_squares(surfaces, points)
    surface_at = surface_lookup(land, origin_x, origin_z, cell, points, squares)
    pieces = edge_pieces(surface_at, surfaces, origin_x, origin_z, cell, points, squares)
    base, steps = len(DISTANCE_DIGITS), len(DISTANCE_DIGITS) ** 2 - 1
    saved = []
    for here, codes in near_edges(surfaces, points):
        row, column = divmod(here, points)
        x, z = origin_x + column * cell, origin_z + row * cell
        for code in codes:
            nearest = math.inf
            # the edge is within EDGE_REACH points of here, so within the squares that far around
            for square_row in range(max(0, row - EDGE_REACH - 1), min(points - 1, row + EDGE_REACH + 1)):
                for square_column in range(max(0, column - EDGE_REACH - 1), min(points - 1, column + EDGE_REACH + 1)):
                    for start, end in pieces.get((code, square_row * points + square_column), ()):
                        nearest = min(nearest, distance_to_piece(x, z, start, end))
            cells = min(nearest / cell, EDGE_RANGE_CELLS)
            signed = -cells if surfaces[here] == code else cells   # inside the surface: < 0
            step = round((signed + EDGE_RANGE_CELLS) / (2 * EDGE_RANGE_CELLS) * steps)
            saved.append(DISTANCE_DIGITS[step // base] + DISTANCE_DIGITS[step % base])
    return "".join(saved)


def _check_edge_distances():
    """asphalt east of the slanted line x = 0.5 + 0.3 z, points 2 m apart: the saved distances are the line's"""
    slant, offset = 0.3, 0.5
    corners = [(offset + slant * -20, 0, -20), (30, 0, -20), (30, 0, 20), (offset + slant * 20, 0, 20)]
    land = [((NEAR, ASPHALT), (corners[0], corners[1], corners[2])), ((NEAR, ASPHALT), (corners[0], corners[2], corners[3]))]
    origin, cell, points = -8, 2, 9
    surfaces = rasterize(land, origin, origin, cell, points)[1]
    saved = edge_distances(land, surfaces, origin, origin, cell, points)
    base, steps = len(DISTANCE_DIGITS), len(DISTANCE_DIGITS) ** 2 - 1
    read = 0
    for here, codes in near_edges(surfaces, points):
        row, column = divmod(here, points)
        x, z = origin + column * cell, origin + row * cell
        east_of_line = (x - offset - slant * z) / math.hypot(1, slant)
        for code in codes:
            step = DISTANCE_DIGITS.index(saved[read]) * base + DISTANCE_DIGITS.index(saved[read + 1])
            read += 2
            meters = (step / steps * 2 - 1) * EDGE_RANGE_CELLS * cell
            expected = -east_of_line if code == ASPHALT else east_of_line
            expected = max(-EDGE_RANGE_CELLS * cell, min(EDGE_RANGE_CELLS * cell, expected))
            # (on the grid's border the nearest point of the line can be past it, where no pieces are)
            on_border = row in (0, points - 1) or column in (0, points - 1)
            assert on_border or abs(meters - expected) < 0.02, (row, column, code, meters, expected)
    assert read == len(saved) and read > 0


def fill_holes(heights, points):
    """points with no land take the average of their neighbors that have it, ring by ring inward"""
    neighbors = ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1))
    while None in heights:
        known = list(heights)
        for here, height in enumerate(known):
            if height is not None:
                continue
            row, column = divmod(here, points)
            around = [known[(row + dr) * points + column + dc] for dr, dc in neighbors
                      if 0 <= row + dr < points and 0 <= column + dc < points]
            around = [h for h in around if h is not None]
            if around:
                heights[here] = sum(around) / len(around)
        if heights == known:
            return None   # no land anywhere
    return heights


def level_terrain(game, folder):
    level = folder.rstrip("/").rsplit("/", 1)[1]
    path = os.path.join(game, folder, level + ".scne")
    if not os.path.exists(path):
        return None
    layout = routes.decompress(path, routes.SCENE_DATA_START)
    road = routes.read_routes(layout)
    if not road:
        return None
    origin_x, origin_z, cell, points = grid_area([row for route in road for row in route["sectors"]])
    land = layout_land(game, layout)
    heights, surfaces = rasterize(land, origin_x, origin_z, cell, points)
    heights = fill_holes(heights, points)
    if heights is None:
        return None
    distances = edge_distances(land, surfaces, origin_x, origin_z, cell, points)
    dm = routes.dm
    return {"version": TERRAIN_FORMAT_VERSION, "origin": [dm(origin_x), dm(origin_z)], "cell": dm(cell),
            "columns": points, "rows": points, "heights": [dm(h) for h in heights],
            "surfaces": "".join(str(code) for code in surfaces),
            "edgeDistances": distances}


# ---------------------------------------------------------------- output
def main(game, only_tracks):
    _check_edge_distances()
    os.makedirs(OUT_DIR, exist_ok=True)
    statements, saved, skipped, seen = [], 0, [], set()
    for track, variation, folder in routes.events(game):
        if (track, variation) in seen or (only_tracks and track.lower() not in only_tracks):
            continue
        seen.add((track, variation))   # the first event of a name is the one its route came from
        terrain = level_terrain(game, folder)
        if terrain is None:
            skipped.append(f"{track} / {variation}")
            continue
        entry = {"track": track, "variation": variation, "level": folder, "terrain": terrain}
        with open(os.path.join(OUT_DIR, f"{routes.slug(track)}--{routes.slug(variation)}.json"), "w") as f:
            json.dump(entry, f, separators=(",", ":"))
        saved += 1
        print(f"{track} / {variation}: {terrain['columns']}x{terrain['rows']} points, {terrain['cell'] / 10:g} m apart")
        statements.append(
            f"update wf1.track_variations tv\n"
            f"set terrain = $terrain${json.dumps(terrain, separators=(',', ':'))}$terrain$::jsonb\n"
            f"from wf1.tracks t\n"
            f"where tv.track_id = t.id and lower(t.name) = lower({routes.sql_text(track)}) "
            f"and lower(tv.name) = lower({routes.sql_text(variation)});\n")
    with open(os.path.join(OUT_DIR, "load.sql"), "w") as f:
        f.write("-- Written by tools/extract-track-terrain.py: the land around every variation's road. Safe to run again.\n\n")
        f.write("alter table wf1.track_variations add column if not exists terrain jsonb;\n\n")
        f.write("\n".join(statements))
    print(f"{saved} variations saved to {OUT_DIR}, load.sql written")
    if skipped:
        print(f"no terrain found: {', '.join(skipped)}")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    main(sys.argv[1], {name.lower() for name in sys.argv[2:]})
