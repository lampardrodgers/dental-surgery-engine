"""Generate a stylized permanent dentition in FDI notation.

Crown-up local coordinates: +Z facial, -X mesial, +Y occlusal. Paired
contralateral teeth share a mirrored design. These are illustrated variants,
not population averages or measured patient scans. All geometry, including
the canals and paths, is generated in the same coordinate system.
"""

import argparse
import gzip
import json
from pathlib import Path

import numpy as np
import trimesh
from bundles import NAMES, Space, add_meshes, design, fit
from pearl import canal_z, center, cervical_layers, decoration, ell, union
from skimage.measure import marching_cubes

OUT = Path("public/models")
GLB = OUT / "teeth"
CACHE = Path(".work/dentition")


# x and z radii; root: origin x,z, apical x,z, tip y, neck radii,
# curvature in x,z, and optional canal offsets within a broad root.
# Cusp controls are (mesiodistal, buccolingual, elevation, radius).
def root(x, z, ax, az, tip, rx, rz, bx=0, bz=0, canals=(0,)):
    return (x, z, ax, az, tip, rx, rz, bx, bz, canals)


def single(x, z, tip, rx, rz, bend=0):
    return [root(0, 0, x, z, tip, rx, rz, bend, 0.15)]


# Relative tooth widths in the arch are separate from the magnified solo view.
teeth = {
    11: (4.65, 3.51, 8.6, single(0.65, -0.18, -6.99, 3.29, 2.88, -0.21), []),
    12: (3.91, 3.35, 6.7, single(1.45, -0.41, -7.33, 2.79, 2.79, -0.44), []),
    13: (4.02, 3.96, 7.6, single(0.94, -0.37, -7.91, 3.13, 3.44, -0.49), []),
    14: (
        4.38,
        4.97,
        7.2,
        [
            root(-0.12, 1.53, 0.47, 2.92, -7.33, 2.28, 2.26, -0.39, 0.29),
            root(0.15, -1.39, 0.83, -2.66, -6.75, 2.22, 2.31, 0.18, -0.22),
        ],
        [(-0.24, 2.33, 9.55, 3.18), (0.21, -2.17, 8.85, 3.09)],
    ),
    15: (
        4.29,
        4.86,
        6.9,
        single(1.24, -0.4, -7.21, 2.95, 3.61, -0.32),
        [(-0.13, 2.34, 9.03, 3.05), (0.12, -2.14, 8.92, 3.06)],
    ),
    16: (
        5.57,
        6.16,
        10.4,
        [
            root(
                -2.16, 1.54, -1.69, 2.61, -7.46, 2.34, 2.63, -0.96, 0.36, (0.81, -0.81)
            ),
            root(2.10, 1.86, 3.28, 2.72, -6.86, 2.34, 2.27, 0.34, 0.31),
            root(-0.09, -2.28, 0.38, -3.67, -7.81, 2.97, 2.42, 0.18, -0.39),
        ],
        [
            (-2.34, 2.54, 9.12, 3.36),
            (2.21, 2.29, 8.93, 3.24),
            (-2.04, -2.38, 9.39, 3.77),
            (2.38, -2.34, 8.55, 2.94),
        ],
    ),
    17: (
        5.13,
        6.02,
        9.8,
        [
            root(-1.96, 1.55, -1.42, 2.21, -7.33, 2.39, 2.4, -0.88, 0.26),
            root(2.01, 1.58, 3.07, 2.28, -6.65, 2.38, 2.28, 0.17, 0.15),
            root(-0.03, -2.12, 1.17, -3.06, -7.62, 2.98, 2.43, -0.17, -0.37),
        ],
        [
            (-2.04, 2.44, 9.24, 3.32),
            (2.08, 2.28, 8.88, 3.10),
            (-1.86, -2.39, 9.31, 3.56),
            (2.16, -2.25, 8.35, 2.71),
        ],
    ),
    # Example of a compact third molar with confluent roots.
    18: (
        4.98,
        5.77,
        8.9,
        [
            root(-1.62, 1.25, -0.27, 1.43, -6.21, 2.67, 2.16, -0.61, 0.07),
            root(1.62, 1.26, 2.53, 1.37, -5.69, 2.5, 2.18, -0.33, 0.17),
            root(0, -1.61, 1.39, -1.27, -6.59, 2.81, 2.47, -0.54, -0.37),
        ],
        [
            (-2.02, 2.26, 9.07, 3.28),
            (2.08, 2.16, 8.68, 3.02),
            (-0.82, -2.04, 9.32, 3.71),
        ],
    ),
    31: (3.28, 3.25, 5.3, single(0.14, -0.14, -7.02, 2.25, 2.94, -0.07), []),
    32: (3.53, 3.42, 5.9, single(0.79, -0.04, -7.4, 2.48, 3.01, -0.29), []),
    33: (3.8, 3.75, 6.8, single(0.44, -0.38, -7.73, 2.81, 3.27, -0.28), []),
    34: (
        4.23,
        4.52,
        7.1,
        single(0.88, -0.22, -7.34, 3.13, 3.37, -0.24),
        [(-0.19, 1.92, 9.58, 3.2), (0.33, -2.11, 7.33, 2.51)],
    ),
    35: (
        4.54,
        4.73,
        7.4,
        single(0.64, -0.31, -7.21, 3.17, 3.51, -0.27),
        [(0, 2.05, 9.21, 3.45), (-1.84, -1.78, 8.78, 2.71), (1.83, -2.09, 8.38, 2.43)],
    ),
    36: (
        6.94,
        5.48,
        11.2,
        [
            root(-2.56, 0, -2.01, 0.1, -7.65, 2.6, 3.85, -1.12, 0.17, (1.23, -1.23)),
            root(2.56, 0.06, 4.3, -0.27, -7.21, 2.59, 3.41, 0.1, -0.1),
        ],
        [
            (-3.58, 2.02, 9.04, 3.15),
            (0.37, 2.58, 8.96, 2.93),
            (4.33, 1.37, 8.27, 2.51),
            (-2.49, -2.17, 9.48, 3.52),
            (2.37, -2.22, 9.22, 3.27),
        ],
    ),
    37: (
        7.07,
        5.71,
        10.6,
        [],
        [
            (-2.5, 1.77, 9.3, 3),
            (2.5, 1.77, 9.2, 3),
            (-2.5, -1.77, 9.4, 3),
            (2.5, -1.77, 9.31, 3),
        ],
    ),
    38: (
        6.11,
        5.25,
        9.6,
        [
            root(-2.02, 0, -0.84, 0.1, -6.27, 2.76, 3.4, -0.62, 0.08, (1.09, -1.09)),
            root(2.16, 0.16, 3.99, -0.24, -5.87, 2.53, 3.3, -0.47, -0.3),
        ],
        [
            (-2.88, 1.87, 9.07, 3.14),
            (2.39, 2.07, 8.79, 3.17),
            (-2.17, -2, 9.2, 3.28),
            (2.39, -1.84, 8.65, 3.03),
        ],
    ),
}


