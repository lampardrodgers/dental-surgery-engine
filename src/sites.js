import { info, sectionDepth } from './dentition.js'
import { toothSurface } from './surface.js'
import { clamp } from './state.js'

export const along = (a, b, t) => a.map((v, i) => v + t * b[i])
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
export const unit = (v) => v.map((n) => n / Math.hypot(...v))
export const cross = ([x, y, z], [i, j, k]) => [y * k - z * j, z * i - x * k, x * j - y * i]

export function canalPoint(path, t) {
  const u = clamp(t, 0, 1) * (path.length - 1)
  const k = Math.floor(u)
  return k >= path.length - 1 ? path.at(-1) : mix(path[k], path[k + 1], u - k)
}
export function canalNames(code) {
  const d = info(code)
  if (d.channels === 1) return ['主根管']
  if (d.channels === 2) return ['颊侧', '腭侧']
  if (d.type >= 30) return ['近颊', '近舌', '远中']
  return d.channels === 4 ? ['近颊一', '近颊二', '远颊', '腭侧'] : ['近颊', '远颊', '腭侧']
}

// Trace out from the actual chamber through dentine and enamel. Distances are
// in stylized model space and must never be interpreted as working lengths.
export function measureSites(data, code) {
  const d = info(code)
  const pitch = data.length === 384 * 300 * 260 * 4 ? 0.05 : 0.1
  const surface = toothSurface(data, d, pitch)
  const paths = d.paths.map((path) => path.map(([x, y, z]) => [d.sign * x, y, z]))
  const front = d.index < 4
  function sample([x, y, z]) {
    const row = Math.floor((7.5 + d.sign * x) / pitch),
      col = Math.floor((6.5 - z) / pitch)
    const k = Math.floor((10.9 - y) / pitch)
    if (row < 0 || col < 0 || k < 0 || row >= 15 / pitch || col >= 13 / pitch) return -1
    const i = ((k * Math.round(15 / pitch) + row) * Math.round(13 / pitch) + col) * 4
    if (i >= data.length || data[i] >= 128) return -1
    if (data[i + 2] < 128) return 3
    if (data[i + 1] < 128) return 0
    return data[i] + data[i + 3] >= 256 ? 2 : 1
  }
  function trace(origin, direction, radius) {
    const normal = unit(direction)
    let length = 0,
      inner = 0,
      pulp = 0
    for (let j = 0; j < 600; j++) {
      const t = j * 0.025
      const kind = sample(along(origin, normal, t))
      if (kind < 0) break
      length = t
      if (kind === 1) inner = t
      if (kind === 3) pulp = t
    }
    const point = along(origin, normal, length)
    const side =
      Math.abs(normal[0]) > 0.8
        ? [0, 0, 1]
        : normal[2] < -0.1
          ? [0, normal[2], -normal[1]]
          : [1, 0, 0]
    const tangent = unit(cross(normal, side))
    const enamel = length - inner
    const wall = length - pulp
    const cavity = Math.min(wall * 0.83, enamel + 0.53 * (wall - enamel))
    return { point, normal, tangent, side, length, enamel, wall, cavity, radius }
  }
  const main = front
    ? trace([0, 2.97, 0], [0, 0.78, -0.97], (0.78 * d.radii[0]) / 3.68)
    : trace([0, 2.66, 0], [0, 1, 0], d.index < 6 ? 1.06 : 1.45)
  const side = trace([0, 3.04, 0], [1, 0.45, 0], (1.24 * d.radii[0]) / 5.6)
  const near = paths[0]
  const base = canalPoint(near, 2.05 / (near[0][1] - near.at(-1)[1]))
  const root = trace(base, [0, 0, 1], 0.96)
  // Locate the true highest cusp in the tilted wear plane. A fixed starting
  // height leaves smaller teeth unchanged for much of a wear animation.
  const nx = Math.round(15 / pitch),
    nz = Math.round(13 / pitch)
  let roof = 0,
    top = 0,
    highest = main.point,
    summit = main.point
  for (let k = 0; k < Math.ceil((10.9 - Math.max(6.9, d.roof - 1)) / pitch); k++) {
    const y = 10.9 - (k + 0.5) * pitch
    if (y + 1 < roof) break
    for (let i = 0; i < nx; i++) {
      const x = ((i + 0.5) * pitch - 7.5) * d.sign
      for (let j = 0, ptr = (k * nx + i) * nz * 4; j < nz; j++, ptr += 4) {
        if (data[ptr] >= 128) continue
        const z = 6.5 - (j + 0.5) * pitch
        const height = y + 0.082 * x + 0.05 * z
        if (height > roof) {
          roof = height
          highest = [x, y, z]
        }
        if (y > top) {
          top = y
          summit = [x, y, z]
        }
      }
    }
  }
  summit[1] = surface.topAt(summit[0], summit[2]) ?? top
  const apex = near.at(-1)
  return {
    main,
    side,
    root,
    front,
    apex,
    paths,
    profile: d,
    base,
    roof,
    top,
    highest,
    summit,
    ...surface,
  }
}

