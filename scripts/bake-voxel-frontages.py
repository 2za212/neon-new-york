"""Bake street-facing voxel relief into the city's 128 m streaming cells."""
import argparse
from collections import defaultdict
from functools import lru_cache
import json
from pathlib import Path
import struct

import numpy as np


GRID = .20
CELL_SIZE = 128
MAX_BANK_VERTICES = 240_000
QIJIELI = (175.16, -684.64)
FACE_NORMALS = ((0, 0, 1), (1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0))
PALETTES = {
    'shikumen': ('945e4d', 'a87359', 'b99270', '6d554c', 'd0ad83'),
    'residence': ('6e7470', '909487', 'ada78e', '4f5355', 'bbb49b'),
    'market': ('735854', '975c4a', 'a9745b', '57434b', 'c6a880'),
    'works': ('59696a', '637e81', '8c9690', '434c56', '9aac9c'),
    'office': ('576975', '697b87', '8b9ca2', '465563', 'a0b6ba'),
}


class Relief:
    def __init__(self):
        self.faces = []

    def panel(self, x, y, low, high, color, style=81):
        self.faces.append((x, y, low, high, color, style))

    def mesh(self, pitch=GRID):
        columns = {(x, y): (low, high, color, style) for x, y, low, high, color, style in self.faces}
        points, normals, colors, traits = [], [], [], []
        fronts = defaultdict(set)
        steps = defaultdict(set)

        def quad(corners, normal, color, style):
            points.extend(corners)
            normals.extend((normal,) * 4)
            colors.extend((color,) * 4)
            traits.extend(((style, 0),) * 4)

        for (x, y), (low, high, color, style) in columns.items():
            fronts[high,color,style].add((x,y))
            edges = ((x+1,y,x+1,y),(x-1,y,x,y),(x,y+1,y+1,x),(x,y-1,y,x))
            for side,(nx,ny,plane,start) in enumerate(edges,1):
                neighbor = (nx,ny)
                adjoining = columns.get(neighbor)
                exposed = max(low, adjoining[1]) if adjoining else low
                if exposed < high:
                    steps[side,plane,exposed,high,color,style].add(start)

        for (depth,color,style),coords in fronts.items():
            for x,y in sorted(coords,key=lambda pt:(pt[1],pt[0])):
                if (x,y) not in coords:
                    continue
                end_x, end_y = x+1,y+1
                while (end_x,y) in coords:
                    end_x += 1
                while all((i,end_y) in coords for i in range(x,end_x)):
                    end_y += 1
                coords.difference_update((i,j) for j in range(y,end_y) for i in range(x,end_x))
                left,bottom,right,top = (v*pitch for v in (x,y,end_x,end_y))
                quad(((left,bottom,depth),(right,bottom,depth),(right,top,depth),(left,top,depth)),FACE_NORMALS[0],color,style)

        for (side,plane,low,high,color,style),starts in steps.items():
            coordinate = plane*pitch
            for start in sorted(starts):
                if start-1 in starts:
                    continue
                end = start+1
                while end in starts:
                    end += 1
                a,b = start*pitch,end*pitch
                if side==1:
                    corners = ((coordinate,a,high),(coordinate,a,low),(coordinate,b,low),(coordinate,b,high))
                elif side==2:
                    corners = ((coordinate,a,low),(coordinate,a,high),(coordinate,b,high),(coordinate,b,low))
                elif side==3:
                    corners = ((a,coordinate,high),(b,coordinate,high),(b,coordinate,low),(a,coordinate,low))
                else:
                    corners = ((a,coordinate,low),(b,coordinate,low),(b,coordinate,high),(a,coordinate,high))
                quad(corners,FACE_NORMALS[side],color,style)

        return mesh_arrays(points, normals, colors, traits)


def mesh_arrays(points, normals, colors, traits):
    count = len(points)
    indices = np.arange(0,count,4,dtype='<u4')[:,None] + np.asarray([0,1,2,0,2,3],dtype='<u4')
    return (np.asarray(points,dtype='<f4'),np.asarray(normals,dtype='<f4'),
            np.asarray(colors,dtype='u1'),np.asarray(traits,dtype='<f4'),indices.ravel())


@lru_cache(maxsize=128)
def rgba(color):
    return tuple(bytes.fromhex(color)) + (255,)


def shade(color, offset):
    return tuple(max(0, min(255, component+offset)) for component in rgba(color)[:3]) + (255,)


