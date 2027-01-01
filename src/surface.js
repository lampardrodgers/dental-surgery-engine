// Mirror scan() in tooth.glsl, including texel centres and handedness.
// Nearest-voxel searches make a moving instrument hop one row at a time.
export function toothSurface(data, profile, pitch) {
  const nx = Math.round(15 / pitch)
  const nz = Math.round(13 / pitch)
  const row = 4 * nz
  const plane = nx * row
  const factor = 1 / pitch
  function distance(x, y, z, channel = 0) {
    const j = (7.5 + x * profile.sign) * factor - 0.5
    const i = (6.5 - z) * factor - 0.5
    const k = (10.9 - y) * factor - 0.5
    if (i < 0 || j < 0 || k < 0 || i >= nz - 1 || j >= nx - 1 || k >= data.length / plane - 1)
      return 0.79
    const c = Math.floor(i),
      r = Math.floor(j),
      h = Math.floor(k)
    const a = i - c,
      b = j - r,
      t = k - h
    const p = h * plane + r * row + c * 4 + channel,
      q = p + plane
    const low =
      (data[p] * (1 - a) + data[p + 4] * a) * (1 - b) +
      (data[p + row] * (1 - a) + data[p + row + 4] * a) * b
    const high =
      (data[q] * (1 - a) + data[q + 4] * a) * (1 - b) +
      (data[q + row] * (1 - a) + data[q + row + 4] * a) * b
    return (low * (1 - t) + high * t - 128) * 0.00625
  }

  // Intersect the outermost level set. A crown may have multiple peaks.
  // Explicitly distinguish a miss from a real crossing at the origin.
  function crossing(field, outside, inside = 0) {
    let r = outside
    for (let i = 0; i < 340 && r >= inside; i++) {
      const e = field(r)
      if (e <= 0) {
        let hi = outside
        for (let j = 0; j < 7; j++) {
          const mid = (hi + r) * 0.5
          if (field(mid) > 0) hi = mid
          else r = mid
        }
        return (r + hi) * 0.5
      }
      outside = r
      r -= Math.max(0.026, e * 0.75)
    }
    return null
  }
  const topAt = (x, z, inset = 0) => crossing((y) => distance(x, y, z) + inset, 10.9, 1.8)
  const sideAt = (y, z) => crossing((x) => distance(x, y, z), 7.5)
  function surfaceAt(angle, y, inset = 0) {
    const dx = Math.sin(angle),
      dz = Math.cos(angle)
    const r =
      crossing((s) => distance(s * dx, y, s * dz) + inset, 8.8) ??
      (inset ? crossing((s) => distance(s * dx, y, s * dz), 8.8) : null) ??
      0
    return { point: [r * dx, y, r * dz], normal: [dx, 0, dz] }
  }
  return { distance, topAt, sideAt, crossing, surfaceAt }
}
