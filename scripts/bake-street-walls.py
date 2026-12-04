"""Bake clearance for the ground-level market-to-quay walk from the imported native city GLBs."""
import base64
import json
import struct
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

LEFT, NORTH, CELL = -90, -235, 0.25
WIDTH, HEIGHT = 1280, 1800
LEVELS = (0.63, 1.24, 1.76)
EAST, SOUTH = LEFT + WIDTH * CELL, NORTH + HEIGHT * CELL


def attribute(document, data, index):
    accessor = document["accessors"][index]
    view = document["bufferViews"][accessor["bufferView"]]
    channels = {"SCALAR": 1, "VEC3": 3}[accessor["type"]]
    dtype = {5121: "u1", 5123: "<u2", 5125: "<u4", 5126: "<f4"}[accessor["componentType"]]
    offset = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
    return np.frombuffer(data, dtype, count=accessor["count"] * channels, offset=offset).reshape(-1, channels)


def street_faces(file):
    binary = file.read_bytes()
    length = struct.unpack_from("<I", binary, 12)[0]
    document = json.loads(binary[20:20 + length])
    data = memoryview(binary)[28 + length:]
    for mesh in document["meshes"]:
        if "moving" in mesh["name"]:
            continue
        for primitive in mesh["primitives"]:
            points = attribute(document, data, primitive["attributes"]["POSITION"])
            low, high = points.min(axis=0), points.max(axis=0)
            if low[0] > EAST or high[0] < LEFT or low[2] > SOUTH or high[2] < NORTH:
                continue
            indices = attribute(document, data, primitive["indices"]).reshape(-1, 3)
            faces = points[indices]
            low, high = faces.min(axis=1), faces.max(axis=1)
            inside = (low[:, 0] < EAST) & (high[:, 0] > LEFT) & (low[:, 2] < SOUTH) & (high[:, 2] > NORTH)
            for level in LEVELS:
                yield level, faces[inside & (low[:, 1] < level) & (high[:, 1] > level)]


def pixel(point):
    return round((float(point[0]) - LEFT) / CELL), round((float(point[2]) - NORTH) / CELL)


def draw_slice(pen, level, faces):
    for face in faces:
        hits = []
        for i, j in ((0, 1), (1, 2), (2, 0)):
            a, b = face[i], face[j]
            if a[1] <= level < b[1] or b[1] <= level < a[1]:
                hits.append(pixel(a + (b - a) * ((level - a[1]) / (b[1] - a[1]))))
        if len(hits) == 2:
            pen.line(hits, fill=255, width=1)


canvas = Image.new("L", (WIDTH, HEIGHT))
pen = ImageDraw.Draw(canvas)
for source in Path("shanghai/city").glob("bank-*.glb"):
    for level, faces in street_faces(source):
        draw_slice(pen, level, faces)

# Reserve one extra cell around the wall for the character capsule.
mask = np.asarray(canvas.filter(ImageFilter.MaxFilter(3))) != 0
bits = np.packbits(mask, axis=1, bitorder="little")
output = dict(x=LEFT, z=NORTH, step=CELL, width=WIDTH, height=HEIGHT,
              bits=base64.b64encode(bits.tobytes()).decode("ascii"))
Path("shanghai/street-walls.json").write_text(json.dumps(output, separators=(",", ":")), encoding="utf8")
print(f"{mask.sum()} blocked cells in the market-to-quay corridor")
