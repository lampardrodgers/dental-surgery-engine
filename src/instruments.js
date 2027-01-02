import {
  burOffset,
  cavityPoint,
  crownHeight,
  debridement,
  mirrorPoint,
  scanPoint,
} from './procedure-motion.js'
import { oralInstruments } from './oral-instruments.js'
import { oralPoint, scanPost } from './oral-motion.js'
import { insertion } from './canal-motion.js'
import { chairside } from './chairside.js'
import { crownShell } from './crown.js'
import * as T from 'three'
import { ball, box, cyl, group, lighting, mesh, pipe, rod, v } from './shapes.js'
import { canalPoint, corePoint, edgeSite, isSweep } from './sites.js'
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

// Water and suction have separate endpoints. The drops follow the path from
// the nozzle to the floor of the cavity and back out into the suction tube.
function spray(g) {
  pipe(
    g,
    silver,
    [
      [0.53, 1.29, 0],
      [1.2, 2.17, 0],
      [1.79, 2.74, 0],
      [3.18, 3.14, 0],
    ],
    0.143,
  )
  rod(g, blue, [0.49, 1.22, 0], [0.61, 1.39, 0], 0.164)
  const handle = group(g, 3.07, 3.13, 0)
  handle.rotation.z = -1.28
  cyl(handle, silver, 0, 0.41, 0, 0.41, 1, 0.23)
  cyl(handle, white, 0, 2.9, 0, 0.54, 4.26, 0.43)
  stripe(handle, 1, 0.452, aqua, 0.26)
  stripe(handle, 4.68, 0.551, blue, 0.21)
  for (let i = 0; i < 2; i++)
    ball(handle, i ? aqua : blue, -0.41, 1.65 + i * 0.7, 0.12, 0.18, 0.27, 0.24)
  pipe(
    g,
    0x78c9e2,
    [
      [-0.76, 0.15, 0],
      [-1.61, 1.42, 0],
      [-3.08, 2.25, 0],
      [-4.83, 2.68, 0],
      [-8, 4.6, 0],
    ],
    0.23,
  )
  rod(g, white, [-0.68, 0.04, 0], [-0.97, 0.49, 0], 0.25, 0.248)
  ball(g, navy, -0.675, 0.039, 0, 0.17, 0.08, 0.19).rotation.z = 0.52
}
function scaler(g) {
  pipe(
    g,
    silver,
    [
      [0, 0, 0],
      [0.14, 0.31, 0],
      [-0.27, 0.76, 0],
      [-0.25, 1.21, 0],
      [0, 1.84, 0],
    ],
    0.092,
  )
  cyl(g, silver, 0, 2.24, 0, 0.34, 1.03, 0.123)
  cyl(g, white, 0, 4.94, 0, 0.523, 4.56, 0.35)
  stripe(g, 2.84, 0.373, navy, 0.14)
  stripe(g, 3.08, 0.391, aqua, 0.235)
  for (let i = 0; i < 6; i++) stripe(g, 3.54 + i * 0.22, 0.39 + 0.009 * i, alloy, 0.118)
  stripe(g, 6.89, 0.528, aqua, 0.27)
  cyl(g, silver, 0, 7.65, 0, 0.2, 1, 0.494)
  cyl(g, alloy, 0, 9.13, 0, 0.163, 2.01)
}
const alias = {
  implantScan: 'scan',
  base: 'inject',
  baseLight: 'lamp',
  temporary: 'crown',
  remove: 'crown',
  margin: 'probe',
  locate: 'probe',
  measure: 'file',
  glide: 'file',
  fit: 'cone',
  prime: 'lamp',
  core: 'inject',
  prepare: 'bur',
  trial: 'crown',
  cement: 'crown',
  buff: 'polish',
  dry: 'cone',
}
const ease = (a, b, t) => T.MathUtils.smoothstep(t, a, b)
const mod = (x) => x - Math.floor(x)
function streams(scene) {
  // All droplets share one small mesh. Their per-instance transforms are
  // updated in one buffer and rendered with a single draw per pass.
  const count = 34
  const water = new T.InstancedMesh(
    new T.SphereGeometry(1, 10, 7),
    new T.MeshStandardMaterial({ roughness: 0.27 }),
    count,
  )
  scene.add(water)
  water.frustumCulled = false
  water.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const drop = new T.Object3D()
  for (let i = 0; i < count; i++)
    water.setColorAt(i, new T.Color([0x42d3ff, 0x258dea, 0x93fcff][i % 3]))
  return (active, t, path, intensity = 1) => {
    water.visible = active && intensity > 0
    if (!water.visible) return
    for (let i = 0; i < count; i++) {
      const u = mod(i / count + t * 3.8)
      const r = (0.65 + 0.49 * Math.sin(i * 4.52) ** 2) * intensity
      drop.scale.set(0.069 * r, 0.099 * r, 0.069 * r)
      drop.position.copy(path(u, i))
      drop.updateMatrix()
      water.setMatrixAt(i, drop.matrix)
    }
    water.instanceMatrix.needsUpdate = true
    water.boundingSphere = null
  }
}

