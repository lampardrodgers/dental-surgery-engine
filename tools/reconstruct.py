"""Build the educational volume and four GLB solids from Haponava (2026).
Source, assumptions and limitations in ATTRIBUTION.md. Coordinates in estimated mm.
"""
from pathlib import Path
import gzip
import hashlib
import subprocess
import urllib.request

import numpy as np
from scipy import ndimage as ndi
import trimesh
import pymeshlab as ml
from skimage.measure import marching_cubes

WORK = Path('.work')
OUTPUT = Path('public/models')
SOURCE = 'https://datashare.ed.ac.uk/server/api/core/bitstreams/4a37fb93-a342-422d-be1c-a9043f7e84a3/content'
STEP = 0.05
WORK.mkdir(exist_ok=True)
OUTPUT.mkdir(parents=True, exist_ok=True)


def scan():
    movie = WORK / 'Full_Tooth_Micro-CT_Scans_Video.mp4'
    if not movie.exists():
        urllib.request.urlretrieve(SOURCE, movie)
    assert hashlib.md5(movie.read_bytes()).hexdigest() == '266cc1b80b5cb9d94be959767acf11cf'
    raw = WORK / 'frames.gray'
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', movie, '-an',
                    '-vf','setpts=N/(45*TB)', '-pix_fmt', 'gray', '-fps_mode',
                    'passthrough', '-f', 'rawvideo', raw], check=True)
    frames = np.memmap(raw, 'uint8', 'r').reshape(665, 1024, 1024)
    # Average 2x2x2 samples, keeping a collar of air around the specimen.
    crop = frames[:664, 224:824, 288:808]
    return crop.reshape(332,2,300,2,260,2).mean((1,3,5),dtype='f')


def largest(mask, min_size=0):
    labels, n = ndi.label(mask, structure=np.ones((3,)*3))
    counts = np.bincount(labels.ravel())
    counts[0] = 0
    return (counts >= (min_size or counts.max()))[labels]


def signed(mask, sigma):
    # Negative inside. Sub-voxel smoothing reduces H.264 blocks and slice steps.
    outer = ndi.distance_transform_edt(~mask).astype('f')
    inner = ndi.distance_transform_edt(mask).astype('f')
    return ndi.gaussian_filter(outer-inner, sigma)


def reconstruct(v):
    mineral = largest(ndi.gaussian_filter(v, .62)>82)
    # Close cracks in the archaeological sample. Fill enclosed spaces in each
    # axial section before recovering the low attenuation lumen independently.
    solid = np.stack([ndi.binary_fill_holes(ndi.binary_closing(m,iterations=3)) for m in mineral])
    solid = largest(ndi.gaussian_filter(solid.astype('f'),1.1)>.46)
    cavity = solid & (v<95)
    cavity[:44] = False
    cavity[:130] = ndi.binary_opening(cavity[:130],iterations=2)
    cavity = largest(ndi.gaussian_filter(cavity.astype('f'),.58)>.45)
    enamel = largest(ndi.gaussian_filter(v,.75)>183)
    surface = signed(solid,1.25)
    cap = signed(enamel,1.15)
    cap -= np.clip(surface+3,0,3)*.68
    lumen = signed(cavity,.84)
    # Extend the segmented channels through the four open apical exits.
    z,y,x = np.ogrid[:332,:300,:260]
    for a,b,r in [((383,718,600),(351,718,605),6),
                  ((375,348,545),(345,348,553),6),
                  ((540,325,573),(509,324,579),5),
                  ((542,453,558),(522,467,568),4)]:
        p = np.array(a)
        d = np.subtract(b,a)
        q = (x*2+289-p[0], y*2+225-p[1], z*2+1-p[2])
        t = np.clip(sum(c*w for c,w in zip(q,d))/np.dot(d,d),0,1)
        tube = (np.sqrt(sum((c-w*t)**2 for c,w in zip(q,d)))-r)/2
        np.minimum(lumen,tube,out=lumen)
    # Discard isolated low-density islands without inventing connections.
    main = largest(lumen<0)
    lumen = signed(main,.72)
    # Thin derived cementum zone, excluded beneath the enamel.
    depth = np.clip((z-70)/235,0,1)
    cement = np.minimum(1.3+depth*2.0, np.maximum(0,cap*.65))
    cement *= np.clip((z-58)/8,0,1)
    return np.stack([surface, cap, lumen, cement],axis=-1)


