// Invalidated pixels are computed in tooth coordinates, then projected
// through the same orthographic lens as the volume. All bounds are padded
// for the normal stencil (.105), occlusion (.7) and trilinear sampling.
import {
  bedRadius,
  fixtureRadius,
  fixtureLift,
  postLift,
  capLift,
  ceramicLift,
  removal,
} from './oral-motion.js'
import { focus, along } from './sites.js'

function bounds(points, pad) {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity]
  for (const p of points)
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], p[k] - pad)
      hi[k] = Math.max(hi[k], p[k] + pad)
    }
  return { lo, hi }
}

function siteBounds(sites, fx) {
  const s = focus(sites, fx)
  const end = along(s.point, s.normal, -Math.max(s.length, s.wall))
  return bounds([s.point, end], s.radius * 1.4 + 1.2)
}

const rootFields = ['clean', 'rinse', 'dry', 'fill']
function roots(a, b, sites) {
  const points = []
  for (let i = 0; i < sites.paths.length; i++) {
    if (rootFields.some((f) => a[f][i] !== b[f][i])) points.push(...sites.paths[i])
  }
  if (!points.length) return null
  const box = bounds(points, 2.44)
  box.hi[1] = sites.paths.length === 1 ? 3.02 : 2.76
  return box
}

// Bound moving components in world coordinates. Include both the departing
// and arriving pose so seeking in reverse cannot leave stale depth or IDs.
function oralRegion(prev, next, sites, keys) {
  const [x, z] = bedRadius(sites)
  const radial = (r, low, high) => ({ lo: [-r, low, -r], hi: [r, high, r] })
  const ridge = { lo: [-x - 0.2, -9.6, -z - 0.2], hi: [x + 0.2, 2.8, z + 0.2] }
  if (next.oral === 'extraction') {
    if (changesOnly(keys, ['clot', 'healing', 'release'])) return ridge
    if (keys.includes('extract') || keys.includes('loosen')) {
      const lift = (fx) => removal(fx.loosen, fx.extract).y
      return { lo: [-10, -9.7, -8.2], hi: [17, 12 + Math.max(lift(prev), lift(next)), 8.2] }
    }
    return null
  }
  const r = fixtureRadius(sites)
  if (changesOnly(keys, ['expose'])) return ridge
  if (changesOnly(keys, ['socket', 'integrated'])) return radial(r + 0.96, -7.8, 2.8)
  if (changesOnly(keys, ['fixture']))
    return radial(
      r + 0.91,
      -7.8,
      Math.max(3, fixtureLift(Math.min(prev.fixture, next.fixture)) + 1),
    )
  if (changesOnly(keys, ['cap'])) {
    const upper = capLift(Math.min(prev.cap, next.cap), 0) + 4
    // The gum collar and its highlights close around the healing cap.
    return radial(r + 4.92, -7.8, upper)
  }
  if (changesOnly(keys, ['uncap', 'abutment'])) {
    const top = (fx) =>
      fx.abutment > 0 ? postLift(fx.abutment) + 5.7 : capLift(fx.cap, fx.uncap) + 4
    return radial(r + 0.71, -0.3, Math.max(top(prev), top(next)))
  }
  if (changesOnly(keys, ['ceramic']))
    return {
      lo: [-7.9, 1.2, -6.9],
      hi: [7.9, 11.4 + ceramicLift(Math.min(prev.ceramic, next.ceramic)), 6.9],
    }
  return null
}

export const insideEnvelope = (fx) =>
  !(fx.oral || fx.fragment || fx.apical || fx.gum || fx.calculus)
const changesOnly = (keys, list) => keys.every((k) => list.includes(k))
export function changedRegion(prev, next, sites) {
  if (
    !prev ||
    prev.oral !== next.oral ||
    insideEnvelope(prev) !== insideEnvelope(next) ||
    prev.manual ||
    next.manual ||
    prev.endo !== next.endo ||
    prev.site !== next.site ||
    prev.centered !== next.centered ||
    prev.fragment !== next.fragment
  )
    return null
  const keys = Object.keys({ ...prev, ...next }).filter(
    (k) => JSON.stringify(prev[k]) !== JSON.stringify(next[k]),
  )
  if (!keys.length) return null
  if (next.oral) return oralRegion(prev, next, sites, keys)
  // A moving fragment changes the distance even on rays grazing the
  // far side of the tooth. A new full frame is safer for that case.
  if (keys.includes('fracture')) return null
  if (next.endo && changesOnly(keys, rootFields)) {
    // A file changes the canal shape AND the vessel cut plane. Distance
    // steps can then move on neighbouring roots at the same height.
    if (keys.includes('clean')) return { lo: [-7.6, -8.8, -6.6], hi: [7.6, 3.25, 6.6] }
    return roots(prev, next, sites)
  }
  if (
    changesOnly(keys, [
      'decay',
      'cuts',
      'access',
      'bond',
      'air',
      'baseCure',
      'primer',
      'polish',
      'cure',
      'spray',
      'resin',
    ])
  ) {
    if (!next.endo || !keys.includes('resin')) return siteBounds(sites, next)
  }
  if (next.endo && changesOnly(keys, ['chamber', 'resin', 'cure', 'polish'])) {
    return { lo: [-6.6, -0.65, -6.5], hi: [6.6, 10.9, 6.5] }
  }
  if (changesOnly(keys, ['apical'])) return bounds([sites.apex], 3.32)
  if (changesOnly(keys, ['wear'])) return { lo: [-7.6, 4, -6.6], hi: [7.6, 11, 6.6] }
  if (changesOnly(keys, ['core', 'reduction', 'crown', 'trial', 'temporary', 'cement']))
    return { lo: [-8, 1, -8.65], hi: [11.3, 11.6, 8.65] }
  if (changesOnly(keys, ['gum', 'calculus', 'subgingival', 'buff']))
    return { lo: [-8.3, -9.3, -7.2], hi: [8.3, 6.2, 7.2] }
  // Unknown or global changes intentionally invalidate the whole volume.
  return null
}

export function projectRegion({ lo, hi }, cam, width, height, ratio) {
  const center = lo.map((v, i) => (v + hi[i]) / 2)
  const half = lo.map((v, i) => (hi[i] - v) / 2)
  const extent = (axis) =>
    Math.abs(axis.x) * half[0] + Math.abs(axis.y) * half[1] + Math.abs(axis.z) * half[2]
  const unit = cam.unit * ratio
  const [x, y] = cam.project(center)
  const u = x * ratio,
    v = height - y * ratio
  const rx = unit * extent(cam.right) + 4,
    ry = unit * extent(cam.up) + 4
  const left = Math.max(0, Math.floor(u - rx)),
    bottom = Math.max(0, Math.floor(v - ry))
  return [
    left,
    bottom,
    Math.max(0, Math.min(width, Math.ceil(u + rx)) - left),
    Math.max(0, Math.min(height, Math.ceil(v + ry)) - bottom),
  ]
}
