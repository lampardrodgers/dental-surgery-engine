"""Cross-check the shipped GLBs independently of the analytic generators.

Run after generating all teeth, the CT specimen and the full arch. Geometry
is expressed in illustration coordinates. Tolerances describe these assets.
"""

import json
from itertools import combinations
from pathlib import Path

import manifold3d as m
import numpy as np
import trimesh

MODELS = Path("public/models")


def solid(mesh):
    assert mesh.is_volume
    shape = m.Manifold(
        m.Mesh(
            np.ascontiguousarray(mesh.vertices, dtype="f"),
            np.ascontiguousarray(mesh.faces, dtype="u4"),
        )
    )
    assert not shape.is_empty(), shape.status()
    return shape


def contains(body, vertices):
    # A skew ray avoids the horizontal/vertical seams of the illustrated
    # contours. Each ray ends beyond the bounding box of either jaw.
    d = np.array([91.37, 1.28, 0.943])
    return all(len(body.ray_cast(p, p + d)) % 2 for p in vertices)


def tooth(path):
    g = trimesh.load_scene(path, process=False).geometry
    for layer in ["Enamel", "Dentin", "Cementum", "PulpSpace"]:
        mesh = g[layer]
        assert (
            mesh.is_volume and len(mesh.split(only_watertight=False, repair=False)) == 1
        ), (path, layer)
    chamber = solid(g["PulpSpace"])
    tubes = []
    for name in ["Nerve", "Artery", "Vein"]:
        vessel = g[name]
        assert contains(chamber, vessel.vertices), (path, name, "outside pulp")
        tubes.append(solid(vessel))
    for a, b in combinations(tubes, 2):
        assert a.min_gap(b, 0.01) > 0, (path, "intersecting channels")
    if path.stem in {"16", "17", "18", "26", "27", "28"}:
        width, _, depth = g["Enamel"].extents
        assert width < depth, (path, "crown aspect")


def arches():
    scene = trimesh.load_scene(MODELS / "arches.glb", process=False)
    assert len(scene.graph.nodes_geometry) == 34

    def local(name, group):
        mat, key = scene.graph.get(name, frame_from=group)
        assert np.linalg.det(scene.graph[name][0][:3, :3]) > 0, name
        return scene.geometry[key].copy().apply_transform(mat)

    jaws = []
    for prefix, start, sign in [("Upper", 11, 1), ("Lower", 31, -1)]:
        jaw = prefix + "Arch"
        gum = solid(local("Gingiva_" + prefix, jaw))
        row = []
        for i in range(16):
            code = start + i // 8 * 10 + i % 8
            tooth = local("FDI_" + str(code), jaw)
            p = tooth.vertices
            root = p[sign * p[:, 1] > 9.5]
            assert len(root) > 100 and contains(gum, root), (code, "exposed root")
            row.append(solid(tooth))
        assert all(a.min_gap(b, 0.1) > 0.015 for a, b in combinations(row, 2)), jaw
        jaws.append(row)
    upper, lower = jaws
    assert upper[0].bounding_box()[5] - lower[8].bounding_box()[5] > 1
    gap = np.array([[a.min_gap(b, 0.6) for a in upper] for b in lower])
    nearest = np.r_[gap.min(axis=0), gap.min(axis=1)]
    assert nearest.min() > 0.02 and nearest.max() < 0.35, nearest
    print(
        "32 teeth, positive transforms, covered roots. Closure range",
        nearest.min(),
        nearest.max(),
    )


if __name__ == "__main__":
    traits = json.loads(Path("src/dental-data.json").read_text())
    paths = [MODELS / (k + ".glb") for k in ["pearl", "cutaway", "scan"]]
    for key in traits:
        for code in [int(key), int(key) + 10]:
            if code != 37:
                paths.append(MODELS / "teeth" / f"{code}.glb")
    for path in paths:
        tooth(path)
    print(len(paths), "single-teeth assets, all tissues and paths checked")
    arches()
