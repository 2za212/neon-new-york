"""Building exteriors in the Shanghai sample street's materials and proportions."""
from collections import namedtuple
import math
import zlib

import numpy as np

from voxel_mesh import Blocks, shade


COMPONENT_SEED_OFFSET = 200_000
SIDES = ((0,-1),(1,0),(0,1),(-1,0))
FACE_INDEX = (1,2,0,3)
Finish = namedtuple('Finish','wall frame sill shade glass lamp roof')
FINISHES = {
    'residence': Finish('8b9290','52686e','a7ada6','35454d','789897','d3b990','61747a'),
    'shikumen': Finish('8d7066','5e605f','ada090','534c49','7e9796','d2a879','68666a'),
    'arcade': Finish('84908d','4d6267','a5aca2','384950','729494','dbbc91','586e73'),
    'market': Finish('8a897a','536772','a6aa98','3b4a50','799f9f','e0b47c','576d70'),
    'food': Finish('947f69','5c6c69','b8a688','494d49','94a297','efc08a','677570'),
    'workshop': Finish('7f8783','576b72','a7a897','3f5158','86a29f','d5b68a','526970'),
    'warehouse': Finish('808b8a','4f626b','a1aca5','3a4e54','719696','d2bc98','596f78'),
    'cold': Finish('7b8d8a','4d6a71','a0afa8','3c5156','86b3ad','c4cdb0','546f79'),
    'communications': Finish('7d8790','4e626e','a2aba9','3b4b57','7da1aa','d1c7a4','566d78'),
    'civic': Finish('8e9386','556b68','b2ad98','43544e','8caaa4','e1c79e','5b706a'),
}


def face_boxes(blocks, wall):
    side, at, plane, _, _, _ = wall
    side = int(side)
    nx,nz = SIDES[side]
    facing = FACE_INDEX[side]
    outer = tuple(i for i in range(6) if i != (facing^1))
    # Keep the original doors and playable aprons at their measured positions.
    def box(u,y,offset,w,h,d,color,style=83,flat=False):
        if y-h/2<2.48:
            d=min(d,.18)
            offset=min(offset,.204-d/2)
        u += at
        p = plane+offset
        blocks.box(u*nz+p*nx,y,-u*nx+p*nz,w if nz else d,h,d if nz else w,
                   color,style,(facing,) if flat else outer)
    return box


def glazed_bay(box, x, y, width, height, finish, pattern, lit):
    box(x,y,.055,width+.12,height+.14,.11,finish.shade,flat=True)
    glass_style=(87 if lit else 86)+pattern*.10
    box(x,y,.123,width-.034,height-.07,.034,finish.lamp if lit else finish.glass,glass_style,True)
    for jamb in (x-width/2,x+width/2):
        box(jamb,y,.161,.075,height+.085,.080,finish.frame,85,True)
    box(x,y,.168,.068,height+.04,.07,finish.frame,85,True)
    box(x,y-.05,.165,width,.067,.062,finish.frame,85,True)
    box(x,y-height/2-.09,.185,width+.18,.13,.40,finish.sill)


def casements(box, level, span, rise, finish, variant, working=False, full=True, strip=False):
    bays=max(1,min(6 if full else 3,round(span/(3.55 if working else 3.18))))
    pitch=span/bays
    pane_height=min(1.04,rise*.36) if strip else min(1.60,rise*.51)
    window_y=level+rise*(.69 if strip else .58)
    for bay in range(bays):
        x=(bay+.5-bays/2)*pitch
        w=pitch*.73
        lit=(variant+bay*7)%9 in (0,1,4)
        glazed_bay(box,x,window_y,w,pane_height,finish,(variant+bay*3)%4,lit)
        if working and bay in (0,bays-1):
            box(x,window_y+pane_height*.54,.19,w+.19,.12,.37,finish.frame,85)


