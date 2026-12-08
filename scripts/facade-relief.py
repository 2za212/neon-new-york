"""Bake surveyed exterior bays into spatially streamed native meshes."""
from pathlib import Path
from collections import defaultdict
from functools import lru_cache
import sys
import json
import struct
import numpy as np
from terrace_apartments import layouts, replaces_mount

mounts, output = map(Path, sys.argv[1:])
output.mkdir(parents=True, exist_ok=True)
corners = np.array([[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],
                    [-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],dtype='f4')*.5
faces = [[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[3,7,6,2],[0,1,5,4]]
normals = np.repeat([[0,0,-1],[0,0,1],[-1,0,0],[1,0,0],[0,1,0],[0,-1,0]],4,axis=0).astype('f4')
index = np.array([[i,i+1,i+2,i,i+2,i+3] for i in range(0,24,4)],dtype='u4').ravel()

@lru_cache(maxsize=256)
def design(role,variant):
    boxes = []
    def box(x,y,z,w,h,d,color,style=81):
        boxes.append(([x,y,z],[w,h,d],color,style))
    stone = ['#8e9392','#8d8a83','#7c8b89'][variant%3]
    frame = ['#697676','#76807e','#746b64','#637479'][variant%4]
    steel, recess, dark = '#535d60','#303b41','#35454d'
    warm = ['#9e8065','#82a1a6','#657981','#c3a284'][variant%4]
    pale = ['#a7aaa1','#93a3a3','#b4a99c'][variant%3]
    if role.startswith('roof-'):
        if role=='roof-works' or variant%3==0:
            box(0,.12,0,2.12,.24,1.49,stone);box(0,.58,0,1.86,.79,1.23,frame)
            box(0,1.02,0,2.00,.12,1.37,pale)
            for i in range(5):box(0,.34+i*.12,.639,1.52,.052,.085,dark)
            box(-.73,.66,-.72,.38,.34,.44,steel)
        else:
            box(0,.085,0,1.38,.17,1.18,stone)
            box(0,.54,0,1.12,.77,.86,frame)
            for side in [-1,1]:
                box(0,.75,side*.46,1.13,.24,.06,recess)
                for i in range(3):box(0,.69+i*.065,side*.50,1.06,.033,.05,pale)
            box(0,1.04,0,1.55,.15,1.25,stone)
    else:
        # Back panel is let into the plane. Every sill, jamb and bracket is fixed to it.
        box(0,0,.022,2.51,1.80,.096,recess)
        box(0,.93,.125,2.68,.15,.30,stone)
        box(0,-.93,.16,2.72,.15,.37,stone)
        for side in [-1,1]:box(side*1.213,0,.12,.12,1.81,.25,frame)
        if role=='shikumen':
            # Brick window surrounds and paired timber casements on residential lane houses.
            brick=['#85695d','#916e60','#795d52'][variant%3]
            for side in [-1,1]:
                for i in range(4):box(side*(1.18+.025*(i%2)),-.65+i*.414,.14,.22,.37,.29,brick)
            box(0,.85,.164,2.44,.18,.36,brick)
            box(0,.96,.13,2.62,.09,.32,pale)
            for side in [-1,1]:
                box(side*.54,-.02,.085,1.03,1.54,.09,warm if (variant+side)%4==0 else dark,-.49)
                box(side*.54,.02,.176,.058,1.51,.12,steel)
                for level in [-.28,.36]:box(side*.54,level,.178,1.04,.055,.13,frame)
            box(0,-.01,.191,.093,1.70,.16,frame)
            box(0,-.79,.27,2.31,.12,.50,stone)
            if variant%2==0:
                for xx in [-.91,-.47,0,.47,.91]:box(xx,-.54,.435,.040,.46,.04,steel)
                box(0,-.31,.435,2.16,.055,.07,frame)
        elif role=='works':
            box(-.45,0,.102,1.35,1.48,.12,steel)
            for i in range(6):box(-.45,-.55+i*.221,.213,1.24,.092,.22,pale if i%2==0 else frame)
            box(.68,.12,.126,.68,1.06,.18,dark)
            box(.68,.12,.232,.48,.74,.046,warm,-.42)
            box(.68,.12,.264,.038,.75,.04,steel)
            box(.71,-.63,.247,.51,.31,.36,frame)
            box(.72,-.63,.433,.34,.16,.035,stone)
            for side in [-1,1]:box(side*1.04,.65,.23,.085,.46,.31,steel)
            box(0,.94,.34,2.68,.084,.68,frame)
        else:
            panes=2 if role=='residence' and variant%3!=2 else 3
            span=2.27/panes
            for j in range(panes):
                x=-1.135+(j+.5)*span
                lit=(variant+3*j)%7 in [1,3]
                box(x,0,.088,span-.045,1.67,.063,warm if lit else dark,-.69 if lit else -.28)
                if lit or variant%4==0:
                    for i in range(3):box(x,.48+i*.10,.133,span-.08,.047,.029,pale if lit else frame)
                if j:box(x-span*.5,0,.163,.066,1.72,.16,frame)
            box(0,.42,.151,2.32,.066,.129,frame)
            if role=='residence' and variant%3!=0:
                box(0,-.86,.39,2.65,.14,.81,stone)
                for x in [-1.16,0,1.16]:box(x,-.42,.75,.058,.84,.065,steel)
                for h in [-.63,-.03]:box(0,h,.75,2.58,.064,.072,frame)
                for x in [-1.25,1.25]:box(x,-.03,.44,.063,.065,.67,frame)
                for x in [-.93,.93]:box(x,-1.02,.25,.14,.24,.49,steel)
            elif role=='market':
                awning=['#597a77','#826362','#84765f','#677782'][variant%4]
                box(0,.93,.37,2.68,.11,.77,awning)
                box(0,.83,.73,2.69,.16,.07,frame)
                for x in [-1.05,1.05]:box(x,.76,.27,.09,.25,.52,steel)
                box(0,.82,.60,1.63,.04,.06,'#d8b48b',-.67)
            elif role=='office':
                for x in [-1.15,0,1.15]:box(x,0,.24,.065,1.75,.44,frame)
            else:
                box(-.78,-.73,.28,.70,.45,.54,frame)
                for i in range(4):box(-.78,-.86+i*.084,.56,.56,.035,.033,steel)
    coords=[];colors=[];traits=[];indices=[]
    for j,(pos,dims,col,st) in enumerate(boxes):
        pts=corners*np.asarray(dims,dtype='f4')+np.asarray(pos,dtype='f4')
        coords.append(pts[np.ravel(faces)])
        rgb=[int(col[i:i+2],16) for i in (1,3,5)]+[255]
        colors.append(np.tile(np.array(rgb,dtype='u1'),(24,1)))
        traits.append(np.tile(np.array([st,variant],dtype='f4'),(24,1)))
        indices.append(index+j*24)
    return np.concatenate(coords),np.tile(normals,(len(boxes),1)),np.concatenate(colors),np.concatenate(traits),np.concatenate(indices)

cells=defaultdict(list)
items=json.loads(mounts.read_bytes())
apartments={building['id']:building for building in layouts()}
for p in items:
    if not replaces_mount(p,apartments):
        cells[int(p['x']//128),int(p['z']//128)].append(p)
bank=[];vertices=0;serial=0;total=0
def save(group,serial):
    buf=bytearray();views=[];acc=[];meshes=[]
    def attr(a,kind,component,extra=None):
        a=np.ascontiguousarray(a);buf.extend(b'\0'*(-len(buf)%4))
        views.append(dict(buffer=0,byteOffset=len(buf),byteLength=a.nbytes));buf.extend(a.tobytes())
        acc.append(dict(bufferView=len(views)-1,componentType=component,count=len(a),type=kind,**(extra or {})));return len(acc)-1
    for key,data in group:
        p,n,c,t,indices=data
        attributes=dict(POSITION=attr(p,'VEC3',5126,dict(min=p.min(0).tolist(),max=p.max(0).tolist())),
                        NORMAL=attr(n,'VEC3',5126),COLOR_0=attr(c,'VEC4',5121,dict(normalized=True)),
                        TEXCOORD_0=attr(np.zeros((len(p),2),dtype='f4'),'VEC2',5126),TEXCOORD_1=attr(t,'VEC2',5126))
        meshes.append(dict(name=key,primitives=[dict(attributes=attributes,indices=attr(indices,'SCALAR',5125))]))
    doc=dict(asset=dict(version='2.0'),buffers=[dict(byteLength=len(buf))],bufferViews=views,accessors=acc,meshes=meshes,
             nodes=[dict(name=m['name'],mesh=i) for i,m in enumerate(meshes)],scenes=[dict(nodes=list(range(len(meshes))))],scene=0)
    head=json.dumps(doc,separators=(',',':')).encode();head+=b' '*(-len(head)%4);buf.extend(b'\0'*(-len(buf)%4))
    with (output/f'bank-{serial:03}.glb').open('wb') as f:
        f.write(struct.pack('<4sII',b'glTF',2,28+len(head)+len(buf)));f.write(struct.pack('<I4s',len(head),b'JSON'));f.write(head)
        f.write(struct.pack('<I4s',len(buf),b'BIN\0'));f.write(buf)
for (i,j),placements in sorted(cells.items()):
    ps=[];ns=[];cs=[];ts=[];idx=[];offset=0
    for m in placements:
        geom,norm,col,tr,ii=design(m['role'],m['seed']%12)
        nx,nz=m['nx'],m['nz'];rot=np.array([[nz,0,-nx],[0,1,0],[nx,0,nz]],dtype='f4')
        ps.append((geom*np.array([m['half']/1.38,1,1],dtype='f4'))@rot+np.array([m['x'],m['y'],m['z']],dtype='f4'))
        ns.append(norm@rot);cs.append(col);ts.append(tr);idx.append(ii+offset);offset+=len(geom)
        # Replace the entire original painted opening behind a fitted bay. Clipping to
        # the source wall triangles preserves the edge of a building and its brick colour.
        for polygon in m.get('infill',[]):
            patch=np.asarray(polygon,dtype='f4')
            winding=np.sum(patch[:,0]*np.roll(patch[:,1],-1)-np.roll(patch[:,0],-1)*patch[:,1])
            if winding<0:patch=patch[::-1]
            count=len(patch)
            local=np.column_stack((patch[:,:2],np.full(count,.022,dtype='f4')))
            ps.append(local@rot+np.asarray([m['x'],m['y'],m['z']],dtype='f4'))
            ns.append(np.tile(np.asarray([nx,0,nz],dtype='f4'),(count,1)))
            cs.append(np.column_stack((patch[:,2:5],np.full(count,255))).astype('u1'))
            ts.append(np.zeros((count,2),dtype='f4'))
            idx.append(np.asarray([[offset,offset+n,offset+n+1] for n in range(1,count-1)],dtype='u4').ravel())
            offset+=count
    data=tuple(np.concatenate(a) for a in (ps,ns,cs,ts,idx));total+=len(data[-1])//3
    bank.append((f'relief_{i}_{j}',data));vertices+=offset
    if vertices>=410000:save(bank,serial);bank=[];vertices=0;serial+=1
if bank:save(bank,serial)
print(len(items),'assemblies',len(cells),'tiles',serial+1,'banks',total,'triangles',flush=True)