def sat(t):
    return np.clip(t, 0, 1)


def axis(r, y):
    x, z, ax, az, tip, rx, rz, bx, bz, _ = r
    t = sat((2.35 - y) / (2.35 - tip))
    bow = np.sin(t * np.pi)
    return x + (ax - x) * t + bx * bow, z + (az - z) * t + bz * bow, t


def canal(r, offset, y):
    x, z, t = axis(r, y)
    return x, z + offset * (1 - 0.54 * t * t)


def anterior(code, x, y, z, a, b):
    canine = code % 10 == 3
    lateral = code % 10 == 2
    # Broad labial surface leading to a flattened incisal edge. The opposite
    # side carries a cingulum, marginal ridges and a shallow lingual fossa.
    v = sat((y - 1.28) / 7.75)
    taper = 0.753 + 0.26 * np.sin(np.pi * 0.72 * v)
    ridge = 0.21 * np.exp(-(((x - 0.08) / 1.15) ** 2))
    face = 0.31 * v + (ridge if canine else 0)
    labial = sat((z + 0.17) / 1.29)
    hollow = np.exp(-((x / (a * 0.62)) ** 2 + ((y - 6.17) / 2.16) ** 2))
    posterior = (
        0.46 * hollow
        + (0.58 if code < 20 else 0.33) * np.exp(-(((y - 3.36) / 1.31) ** 2)) * -1
    )
    zc = z - face - (1 - labial) * posterior
    side = 1 - (0.74 if not canine else 0.5) * v**2.22
    # Distal incisal corner is softer on a lateral incisor.
    distal = sat(x / a)
    tilt = (0.56 if lateral else 0.29) * distal**2
    if canine:
        peak = (
            9.79
            - 2.71 * ((np.sqrt((x + 0.39) ** 2 + 0.68) - 0.825) / (a + 0.13)) ** 1.32
            - 0.09 * x
        )
    else:
        peak = (
            (9.48 if code == 11 else 9.24)
            - 0.1 * (x / a) ** 2
            - tilt
            + 0.061 * np.cos(2.14 * x)
            - 0.041 * x
        )
    # Smooth intersection of the blade with a curved cutting edge.
    flank = ell(
        x + 0.06 * (y - 4.6),
        np.minimum(0, y - 2.3),
        zc,
        a * taper,
        2.74,
        b * side,
        2.32 if canine else 2.56,
    )
    limit = y - peak + 0.147 * (z - 0.65) ** 2
    return -union(-flank, -limit, 1.61 if canine else 1.21)


