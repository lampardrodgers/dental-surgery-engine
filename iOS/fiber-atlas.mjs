// Reuse the continuous tubes already authored for the downloadable GLBs.
// tools/bundles.py uses 12 vertices per ring, tools/dentition.py uses 9.
// Read the triangle connections as well as the rings: joining two consecutive
// *branches* would draw a fictitious strand across the pulp chamber.
import { readFileSync } from 'node:fs'
import { gzipSync, gunzipSync } from 'node:zlib'

export function tubeSegments(file) {
  const bytes = readFileSync(file)
  const end = 20 + bytes.readUInt32LE(12)
  const { accessors, bufferViews, meshes } = JSON.parse(bytes.toString('utf8', 20, end))
  const ring = /(?:pearl|scan)\.glb$/.test(file) ? 12 : 9
  const array = (id, components, format, Type) => {
    const a = accessors[id],
      view = bufferViews[a.bufferView]
    if (a.componentType !== format || view.byteStride || view.buffer !== 0)
      throw Error('Unexpected tube layout in ' + file)
    return new Type(
      bytes.buffer,
      bytes.byteOffset + end + 8 + (view.byteOffset || 0) + (a.byteOffset || 0),
      a.count * components,
    )
  }
  const segments = []
  for (const [channel, name] of ['Artery', 'Vein', 'Nerve'].entries()) {
    const mesh = meshes.find((m) => m.name === name)
    if (mesh?.primitives.length !== 1) throw Error('Missing ' + name + ' in ' + file)
    const part = mesh.primitives[0]
    const positions = array(part.attributes.POSITION, 3, 5126, Float32Array)
    const triangles = array(part.indices, 1, 5125, Uint32Array)
    const count = positions.length / (3 * ring)
    if (!Number.isInteger(count)) throw Error('Incomplete tube in ' + file)
    const connected = new Uint8Array(count)
    for (let i = 0; i < triangles.length; i += 3) {
      const a = Math.floor(triangles[i] / ring)
      const b = Math.floor(triangles[i + 1] / ring)
      const c = Math.floor(triangles[i + 2] / ring)
      const span = Math.max(a, b, c) - Math.min(a, b, c)
      if (span > 1) throw Error('Reordered tube rings in ' + file)
      if (span) connected[Math.max(a, b, c)] = 1
    }
    let prior
    for (let n = 0; n < count; n++) {
      const start = 3 * ring * n
      let x = 0,
        y = 0,
        z = 0
      for (let j = start; j < start + 3 * ring; j += 3) {
        x += positions[j]
        y += positions[j + 1]
        z += positions[j + 2]
      }
      x /= ring
      y /= ring
      z /= ring
      const radius = Math.hypot(
        positions[start] - x,
        positions[start + 1] - y,
        positions[start + 2] - z,
      )
      if (!(radius > 0.009 && radius < 0.16)) throw Error('Invalid tube radius in ' + file)
      // A sub-voxel tip must remain continuous through trilinear interpolation.
      const current = [x, y, z, Math.max(0.021, radius)]
      if (connected[n]) segments.push([channel, prior, current])
      prior = current
    }
  }
  return segments
}

// 0.2 model units per page. Only pages near a curve carry the 0.02 detail
// grid. Neighbouring pages share one row of samples at each face so hardware
// interpolation is continuous without blending unrelated pages in the atlas.
const size = [64, 72, 52]
const origin = [-6.4, -8.4, -4.2]
const side = 11,
  width = 16 * side
const radius = Math.sqrt(3) * 0.1
const tissueBytes = 192 * 150 * 130 * 4

