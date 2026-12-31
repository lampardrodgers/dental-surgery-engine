"""Illustrative neurovascular paths, not extracted from soft tissue."""

from pathlib import Path
import gzip

import numpy as np
from scipy.interpolate import CubicSpline
import trimesh

# Sample coordinates [column, row, slice] along the segmented canals.
paths = [
    [
        (517, 460, 143),
        (521, 474, 176),
        (523, 489, 207),
        (505, 462, 250),
        (491, 430, 280),
        (459, 415, 320),
        (438, 398, 360),
        (425, 380, 400),
        (410, 367, 460),
        (394, 356, 520),
        (380, 350, 541),
        (365, 348, 549),
        (341, 347, 554),
        (328, 347, 573),
    ],
    [
        (561, 587, 144),
        (540, 570, 175),
        (514, 586, 210),
        (502, 609, 240),
        (488, 642, 280),
        (472, 669, 320),
        (453, 689, 360),
        (437, 705, 400),
        (426, 727, 460),
        (421, 735, 500),
        (417, 732, 540),
        (414, 727, 570),
        (409, 721, 590),
        (396, 719, 596),
        (382, 719, 602),
        (359, 720, 606),
        (344, 721, 628),
    ],
    [
        (634, 444, 124),
        (598, 450, 159),
        (576, 459, 200),
        (579, 427, 240),
        (606, 396, 260),
        (621, 367, 300),
        (628, 336, 360),
        (622, 327, 400),
        (611, 322, 440),
        (598, 324, 480),
        (569, 332, 540),
        (548, 327, 570),
        (532, 323, 576),
        (505, 321, 581),
        (493, 324, 600),
    ],
    [
        (558, 587, 153),
        (565, 571, 178),
        (554, 557, 208),
        (570, 543, 240),
        (581, 539, 260),
        (598, 531, 280),
        (623, 517, 320),
        (631, 504, 360),
        (626, 488, 400),
        (612, 463, 440),
        (589, 438, 480),
        (569, 440, 520),
        (551, 447, 550),
        (540, 454, 560),
        (522, 467, 568),
        (503, 478, 592),
    ],
]
# Texture origin in [column, row, slice] indices of the full restored dataset.
origin = np.array([6, 25, 96])
shape = (288, 256, 200)
atlas = np.full((*shape, 3), 0.35, dtype="f")
scene = trimesh.Scene()


def trace(points, radii, channel, name):
    points = np.asarray(points)
    lengths = np.r_[0, np.linalg.norm(np.diff(points, axis=0), axis=1).cumsum()]
    time = np.linspace(0, lengths[-1], int(1.4 * lengths[-1]) + 2)
    spline = CubicSpline(lengths, points, bc_type="natural")
    track = spline(time)
    radius = np.interp(time, lengths, radii)
    # Write only small local neighborhoods to the distance atlas.
    grid = (track - [289, 225, 1]) / 2 + [0, 0, 52] - origin
    for (x, y, z), r in zip(grid, radius):
        i, j, k = np.rint([x, y, z]).astype(int)
        assert min(i, j, k) >= 9 and i < 191 and j < 247 and k < 279, (i, j, k)
        a, b, c = np.ogrid[k - 9 : k + 10, j - 9 : j + 10, i - 9 : i + 10]
        dist = np.sqrt((a - z) ** 2 + (b - y) ** 2 + (c - x) ** 2) * 0.05 - r
        block = atlas[k - 9 : k + 10, j - 9 : j + 10, i - 9 : i + 10, channel]
        np.minimum(dist, block, out=block)
    xyz = (track[:, [1, 2, 0]] - [524, 332, 548]) * [0.025, -0.025, -0.025]
    tangent = np.gradient(xyz, axis=0)
    tangent /= np.linalg.norm(tangent, axis=1)[:, None]
    axis = np.cross(tangent, [1, 0, 0])
    axis /= np.linalg.norm(axis, axis=1)[:, None]
    other = np.cross(tangent, axis)
    n = 12
    angle = np.arange(n)[None, :, None] * (2 * np.pi / n)
    rings = xyz[:, None] + radius[:, None, None] * (
        axis[:, None] * np.cos(angle) + other[:, None] * np.sin(angle)
    )
    vertices = rings.reshape(-1, 3)
    faces = []
    for i in range(len(vertices) - n):
        j = i + 1 if i % n != n - 1 else i - n + 1
        faces.extend([(i, j, i + n), (j, j + n, i + n)])
    for i in range(1, n - 1):
        faces.extend([(0, i + 1, i), (-n, i - n, i + 1 - n)])
    mesh = trimesh.Trimesh(vertices, np.array(faces) % len(vertices), process=False)
    assert mesh.is_volume
    color = ["e73135", "3875b9", "ffce53"][channel]
    mesh.visual = trimesh.visual.TextureVisuals(
        material=trimesh.visual.material.PBRMaterial(
            name=name,
            baseColorFactor=list(bytes.fromhex(color)) + [255],
            metallicFactor=0,
            roughnessFactor=0.37,
        )
    )
    scene.add_geometry(mesh, node_name=name, geom_name=name)


