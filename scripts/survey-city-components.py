"""Fit exterior components to the existing city's recorded building footprints."""
import argparse
from collections import Counter, defaultdict
import json
import math
from pathlib import Path
import re

import numpy as np

from city_mesh_bank import TileBank
from terrace_apartments import layouts as terrace_layouts


CELL = 48
BUILDING_TAGS = {
    '街坊腹地': {'街坊建筑'},
    '塔院沿街用房': {'塔院沿街房', '沿街楼上住户'},
    '港界复合厂房': {'港埠实体厂房'},
}
SIDES = ((0, -1), (1, 0), (0, 1), (-1, 0))


def family(use):
    if '石库门' in use:
        return 'shikumen'
    if '骑楼' in use or 'arcade' in use:
        return 'arcade'
    if any(word in use for word in ('电讯', '仪表', '电器', '调度')):
        return 'communications'
    if any(word in use for word in ('泵', '闸', '门卫', '岗亭', '球场')):
        return 'civic'
    if any(word in use for word in ('冷链', '鱼行')):
        return 'cold'
    if any(word in use for word in ('库', '厂房', '货栈', '编组', '货运')):
        return 'warehouse'
    if any(word in use for word in ('工场', '机修', '作坊', '工坊', '修配', '工人')):
        return 'workshop'
    if any(word in use for word in ('餐', '食', '面包', '茶')):
        return 'food'
    return 'residence' if any(word in use for word in ('住', '公寓', '里院')) else 'market'


