"""Replace the surveyed apartment exteriors in the existing city mesh banks."""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
import struct
import math

import numpy as np

from terrace_apartments import COMPONENT_SEED_OFFSET, apartment_mesh, layouts


DTYPES = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
DIMENSIONS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


class TileBank:
    def __init__(self, path):
        raw = path.read_bytes()
        magic, version, length, head_size, chunk = struct.unpack_from('<4sIII4s', raw)
        if magic != b'glTF' or version != 2 or length != len(raw) or chunk != b'JSON':
            raise ValueError(f'Unexpected tile bank at {path}')
        self.doc = json.loads(raw[20:20+head_size])
        self.data = memoryview(raw)[28+head_size:]
        self.revised = {}

    def array(self, index):
        info = self.doc['accessors'][index]
        view = self.doc['bufferViews'][info['bufferView']]
        dim = DIMENSIONS[info['type']]
        dtype = np.dtype(DTYPES[info['componentType']])
        return np.ndarray((info['count'], dim), dtype=dtype, buffer=self.data,
                          offset=view.get('byteOffset', 0) + info.get('byteOffset', 0),
                          strides=(view.get('byteStride', dim*dtype.itemsize), dtype.itemsize))

    def replace(self, index, data):
        info = self.doc['accessors'][index]
        info['count'] = len(data)
        if 'min' in info:
            info['min'] = data.min(axis=0).tolist()
            info['max'] = data.max(axis=0).tolist()
        self.revised[info['bufferView']] = np.ascontiguousarray(data).tobytes()

    def save(self, dest):
        buffer = bytearray()
        for i, view in enumerate(self.doc['bufferViews']):
            offset = view.get('byteOffset', 0)
            body = self.revised.get(i, self.data[offset:offset+view['byteLength']])
            buffer.extend(b'\0'*(-len(buffer)%4))
            view.update(byteOffset=len(buffer), byteLength=len(body))
            buffer.extend(body)
        buffer.extend(b'\0'*(-len(buffer)%4))
        self.doc['buffers'][0]['byteLength'] = len(buffer)
        head = json.dumps(self.doc, separators=(',', ':')).encode()
        head += b' '*(-len(head)%4)
        dest.parent.mkdir(parents=True, exist_ok=True)
        with dest.open('wb') as file:
            file.write(struct.pack('<4sIII4s', b'glTF', 2, 28+len(head)+len(buffer), len(head), b'JSON'))
            file.write(head)
            file.write(struct.pack('<I4s', len(buffer), b'BIN\0'))
            file.write(buffer)


def discard_wall_panels(positions, indices, traits, records, keep):
    # The old window surfaces store a panel seed independent of the building mesh.
    # They are coplanar with the surveyed tier walls and have the tier's exact orientation.
    styles = traits[indices, 0]
    candidates = np.flatnonzero(((styles >= 49.5) & (styles < 79.5)).all(axis=1))
    if not len(candidates):
        return 0
    panels = positions[indices[candidates]]
    low, high = panels.min(axis=1), panels.max(axis=1)
    bounds_low, bounds_high = low.min(axis=0), high.max(axis=0)
    old = np.zeros(len(panels), dtype=bool)
    for record in records:
        radius = math.hypot(*record['tiers'][0][2:4])/2 + 1.05
        x,z = record['x'],record['z']
        if not(bounds_low[0]-radius<=x<=bounds_high[0]+radius and bounds_low[2]-radius<=z<=bounds_high[2]+radius):
            continue
        c,s = math.cos(record['angle']),math.sin(record['angle'])
        dx,dz = panels[:,:,0]-x, panels[:,:,2]-z
        u,v = dx*c+dz*s, -dx*s+dz*c
        u0,u1 = u.min(axis=1),u.max(axis=1)
        v0,v1 = v.min(axis=1),v.max(axis=1)
        on_u,on_v = u1-u0<.035,v1-v0<.035
        uc,vc = (u0+u1)/2,(v0+v1)/2
        for tu,tv,width,depth,bottom,top in record['tiers'][1:]:
            # The original eaves and service-window caps can shift a pane almost
            # one metre beyond the wall. The complete pane must still fit that tier.
            at_u = on_u & (abs(abs(uc-tu)-width/2)<1.06) & (v0>=tv-depth/2-.19) & (v1<=tv+depth/2+.19)
            at_v = on_v & (abs(abs(vc-tv)-depth/2)<1.06) & (u0>=tu-width/2-.19) & (u1<=tu+width/2+.19)
            old |= (low[:,1]>=bottom-.06) & (high[:,1]<=top+.06) & (at_u | at_v)
    keep[candidates[old]] = False
    return int(old.sum())


