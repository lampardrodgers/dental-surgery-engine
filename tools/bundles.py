"""Illustrative, connected neurovascular trees in model (x, y, z) space.

The hard tissue / lumen fields are immutable inputs. A branch shares a sample
with its parent. The three networks use independent lanes; they may bifurcate
within a channel but must not cross the other two or exit the pulp.
"""

import numpy as np
import trimesh
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d, map_coordinates
from scipy.spatial import cKDTree

NAMES = ("Artery", "Vein", "Nerve")
# Offsets in the transverse plane. The yellow lane faces the viewer.
LANES = np.array([[-0.866, -0.5], [0.866, -0.5], [0.0, 1.0]])


def unit(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)


def frame(xyz):
    # Parallel transport, including at a horizontal arch or an inclined apex.
    t = unit(np.gradient(xyz, axis=0))
    u = np.empty_like(t)
    v = np.eye(3)[np.argmin(abs(t[0]))]
    for i, vec in enumerate(t):
        v = unit(v - np.dot(v, vec) * vec)
        u[i] = v
    return u, np.cross(t, u)


def pipe(xyz, radii, n):
    u, w = frame(xyz)
    angle = np.arange(n)[None, :, None] * (np.pi * 2 / n)
    vertices = (
        xyz[:, None]
        + radii[:, None, None]
        * (u[:, None] * np.cos(angle) + w[:, None] * np.sin(angle))
    ).reshape(-1, 3)
    i = np.arange(len(vertices) - n)
    j = i - i % n + (i + 1) % n
    # Cap the two ends with triangles in the end rings, maintaining the
    # explicit ring order used by the sparse volume baker.
    faces = np.vstack(
        [
            np.column_stack((i, j, i + n)),
            np.column_stack((j, j + n, i + n)),
            [(0, k + 1, k) for k in range(1, n - 1)],
            [(-n, k - n, k + 1 - n) for k in range(1, n - 1)],
        ]
    )
    return trimesh.Trimesh(vertices, faces % len(vertices), process=False)


class Space:
    def __init__(self, field):
        self.step = 0.1 if len(field) == 192 else 0.05
        self.scale = np.array([-1, 1, -1]) / self.step
        self.origin = (
            np.array(
                [len(field) / 2 + 1.3 / self.step, 7.5 / self.step, 6.5 / self.step]
            )
            - 0.5
        )
        if len(field) == 332:
            self.origin[0] = 165.5
        # High-resolution field units are voxels. The 0.1 designs are in model units.
        self.sdf = np.maximum(field[..., 0], field[..., 2]).astype("f")
        if self.step == 0.05:
            self.sdf *= self.step

    def ijk(self, points):
        return np.asarray(points)[..., [1, 0, 2]] * self.scale + self.origin

    def xyz(self, ijk):
        return ((np.asarray(ijk) - self.origin) / self.scale)[..., [1, 0, 2]]

    def clearance(self, points):
        return -map_coordinates(
            self.sdf, self.ijk(points).T, order=1, mode="constant", cval=1
        ).astype(float)

    def inward(self, points):
        d = self.step * 0.44
        gradient = np.stack(
            [
                self.clearance(points + v) - self.clearance(points - v)
                for v in np.eye(3) * d
            ],
            axis=1,
        )
        return unit(gradient)


def sampled(points, widths, spacing):
    pts = np.array(points)
    t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    u = np.linspace(0, t[-1], max(5, int(np.ceil(t[-1] / spacing)) + 1))
    return CubicSpline(t, pts, bc_type="natural")(u), np.interp(u, t, widths)