def gallery(box, level, span, rise, finish, variant):
    deck=min(span-.35,16.5)
    box(0,level+.075,.36,deck,.21,.84,finish.sill)
    box(0,level+.22,.77,deck,.11,.15,finish.frame,85)
    box(0,level+1.05,.76,deck,.07,.091,finish.frame,85)
    posts=max(3,min(13,round(deck/1.18)))
    for i in range(posts+1):
        x=(i/posts-.5)*(deck-.14)
        box(x,level+.65,.755,.061,.80,.092,finish.shade,85)
    casements(box,level,span,rise,finish,variant)


def shikumen_storey(box, level, span, rise, finish, variant):
    casements(box,level,span,rise,finish,variant)
    for x in (-span/2+.24,span/2-.24):
        for j in range(3):
            box(x,level+(j+.5)*rise/3,.18+.04*(j%2),.43,rise/3-.027,.37,finish.sill)
    box(0,level+rise-.16,.30,span+.10,.24,.70,finish.roof,85)
    box(0,level+rise+.02,.19,span-.20,.15,.54,finish.wall,84)


def arcade_storey(box,level,span,rise,finish,variant):
    casements(box,level,span,rise,finish,variant)
    box(0,level+.05,.46,span+.21,.28,.95,finish.sill)
    box(0,level+.11,.96,span-.10,.24,.14,finish.frame,85)
    for side in (-1,1):
        box(side*(span/2-.32),level+rise*.49,.22,.45,rise*.86,.53,finish.wall)
    if variant%3==0:
        box(0,level-.12,.57,span*.42,.052,.14,finish.lamp,-.78)


def storey_front(box,level,span,rise,finish,variant):
    casements(box,level,span,rise,finish,variant)
    for side in (-1,1):
        x=side*(span/2-.29)
        box(x,level+rise*.51,.23,.51,rise*.94,.55,finish.frame,85)
    box(0,level+.28,.24,span,.17,.53,finish.sill)
    if variant%2==0:
        box(0,level+rise-.20,.49,span*.80,.15,1.02,finish.roof,85)
        box(0,level+rise-.33,.86,span*.77,.13,.12,finish.frame,85)
        box(0,level+rise-.42,.59,span*.56,.055,.15,finish.lamp,-.76)


def shop_storey(box,level,span,rise,finish,variant):
    storey_front(box,level,span,rise,finish,variant)
    for side in (-1,1):
        box(side*span*.32,level+.49,.27,min(.80,span*.16),.31,.54,finish.wall)


def working_storey(box,level,span,rise,finish,variant):
    casements(box,level,span,rise,finish,variant,working=True)
    opening=min(2.25,span*.36)
    x=(1 if variant%2 else -1)*(span/2-opening/2-.32)
    box(x,level+rise*.52,.235,opening,rise*.75,.54,finish.frame,85)
    for j in range(4):
        box(x,level+rise*(.26+j*.14),.54,opening-.14,.082,.14,finish.sill,85)
    box(x,level+rise*.91,.41,opening+.20,.14,.94,finish.wall)
    box(0,level+.10,.20,span,.18,.50,finish.sill)


def warehouse_storey(box,level,span,rise,finish,variant):
    casements(box,level,span,rise,finish,variant,working=True,full=False,strip=True)
    rails=max(2,min(7,round(span/2.42)))
    for i in range(1,rails):
        x=(i/rails-.5)*span
        box(x,level+rise*.29,.16,.18,rise*.54,.35,finish.frame,85)
    box(0,level+rise*.32,.06,span-.28,rise*.51,.16,finish.frame,85,True)
    box(0,level+.19,.25,span+.16,.18,.55,finish.sill,85)


def cold_storey(box,level,span,rise,finish,variant):
    casements(box,level,span,rise,finish,variant,working=True,full=False,strip=True)
    width=min(1.05,span*.15)
    y=level+rise*.29
    for i,side in enumerate((-1,1)):
        x=side*span*.32
        box(x,y,.24,width+.13,.61,.55,finish.sill,85)
        box(x,y,.55,width,.47,.10,finish.shade,85)
        for fin in range(3):
            box(x,y+(fin-1)*.136,.617,width*.77,.046,.12,finish.frame,85)
        if (variant+i)%3==0:
            box(x+width*.32,y-.19,.63,.095,.065,.12,finish.glass,-.72)
    box(0,level+.12,.27,span,.19,.59,finish.roof,85)


