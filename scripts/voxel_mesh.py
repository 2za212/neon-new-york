"""Geometry shared by the city building bakers."""
from functools import lru_cache

import numpy as np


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

    def box(self, x, y, z, w, h, d, color, style=81, exposed=range(6)):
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
        for side in exposed:
            self.points.extend(faces[side])
            self.normals.extend((normals[side],)*4)
        tint = rgba(color) if isinstance(color,str) else color
        self.colors.extend((tint,)*(4*len(exposed)))
        self.traits.extend(((style,0),)*(4*len(exposed)))

    def mesh(self):
        return mesh_arrays(self.points,self.normals,self.colors,self.traits)
