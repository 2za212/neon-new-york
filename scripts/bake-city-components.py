"""Cook measured city exteriors into silhouette meshes and streamed street details."""
import argparse
from collections import Counter, defaultdict
from itertools import product
import json
import math
from pathlib import Path
import re
import struct

import numpy as np

from city_mesh_bank import TileBank, replace_mesh
from city_roof_clearance import RoofClearance
from city_sign_tiles import write_sign_tiles
from city_style_components import COMPONENT_SEED_OFFSET, SIDES, city_building_layers, floor_range
from voxel_mesh import write_bank


DETAIL_SIZE = 128
MAX_BANK_VERTICES = 800_000
FIELDS = ('POSITION', 'NORMAL', 'COLOR_0', 'TEXCOORD_1')


def grid(x, z, size):
    return int(x//size), int(z//size)


def mesh_key(prefix, x, z, size):
    i, j = grid(x, z, size)
    return f'{prefix}_{i}_{j}'


class FacadeCoverage:
    def __init__(self):
        self.cells = defaultdict(list)

    def add(self, part, signature):
        x, z, angle, _, walls, _ = part
        c, s = math.cos(angle), math.sin(angle)
        for wall in walls:
            levels = floor_range(wall, signature)
            if levels is None:
                continue
            side, u, plane, span, _, top = wall
            nx, nz = SIDES[int(side)]
            normal = np.array((nx*c-nz*s, nx*s+nz*c))
            tangent = np.array((normal[1], -normal[0]))
            where = np.array((x, z))+normal*plane+tangent*u
            endpoints = where + np.outer((-span/2, span/2), tangent)
            i0, j0 = grid(*(endpoints.min(axis=0)-1.1), DETAIL_SIZE)
            i1, j1 = grid(*(endpoints.max(axis=0)+1.1), DETAIL_SIZE)
            bound = (where, normal, tangent, span/2, max(2.49, levels[0]-.16), top)
            for cell in product(range(i0,i1+1),range(j0,j1+1)):
                self.cells[cell].append(bound)

    def remove(self, positions, normals, indices, candidates, keep, overlay):
        if not len(candidates):
            return 0
        points = positions[indices[candidates]]
        xz = points[:,:,(0,2)]
        below, above = points[:,:,1].min(axis=1), points[:,:,1].max(axis=1)
        # Legacy eaves can put a large floating window almost a metre ahead of its wall.
        # Drop only panes or old relief completely within an upgraded storey.
        center = np.floor(xz.mean(axis=1)/DETAIL_SIZE).astype(int)
        codes = center[:,0]*4096 + center[:,1]
        face_normal = normals[indices[candidates,0]][:,(0,2)]
        removed = 0
        for code in np.unique(codes):
            ii = np.flatnonzero(codes == code)
            old = np.zeros(len(ii), dtype=bool)
            for where, normal, tangent, half, bottom, top in self.cells.get(tuple(center[ii[0]]), ()):
                fit = np.flatnonzero(~old & (below[ii]>=bottom) & (above[ii]<=top+.025))
                if not len(fit):
                    continue
                local = xz[ii[fit]]-where
                forward, sideways = local @ normal, local @ tangent
                match = ((forward.min(axis=1)>=-.062) & (forward.max(axis=1)<=(.68 if overlay else 1.06)) &
                         (abs(sideways).max(axis=1)<half-.02))
                if not overlay:
                    match &= (face_normal[ii[fit]] @ normal>.82) & (np.ptp(forward,axis=1)<.033)
                old[fit[match]] = True
            keep[candidates[ii[old]]] = False
            removed += int(old.sum())
        return removed


def join_details(parts):
    arrays = [np.concatenate([attributes[name] for attributes, _ in parts]) for name in FIELDS]
    styles=arrays[-1][:,0]
    panes=np.flatnonzero((styles>=85.9)&(styles<87.5))
    uv=np.zeros((len(styles),2),dtype='<f4')
    uv[panes]=np.asarray(((0,0),(1,0),(1,1),(0,1)),dtype='<f4')[panes%4]
    offset = 0
    indices = []
    for attributes, faces in parts:
        indices.append(faces+offset)
        offset += len(attributes['POSITION'])
    return (*arrays, np.concatenate(indices), uv)


def place_components(layouts, signatures, target, counts, flight):
    detail_cells = defaultdict(list)
    core = defaultdict(list)
    coverage = FacadeCoverage()
    for index, row in enumerate(layouts):
        placed = False
        signature = max(signatures.get(row['id'],0),row.get('signature',0))
        for part in row['parts']:
            x,z = part[:2]
            solid, detail, roof = city_building_layers(row,part,index,signature)
            if solid:
                core[mesh_key('tile',x,z,256)].append(solid)
                counts['silhouette triangles'] += len(solid[1])//3
                placed = True
                flight.add(x,z,part[2],roof)
            if detail:
                detail_cells[mesh_key('component',x,z,DETAIL_SIZE)].append(detail)
                coverage.add(part,signature)
                counts['street detail triangles'] += len(detail[1])//3
        if not placed:
            raise ValueError(f"No exterior components emitted for {row['id']}")
        counts['placed'] += 1
    target.mkdir(parents=True, exist_ok=True)
    groups, vertices, bank = [], 0, 0
    for key in sorted(detail_cells):
        details = join_details(detail_cells.pop(key))
        if groups and vertices+len(details[0]) > MAX_BANK_VERTICES:
            write_bank(target,groups,bank)
            vertices, bank, groups = 0, bank+1, []
        groups.append((key,details))
        vertices += len(details[0])
        counts['detail cells'] += 1
    if groups:
        write_bank(target,groups,bank)
    counts['detail banks'] = bank+bool(groups)
    return core, coverage


def repack_city(source, output, core, coverage, counts):
    for folder in ('city','city-near','city-relief','city-voxel'):
        overlay = folder in ('city-relief','city-voxel')
        for path in sorted((source/folder).glob('bank-*.glb')):
            bank = TileBank(path)
            for mesh in bank.doc['meshes']:
                primitive, = mesh['primitives']
                indices = bank.array(primitive['indices']).reshape(-1,3)
                attrs = primitive['attributes']
                traits = bank.array(attrs['TEXCOORD_1'])
                marked = (traits[indices,1]>=COMPONENT_SEED_OFFSET).all(axis=1)
                keep = ~marked
                styles = traits[indices,0]
                if overlay:
                    candidates = np.flatnonzero(keep & (styles>=79.5).all(axis=1))
                else:
                    candidates = np.flatnonzero(keep & ((styles>=49.5)&(styles<79.5)).all(axis=1))
                counts[folder+' obsolete triangles'] += coverage.remove(
                    bank.array(attrs['POSITION']),bank.array(attrs['NORMAL']),indices,candidates,keep,overlay)
                additions = core.pop(mesh['name'],[]) if folder=='city' else []
                if not keep.any() and not additions:
                    # A streamed mesh retains its existing identity until the manifest is rebuilt.
                    continue
                if additions or not keep.all():
                    replace_mesh(bank,primitive,indices,keep,additions)
            if bank.revised:
                bank.save(output/folder/path.name)
                counts[folder+' banks'] += 1
        print(folder,dict(counts),flush=True)
    if core:
        raise ValueError(f'Silhouette cells with no source tile: {list(core)}')


def district_mesh_sizes(source, output):
    sizes={}
    for original in sorted((source/'city').glob('bank-*.glb')):
        cooked=output/'city'/original.name
        with (cooked if cooked.is_file() else original).open('rb') as file:
            _,_,_,length,_=struct.unpack('<4sIII4s',file.read(20))
            header=json.loads(file.read(length))
        accessors=header['accessors']
        for mesh in header['meshes']:
            if not re.fullmatch(r'tile_-?\d+_-?\d+',mesh['name']):
                continue
            primitive,=mesh['primitives']
            vertex_count=accessors[primitive['attributes']['POSITION']]['count']
            index_count=accessors[primitive['indices']]['count']
            sizes[mesh['name'][5:]]=vertex_count*44+index_count*4
    (output/'city-district-bytes.json').write_text(json.dumps(sizes,separators=(',',':'))+'\n',encoding='utf-8')


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('source',type=Path,help='source shanghai asset directory')
    cli.add_argument('output',type=Path,help='write modified banks only')
    cli.add_argument('--layouts',type=Path,default=Path(__file__).with_name('city-building-layouts.json'))
    args = cli.parse_args()
    layouts = json.loads(args.layouts.read_bytes())
    if len({row['id'] for row in layouts})!=len(layouts):
        raise ValueError('Duplicated city layout ID')
    repairs = json.loads((args.source/'shopfront-repairs.json').read_bytes())
    signatures = {row['id']:max(row['ground']+row['height'],row.get('roof',0))+.10 for row in repairs}
    counts = Counter()
    flight = RoofClearance(args.source/'flight-clearance.json')
    core, coverage = place_components(layouts,signatures,args.output/'city-components',counts,flight)
    counts['flight roof cells'] = flight.save(args.output/'flight-clearance.json')
    print('Components placed',dict(counts),flush=True)
    repack_city(args.source,args.output,core,coverage,counts)
    district_mesh_sizes(args.source,args.output)
    counts['sign districts']=write_sign_tiles(args.source/'city/signs.glb',args.output/'city/signs.glb')
    proof = dict(counts,families=dict(Counter(row['kind'] for row in layouts)))
    (args.output/'cooked-components.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')


if __name__=='__main__':
    main()