def service_storey(box,level,span,rise,finish,variant):
    casements(box,level,span,rise,finish,variant,working=True)
    for side in (-1,1):
        box(side*(span/2-.22),level+rise*.49,.15,.35,rise*.88,.40,finish.frame,85)
    box(0,level+rise*.96,.42,span+.19,.16,.94,finish.sill)
    box(0,level+rise*.89,.76,span*.64,.069,.13,finish.lamp,-.76)


WALLS = {
    'residence': gallery, 'shikumen': shikumen_storey, 'arcade': arcade_storey,
    'market': storey_front, 'food': shop_storey, 'workshop': working_storey,
    'warehouse': warehouse_storey, 'cold': cold_storey,
    'communications': service_storey, 'civic': service_storey,
}


def floor_range(wall, signature=0):
    _,_,_,width,ground,ceiling=wall
    height=ceiling-ground
    if width<1.57 or ceiling<=signature+.15:
        return None
    start=max(ground,signature) if signature else ground
    first=max(start+.20,3.14 if height>4.10 else start+.62)
    vertical=ceiling-first
    if vertical<1.19:
        return None
    levels=max(1,round(vertical/3.20))
    return first,levels,vertical/levels


def street_base(shell, box, span, ground, first, finish, kind, seed):
    # Keep the width of existing doorways and open arcades. The entrance is
    # framed at its ends, and the projecting canopy stays above the walk path.
    for edge in (-1,1):
        x=edge*(span/2-.4)
        for course in range(3):
            box(x,ground+.24+course*.24,.085+course*.008,.66-course*.06,.225,.18,finish.sill,84)
        box(x,ground+1.61,.09,.49,1.83,.20,finish.frame,85)
    if kind in ('food','market') and span>7.8:
        x=(1 if seed%2 else -1)*span*.265
        glazed_bay(box,x,ground+1.56,min(span*.26,3.0),1.28,finish,3,True)
    if kind in ('warehouse','cold') and span>5.2:
        for side in (-1,1):
            x=side*span*.31
            width=min(span*.18,2.15)
            box(x,ground+1.33,.104,width,1.02,.18,finish.frame,85)
            for bar in range(4):
                box(x,ground+.98+bar*.23,.171,width*.86,.064,.056,finish.sill,85,True)
    canopy=min(first-.18,ground+3.08)
    if canopy<2.69 or span<3.25:
        return
    depth=1.03 if kind in ('arcade','food','market') else .68
    shell(0,canopy,depth*.47,span-.31,.16,depth,finish.roof,85)
    box(0,canopy+.10,depth*.34,span-.55,.11,depth*.77,finish.frame,85)
    box(0,canopy-.11,depth*.76,span*.55,.058,.16,finish.lamp,-.70)


