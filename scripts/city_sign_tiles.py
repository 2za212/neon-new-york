"""Keep the original signs and materials grouped with their 256 m city tiles."""
from collections import defaultdict
from io import BytesIO
import json
import struct

import numpy as np
from PIL import Image

from city_mesh_bank import TileBank


def compact_lettering(data):
    with Image.open(BytesIO(data)) as image:
        if max(image.size) <= 4096:
            return data
        # This atlas uses even-sized cells and gutters. A half-resolution box
        # filter preserves cell boundaries and the existing normalized UVs.
        reduced=image.resize((image.width//2,image.height//2),Image.Resampling.BOX)
        encoded=BytesIO()
        reduced.save(encoded,format='PNG')
        return encoded.getvalue()


def write_sign_tiles(source, output):
    bank=TileBank(source)
    doc=bank.doc
    if len(doc['meshes'])!=1 or len(doc['nodes'])!=1:
        raise ValueError('Expected the original combined Shanghai sign scene')
    old_accessors=doc['accessors']
    old_views=doc['bufferViews']
    buffer=bytearray()
    views,accessors=[],[]
    tiles=defaultdict(list)

    def write_view(data):
        buffer.extend(b'\0'*(-len(buffer)%4))
        views.append(dict(buffer=0,byteOffset=len(buffer),byteLength=len(data)))
        buffer.extend(data)
        return len(views)-1

    for atlas in doc['images']:
        view=old_views[atlas['bufferView']]
        offset=view.get('byteOffset',0)
        data=bank.data[offset:offset+view['byteLength']]
        atlas['bufferView']=write_view(compact_lettering(data) if atlas['name']=='Shop signs' else data)

    def write_accessor(values, original):
        info={key:original[key] for key in ('type','componentType','normalized') if key in original}
        if 'min' in original:
            info.update(min=values.min(axis=0).tolist(),max=values.max(axis=0).tolist())
        info.update(bufferView=write_view(np.ascontiguousarray(values).tobytes()),count=len(values))
        accessors.append(info)
        return len(accessors)-1

    for primitive in doc['meshes'][0]['primitives']:
        triangles=bank.array(primitive['indices']).reshape(-1,3)
        attributes={name:bank.array(index) for name,index in primitive['attributes'].items()}
        points=attributes['POSITION'][triangles]
        cells=np.floor(points.mean(axis=1)[:,(0,2)]/256).astype(int)
        index=cells[:,0]*4096+cells[:,1]
        for code in np.unique(index):
            inside=index==code
            ix,iz=cells[np.argmax(inside)]
            keep,indices=np.unique(triangles[inside].ravel(),return_inverse=True)
            fields={name:write_accessor(values[keep],old_accessors[primitive['attributes'][name]]) for name,values in attributes.items()}
            slot=write_accessor(indices.astype('<u4'),dict(type='SCALAR',componentType=5125))
            tiles[(ix,iz)].append(dict(attributes=fields,indices=slot,material=primitive['material']))

    meshes=[dict(name=f'city-signs_{ix}_{iz}',primitives=primitives) for (ix,iz),primitives in sorted(tiles.items())]
    nodes=[dict(name=mesh['name'],mesh=i) for i,mesh in enumerate(meshes)]
    doc.update(meshes=meshes,nodes=nodes,scenes=[dict(nodes=list(range(len(nodes))))],
               bufferViews=views,accessors=accessors,buffers=[dict(byteLength=len(buffer))])
    head=json.dumps(doc,separators=(',',':')).encode()
    head+=b' '*(-len(head)%4)
    with output.open('wb') as file:
        file.write(struct.pack('<4sIII4s',b'glTF',2,28+len(head)+len(buffer),len(head),b'JSON'))
        file.write(head)
        file.write(struct.pack('<I4s',len(buffer),b'BIN\0'))
        file.write(buffer)
    return len(nodes)