export function anchorsFor(task, sites, index) {
  if (index === 5 || index === 6) return [oralPoint(sites, index, task.tool, 0)[0]]
  const site = sites.main
  if (task.tool === 'mirror') return [mirrorPoint(sites, index)]
  if (task.tool === 'core') return [corePoint(sites, 0.46)]
  if (task.tool === 'scan') return [scanPoint(sites, 0.5)]
  if (task.tool === 'bite') return [sites.summit]
  if (task.kind === 'zones') return [0, 1, 2].map((i) => burOffset(site, i))
  if (task.kind === 'canals') return sites.paths.map((line) => canalPoint(line, 0.24))
  if (task.tool === 'spoon') return [[0, 2.91, 0]]
  if (task.tool === 'prepare') return [[0, sites.top - 0.7, 0]]
  if (['temporary', 'trial', 'remove', 'cement', 'crown', 'lab'].includes(task.tool))
    return [sites.highest]
  if (task.tool === 'dam') return [sites.surfaceAt(0, 2.4).point]
  if (task.tool === 'debride') return [debridement(sites, 0.12).point]
  if (isSweep(task.tool)) return [edgeSite(sites, task.tool, 0.08).point]
  return [site.point]
}

export function instruments(invalidate, { backdrop, loadArch = () => readVolume('arch') } = {}) {
  const scene = new T.Scene()
  if (backdrop) {
    backdrop.renderOrder = -1
    scene.add(backdrop)
  }
  lighting(scene)
  const shaft = group(scene)
  const props = {}
  const tools = {}
  for (const [tool, build] of Object.entries({
    ...chairside,
    bur: handpiece,
    brush,
    inject: (g) => syringe(g, false),
    lamp,
    polish: (g) => handpiece(g, true),
    spoon,
    spray,
    scaler,
    file: fileHandle,
    wash: (g) => syringe(g, true),
    cone: forceps,
  })) {
    const p = group(shaft)
    p.name = tool
    props[tool] = build(p)
    tools[tool] = p
  }
  const oralRig = oralInstruments(scene, syringe)
  const flow = streams(scene)
  const canal = group(scene)
  const drop = ball(canal, bright, 0, 0, 0, 0.146)
  const channels = new Map()
  let key = '',
    tubes = [],
    tooth,
    cap,
    loaded,
    requested
  function capFor(sites) {
    if (!loaded) {
      requested ??= loadArch()
        .then((bytes) => {
          loaded = meshes(bytes)
          invalidate()
        })
        .catch(() => {
          requested = null
        })
      return requested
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
  function setRoute(sites, tool, slot, route) {
    // Locate, measure and wash share a thin tube. Reuse the same buffers
    // when replaying or scrubbing between canals of one tooth.
    const family = ['measure', 'wash', 'locate'].includes(tool)
      ? 'thin'
      : tool === 'fit'
        ? 'cone'
        : tool
    const tag = family + '-' + slot
    if (tooth !== sites) {
      for (const entry of channels.values()) for (const part of entry) part.geometry.dispose()
      channels.clear()
      tooth = sites
      key = ''
    }
    if (key === tag) return
    key = tag
    if (tubes.length) canal.remove(...tubes)
    if (channels.has(tag)) {
      tubes = channels.get(tag)
      canal.add(...tubes)
      return
    }
    tubes = []
    channels.set(tag, tubes)
    const taper = alias[tool] === 'cone' || tool === 'cone'
    const body = new T.TubeGeometry(
      route,
      140,
      taper ? 0.17 : tool === 'file' ? 0.087 : 0.063,
      9,
      false,
    )
    if (taper) {
      const attr = body.getAttribute('position')
      for (let i = 0; i <= 140; i++) {
        const center = route.getPointAt(i / 140)
        for (let j = 0; j < 10; j++) {
          const k = i * 10 + j
          const q = v()
            .fromBufferAttribute(attr, k)
            .lerp(center, (0.53 * i) / 140)
          attr.setXYZ(k, q.x, q.y, q.z)
        }
      }
    }
    tubes.push(mesh(canal, body, tool === 'dry' ? 0xfff6cd : taper ? 0xff8e2e : silver))
    if (tool === 'file' || tool === 'glide') {
      const segs = 240
      const points = []
      const frames = route.computeFrenetFrames(segs, false)
      for (let j = 0; j <= segs; j++) {
        const a = j * 0.774
        const t = j / segs
        const r = (tool === 'glide' ? 0.086 : 0.135) - t * 0.041
        const point = route
          .getPointAt(t)
          .addScaledVector(frames.normals[j], r * Math.sin(a))
          .addScaledVector(frames.binormals[j], r * Math.cos(a))
        points.push(point)
      }
      const helix = new T.CatmullRomCurve3(points)
      helix.arcLengthDivisions = 1
      tubes.push(mesh(canal, new T.TubeGeometry(helix, segs, 0.037, 7, false), alloy))
    }
  }
  const basisMat = new T.Matrix4()
  const thirdVec = new T.Vector3()
  const sideVec = new T.Vector3()
  function draw(renderer, lens, cam, sites, action, highlighted = false) {
    if (!action) return
    const { task, slot, value: t, down } = action
    const tool = task.tool
    const site = sites.main
    const model = alias[tool] || tool
    const entry = action.approach ?? 1
    const leaving = action.withdraw ?? 0
    const close = entry * (1 - leaving)
    const lift = 1 - close
    const wave = Math.sin(t * Math.PI * 6)
    for (const [name, m] of Object.entries(tools)) m.visible = name === model
    canal.visible = task.kind === 'canals'
    if (cap) cap.visible = false
    shaft.visible = model !== 'crown'
    let pos = v(...site.point),
      contact,
      canalLift = 0
    const normal = v(...site.normal)
    let direction = normal.clone(),
      scale = sites.front ? 0.78 : 1
    flow(false)
    const oral =
      (action.index === 5 || action.index === 6) && tool !== 'bite' && tool !== 'implantScan'
    const oralTip = oralRig(sites, oral ? action : null, flow, cam)
    if (oral) {
      shaft.visible = false
      contact = v(...oralTip)
    } else if (action.free) {
      pos.copy(v(...action.free))
      direction.copy(cam.up).multiplyScalar(0.82).addScaledVector(cam.forward, 0.57).normalize()
      props.bur.rotation.y = t * 67
      scale = 0.93
    } else if (canal.visible) {
      const { route, length, front, lift: rise } = insertion(sites, action)
      setRoute(sites, tool, slot, route)
      canalLift = rise
      for (const tube of tubes) {
        const ring = tube.geometry.parameters.radialSegments * 6
        tube.geometry.setDrawRange(
          0,
          Math.round((length * tube.geometry.index.count) / ring) * ring,
        )
      }
      drop.visible = tool === 'wash' && down
      drop.scale.setScalar(0.146)
      if (drop.visible) {
        drop.position.copy(route.getPointAt(length))
        flow(
          true,
          t,
          (u, i) => {
            const d = route.getPointAt(length + (front - length) * u)
            d.x += 0.11 * Math.sin(u * 18 + i)
            d.z += 0.11 * Math.cos(u * 18 + i)
            return d
          },
          ease(0, 0.09, t) * (1 - ease(0.91, 1, t)),
        )
      }
      // The irrigation callout follows the fluid front, not the cannula.
      contact = route.getPointAt(front)
      pos = route.getPointAt(0)
      if (tool === 'wash') {
        props.wash.position.y = 5 - t * 1.17 * close
        direction.addScaledVector(cam.right, 0.47).normalize()
      }
      if (model === 'file') direction.addScaledVector(cam.right, 0.13).normalize()
      if (tool === 'measure') {
        drop.visible = length > 0
        drop.position.copy(contact)
        drop.scale.setScalar(0.169 + 0.041 * wave)
      }
      if (tool === 'locate') direction.addScaledVector(cam.right, 0.28).normalize()
    } else if (model === 'crown') {
      capFor(sites)
      if (cap) {
        cap.visible = true
        cap.material.color.setHex(tool === 'temporary' || tool === 'remove' ? 0xffbe7f : 0x94dfff)
        const rise = crownHeight(tool, t, entry, leaving)
        const seat = tool === 'remove' ? 1 - t : t
        cap.material.opacity =
          tool === 'cement'
            ? 0.84 * ease(0, 0.59, rise)
            : 0.8 * (action.opacity ?? 1) * (1 - ease(0.82, 1, seat))
        cap.position.y = rise + 0.008
        cap.scale.set(sites.profile.sign * 1.012, 1.004, 1.012)
        contact = v(...sites.summit).add(cap.position)
      }
    } else if (tool === 'dam') {
      pos.set(0, 2.34 + 4.35 * (1 - ease(0, 1, t)), 0)
      direction.set(0, 1, 0)
      const [rx, rz] = sites.profile.radii
      const stretch = 1.13 - 0.18 * t
      tools.dam.scale.set(rx * stretch, Math.min(rx, rz), rz * stretch)
      scale = 1
      contact = v(0, pos.y, rz * stretch)
    } else if (tool === 'debride') {
      const pose = debridement(sites, t)
      pos.set(...pose.point)
      direction.set(...pose.direction)
    } else if (tool === 'bite' || model === 'scan') {
      direction.set(0, 1, 0)
      if (tool === 'bite') {
        pos.set(...sites.summit)
        pos.y += 0.015 + 0.41 * wave ** 2
        scale = sites.front ? 0.78 : 1.1
      } else {
        pos.set(...(tool === 'implantScan' ? scanPost(sites, t) : scanPoint(sites, t)))
        scale = sites.front ? 0.85 : 1
        // Keep the body above adjacent cusps and extend the light to the
        // prepared surface. The scanner head never follows the beam into it.
        const reach =
          tool === 'implantScan' ? 1.49 : Math.max(1.49, (sites.top - 0.22 - pos.y) / scale + 1.12)
        props.scan.light.visible = down
        props.scan.light.scale.y = reach / 1.49
        props.scan.head.position.y = reach + 0.37
      }
    } else if (tool === 'mirror') {
      contact = v(...mirrorPoint(sites, action.index))
      direction.copy(cam.up).addScaledVector(cam.right, -0.37).normalize()
      pos
        .copy(contact)
        .addScaledVector(cam.up, 0.32)
        .addScaledVector(cam.right, -1.21 + 0.36 * wave)
        .addScaledVector(cam.forward, sites.front ? 2.35 : 2.9)
      props.mirror.rotation.y = -0.2 + 0.32 * wave
    } else if (isSweep(tool)) {
      const edge = edgeSite(sites, tool, t)
      pos = v(...edge.point)
      direction = v(...edge.normal)
      direction.y = tool === 'scaler' ? 0.83 : tool === 'buff' ? 0.31 : 0.76
      direction.addScaledVector(cam.right, 0.19).normalize()
      if (model === 'bur') props.bur.rotation.y = t * 168
      if (model === 'polish') props.polish.rotation.y = t * 157
      if (tool === 'scaler') {
        pos.addScaledVector(cam.up, Math.sin(t * 160) * 0.041)
        flow(
          down,
          t,
          (u, i) =>
            pos
              .clone()
              .addScaledVector(direction, 0.33 + u * 0.56)
              .addScaledVector(cam.right, Math.cos(i * 3.76) * u * 0.69)
              .addScaledVector(cam.up, 0.31 * Math.sin(i * 3.51) * u - 0.82 * u * u),
          0.9,
        )
      }
    } else if (tool === 'core') {
      pos.set(...corePoint(sites, t))
      direction.set(0.39, 1, 0.12).normalize()
      props.inject.position.y = 5 - t * 1.28
    } else if (tool === 'bur') {
      pos.set(...cavityPoint(sites, action))
      if (!down && !action.automatic) pos.addScaledVector(normal, 0.33)
      props.bur.rotation.y = t * 114
    } else {
      pos.set(...cavityPoint(sites, action))
      const side = v(...site.side)
      const tilt =
        model === 'lamp'
          ? 0.11
          : tool === 'spray' || tool === 'polish'
            ? 0
            : tool === 'spoon'
              ? 0.09
              : 0.18
      direction.addScaledVector(side, tilt).normalize()
      if (tool === 'spray') {
        const floor = pos.clone().addScaledVector(normal, -site.cavity * 0.92)
        contact = floor
        // Use the actual nozzle frame, including the incisor's oblique axis.
        const axis = sideVec.copy(cam.right).addScaledVector(normal, -cam.right.dot(normal))
        if (axis.lengthSq() < 0.01) axis.copy(side)
        axis.normalize()
        const nozzle = pos
          .clone()
          .addScaledVector(axis, 0.49 * scale)
          .addScaledVector(normal, 1.22 * scale)
        const tip = pos
          .clone()
          .addScaledVector(axis, -0.68 * scale)
          .addScaledVector(normal, 0.04 * scale)
        flow(
          down,
          t,
          (u, i) => {
            const p =
              u < 0.48
                ? nozzle.clone().lerp(floor, u / 0.48)
                : floor.clone().lerp(tip, (u - 0.48) / 0.52)
            p.addScaledVector(cam.right, (0.16 * Math.cos(i * 2.37) - 0.24) * Math.sin(u * Math.PI))
            return p.addScaledVector(cam.forward, 0.08 * Math.sin(i * 1.73))
          },
          1.15 * ease(0, 0.09, t) * (1 - ease(0.91, 1, t)),
        )
      }
      if (tool === 'air') {
        props.air.visible = down
        props.air.position.y = 0.09 * wave
      }
      if (model === 'inject') props.inject.position.y = 5 - t * 1.28
      if (model === 'lamp') props.lamp.visible = down
      if (tool === 'polish') props.polish.rotation.y = t * 94
    }
    contact ??= pos.clone()
    // All rigid tools enter and retract smoothly. Keep flexible shafts
    // attached to the orifice while their tips follow the curved root path.
    if (action.automatic) {
      const rise = canal.visible
        ? action.transfer
          ? 0
          : canalLift * 0.28
        : action.transfer
          ? lift * 0.16
          : lift
      pos.addScaledVector(direction, rise * 3.4).addScaledVector(cam.up, rise * 2.9)
      scale *= action.opacity
    }
    // A local coordinate frame keeps the handpiece on the camera-right side.
    thirdVec.crossVectors(cam.right, direction)
    if (thirdVec.lengthSq() < 0.01) thirdVec.crossVectors(cam.up, direction)
    thirdVec.normalize()
    sideVec.crossVectors(direction, thirdVec).normalize()
    shaft.quaternion.setFromRotationMatrix(basisMat.makeBasis(sideVec, direction, thirdVec))
    shaft.position.copy(pos)
    shaft.scale.setScalar(scale)
    if (tool === 'file' || tool === 'glide') shaft.rotateY((slot + t) * 33)
    if (tool === 'dam') shaft.quaternion.identity()
    // A section or translucent teaching view should not occlude the guide.
    if (backdrop) backdrop.material.depthWrite = !action.overlay || oral
    const saved = highlighted ? new Map() : null
    if (highlighted)
      scene.traverseVisible((o) => {
        const color = o.material?.emissive
        if (!color || saved.has(color)) return
        saved.set(color, color.clone())
        color.setHex(0x855017)
      })
    renderer.render(scene, lens)
    if (saved) for (const [color, value] of saved) color.copy(value)
    return contact.toArray()
  }
  const ray = new T.Raycaster()
  function hits(x, y, lens, obstruction) {
    ray.setFromCamera({ x, y }, lens)
    ray.far = obstruction ? ray.ray.origin.distanceTo(obstruction) + 0.095 : Infinity
    const list = []
    scene.traverseVisible((o) => {
      if (o !== backdrop && o.isMesh && o.material.opacity > 0.42 && o.geometry.drawRange.count > 0)
        list.push(o)
    })
    return ray.intersectObjects(list, false).length > 0
  }
  // Compile the variants together, including instanced water and the
  // transparent curing light, while the first stage is still visible.
  const precompile = (renderer, lens) => renderer.compileAsync(scene, lens)
  return { draw, hits, prepareCrown: capFor, precompile }
}
