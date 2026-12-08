"""Read and update the indexed GLB banks used by the city cooker."""
import json
import struct

import numpy as np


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
