"""Arrange actual before/after screenshots for one-by-one visual review."""
from collections import defaultdict
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageStat
import json
import sys

ROOT = Path(__file__).resolve().parents[1] / 'artifacts' / 'full-scene'
rows = json.loads((ROOT / 'scene-pairs.json').read_text(encoding='utf-8'))
pending = '--pending' in sys.argv
if pending:
    rows = [row for row in rows if row['status'] != '通过']
font_path = Path('C:/Windows/Fonts/msyh.ttc')
title = ImageFont.truetype(str(font_path), 30)
label = ImageFont.truetype(str(font_path), 17)
small = ImageFont.truetype(str(font_path), 15)


def frame(path, size):
    with Image.open(ROOT / path) as source:
        return source.convert('RGB').resize(size, Image.Resampling.LANCZOS)


def measure(before, after):
    difference = ImageChops.difference(before, after)
    box = (before.width // 10, before.height // 4, before.width * 9 // 10, before.height * 9 // 10)
    delta = ImageStat.Stat(difference.crop(box))
    return round(sum(delta.mean) / 3, 2)


def board(group, batch, order, folder):
    w, h = 296, 167
    pad, gutter, tracks = 23, 14, 2
    card_w = 2 * w + gutter
    row_h = h + 44
    cols = (len(batch) + tracks - 1) // tracks
    sheet = Image.new('RGB', (2 * pad + tracks * card_w + gutter, 78 + cols * row_h), '#151b29')
    draw = ImageDraw.Draw(sheet)
    draw.text((pad, 12), group, font=title, fill='#ecf2f8')
    draw.text((pad, 52), '每组左侧为改前，右侧为改后', font=small, fill='#b7c9d8')
    for idx, row in enumerate(batch):
        first, last = frame(row['before'], (w, h)), frame(row['after'], (w, h))
        x = pad + (idx % tracks) * (card_w + gutter)
        y = 78 + (idx // tracks) * row_h
        draw.text((x, y), row['label'][:24], font=label, fill='#e6f0fa')
        draw.text((x + card_w, y + 2), row['id'][-26:], font=small, fill='#9fc5cc', anchor='ra')
        sheet.paste(first, (x, y + 27))
        sheet.paste(last, (x + w + gutter, y + 27))
        row['pixelDelta'] = measure(first, last)
    group_id = next(index for index, label in enumerate(grouped, 1) if label == group)
    sheet.save(folder / f'{group_id}-{order:02}.jpg', quality=94, subsampling=0, optimize=True)


def motion_board(group, batch, order, folder):
    width, height = 228, 128
    columns, padding = 5, 16
    row_height = height + 36
    row_count = (len(batch) + columns - 1) // columns
    sheet = Image.new('RGB', (padding + columns * (width + padding), 72 + row_count * row_height), '#151b29')
    draw = ImageDraw.Draw(sheet)
    draw.text((padding, 12), f'{group} · 改后游玩复查', font=title, fill='#ecf2f8')
    for index, row in enumerate(batch):
        x = padding + (index % columns) * (width + padding)
        y = 62 + (index // columns) * row_height
        draw.text((x, y), row['label'][:16], font=small, fill='#e6f0fa')
        sheet.paste(frame(row['motionImage'], (width, height)), (x, y + 22))
    group_id = next(index for index, label in enumerate(grouped, 1) if label == group)
    sheet.save(folder / f'复查-{group_id}-{order:02}.jpg', quality=94, subsampling=0, optimize=True)


grouped = defaultdict(list)
for row in rows:
    if row.get('before') and row.get('after'):
        grouped[row['type']].append(row)
target = ROOT / ('待验对比' if pending else '逐项对比')
target.mkdir(exist_ok=True)
for group, choices in grouped.items():
    for start in range(0, len(choices), 12):
        board(group, choices[start:start + 12], start // 12 + 1, target)
    movements = [row for row in choices if row.get('motionImage')]
    for start in range(0, len(movements), 20):
        motion_board(group, movements[start:start + 20], start // 20 + 1, target)
metrics = [{'id': row['id'], 'delta': row.get('pixelDelta')} for row in rows if 'pixelDelta' in row]
measure_file = ROOT / ('pending-pixels.json' if pending else 'paired-pixels.json')
measure_file.write_text(json.dumps(metrics, ensure_ascii=False, indent=2), encoding='utf-8')
