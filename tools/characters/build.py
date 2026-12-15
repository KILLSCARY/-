"""Rebuild both actors with: python tools/characters/build.py (standard library)."""
from __future__ import annotations

import json
import math
from pathlib import Path
import struct
import zlib
from itertools import chain


def sub(a, b):
    return tuple(x - y for x, y in zip(a, b))


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def cross(a, b):
    return (a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0])


def unit(v):
    length = math.sqrt(dot(v, v))
    return tuple(x / length for x in v) if length else (0, 1, 0)


# Bind positions in metres. The capture scene also poses the intermediate spine
# and shoulders by name. Keeping their rest axes aligned makes the rig reusable.
BONES = {
    'Hips': (None, (0, .91, 0)), 'Spine': ('Hips', (0, 1.04, 0)),
    'Spine1': ('Spine', (0, 1.14, 0)), 'Spine2': ('Spine1', (0, 1.22, 0)),
    'Chest': ('Spine2', (0, 1.29, 0)), 'Neck': ('Chest', (0, 1.51, 0)),
    'Head': ('Neck', (0, 1.56, 0)),
}
for side, sign in [('Left', 1), ('Right', -1)]:
    for name, parent, x, y, z in [
        ('Shoulder', 'Chest', .095, 1.44, 0), ('Arm', 'Shoulder', .245, 1.425, 0),
        ('ForeArm', 'Arm', .31, 1.16, 0), ('Hand', 'ForeArm', .32, .945, .015),
        ('UpLeg', 'Hips', .115, .92, 0), ('Leg', 'UpLeg', .125, .5, 0),
        ('Foot', 'Leg', .125, .095, 0),
    ]:
        BONES[side + name] = (parent if parent in ('Chest', 'Hips') else side + parent, (sign*x, y, z))
BONE_ID = {name: i for i, name in enumerate(BONES)}


def palette_image(colors):
    """A one-row sRGB texture also supplies the game's night-time emissive map."""
    def chunk(kind, data):
        return struct.pack('>I',len(data)) + kind + data + struct.pack('>I',zlib.crc32(kind+data))
    header = struct.pack('>IIBBBBB',len(colors),1,8,2,0,0,0)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR',header)
            + chunk(b'IDAT',zlib.compress(b'\x00'+b''.join(colors))) + chunk(b'IEND',b''))


