import { crownShell } from './crown.js'
import * as T from 'three'
import { ball, box, cyl, group, lighting, mesh, pipe, rod, v } from './shapes.js'
import { along, canalPoint } from './sites.js'
import { meshes } from './arch.js'
import { readVolume } from './volume.js'

const silver = new T.MeshStandardMaterial({ color: 0xa7c6da, metalness: 0.28, roughness: 0.23 })
const white = 0xf7fdff,
  blue = 0x3984ef,
  aqua = 0x23cbbb,
  navy = 0x345782,
  berry = 0xf86489,
  orange = 0xffa346,
  alloy = 0xd6e5f4
const bright = new T.MeshBasicMaterial({ color: 0x93fcff })
function stripe(p, y, r, color, h = 0.093) {
  return cyl(p, color, 0, y, 0, r, h)
}
function handpiece(g, polish = false) {
  const head = group(g, 0, 2.76, 0)
  cyl(head, alloy, 0, 0, 0, 0.48, 1.154, 0.46)
  cyl(head, silver, 0, -0.63, 0, 0.35, 0.21, 0.23)
  cyl(head, silver, 0, 0.617, 0, 0.37, 0.16)
  cyl(head, navy, 0, 0.71, 0, 0.254, 0.065)
  stripe(head, -0.38, 0.479, polish ? berry : aqua, 0.155)
  const handle = group(head, 0.319, 0.087, 0)
  handle.rotation.z = -1.29
  cyl(handle, silver, 0, 0.71, 0, 0.28, 1.54, 0.307)
  cyl(handle, white, 0, 2.47, 0, 0.556, 2.21, 0.32)
  stripe(handle, 1.66, 0.37, navy)
  stripe(handle, 1.83, 0.388, polish ? berry : aqua, 0.18)
  cyl(handle, silver, 0, 5.03, 0, 0.49, 3.19, 0.551)
  for (let j = 0; j < 8; j++) stripe(handle, 3.8 + 0.217 * j, 0.557 - j * 0.004, alloy, 0.081)
  stripe(handle, 6.41, 0.512, navy, 0.18)
  cyl(handle, white, 0, 6.99, 0, 0.352, 1.056, 0.5)
  pipe(
    handle,
    0xa5bed2,
    [
      [0, 7.33, 0],
      [0, 8.37, 0],
      [0.55, 10, 0],
      [3.1, 11.3, 0],
    ],
    0.223,
  )
  cyl(g, silver, 0, 1.07, 0, 0.096, 2.13, 0.097)
  const bit = group(g)
  if (polish) {
    cyl(bit, 0xff8eb2, 0, 0.315, 0, 0.23, 0.54, 0.39)
    stripe(bit, 0.063, 0.398, 0xffc3d4, 0.105)
  } else {
    ball(bit, navy, 0, 0.182, 0, 0.213, 0.262, 0.213)
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI * i) / 3
      ball(bit, alloy, 0.18 * Math.cos(a), 0.216, 0.18 * Math.sin(a), 0.041, 0.202, 0.041)
    }
    stripe(bit, 0.627, 0.112, navy, 0.108)
  }
  return bit
}
function brush(g) {
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.058
    rod(g, 0x52ecda, [x, 0.0, 0], [x * 0.483, 0.61, 0], 0.069, 0.049)
  }
  rod(g, aqua, [0, 0.52, 0], [0, 1.67, 0], 0.143, 0.186)
  rod(g, white, [0, 1.63, 0], [0, 4.28, 0], 0.184, 0.287)
  cyl(g, aqua, 0, 5.63, 0, 0.295, 3.31)
  stripe(g, 3.912, 0.287, navy, 0.139)
  for (let i = 0; i < 6; i++) stripe(g, 4.39 + i * 0.187, 0.312, white, 0.09)
}
function syringe(g, wash) {
  const accent = wash ? blue : 0x8d74f9
  const r = wash ? 0.43 : 0.51
  rod(g, silver, [0, 0, 0], [0, 1.47, 0], 0.081, 0.12)
  rod(g, accent, [0, 1.425, 0], [0, 1.95, 0], 0.2, 0.27)
  cyl(g, white, 0, 3.459, 0, r, 3.12)
  cyl(g, wash ? 0x85e1fd : 0xded4ff, 0, 3.17, 0, r + 0.01, 1.98)
  for (let i = 0; i < 7; i++) {
    box(g, navy, -0.1, 2.36 + i * 0.247, r + 0.013, i % 2 ? 0.16 : 0.344, 0.043, 0.031, 0.01)
  }
  stripe(g, 4.25, r + 0.01, accent, 0.135)
  box(g, accent, 0, 4.965, 0, 1.93, 0.181, 1.011, 0.09)
  const plunger = group(g, 0, 5, 0)
  cyl(plunger, silver, 0, 0.765, 0, 0.237, 1.62)
  stripe(plunger, 1.56, 0.645, accent, 0.204)
  return plunger
}
function lamp(g) {
  const beam = new T.MeshBasicMaterial({
    color: 0x3a98ff,
    opacity: 0.31,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  })
  const glow = group(g)
  cyl(glow, beam, 0, 0.889, 0, 0.44, 1.79, 1.57)
  cyl(glow, bright, 0, 1.773, 0, 0.423, 0.133)
  cyl(g, navy, 0, 2.224, 0, 0.52, 0.863)
  stripe(g, 1.877, 0.538, blue, 0.127)
  stripe(g, 2.6, 1.27, 0xffad4d, 0.119)
  pipe(
    g,
    navy,
    [
      [0, 2.55, 0],
      [0.149, 2.996, 0],
      [0.814, 3.456, 0],
      [1.45, 3.609, 0],
    ],
    0.417,
  )
  const handle = group(g, 1.32, 3.55, 0)
  handle.rotation.z = -1.305
  cyl(handle, white, 0, 2.59, 0, 0.704, 5.34, 0.593)
  stripe(handle, 0.15, 0.638, blue, 0.221)
  stripe(handle, 4.88, 0.732, blue, 0.221)
  box(handle, navy, 0, 2.33, 0.641, 0.692, 2.123, 0.118, 0.052)
  ball(handle, aqua, 0, 1.819, 0.748, 0.195, 0.195, 0.085)
  box(handle, bright, 0, 2.741, 0.718, 0.485, 0.32, 0.08)
  return glow
}
function fileHandle(g) {
  cyl(g, silver, 0, 0.74, 0, 0.092, 1.48)
  stripe(g, 0.64, 0.477, berry, 0.123)
  cyl(g, orange, 0, 2.98, 0, 0.483, 3.22, 0.342)
  for (let i = 0; i < 10; i++) stripe(g, 1.604 + i * 0.29, 0.382 + i * 0.015, 0xffc966, 0.117)
  stripe(g, 4.524, 0.5, white, 0.28)
  stripe(g, 4.808, 0.504, orange, 0.27)
  stripe(g, 4.952, 0.251, navy, 0.061)
}
function forceps(g) {
  for (const k of [-1, 1]) {
    pipe(
      g,
      silver,
      [
        [k * 0.025, 0, 0],
        [k * 0.111, 0.626, 0],
        [k * 0.36, 1.08, 0],
        [k * 0.459, 3.22, 0],
        [k * 0.152, 6.54, 0],
      ],
      0.102,
    )
    rod(g, 0x77bdd4, [k * 0.423, 2.18, 0], [k * 0.238, 5.94, 0], 0.17)
  }
}
function spoon(g) {
  ball(g, silver, 0, 0.12, 0, 0.248, 0.294, 0.12).rotation.z = -0.51
  pipe(
    g,
    alloy,
    [
      [0, 0.176, 0],
      [0.253, 0.373, 0],
      [0, 1.17, 0],
      [0, 2.51, 0],
    ],
    0.083,
  )
  rod(g, white, [0, 2.479, 0], [0, 3.419, 0], 0.123, 0.312)
  cyl(g, berry, 0, 5.24, 0, 0.303, 3.73)
  for (let i = 0; i < 5; i++) stripe(g, 3.749 + 0.228 * i, 0.32, white, 0.097)
}