// Make the critical geometry available to both the renderer and the guide.
export function focus(sites, fx = {}) {
  if (fx.site === 1) return sites.side
  if (fx.site === 2) return sites.root
  return sites.main
}

export function rootAngle(paths) {
  // Choose a view that separates canal entrances, including buccal / palatal pairs.
  let best = -Infinity,
    yaw = 0
  for (let i = -20; i <= 20; i++) {
    const a = i * 0.066
    const xs = paths
      .map((path) => path[3][0] * Math.cos(a) - path[3][2] * Math.sin(a))
      .sort((a, b) => a - b)
    const gaps = xs.slice(1).map((x, j) => x - xs[j])
    const score = Math.min(...gaps, 5) - 0.21 * Math.abs(a)
    if (score > best) {
      best = score
      yaw = a
    }
  }
  return yaw
}

// Match the moving front of the preparation or cleaning field in effects.glsl.
export const isSweep = (tool) => ['prepare', 'scaler', 'buff', 'probe', 'margin'].includes(tool)
export const sweepAngle = (t) => -1.35 + 2 * Math.PI * t
export function edgeSite(sites, tool, t) {
  // In effects.swept the active band spans 0.052 of a pass.
  const progress =
    tool === 'prepare' || tool === 'scaler' || tool === 'buff'
      ? clamp((t - 0.026) / 0.948, 0, 1)
      : t
  const angle = sweepAngle(progress)
  if (tool === 'prepare') {
    const height = 4.8 + 0.88 * Math.sin(6 * angle)
    return sites.surfaceAt(angle, height, 0.34)
  }
  if (tool === 'margin') return sites.surfaceAt(angle, 2.22 + 0.054 * Math.sin(8 * angle))
  let y = 2.88,
    edge
  for (let i = 0; i < 3; i++) {
    edge = sites.surfaceAt(angle, y)
    const [x, , z] = edge.point
    y =
      2.88 +
      0.22 * Math.cos(1.34 * x + 0.15 * z) +
      0.06 * z +
      (tool === 'buff'
        ? 0.45 + 0.2 * Math.sin(8 * angle)
        : tool === 'probe'
          ? -0.4 + 0.21 * Math.cos(6 * angle)
          : 0)
  }
  return sites.surfaceAt(angle, y, tool === 'scaler' ? -0.16 : -0.025)
}

// Keep the crack and the restorative core on the same plane as fissure()
// in effects.glsl. The old fixed-point projection missed the ridges of
// some crowns and returned the centre of the tooth on the next frame.
const fissureX = (rx, y, z) =>
  rx * 0.528 - 0.58 * (y - 7.5) - 0.19 * z - 0.068 * Math.sin(7 * y + 3 * z)

