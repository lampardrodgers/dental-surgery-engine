import * as T from 'three'
import { ball, box, cyl, group, pipe, ring, rod, v } from './shapes.js'
import {
  capLift,
  capTop,
  ceramicLift,
  drillTip,
  elevatorPoint,
  fixtureLift,
  fixtureRadius,
  jawContact,
  neckY,
  opening,
  oralPoint,
  pitch,
  postLift,
  postTop,
  releasePoint,
  removal,
  seatY,
} from './oral-motion.js'

const steel = new T.MeshStandardMaterial({ color: 0xacc8dc, roughness: 0.27, metalness: 0.32 })
const shell = 0xf5fbff,
  teal = 0x20beb4,
  ink = 0x2a5071,
  band = 0x4185ed,
  lilac = 0x8f80dc
const up = v(0, 1, 0)

function handle(g, y, color) {
  cyl(g, steel, 0, y + 0.27, 0, 0.35, 0.56, 0.19)
  cyl(g, shell, 0, y + 2.72, 0, 0.4, 4.39, 0.35)
  cyl(g, color, 0, y + 0.83, 0, 0.37, 0.37)
  for (let n = 0; n < 7; n++) cyl(g, steel, 0, y + 1.23 + n * 0.23, 0, 0.38, 0.092)
  cyl(g, color, 0, y + 4.91, 0, 0.399, 0.28)
  cyl(g, steel, 0, y + 5.68, 0, 0.29, 1.28, 0.39)
}
function elevator(g, broad) {
  const w = broad ? 0.35 : 0.2
  ball(g, steel, 0, 0.4, 0, w, 0.47, 0.105)
  rod(g, steel, [0, 0.58, 0], [0, 2.41, 0], 0.112, 0.19)
  handle(g, 2.4, broad ? teal : lilac)
}
function forceps(g) {
  const jaws = []
  for (const sign of [-1, 1]) {
    // The two independently positioned beaks meet at the same hinge.
    const arm = group(g)
    const tip = group(g)
    ball(tip, steel, sign * 0.16, 0.29, 0, 0.17, 0.62, 0.49)
    for (let j = 0; j < 3; j++) box(tip, ink, sign * 0.045, 0.16 * j, 0, 0.045, 0.048, 0.57, 0.02)
    pipe(
      arm,
      steel,
      [
        [sign * 5.5, 0.3, 0],
        [sign * 6.37, 2.07, 0],
        [sign * 6.41, 4.62, 0],
        [sign * 5.49, 6.16, 0],
        [sign * 1.97, 7.68, 0],
        [0, 8.25, 0],
      ],
      0.195,
    )
    pipe(
      g,
      steel,
      [
        [0, 8.25, 0],
        [sign * 0.72, 9.14, 0],
        [sign * 1.3, 11.5, 0],
        [sign * 1.89, 15.84, 0],
      ],
      0.27,
    )
    rod(g, teal, [sign * 1.21, 11.16, 0], [sign * 1.89, 15.84, 0], 0.411, 0.465)
    ball(g, teal, sign * 1.89, 15.84, 0, 0.467)
    jaws.push({ sign, arm, tip })
  }
  cyl(g, steel, 0, 8.25, 0, 0.59, 0.68).rotation.x = Math.PI / 2
  cyl(g, ink, 0, 8.25, 0.36, 0.34, 0.088).rotation.x = Math.PI / 2
  box(g, shell, 0, 8.25, 0.412, 0.33, 0.074, 0.052).rotation.z = 0.68
  return jaws
}
function gauze(g) {
  for (let i = 0; i < 3; i++) {
    const wrap = group(g, 0, 0.6 * i, 0)
    box(wrap, i === 1 ? 0xcfe5f2 : 0xffffff, 0, 0.33, 0, 6.75, 0.71, 5.51, 0.33)
    wrap.rotation.y = i * 0.038
  }
  for (let j = -4; j <= 4; j++) {
    box(g, 0xe4f1fc, j * 0.68, 1.91, 0, 0.066, 0.032, 4.94, 0.015)
    box(g, 0xd6eaf6, 0, 1.91, j * 0.56, 6.11, 0.03, 0.042, 0.014)
  }
}
function drill(g) {
  const bit = group(g)
  cyl(bit, steel, 0, 4.56, 0, 0.83, 7.66, 0.68)
  ball(bit, steel, 0, 0.8, 0, 0.684, 0.8, 0.684)
  for (let sign = 0; sign < 2; sign++) {
    const helix = Array.from({ length: 58 }, (_, i) => {
      const t = i / 57,
        a = Math.PI * (sign + 4.6 * t),
        r = 0.68 + 0.15 * t
      return [r * Math.cos(a), 0.66 + 7.32 * t, r * Math.sin(a)]
    })
    pipe(bit, ink, helix, 0.103)
  }
  cyl(g, steel, 0, 8.74, 0, 0.4, 0.99, 0.69)
  cyl(g, teal, 0, 8.51, 0, 0.67, 0.23)
  cyl(g, steel, 0, 10, 0, 1.19, 2.13, 1.04)
  cyl(g, band, 0, 9.46, 0, 1.12, 0.32)
  cyl(g, ink, 0, 11.08, 0, 0.78, 0.17)
  cyl(g, shell, 0, 11.2, 0, 0.59, 0.193)
  const stem = group(g, 0, 10, 0)
  stem.rotation.z = -1.32
  cyl(stem, shell, 0, 3.659, 0, 0.91, 5.81, 0.515)
  cyl(stem, teal, 0, 2.42, 0, 0.668, 0.367)
  cyl(stem, steel, 0, 9.16, 0, 1.11, 5.29, 0.916)
  return bit
}
function driver(g) {
  cyl(g, steel, 0, 1.03, 0, 0.217, 2.46, 0.165)
  cyl(g, ink, 0, 2.43, 0, 0.39, 0.46, 0.21)
  cyl(g, steel, 0, 3.92, 0, 0.62, 2.68, 0.53)
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    cyl(g, i === 0 ? teal : 0xd7e7f1, 0.56 * Math.cos(a), 3.95, 0.56 * Math.sin(a), 0.062, 1.95)
  }
  cyl(g, teal, 0, 5.15, 0, 0.63, 0.23)
  ball(g, steel, 0, 5.32, 0, 0.58, 0.145, 0.58)
}
function holder(g) {
  cyl(g, 0x77dcd4, 0, 0.32, 0, 0.25, 0.57, 0.73)
  ring(g, teal, 0, 0.08, 0, 0.673, 0.084).rotation.x = Math.PI / 2
  cyl(g, steel, 0, 1.57, 0, 0.185, 2.13)
  handle(g, 2.53, teal)
}