export const burOffset = (site, slot) =>
  along(site.point, site.side, (slot - 1) * site.radius * 0.575)
export function anchorsFor(task, sites) {
  const site = sites.main
  if (task.kind === 'zones') return [0, 1, 2].map((i) => burOffset(site, i))
  if (task.kind === 'canals') return sites.paths.map((line) => canalPoint(line, 0.24))
  if (task.tool === 'spoon') return [[0, 2.91, 0]]
  if (task.tool === 'crown') return [[0, sites.profile.roof, 0]]
  return [site.point]
}

export function instruments(invalidate) {
  const scene = new T.Scene()
  lighting(scene)
  const shaft = group(scene)
  const props = {}
  const tools = {}
  for (const [tool, build] of Object.entries({
    bur: handpiece,
    brush,
    inject: (g) => syringe(g, false),
    lamp,
    polish: (g) => handpiece(g, true),
    spoon,
    file: fileHandle,
    wash: (g) => syringe(g, true),
    cone: forceps,
  })) {
    const p = group(shaft)
    p.name = tool
    props[tool] = build(p)
    tools[tool] = p
  }
  const canal = group(scene)
  const drop = ball(canal, bright, 0, 0, 0, 0.146)
  let key = '',
    tubes = [],
    curve,
    route,
    cap,
    loaded,
    requested
  function capFor(sites) {
    if (!loaded) {
      requested ??= readVolume('arch')
        .then((bytes) => {
          loaded = meshes(bytes)
          invalidate()
        })
        .catch(() => {
          requested = null
        })
      return
    }
    if (cap?.name === String(sites.profile.type)) return
    if (cap) {
      scene.remove(cap)
      cap.geometry.dispose()
      cap.material.dispose()
    }
    const g = crownShell(loaded.get(sites.profile.type))
    cap = mesh(
      scene,
      g,
      new T.MeshStandardMaterial({
        color: 0x94dfff,
        opacity: 0.82,
        transparent: true,
        roughness: 0.22,
      }),
    )
    cap.name = String(sites.profile.type)
  }
  function setRoute(sites, tool, slot) {
    const tag = [sites.profile.code, tool, slot].join('-')
    if (key === tag) return
    key = tag
    for (const m of tubes) {
      canal.remove(m)
      m.geometry.dispose()
    }
    tubes = []
    const line = sites.paths[slot],
      site = sites.main
    const from = v(...along(site.point, site.normal, 0.6))
    const hole = v(...site.point)
    const start = v(...line[0])
    const turn = start.clone().lerp(hole, 0.2)
    turn.x *= 0.45
    turn.z = sites.front ? turn.z : turn.z * 0.42
    route = new T.CatmullRomCurve3([from, hole, turn, ...line.map((pt) => v(...pt))])
    const topLength = route.getLength()
    curve = 1 - new T.CatmullRomCurve3(line.map((pt) => v(...pt))).getLength() / topLength
    const body = new T.TubeGeometry(route, 172, tool === 'cone' ? 0.147 : 0.087, 9, false)
    tubes.push(mesh(canal, body, tool === 'cone' ? 0xff8e2e : silver))
    if (tool === 'file') {
      const points = []
      const frames = route.computeFrenetFrames(516, false)
      for (let j = 0; j <= 516; j++) {
        const a = j * 0.36
        const t = j / 516
        const r = 0.135 - t * 0.041
        const point = route
          .getPointAt(t)
          .addScaledVector(frames.normals[j], r * Math.sin(a))
          .addScaledVector(frames.binormals[j], r * Math.cos(a))
        points.push(point)
      }
      tubes.push(
        mesh(
          canal,
          new T.TubeGeometry(new T.CatmullRomCurve3(points), 516, 0.037, 7, false),
          alloy,
        ),
      )
    }
  }
  function draw(renderer, lens, cam, sites, action) {
    if (!action) return
    const { task, slot, value: t, down } = action
    const tool = task.tool
    const site = sites.main
    for (const [name, m] of Object.entries(tools)) m.visible = name === tool
    canal.visible = task.kind === 'canals'
    if (cap) cap.visible = false
    shaft.visible = tool !== 'crown'
    let pos = v(...site.point)
    const normal = v(...site.normal)
    let direction = normal.clone(),
      scale = sites.front ? 0.78 : 1
    if (action.free) {
      pos.copy(v(...action.free))
      direction.copy(cam.up).multiplyScalar(0.82).addScaledVector(cam.forward, 0.57).normalize()
      props.bur.rotation.y = t * 67
      scale = 0.93
    } else if (canal.visible) {
      setRoute(sites, tool, slot)
      const length = curve + (1 - curve) * (0.18 + 0.82 * (tool === 'wash' ? t * 0.31 : t))
      for (const tube of tubes) {
        tube.geometry.setDrawRange(0, Math.floor((length * tube.geometry.index.count) / 6) * 6)
      }
      drop.visible = tool === 'wash' && down
      if (drop.visible) drop.position.copy(route.getPointAt(length))
      pos = route.getPointAt(0)
      if (tool === 'wash') {
        props.wash.position.y = 5 - t * 1.17
        direction.addScaledVector(cam.right, 0.47).normalize()
      }
      if (tool === 'file') direction.addScaledVector(cam.right, 0.13).normalize()
    } else if (tool === 'crown') {
      capFor(sites)
      if (cap) {
        cap.visible = true
        cap.position.y = 4.76 * (1 - t) + 0.01
        cap.scale.set(sites.profile.sign * 1.017, 1.002, 1.017)
      }
    } else if (tool === 'bur') {
      if (task.kind === 'zones') pos = v(...burOffset(site, slot))
      const depth = task.kind === 'zones' ? site.cavity : site.length
      pos.addScaledVector(normal, down ? -0.91 * depth * t : 0.43 - depth * t)
      props.bur.rotation.y = t * 114
    } else {
      direction.addScaledVector(cam.right, tool === 'lamp' ? 0.17 : 0.39).normalize()
      const wave = Math.sin(t * Math.PI * 6)
      if (tool === 'brush') {
        pos.addScaledVector(normal, -site.cavity * (0.2 + 0.65 * t))
        pos.addScaledVector(cam.right, wave * 0.73 * site.radius)
      }
      if (tool === 'inject') {
        const depth = action.index === 0 ? site.cavity : site.length
        pos.addScaledVector(normal, -depth * (1 - t) * 0.86 + 0.11)
        props.inject.position.y = 5 - t * 1.28
      }
      if (tool === 'lamp') props.lamp.visible = down || t > 0
      if (tool === 'polish') {
        pos.addScaledVector(cam.right, wave * site.radius * 0.68)
        props.polish.rotation.y = t * 94
      }
      if (tool === 'spoon') {
        pos.addScaledVector(normal, -site.length * (0.62 + t * 0.42))
        pos.addScaledVector(cam.right, 0.52 * wave)
      }
    }
    // A local coordinate frame keeps the handpiece on the camera-right side.
    let third = v().crossVectors(cam.right, direction)
    if (third.length() < 0.1) third.crossVectors(cam.up, direction)
    third.normalize()
    const side = v().crossVectors(direction, third).normalize()
    shaft.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(side, direction, third))
    shaft.position.copy(pos)
    shaft.scale.setScalar(scale)
    if (tool === 'file') shaft.rotateY(t * 33)
    // A section or translucent teaching view should not occlude the guide.
    if (action.overlay) renderer.clearDepth()
    renderer.render(scene, lens)
  }
  return { draw }
}
