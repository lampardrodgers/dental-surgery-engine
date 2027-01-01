"""Build the educational volume and four GLB solids from Haponava (2026).
Source, assumptions and limitations in ATTRIBUTION.md. Coordinates in estimated mm.
"""

import gzip
import hashlib
import subprocess
import urllib.request
from pathlib import Path

import numpy as np
import pymeshlab as ml
import trimesh
from scipy import ndimage as ndi
from skimage.measure import marching_cubes

WORK = Path(".work")
OUTPUT = Path("public/models")
SOURCE = "https://datashare.ed.ac.uk/server/api/core/bitstreams/4a37fb93-a342-422d-be1c-a9043f7e84a3/content"
STEP = 0.05
WORK.mkdir(exist_ok=True)
OUTPUT.mkdir(parents=True, exist_ok=True)


def scan():
    movie = WORK / "Full_Tooth_Micro-CT_Scans_Video.mp4"
    if not movie.exists():
        urllib.request.urlretrieve(SOURCE, movie)
    assert (
        hashlib.md5(movie.read_bytes()).hexdigest()
        == "266cc1b80b5cb9d94be959767acf11cf"
    )
    raw = WORK / "frames.gray"
    subprocess.run(
        [
            "ffmpeg",
            "-loglevel",
            "error",
            "-y",
            "-i",
            movie,
            "-an",
            "-vf",
            "setpts=N/(45*TB)",
            "-pix_fmt",
            "gray",
            "-fps_mode",
            "passthrough",
            "-f",
            "rawvideo",
            raw,
        ],
        check=True,
    )
    frames = np.memmap(raw, "uint8", "r").reshape(665, 1024, 1024)
    # Average 2x2x2 samples, keeping a collar of air around the specimen.
    crop = frames[:664, 224:824, 288:808]
    return crop.reshape(332, 2, 300, 2, 260, 2).mean((1, 3, 5), dtype="f")


def largest(mask, min_size=0):
    labels, n = ndi.label(mask, structure=np.ones((3,) * 3))
    counts = np.bincount(labels.ravel())
    counts[0] = 0
    return (counts >= (min_size or counts.max()))[labels]


def signed(mask, sigma):
    # Negative inside. Sub-voxel smoothing reduces H.264 blocks and slice steps.
    outer = ndi.distance_transform_edt(~mask).astype("f")
    inner = ndi.distance_transform_edt(mask).astype("f")
    return ndi.gaussian_filter(outer - inner, sigma)


def reconstruct(v):
    mineral = largest(ndi.gaussian_filter(v, 0.62) > 82)
    # Close cracks in the archaeological sample. Fill enclosed spaces in each
    # axial section before recovering the low attenuation lumen independently.
    solid = np.stack(
        [ndi.binary_fill_holes(ndi.binary_closing(m, iterations=3)) for m in mineral]
    )
    solid = largest(ndi.gaussian_filter(solid.astype("f"), 1.1) > 0.46)
    cavity = solid & (v < 95)
    cavity[:44] = False
    cavity[:130] = ndi.binary_opening(cavity[:130], iterations=2)
    cavity = largest(ndi.gaussian_filter(cavity.astype("f"), 0.58) > 0.45)
    enamel = largest(ndi.gaussian_filter(v, 0.75) > 183)
    surface = signed(solid, 1.25)
    cap = signed(enamel, 1.15)
    cap -= np.clip(surface + 3, 0, 3) * 0.68
    lumen = signed(cavity, 0.84)
    # Extend the segmented channels through the four open apical exits.
    z, y, x = np.ogrid[:332, :300, :260]
    for a, b, r in [
        ((383, 718, 600), (351, 718, 605), 6),
        ((375, 348, 545), (345, 348, 553), 6),
        ((540, 325, 573), (509, 324, 579), 5),
        ((542, 453, 558), (522, 467, 568), 4),
    ]:
        p = np.array(a)
        d = np.subtract(b, a)
        q = (x * 2 + 289 - p[0], y * 2 + 225 - p[1], z * 2 + 1 - p[2])
        t = np.clip(sum(c * w for c, w in zip(q, d)) / np.dot(d, d), 0, 1)
        tube = (np.sqrt(sum((c - w * t) ** 2 for c, w in zip(q, d))) - r) / 2
        np.minimum(lumen, tube, out=lumen)
    # Discard isolated low-density islands without inventing connections.
    main = largest(lumen < 0)
    lumen = signed(main, 0.72)
    # Thin derived cementum zone, excluded beneath the enamel.
    depth = np.clip((z - 70) / 235, 0, 1)
    cement = np.minimum(1.3 + depth * 2.0, np.maximum(0, cap * 0.65))
    cement *= np.clip((z - 58) / 8, 0, 1)
    return np.stack([surface, cap, lumen, cement], axis=-1)


