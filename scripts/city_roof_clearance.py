"""Fold new roof surfaces into the existing flight height raster."""
from base64 import b64decode, b64encode
import json
import math

import numpy as np


def decode(layer):
    pairs = np.frombuffer(b64decode(layer['runs']), dtype='u1').reshape(-1,2)
    return np.repeat(pairs[:,1],pairs[:,0].astype('u2')+1)


def encode(values):
    bounds = np.r_[0,np.flatnonzero(values[1:]!=values[:-1])+1,len(values)]
    pairs = bytearray()
    for left,right in zip(bounds[:-1],bounds[1:]):
        length = int(right-left)
        value = int(values[left])
        runs,tail = divmod(length,256)
        pairs.extend(bytes((255,value))*runs)
        if tail:
            pairs.extend((tail-1,value))
    return {'runs':b64encode(pairs).decode()}


class RoofClearance:
    def __init__(self, source):
        self.field = json.loads(source.read_bytes())
        self.x,self.z,self.width,self.height,self.step = (self.field[key] for key in ('x','z','w','h','step'))
        shape = self.height,self.width
        self.original = (decode(self.field['hi']).astype('u2')*256+decode(self.field['lo'])).reshape(shape)
        self.raised = self.original.copy()

    def add(self, x, z, angle, roof):
        c,s = math.cos(angle),math.sin(angle)
        for start in range(0,len(roof.points),4):
            if roof.normals[start]!=(0,1,0):
                continue
            face = np.asarray(roof.points[start:start+4])
            left,_,far = face.min(axis=0)
            right,top,near = face.max(axis=0)
            if top<=2.75:
                continue
            wx = x+face[:,0]*c-face[:,2]*s
            wz = z+face[:,0]*s+face[:,2]*c
            i0,i1 = max(0,int((min(wx)-self.x)//self.step)),min(self.width,int((max(wx)-self.x)//self.step)+1)
            j0,j1 = max(0,int((min(wz)-self.z)//self.step)),min(self.height,int((max(wz)-self.z)//self.step)+1)
            if i1<=i0 or j1<=j0:
                continue
            dx = self.x+(np.arange(i0,i1)[None,:]+.5)*self.step-x
            dz = self.z+(np.arange(j0,j1)[:,None]+.5)*self.step-z
            u,v = dx*c+dz*s,-dx*s+dz*c
            base = self.original[j0:j1,i0:i1]
            block = self.raised[j0:j1,i0:i1]
            peak = math.ceil(top*16)
            # Raise existing roof columns. Clear street, bridge and authored roof
            # approach cells keep their established flight and landing paths.
            valid = ((u>=left)&(u<=right)&(v>=far)&(v<=near)&(base>=44)&(base>=peak-24)&(block<peak))
            block[valid] = peak

    def save(self, target):
        self.field['hi'] = encode((self.raised.ravel()//256).astype('u1'))
        self.field['lo'] = encode((self.raised.ravel()%256).astype('u1'))
        target.write_text(json.dumps(self.field,separators=(',',':'))+'\n',encoding='utf-8')
        return int(np.count_nonzero(self.original!=self.raised))
