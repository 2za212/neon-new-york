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
APARTMENT_DOOR = (175.16, -684.64)
FACE_NORMALS = ((0, 0, 1), (1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0))
PALETTES = {
    'shikumen': ('945e4d', 'a87359', 'b99270', '6d554c', 'd0ad83'),
    'residence': ('6e7470', '909487', 'ada78e', '4f5355', 'bbb49b'),
    'market': ('735854', '975c4a', 'a9745b', '57434b', 'c6a880'),
    'works': ('59696a', '637e81', '8c9690', '434c56', '9aac9c'),
    'office': ('576975', '697b87', '8b9ca2', '465563', 'a0b6ba'),
}
STREET_PALETTES = {
    'residence': ('5f625d', '879087', 'ac9d80', '3e4848'),
    'market': ('775949', '65574c', 'ac8262', '3d4949'),
    'work': ('4e636d', '617d86', 'ae9972', '374a58'),
    'exchange': ('4b5c59', '668681', 'b3ab8c', '3f514d'),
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


class Blocks:
    def __init__(self):
        self.points, self.normals, self.colors, self.traits = [], [], [], []

    def box(self, x, y, z, w, h, d, color, style=81):
        l,r = x-w/2,x+w/2
        b,t = y-h/2,y+h/2
        back,front = z-d/2,z+d/2
        faces = (
            ((l,b,front),(r,b,front),(r,t,front),(l,t,front)),
            ((r,b,back),(l,b,back),(l,t,back),(r,t,back)),
            ((r,b,front),(r,b,back),(r,t,back),(r,t,front)),
            ((l,b,back),(l,b,front),(l,t,front),(l,t,back)),
            ((l,t,front),(r,t,front),(r,t,back),(l,t,back)),
            ((l,b,back),(r,b,back),(r,b,front),(l,b,front)),
        )
        normals = ((0,0,1),(0,0,-1),(1,0,0),(-1,0,0),(0,1,0),(0,-1,0))
        for face,normal in zip(faces,normals):
            self.points.extend(face)
            self.normals.extend((normal,)*4)
        tint = rgba(color) if isinstance(color,str) else color
        self.colors.extend((tint,)*24)
        self.traits.extend(((style,0),)*24)

    def mesh(self):
        return mesh_arrays(self.points,self.normals,self.colors,self.traits)


@lru_cache(maxsize=12)
def street_entrance(use,variant):
    wall,metal,trim,shadow = STREET_PALETTES[use]
    blocks = Blocks()
    box = blocks.box
    # The survey supplies the working doorway. The two side bays establish the first storey around it.
    for side in (-1,1):
        x = side*1.28
        box(x,1.34,.14,1.06,2.63,.26,wall)
        box(x,.17,.27,1.02,.34,.33,shadow)
        box(x,.40,.28,1.00,.09,.33,trim)
        box(side*.79,1.41,.32,.19,2.66,.49,metal)
        box(side*1.77,1.45,.28,.16,2.64,.38,metal)
        box(side*1.77,2.55,.34,.21,.14,.48,trim)
        for n in range(4):
            box(x,.02,.53+n*.15,1.05,.04,.14,shade('727776',((n+variant+side)%3-1)*10))
        if use=='market':
            box(x,1.42,.29,.78,1.18,.14,shadow)
            box(x,.92,.43,.80,.11,.35,trim)
            for tray in range(3):
                tint = ('849e88','c49f76','729799')[(tray+variant)%3]
                box(x+(tray-1)*.21,1.05,.42,.19,.14,.19,tint)
            box(x,1.98,.42,.76,.056,.22,'ecc39a',-.66)
        elif use=='work':
            box(x,1.46,.29,.82,1.21,.14,shadow)
            for slat in range(6):
                box(x,1.08+slat*.14,.41,.80,.08,.16,metal if slat%2 else wall)
            box(x,.62,.41,.59,.25,.20,shadow)
            box(x+side*.23,.66,.526,.09,.053,.031,'d7b369',-.52)
        else:
            box(x,1.56,.32,.74,1.12,.15,shadow)
            box(x,1.55,.409,.61,.94,.060,'9ea991',-.38 if (variant+side)%3==0 else -.22)
            box(x,1.55,.454,.041,.95,.054,metal)
            box(x,1.35,.454,.62,.057,.053,metal)
    box(0,2.70,.34,3.77,.16,.65,metal)
    box(0,2.86,.38,3.56,.18,.76,wall)
    box(0,3.00,.34,3.36,.10,.63,trim)
    box(0,2.594,.49,.82,.047,.09,'dfd1ae',-.71)
    return blocks.mesh()


def shopfront(use,width,depth,height,roof):
    wall,metal,trim,shadow = STREET_PALETTES[use]
    count = 4 if use=='market' else 2
    pitch = width/count
    blocks = Blocks()
    box = blocks.box
    # The first storey has a real deep reveal with legible objects behind the columns.
    lining = '71817a' if use=='market' else '718b8c'
    coping = '9a7360' if use=='market' else '6f8386'
    box(0,height*.5,.28,width,height,.53,wall)
    box(0,.16,depth*.48,width,.32,depth*.87,shadow)
    box(0,.355,depth*.50,width,.11,depth*.92,trim)
    box(0,height-.12,depth*.5,width+.27,.24,depth*1.08,metal)
    box(0,height+.05,depth*.52,width+.53,.12,depth*1.23,trim)
    box(0,height+.18,depth*.46,width+.14,.14,depth,wall)
    for column in range(count+1):
        x=(column-count*.5)*pitch
        box(x,height*.53,depth*.50,.29,height*.80,depth*.94,metal)
        box(x,.68,depth*.61,.36,.53,depth*.82,shadow)
        box(x,height-.40,depth*.60,.37,.19,depth*.87,trim)
        # Each end turns back into the side wall so the rebuilt floor reads as a volume.
        if column in (0,count):
            for layer in range(6):
                box(x,.54+layer*.42,depth*.33,.43,.38,depth*.72,shade(wall,((column+layer)%3-1)*11))
    for bay in range(count):
        x=(bay-(count-1)*.5)*pitch
        w=pitch-.58
        sill=.62 if use=='market' and bay!=1 else .40
        clear=height-1.35-sill
        box(x,sill+clear*.5,depth*.51,w,clear,.13,shadow)
        # Block courses are set behind both the equipment and the lintel lights.
        rows, columns = (5,9) if use=='market' else (7,4)
        course = clear/rows
        tile = w/columns
        for row in range(rows):
            for col in range(columns):
                tint = shade(lining,((col*7+row*13+bay*3)%5-2)*5)
                box(x+(col-(columns-1)*.5)*tile,sill+(row+.5)*course,depth*.573,
                    tile-.019,course-.021,.071,tint,82)
        box(x,height-.58,depth*.64,w,.53,.30,wall)
        for col in range(columns):
            tint = shade(coping,((col*5+bay*7)%7-3)*3)
            box(x+(col-(columns-1)*.5)*tile,height-.44,depth*.79,tile-.017,.14,.095,tint)
            box(x+(col-(columns-1)*.5)*tile,height-.66,depth*.78,tile-.022,.19,.071,shade(wall,((col+bay)%3-1)*6))
        box(x,height-1.03,depth*.67,w*.67,.057,.10,'f1cea2',-.78)
        box(x,sill,depth*.72,w,.14,.37,trim)
        if use=='market':
            # One glazed service passage and three market display / cold counter bays.
            if bay==1:
                box(x-.42,1.35,depth*.74,.73,1.79,.069,'5b7779',-.23)
                box(x+.42,1.35,depth*.74,.73,1.79,.069,'819998',-.26)
                for i in (-1,0,1):
                    box(x+i*.80,1.39,depth*.81,.068,1.93,.11,metal)
                box(x,1.30,depth*.88,.33,.065,.13,trim)
            else:
                box(x,.91,depth*.77,w*.83,.49,.25,'58767a')
                box(x,1.18,depth*.79,w*.90,.11,.34,'c3b59c')
                for crate in range(4):
                    cx=x+(crate-1.5)*w*.195
                    produce=('849884','c38461','b5a37d','82a0a0')[(bay+crate)%4]
                    box(cx,1.30,depth*.83,w*.158,.12,.17,'a29171')
                    box(cx,1.40,depth*.83,w*.132,.095,.14,produce)
                box(x,1.84,depth*.61,w*.79,.08,.19,trim)
                for jar in range(4):
                    box(x+(jar-1.5)*w*.17,1.99,depth*.64,.13,.20,.14,'8fa6a5' if jar%2 else 'bb9e7d')
        else:
            # Open repair stations: bench and test equipment on one side, parts and a shutter on the other.
            if bay==0:
                for leg in (-1,1):
                    box(x+leg*.60,.65,depth*.83,.11,.54,.18,metal)
                box(x,.94,depth*.79,w*.94,.15,.36,trim)
                box(x-.44,1.15,depth*.81,.51,.29,.23,'72888c')
                box(x-.44,1.18,depth*.94,.31,.12,.030,'8ed5c1',-.61)
                box(x+.48,1.11,depth*.83,.32,.17,.18,metal)
                for step in range(4):
                    box(x+.48,1.20+step*.072,depth*.83,.38-step*.052,.075,.24-step*.031,'ad9470')
                for tool in range(3):
                    box(x+(tool-1)*.43,1.78,depth*.61,.061,.38-tool*.043,.06,trim)
            else:
                box(x+.41,1.30,depth*.71,.64,1.80,.26,metal)
                for shelf in range(4):
                    box(x+.41,.65+shelf*.40,depth*.86,.61,.065,.057,trim)
                box(x-.42,.82,depth*.79,.57,.76,.25,'64777c')
                box(x-.42,.96,depth*.95,.37,.17,.029,'9bbda2',-.42)
                for bar in range(5):
                    box(x,2.65+bar*.13,depth*.68,w,.088,.14,metal)
            for stripe in range(5):
                box(x+(stripe-2)*w*.16,.42,depth*.91,.13,.06,.024,'ba9a62')
    # A flush paved apron anchors the façade at pedestrian scale.
    for col in range(int(width/.40)):
        x=-width/2+(col+.5)*.40
        for row in range(4):
            shade_offset=(row*7+col*13)%21-10
            base = 'a09a87' if row==3 else '7e8277'
            box(x,.021,depth+.11+row*.195,.382,.042,.182,shade(base,shade_offset))
    if roof is not None:
        y=roof+.08
        box(0,y,.10,width+.13,.23,.69,metal)
        box(0,y+.16,.08,width-.18,.09,.62,trim)
        box(width*.18,y+.48,-.63,1.30,.70,.85,wall)
        box(width*.18,y+.88,-.63,1.42,.10,.94,metal)
        for row in range(4):
            box(width*.18,y+.28+row*.15,-.185,.96,.058,.072,shadow)
    return blocks.mesh()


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
    body, face, cap, joint, _ = PALETTES.get(role, PALETTES['residence'])
    blocks = Blocks()
    box = blocks.box
    box(0,.12,0,2.18,.24,1.42,joint)
    box(0,.45,0,1.90,.58,1.19,body)
    box(0,.77,0,2.02,.095,1.26,face)
    box(0,.86,-.035,1.81,.085,1.15,cap)
    if role=='works':
        for slat in range(4):
            box(0,.27+slat*.11,.617,1.47,.052,.082,joint)
        box(-.60,1.02,-.19,.34,.31,.33,face)
        box(-.60,1.21,-.19,.44,.09,.43,cap)
    else:
        box(0,.44,.618,.95,.36,.071,joint)
        box(0,.44,.67,.047,.37,.046,face)
    return blocks.mesh()


def apartment_wall(bays, storeys, palette, podium=False, openings=()):
    brick, pier, stone, metal, dark = palette
    relief = Relief()
    pitch, bay_columns = .24, 15
    level_rows = 20 if podium else 15
    columns, rows = bays*bay_columns, storeys*level_rows
    for y in range(rows):
        floor, course = divmod(y,level_rows)
        for x in range(columns):
            if any(left<=x<right and y<top for left,right,top in openings):
                continue
            bay, col = divmod(x,bay_columns)
            offset = (((x+(y%2)*2)//3)*23+y*17+floor*5)%27-13
            opening = 4<=col<=10
            corner = x<3 or x>=columns-3
            post = col<2 or col>12
            if podium and course<3:
                relief.panel(x,y,.04,.43+(.13 if course<2 else 0),shade(dark,offset))
            elif course>=level_rows-2:
                depth = .88 if course==level_rows-2 else .65
                relief.panel(x,y,.04,depth,shade(stone if col%5 else pier,offset))
            elif opening and 5<=course<=10:
                if col in (4,10) or course==10:
                    relief.panel(x,y,.08,.59,shade(stone,offset))
                elif col==7 or course==7:
                    relief.panel(x,y,.07,.37,rgba(metal))
                else:
                    lit = (bay*5+floor*3)%7 in (1,3,4)
                    color = 'ac835f' if lit else '496971'
                    relief.panel(x,y,.06,.24,shade(color,offset//2),-.54 if lit else 81)
            elif opening and course in (3,4,11):
                relief.panel(x,y,.08,.86 if course==4 else .65,shade(stone,offset))
            else:
                depth = .83 if corner else .66 if post else .37
                depth += .06 if (x//3+y)%3==0 else 0
                tint = pier if (post or corner) else brick
                relief.panel(x,y,.03,depth,shade(tint,offset))
    parts = [relief.mesh(pitch)]
    if not podium:
        rooms = Blocks()
        for floor in range(storeys):
            for bay in range(bays):
                if (bay+floor//2)%3 != 1:
                    continue
                # The split levels form real rooms and railed balconies in the silhouette.
                x = (bay+.50)*bay_columns*pitch
                y = (floor*level_rows+2)*pitch
                rooms.box(x,y,.73,2.66,.27,1.18,stone)
                rooms.box(x,y-.18,.64,2.32,.17,.91,pier)
                for side in (-1,1):
                    rooms.box(x+side*1.18,y+.47,.77,.25,.67,.99,pier)
                    rooms.box(x+side*1.24,y+.60,1.25,.22,.82,.23,metal)
                rooms.box(x,y+.87,1.27,2.62,.11,.20,metal)
                for post in range(7):
                    rooms.box(x+(post-3)*.32,y+.52,1.23,.072,.63,.092,metal)
        if rooms.points:
            parts.append(rooms.mesh())
    return join(parts),columns*pitch,rows*pitch


def apartment_facades():
    house = ('937266','9d7565','ada18d','536b6a','676361')
    tower = ('866d65','977365','ac9d86','506a6c','596469')
    terrace = ('82918a','829386','abb19f','516867','596868')
    row = ('796a69','8e7165','a79785','536566','626265')
    # Each row fits an exposed plane of the stepped building from the surveyed city mesh.
    # The original unit door, wall sign and lift stay in their measured openings.
    faces = (
        (191.27,-.19,-680.986,-.002,-.999998,32.22,4.85,9,1,house,True,((54,74,13),)),
        (159.05,-.19,-680.921,-.999998,.002,19.22,4.85,6,1,house,True,((38,55,20),)),
        (191.31,-.19,-661.762,.999998,-.002,19.22,4.85,6,1,house,True,()),
        (189.39,4.82,-680.300,-.002,-.999998,28.45,14.19,8,4,tower,False,()),
        (160.94,4.82,-680.247,-.999998,.002,16.29,14.19,5,4,tower,False,()),
        (189.42,4.82,-664.017,.999998,-.002,16.28,14.19,5,4,tower,False,()),
        (179.42,19.17,-678.140,-.002,-.999998,17.48,9.44,5,3,terrace,False,()),
        (161.94,19.17,-678.102,-.999998,.002,13.80,9.44,4,3,terrace,False,()),
        (179.45,19.17,-664.341,.999998,-.002,13.80,9.44,4,3,terrace,False,()),
        (156.74,3.22,-698.95,-.753135,.657866,15.68,8.93,4,3,row,False,()),
        (167.06,3.22,-687.15,.657866,.753135,5.10,8.93,2,3,row,False,()),
    )
    result = []
    for x,y,z,nx,nz,width,height,bays,levels,palette,podium,openings in faces:
        mesh,span,rise = apartment_wall(bays,levels,palette,podium,openings)
        result.append(place(mesh,x,y,z,nx,nz,width/span,height/rise))
    return result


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


def place(data, x, y, z, nx, nz, width=1, height=1):
    points,normals,colors,traits,indices = data
    rot = np.asarray([[nz,0,-nx],[0,1,0],[nx,0,nz]],dtype='<f4')
    return ((points*np.asarray([width,height,1],dtype='<f4'))@rot+np.asarray([x,y,z],dtype='<f4'),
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
    cli.add_argument('--fronts',type=Path,default=Path(__file__).with_name('city-fronts.json'))
    cli.add_argument('--pilot',action='store_true')
    args = cli.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    sites = json.loads(args.mounts.read_bytes())
    project = Path(__file__).resolve().parents[1]
    repairs = [] if args.pilot else json.loads((project/'shanghai/shopfront-repairs.json').read_bytes())
    by_id = {repair['id']:repair for repair in repairs}
    mounts, entrances, shopfronts = defaultdict(list), defaultdict(list), defaultdict(list)

    def cell(x,z):
        return int(x//CELL_SIZE),int(z//CELL_SIZE)

    for site in sites:
        x,z = site['x'],site['z']
        close = (x-APARTMENT_DOOR[0])**2+(z-APARTMENT_DOOR[1])**2<=52**2
        if args.pilot and not close:
            continue
        repair = by_id.get(site['id'])
        if repair and not site['role'].startswith('roof-'):
            facing = site['nx']*repair['nx']+site['nz']*repair['nz']
            if facing>.98 and site['y']<repair['ground']+repair['height']:
                continue
        if (site['id']=='TOWER-0039' and site['nz']<.9 or
            site['id']=='ROW-1609' and site['nz']>0):
            continue
        mounts[cell(x,z)].append((site,close))
    if not args.pilot:
        for site in json.loads(args.fronts.read_bytes()):
            if site['id'] not in by_id:
                entrances[cell(site['x'],site['z'])].append(site)
    for repair in repairs:
        shopfronts[cell(repair['x'],repair['z'])].append(repair)

    local = [*apartment_facades(),sidewalk()]
    local_cell = (1,-6)
    cells = mounts.keys() | entrances.keys() | shopfronts.keys() | {local_cell}
    number = 0
    group = []
    vertices, triangles = 0,0
    for i,j in sorted(cells,key=lambda c:(c[0]//4,c[1]//4,c[0],c[1])):
        parts = []
        for mount,close in mounts[i,j]:
            role = mount['role']
            data = roof_relief(role[5:]) if role.startswith('roof-') else window_relief(role,mount['seed']%3,close)
            parts.append(place(data,mount['x'],mount['y'],mount['z'],mount['nx'],mount['nz'],mount['half']/1.38))
        for entry in entrances[i,j]:
            variant = sum(map(ord,entry['id']))%3
            data = street_entrance(entry['use'],variant)
            parts.append(place(data,entry['x'],entry['ground'],entry['z'],entry['nx'],entry['nz']))
        for entry in shopfronts[i,j]:
            data = shopfront(entry['use'],entry['width'],entry['depth'],entry['height'],entry.get('roof'))
            parts.append(place(data,entry['x'],entry['ground'],entry['z'],entry['nx'],entry['nz']))
        if (i,j)==local_cell:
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
    print(f'{sum(map(len,mounts.values()))} existing mounts, {sum(map(len,entrances.values()))} ground entrances, '
          f'{len(repairs)} full shopfronts, {len(cells)} cells, {number+1} banks, {triangles} triangles')


if __name__ == '__main__':
    main()