def posterior(code, x, y, z, a, b, cusps):
    # The contour, cusp count, relative height and position are all tooth-specific.
    mo = code % 10 >= 6
    y0 = 4.72 if code != 34 else 4.31
    shoulder = 0.946 + 0.058 * sat((y - 2.15) / 2.7)
    if code in (16, 17, 18):
        # Round the distolingual corner progressively towards the third
        # molar. Only shear the outline, never the shared cusp landmarks.
        shoulder = shoulder - {16: 0.11, 17: 0.22, 18: 0.37}[code] * sat(x / a) * sat(
            -z / b
        )
        edge = x + 0.142 * z
    else:
        edge = x
    outer = ell(edge, y - y0, z, a * shoulder, 4.49, b, 2.49 if mo else 2.22)
    if code == 34:
        outer = ell(
            x, y - y0 + np.minimum(0.0, -z) * -0.14, z, a * shoulder, 4.67, b, 2.21
        )
    ceiling = 7.38 if mo else (6.52 if code == 34 else 7.18)
    lid = ceiling - 0.018 * x * x - 0.022 * z * z
    for cx, cz, h, w in cusps:
        r2 = ((x - cx) * (0.95 if mo else 0.81)) ** 2 + (z - cz) ** 2
        dome = h - (0.208 if mo else 0.258) * r2 * (3.27 / w) ** 2
        lid = -union(-lid, -dome, 0.84)
    # Pit/fissure patterns are shallow and round, preserving a friendly crown.
    if code in (16, 17, 18):
        # Oblique ridge from the mesiolingual to the distobuccal cusp.
        # Two shallow fossae flank it. The three-cusp design has no
        # distolingual cusp and therefore no fourth groove.
        ax, az = cusps[2][:2]
        bx, bz = cusps[1][:2]
        dx, dz = bx - ax, bz - az
        length = np.hypot(dx, dz)
        cross = ((x - ax) * dz - (z - az) * dx) / length
        u = ((x - ax) * dx + (z - az) * dz) / length**2
        band = np.exp(-((cross / 0.88) ** 2) - ((u - 0.48) / 0.45) ** 4)
        lid += 0.62 * band
        core = np.exp(-(((z - 0.17 + 0.16 * x) / 0.25) ** 2)) * sat((-x + 0.15) / 0.83)
        buccal = np.exp(-(((x + 0.48 - 0.16 * z) / 0.27) ** 2)) * sat((z - 0.07) / 0.8)
        fissure = core + buccal
        if code != 18:
            distal = (
                np.exp(-(((cross - 1.42) / 0.26) ** 2))
                * sat((u - 0.08) * 7)
                * sat((0.94 - u) * 5)
            )
            lingual = np.exp(-(((x - 0.67 + 0.11 * z) / 0.26) ** 2)) * sat(
                (-z - 1.17) * 1.4
            )
            fissure += distal + lingual
    elif code == 35:
        # The two arms surround the buccal cusp. The stem separates the
        # two smaller lingual cusps, meeting the arms at the central pit.
        arm = 0.31 * np.sqrt(x * x + 0.06) - 0.37
        fissure = np.exp(-(((z - arm) / 0.25) ** 2))
        fissure += np.exp(-(((x + 0.11 * z) / 0.255) ** 2)) * sat((-z - 0.17) * 2.4)
    else:
        fissure = np.exp(-(((z - 0.19 * np.sin(x * 1.65)) / 0.238) ** 2))
        if mo:
            fissure += 0.69 * np.exp(-(((x - 0.15 * np.sin(z * 1.32)) / 0.27) ** 2))
    lid = lid - 0.215 * fissure * np.exp(-0.041 * (x * x + z * z))
    # Bias toward the cusps while retaining the rounded outer shoulder.
    outer = outer - 0.634 * sat((y - 5) / 3.46)
    crown = -union(-outer, lid - y, 1.35)
    return crown


