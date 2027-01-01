// Shared model-space contact points. Practice and playback use the same
// work surfaces; a withdrawal never changes the amount of material placed.
import { along, canalPoint, corePoint, gumEdge, mix, unit } from './sites.js'
import { firstLayer } from './treatment.js'
import { clamp } from './state.js'

function ease(t, from, to) {
  const x = clamp((t - from) / (to - from), 0, 1)
  return x * x * (3 - 2 * x)
}

export const burOffset = (site, slot) =>
  along(site.point, site.side, (slot - 1) * site.radius * 0.575)

// The mass of the handle stays outside the field. Sweep in the local
// tangent plane of the opening, even with a manually rotated camera.
export function cavityPoint(sites, action) {
  const { task, index, value: t, slot } = action
  const { tool } = task
  const site = sites.main
  const { normal, point, side, radius, cavity, length } = site
  const wave = Math.sin(t * Math.PI * 6)
  let depth = 0,
    u = 0
  if (tool === 'bur') {
    const zones = task.kind === 'zones'
    const width = zones ? (action.lateral ?? slot) - 1 : 0
    u = width * 0.575 * radius + wave * 0.25 * radius * Math.sin(t * Math.PI)
    const close = (action.approach ?? 1) * (1 - (action.withdraw ?? 0))
    depth = (zones ? cavity : length) * t * close
  } else if (tool === 'spoon') {
    const floor = sites.paths.length === 1 ? 1.76 : 0.58
    const inside = along(point, normal, -length)
    const entry = mix(point, inside, 0.57)
    const p = mix(entry, [inside[0], floor + 0.18, inside[2]], t)
    p[0] += 0.43 * wave * radius
    return p
  } else if (tool === 'brush') {
    depth = cavity * (0.09 + 0.83 * t)
    u = wave * 0.82 * radius
  } else if (tool === 'base' || tool === 'inject') {
    const level =
      index === 0 && !task.singleFill
        ? tool === 'base'
          ? firstLayer * t
          : firstLayer + (1 - firstLayer) * t
        : t
    // Same fill front as removal() in effects.glsl.
    depth = Math.max(0, (index === 0 ? cavity : length) * (1 - level) - 1.4 * level) - 0.065
    u = wave * 0.25 * radius
  } else if (tool === 'polish' || tool === 'lamp' || tool === 'air' || tool === 'spray') {
    u = wave * (tool === 'polish' ? 0.61 * radius : tool === 'air' ? 0.32 : 0.1)
  }
  const center = along(point, side, u)
  if (tool === 'polish') {
    const [x, y, z] = center
    if (!sites.front) center[1] = sites.topAt(x, z) ?? y
    else {
      // Intersect the lingual surface, not the flat plane through the
      // original entry. Start just outside, then walk down the entry axis.
      let near = -0.86,
        far = 0.86
      for (let i = 0; i < 10; i++) {
        const d = (near + far) / 2
        if (sites.distance(...along(center, normal, d)) > 0) far = d
        else near = d
      }
      depth = -(near + far) * 0.5
    }
  }
  return along(center, normal, -depth)
}

export function debridement(sites, t) {
  const turn = ease(t, 0.36, 0.64)
  const progress = clamp((t - (t > 0.5 ? 0.64 : 0) - 0.03) / 0.3, 0, 1)
  const depth = 0.07 + progress * 1.08
  const a = gumEdge(sites, 1, t < 0.36 ? depth : 1.15)
  const b = gumEdge(sites, -1, t > 0.64 ? depth : 0.07)
  const point = mix(a, b, turn)
  const arch = Math.sin(Math.PI * turn)
  // Lift around the outside of the crown rather than sweeping a blade
  // straight across the pulp. The contact ring fades during the exchange.
  point[1] += arch * (sites.top + 0.46 - (a[1] + b[1]) / 2)
  point[2] += arch * (sites.profile.radii[1] + 0.35)
  const side = 1 - 2 * turn
  point[0] += side * arch * 2.6
  return { point, direction: unit([0.34 * side, 0.89, 0.62]) }
}

export function scanPoint(sites, t) {
  const x = (t * 2 - 1) * sites.profile.radii[0] * 0.65
  // The prepared surface is a signed-distance offset, not a flat lid.
  const y = sites.topAt(x, 0, 0.68) ?? sites.topAt(x, 0) ?? sites.top
  return [x, y, 0]
}

export function mirrorPoint(sites, index) {
  return index === 3 ? corePoint(sites, 0.64) : sites.main.point
}

export function crownHeight(tool, t, entry = 1, leaving = 0) {
  if (tool === 'cement') return Math.sin(Math.PI * Math.min(1, t / 0.74)) ** 2 * 4.7
  const seat = tool === 'remove' ? 1 - t : t
  return 5.29 * (1 - ease(seat, 0, 0.94)) + 0.9 * (tool === 'remove' ? leaving : 1 - entry)
}

// Resting points are independent of the active camera. A camera blend can
// change from whole to cutaway partway through an exchange.
export function canalRest(sites, tool) {
  return canalPoint(sites.paths.at(-1), tool === 'locate' ? 0.12 : 0.64)
}
