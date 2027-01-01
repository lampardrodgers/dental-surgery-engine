import { DataTexture, RGBAFormat } from 'three'

// Build a conservative occupancy grid once from the original distance field.
// One byte per 0.8-unit block, with a guard wider than the sampling stride.
// This is never used to shade or pick: the full resolution volume still does that.
const voxel = 0.8
export function occupiedCells({ full, half }) {
  const pitch = half ? 0.1 : 0.05
  const stride = half ? 1 : 2
  const nx = 15 / pitch,
    ny = Math.round(19.2 / pitch),
    nz = 13 / pitch
  const bins = new Uint8Array(19 * 24 * 17)
  // Our orthographic camera's screen-right axis has no Y component. Keep
  // the two Z extremes of each X column for a tight, cheap screen edge.
  const near = new Int16Array(nx).fill(nz)
  const far = new Int16Array(nx).fill(-1)
  for (let k = 0; k < ny; k += stride) {
    const slab = Math.floor((k * pitch) / voxel) * 19
    for (let i = 0; i < nx; i += stride) {
      const row = (slab + Math.floor((i * pitch) / voxel)) * 17
      let q = (k * nx + i) * nz * 4
      for (let j = 0; j < nz; j += stride, q += 4 * stride) {
        if (full[q] >= 160) continue
        if (full[q] < 128) {
          near[i] = Math.min(near[i], j)
          far[i] = Math.max(far[i], j)
        }
        const at = row + Math.floor((j * pitch) / voxel)
        bins[at] |= 1 | (full[q + 2] < 176 ? 2 : 0)
      }
    }
  }
  const cells = []
  for (let k = 0; k < 24; k++)
    for (let i = 0; i < 19; i++)
      for (let j = 0; j < 17; j++) {
        const bits = bins[(k * 19 + i) * 17 + j]
        if (bits)
          cells.push(
            (i + 0.5) * voxel - 7.5,
            10.9 - (k + 0.5) * voxel,
            6.5 - (j + 0.5) * voxel,
            bits,
          )
      }
  const outline = []
  for (let i = 0; i < nx; i += stride) {
    if (far[i] < 0) continue
    outline.push(
      (i + 0.5) * pitch - 7.5,
      6.5 - (far[i] + 0.5) * pitch,
      6.5 - (near[i] + 0.5) * pitch,
    )
  }
  return { cloud: new Float32Array(cells), outline: new Float32Array(outline) }
}

// Project occupied blocks onto a very small screen grid. Each tile holds a
// conservative near and far bound. Empty tiles skip the ray completely, and
// occupied tiles bypass empty space in front of and behind the real geometry.
export function envelope() {
  const tile = 16
  let map, sw, sh, stamp, cloud, outline, rect
  function build(volumes) {
    const cells = occupiedCells(volumes)
    cloud = cells.cloud
    outline = cells.outline
    stamp = null
  }
  function toothSpan(right, sign, xLimit, zLimit) {
    let low = 0,
      high = 0
    for (let i = 0; i < outline.length; i += 3) {
      const x = outline[i] * sign
      const back = outline[i + 1]
      if (x > xLimit || back > zLimit) continue
      const start = right.x * x + right.z * back
      const end = right.x * x + right.z * Math.min(zLimit, outline[i + 2])
      low = Math.min(low, start, end)
      high = Math.max(high, start, end)
    }
    return [low - 0.08, high + 0.08]
  }
  function project(cam, sign, split, key, width, height, ratio, clipPlane = null) {
    const w = Math.ceil(width / tile),
      h = Math.ceil(height / tile)
    if (!map || sw !== w || sh !== h) {
      map?.dispose()
      map = new DataTexture(new Uint8Array(w * h * 4), w, h, RGBAFormat)
      sw = w
      sh = h
      stamp = null
    }
    if (stamp === key) return map
    const bytes = map.image.data
    bytes.fill(0)
    const { center, right, up, forward, compact } = cam
    const unit = (cam.unit * ratio) / tile
    const radius = voxel * 0.5 + 0.14
    const size = (a) => (Math.abs(a.x) + Math.abs(a.y) + Math.abs(a.z)) * radius
    const rx = unit * size(right) + 0.16,
      ry = unit * size(up) + 0.16,
      rz = size(forward) + 0.24
    const pnx = clipPlane ? clipPlane[0] : 0,
      pny = clipPlane ? clipPlane[1] : 0,
      pnz = clipPlane ? clipPlane[2] : 0,
      pw = clipPlane ? clipPlane[3] : 0
    const pPad = clipPlane ? (Math.abs(pnx) + Math.abs(pny) + Math.abs(pnz)) * radius + 0.08 : 0
    let l = w,
      bottom = h,
      r = -1,
      top = -1
    function draw(ox, oy, soft) {
      for (let i = 0; i < cloud.length; i += 4) {
        if (soft && cloud[i + 3] < 2) continue
        const wx = cloud[i] * sign + ox,
          wy = cloud[i + 1] + oy,
          wz = cloud[i + 2]
        if (clipPlane && pnx * wx + pny * wy + pnz * wz - pw > pPad) continue
        const x = wx - center.x,
          y = wy - center.y,
          z = wz - center.z
        const u = (0.5 * width) / tile + (right.x * x + right.z * z) * unit
        const v = (0.5 * height) / tile + (up.x * x + up.y * y + up.z * z) * unit
        if (u + rx < 0 || u - rx >= w || v + ry < 0 || v - ry >= h) continue
        const x0 = Math.max(0, Math.floor(u - rx)),
          x1 = Math.min(w - 1, Math.floor(u + rx))
        const y0 = Math.max(0, Math.floor(v - ry)),
          y1 = Math.min(h - 1, Math.floor(v + ry))
        l = Math.min(l, x0)
        bottom = Math.min(bottom, y0)
        r = Math.max(r, x1)
        top = Math.max(top, y1)
        const depth = forward.x * x + forward.y * y + forward.z * z
        const a = Math.max(0, Math.min(255, Math.ceil(128 + 4 * (rz + depth))))
        const b = Math.max(0, Math.min(255, Math.ceil(128 + 4 * (rz - depth))))
        for (let j = y0; j <= y1; j++) {
          const last = 4 * (j * w + x1)
          for (let p = 4 * (j * w + x0); p <= last; p += 4) {
            if (bytes[p] < a) bytes[p] = a
            if (bytes[p + 1] < b) bytes[p + 1] = b
            if (cloud[i + 3] > 1) {
              if (bytes[p + 2] < a) bytes[p + 2] = a
              if (bytes[p + 3] < b) bytes[p + 3] = b
            }
          }
        }
      }
    }
    if (!split) draw(0, 0, false)
    else if (compact) {
      draw(-8 * split, 6 * split, false)
      draw(8 * split, 10 * split, false)
      draw(8 * split, -10 * split, false)
      draw(-8 * split, -10 * split, true)
    } else {
      draw(-23.4 * split, -5 * split, false)
      draw(-7.8 * split, 0, false)
      draw(23.4 * split, 0, false)
      draw(7.8 * split, 0, true)
    }
    rect =
      r < l || top < bottom
        ? [0, 0, 0, 0]
        : [
            l * tile,
            bottom * tile,
            Math.max(0, Math.min(width, (r + 1) * tile) - l * tile),
            Math.max(0, Math.min(height, (top + 1) * tile) - bottom * tile),
          ]
    map.needsUpdate = true
    stamp = key
    return map
  }
  return {
    build,
    toothSpan,
    project,
    get rect() {
      return rect
    },
  }
}