def export(field, name_prefix, offset):

    packed = np.clip(np.rint(field * 8) + 128, 0, 255).astype("u1")
    if name_prefix != "cutaway":
        with open(OUTPUT / (name_prefix + ".bin.gz"), "wb") as f:
            f.write(gzip.compress(packed.tobytes(), compresslevel=6, mtime=0))
    surface, cap, lumen, cement = np.moveaxis(field, -1, 0)
    shell = np.maximum(surface, -lumen)
    scene = trimesh.Scene()
    for name, data, color, budget in [
        ("Enamel", np.maximum(shell, cap), "fff5dc", 120000),
        (
            "Dentin",
            np.maximum(np.maximum(surface + cement, -lumen), -cap),
            "e7b574",
            220000,
        ),
        (
            "Cementum",
            np.maximum(np.maximum(shell, -cap), -surface - cement),
            "cfac82",
            150000,
        ),
        ("PulpSpace", np.maximum(lumen, surface), "cf4146", 80000),
    ]:
        if name_prefix == "cutaway" and name != "PulpSpace":
            k, j, i = np.ogrid[:384, :300, :260]
            y, x, z = (217.5 - k) * STEP, (j - 149.5) * STEP, (129.5 - i) * STEP
            w = np.clip((1 - x) / 3, 0, 1)
            d = (
                w
                * w
                * (3 - 2 * w)
                * (1.28 - 0.72 * np.clip((2.35 - y) / 9.9, 0, 1) ** 2)
            )
            face = d - 0.14 + 0.17 * (y - 5 + np.sqrt((y - 5) ** 2 + 1.55))
            data = np.maximum(data, (z - face) / STEP)
        v, f, _, _ = marching_cubes(data, -0.015, allow_degenerate=False)
        # [slice,row,column] to right-handed [row, -slice, -column]
        v = (v[:, [1, 0, 2]] - [149.5, 165.5 + offset, 129.5]) * [STEP, -STEP, -STEP]
        mesh = trimesh.Trimesh(v, f, process=False)
        if mesh.volume < 0:
            mesh.invert()
        assert mesh.is_watertight, name
        ms = ml.MeshSet()
        ms.add_mesh(ml.Mesh(mesh.vertices, mesh.faces))
        ms.meshing_remove_connected_component_by_face_number(mincomponentsize=600)
        ms.meshing_decimation_quadric_edge_collapse(
            targetfacenum=budget,
            preservetopology=True,
            preservenormal=True,
            qualitythr=0.4,
            autoclean=False,
        )
        ms.meshing_remove_unreferenced_vertices()
        result = ms.current_mesh()
        mesh = trimesh.Trimesh(
            result.vertex_matrix(), result.face_matrix(), process=False
        )
        if name_prefix == "scan":
            # A small disconnected shell can survive the pre-collapse face
            # count filter. Keep the principal measured solid after collapse.
            shells = mesh.split(only_watertight=False, repair=False)
            mesh = max(shells, key=lambda part: abs(part.volume))
            assert mesh.is_volume, name
        mesh.visual = trimesh.visual.TextureVisuals(
            material=trimesh.visual.material.PBRMaterial(
                name=name,
                baseColorFactor=list(bytes.fromhex(color)) + [255],
                metallicFactor=0,
                roughnessFactor=0.34,
            )
        )
        print(
            name,
            len(mesh.faces),
            mesh.is_watertight,
            mesh.volume,
            mesh.bounds,
            flush=True,
        )
        assert mesh.is_volume, name
        scene.add_geometry(mesh, node_name=name, geom_name=name)
    add_color(scene, name_prefix, field)
    if name_prefix == "cutaway":
        polish_cut(scene)
    if name_prefix == "pearl":
        from pearl import decoration

        decoration(scene, surface)
    scene.export(str(OUTPUT / (name_prefix + ".glb")), include_normals=True)


def polish_cut(scene):
    """Use the analytic section normal on flat spans of the decimated cut.
    Avoid stretching rim normals across large coplanar triangles."""
    for name in ["Enamel", "Dentin", "Cementum"]:
        m = scene.geometry[name]
        x, y, z = m.vertices.T
        t = np.clip((1 - x) / 3, 0, 1)
        w = t * t * (3 - 2 * t)
        h = np.clip((2.35 - y) / 9.9, 0, 1)
        a = 1.28 - 0.72 * h * h
        surface = w * a - 0.14 + 0.17 * (y - 5 + np.sqrt((y - 5) ** 2 + 1.55))
        dx = -2 * t * (1 - t) * a
        dy = w * 1.44 * h / 9.9 + 0.17 * (1 + (y - 5) / np.sqrt((y - 5) ** 2 + 1.55))
        v = np.column_stack((-dx, -dy, np.ones_like(z)))
        norms = m.vertex_normals.copy()
        selected = np.abs(z - surface) < 0.025
        norms[selected] = trimesh.unitize(v[selected])
        m.vertex_normals = norms


def add_color(scene, name_prefix, field):
    from bundles import Space, add_meshes, align_surface, design, fit, scan_trees
    from dentition import centerlines, horn_list

    space = Space(field)
    trees = (
        scan_trees(space)
        if name_prefix == "scan"
        else design(37, centerlines(37), horn_list(37))
    )
    fit(trees, space)
    if name_prefix == "scan":
        align_surface(trees, scene.geometry["PulpSpace"])
    add_meshes(scene, trees, space, 12)
    palette = dict(
        Enamel="f7fbff",
        Dentin="ffca83",
        Cementum="fff0d7",
        PulpSpace="ed5361",
        Artery="ff3328",
        Vein="287ad8",
        Nerve="ffcf39",
    )
    for name, m in scene.geometry.items():
        # glTF baseColorFactor stores linear RGB, unlike CSS hex.
        rgb = np.array(list(bytes.fromhex(palette[name]))) / 255
        linear = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
        trans = name == "PulpSpace" and name_prefix == "cutaway"
        rgba = np.r_[linear, 0.57 if trans else 1.0]
        mat = trimesh.visual.material.PBRMaterial(
            name=name,
            baseColorFactor=rgba,
            alphaMode="BLEND" if trans else "OPAQUE",
            metallicFactor=0,
            roughnessFactor=0.32,
        )
        m.visual = trimesh.visual.TextureVisuals(material=mat)
        assert m.is_volume, name


if __name__ == "__main__":
    fields = reconstruct(scan())
    np.save(WORK / "fields.npy", fields)
    export(fields, "scan", 0)
    from pearl import generate

    crown = generate()
    export(crown, "pearl", 52)
    export(crown, "cutaway", 52)