@lru_cache(maxsize=48)
def window_relief(role, variant, close):
    colors = PALETTES.get(role, PALETTES['residence'])
    body, face, cap, joint, edge = colors
    relief = Relief()
    # Leave the central glass and hardware of each surveyed opening in place.
    for side in (-1,1):
        outer = -7 if side<0 else 6
        inner = outer-side
        for row in range(-4,5):
            if close and (row%2 == variant%2 or row in (-4,4)):
                relief.panel(outer,row,.04,.22,shade(body,(row+variant)%3*8))
            if close:
                relief.panel(inner,row,.09,.38 if row in (-4,-3,3,4) else .29,rgba(face if row in (-4,4) else body))
            else:
                relief.panel(inner,row,.09,.33,rgba(body))
    for x in range(-6,6):
        distance = abs(x+.5)
        relief.panel(x,4,.18,.54 if distance<4 else .44,rgba(cap if distance<4 else face))
        relief.panel(x,5,.12,.42 if distance<3 else .34,rgba(face))
        if distance<4.6:
            relief.panel(x,-4,.19,.60 if distance<3 else .52,rgba(edge if variant==0 else cap))
            if close or distance<3:
                relief.panel(x,-5,.11,.39 if distance<3 else .32,rgba(face if distance<3 else joint))
    return relief.mesh()


@lru_cache(maxsize=8)
def roof_relief(role):
    body, face, cap, joint, edge = PALETTES.get(role, PALETTES['residence'])
    relief = Relief()
    for x in range(-5,5):
        distance = abs(x+.5)
        relief.panel(x,4,.20,.88 if distance<3 else .76,rgba(face))
        if distance<4:
            relief.panel(x,5,.18,.71 if distance<2 else .58,rgba(cap))
    return relief.mesh()


