import { CatmullRomCurve3, Vector3 } from 'three'
import { along } from './sites.js'
import { clamp } from './state.js'

const pathsByTooth = new WeakMap()

// Each channel has a common access through the crown, then its own curve.
// Texture coordinates, the tool tip and the guide refer to this same curve.
// Distances are model positions for the illustration, never clinical lengths.
export function canalRoute(sites, slot) {
  if (!pathsByTooth.has(sites)) pathsByTooth.set(sites, [])
  const routes = pathsByTooth.get(sites)
  if (routes[slot]) return routes[slot]
  const line = sites.paths[slot],
    site = sites.main
  const from = new Vector3(...along(site.point, site.normal, 0.6))
  const hole = new Vector3(...site.point)
  const start = new Vector3(...line[0])
  const turn = start.clone().lerp(hole, 0.2)
  turn.x *= 0.45
  if (!sites.front) turn.z *= 0.42
  const route = new CatmullRomCurve3([from, hole, turn, ...line.map((p) => new Vector3(...p))])
  const count = 160
  const ys = Float32Array.from({ length: count + 1 }, (_, i) => route.getPointAt(i / count).y)
  const uAtHeight = (y) => {
    let a = 0,
      b = count
    while (b - a > 1) {
      const mid = (a + b) >> 1
      if (ys[mid] > y) a = mid
      else b = mid
    }
    return (a + clamp((ys[a] - y) / Math.max(0.00001, ys[a] - ys[b]), 0, 1)) / count
  }
  const floor = sites.paths.length === 1 ? 1.76 : 0.58
  const end = line.at(-1)[1]
  const depth = (t) => uAtHeight(floor + (end - 0.36 - floor) * t)
  routes[slot] = { route, depth }
  return routes[slot]
}

export function insertion(sites, action) {
  const { route, depth } = canalRoute(sites, action.slot)
  const {
    value: t,
    task: { tool },
  } = action
  let reach = t
  if (tool === 'wash') reach = 0.16 * t
  if (tool === 'locate') reach = 0.045 * t
  if (tool === 'fit') reach = Math.sin(Math.PI * t) ** 0.8
  if (tool === 'measure' || tool === 'glide') reach = 0.95 * t
  if (tool === 'file') reach += Math.sin(11 * Math.PI * t) * 0.035 * Math.sin(Math.PI * t)
  const close = (action.approach ?? 1) * (1 - (action.withdraw ?? 0))
  // Retract the flexible part before lifting the handle. Every channel
  // meets at the same point, even when playing backwards or seeking.
  const extend = action.transfer ? close : clamp((close - 0.08) / 0.92, 0, 1)
  const lift = 1 - clamp(close / 0.08, 0, 1)
  const length = depth(clamp(reach, 0, 1)) * extend
  const front = tool === 'wash' ? depth(t) * extend : length
  return { route, length, front, lift }
}