export function bakeFibers(segments) {
  const [nx, ny, nz] = size
  const pages = Buffer.alloc(nx * ny * nz * 4, 255)
  const near = new Map()
  for (const [channel, a, b] of segments) {
    const x = a[0] - origin[0],
      y = a[1] - origin[1],
      z = a[2] - origin[2]
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2]
    const inv = 1 / (dx * dx + dy * dy + dz * dz)
    if (!Number.isFinite(inv)) continue
    const r = Math.max(a[3], b[3])
    const limit = 0.5 + radius + r
    const x0 = Math.max(0, Math.floor((x + Math.min(dx, 0) - limit) * 5)),
      x1 = Math.min(nx - 1, Math.floor((x + Math.max(dx, 0) + limit) * 5))
    const y0 = Math.max(0, Math.floor((y + Math.min(dy, 0) - limit) * 5)),
      y1 = Math.min(ny - 1, Math.floor((y + Math.max(dy, 0) + limit) * 5))
    const z0 = Math.max(0, Math.floor((z + Math.min(dz, 0) - limit) * 5)),
      z1 = Math.min(nz - 1, Math.floor((z + Math.max(dz, 0) + limit) * 5))
    const segment = { x, y, z, dx, dy, dz, inv, channel, r: a[3], dr: b[3] - a[3] }
    for (let k = z0; k <= z1; k++)
      for (let j = y0; j <= y1; j++)
        for (let i = x0; i <= x1; i++) {
          const u = (i + 0.5) * 0.2 - x,
            v = (j + 0.5) * 0.2 - y,
            w = (k + 0.5) * 0.2 - z
          const t = Math.max(0, Math.min(1, (u * dx + v * dy + w * dz) * inv))
          // Combine two conservative tests for the distance from this
          // brick to the tapered segment. The box bound is tighter at a
          // face, the circumscribed sphere is tighter along a diagonal.
          const ax = Math.max(0, Math.abs(u - dx * 0.5) - Math.abs(dx) * 0.5 - 0.1)
          const ay = Math.max(0, Math.abs(v - dy * 0.5) - Math.abs(dy) * 0.5 - 0.1)
          const az = Math.max(0, Math.abs(w - dz * 0.5) - Math.abs(dz) * 0.5 - 0.1)
          const dist =
            Math.max(
              Math.sqrt((u - t * dx) ** 2 + (v - t * dy) ** 2 + (w - t * dz) ** 2) - radius,
              Math.sqrt(ax * ax + ay * ay + az * az),
            ) - r
          const index = 4 * ((k * ny + j) * nx + i)
          // A lower bound across the entire page lets the ray skip empty space.
          pages[index + 3] = Math.min(pages[index + 3], Math.max(0, Math.floor(dist * 510)))
          if (dist > 0.128) continue
          let bin = near.get(index)
          if (!bin) near.set(index, (bin = { i, j, k, lines: [] }))
          bin.lines.push(segment)
        }
  }
  // A full voxel diagonal plus the normal stencil fits inside this guard.
  const filled = [...near].filter(([p]) => pages[p + 3] < 23)
  const depth = side * Math.ceil(filled.length / 256)
  if (!depth || depth > 256) throw Error('Invalid dental fiber atlas size')
  const atlas = Buffer.alloc(width * width * depth * 3, 255)
  for (const [id, [index, cell]] of filled.entries()) {
    const bx = (id % 16) * side,
      by = (Math.floor(id / 16) % 16) * side,
      bz = Math.floor(id / 256) * side
    pages.set([bx, by, bz, 0], index)
    for (const { x, y, z, dx, dy, dz, r, dr, inv, channel } of cell.lines) {
      for (let k = 0; k < side; k++) {
        const w = (cell.k * 10 + k) * 0.02 - z
        for (let j = 0; j < side; j++) {
          const v = (cell.j * 10 + j) * 0.02 - y
          let p = 3 * (((bz + k) * width + by + j) * width + bx) + channel
          for (let i = 0; i < side; i++, p += 3) {
            const u = (cell.i * 10 + i) * 0.02 - x
            const t = Math.max(0, Math.min(1, (u * dx + v * dy + w * dz) * inv))
            const dist =
              Math.sqrt((u - t * dx) ** 2 + (v - t * dy) ** 2 + (w - t * dz) ** 2) - r - t * dr
            const value = Math.max(0, Math.round(dist * 1000) + 128)
            if (value < atlas[p]) atlas[p] = value
          }
        }
      }
    }
  }
  // Preserve sub-voxel distances throughout the surface and normal
  // stencil. Coarser positive values only affect empty-space traversal;
  // round them down, so compression can never jump over a fine branch.
  for (let i = 0; i < atlas.length; i++) {
    if (atlas[i] < 80) atlas[i] = 80
    if (atlas[i] > 176) atlas[i] = 176 + Math.floor((atlas[i] - 176) / 26) * 26
  }
  return { pages, atlas, depth }
}

export function packModel(volume, model) {
  const packed = gunzipSync(readFileSync(volume))
  if (packed.length !== tissueBytes + 144 * 128 * 100 * 3)
    throw Error('Invalid tissue volume: ' + volume)
  const { pages, atlas } = bakeFibers(tubeSegments(model))
  return gzipSync(Buffer.concat([packed.subarray(0, tissueBytes), pages, atlas]), { level: 6 })
}