def horn_list(code):
    a, b, _, _, cusps = teeth[code]
    if cusps:
        return [(x * 0.79, z * 0.75, 3.11 + (h - 7.2) * 0.97) for x, z, h, _ in cusps]
    if code % 10 == 3:
        return [(-0.21, 0.29, 6.19)]
    # Two rounded lateral peaks on a continuous incisal fan.
    return [(a * i * 0.359, 0.24, 5.84 - i * 0.105) for i in (-1, 1)]


def fields(code, x, y, z):
    a, b, _, roots, cusps = teeth[code]
    front = not cusps
    mo = code % 10 >= 6
    if front:
        s = anterior(code, x, y, z, a, b)
    else:
        s = posterior(code, x, y, z, a, b, cusps)
    neck = ell(x, y - 1.96, z, a * (0.796 if mo else 0.76), 3.12, b * 0.826, 2.31)
    s = union(s, neck, 0.93)
    chamber_width = a * (0.492 if mo else (0.42 if front and code % 10 != 3 else 0.322))
    chamber_depth = b * (0.458 if mo else 0.485 if not front else 0.305)
    p = ell(
        x,
        y - (2.77 if front else 2.52),
        z,
        chamber_width,
        2.32 if front else 1.59,
        chamber_depth,
        2.43,
    )
    if code % 10 in (1, 2):
        fan = ell(x, y - 4.29, z - 0.18, a * 0.456, 1.24, 0.74, 2.69)
        p = union(p, fan, 0.71)
    for hx, hz, h in horn_list(code):
        start = 3.14 if front else 2.74
        u = sat((y - start) / (h - start))
        w = a * 0.155 if front and code % 10 < 3 else 0.865
        d = 0.63 if front else 0.86
        horn = ell(
            x - hx * (0.61 + 0.39 * u),
            y - (start + h) * 0.5,
            z - hz * (0.66 + 0.34 * u),
            w,
            (h - start) * 0.5,
            d,
        )
        p = union(p, horn, 0.59)
    for r in roots:
        _, _, _, _, tip, rx, rz, _, _, offsets = r
        u, v, t = axis(r, y)
        # Continuous flanks with rounded apices and small through-openings.
        end = 1.28 if mo else 1.12
        tip_size = 0.58 if mo else 0.39
        width = rx * (1 - (1 - tip_size) * t**1.14)
        depth = rz * (1 - (1 - tip_size) * t**1.09)
        dy = np.minimum(y - tip - end, 0) + np.maximum(y - 1.55, 0)
        surface = ell(x - u, dy, z - v, width, end, depth, 2.13)
        s = union(s, surface, 1.03 if mo else 0.92)
        for o in offsets:
            cx, cz = canal(r, o, y)
            radius = (
                0.233 + (0.437 if o else (0.634 if not mo else 0.556)) * (1 - t) ** 1.47
            )
            tube = (
                np.sqrt(
                    (x - cx) ** 2
                    + ((z - cz) * (0.77 if not o else 1)) ** 2
                    + np.maximum(y - 2.69, 0) ** 2
                )
                - radius
            )
            p = union(p, tube, 0.66)
    p = np.maximum(p, s - 0.04 + np.clip(y + 6, 0, 1) * 0.03)
    curvature = (1.9 if code % 10 < 3 else 1.49) if front else (0.72 if mo else 1.04)
    e, cement = cervical_layers(
        s, x, y, z, a, b, curvature, 0.168 if front else 0.227, 1.62
    )
    return np.stack([s, e, p, np.broadcast_to(cement, s.shape)], axis=-1)