def region(x, z):
    return int(x//CELL), int(z//CELL)


class SurfaceIndex:
    def __init__(self, source):
        groups = defaultdict(list)
        for folder in ('city', 'city-near'):
            for path in sorted((source/folder).glob('bank-*.glb')):
                bank = TileBank(path)
                for mesh in bank.doc['meshes']:
                    primitive, = mesh['primitives']
                    fields = primitive['attributes']
                    st = bank.array(fields['TEXCOORD_1'])
                    indices = bank.array(primitive['indices']).reshape(-1, 3)
                    style = st[indices[:, 0], 0]
                    # Load only solid faces that could support a storey or a roof.
                    chosen = (style >= -.05) & (style < 46)
                    ids = indices[chosen]
                    if not len(ids):
                        continue
                    points = bank.array(fields['POSITION'])[ids]
                    normal = np.cross(points[:,1]-points[:,0], points[:,2]-points[:,0])
                    area = np.linalg.norm(normal, axis=1) / 2
                    ny = normal[:,1] / np.maximum(area*2, 1e-7)
                    peak = points[:,:,1].max(axis=1)
                    solid = (area > .42) & ((abs(ny) < .20) | ((ny > .78) & (peak > 1.72)))
                    pts, area, ny, seed = points[solid], area[solid], ny[solid], st[ids[solid,0],1]
                    if not len(pts):
                        continue
                    coords = np.floor(pts.mean(axis=1)[:,(0,2)] / CELL).astype(int)
                    codes = coords[:,0]*4096+coords[:,1]
                    for code in np.unique(codes):
                        take = codes==code
                        key = tuple(coords[np.argmax(take)])
                        groups[key].append((pts[take], area[take], ny[take], seed[take]))
        self.cells = {k: tuple(np.concatenate(p) for p in zip(*parts)) for k,parts in groups.items()}

    def nearby(self, x, z, radius):
        ix, iz = region(x-radius, z-radius)
        end_x, end_z = region(x+radius, z+radius)
        parts = [self.cells[i,j] for i in range(ix,end_x+1) for j in range(iz,end_z+1) if (i,j) in self.cells]
        return tuple(np.concatenate(p) for p in zip(*parts)) if parts else None


def structure_parts(row, structures, nearby):
    tags = BUILDING_TAGS.get(row['source'])
    if tags is None:
        return [row]
    x,z,a,w,d = (row[k] for k in ('x','z','angle','width','depth'))
    c,s = math.cos(a), math.sin(a)
    raw = re.search(r'structures\[([\d, ]+)\]',row['origin'])
    preferred = [int(i) for i in raw[1].split(',')] if raw else []
    ix,iz = region(x,z)
    scanned = {i for du in (-1,0,1) for dv in (-1,0,1) for i in nearby[ix+du,iz+dv]}
    options = []
    for i in set(preferred)|scanned:
        record = structures[i]
        if record.get('tag') not in tags:
            continue
        angle = record.get('angle',a)
        angle_gap = abs(math.sin(angle-a))
        if angle_gap > .065 or record['h'] > row['height'] + .85:
            continue
        dx,dz = record['x']-x,record['z']-z
        u,v = dx*c+dz*s,-dx*s+dz*c
        rw,rd = record['w'],record['d']
        excess = max(abs(u)+rw/2-w/2,abs(v)+rd/2-d/2)
        if excess > .82 or min(rw,rd,record['h']) < 1.9:
            continue
        rank = (0 if i in preferred else 1, max(0,excess), -rw*rd)
        options.append((rank,dict(row,x=record['x'],z=record['z'],angle=angle,
                                  width=rw,depth=rd,height=record['h'])))
    parts = []
    for _,member in sorted(options,key=lambda q:q[0]):
        close = any(math.hypot(member['x']-other['x'],member['z']-other['z']) < .65 for other in parts)
        if not close:
            parts.append(member)
        if len(parts) >= row.get('units',1):
            break
    return parts or [row]


def face_candidates(q, ny, tags, width, depth, top, seed):
    found = []
    for side,(nx,nz) in enumerate(SIDES):
        u = q[:,:,0]*nz-q[:,:,2]*nx
        out = q[:,:,0]*nx+q[:,:,2]*nz
        span, edge = (width,depth/2) if nz else (depth,width/2)
        x0,x1 = u.min(axis=1),u.max(axis=1)
        y0,y1 = q[:,:,1].min(axis=1),q[:,:,1].max(axis=1)
        plane = out.mean(axis=1)
        valid = ((np.ptp(out,axis=1)<.11)&(abs(ny)<.20)&(x1-x0>min(1.55,span*.25))&
                 (y1-y0>1.17)&(x0>=-span*.59-.5)&(x1<=span*.59+.5)&
                 (plane>max(.15,edge*.36))&(plane<edge+1.1)&(y0>-1.9)&(y1<top+2.35))
        groups = defaultdict(list)
        for i in np.flatnonzero(valid):
            groups[round(float(plane[i])/.065)].append(i)
        ranked = []
        for members in groups.values():
            members=np.asarray(members)
            span0,span1=float(x0[members].min()),float(x1[members].max())
            lo,hi=float(y0[members].min()),float(y1[members].max())
            score=min(span*.96,span1-span0)*(hi-lo)-abs(float(plane[members].mean())-edge)*1.7
            if seed is not None and np.any(tags[members]==seed):
                score*=1.64
            lead=float(np.max(plane[members]))
            ranked.append((score,(side,(span0+span1)/2,lead,span1-span0,lo,hi)))
        # Distinct setback planes are useful only when they do not cover the same storeys.
        for _,face in sorted(ranked,reverse=True)[:1]:
            found.append(face)
    return found


def roof_receivers(q, area, ny, width, depth, top):
    x0,x1 = q[:,:,0].min(axis=1),q[:,:,0].max(axis=1)
    z0,z1 = q[:,:,2].min(axis=1),q[:,:,2].max(axis=1)
    y0,y1 = q[:,:,1].min(axis=1),q[:,:,1].max(axis=1)
    accept = ((ny>.85)&(y0>=max(1.86,top*.52))&(y1<=top+2)&(y1-y0<.32)&
              (x0>=-width*.55-.65)&(x1<=width*.55+.65)&(z0>=-depth*.55-.65)&(z1<=depth*.55+.65))
    groups = defaultdict(list)
    for j in np.flatnonzero(accept):
        groups[round(float(y1[j])/.10)].append(j)
    choices = []
    for indices in groups.values():
        left,right=x0[indices].min(),x1[indices].max()
        far,near=z0[indices].min(),z1[indices].max()
        w,d=right-left,near-far
        if min(w,d)<1.4 or w*d<width*depth*.10:
            continue
        y=float(np.max(y1[indices]))
        score=float(area[indices].sum()) * (.6+.4*min(1,y/top))
        choices.append((score,((left+right)/2,(far+near)/2,w,d,y)))
    return max(choices)[1] if choices else None


def street_side(part, front, view):
    x,z,a,_,walls,_=part
    c,s=math.cos(a),math.sin(a)
    if front:
        local=(front['nx']*c+front['nz']*s,-front['nx']*s+front['nz']*c)
        alignment=lambda side: local[0]*SIDES[side][0]+local[1]*SIDES[side][1]
        return max((int(wall[0]) for wall in walls),key=alignment,default=0)
    if not view:
        return 0
    eye,target=view['eye'],view['target']
    dx,dz=eye[0]-target[0],eye[2]-target[2]
    length=math.hypot(dx,dz)
    if length<.1:
        return 0
    local=((dx*c+dz*s)/length,(-dx*s+dz*c)/length)
    vx,vz=eye[0]-x,eye[2]-z
    stand=(vx*c+vz*s,-vx*s+vz*c)
    def score(wall):
        side,u,plane,span,_,_=wall
        nx,nz=SIDES[int(side)]
        apron=stand[0]*nx+stand[1]*nz-plane
        along=stand[0]*nz-stand[1]*nx-u
        return local[0]*nx+local[1]*nz-.1*max(0,-apron)-.018*max(0,abs(along)-span*.5)
    return int(max(walls,key=score,default=(0,))[0])


def measure(member, survey, by_front, views):
    x,z,a,w,d,h = (member[k] for k in ('x','z','angle','width','depth','height'))
    c,s = math.cos(a),math.sin(a)
    m = re.search(r'seed=(\d+)',member.get('detail',''))
    seed = int(m[1]) % 65536 if m else None
    data = survey.nearby(x,z,math.hypot(w,d)/2 + 18)
    faces, roof = [],None
    if data is not None:
        points,area,ny,tags = data
        dx,dz = points[:,:,0]-x, points[:,:,2]-z
        u,v = dx*c+dz*s,-dx*s+dz*c
        near = ((abs(u.mean(axis=1))<w*.68+2.1)&(abs(v.mean(axis=1))<d*.68+2.1)&
                (points[:,:,1].min(axis=1)<h+2.5)&(points[:,:,1].max(axis=1)>.24))
        q = np.stack((u[near],points[near,:,1],v[near]), axis=2)
        faces=face_candidates(q,ny[near],tags[near],w,d,h,seed)
        roof=roof_receivers(q,area[near],ny[near],w,d,h)
    xz = [round(float(n),5) for n in (x,z,a)]
    part=[*xz,0,[[round(float(n),3) for n in face] for face in faces],
          [round(float(n),3) for n in roof] if roof else None]
    part[3]=street_side(part,by_front.get(member['id']),views.get(member['id']))
    return part


def workshop_boundary(point, building):
    x,z=point[0]-building['x'],point[2]-building['z']
    c,s=math.cos(building['angle']),math.sin(building['angle'])
    return abs(max(abs(x*c+z*s)-building['w']/2,abs(-x*s+z*c)-building['d']/2))


def independent_receiver(probe, survey):
    tx,_,tz=probe['target']
    ex,_,ez=probe['eye']
    dx,dz=ex-tx,ez-tz
    squared=dx*dx+dz*dz
    distance=math.sqrt(squared-1.5**2)
    nx,nz=(dx*distance-dz*1.5)/squared,(dz*distance+dx*1.5)/squared
    angle=math.atan2(nx,-nz)
    data=survey.nearby(tx,tz,30)
    if data is None:
        return None
    points,area,ny,_=data
    dx,dz=points[:,:,0]-tx,points[:,:,2]-tz
    across,depth=dx*nz-dz*nx,dx*nx+dz*nz
    bottom,top=points[:,:,1].min(axis=1),points[:,:,1].max(axis=1)
    left,right=across.min(axis=1),across.max(axis=1)
    plane=depth.mean(axis=1)
    height=probe['height']
    valid=((np.ptp(depth,axis=1)<.042)&(abs(ny)<.14)&(abs(plane-.9)<2.25)&
           (right-left>1.5)&(left<2.25)&(right>-2.25)&(top>height*.56)&(top<height+1.15))
    groups=defaultdict(list)
    for i in np.flatnonzero(valid):
        groups[round(float(plane[i])/.047)].append(i)
    choices=[]
    for group in groups.values():
        lower,upper=float(bottom[group].min()),float(top[group].max())
        lo,hi=float(left[group].min()),float(right[group].max())
        wall_span=hi-lo
        if wall_span<2.1 or wall_span>42 or upper-lower<1.22:
            continue
        forward = float(plane[group].max())
        score = min(28,area[group].sum())-1.7*abs(forward-.9)-2*abs(upper-height)
        choices.append((score,[0,(lo+hi)/2,forward,wall_span,lower,upper]))
    roof=None
    # Open loading sheds can have a roof with no wall. Accept a plate only when
    # its vertices form a rectangle at the surveyed height and reach the entrance.
    types=(ny>.89)&(top-bottom<.095)&(abs(top-height)<1.12)&(top>=2.45)&(area>1.2)
    roof_rows=[]
    for i in np.flatnonzero(types):
        u,v=-across[i],-depth[i]
        u0,u1=float(u.min()),float(u.max())
        v0,v1=float(v.min()),float(v.max())
        w,d=u1-u0,v1-v0
        corners=((np.minimum(abs(u-u0),abs(u-u1))<.08)&(np.minimum(abs(v-v0),abs(v-v1))<.08)).all()
        if not (corners and 2.3<w<44 and 1.6<d<28 and u0<2 and u1>-2 and -4.5<v0<1.3 and v1>.6):
            continue
        score=-abs(float(top[i])-height)*4-abs(v0+.9)*1.6+min(.045*w*d,6)
        roof_rows.append((score,[(u0+u1)/2,(v0+v1)/2,w,d,float(top[i])]))
    if roof_rows:
        roof=[round(n,3) for n in max(roof_rows)[1]]
    if not choices and roof is None:
        return None
    walls=[[round(n,3) for n in max(choices)[1]]] if choices else []
    return [round(tx,5),round(tz,5),round(angle,5),0,walls,roof]


def independent_layouts(views, probes, inventory, survey):
    upgraded, protected = [], []
    for key,view in sorted(views.items()):
        if not key.startswith('Z'):
            continue
        probe=probes[key]
        use,group=view['use'],view['group']
        if key in ('Z001','Z002','Z003'):
            protected.append(key)
            continue
        if group in ('inner','court','workshop'):
            tag='repair' if group=='workshop' else group
            members=[record for record in inventory['workshops'] if record['tag']==tag]
            building=min(members,key=lambda item:workshop_boundary(view['target'],item))
            if workshop_boundary(view['target'],building)>1.7:
                raise ValueError(f'No original workshop footprint at {key}')
            member=dict(id=key,x=building['x'],z=building['z'],angle=building['angle'],
                        width=building['w'],depth=building['d'],height=probe['height'])
            part=measure(member,survey,{},views)
            kind='residence' if group=='inner' else 'workshop'
        else:
            part=independent_receiver(probe,survey)
            kind='warehouse' if group in ('port','boathouse','trade') else 'civic'
        if part is None or not(part[4] or part[5]):
            protected.append(key)
            continue
        signature=min(3.28,max(2.47,probe['height']-.72))
        upgraded.append(dict(id=key,kind=kind,use=use,parts=[part],signature=round(signature,3)))
    return upgraded,protected


def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('catalog',type=Path)
    cli.add_argument('inventory',type=Path)
    cli.add_argument('source',type=Path)
    cli.add_argument('output',type=Path)
    cli.add_argument('--street-views',type=Path,help='existing survey camera positions for unmarked frontages')
    cli.add_argument('--special-probes',type=Path,help='independent building height and façade orientation survey')
    cli.add_argument('--existing-layouts',type=Path,help='reuse previous catalog wall measurements')
    args=cli.parse_args()

    rows=json.loads(args.catalog.read_bytes())
    inventory=json.loads(args.inventory.read_bytes())
    structs=inventory['housingAudit']['structures']
    neighbors=defaultdict(list)
    for i,record in enumerate(structs):
        neighbors[region(record['x'],record['z'])].append(i)
    terrace={record['id'] for record in terrace_layouts()}
    front_path=Path(__file__).with_name('city-fronts.json')
    fronts={record['id']:record for record in json.loads(front_path.read_bytes())}
    views={view['id']:view for view in json.loads(args.street_views.read_bytes()) if 'eye' in view} if args.street_views else {}
    print('Indexing native city surfaces',flush=True)
    index=SurfaceIndex(args.source)
    output,unresolved=[],[]
    if args.existing_layouts:
        output=[row for row in json.loads(args.existing_layouts.read_bytes()) if not row['id'].startswith('Z')]
        expected={row['id'] for row in rows}-terrace
        measured={row['id'] for row in output}
        if measured!=expected or len(measured)!=len(output):
            raise ValueError('Existing measurements must cover the same shared buildings as the catalog')
    else:
        for i,row in enumerate(rows,1):
            if row['id'] in terrace:
                continue
            parts=[measure(member,index,fronts,views) for member in structure_parts(row,structs,neighbors)]
            parts=[part for part in parts if part[4] or part[5]]
            if parts:
                output.append(dict(id=row['id'],kind=family(row['use']),use=row['use'],parts=parts))
            else:
                unresolved.append(row['id'])
            if i%1000==0:
                print(i,'catalog records checked',flush=True)
    special,protected=[],[]
    if args.special_probes:
        special,protected=independent_layouts(views,json.loads(args.special_probes.read_bytes()),inventory,index)
        output.extend(special)
    target=args.output
    target.parent.mkdir(parents=True,exist_ok=True)
    target.write_text('[\n'+',\n'.join('  '+json.dumps(o,ensure_ascii=False,separators=(',',':')) for o in output)+'\n]\n',encoding='utf-8')
    proof=dict(terrace=len(terrace),layouts=len(output),unresolved=unresolved,
               independent=[row['id'] for row in special],signature_models=protected,
               families=dict(Counter(o['kind'] for o in output)))
    (target.parent/'city-survey-report.json').write_text(json.dumps(proof,ensure_ascii=False),encoding='utf-8')
    print(dict(proof,unresolved=len(unresolved)),flush=True)


if __name__=='__main__':
    main()