class Mesh:
    def __init__(self):
        self.positions, self.normals, self.colors, self.joints, self.indices = [], [], [], [], []

    def surface(self, bone, color, vertices, faces):
        normals = [[0., 0., 0.] for _ in vertices]
        offset = len(self.positions)
        for a, b, c in faces:
            normal = cross(sub(vertices[b], vertices[a]), sub(vertices[c], vertices[a]))
            if dot(normal, normal) < 1e-22:
                continue
            for i in (a, b, c):
                for j in range(3):
                    normals[i][j] += normal[j]
            self.indices.extend((offset+a, offset+b, offset+c))
        self.positions.extend(vertices)
        self.normals.extend(unit(n) for n in normals)
        rgb = bytes.fromhex(color.lstrip('#'))
        self.colors.extend([rgb] * len(vertices))
        self.joints.extend([(BONE_ID[bone], 0, 0, 0)] * len(vertices))

    def loft(self, bone, color, rings, cap=True):
        n = len(rings[0])
        faces = []
        for i in range(len(rings)-1):
            for j in range(n):
                a, b = i*n+j, i*n+(j+1)%n
                faces.extend(((a, a+n, b+n), (a, b+n, b)))
        self.surface(bone, color, list(chain.from_iterable(rings)), faces)
        if cap:
            for ring in (rings[0], list(reversed(rings[-1]))):
                self.surface(bone, color, ring, [(0, j, j+1) for j in range(1,n-1)])

    def rings(self, bone, color, rows, sides=12):
        angles = [2*math.pi*i/sides for i in range(sides)]
        rings = [[(x+rx*math.cos(a), y, z+rz*math.sin(a)) for a in angles]
                 for y, x, z, rx, rz in sorted(rows, key=lambda row:row[0])]
        self.loft(bone, color, rings)

    def ell(self, bone, color, center, radii, segments=12, bands=8):
        x, y, z = center
        rx, ry, rz = radii
        angles = [-math.pi/2+i*math.pi/bands for i in range(1,bands)]
        rings = [[(x+rx*math.cos(a)*math.cos(2*math.pi*j/segments), y+ry*math.sin(a),
                   z+rz*math.cos(a)*math.sin(2*math.pi*j/segments)) for j in range(segments)] for a in angles]
        # Single vertices at the poles avoid a degenerate fan of coincident normals.
        vertices = [(x,y-ry,z), *chain.from_iterable(rings), (x,y+ry,z)]
        hi = len(vertices)-1
        faces = []
        for j in range(segments):
            k = (j+1)%segments
            faces.extend(((0, 1+j, 1+k), (hi, hi-segments+k, hi-segments+j)))
            for i in range(len(rings)-1):
                a,b = 1+i*segments+j,1+i*segments+k
                faces.extend(((a,a+segments,b+segments),(a,b+segments,b)))
        self.surface(bone,color,vertices,faces)

    def poly(self, bone, color, points):
        points = list(points)
        normal = cross(sub(points[1],points[0]),sub(points[2],points[0]))
        # Appliqués are usually on the front or the back of an actor.
        if abs(normal[2]) >= max(abs(normal[0]),abs(normal[1])) and normal[2]*sum(p[2] for p in points) < 0:
            points.reverse()
        self.surface(bone,color,points,[(0,j,j+1) for j in range(1,len(points)-1)])

    def box(self, bone, color, center, size):
        p = [tuple(center[j]+size[j]/2*(1 if i & (1<<j) else -1) for j in range(3)) for i in range(8)]
        for face in [(0,4,6,2),(1,3,7,5),(0,1,5,4),(2,6,7,3),(0,2,3,1),(4,5,7,6)]:
            self.surface(bone,color,[p[i] for i in face],[(0,1,2),(0,2,3)])

    def path(self, bone, color, points, radii, sides):
        rings = []
        ref = (1,0,0)
        for i, point in enumerate(points):
            axis = unit(sub(points[min(i+1,len(points)-1)], points[max(0,i-1)]))
            if abs(dot(axis,ref)) > .98:
                ref = (0,0,1) if abs(axis[2]) < .9 else (0,1,0)
            u = unit(tuple(ref[j]-dot(ref,axis)*axis[j] for j in range(3)))
            v = cross(u,axis)
            ref = u
            r = radii[i]
            rx,rz = (r,r) if isinstance(r,(int,float)) else r
            ring = []
            for k in range(sides):
                a = 2*math.pi*k/sides
                ring.append(tuple(point[j]+rx*math.cos(a)*u[j]+rz*math.sin(a)*v[j] for j in range(3)))
            rings.append(ring)
        self.loft(bone,color,rings)

    def tube(self, bone, color, points, radius, sides=8):
        self.path(bone,color,points,[radius]*len(points),sides)

    def limb(self, bone, color, start, end, r0, r1, sides=12):
        self.path(bone,color,[start,end],[r0,r1],sides)


def quaternion(rotation):
    x,y,z = (math.radians(a)/2 for a in rotation)
    sx,sy,sz = math.sin(x),math.sin(y),math.sin(z)
    cx,cy,cz = math.cos(x),math.cos(y),math.cos(z)
    return (sx*cy*cz+cx*sy*sz, cx*sy*cz-sx*cy*sz, cx*cy*sz+sx*sy*cz, cx*cy*cz-sx*sy*sz)


