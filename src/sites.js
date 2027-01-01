import { info } from './dentition.js'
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
    highest = main.point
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
        top = Math.max(top, y)
      }
    }
  }
  // Sample the outermost boundary instead of assuming a circular neck.
  // The center may be hollow or may pass through an already open cavity.
  function surfaceAt(angle, y) {
    const normal = [Math.sin(angle), 0, Math.cos(angle)]
    let r = 8.8
    while (r > 0 && sample([normal[0] * r, y, normal[2] * r]) < 0) r -= pitch * 0.6
    return { point: [normal[0] * r, y, normal[2] * r], normal }
  }
  function frontAt(x, y) {
    for (let z = 6.5; z > 0; z -= pitch) if (sample([x, y, z]) >= 0) return z
    return 0
  }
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
    surfaceAt,
    frontAt,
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
  const angle = sweepAngle(t)
  if (tool === 'prepare') {
    const height = 4.8 + 0.98 * Math.sin(8 * angle)
    const { point, normal } = sites.surfaceAt(angle, height)
    return { point: along(point, normal, -0.24), normal }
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
  return {
    point: along(edge.point, edge.normal, tool === 'scaler' ? 0.16 : 0.025),
    normal: edge.normal,
  }
}