def make_field(code):
    data = np.empty((192, 150, 130, 4), dtype="f")
    for start in range(0, 192, 16):
        k, j, i = np.ogrid[start : start + 16, :150, :130]
        data[start : start + 16] = fields(
            code,
            (j.astype("f") - 74.5) * 0.1,
            (108.5 - k.astype("f")) * 0.1,
            (64.5 - i.astype("f")) * 0.1,
        )
    return data


def paint(mesh, name, color):
    assert mesh.is_volume, name
    mesh.visual = trimesh.visual.TextureVisuals(
        material=trimesh.visual.material.PBRMaterial(
            name=name,
            baseColorFactor=list(bytes.fromhex(color)) + [255],
            roughnessFactor=0.41,
            metallicFactor=0,
        )
    )


def centerlines(code):
    paths = []
    if code == 37:
        for sign, side in [(-1, 1), (-1, -1), (1, 0)]:
            # Stay inside the rounded apex even for the two off-axis canals.
            y = np.linspace(2.35, -7.14 + sign * 0.06, 37)
            x = center(y, sign)
            z = canal_z(y, side)
            paths.append(np.column_stack((x, y, z)))
    else:
        for r in teeth[code][3]:
            for offset in r[-1]:
                y = np.linspace(2.35, r[4] + 0.116, 37)
                x, z = canal(r, offset, y)
                paths.append(np.column_stack((x, y, z)))
    return paths


def neurovascular(code, data, scene):
    space = Space(data)
    trees = design(code, centerlines(code), horn_list(code))
    add_meshes(scene, fit(trees, space), space, 9)
    for name, color in zip(NAMES, ["ec2534", "237cfe", "ffcf31"]):
        paint(scene.geometry[name], name, color)


def as_mesh(field, budget, quality=True):
    v, f, _, _ = marching_cubes(field, -0.00141, allow_degenerate=False)
    scale = 19.2 / field.shape[0]
    v = (v[:, [1, 0, 2]] + 0.5) * [scale, -scale, -scale] + [-7.5, 10.9, 6.5]
    mesh = trimesh.Trimesh(v, f, process=False)
    if mesh.volume < 0:
        mesh.invert()
    if not quality:
        return mesh.simplify_quadric_decimation(face_count=budget)
    import pymeshlab as ml

    ms = ml.MeshSet()
    ms.add_mesh(ml.Mesh(mesh.vertices, mesh.faces))
    ms.meshing_remove_connected_component_by_face_number(mincomponentsize=180)
    ms.meshing_decimation_quadric_edge_collapse(
        targetfacenum=budget,
        preservetopology=True,
        preservenormal=True,
        qualitythr=0.4,
        autoclean=False,
    )
    ms.meshing_remove_unreferenced_vertices()
    result = ms.current_mesh()
    return trimesh.Trimesh(result.vertex_matrix(), result.face_matrix(), process=False)


def add_layers(data, scene):
    s, e, p, c = np.moveaxis(data, -1, 0)
    hard = np.maximum(s, -p)
    for name, field, budget, color in [
        ("Enamel", np.maximum(hard, e), 15600, "fff6e9"),
        ("Dentin", np.maximum.reduce([s + c, -e, -p]), 24300, "f3aa48"),
        ("Cementum", np.maximum.reduce([hard, -e, -s - c, 0.009 - c]), 17300, "f9d8a9"),
        ("PulpSpace", np.maximum(p, s), 11500, "e72849"),
    ]:
        mesh = as_mesh(field, budget)
        paint(mesh, name, color)
        scene.add_geometry(mesh, node_name=name, geom_name=name)