def facade_sections(bays, door_clearance=0):
    relief = Relief()
    for x in range(door_clearance,bays*16):
        col = x % 16
        jamb = col in (0,1,14,15)
        has_window = door_clearance == 0 or x>=16
        for y in range(22):
            stagger = (x + y%2*2)//3
            offset = (stagger*23+y*17+x//16*5)%25-11
            brick = shade('996050',offset)
            # The window is set back through three actual steps in the surround.
            if has_window and 4<=col<=11 and 5<=y<=13:
                inner = 5<=col<=10 and 6<=y<=12
                if not inner:
                    relief.panel(x,y,.025,.18,shade('af8666',offset))
                else:
                    muntin = col in (7,8) or y==9
                    if muntin:
                        relief.panel(x,y,.09,.23,rgba('586c68'))
                    else:
                        lit = (x//16)%4 in (1,3)
                        relief.panel(x,y,.025,.09,shade('ba9a70' if lit else '47666e',offset),
                                     -.50 if lit else -.30)
                continue
            if y<3:
                relief.panel(x,y,.025,.33+(.10 if y==0 else 0),shade('747672',offset))
            elif has_window and y==4 and 3<=col<=12:
                relief.panel(x,y,.12,.64 if 4<=col<=11 else .52,rgba('bba583'))
            elif has_window and y==3 and 4<=col<=11:
                relief.panel(x,y,.12,.46,shade('98775d',offset))
            elif has_window and 14<=y<=16 and 3<=col<=12:
                arch_x = abs(col-7.5)
                if y==14 or (y==15 and arch_x<4) or (y==16 and arch_x<2.5):
                    relief.panel(x,y,.10,.53 if arch_x<2.5 else .43,shade('ba8562',offset))
                else:
                    relief.panel(x,y,.04,.24,brick)
            elif y>=19:
                profile = (.55,.70,.44)
                relief.panel(x,y,.03,profile[y-19]-(.10 if jamb else 0),
                             shade(('a18d73','b3a084','766e65')[y-19],offset))
            else:
                depth = .36 if jamb else (.28 if (stagger+y)%4==0 else .23)
                relief.panel(x,y,.03,depth,shade('ab765d',offset) if jamb else brick)
    return relief.mesh()


def sidewalk():
    points, normals, colors, traits = [], [], [], []

    def surface(corners, normal, color):
        points.extend(corners)
        normals.extend((normal,)*4)
        colors.extend((color,)*4)
        traits.extend(((81,0),)*4)

    # Pavers follow the surveyed curb; the exposed lip is only a few centimetres above the walk surface.
    for col in range(44):
        x = 159.18 + col*.36
        for row in range(4):
            left = x+(row%2)*.18
            near = -682.53+row*.30
            y = -.105 + ((col+row*7)%3)*.009
            tone = (col*43+row*19)%29-14
            width, depth = .348,.286
            surface(((left,y,near+depth),(left+width,y,near+depth),(left+width,y,near),(left,y,near)),
                    (0,1,0),shade('9b9587' if row==0 else '777d78',tone))
            surface(((left,y,near),(left+width,y,near),(left+width,-.182,near),(left,-.182,near)),
                    (0,0,-1),shade('746f64' if row==0 else '656c69',tone))
    # The first cave opens onto the main route. A flush landing marks its approach.
    for col in range(5):
        for row in range(6):
            x,z = 157.25+col*.30,-682.08+row*.30
            y = -.104 + (col%2)*.012
            surface(((x,y,z+.288),(x+.286,y,z+.288),(x+.286,y,z),(x,y,z)),
                    (0,1,0),shade('9b9684' if col in (0,4) else '666d6d',(col*17+row*23)%30-14))
    return mesh_arrays(points,normals,colors,traits)


def place(data, x, y, z, nx, nz, width=1):
    points,normals,colors,traits,indices = data
    rot = np.asarray([[nz,0,-nx],[0,1,0],[nx,0,nz]],dtype='<f4')
    return ((points*np.asarray([width,1,1],dtype='<f4'))@rot+np.asarray([x,y,z],dtype='<f4'),
            normals@rot,colors,traits,indices)


def join(parts):
    offset = 0
    indices = []
    for data in parts:
        indices.append(data[-1]+offset)
        offset += len(data[0])
    return (*[np.concatenate([data[i] for data in parts]) for i in range(4)],np.concatenate(indices))


def write_bank(output, groups, number):
    buffer = bytearray()
    views, accessors, meshes = [], [], []

    def attribute(values, kind, component, **extra):
        buffer.extend(b'\0'*(-len(buffer)%4))
        values = np.ascontiguousarray(values)
        views.append(dict(buffer=0,byteOffset=len(buffer),byteLength=values.nbytes))
        buffer.extend(values.tobytes())
        accessors.append(dict(bufferView=len(views)-1,componentType=component,count=len(values),type=kind,**extra))
        return len(accessors)-1

    for name,(points,normals,colors,traits,indices) in groups:
        fields = dict(POSITION=attribute(points,'VEC3',5126,min=points.min(axis=0).tolist(),max=points.max(axis=0).tolist()),
                      NORMAL=attribute(normals,'VEC3',5126),COLOR_0=attribute(colors,'VEC4',5121,normalized=True),
                      TEXCOORD_0=attribute(np.zeros((len(points),2),dtype='<f4'),'VEC2',5126),
                      TEXCOORD_1=attribute(traits,'VEC2',5126))
        meshes.append(dict(name=name,primitives=[dict(attributes=fields,indices=attribute(indices,'SCALAR',5125))]))
    doc = dict(asset=dict(version='2.0'),buffers=[dict(byteLength=len(buffer))],bufferViews=views,
               accessors=accessors,meshes=meshes,nodes=[dict(name=m['name'],mesh=i) for i,m in enumerate(meshes)],
               scenes=[dict(nodes=list(range(len(meshes))))],scene=0)
    raw = json.dumps(doc,separators=(',',':')).encode()
    raw += b' '*(-len(raw)%4)
    buffer.extend(b'\0'*(-len(buffer)%4))
    with (output/f'bank-{number:03}.glb').open('wb') as file:
        file.write(struct.pack('<4sII',b'glTF',2,28+len(raw)+len(buffer)))
        file.write(struct.pack('<I4s',len(raw),b'JSON'))
        file.write(raw)
        file.write(struct.pack('<I4s',len(buffer),b'BIN\0'))
        file.write(buffer)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('mounts',type=Path)
    cli.add_argument('output',type=Path)
    cli.add_argument('--pilot',action='store_true')
    args = cli.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    sites = json.loads(args.mounts.read_bytes())
    cells = defaultdict(list)
    for site in sites:
        x,z = site['x'],site['z']
        close = (x-QIJIELI[0])**2+(z-QIJIELI[1])**2<=52**2
        if args.pilot and not close:
            continue
        cells[int(x//CELL_SIZE),int(z//CELL_SIZE)].append((site,close))
    local = (
        place(facade_sections(5,door_clearance=5),175.12,-.16,-681.11,0,-1),
        place(facade_sections(1),159.07,-.16,-681.08,-1,0),
        sidewalk(),
    )
    number = 0
    group = []
    vertices, triangles = 0,0
    for i,j in sorted(cells,key=lambda c:(c[0]//4,c[1]//4,c[0],c[1])):
        placements = cells[i,j]
        parts = []
        for mount,close in placements:
            role = mount['role']
            data = roof_relief(role[5:]) if role.startswith('roof-') else window_relief(role,mount['seed']%3,close)
            parts.append(place(data,mount['x'],mount['y'],mount['z'],mount['nx'],mount['nz'],mount['half']/1.38))
        if (i,j)==(1,-6):
            parts.extend(local)
        combined = join(parts)
        if group and vertices+len(combined[0])>MAX_BANK_VERTICES:
            write_bank(args.output,group,number)
            group = []
            vertices = 0
            number += 1
        group.append((f'voxel_{i}_{j}',combined))
        vertices += len(combined[0])
        triangles += len(combined[-1])//3
    if group:
        write_bank(args.output,group,number)
    print(f'{sum(map(len,cells.values()))} frontage mounts, {len(cells)} cells, {number+1} banks, {triangles} triangles')


if __name__ == '__main__':
    main()
