"""Original illustrated permanent molar. One mesial root with two canals,
one distal root with one canal, and four pulp horns. Not scan geometry.
"""

from pathlib import Path
import gzip
import numpy as np

out = Path("public/models")


def union(a, b, r):
    return np.minimum(a, b) - np.maximum(r - np.abs(a - b), 0) ** 2 / (4 * r)


def ell(x, y, z, a, b, c, n=2):
    return (
        (np.abs(x / a) ** n + np.abs(y / b) ** n + np.abs(z / c) ** n) ** (1 / n) - 1
    ) * np.minimum(np.minimum(a, b), c)


def center(y):
    t = np.clip((2.2 - y) / 9.6, 0, 1)
    return 2.52 + 1.93 * t + 0.30 * np.sin(t * 4.7)


def tissue(x, y, z):
    # A clover-shaped crown. Two unequal grooves gently split the four cusps.
    top = np.clip((y - 4) / 3.5, 0, 1)
    valley = 1.06 * np.exp(
        -(((x + 0.19 * np.sin(z * 1.4)) / 1.64) ** 2)
    ) + 0.86 * np.exp(-(((z - 0.15 * np.sin(x * 1.2)) / 0.92) ** 2))
    valley += 0.16 * np.exp(
        -(((z - 0.15 * np.sin(x * 1.2)) / 0.19) ** 2)
    ) + 0.14 * np.exp(-(((x + 0.19 * np.sin(z * 1.4)) / 0.27) ** 2))
    relief = top * (valley + 0.08 * x + 0.06 * z)
    crown = ell(x, y - 5.06 + relief, z, 6.69, 4.42, 5.47, 2.55)
    # A subtle buccal groove at the crown, blended into the neck.
    crown += 0.19 * np.exp(-((x / 0.76) ** 2)) * np.clip((y - 2.0) / 3.0, 0, 1)
    neck = ell(x, y - 1.45, z, 5.61, 2.89, 4.43, 2.45)
    s = union(crown, neck, 1.32)
    t = np.clip((1.5 - y) / 8.95, 0, 1)
    w = 2.72 - 1.59 * t**1.3
    d = 3.95 - 2.55 * t**1.42
    for sign in [-1, 1]:
        dx = x - sign * center(y)
        h = np.minimum(y + 6.25 - (sign * 0.13), 0) + np.maximum(y - 0.87, 0)
        root = ell(dx, h, z, w, w, d - sign * 0.22, 2.15)
        s = union(s, root, 1.35)
    # Thin at the neck, thickest at the cusps. e<0 identifies enamel.
    cej = 1.97 + 0.17 * np.cos(x * 1.06) + 0.08 * np.sin(z)
    thickness = np.clip(0.19 + 0.24 * (y - cej), 0.12, 1.69)
    e = np.maximum(-s - thickness, cej - y)
    c = np.clip((cej - y) * 3, 0, 1) * (0.18 + 0.13 * t)
    # Arched chamber roof and horns under each cusp.
    p = ell(x, y - 2.45, z, 3.18, 1.61, 2.51, 2.5)
    for sign in [-1, 1]:
        for side in [-1, 1]:
            horn = ell(
                x - sign * (2.16 + 0.18 * (y - 3)),
                y - 3.62,
                z - side * (1.39 + 0.14 * (y - 3)),
                0.84,
                1.71 - sign * 0.16,
                1.02,
            )
            p = union(p, horn, 0.68)
    # Tapered curved canals reach the root surface. A mature apex is retained.
    for sign, side in [(-1, 1), (-1, -1), (1, 0)]:
        depth = np.clip((2.35 - y) / 9.9, 0, 1)
        radius = 0.19 + (0.55 if sign < 0 else 0.69) * (1 - depth) ** 1.48
        dz = z - side * (1.28 - 0.72 * depth**2)
        u = x - sign * center(y)
        canal = (
            np.sqrt(
                u * u
                + (dz * (0.91 if sign < 0 else 0.71)) ** 2
                + np.maximum(y - 2.38, 0) ** 2
            )
            - radius
        )
        p = union(p, canal, 0.81)
    return np.stack([s, e, p, np.broadcast_to(c, s.shape)], axis=-1) / 0.05