def restored(field):
    """Illustrative reconstruction of missing crown relief, anchored at wear facets."""
    yy, xx = np.mgrid[:300,:260]
    u, w = (yy-149.5)*STEP, (129.5-xx)*STEP
    def bell(a,b,ra,rb):
        return np.exp(-((u-a)/ra)**2-((w-b)/rb)**2)
    # Broad cusps followed by finer ridges and shallow developmental grooves.
    bumps = [(-2.7,1.63,2.22,2.04,1.60),(-2.32,-3.02,2.5,1.85,1.72),
             (2.19,3.32,2.03,1.9,1.42),(2.38,-1.12,2.4,2.62,1.95)]
    relief = sum(h*bell(a,b,ra,rb) for a,b,ra,rb,h in bumps)
    curve = w-.4*u+.32+.27*np.sin(2.25*u)+.08*np.sin(5.1*u)
    relief += .34*bell(0,-.2,4.0,3.5)
    relief -= .40*np.exp(-(curve/.16)**2)*bell(0,0,3.1,4)
    relief -= .32*np.exp(-((u+.32+.18*w+.22*np.sin(w*2.1))/.14)**2)*bell(0,0,4,3.9)
    relief -= .20*bell(-.34,-.34,.34,.34)
    a = np.pad(field, ((52,0),(0,0),(0,0),(0,0)),mode='edge')
    s,e,p,c = np.moveaxis(a,-1,0)
    original = field[...,0]
    mask = ndi.gaussian_filter((original[:45].min(0)<-4).astype('f'),6)
    lift = np.maximum(.14,relief)*mask/STEP
    old = s[:114].copy()
    for k in range(114):
        src = k-52+lift*np.clip((114-k)/27,0,1)
        shifted = ndi.map_coordinates(original,[np.maximum(src,0),yy,xx],order=1)
        s[k] = shifted+np.maximum(-src,0)
        if k<100:
            e[k] = np.minimum(e[k],np.maximum(s[k]-1.8,-old[k]-1.1))
    s[:114] = signed(s[:114]<0,1.15)
    e[:114] = signed(e[:114]<0,1.05)
    return a


def export(field, name_prefix, offset):
    packed = np.clip(np.rint(field[:114 if offset else None]*8)+128,0,255).astype('u1')
    with open(OUTPUT/(name_prefix+'.bin.gz'),'wb') as f:
        f.write(gzip.compress(packed.tobytes(),compresslevel=6,mtime=0))
    surface,cap,lumen,cement = np.moveaxis(field,-1,0)
    shell = np.maximum(surface,-lumen)
    scene = trimesh.Scene()
    for name,data,color,budget in [
        ('Enamel',np.maximum(shell,cap),'fff5dc',120000),
        ('Dentin',np.maximum(np.maximum(surface+cement,-lumen),-cap),'e7b574',220000),
        ('Cementum',np.maximum(np.maximum(shell,-cap),-surface-cement),'cfac82',150000),
        ('PulpSpace',np.maximum(lumen,surface),'cf4146',80000)
    ]:
        v,f,_,_ = marching_cubes(data,-.015,allow_degenerate=False)
        # [slice,row,column] to right-handed [row, -slice, -column]
        v = (v[:,[1,0,2]]-[149.5,165.5+offset,129.5])*[STEP,-STEP,-STEP]
        mesh = trimesh.Trimesh(v,f,process=False)
        if mesh.volume < 0: mesh.invert()
        assert mesh.is_watertight, name
        ms = ml.MeshSet()
        ms.add_mesh(ml.Mesh(mesh.vertices, mesh.faces))
        ms.meshing_remove_connected_component_by_face_number(mincomponentsize=600)
        ms.meshing_decimation_quadric_edge_collapse(targetfacenum=budget,
            preservetopology=True, preservenormal=True, qualitythr=.4, autoclean=False)
        ms.meshing_remove_unreferenced_vertices()
        result = ms.current_mesh()
        mesh = trimesh.Trimesh(result.vertex_matrix(),result.face_matrix(),process=False)
        mesh.visual = trimesh.visual.TextureVisuals(material=trimesh.visual.material.PBRMaterial(
            name=name,baseColorFactor=list(bytes.fromhex(color))+[255],metallicFactor=0,roughnessFactor=.34))
        print(name,len(mesh.faces),mesh.is_watertight,mesh.volume,mesh.bounds,flush=True)
        assert mesh.is_volume, name
        scene.add_geometry(mesh,node_name=name,geom_name=name)
    scene.export(str(OUTPUT/(name_prefix+'.glb')),include_normals=True)


if __name__ == '__main__':
    fields = reconstruct(scan())
    np.save(WORK/'fields.npy',fields)
    export(fields,'scan',0)
    export(restored(fields),'molar',52)
