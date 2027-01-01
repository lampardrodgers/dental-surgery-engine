"""Original illustrated permanent molar. One mesial root with two canals,
one distal root with one canal, and four pulp horns. Not scan geometry.
"""

import gzip
from pathlib import Path

import numpy as np

out = Path("public/models")


def union(a, b, r):
    return np.minimum(a, b) - np.maximum(r - np.abs(a - b), 0) ** 2 / (4 * r)


def ell(x, y, z, a, b, c, n=2):
    return (
        (np.abs(x / a) ** n + np.abs(y / b) ** n + np.abs(z / c) ** n) ** (1 / n) - 1
    ) * np.minimum(np.minimum(a, b), c)


def center(y, sign):
    """Signed root position in crown-up coordinates (+X distal)."""
    t = np.clip((2.2 - y) / 9.6, 0, 1)
    if sign < 0:
        # Keep the two soft lobes separated, then turn the tip distally.
        return -2.52 + 0.39 * t - 1.09 * np.sin(np.pi * t)
    return 2.52 + 1.65 * t + 0.22 * np.sin(t * 4.7)


def canal_z(y, side):
    t = np.clip((2.35 - y) / 9.9, 0, 1)
    return side * (1.28 - 0.72 * t**2)


def cervical_layers(s, x, y, z, a, b, curvature, slope, limit, base=1.78):
    """A smooth proximal arch and a tapered, continuous cervical junction.

    Blend the two shells over a short collar. The enamel thins to zero
    against the cementum. Both can never vanish on the same surface sample.
    The renderer and exported solids use the same enamel-first partition.
    """
    u, v = x / a, z / b
    proximal = u**2 / (u**2 + v**2 + 0.035)
    cej = base + (curvature - 0.15 * u) * proximal - 0.055 * v
    h = y - cej
    thickness = slope * h + 0.17 * (1 - np.exp(-np.maximum(h, 0) / 0.59))
    enamel = np.maximum(-s - np.minimum(thickness, limit), -h)
    t = np.clip(h / 0.83, 0, 1)
    cement = (1 - t * t * (3 - 2 * t)) * (0.18 + 0.11 * np.clip((2 - y) / 9, 0, 1))
    return enamel, cement


def tissue(x, y, z):
    # A clover-shaped crown. Two unequal grooves gently split the four cusps.
    top = np.clip((y - 4.4) / 3.2, 0, 1)
    valley = 0.76 * np.exp(-(((x + 0.12 * np.sin(z * 1.5)) / 1.90) ** 2))
    valley = valley + 0.78 * np.exp(-(((z - 0.16 * np.sin(x)) / 1.19) ** 2))
    valley += 0.11 * np.exp(-(((z - 0.15 * np.sin(x)) / 0.27) ** 2))
    relief = top * (valley + 0.038 * x + 0.034 * z)
    left = ell(x + 2.68, y - 4.87 + relief, z, 4.38, 4.64, 5.45, 2.15)
    right = ell(x - 2.68, y - 4.87 + relief, z, 4.38, 4.64, 5.45, 2.15)
    crown = union(left, right, 1.66)
    # A convex front leaves room for the enamel decoration.
    front = ell(x, y - 4.28, z - 2.27, 5.99, 3.59, 3.41, 2.14)
    crown = union(crown, front, 0.92)
    neck = ell(x, y - 1.64, z, 5.63, 3.15, 4.58, 2.27)
    s = union(crown, neck, 1.16)
    t = np.clip((1.5 - y) / 8.95, 0, 1)
    w = 2.76 - 0.92 * t**1.25
    d = 3.90 - 1.65 * t**1.27
    for sign in [-1, 1]:
        dx = x - center(y, sign)
        h = np.minimum(y + 5.48 - (sign * 0.09), 0) + np.maximum(y - 0.79, 0)
        root = ell(dx, h, z, w, w, d - sign * 0.17, 2.0)
        s = union(s, root, 1.52)
    # Thin at the neck, thickest at the cusps. e<0 identifies enamel.
    e, c = cervical_layers(s, x, y, z, 7.07, 5.71, 0.74, 0.24, 1.69)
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
        dz = z - canal_z(y, side)
        u = x - center(y, sign)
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


def decoration(scene, surface, scale=1.0, eye_height=4.61, detail=20):
    """Separate curved decals on the enamel. The anatomical solids are untouched."""
    import trimesh
    from scipy.ndimage import map_coordinates

    def patch(name, cx, cy, rx, ry, color, depth, kind="ellipse"):
        theta = np.linspace(0, 2 * np.pi, 64, endpoint=False)
        rings = np.linspace(0.05, 1, detail)[:, None]
        x = rx * rings * np.cos(theta)
        y = ry * rings * np.sin(theta)
        if kind == "smile":
            y = np.minimum(y, -0.135 + 0.274 * x * x)
        if kind == "streak":
            x += 0.29 * y
        if kind == "tongue":
            y = np.maximum(
                y, -0.72 * np.sqrt(np.maximum(0, 1 - (x / 0.81) ** 2)) + 0.70
            )
        x = x.ravel() + cx
        y = y.ravel() + cy
        x *= scale
        y = (y - 4.61) * scale + eye_height
        lo = np.full_like(x, 0.3)
        hi = np.full_like(x, 6.45)
        resolution = surface.shape[0] / 19.2
        for _ in range(15):
            z = (lo + hi) / 2
            index = [
                (10.9 - y) * resolution - 0.5,
                (7.5 + x) * resolution - 0.5,
                (6.5 - z) * resolution - 0.5,
            ]
            mask = map_coordinates(surface, index, order=1) < 0
            lo = np.where(mask, z, lo)
            hi = np.where(mask, hi, z)
        assert lo.min() > 0.31, name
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
        x = sign * 2.48
        patch(side + "Blush", sign * 3.66, 3.68, 0.81, 0.414, "ff9cac", 0.019)
        for k in range(3):
            patch(
                side + "BlushLight" + str(k),
                sign * (3.66 + (k - 1) * 0.21),
                3.695,
                0.047,
                0.115,
                "ffded5",
                0.04,
                "streak",
            )
        patch(side + "Eye", x, 4.655, 0.74, 0.856, "211f3c", 0.025)
        patch(side + "Iris", x, 4.177, 0.462, 0.235, "506590", 0.041)
        patch(side + "Light", x - 0.213, 4.947, 0.234, 0.234, "ffffff", 0.057)
        patch(side + "Glint", x + 0.252, 4.445, 0.118, 0.118, "e4f7ff", 0.057)
        patch(side + "Spark", x + 0.19, 5.115, 0.067, 0.067, "dcf4ff", 0.057)
    patch("Mouth", 0, 4.30, 0.81, 0.725, "43203a", 0.025, "smile")
    patch("Tongue", 0, 3.60, 0.592, 0.326, "ff7594", 0.045, "tongue")