def generate():
    data = np.empty((384, 300, 260, 4), dtype="f")
    for start in range(0, 384, 16):
        k, j, i = np.ogrid[start : start + 16, :300, :260]
        data[start : start + 16] = tissue(
            (j.astype("f") - 149.5) * 0.05,
            (217.5 - k.astype("f")) * 0.05,
            (129.5 - i.astype("f")) * 0.05,
        )
    return data


if __name__ == "__main__":
    data = generate()
    np.save(".work/pearl.npy", data)
    packed = np.clip(np.rint(data * 8) + 128, 0, 255).astype("u1")
    (out / "pearl.bin.gz").write_bytes(
        gzip.compress(packed.tobytes(), compresslevel=5, mtime=0)
    )


def decoration(scene, surface):
    """Separate curved decals on the enamel. The anatomical solids are untouched."""
    import trimesh
    from scipy.ndimage import map_coordinates

    def patch(name, cx, cy, rx, ry, color, depth, kind="ellipse"):
        theta = np.linspace(0, 2 * np.pi, 64, endpoint=False)
        rings = np.linspace(0.05, 1, 20)[:, None]
        x = rx * rings * np.cos(theta)
        y = ry * rings * np.sin(theta)
        if kind == "smile":
            y = np.minimum(y, -0.105 + 0.225 * x * x)
        if kind == "tongue":
            y = np.maximum(
                y, -0.79 * np.sqrt(np.maximum(0, 1 - (x / 0.81) ** 2)) + 0.70
            )
        x = x.ravel() + cx
        y = y.ravel() + cy
        lo = np.full_like(x, 2.0)
        hi = np.full_like(x, 6.1)
        for _ in range(15):
            z = (lo + hi) / 2
            index = [217.5 - 20 * y, 149.5 + 20 * x, 129.5 - 20 * z]
            mask = map_coordinates(surface, index, order=1) < 0
            lo = np.where(mask, z, lo)
            hi = np.where(mask, hi, z)
        verts = np.column_stack((x, y, lo + depth))
        faces = []
        for i in range(len(x) - 64):
            j = i + 1 if i % 64 != 63 else i - 63
            faces.extend([(i, i + 64, j), (j, i + 64, j + 64)])
        faces.extend((0, i, i + 1) for i in range(1, 63))
        mesh = trimesh.Trimesh(verts, faces, process=False)
        base = np.array(list(bytes.fromhex(color))) / 255
        mat = trimesh.visual.material.PBRMaterial(
            name=name,
            baseColorFactor=np.r_[base**2.2, 1.0],
            metallicFactor=0,
            roughnessFactor=0.52,
            doubleSided=True,
        )
        mesh.visual = trimesh.visual.TextureVisuals(material=mat)
        scene.add_geometry(mesh, node_name="Smile_" + name, geom_name="Smile_" + name)

    for sign, side in [(-1, "L"), (1, "R")]:
        x = sign * 2.32
        patch(side + "Blush", sign * 3.36, 4.11, 0.572, 0.266, "ffabb0", 0.018)
        patch(side + "Eye", x, 4.96, 0.54, 0.695, "252845", 0.024)
        patch(side + "Light", x - 0.169, 5.199, 0.168, 0.168, "ffffff", 0.041)
        patch(side + "Glint", x + 0.21, 4.73, 0.081, 0.081, "e4f7ff", 0.041)
    patch("Mouth", 0, 4.455, 0.812, 0.802, "452238", 0.025, "smile")
    patch("Tongue", 0, 3.755, 0.54, 0.276, "ff7383", 0.048, "tongue")