def upgrade_wall(structure, details, wall, front, kind, finish, seed, signature):
    side, _, _, width, ground, ceiling = wall
    span=width-.29
    if span<1.28 or (signature and ceiling<=signature+.15):
        return
    shell=face_boxes(structure,wall)
    box=face_boxes(details,wall)
    height=ceiling-ground
    # The podium cap and return are solid, including on shallow outbuildings.
    lip=.27 if height<3.5 else .42
    shell(0,ceiling-.13,lip/2,span+.093,.185,lip,finish.sill)
    primary=int(side)==front
    if span>3 and ceiling-max(ground,signature or ground)>.6:
        ground=max(ground,signature) if signature else ground
        for sign in (-1,1):
            shell(sign*(span/2-.18),(ground+ceiling)*.5,.125,.29,max(.21,ceiling-ground-.22),.28,finish.frame,85)
    levels=floor_range(wall, signature)
    if levels is None:
        if not signature and height<3.8 and primary:
            shell(0,ceiling-.48,.28,span*.71,.10,.64,finish.frame,85)
            box(0,ceiling-.60,.47,span*.45,.047,.11,finish.lamp,-.78)
        return
    first,count,rise=levels
    if primary and not signature and -1.28<ground<1.25 and span>=3.25:
        street_base(shell,box,span,ground,first,finish,kind,seed)
    projection=.75 if primary and kind in ('residence','arcade','market','food') else .39
    for floor in range(count):
        level=first+floor*rise
        face_color=shade(finish.wall,(seed+floor*5)%13-6)
        box(0,level+rise/2,-.008,span-.07,rise-.085,.06,face_color,84 if kind=='shikumen' else 83,True)
        shell(0,level-.058,projection/2,span,.106,projection,finish.frame,85)
        if primary and first>=2.55:
            WALLS[kind](box,level,span,rise,finish,seed+floor*11)
        else:
            casements(box,level,span,rise,finish,seed+floor*11,full=False)


def roof_shell(blocks, roof, kind, finish, seed):
    u,v,w,d,y=roof
    if min(w,d)<1.34:
        return
    blocks.box(u,y+.09,v,w+.13,.18,d+.13,finish.frame,85)
    for side in (-1,1):
        blocks.box(u+side*w/2,y+.36,v,.18,.47,d,finish.sill)
        blocks.box(u,y+.36,v+side*d/2,w,.47,.18,finish.sill)
    saw=kind in ('warehouse','cold','workshop')
    strips=3 if saw and d>7 else 1
    pitch=d*.77/strips
    width=w*.81
    rise=min(1.25,max(.31,pitch*.14))
    for bay in range(strips):
        for row in range(4):
            z=v+(bay+.5-strips/2)*pitch+(row-1.5)*pitch*.25
            h=rise*(row+1)/4
            if not saw:
                h=rise*(1-abs(row-1.5)*.44)
            color=shade(finish.roof,(row%2)*13-6)
            blocks.box(u,y+.17+h/2,z,width,h,pitch*.25+.004,color,85)
    if kind in ('cold','communications','workshop','food'):
        x=u+(-1 if seed%2 else 1)*w*.24
        z=v+d*.21
        for i in range(2):
            dx=x+i*.76
            blocks.box(dx,y+.65,z,.61,.95,1.06,finish.wall)
            blocks.box(dx,y+1.17,z,.75,.13,1.19,finish.sill)


def roof_blocks(record, roof):
    result=Blocks()
    kind=record['kind']
    roof_shell(result,roof,kind,FINISHES[kind],zlib.crc32(record['id'].encode()))
    return result


def mesh_at(blocks,x,z,a,index):
    if not blocks.points:
        return None
    points,normals,colors,traits,indices=blocks.mesh()
    c,s=math.cos(a),math.sin(a)
    rotation=np.asarray(((c,0,s),(0,1,0),(-s,0,c)),dtype='<f4')
    traits[:,1]=COMPONENT_SEED_OFFSET+index
    return {
        'POSITION':points@rotation+np.asarray((x,0,z),dtype='<f4'),
        'NORMAL':normals@rotation,'COLOR_0':colors,
        'TEXCOORD_0':np.zeros((len(points),2),dtype='<f4'),'TEXCOORD_1':traits,
    },indices


def city_building_layers(record,part,index,signature=0):
    x,z,a,front,walls,roof=part
    kind=record['kind']
    finish=FINISHES[kind]
    seed=zlib.crc32(record['id'].encode())
    structure,details=Blocks(),Blocks()
    for wall in walls:
        upgrade_wall(structure,details,wall,front,kind,finish,seed,signature)
    rooftop=roof_blocks(record,roof) if roof else Blocks()
    for name in ('points','normals','colors','traits'):
        getattr(structure,name).extend(getattr(rooftop,name))
    return mesh_at(structure,x,z,a,index),mesh_at(details,x,z,a,index),rooftop
