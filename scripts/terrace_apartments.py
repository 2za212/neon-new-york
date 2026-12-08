"""Shared exterior for the city's surveyed setback apartment buildings."""
import json
import math
from pathlib import Path

import numpy as np

from voxel_mesh import Blocks, shade


LAYOUTS = Path(__file__).with_name('terrace-apartment-layout.json')
STARTER_APARTMENT = 14453
COMPONENT_SEED_OFFSET = 100_000
SIDES = ((0, -1), (1, 0), (0, 1), (-1, 0))
FACE_INDEX = dict(zip(SIDES, (1, 2, 0, 3)))
FINISHES = (
    ('75858a', '566975', '9fa9a6', '415662'),
    ('828b80', '586b67', 'a6aca1', '435957'),
    ('89837b', '676c73', 'aaa79b', '4a5960'),
)


def layouts():
    return json.loads(LAYOUTS.read_bytes())


def replaces_mount(mount, by_id):
    building = by_id.get(mount['id'])
    return building is not None and mount['y'] >= building['tiers'][1][4] - .12


def face_builder(blocks, tier, normal):
    u, v, width, depth, _, _ = tier
    nx, nz = normal
    span = width if nz else depth
    edge = depth / 2 if nz else width / 2
    front = FACE_INDEX[normal]
    back = front ^ 1
    faces = tuple(i for i in range(6) if i != back)

    def box(across, y, offset, w, h, d, color, style=81, flat=False):
        x = u + nz * across + nx * (edge + offset)
        z = v - nx * across + nz * (edge + offset)
        blocks.box(x, y, z, w if nz else d, h, d if nz else w, color, style, (front,) if flat else faces)

    return box, span


def podium(blocks, tier, finish, starter):
    u, v, w, d, bottom, top = tier
    wall, frame, stone, shadow = finish
    blocks.box(u, top + .07, v, w + .19, .19, d + .19, frame)
    blocks.box(u, top + .21, v, w + .37, .10, d + .37, stone)
    if starter:
        return
    for side in SIDES:
        face, span = face_builder(blocks, tier, side)
        # The broad sill and taller piers use the existing apron and leave unit doors clear.
        count = max(3, round(span / 3.4))
        pitch = span / count
        for j in range(count):
            x = (j + .5 - count / 2) * pitch
            if side == SIDES[0] and abs(x) < 1.55:
                continue
            face(x, bottom + .26, .015, pitch - .06, .31, .17, shadow)
            face(x + pitch * .37, bottom + 1.48, .028, .22, 2.67, .16, wall)
        face(0, top - .60, .085, span - .35, .19, .24, frame)


def residential_floor(blocks, tier, floor, base, rise, finish, seed, gallery_side):
    u, v, w, d, _, _ = tier
    wall, frame, stone, shadow = finish
    blocks.box(u, base + .095, v, w + .14, .19, d + .14, stone)
    blocks.box(u, base + .30, v, w + .04, .23, d + .04, frame)
    for side in SIDES:
        face, span = face_builder(blocks, tier, side)
        gallery = side in (SIDES[0], gallery_side)
        setback = -.99 if gallery else -.30
        usable = span - .82
        bays = max(2, round(usable / 3.85))
        pitch = usable / bays
        post_height = rise - .34
        face(0, base + rise / 2, setback - .12, usable, rise - .21, .24, wall, flat=True)
        for i in range(bays + 1):
            x = (i - bays / 2) * pitch
            thickness = .42 if i in (0, bays) else .22
            # The continuous exterior piers carry the slabs past both ends of the gallery.
            face(x, base + .24 + post_height / 2, -.19, thickness, post_height, .49,
                 shade(wall, (i + floor) % 3 * 6 - 6))
            if i in (0, bays) or i % 2 == 1:
                face(x, base + rise - .31, -.09, thickness + .17, .24, .54, frame)
                face(x, base + .41, -.14, thickness + .15, .19, .46, frame)
        for bay in range(bays):
            x = (bay + .5 - bays / 2) * pitch
            variant = (seed + bay * 5 + floor * 3 + SIDES.index(side)) % 8
            sill, head = base + rise * .30, base + rise * .82
            door = gallery and (bay + floor) % 3 == 0
            low = base + .31 if door else sill
            window = pitch * (.69 if door else .76)
            face(x, (low + head) / 2, setback + .016, window + .15, head - low + .17, .12, shadow, flat=True)
            lit = variant in (1, 4, 6)
            glass = 'bca88a' if lit else '506b77'
            if lit and variant == 6:
                glass = '8fab9d'
            face(x, (low + head) / 2, setback + .080, window, head - low, .036, glass, -.59 if lit else 81, flat=True)
            face(x, (low + head) / 2, setback + .114, .073, head - low, .069, frame, flat=True)
            face(x, low + (head - low) * .61, setback + .117, window, .073, .075, frame, flat=True)
            face(x, low - .045, setback + .13, window + .21, .12, .39, stone)
            if gallery and variant in (0, 4):
                face(x, base + .59, setback + .47, .49, .40, .34, frame)
                face(x, base + .84, setback + .47, .51, .10, .37, stone)
            elif gallery and variant == 2:
                face(x, base + .50, -.37, .46, .24, .35, '6e6250')
                face(x - .09, base + .68, -.36, .17, .23, .17, '809685')
            if gallery and bay % 2 == 0:
                face(x, base + rise - .34, -.62, .45, .063, .20, 'd5bc96', -.76)
        face(0, base + rise - .13, -.06, span - .14, .20, .42, stone)
        if gallery:
            face(0, base + 1.19, -.01, span - .31, .092, .118, frame)
            face(0, base + .57, -.025, span - .31, .068, .078, frame)
            posts = 2 * bays
            for i in range(posts + 1):
                x = (i / posts - .50) * (span - .38)
                face(x, base + .79, -.025, .069, .78, .091, shadow)


