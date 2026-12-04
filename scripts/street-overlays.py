"""Convert the original street-light projections and their moving counterparts to native meshes."""
from pathlib import Path
import json
import struct
import sys

import numpy as np
from PIL import Image

source, output = map(Path, sys.argv[1:])
scene = json.loads((source / 'scene-city.json').read_bytes())
payload = bytearray()
views, accessors, meshes = [], [], []
positions, colors, indices = [], [], []


def attribute(values, dtype, component, kind):
    data = np.asarray(values, dtype=dtype)
    payload.extend(b'\0' * (-len(payload) % 4))
    views.append(dict(buffer=0, byteOffset=len(payload), byteLength=data.nbytes))
    payload.extend(data.tobytes())
    acc = dict(bufferView=len(views)-1, componentType=component, type=kind, count=len(data))
    if kind == 'VEC3':
        acc.update(min=data.min(0).tolist(), max=data.max(0).tolist())
    accessors.append(acc)
    return len(accessors)-1


def finish(name):
    mesh = dict(attributes=dict(POSITION=attribute(positions, '<f4', 5126, 'VEC3'),
                                COLOR_0=attribute(colors, '<f4', 5126, 'VEC4')),
                indices=attribute(indices, '<u4', 5125, 'SCALAR'), material=0)
    meshes.append(dict(name=name, primitives=[mesh]))
    positions.clear()
    colors.clear()
    indices.clear()


def grid(n, point, ink):
    start = len(positions)
    for iy in range(n+1):
        for ix in range(n+1):
            u, v = ix/n, iy/n
            positions.append(point(u, v))
            colors.append(ink(u, v))
    for iy in range(n):
        for ix in range(n):
            a = start + iy*(n+1) + ix
            indices.extend((a, a+1, a+n+2, a, a+n+2, a+n+1))


def linear(rgb):
    return np.where(rgb <= .04045, rgb / 12.92, ((rgb + .055) / 1.055)**2.4)


groups = dict(lights=0, residents=0)
for i, node in enumerate(scene['nodes']):
    mat = scene['materials'][node['mats'][0]]
    opacity = mat.get('opacity', 1)
    stationary = node['name'] == '街边居民 街具' and opacity == .52
    if not node['visible'] or not (stationary or opacity in (.23, .16, .17)):
        continue
    geo = scene['geometries'][node['geo']]['attributes']
    raw = (source / f"geometry-{node['geo']}.bin").read_bytes()
    def read(name):
        spec = geo[name]
        assert spec['type'] == 'Float32Array'
        return np.frombuffer(raw, '<f4', count=spec['bytes']//4, offset=spec['offset']).reshape(-1, spec['step'])
    corners = {tuple(uv): pos for uv, pos in zip(read('uv'), read('position'))}
    image = None if stationary else np.asarray(Image.open(source / f"texture-{mat['map']}.png").convert('RGBA')) / 255
    def ink(u, v):
        # Original images are radial. Preserve their tint, alpha, and transfer curve.
        if stationary:
            radius = np.hypot(u*2-1,v*2-1)
            return [0,0,0,opacity*(160/255)*max(0,1-radius)**2]
        x = round(u*(image.shape[1]-1))
        y = round((1-v)*(image.shape[0]-1))
        sample = image[y,x]
        return [*linear(sample[:3]), sample[3]*opacity]
    world = np.array(node['matrix']).reshape(4,4).T
    transforms = [world]
    if node['count']:
        local = np.fromfile(source / f'instances-{i}.bin', '<f4').reshape(-1,4,4)
        transforms = [world @ m.T for m in local[:node['count']]]
    for transform in transforms:
        def point(u, v):
            local = (corners[0,0]*(1-u)+corners[1,0]*u)*(1-v)+(corners[0,1]*(1-u)+corners[1,1]*u)*v
            p = transform @ [*local,1]
            return [p[0],p[1]+.006,p[2]]
        grid(10, point, ink)
        groups['residents' if stationary else 'lights'] += 1
assert groups == dict(lights=175, residents=75), groups
finish('street-projections')

grid(12, lambda u,v: [u-.5,0,v-.5],
     lambda u,v: [.018,.023,.030,.30*max(0,1-(2*u-1)**2-(2*v-1)**2)**2])
finish('foot-shadow')


def smooth(lo, hi, x):
    t = max(0,min(1,(x-lo)/(hi-lo)))
    return t*t*(3-2*t)


for name, half in [('bus',3.4),('taxi',2.1),('van',2.82),('coach',2.63)]:
    for side in (-1,1,0):
        length, width = (5.8,1.72) if side else (1.75,1.96)
        rgb = linear(np.array([248,213,171] if side else [239,102,94])/255)
        def beam(u,v):
            cross = abs(v-.5)/(.115+.385*u)
            return [*rgb,.39*(1-smooth(.37,1,cross))*(1-smooth(.08,1,u))*smooth(0,.09,u)]
        grid(14, lambda u,v: [(half+length*u)*(1 if side else -1),.065,side*.54+(v-.5)*width], beam)
    finish(name+'-lights')

for name, length, width, trail, rgb in [('cargo',10.8,3.35,4.9,[219,156,113]),
                                        ('shuttle',5.9,2.3,7.6,[131,221,221]),
                                        ('shuttle-rose',5.9,2.3,7.6,[233,142,166])]:
    for side in (-1,1):
        for axis in (0,1):
            def ribbon(u,v):
                edge = (1-u*.84)*(.24 if name=='cargo' else .16)*(2*v-1)
                return [-length*.39-u*trail,-.17+(edge if axis else 0),width*.45*side+(0 if axis else edge)]
            grid(10,ribbon, lambda u,v:[*linear(np.array(rgb)/255),.98*(1-u)**2*(1-abs(2*v-1))])
    finish(name+'-trail')

doc = dict(asset=dict(version='2.0'), buffers=[dict(byteLength=len(payload))], bufferViews=views,
           accessors=accessors, meshes=meshes, nodes=[dict(mesh=i,name=m['name']) for i,m in enumerate(meshes)],
           scenes=[dict(nodes=list(range(len(meshes))))], scene=0,
           materials=[dict(name='Projected street light and contact', alphaMode='BLEND', doubleSided=True,
                           extensions={'KHR_materials_unlit':{}},pbrMetallicRoughness=dict(metallicFactor=0))],
           extensionsUsed=['KHR_materials_unlit'])
header = json.dumps(doc,separators=(',',':')).encode()
header += b' '*(-len(header)%4)
payload.extend(b'\0'*(-len(payload)%4))
output.write_bytes(struct.pack('<4sII',b'glTF',2,28+len(header)+len(payload))+
                   struct.pack('<I4s',len(header),b'JSON')+header+
                   struct.pack('<I4s',len(payload),b'BIN\0')+payload)
print(groups, len(meshes))