// Build each tool only on its first use and reuse it across teeth and seeks.
export function oralInstruments(root, syringe) {
  const builders = {
    release: (g) => elevator(g, false),
    loosen: (g) => elevator(g, true),
    extract: forceps,
    rinseSocket: (g) => syringe(g, true),
    gauze,
    expose: (g) => elevator(g, true),
    osteotomy: drill,
    driver,
    ceramic: holder,
  }
  const models = new Map()
  const scene = group(root)
  function show(sites, action, flow, cam) {
    scene.visible = !!action
    if (!action) return
    const {
      task: { tool },
      value: t,
      index,
      down,
    } = action
    const key = builders[tool] ? tool : 'driver'
    if (!models.has(key)) {
      const g = group(scene)
      g.name = key
      models.set(key, { g, part: builders[key](g) })
    }
    for (const [name, item] of models) item.g.visible = name === key
    const { g, part } = models.get(key)
    const lift = 1 - (action.approach ?? 1) * (1 - (action.withdraw ?? 0))
    const alpha = action.opacity ?? 1
    const pos = g.position.set(0, 0, 0)
    const direction = up.clone()
    const r = fixtureRadius(sites)
    g.quaternion.identity()
    g.scale.set(1, 1, 1)
    if (tool === 'release') {
      const edge = releasePoint(sites, t)
      pos.set(...edge.point)
      direction.addScaledVector(v(...edge.normal), 0.86).normalize()
    } else if (tool === 'loosen') {
      pos.set(...elevatorPoint(sites, t))
      direction.set(0.88 + 0.16 * Math.sin(t * 4 * Math.PI), 1, 0.36).normalize()
    } else if (tool === 'extract') {
      const pose = removal(1, t)
      pos.set(pose.x - Math.sin(pose.angle) * neckY, pose.y + Math.cos(pose.angle) * neckY, 0)
      g.rotation.z = pose.angle
      for (const { sign, arm, tip } of part) {
        const edge = jawContact(sites, sign) + sign * lift * 1.7
        tip.position.x = edge
        arm.scale.x = (Math.abs(edge) + 0.16) / 5.5
      }
    } else if (tool === 'rinseSocket') {
      const aim = v(...oralPoint(sites, index, tool, t)[0])
      direction.set(0.59, 1, 0.35).normalize()
      pos.copy(aim).addScaledVector(direction, 3.41)
      part.position.y = 5 - 1.26 * t
      flow(
        down,
        t,
        (u, i) => {
          const wave = Math.sin(Math.PI * u)
          return pos
            .clone()
            .lerp(aim, u)
            .addScaledVector(cam.right, 0.18 * wave * Math.sin(i * 1.32))
            .addScaledVector(cam.forward, 0.11 * wave * Math.cos(i * 0.93))
        },
        1.8 * Math.min(1, t * 14, (1 - t) * 14),
      )
    } else if (tool === 'gauze') {
      const press = Math.sin(t * Math.PI)
      pos.set(0, 2.07 - 0.14 * press, 0)
      g.scale.set(0.312 * sites.profile.radii[0], 1 - 0.32 * press, 0.381 * sites.profile.radii[1])
    } else if (tool === 'expose') {
      pos.set(opening(sites, t) + 0.09, 1.8, 0)
      direction.set(0.68, 1, 0.18).normalize()
    } else if (tool === 'osteotomy') {
      pos.y = drillTip(t)
      part.scale.set(r, 1, r)
      part.rotation.y = -t * Math.PI * 16
      // The full cutting length must clear the gum before travelling away.
      pos.y += lift * 8.12
    } else if (tool === 'ceramic') {
      pos.copy(v(...sites.summit))
      pos.y += ceramicLift(t)
      g.scale.setScalar(sites.front ? 0.79 : 1)
    } else if (tool === 'fixture') {
      const h = fixtureLift(t)
      pos.y = seatY + h
      g.rotation.y = (-2 * Math.PI * h) / pitch
      g.scale.set(r, 1, r)
    } else {
      const post = tool === 'abutment'
      const installing = tool !== 'uncap'
      const h = post ? postLift(t) : capLift(installing ? t : 1, installing ? 0 : t)
      pos.y = (post ? postTop : capTop) + h
      g.rotation.y = -4 * h
    }
    if (direction.y !== 1) g.quaternion.setFromUnitVectors(up, direction)
    pos.addScaledVector(direction, 5.2 * lift)
    g.scale.multiplyScalar(alpha)
    return oralPoint(sites, index, tool, t)[0]
  }
  return show
}