def scan_paths():
    for i, path in enumerate(paths):
        p = np.asarray(path, dtype=float)
        z = p[:, 2]
        width = np.interp(
            z,
            [124, 175, 215, 280, 390, 530, 620],
            [0.021, 0.066, 0.078, 0.062, 0.044, 0.036, 0.039],
        )
        if i == 1:
            width *= 1.27
        for channel, name in enumerate(["Artery", "Vein", "Nerve"]):
            a = z * 0.022 + i * 0.85
            line = p.copy()
            line[:, 0] += (np.sin(a + channel * 1.55) * 0.9 - 0.35) * width * 42
            line[:, 1] += (channel - 1) * width * 86 + np.cos(
                a * 1.2 + channel
            ) * width * 26
            trace(
                line,
                width * (0.98 if channel == 2 else 1.05),
                channel,
                f"{name}_{i + 1}",
            )
            if i != 3:
                # Different branch points, bending towards the pulp horns.
                for j in range(3):
                    start = line[1] + (line[2] - line[1]) * (0.12 + 0.31 * j)
                    sign = (-1) ** (channel + j)
                    reach = 8 + 5 * j
                    tip = (line[0] * 0.78 + line[1] * 0.22) + [
                        sign * reach,
                        (j - 1) * 11 + channel * 2,
                        4 + j * 3,
                    ]
                    mid = (start + tip) * 0.5 + [sign * 5, sign * 7, 0]
                    trace(
                        [start, mid, tip],
                        [0.038, 0.027, 0.014],
                        channel,
                        f"{name}_branch_{i + 1}_{j}",
                    )
            if i == 0 or i == 1:
                side = 1 if i == 0 else -1
                hub = np.array(
                    [530 - channel * 6, 528 + channel * 8, 180 + channel * 7]
                )
                trace(
                    [
                        line[2],
                        (line[2] + hub) * 0.5 + [-8, -side * 6, 4],
                        hub,
                        hub + [6, side * 16, -10],
                        hub + [8, side * 22, -16],
                    ],
                    [0.054, 0.048, 0.036, 0.026, 0.012],
                    channel,
                    f"{name}_plexus_{i}",
                )


def pearl_paths():
    from pearl import center

    def curve(coords, widths, channel, name):
        # Convert model coordinates to the common texture frame.
        q = np.array(coords)
        q[:, 1] = np.where(q[:, 1] < 0, q[:, 1] * 0.86, q[:, 1])
        pts = np.column_stack(
            (548 - 40 * q[:, 2], 524 + 40 * q[:, 0], 332 - 40 * q[:, 1])
        )
        trace(pts, np.array(widths), channel, name)

    for i, (sign, side) in enumerate([(-1, 1), (-1, -1), (1, 0)]):
        for channel, name in enumerate(["Artery", "Vein", "Nerve"]):
            y = np.linspace(-7.40 + sign * 0.11, 2.15, 24)
            depth = np.clip((2.35 - y) / 9.9, 0, 1)
            width = 0.046 + 0.077 * (1 - depth) ** 1.25
            x = (
                sign * center(y)
                + (channel - 1) * width * 2.25
                + width * 0.41 * np.sin(y * 2 + channel)
            )
            z = side * (1.28 - 0.72 * depth**2) + width * (
                0.27 * np.cos(y * 2 + channel) + 0.6
            )
            line = list(zip(x, y, z))
            tip = (
                sign * (2.38 + (channel - 1) * 0.27),
                4.83 - 0.16 * sign - 0.19 * channel,
                side * 1.6 if side else 1.53,
            )
            line.extend(
                [
                    (
                        sign * 2.2 + (channel - 1) * 0.29,
                        2.94,
                        side * 1.46 if side else 0.88,
                    ),
                    (
                        sign * 2.14 + (channel - 1) * 0.26,
                        3.62,
                        side * 1.57 if side else 1.38,
                    ),
                    tip,
                ]
            )
            curve(line, list(width) + [0.13, 0.088, 0.031], channel, f"{name}_{i}")
            for j in range(2):
                start = np.array(line[-4 + j])
                end = np.array(tip) + [
                    -sign * (0.58 + 0.68 * j),
                    -0.98 - 0.59 * j,
                    -0.38 * side,
                ]
                bend = (start + end) * 0.5 + [-sign * 0.12, 0.13, 0.12 * side]
                curve(
                    [start, bend, end],
                    [0.075, 0.047, 0.025],
                    channel,
                    f"{name}_crown_{i}_{j}",
                )
            if i == 2:
                curve(
                    [
                        line[-4],
                        (2.2 + (channel - 1) * 0.33, 3.18, -0.98),
                        (tip[0], tip[1], -1.56),
                    ],
                    [0.104, 0.076, 0.029],
                    channel,
                    f"{name}_back",
                )
            if i != 1:
                curve(
                    [
                        line[-5],
                        (sign * 1.52, 1.91 + 0.29 * channel, 1.05),
                        (sign * 0.62, 2.23 + 0.36 * channel, 1.38),
                        (0, 2.34 + 0.32 * channel, 1.30),
                    ],
                    [0.089, 0.075, 0.06, 0.053],
                    channel,
                    f"{name}_arch_{i}",
                )


def build(pearl=False):
    global scene
    scene = trimesh.Scene()
    atlas.fill(0.35)
    if pearl:
        pearl_paths()
    else:
        scan_paths()
    output = Path("public/models")
    packed = np.clip(np.rint(atlas * 340) + 128, 0, 255).astype("u1")
    filename = "pearl-fibers.bin.gz" if pearl else "bundles.bin.gz"
    (output / filename).write_bytes(gzip.compress(packed.tobytes(), mtime=0))
    return scene


if __name__ == "__main__":
    build(True)