const fractureTracks = new WeakMap()
function traceFissure(sites) {
  const [rx, rz] = sites.profile.radii
  const at = (y, z) => [fissureX(rx, y, z), y, z]
  const distance = (y, z) => sites.distance(...at(y, z))
  const roof = (z) => sites.crossing((y) => distance(y, z), 10.9, 2.5) ?? sites.top
  const points = []
  let y = roof(0),
    z = 0,
    peak = 0
  // Follow the actual zero contour in the plane of the fissure. A ray
  // cast per frame can jump from a groove onto the next cusp. Take a
  // short tangent step, then project back to the surface along its normal.
  for (let i = 0; i < 180; i++) {
    if (i && y > points[peak][1]) peak = i
    points.push(at(y, z))
    if (y < Math.max(sites.top - 3, 5.12)) break
    for (let j = 0; j < 4; j++) {
      const a = distance(y + 0.016, z) - distance(y - 0.016, z)
      const b = distance(y, z + 0.016) - distance(y, z - 0.016)
      const g = Math.hypot(a, b) || 0.001
      if (!j) {
        y -= (0.055 * b) / g
        z += (0.055 * a) / g
      } else {
        const k = (distance(y, z) * 0.032) / (g * g)
        y -= a * k
        z -= b * k
      }
    }
  }
  const face = 0.32 * rz
  return { track: points.slice(peak), section: at(roof(face) - 1.12, face) }
}

export function fracturePoint(sites, t) {
  if (!fractureTracks.has(sites)) fractureTracks.set(sites, traceFissure(sites))
  const { track, section } = fractureTracks.get(sites)
  const start = canalPoint(track, t)
  if (t <= 1) return start
  const u = clamp(t - 1, 0, 1)
  const [, y, z] = mix(start, section, u * u * (3 - 2 * u))
  return [fissureX(sites.profile.radii[0], y, z), y, z]
}

// Intersect the same broken cusp as fissure() in the renderer. A fixed
// azimuth can miss the last cusp entirely and snap the needle to x = z = 0.
// Follow an interior strip of the actual repair, from its floor to its tip.
const coreTracks = new WeakMap()
function buildCore(sites) {
  const [rx, rz] = sites.profile.radii
  const points = []
  for (let y = 2.12; y < sites.top + 0.08; y += 0.1) {
    let best = -Infinity,
      point
    for (let i = 0; i <= 18; i++) {
      const z = rz * i * 0.046
      const x = sites.sideAt(y, z)
      if (x === null) continue
      const crack = fissureX(rx, y, z)
      const width = x - crack
      if (width < 0.035) continue
      const score = width - 0.55 * (z - 0.44 * rz) ** 2
      if (score > best) {
        point = [x - 0.46 * width, y, z]
        best = score
      }
    }
    if (point) points.push(point)
  }
  if (!points.length) return [sites.highest]
  const track = points
    .map((p, i) => {
      const near = points.slice(Math.max(0, i - 3), i + 4)
      const avg = (k) => near.reduce((sum, q) => sum + q[k], 0) / near.length
      const y = p[1],
        z = avg(2)
      const edge = sites.sideAt(y, z)
      const crack = fissureX(rx, y, z)
      if (edge === null || edge - crack < 0.12) return null
      const point = [clamp(avg(0), crack + 0.054, edge - 0.054), y, z]
      return sites.distance(...point) < -0.01 ? point : null
    })
    .filter(Boolean)
  return track.length > 1 ? track : points
}
export function corePoint(sites, t) {
  if (!coreTracks.has(sites)) coreTracks.set(sites, buildCore(sites))
  return canalPoint(coreTracks.get(sites), t)
}

// The visible subgingival band is on the cut surface, not the intact
// circumference. Solve for its actual edge on both sides of the tooth.
export function gumEdge(sites, side, depth) {
  let y = 2.57 - depth,
    x,
    z
  for (let i = 0; i < 5; i++) {
    let lo = 0,
      hi = 7.5
    for (let j = 0; j < 14; j++) {
      const mid = (lo + hi) / 2
      const a = mid * side
      if (sites.distance(a, y, sectionDepth(sites.profile, a, y)) > 0.14) hi = mid
      else lo = mid
    }
    x = (lo + hi) * 0.5 * side
    z = sectionDepth(sites.profile, x, y)
    if (i < 4) y = 2.57 + 0.22 * Math.cos(1.34 * x + 0.15 * z) + 0.06 * z - depth
  }
  return [x, y, z]
}