class Glb:
    def __init__(self):
        self.binary = bytearray()
        self.views, self.accessors = [], []

    def attribute(self, rows, code, kind, target=None, normalized=False, bounds=False):
        types = {'f':5126, 'H':5123, 'I':5125, 'B':5121}
        self.binary.extend(b'\x00' * (-len(self.binary)%4))
        offset = len(self.binary)
        pack = struct.Struct('<'+str(len(rows[0]))+code).pack
        for row in rows:
            self.binary.extend(pack(*row))
        view = {'buffer':0, 'byteOffset':offset, 'byteLength':len(self.binary)-offset}
        if target:
            view['target'] = target
        item = {'bufferView':len(self.views),'componentType':types[code],'count':len(rows),'type':kind}
        if normalized:
            item['normalized'] = True
        if bounds:
            item.update(min=list(map(min,zip(*rows))),max=list(map(max,zip(*rows))))
        self.views.append(view)
        self.accessors.append(item)
        return len(self.accessors)-1

    def actor(self, name, mesh, clips):
        attr = self.attribute
        inv = []
        nodes = []
        for bone,(parent,p) in BONES.items():
            local = sub(p, BONES[parent][1]) if parent else p
            nodes.append({'name':bone,'translation':local})
            if parent:
                nodes[BONE_ID[parent]].setdefault('children',[]).append(BONE_ID[bone])
            inv.append((1,0,0,0, 0,1,0,0, 0,0,1,0, -p[0],-p[1],-p[2],1))
        skin = {'inverseBindMatrices':attr(inv,'f','MAT4'), 'skeleton':0,'joints':list(range(len(BONES)))}
        nodes.append({'name':name+'Mesh','mesh':0,'skin':0})
        palette = list(dict.fromkeys(mesh.colors))
        width = 1 << (len(palette)-1).bit_length()
        coords = {rgb:(round((i+.5)/width*65535),32768) for i,rgb in enumerate(palette)}
        image = palette_image(palette + [palette[-1]]*(width-len(palette)))
        self.binary.extend(b'\x00' * (-len(self.binary)%4))
        image_view = len(self.views)
        self.views.append({'buffer':0,'byteOffset':len(self.binary),'byteLength':len(image)})
        self.binary.extend(image)
        positions = attr(mesh.positions,'f','VEC3',34962,bounds=True)
        attrs = {'POSITION':positions,'NORMAL':attr(mesh.normals,'f','VEC3',34962),
                 'TEXCOORD_0':attr([coords[c] for c in mesh.colors],'H','VEC2',34962,True),
                 'JOINTS_0':attr(mesh.joints,'B','VEC4',34962),
                 'WEIGHTS_0':attr([(255,0,0,0)]*len(mesh.positions),'B','VEC4',34962,True)}
        idx = attr([(i,) for i in mesh.indices],'H' if max(mesh.indices)<65535 else 'I','SCALAR',34963)
        animations = []
        for clip,(duration,frames) in clips.items():
            assert frames[0][0] == 0 and abs(frames[-1][0]-duration)<1e-5, clip
            assert all(b[0] > a[0] for a,b in zip(frames,frames[1:])), clip
            times = attr([(f[0],) for f in frames],'f','SCALAR',bounds=True)
            samplers,channels = [],[]
            for i,path in [(1,'rotation'),(2,'translation')]:
                for bone in sorted(set.union(*(set(f[i]) for f in frames))):
                    keys = [frame[i].get(bone,(0,0,0)) for frame in frames]
                    if i==1:
                        keys = [quaternion(rot) for rot in keys]
                        for n in range(1,len(keys)):
                            if dot(keys[n-1],keys[n])<0:
                                keys[n]=tuple(-x for x in keys[n])
                    else:
                        rest = nodes[BONE_ID[bone]]['translation']
                        keys = [tuple(x+d for x,d in zip(rest,k)) for k in keys]
                    channels.append({'sampler':len(samplers),'target':{'node':BONE_ID[bone],'path':path}})
                    samplers.append({'input':times,'output':attr(keys,'f','VEC4' if i==1 else 'VEC3')})
            animations.append({'name':clip,'channels':channels,'samplers':samplers})
        doc = {'asset':{'version':'2.0','generator':'Pokoritel character workshop'},
               'scene':0,'scenes':[{'nodes':[0,len(BONES)]}],'nodes':nodes,'skins':[skin],
               'meshes':[{'primitives':[{'attributes':attrs,'indices':idx,'material':0}]}],
               'images':[{'bufferView':image_view,'mimeType':'image/png'}],
               'samplers':[{'magFilter':9728,'minFilter':9728,'wrapS':33071,'wrapT':33071}],
               'textures':[{'source':0,'sampler':0}],
               'materials':[{'name':'Costume','pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':0,'roughnessFactor':.8}}],
               'animations':animations,'buffers':[{'byteLength':len(self.binary)}],
               'bufferViews':self.views,'accessors':self.accessors}
        js = json.dumps(doc,separators=(',',':')).encode()
        js += b' ' * (-len(js)%4)
        self.binary.extend(b'\x00' * (-len(self.binary)%4))
        return (struct.pack('<4sII',b'glTF',2,28+len(js)+len(self.binary))+
                struct.pack('<I4s',len(js),b'JSON')+js+
                struct.pack('<I4s',len(self.binary),b'BIN\x00')+self.binary)


if __name__ == '__main__':
    import guru
    import officer
    from motion import clips
    output = Path(__file__).resolve().parents[2] / 'models'
    for name, sculpt in [('guru',guru),('officer',officer)]:
        mesh = Mesh()
        sculpt.build(mesh)
        data = Glb().actor(name,mesh,clips(name))
        (output / (name+'.glb')).write_bytes(data)
        print(f'{name}: {len(mesh.indices)//3:,} triangles, {len(data):,} bytes')

