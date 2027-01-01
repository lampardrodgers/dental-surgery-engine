// Model units, never operative dimensions. The same transforms drive the
// tissue shader, instrument contacts, practice targets and callouts.
import { clamp } from './state.js'
import { mix } from './sites.js'

function ease(t, a = 0, b = 1) {
  const x = clamp((t - a) / (b - a), 0, 1)
  return x * x * (3 - 2 * x)
}

export const seatY = 0.38
export const socketDepth = 7.08
export const capTop = 3.24
export const postTop = 5.04
export const neckY = 2.96
export const pitch = 0.78

// Generate the shader constants from the same seats and thread pitch the
// handpieces use. GLSL requires a decimal point even for integral values.
export const oralDimensions = Object.entries({
  seatY,
  lengthY: socketDepth,
  capY: capTop,
  postY: postTop,
  threadPitch: pitch,
})
  .map(([name, value]) => 'const float ' + name + '=' + value.toFixed(6) + ';')
  .join('\n')
export const fixtureRadius = (sites) => clamp(Math.min(...sites.profile.radii) * 0.33, 1.06, 1.8)
export const bedRadius = (sites) => [
  Math.max(5.45, sites.profile.radii[0] + 1.94),
  Math.max(4.67, sites.profile.radii[1] + 1.46),
]

// Hand the crown and root off together. Once the tips clear the gingiva,
// carry the whole tooth out of frame instead of fading the root in the bone.
export function removal(loosen, extract) {
  const sway = Math.sin(4 * Math.PI * loosen) * Math.sin(Math.PI * loosen)
  const away = ease(extract, 0.66, 1)
  const angle = -0.036 * sway - 0.13 * away
  return {
    x: 6.5 * away,
    y: 0.18 * loosen + 11.72 * ease(extract, 0, 0.77) + 36 * away,
    angle,
  }
}
export function movedPoint([x, y, z], { x: dx, y: dy, angle }) {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return [dx + c * x - s * y, dy + s * x + c * y, z]
}

// Shift between a fully separate part and its seat. At zero it is outside
// the study volume, including the wide views used for exploded inspection.
// Decelerate into the frame, then spend most of the pass visibly seating
// the part. Keep the tip of a hovering fixture above the gingival margin.
export const delivery = (t, travel) =>
  (1 - ease(t, 0.1, 1)) * travel +
  10 * Math.max(0, 1 - t / 0.28) ** 3 +
  26 * Math.max(0, 1 - t / 0.17) ** 4
export const fixtureLift = (t) => delivery(t, socketDepth + 2.35)
export const capLift = (cap, uncap) => delivery(cap * (1 - uncap), 4.7)
export const postLift = (t) => delivery(t, 5.3)
export const ceramicLift = (t) => delivery(t, 5.8)
export const drillTip = (t) => seatY - t * socketDepth
export const opening = (sites, t) => (fixtureRadius(sites) + 1.36) * ease(t)

export function oralUniforms(uniform, sites, fx) {
  const [x, z] = bedRadius(sites)
  const implant = fx.oral === 'implant'
  uniform('bed', x, z, fixtureRadius(sites), +implant)
  if (implant) {
    uniform('socket', opening(sites, fx.expose), fx.socket, fx.cap, fx.integrated)
    uniform(
      'parts',
      fixtureLift(fx.fixture),
      capLift(fx.cap, fx.uncap),
      postLift(fx.abutment),
      ceramicLift(fx.ceramic),
    )
  } else {
    const pose = removal(fx.loosen, fx.extract)
    uniform('socket', fx.release, fx.loosen, fx.clot, fx.healing)
    uniform('parts', pose.x, pose.y, Math.sin(pose.angle), Math.cos(pose.angle))
  }
}

// Surface contact is measured on the selected tooth, including its mirror.
// The curved jaw tips contact the two sides independently, not a common radius.
export const jawContact = (sites, sign) => sites.surfaceAt(sign * Math.PI * 0.5, neckY).point[0]

export function releasePoint(sites, t) {
  return sites.surfaceAt((t - 0.5) * 2.89, 2.14)
}
export function elevatorPoint(sites, t) {
  const edge = sites.surfaceAt(1.21, 2.27 - 0.39 * t)
  return movedPoint(edge.point, removal(t, 0))
}
export const scanPost = (sites, t) => [(2 * t - 1) * fixtureRadius(sites) * 0.53, postTop, 0]

// The lead line stays on the treatment site during delivery/withdrawal.
// In particular it never follows the driver off screen.
export function oralPoint(sites, index, tool, t = 1) {
  const r = fixtureRadius(sites)
  const edge = sites.profile.radii[0] * 0.79
  switch (tool) {
    case 'release':
      return [releasePoint(sites, t).point, 0]
    case 'loosen':
      return [elevatorPoint(sites, t), 0]
    case 'extract': {
      // Move onto the socket while the tooth still touches the rim. A
      // later handoff would cross the air beside a narrow incisor root.
      const x = jawContact(sites, 1)
      const p = movedPoint([x, neckY, 0], removal(1, t))
      const handoff = ease(t, 0, 0.31)
      return [mix(p, [x * 0.69, 1.1, 0], handoff), [0, 2, handoff]]
    }
    case 'inspectSocket':
      return [[edge, 0.5, 0], 2]
    case 'rinseSocket':
      return [[edge * Math.sin(t * Math.PI * 2) * 0.45, 0.55, 0], 2]
    case 'gauze':
      return [[0, 2.1 - 0.17 * Math.sin(t * Math.PI), 0], 2]
    case 'aftercare':
    case 'healSocket':
      return [[0, 1.27 + (tool === 'healSocket' ? 0.7 * t : 0), 0], 2]
    case 'expose':
      return [[opening(sites, t), 2, 0], 2]
    case 'osteotomy':
      return [[0, drillTip(t), 0], 2]
    case 'fixture':
      return [[0, seatY + Math.min(0, fixtureLift(t) - socketDepth) * 0.66, 0], 3]
    case 'healingCap':
    case 'woundCheck':
      return [[0, seatY + (capTop - seatY) * (tool === 'healingCap' ? t : 1), 0], 1]
    case 'integrate':
      return [[0.86 * r, -2.65, 0], 3]
    case 'uncap':
      return [[0, capTop + (seatY - capTop) * ease(t, 0.03, 0.35), 0], 3]
    case 'abutment':
      return [[0, seatY + (postTop - seatY) * t, 0], 1]
    case 'implantScan':
      return [scanPost(sites, t), 1]
    case 'ceramic':
      // Point at the supporting post until the crown has actually seated.
      // During withdrawal the guide transfers to the ceramic exterior.
      return [[0.34 * r, postTop - 0.58, 0], 1]
    case 'bite':
      return [sites.summit, 0]
    case 'implantReview':
      return [[r * 0.24, 3, 0], 1]
    default:
      return index === 5 ? [sites.surfaceAt(0.63, 3.3).point, 0] : [[0, 1.93, 0], 2]
  }
}
