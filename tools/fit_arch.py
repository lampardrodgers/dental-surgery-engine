"""Seat the actual decimated surfaces, once, before either renderer runs.

Fit one side of a symmetric teaching arch. +X is distal, +Z facial. Spacing
and a small closure clearance make adjacent teeth independently selectable.
The result is an illustration, not a patient occlusion model.
"""

import gzip
import json
from math import cos, degrees, sin
from pathlib import Path

import manifold3d as m
import numpy as np


def surfaces(data):
    result = {}
    i = 0
    while i < len(data):
        key, count, n = map(int, np.frombuffer(data, "<u2", count=3, offset=i))
        v = (
            np.frombuffer(data, "<i2", count=count * 3, offset=i + 6)
            .astype("f")
            .reshape(-1, 3)
            / 2048
        )
        f = (
            np.frombuffer(data, "<u2", count=n, offset=i + 6 + 6 * count)
            .astype("u4")
            .reshape(-1, 3)
        )
        i += 6 + 6 * count + 2 * n
        mesh = m.Manifold(m.Mesh(v, f))
        if mesh.is_empty():
            raise ValueError(f"Open tooth {key}: {mesh.status()}")
        result[key] = mesh
    return result


def arrange(data, traits):
    shapes = surfaces(data)

    def seat(upper, lifts):
        radius, front = (27.6, 26.0) if upper else (25.6, 24.0)
        bend = 1.415
        row = []
        solids = []
        center = 0.0
        for i, lift in enumerate(lifts, 1):
            key = (10 if upper else 30) + i
            tooth = shapes[key]
            x0, _, _, x1, y1, _ = tooth.bounding_box()
            span = traits[key]["span"]
            sx = span / (x1 - x0)
            sy = 1.12 if i <= 3 else 1.035
            sz = sx * (0.91 if i <= 3 else 1.0)
            y = -y1 * sy + lift
            scale = [sx, sy, sz]
            tooth = tooth.scale(scale)
            # Bisection in arc length uses triangle clearance, including the
            # mirrored central incisor. Nominal mesiodistal width alone is
            # insufficient on a curve or beside a slanted molar.
            lo, hi = center, center + 14
            for _ in range(16):
                s = (lo + hi) / 2
                a = min(s / radius, bend)
                run = max(0, s - radius * a)
                x = radius * sin(a) + run * cos(a)
                z = front + radius * (cos(a) - 1) - run * sin(a)
                obj = tooth.rotate([0, degrees(a), 0]).translate([x, y, z])
                prev = solids[-1] if solids else obj.mirror([1, 0, 0])
                if obj.min_gap(prev, 0.25) < (0.073 if solids else 0.097):
                    lo = s
                else:
                    hi = s
            center = s
            solids.append(obj)
            row.append(
                dict(
                    at=round(center, 4),
                    y=round(float(y), 4),
                    scale=[round(v, 6) for v in scale],
                )
            )
        profile = dict(
            radius=radius,
            front=front,
            bend=bend,
            end=round(center + span * 0.5, 4),
            seats=row,
        )
        return profile, solids

    # Keep both occlusal planes balanced while approaching the opposing
    # cusps. Bound the incisor overlap and leave room for individual shapes.
    lifts = np.zeros(16)
    for step in range(7):
        top, u = seat(True, lifts[:8])
        bottom, l = seat(False, lifts[8:])
        gap = np.array([[a.mirror([0, 1, 0]).min_gap(b, 3.0) for b in l] for a in u])
        nearest = np.r_[gap.min(axis=1), gap.min(axis=0)]
        lifts = np.clip(
            lifts + np.clip((nearest - 0.116) * 0.58, -0.67, 0.46), -0.38, 1.12
        )
    if min(nearest) < 0.06 or max(nearest) > 0.35:
        raise ValueError(f"Check opposing surfaces: {nearest}")
    return dict(upper=top, lower=bottom)


if __name__ == "__main__":
    traits = json.loads(Path("src/dental-data.json").read_text())
    profile = arrange(
        gzip.decompress(Path("public/models/arch.bin.gz").read_bytes()),
        {int(k): v for k, v in traits.items()},
    )
    Path("src/arch-layout.json").write_text(json.dumps(profile, indent=2) + "\n")