def obsolete_faces(bank, primitive, buildings, removed):
    indices = bank.array(primitive['indices']).reshape(-1, 3)
    fields = primitive['attributes']
    traits = bank.array(fields['TEXCOORD_1'])
    seeds = traits[:, 1].astype(np.int32)
    face_seeds = seeds[indices]
    first = face_seeds[:, 0]
    keys = np.intersect1d(np.unique(first), buildings.keys_array)
    keep = np.ones(len(indices), dtype=bool)
    positions = bank.array(fields['POSITION'])
    for key in keys:
        candidate = np.flatnonzero((face_seeds == key).all(axis=1))
        if key >= COMPONENT_SEED_OFFSET:
            keep[candidate] = False
            continue
        building = buildings.by_seed[key]
        matching = candidate[(traits[indices[candidate], 0] < 45).all(axis=1)]
        points = positions[indices[matching]]
        u, v = points[:, :, 0] - building['x'], points[:, :, 2] - building['z']
        c, s = math.cos(building['angle']), math.sin(building['angle'])
        width, depth = building['tiers'][0][2:4]
        within_lot = (abs(u*c+v*s).max(axis=1) < .82*width+2.5) & (abs(-u*s+v*c).max(axis=1) < .82*depth+2.5)
        upper = points[:, :, 1].min(axis=1) >= building['tiers'][1][4] - .12
        cut = matching[within_lot & upper]
        keep[cut] = False
        removed[building['id']] += len(cut)
    removed['old window panels'] += discard_wall_panels(positions, indices, traits, buildings.by_seed.values(), keep)
    return indices, keep


class BuildingSelection:
    def __init__(self, records):
        self.by_seed = {item['seed']: item for item in records}
        seeds = np.asarray(list(self.by_seed), dtype=np.int32)
        self.keys_array = np.concatenate((seeds, seeds + COMPONENT_SEED_OFFSET))


def replace_mesh(bank, primitive, indices, keep, additions):
    used, retained_indices = np.unique(indices[keep].ravel(), return_inverse=True)
    arrays = [retained_indices]
    offset = len(used)
    for attributes, new_indices in additions:
        arrays.append(new_indices + offset)
        offset += len(attributes['POSITION'])
    merged = np.concatenate(arrays).astype('<u4')
    if not len(merged):
        raise ValueError('A city chunk lost its entire mesh')
    for name, slot in primitive['attributes'].items():
        existing = bank.array(slot)[used]
        bank.replace(slot, np.concatenate([existing, *(attrs[name] for attrs, _ in additions)]))
    bank.replace(primitive['indices'], merged)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='project shanghai asset root')
    parser.add_argument('output', type=Path, help='write only the modified GLB banks here')
    args = parser.parse_args()

    records = layouts()
    selection = BuildingSelection(records)
    pending = defaultdict(list)
    for record in records:
        key = f"tile_{int(record['x']//256)}_{int(record['z']//256)}"
        pending[key].append(record)
    removed = Counter()
    counts = Counter()
    for folder in ('city', 'city-near'):
        for path in sorted((args.source/folder).glob('bank-*.glb')):
            bank = TileBank(path)
            for mesh in bank.doc['meshes']:
                primitive, = mesh['primitives']
                indices, keep = obsolete_faces(bank, primitive, selection, removed)
                placed = pending.pop(mesh['name'], []) if folder == 'city' else []
                if keep.all() and not placed:
                    continue
                additions = [apartment_mesh(record) for record in placed]
                replace_mesh(bank, primitive, indices, keep, additions)
                counts['apartments'] += len(additions)
                counts['new triangles'] += sum(len(index)//3 for _, index in additions)
            if bank.revised:
                bank.save(args.output/folder/path.name)
                counts[folder+' banks'] += 1
    if pending or counts['apartments'] != len(records):
        raise ValueError(f'No city mesh for apartment cells {list(pending)}')
    counts['old window panels'] = removed.pop('old window panels',0)
    counts['obsolete triangles'] = sum(removed.values())
    print(dict(counts))


if __name__ == '__main__':
    main()