def folded_roof(blocks, tier, finish, height_limit, starter):
    u, v, width, depth, _, top = tier
    wall, frame, stone, shadow = finish
    blocks.box(u, top + .04, v, width + .28, .20, depth + .24, frame)
    blocks.box(u, top + .19, v, width + .03, .12, depth + .02, stone)
    if starter:
        # The existing roof deck sits on the central plant volume above this tier.
        blocks.box(u - .04, top + 1.07, v, width * .68, 1.80, depth * .70, shadow)
        blocks.box(u - .04, top + 2.02, v, width * .70, .18, depth * .72, frame)
        return
    roof_width, half = width * .81, depth * .35
    rise = min(1.38, max(.51, height_limit - top - .24))
    for i in range(12):
        height = .16 + rise * min(i + 1, 12 - i) / 6
        z = v + (i - 5.5) * half / 6
        top_y = top + .26 + height
        blocks.box(u, top + .26 + height / 2, z, roof_width, height, half / 6 + .007,
                   shade(frame, (i % 3 - 1) * 7))
        for seam in (-.33, -.11, .11, .33):
            blocks.box(u + seam * roof_width, top_y + .035, z, .052, .074, half / 6, shadow)
    blocks.box(u, top + rise + .44, v, roof_width + .14, .10, .23, stone)
    for side in (-1, 1):
        x = u + side * (width * .46 - .12)
        blocks.box(x, top + .49, v + depth * .20, .40, .57, 1.26, wall)
        blocks.box(x, top + .80, v + depth * .20, .47, .12, 1.38, stone)


def apartment_mesh(record):
    seed = record['seed']
    tiers = record['tiers']
    starter = seed == STARTER_APARTMENT
    finish = FINISHES[seed % len(FINISHES)]
    blocks = Blocks()
    podium(blocks, tiers[0], finish, starter)
    floor = 0
    for tier in tiers[1:]:
        u, v, w, d, bottom, top = tier
        wall, frame, _, _ = finish
        blocks.box(u, (bottom + top) / 2, v, w - 2.40, top - bottom + .09, d - 2.40, wall)
        floors = max(1, round((top - bottom) / 3.16))
        rise = (top - bottom) / floors
        gallery_side = SIDES[-1] if seed % 2 else SIDES[1]
        for i in range(floors):
            residential_floor(blocks, tier, floor, bottom + i * rise, rise, finish, seed, gallery_side)
            floor += 1
        blocks.box(u, top + .035, v, w + .19, .17, d + .19, frame)
    folded_roof(blocks, tiers[-1], finish, record['roof'], starter)

    points, normals, colors, traits, indices = blocks.mesh()
    c, s = math.cos(record['angle']), math.sin(record['angle'])
    rotation = np.asarray(((c, 0, s), (0, 1, 0), (-s, 0, c)), dtype='<f4')
    points = points @ rotation + np.asarray((record['x'], 0, record['z']), dtype='<f4')
    traits[:, 1] = COMPONENT_SEED_OFFSET + seed
    return {
        'POSITION': points,
        'NORMAL': normals @ rotation,
        'COLOR_0': colors,
        'TEXCOORD_0': np.zeros((len(points), 2), dtype='<f4'),
        'TEXCOORD_1': traits,
    }, indices
