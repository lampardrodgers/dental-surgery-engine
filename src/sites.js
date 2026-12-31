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
    const side = Math.abs(normal[0]) > 0.8 ? [0, 0, 1] : [normal[2] < -0.1 ? -1 : 1, 0, 0]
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
  const apex = near.at(-1)
  return { main, side, root, front, apex, paths, profile: d, base }
}

// Make the critical geometry available to both the renderer and the guide.
export function focus(sites, fx = {}) {
  if (fx.site === 1) return sites.side
  if (fx.site === 2) return sites.root
  return sites.main
}
