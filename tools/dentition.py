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
from scipy.ndimage import map_coordinates
from skimage.measure import marching_cubes
import trimesh
from pearl import union, ell, decoration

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
        6.28,
        5.75,
        10.4,
        [
            root(
                -2.27, 1.45, -3.79, 2.61, -7.17, 2.44, 2.63, -0.36, 0.36, (0.81, -0.81)
            ),
            root(2.22, 1.75, 3.66, 2.72, -6.53, 2.34, 2.27, 0.34, 0.31),
            root(-0.09, -2.12, 0.38, -3.67, -7.56, 2.97, 2.42, 0.18, -0.39),
        ],
        [
            (-2.68, 2.24, 9.12, 3.43),
            (2.63, 2.4, 8.78, 3.23),
            (-2.17, -2.05, 9.35, 3.77),
            (2.59, -2.11, 8.55, 3.02),
        ],
    ),
    17: (
        6.01,
        5.61,
        9.8,
        [
            root(-2, 1.46, -2.64, 2.21, -7.02, 2.53, 2.4, -0.65, 0.26),
            root(2.06, 1.49, 3.42, 2.28, -6.26, 2.38, 2.28, 0.17, 0.15),
            root(-0.03, -1.98, 1.17, -3.06, -7.28, 2.98, 2.43, -0.17, -0.37),
        ],
        [
            (-2.49, 2.18, 9.24, 3.4),
            (2.63, 2.33, 8.86, 3.14),
            (-1.96, -2.16, 9.31, 3.56),
            (2.39, -1.87, 8.29, 2.71),
        ],
    ),
    # Example of a compact third molar with confluent roots.
    18: (
        5.52,
        5.28,
        8.9,
        [
            root(-1.62, 1.25, -0.27, 1.43, -6.21, 2.67, 2.16, -0.61, 0.07),
            root(1.62, 1.26, 2.53, 1.37, -5.69, 2.5, 2.18, -0.33, 0.17),
            root(0, -1.61, 1.39, -1.27, -6.59, 2.81, 2.47, -0.54, -0.37),
        ],
        [
            (-2.25, 2.12, 9.07, 3.28),
            (2.17, 2.17, 8.56, 3.02),
            (-0.54, -1.89, 9.32, 3.71),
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
            root(-2.56, 0, -3.92, 0.1, -7.31, 2.6, 3.85, -0.53, 0.17, (1.23, -1.23)),
            root(2.56, 0.06, 4.3, -0.27, -6.9, 2.59, 3.41, 0.1, -0.1),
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
        shoulder = shoulder - (0.084 if code == 16 else 0.127) * sat(x / a) * sat(
            -z / b
        )
        x = x - 0.061 * z
    outer = ell(x, y - y0, z, a * shoulder, 4.49, b, 2.49 if mo else 2.22)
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
    fissure = np.exp(-(((z - 0.19 * np.sin(x * 1.65)) / 0.238) ** 2))
    if mo:
        fissure += 0.69 * np.exp(-(((x - 0.15 * np.sin(z * 1.32)) / 0.27) ** 2))
    lid = lid - 0.168 * fissure * np.exp(-0.041 * (x * x + z * z))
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
    return [(a * i * 0.428, 0.29, 6.03 - i * i * 0.362 - i * 0.134) for i in [-1, 0, 1]]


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
    for hx, hz, h in horn_list(code):
        start = 3.14 if front else 2.74
        u = sat((y - start) / (h - start))
        w = 0.495 if front and code % 10 < 3 else 0.865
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
    cej = 1.97 + 0.15 * np.cos(1.08 * x) + 0.129 * np.sin(z * 0.89)
    if front:
        cej += 0.43 * (x / a) ** 2
    p = np.maximum(p, s - 0.04 + np.clip(y + 6, 0, 1) * 0.03)
    thickness = np.clip(0.18 + (0.168 if front else 0.227) * (y - cej), 0.115, 1.62)
    e = np.maximum(-s - thickness, cej - y)
    cement = sat((cej - y) * 3) * (0.18 + 0.104 * sat((2 - y) / 9))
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


def colorize(scene, mesh, name, color):
    assert mesh.is_volume, name
    mesh.visual = trimesh.visual.TextureVisuals(
        material=trimesh.visual.material.PBRMaterial(
            name=name,
            baseColorFactor=list(bytes.fromhex(color)) + [255],
            roughnessFactor=0.41,
            metallicFactor=0,
        )
    )
    scene.add_geometry(mesh, node_name=name, geom_name=name)


def pipe(xyz, radii):
    # Parallel-transport the frame to avoid rotating a tube at a bend.
    t = np.gradient(xyz, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None]
    u = np.empty_like(t)
    previous = np.eye(3)[np.argmin(abs(t[0]))]
    for i, vec in enumerate(t):
        v = previous - np.dot(previous, vec) * vec
        previous = v / np.linalg.norm(v)
        u[i] = previous
    w = np.cross(t, u)
    n = 9
    angle = np.arange(n)[None, :, None] * (np.pi * 2 / n)
    vertices = (
        xyz[:, None]
        + radii[:, None, None]
        * (u[:, None] * np.cos(angle) + w[:, None] * np.sin(angle))
    ).reshape(-1, 3)
    faces = []
    for i in range(len(vertices) - n):
        j = i + 1 if i % n != n - 1 else i + 1 - n
        faces.extend([(i, j, i + n), (j, j + n, i + n)])
    for i in range(1, n - 1):
        faces.extend([(0, i + 1, i), (-n, i - n, i + 1 - n)])
    return trimesh.Trimesh(vertices, np.asarray(faces) % len(vertices), process=False)


def centerlines(code):
    paths = []
    if code == 37:
        for sign, side in [(-1, 1), (-1, -1), (1, 0)]:
            y = np.linspace(2.35, -6.18 + sign * 0.111, 37)
            norm = np.where(y < 0, y / 0.86, y)
            t = sat((2.2 - norm) / 9.6)
            x = sign * (2.52 + 1.65 * t + 0.22 * np.sin(t * 4.7))
            z = side * (1.28 - 0.72 * sat((2.35 - norm) / 9.9) ** 2)
            paths.append(np.column_stack((x, y, z)))
    else:
        for r in teeth[code][3]:
            for offset in r[-1]:
                y = np.linspace(2.35, r[4] + 0.116, 37)
                x, z = canal(r, offset, y)
                paths.append(np.column_stack((x, y, z)))
    return paths


def neurovascular(code, data, scene):
    from scipy.interpolate import CubicSpline

    atlas = np.full((144, 128, 100, 3), 0.365, dtype="f")
    # Store the vascular volume at 0.10 pitch. Limit its samples to the
    # envelope of the pulp for the same reason as the high-resolution molar.
    for channel, (name, color) in enumerate(
        [("Artery", "ec2534"), ("Vein", "237cfe"), ("Nerve", "ffcf31")]
    ):
        branches = []

        def branch(points, widths):
            lengths = np.r_[0, np.linalg.norm(np.diff(points, axis=0), axis=1).cumsum()]
            arc = np.linspace(0, lengths[-1], int(lengths[-1] * 30) + 4)
            vertices = CubicSpline(lengths, points, bc_type="natural")(arc)
            radii = np.interp(arc, lengths, widths)
            grid = (vertices[:, [1, 0, 2]] * [-10, 10, -10]) + [60.5, 62, 61.5]
            for (k, j, i), (y, x, z), r in zip(np.rint(grid).astype(int), grid, radii):
                lo = np.maximum(np.array([k, j, i]) - 5, 0)
                hi = np.minimum(np.array([k, j, i]) + 6, atlas.shape[:3])
                a, b, c = np.ogrid[lo[0] : hi[0], lo[1] : hi[1], lo[2] : hi[2]]
                d = np.sqrt((a - y) ** 2 + (b - x) ** 2 + (c - z) ** 2) * 0.1 - r
                target = atlas[lo[0] : hi[0], lo[1] : hi[1], lo[2] : hi[2], channel]
                np.minimum(target, d, out=target)
            take = np.r_[np.arange(0, len(radii) - 1, 4), len(radii) - 1]
            branches.append(pipe(vertices[take], radii[take]))

        # The three paths meet in the chamber and then branch toward the horns.
        hub = np.array([0, 2.57 + channel * 0.228, 0.17 + 0.074 * channel])
        for index, line in enumerate(centerlines(code)):
            t = np.linspace(0, 1, len(line))
            w = 0.068 + 0.052 * (1 - t) ** 0.81
            offset = (channel - 1) * w * 1.84
            line[:, 0] += offset + 0.015 * np.cos(t * 7 + index)
            line[:, 2] += (0.25 + (0.64 if channel == 1 else -0.49)) * w
            base = line[0]
            span = np.linalg.norm(base - hub)
            if span > 0.91:
                towards = base * 0.59 + hub * 0.41
                towards[1] += 0.08
                if abs(base[2]) > 1.26:
                    towards[1] += 0.1
                pts = np.vstack([hub, towards, line])
                widths = np.r_[0.121, 0.12, w]
            else:
                pts = np.vstack([hub, line])
                widths = np.r_[0.118, w]
            branch(pts, widths)
        for hx, hz, h in horn_list(code):
            end = np.array(
                [
                    hx * 0.936 + (channel - 1) * 0.122,
                    h - 0.373,
                    hz * 0.938 + 0.07 * (channel - 1),
                ]
            )
            if end[1] < hub[1] + 0.1:
                continue
            middle = hub * 0.33 + end * 0.67
            middle[1] = min(end[1] - 0.08, 3.38 + channel * 0.17)
            branch(np.vstack([hub, middle, end]), [0.09, 0.08, 0.058])
        colorize(scene, trimesh.util.concatenate(branches), name, color)
    # The atlas has a different origin from the four tissue channels.
    # Limit all fibers to pulp and to the apical boundary.
    envelope = np.maximum(data[..., 2], data[..., 0])
    mask = np.min(atlas, axis=3) < 0.35
    k, j, i = np.nonzero(mask)
    stop = map_coordinates(
        envelope, [k + 48, j + 12.5, i + 3], order=1, mode="constant", cval=1
    )
    atlas[mask] = np.maximum(atlas[mask], (stop + 0.012)[:, None])
    return np.clip(np.rint(atlas * 340) + 128, 0, 255).astype("u1")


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
        colorize(scene, as_mesh(field, budget), name, color)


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
        atlas = neurovascular(code, data, scene)
        (OUT / f"tooth-{code}.bin.gz").write_bytes(
            gzip.compress(packed.tobytes() + atlas.tobytes(), compresslevel=6, mtime=0)
        )
        if include_mesh:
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