def pack_arch(code, s):
    mesh = as_mesh(s, 6900, False)
    pos = np.rint(mesh.vertices * 2048).astype("<i2")
    idx = mesh.faces.astype("<u2")
    header = np.asarray([code, len(pos), idx.size], dtype="<u2")
    (CACHE / f"{code}.arc").write_bytes(
        header.tobytes() + pos.tobytes() + idx.tobytes()
    )


def make(code, include_mesh):
    a, b, span, roots, cusps = teeth[code]
    scene = trimesh.Scene()
    scale = round(a / 7.03, 3)
    eye = 4.62 if cusps else 4.84
    if code == 37:
        # Keep the original full-resolution version for both second molars.
        s = np.frombuffer(
            gzip.decompress((OUT / "pearl.bin.gz").read_bytes()), dtype="u1"
        ).reshape(384, 300, 260, 4)[..., 0]
        s = (s.astype("f") - 128) * 0.00625
        if include_mesh:
            scene = trimesh.load_scene(OUT / "pearl.glb", process=False)
        scale, eye = 1, 4.61
    else:
        data = make_field(code)
        s = data[..., 0]
        packed = np.clip(np.rint(data * 160) + 128, 0, 255).astype("u1")
        # Stage the tissue bytes; tools/compact.mjs appends the very same
        # high-resolution atlas used by the web and native renderers.
        (CACHE / f"tooth-{code}.bin.gz").write_bytes(
            gzip.compress(packed.tobytes(), compresslevel=6, mtime=0)
        )
        if include_mesh:
            neurovascular(code, data, scene)
            add_layers(data, scene)
            decoration(scene, s, scale, eye, 7)
    if include_mesh:
        for n in (code, code + 10):
            # Reflection is baked into vertices and winding, so importers that
            # ignore negative node scales still orient the tooth correctly.
            if n != 37:
                if n != code:
                    for mesh in scene.geometry.values():
                        mesh.apply_transform(np.diag([-1, 1, 1, 1]))
                scene.export(GLB / f"{n}.glb", include_normals=True)
    pack_arch(code, s)
    samples = 1 / (19.2 / s.shape[0])
    center = s[:, s.shape[1] // 2, s.shape[2] // 2]
    hit = np.flatnonzero(center < 0)[0]
    meta = dict(
        scale=scale,
        eye=eye,
        span=span,
        radii=[a, b],
        roof=round(10.9 - (hit + 0.5) / samples, 3),
        roots=2 if code == 37 else len(roots),
        cusps=len(cusps),
        paths=[np.round(p[::3], 3).tolist() for p in centerlines(code)],
    )
    (CACHE / f"{code}.json").write_text(json.dumps(meta))
    print("FDI", code, code + 10, "done", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("keys", type=int, nargs="*", default=list(teeth))
    parser.add_argument("--fields-only", action="store_true")
    parser.add_argument("--jobs", type=int, default=1)
    args = parser.parse_args()
    CACHE.mkdir(parents=True, exist_ok=True)
    GLB.mkdir(parents=True, exist_ok=True)
    if args.jobs > 1:
        from multiprocessing import Pool

        with Pool(args.jobs) as pool:
            pool.starmap(make, [(n, not args.fields_only) for n in args.keys])
    else:
        for n in args.keys:
            make(n, not args.fields_only)
    if all((CACHE / f"{n}.arc").exists() for n in teeth):
        raw = b"".join((CACHE / f"{n}.arc").read_bytes() for n in teeth)
        (OUT / "arch.bin.gz").write_bytes(gzip.compress(raw, compresslevel=6, mtime=0))
        traits = {n: json.loads((CACHE / f"{n}.json").read_text()) for n in teeth}
        Path("src/dental-data.json").write_text(json.dumps(traits, indent=1) + "\n")