class Tree:
    def __init__(self, spacing):
        self.spacing = spacing
        self.points = []
        self.widths = []
        self.paths = []

    def add(self, points, widths, start=None, end=None):
        xyz, r = sampled(points, widths, self.spacing)
        i = 1 if start is not None else 0
        j = len(xyz) - (1 if end is not None else 0)
        ids = np.arange(len(xyz))
        ids += len(self.points) - i
        if start is not None:
            ids[0] = start
        if end is not None:
            ids[-1] = end
        self.points.extend(xyz[i:j])
        self.widths.extend(r[i:j])
        self.paths.append(ids)
        return ids

    def near(self, path, y):
        return min(path, key=lambda i: abs(self.points[i][1] - y))

    def shoot(self, base, tip, radius, drift):
        a = self.points[base]
        mid = a * 0.5 + tip * 0.5 + drift
        return self.add(
            [a, mid, tip],
            [radius, radius * 0.84, max(0.023, radius * 0.48)],
            start=base,
        )


def design(code, roots, horns):
    """Curved root trunks with a branching canopy under each cusp."""
    result = []
    for ch, (u, v) in enumerate(LANES):
        tree = Tree(0.047)
        trunks = []
        for i, line in enumerate(roots):
            # A separate trajectory for each lane even at the apical end.
            t = np.linspace(0, 1, len(line))
            r = 0.054 + (0.11 - 0.054) * (1 - t) ** 0.83
            xy = line.copy()
            xy[:, 0] += u * r * 1.52 + 0.014 * np.cos(t * 6 + i)
            xy[:, 2] += v * r * 1.52
            a = xy[0]
            bend = np.array([u * 0.054, 0.43 + ch * 0.054, v * 0.048])
            start = a + bend
            if len(roots) > 1:
                start[[0, 2]] *= 0.95
            ids = tree.add([start, *xy], [0.106, *r])
            trunks.append(ids)

        # Continuous arches between *pairs* of canals. In a two-root
        # molar both mesial canals reach the distal trunk independently.
        links = {1: [], 2: [(0, 1)], 3: [(0, 2), (1, 2)], 4: [(0, 2), (1, 3), (0, 1)]}[
            len(roots)
        ]
        if code in (17, 18):
            links = [(0, 1), (0, 2)]
        for k, (i, j) in enumerate(links):
            h = 1.76 + 0.38 * ch
            m = tree.near(trunks[i], h + 0.13 * k)
            n = tree.near(trunks[j], h - 0.09 * k)
            a, b = tree.points[m], tree.points[n]
            rise = np.array([0, 0.57 + 0.03 * k, 0])
            # A smooth apical-to-coronal rise, level at midspan. Keep
            # separate facial and lingual curves over the broad chamber.
            mid = (a + b) * 0.5 + rise
            if code in (36, 37, 38):
                mid[2] += 0.52 * (1 - 2 * k)
            bridge = tree.add(
                [
                    a,
                    a * 0.63 + mid * 0.37 + rise * 0.27,
                    mid,
                    b * 0.63 + mid * 0.37 + rise * 0.27,
                    b,
                ],
                [0.087, 0.073, 0.068, 0.073, 0.087],
                start=m,
                end=n,
            )

            # A sparse fan rises from the arch to the chamber roof. These
            # peripheral branches stay fine so a solo view remains legible.
            if code % 10 >= 6 and k == 0:
                where = [0.41, 0.64] if ch == 2 else [0.34 + 0.31 * ch]
                for u0 in where:
                    branch = bridge[round((len(bridge) - 1) * u0)]
                    source = tree.points[branch]
                    side = np.sign(u0 - 0.5)
                    target = source * np.array([0.68, 0, 0.68]) + np.array(
                        [side * 0.33, 3.49 + ch * 0.12, 0.0]
                    )
                    fan = tree.shoot(branch, target, 0.05, [-side * 0.04, 0.108, 0.052])
                    if ch == 2:
                        tree.shoot(
                            fan[len(fan) // 2],
                            target + [side * 0.29, -0.08, 0.08],
                            0.033,
                            [side * 0.03, 0.02, 0.0],
                        )

        joined = set()
        for k, (x, z, y) in enumerate(horns):
            # A short lingual horn may be lower than another branch point.
            # It has its own attachment height, including on 34 and 44.
            i = np.argmin([np.hypot(x - r[0, 0], z - r[0, 2]) for r in roots])
            tip = np.array([x * 0.936 + u * 0.121, y - 0.293, z * 0.945 + v * 0.116])
            h = min(2.6 + 0.12 * np.sin(k + ch), tip[1] - 0.58)
            m = tree.near(trunks[i], h) if i in joined else trunks[i][0]
            joined.add(i)
            a = tree.points[m]
            d = tip - a
            up = np.array([0.0, min(0.22, d[1] * 0.16), 0.0])
            hand = unit(np.array([z, 0.0, -x]))
            if code % 10 < 3:
                hand = np.array([np.sign(x), 0.0, 0.0])
            mid = a + d * 0.53 + up + hand * (0.082 * (-1) ** k)
            arm = tree.add([a, mid, tip], [0.087, 0.074, 0.043], start=m)
            for side in [-1, 1] if ch == 2 else [2 * ch - 1]:
                parent = arm[int((0.48 if side < 0 else 0.64) * (len(arm) - 1))]
                end = (
                    tip + hand * side * (0.365 if code % 10 > 2 else 0.324) - up * 0.24
                )
                twig = tree.shoot(parent, end, 0.048, hand * side * 0.07)
                if ch == 2 and side < 0:
                    # Split before the horn, continuing around its wall.
                    last = end + np.array([-hand[2], 0.0, hand[0]]) * 0.22 - up * 0.36
                    tree.shoot(twig[len(twig) // 2], last, 0.034, hand * side * 0.035)
        for i, trunk in enumerate(trunks):
            if i not in joined:
                start = trunk[0]
                tip = tree.points[start] * np.array([0.72, 0, 0.66]) + [
                    0,
                    3.44 + 0.1 * ch,
                    0,
                ]
                tree.shoot(start, tip, 0.072, [0.06, 0.05, -0.06])
        result.append(tree)
    return result


def fit(trees, space):
    """Relax the lanes, keeping branch junctions as single shared vertices."""
    groups, paths = [], []
    size = 0
    for tree in trees:
        groups.append(np.arange(len(tree.points)) + size)
        paths.extend(ids + size for ids in tree.paths)
        size += len(tree.points)
    xyz = np.concatenate([t.points for t in trees])
    target = np.concatenate([t.widths for t in trees])
    # Avoid a central star when relaxing a bifurcation. Smooth each
    # individual path, with only its interior influencing the junction.
    i, j, k = np.hstack([np.stack([p[:-2], p[1:-1], p[2:]]) for p in paths])
    fine = len(space.sdf) == 332
    gap = 0.006 if fine else 0.02
    margin = 0.006 if fine else 0.029
    directions = trimesh.creation.icosphere(subdivisions=1).vertices.view(np.ndarray)
    for step in range(100 if fine else 72):
        move = np.zeros_like(xyz)
        distances = space.clearance(xyz)
        need = target + margin - distances
        near = need > 0
        move[near] = space.inward(xyz[near]) * need[near, None] * 0.54
        if fine and step >= 50:
            # Thin, oblique CT canals are not exact Euclidean distances after
            # smoothing. Check the outside of each tube as well as its axis.
            near = distances < target * 1.8 + 0.019
            probes = xyz[near, None, :] + directions * target[near, None, None]
            c = space.clearance(probes.reshape(-1, 3)).reshape(probes.shape[:2])
            idx = np.arange(len(c)), np.argmin(c, axis=1)
            move[near] = (
                space.inward(probes[idx])
                * np.maximum(0.007 - c[idx], 0)[:, None]
                * 0.54
            )
        # Nearest distinct tree: never repel the ends of a real fork.
        other = np.full(len(xyz), np.inf)
        which = np.empty(len(xyz), dtype=int)
        for ids in groups:
            tree = cKDTree(xyz[ids])
            for group in groups:
                if ids is group:
                    continue
                sep, idx = tree.query(xyz[group])
                improve = other[group] > sep
                other[group[improve]] = sep[improve]
                which[group[improve]] = ids[idx[improve]]
        overlap = target + target[which] + gap - other
        near = overlap > 0
        move[near] += unit(xyz[near] - xyz[which[near]]) * overlap[near, None] * 0.43
        # Mild tension removes noise introduced by voxel sampling.
        move[j] += (xyz[i] + xyz[k] - 2 * xyz[j]) * 0.11
        xyz += move
        for _ in range(1 if fine and step >= 72 else 2):
            xyz[j] += (xyz[i] + xyz[k] - 2 * xyz[j]) * 0.19
    # Let tiny branches taper where the available space narrows.
    radii = np.minimum.reduce(
        [target, space.clearance(xyz) - margin * 0.48, other * 0.46]
    )
    if fine:
        for _ in range(3):
            probes = xyz[:, None, :] + directions * radii[:, None, None]
            avail = (
                space.clearance(probes.reshape(-1, 3)).reshape(probes.shape[:2]).min(1)
            )
            radii += np.minimum(0, avail - 0.003)
    for _ in range(14):
        radii[j] = np.minimum(radii[j], 0.5 * radii[j] + 0.25 * (radii[i] + radii[k]))
    # A radius slightly greater than a 0.02 voxel diagonal / 2 keeps
    # sub-pixel tips continuous under linear texture interpolation.
    radii = np.maximum(0.019 if fine else 0.021, radii)
    for tree, group in zip(trees, groups):
        tree.points = xyz[group]
        tree.widths = radii[group]
    return trees


def add_meshes(scene, trees, space, rings):
    for name, tree in zip(NAMES, trees):
        parts = [pipe(tree.points[p], tree.widths[p], rings) for p in tree.paths]
        mesh = trimesh.util.concatenate(parts)
        assert mesh.is_volume, name
        if np.min(space.clearance(mesh.vertices)) <= 0:
            raise ValueError(f"{name} exits its lumen")
        scene.add_geometry(mesh, node_name=name, geom_name=name)


def scan_trees(space):
    """Fit this specimen to its own segmented lumen, with four open exits.

    Fiducials (column, row, frame) constrain the path search to the correct
    horn and canal. They are not neurovascular measurements. Between them,
    choose a continuous path with a preference for the middle of the lumen.
    """
    from skimage.graph import route_through_array

    def voxel(p):
        return (np.asarray(p)[[2, 1, 0]] - [1, 225, 289]) // 2

    def inside(a, b):
        lo = np.maximum(0, np.minimum(a, b) - 50)
        hi = np.maximum(a, b) + 51
        clearance = -space.sdf[tuple(map(slice, lo, hi))]
        cost = np.where(
            clearance > 0, 1 + (0.25 / np.maximum(clearance, 0.002)) ** 2, np.inf
        )
        path, c = route_through_array(cost, tuple(a - lo), tuple(b - lo))
        if not np.isfinite(c):
            raise ValueError("No connected pulp path in scan")
        points = space.xyz(np.asarray(path) + lo)
        points = gaussian_filter1d(points, 1.55, axis=0, mode="nearest")
        points[[0, -1]] = space.xyz(np.stack([a, b]))
        return points

    refs = [
        ((521, 455, 145), (515, 483, 189), (373, 349, 549)),
        ((477, 583, 173), (493, 579, 189), (377, 719, 605)),
        ((629, 439, 135), (591, 461, 189), (533, 325, 575)),
        ((553, 591, 155), (537, 589, 189), (541, 453, 555)),
    ]
    bases = []
    for horn, mid, apex in refs:
        a, b, c = map(voxel, [horn, mid, apex])
        p = np.vstack([inside(a, b)[:-1], inside(b, c)])
        u, v = frame(p)
        d = gaussian_filter1d(space.clearance(p), 1.4)
        # Taper three neighboring lanes together in the narrow apical canals.
        r = np.clip(d * 0.36, 0.0215, 0.082)
        r[:9] *= np.linspace(0.69, 1, 9)
        bases.append((p, u, v, r))
    joins = []
    for i, j in [(0, 2), (0, 1), (1, 3)]:
        path = inside(voxel(refs[i][1]), voxel(refs[j][1]))
        joins.append((i, j, path))
    result = []
    for ch, (x, z) in enumerate(LANES):
        tree = Tree(0.022)
        trunks = []
        for i, (p, u, v, r) in enumerate(bases):
            lane = x * u + z * v
            xyz = p + lane * r[:, None] * 1.42
            trunk = tree.add(xyz, r)
            trunks.append(trunk)
            # Each horn, including the shortest one, has its own lateral twigs.
            for sign in [-1, 1] if ch == 2 else [2 * ch - 1]:
                m = trunk[13 if sign < 0 else 18]
                end = xyz[1] + sign * unit(np.cross(lane[1], unit(p[1] - p[0]))) * 0.166
                tree.shoot(m, end, 0.039, (p[0] - p[1]) * 0.45)
        for i, j, path in joins:
            a = tree.near(trunks[i], 3.575 + (ch - 1) * 0.114)
            b = tree.near(trunks[j], 3.575 + (ch - 1) * 0.114)
            arc = path[::2].copy()
            t = np.linspace(0, 1, len(arc))
            arc[:, 1] += (ch - 1) * 0.112 + 0.08 * np.sin(np.pi * t)
            arc[0], arc[-1] = tree.points[a], tree.points[b]
            tree.add(arc, np.full(len(arc), 0.051), start=a, end=b)
        result.append(tree)
    return result


def align_surface(trees, surface):
    """Keep a margin against the exported triangles as well as the CT grid.

    At the narrowest tips the tessellated surface may differ from the
    interpolated volume by a few thousandths of a model unit.
    """
    cells = surface.triangles
    index = cKDTree(surface.triangles_center)
    xyz = np.concatenate([tree.points for tree in trees])
    r = np.concatenate([tree.widths for tree in trees])
    groups = []
    paths = []
    offset = 0
    for t in trees:
        groups.append(np.arange(len(t.points)) + offset)
        paths.extend(ids + offset for ids in t.paths)
        offset += len(t.points)
    i, j, k = np.hstack([np.stack([p[:-2], p[1:-1], p[2:]]) for p in paths])
    _, ids = index.query(xyz, 32)
    base = xyz.copy()
    narrow = np.arange(len(xyz))
    for iteration in range(28):
        tri = cells[ids[narrow]].reshape(-1, 3, 3)
        hit = trimesh.triangles.closest_point(tri, np.repeat(xyz[narrow], 32, axis=0))
        diff = xyz[narrow, None] - hit.reshape(-1, 32, 3)
        delta = diff[
            np.arange(len(narrow)), np.argmin(np.linalg.norm(diff, axis=2), axis=1)
        ]
        room = np.linalg.norm(delta, axis=1)
        move = np.zeros_like(xyz)
        move[narrow] = (
            unit(delta) * np.maximum(0, r[narrow] + 0.003 - room)[:, None] * 0.72
        )
        if iteration == 0:
            narrow = narrow[room < r[narrow] + 0.02]
        for a in groups:
            other = cKDTree(xyz[a])
            for b in groups:
                if a is b:
                    continue
                dist, near = other.query(xyz[b])
                amount = np.maximum(0, r[b] + r[a[near]] + 0.004 - dist)
                move[b] += unit(xyz[b] - xyz[a[near]]) * amount[:, None] * 0.46
        xyz += move
        displacement = xyz - base
        xyz[j] += (displacement[i] + displacement[k] - 2 * displacement[j]) * 0.14
    for t, group in zip(trees, groups):
        t.points = xyz[group]
