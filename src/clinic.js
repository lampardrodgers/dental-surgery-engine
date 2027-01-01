// A miniature treatment room, built from rounded primitives. The static backdrop
// is rendered only on resize. The same scene becomes explorable in room mode.
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { add, ball, box, cyl, group, lighting, mesh, pipe, ring, rod, v } from './shapes.js'

const white = 0xfffdfa,
  blue = 0x78c5ff,
  sky = 0xb4e7ff,
  pink = 0xff98b1,
  mint = 0x53dccb,
  aqua = 0x82e6e2,
  yellow = 0xffc96a,
  ink = 0x384974,
  navy = 0x5681bc,
  pearl = 0xe9f6ff,
  teal = 0x39afa9,
  trim = 0xbfd5eb,
  wood = 0xffdaaf,
  steel = 0x99b4cc
const lit = (color) => new T.MeshBasicMaterial({ color })
function contact() {
  const el = document.createElement('canvas')
  el.width = el.height = 128
  const ctx = el.getContext('2d')
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, '#34568db0')
  g.addColorStop(0.48, '#436eaa4a')
  g.addColorStop(1, '#6597be00')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const map = new T.CanvasTexture(el)
  map.colorSpace = T.SRGBColorSpace
  const shadow = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map })
  const plane = new T.PlaneGeometry(2, 2)
  return (p, x, z, w, d, y = 0.009) => {
    const m = add(p, new T.Mesh(plane, shadow), x, y, z)
    m.scale.set(w, d, 1)
    m.rotation.x = -Math.PI / 2
  }
}
function face(g, x, y, z, s = 1) {
  const p = group(g, x, y, z)
  p.scale.setScalar(s)
  for (const k of [-1, 1]) {
    ball(p, ink, k * 0.225, 0.04, 0, 0.046, 0.064, 0.032)
    ball(p, white, k * 0.225 - 0.011, 0.064, 0.031, 0.012)
    ball(p, pink, k * 0.307, -0.054, -0.007, 0.07, 0.037, 0.022)
  }
  pipe(
    p,
    ink,
    [
      [-0.064, 0, 0],
      [0, -0.043, 0.011],
      [0.064, 0, 0],
    ],
    0.015,
  )
}
function mascot(g, x, y, z, scale) {
  const p = group(g, x, y, z)
  p.scale.setScalar(scale)
  for (const k of [-1, 1]) {
    ball(p, white, k * 0.226, 0.2, 0, 0.39, 0.41, 0.3)
    ball(p, white, k * 0.316, -0.125, 0, 0.226, 0.47, 0.224).rotation.z = k * -0.12
  }
  box(p, white, 0, 0.086, 0, 1.02, 0.69, 0.52, 0.25)
  face(p, 0, 0.128, 0.279, 1.05)
}
function plant(g, x, y, z, s, c = white) {
  const p = group(g, x, y, z)
  p.scale.setScalar(s)
  cyl(p, c, 0, 0.35, 0, 0.42, 0.66, 0.31)
  cyl(p, c, 0, 0.655, 0, 0.445, 0.13)
  cyl(p, 0x997770, 0, 0.726, 0, 0.387, 0.015)
  face(p, 0, 0.355, 0.368, 0.78)
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4,
      r = i < 3 ? 0.16 : 0.42 + 0.14 * Math.sin(i)
    const target = [Math.cos(a) * r, (i < 3 ? 1.73 : 1.26) + 0.19 * Math.cos(i), Math.sin(a) * r]
    rod(p, teal, [0, 0.68, 0], target, 0.026)
    const leaf = ball(
      p,
      [0x4cc99f, 0x78e1b6, 0x50c8a7, 0x9eda95][i % 4],
      ...target,
      0.182,
      0.42,
      0.082,
    )
    leaf.rotation.order = 'YXZ'
    leaf.rotation.y = -a
    leaf.rotation.z = -r * 1.6
  }
}
function bottle(g, x, y, z, color, h, r = 0.155, pump = false) {
  const p = group(g, x, y, z)
  cyl(p, color, 0, h * 0.43, 0, r, h * 0.78)
  ball(p, color, 0, h * 0.815, 0, r, h * 0.102, r)
  cyl(p, white, 0, h * 0.96, 0, r * 0.64, h * 0.16)
  cyl(p, white, 0, h * 0.49, 0, r + 0.004, h * 0.32)
  box(p, color, 0, h * 0.49, r + 0.005, 0.11, 0.074, 0.02, 0.01)
  if (pump) {
    cyl(p, steel, 0, h * 1.09, 0, 0.043, 0.11)
    box(p, color, -0.075, h * 1.17, 0, 0.28, 0.054, 0.125, 0.025)
  }
}
function shell(g) {
  box(g, 0xf4faff, 0, -0.11, 0, 38, 0.22, 38, 0)
  for (let i = -9; i <= 9; i++) {
    box(g, 0xd2e4f7, i * 2.08, 0.001, 0, 0.014, 0.002, 38, 0)
    box(g, 0xd2e4f7, 0, 0.001, i * 2.08, 38, 0.002, 0.014, 0)
  }
  box(g, 0xf7faff, 0, 5.85, -5.3, 37, 13, 0.3, 0)
  box(g, 0xdceeff, 0, 1.43, -5.04, 37, 2.86, 0.16)
  box(g, white, 0, 2.88, -4.96, 37, 0.13, 0.2)
  box(g, white, 0, 0.16, -4.93, 37, 0.32, 0.23)
  for (const k of [-1, 1]) {
    const wall = group(g, k * 12.62, 0, 0)
    wall.rotation.y = (-k * Math.PI) / 2
    box(wall, 0xaccdec, 0, 3.42, -0.048, 3.56, 6.82, 0.238)
    box(wall, white, 0, 3.36, 0.052, 3.23, 6.72, 0.163)
    box(wall, sky, 0, 4.79, 0.139, 2.53, 2.82, 0.11)
    box(wall, navy, -1.12, 3.02, 0.243, 0.58, 0.078, 0.084)
    for (const side of [-1, 1]) {
      const a = group(wall, side * 3.69, 5.39, 0)
      box(a, wood, 0, 0, -0.03, 2.56, 3.06, 0.119)
      box(a, white, 0, 0, 0.051, 2.41, 2.92, 0.066)
      box(a, k * side < 0 ? aqua : pink, 0, 0, 0.094, 2.04, 2.5, 0.033)
      if (side > 0) mascot(a, 0, 0, 0.36, 1.37)
      else {
        box(a, white, 0, 0, 0.21, 1.47, 0.54, 0.13)
        box(a, white, 0, 0, 0.21, 0.54, 1.47, 0.13)
      }
    }
    plant(wall, -3.48, 0, 1.1, 1.77, white)
    box(g, white, k * 12.9, 6, 0, 0.2, 12, 18)
    box(g, 0xdceeff, k * 12.8, 1.46, 0, 0.16, 2.9, 18)
  }
  box(g, white, 0, 11.5, 0, 31, 0.34, 28)
  // Recessed window with a tiny garden outside.
  const p = group(g, -4.35, 5.58, -4.73)
  box(p, 0xcce3f6, 0, 0, -0.25, 8.15, 5.39, 0.28, 0.14)
  box(p, lit(0xb8ebff), 0, 0, -0.09, 7.84, 5.09, 0.11)
  const fluff = lit(0xf5fcff)
  for (const [x, y, s] of [
    [-2.3, 1.22, 0.85],
    [1.38, 0.61, 1.14],
    [0.03, 1.88, 0.42],
  ]) {
    for (const k of [-1, 0, 1])
      ball(
        p,
        fluff,
        x + k * 0.46 * s,
        y + (k === 0 ? 0.14 : 0),
        0,
        0.48 * s,
        (k === 0 ? 0.41 : 0.27) * s,
        0.083,
      )
  }
  for (let i = 0; i < 12; i++) {
    const x = i * 0.63 - 3.47
    const y = -1.95 + 0.15 * Math.cos(i * 2.4)
    box(p, i % 2 ? 0xfff1e5 : 0xe4f2fe, x, y, 0.03, 0.58, 0.98 + Math.sin(i * 1.5) * 0.32, 0.065)
    for (let j = 0; j < 2; j++) box(p, sky, x + 0.15 - j * 0.3, y + 0.17, 0.081, 0.13, 0.21, 0.031)
  }
  for (let i = 0; i < 17; i++)
    ball(
      p,
      i % 2 ? 0x9feac8 : 0x79d9c0,
      -3.5 + i * 0.435,
      -2.125 + 0.08 * Math.sin(i * 2.3),
      0.11,
      0.44,
      0.384 + Math.sin(i * 0.9) * 0.102,
      0.075,
    )
  for (const k of [-1, 1]) {
    box(p, white, k * 3.98, 0, 0.19, 0.22, 5.34, 0.25)
    box(p, white, 0, k * 2.55, 0.19, 8.03, 0.23, 0.24)
  }
  for (const x of [-1.34, 1.34]) box(p, white, x, 0, 0.21, 0.144, 5.12, 0.2)
  box(p, white, 0, 1.15, 0.2, 7.98, 0.14, 0.2)
  box(p, wood, 0, -2.66, 0.29, 8.38, 0.19, 0.84, 0.08)
  box(p, white, 0, 2.68, 0.24, 8.48, 0.24, 0.38, 0.12)
  for (const k of [-1, 1])
    for (let j = 0; j < 4; j++) {
      const curtain = box(
        p,
        j % 2 ? 0xace2ff : 0xc8f0ff,
        k * (3.95 - 0.19 * j),
        -0.04,
        0.44,
        0.29,
        5.27,
        0.27,
        0.14,
      )
      curtain.rotation.z = -k * 0.026
    }
  plant(p, -2.91, -2.56, 0.56, 0.81, yellow)
  mascot(p, 2.93, -2.035, 0.44, 0.9)
}
function cabinets(g) {
  const p = group(g, 5.85, 0, -3.69)
  box(p, 0x90b4ce, 0, 0.18, 0, 9.69, 0.36, 1.68)
  box(p, white, 0, 1.38, 0, 10.19, 2.48, 1.96, 0.11)
  box(p, wood, 0, 2.62, 0, 10.33, 0.19, 2.11, 0.082)
  box(p, white, 0, 2.72, 0, 10.46, 0.12, 2.16)
  for (let j = -2; j <= 2; j++)
    for (let k = 0; k < 3; k++) {
      const y = 0.67 + k * 0.769
      box(p, j % 2 === 0 ? 0xcdedff : 0xc2f2ed, j * 2.01, y, 0.99, 1.945, 0.72, 0.185, 0.08)
      box(p, white, j * 2.01, y + 0.084, 1.105, 0.72, 0.094, 0.108, 0.04)
    }
  // Sink and the gooseneck tap.
  const sink = group(p, 1.32, 2.77, 0.117)
  ball(sink, white, 0, 0.262, 0, 1, 0.39, 0.69)
  ring(sink, white, 0, 0.52, 0, 0.814, 0.11).scale.y = 0.72
  sink.children.at(-1).rotation.x = -Math.PI / 2
  ball(sink, sky, 0, 0.534, 0, 0.746, 0.052, 0.467)
  pipe(
    sink,
    steel,
    [
      [0, 0.03, -0.81],
      [0, 0.85, -0.81],
      [0, 1.18, -0.61],
      [0, 1.22, -0.22],
      [0, 1.05, -0.07],
    ],
    0.078,
  )
  cyl(sink, steel, 0, 1.05, -0.07, 0.098, 0.16)
  bottle(p, 2.74, 2.8, 0.16, mint, 0.92, 0.227, true)
  bottle(p, 3.32, 2.8, 0.28, pink, 0.72, 0.175, true)
  plant(p, 4.4, 2.8, 0.17, 1.15, white)
  for (let i = 0; i < 5; i++)
    bottle(
      p,
      -3.7 + 0.48 * i,
      2.8,
      0.03,
      [aqua, pink, yellow, blue, mint][i],
      0.72 + 0.1 * Math.cos(i * 2),
      0.198,
      i === 0,
    )
  for (let j = 0; j < 2; j++) {
    box(p, wood, 0.05, 4.89 + 1.5 * j, -0.87, 4.73, 0.15, 0.84, 0.07)
    for (let i = 0; i < 4; i++) {
      const col = [pink, blue, mint, yellow][(i + j) % 4]
      if (j === 1 && i === 2) continue
      const x = -1.78 + i * 0.61,
        y = 4.97 + 1.5 * j
      box(p, col, x, y + 0.47, -0.85, 0.548, 0.92, 0.56)
      box(p, white, x, y + 0.49, -0.542, 0.42, 0.54, 0.043)
      box(p, col, x, y + 0.49, -0.51, 0.051, 0.24, 0.023)
      box(p, col, x, y + 0.49, -0.51, 0.24, 0.051, 0.023)
    }
    if (j === 0) plant(p, 1.73, 4.97, -0.76, 0.77, pink)
    else mascot(p, 1.49, 7.01, -0.77, 0.88)
  }
  // Rounded wall cupboards.
  for (const j of [0, 1]) {
    const x = 3.29 + j * 1.64
    box(p, white, x, 6.26, -0.6, 1.624, 2.92, 1.2, 0.14)
    box(p, sky, x, 5.15, 0.015, 0.64, 0.12, 0.128)
  }
  const clock = group(g, 1.07, 6.97, -4.76)
  rod(clock, mint, [0, 0, -0.16], [0, 0, 0.04], 1.02)
  rod(clock, white, [0, 0, 0.05], [0, 0, 0.085], 0.91)
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    ball(clock, i % 3 ? blue : pink, 0.765 * Math.sin(a), 0.765 * Math.cos(a), 0.1, 0.044)
  }
  for (const pt of [
    [0.49, 0.38, 0.146],
    [-0.35, 0.18, 0.147],
  ])
    rod(clock, ink, [0, 0, 0.137], pt, 0.047)
  ball(clock, 0xff8179, 0, 0, 0.168, 0.083)
}
function chair(g, shadow) {
  const p = group(g, -3.53, 0, 0.58)
  p.rotation.y = 0.94
  shadow(p, 0.1, 0, 2.45, 3.67)
  box(p, trim, 0, 0.136, 0, 2.21, 0.22, 3.14, 0.105)
  box(p, white, 0, 0.26, 0, 2.19, 0.34, 3.07, 0.16)
  box(p, 0xbce6fa, 0, 0.65, 0.12, 1.33, 0.68, 1.35, 0.19)
  cyl(p, steel, 0, 1, 0.075, 0.48, 1.08)
  cyl(p, white, 0, 1.37, 0.075, 0.65, 0.52)
  box(p, white, 0, 1.72, 0.07, 2.17, 0.5, 2.3, 0.24)
  box(p, 0x35b9c4, 0, 1.94, 0.07, 2.21, 0.26, 2.1, 0.13)
  box(p, mint, 0, 2.095, 0.07, 2.18, 0.37, 2.24, 0.18)
  const back = group(p, 0, 1.97, -0.99)
  back.rotation.x = -0.59
  box(back, white, 0, 1.46, -0.075, 2.12, 3.04, 0.49, 0.24)
  box(back, teal, 0, 1.49, 0.12, 2.15, 3.05, 0.31, 0.145)
  box(back, mint, 0, 1.49, 0.274, 2.17, 3.03, 0.458, 0.225)
  box(back, aqua, 0, 2.35, 0.382, 2.05, 1.21, 0.38, 0.19)
  box(back, steel, 0, 3.28, 0, 0.32, 0.95, 0.16)
  box(back, white, 0, 3.73, 0.2, 1.64, 1.05, 0.47, 0.23)
  box(back, mint, 0, 3.75, 0.394, 1.68, 0.98, 0.48, 0.235)
  face(back, 0, 3.81, 0.645, 1.35)
  const foot = group(p, 0, 2.04, 1.03)
  foot.rotation.x = 0.41
  box(foot, white, 0, -0.25, 1.31, 1.99, 0.39, 3, 0.186)
  box(foot, mint, 0, -0.01, 1.2, 2.025, 0.34, 2.73, 0.169)
  box(foot, 0x9de9ee, 0, 0.022, 2.19, 2.066, 0.327, 0.86, 0.16)
  for (const k of [-1, 1]) {
    const x = k * 1.15
    pipe(
      p,
      steel,
      [
        [x * 0.82, 1.77, 0.465],
        [x, 1.99, 0.46],
        [x, 2.62, 0.28],
        [x, 2.67, -0.3],
        [x, 2.65, -1.1],
      ],
      0.086,
    )
    box(p, white, x, 2.69, -0.342, 0.366, 0.22, 1.92, 0.108)
    box(p, aqua, x, 2.78, -0.342, 0.365, 0.135, 1.89)
  }
  const stool = group(g, -6.43, 0, 1.66)
  shadow(stool, 0, 0, 1.36, 1.18)
  for (let i = 0; i < 5; i++) {
    const a = (2 * Math.PI * i) / 5
    const x = Math.sin(a) * 0.78,
      z = Math.cos(a) * 0.78
    rod(stool, white, [0, 0.34, 0], [x, 0.21, z], 0.086)
    ball(stool, navy, x, 0.123, z, 0.127)
  }
  cyl(stool, steel, 0, 0.92, 0, 0.111, 1.32)
  cyl(stool, white, 0, 1.51, 0, 0.693, 0.22)
  cyl(stool, pink, 0, 1.72, 0, 0.759, 0.266)
  ball(stool, 0xffabc0, 0, 1.825, 0, 0.759, 0.148, 0.759)
  pipe(
    stool,
    steel,
    [
      [0, 1.4, -0.4],
      [-0.2, 1.56, -0.74],
      [-0.25, 2.54, -0.76],
    ],
    0.074,
  )
  box(stool, pink, -0.23, 2.62, -0.77, 1.31, 0.729, 0.403, 0.19).rotation.y = 0.45
}
function examLight(g) {
  const pole = group(g, -6.4, 0, -1.7)
  cyl(pole, white, 0, 3.46, 0, 0.153, 6.9)
  cyl(pole, steel, 0, 5.57, 0, 0.168, 0.27)
  cyl(pole, blue, 0, 6.95, 0, 0.277, 0.58)
  pipe(
    pole,
    white,
    [
      [0, 6.92, 0],
      [0.1, 7.4, 0],
      [2.25, 7.96, 0.7],
      [3.41, 7.83, 1.27],
    ],
    0.152,
  )
  rod(pole, white, [3.41, 7.83, 1.27], [3.13, 6.86, 2.64], 0.15)
  for (const xyz of [
    [3.41, 7.83, 1.27],
    [3.13, 6.86, 2.64],
  ]) {
    ball(pole, trim, ...xyz, 0.277)
    ball(pole, blue, xyz[0], xyz[1], xyz[2] + 0.17, 0.171)
  }
  const p = group(pole, 3.13, 6.332, 2.64)
  p.rotation.order = 'YXZ'
  p.rotation.y = 0.42
  p.rotation.x = 0.41
  rod(p, white, [0, 0.156, -0.15], [0, 0.6, 0], 0.128)
  box(p, white, 0, 0, 0, 2.52, 1.226, 0.575, 0.28)
  box(p, 0xb2d4f2, 0, 0, 0.184, 2.305, 1.08, 0.354, 0.176)
  const lights = lit(0xfff9ce)
  for (const k of [-1, 1]) {
    box(p, navy, k * 0.493, 0, 0.36, 0.94, 0.825, 0.102)
    for (let i = 0; i < 6; i++) {
      const a = (2 * Math.PI * i) / 6
      ball(
        p,
        lights,
        k * 0.498 + 0.298 * Math.sin(a),
        0.269 * Math.cos(a),
        0.421,
        0.111,
        0.106,
        0.068,
      )
    }
    ball(p, lights, k * 0.5, 0, 0.43, 0.12, 0.12, 0.075)
    pipe(
      p,
      aqua,
      [
        [k * 1.026, 0.33, 0.12],
        [k * 1.521, 0.342, 0.25],
        [k * 1.561, 0, 0.29],
        [k * 1.521, -0.342, 0.25],
        [k * 1.026, -0.33, 0.12],
      ],
      0.08,
    )
  }
  const light = add(p, new T.PointLight(0xffe4bb, 3.2, 6), 0, -0.52, 0.95)
  return (on) => {
    lights.color.set(on ? 0xfff9ce : 0xadcce6)
    light.visible = on
  }
}
function cart(g, shadow) {
  const p = group(g, 5.76, 0, 1.23)
  p.rotation.y = -0.29
  shadow(p, 0, 0, 2.2, 1.42)
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      const x = a * 1.1,
        z = b * 0.6
      ball(p, navy, x, 0.16, z, 0.159)
      cyl(p, white, x, 0.42, z, 0.088, 0.44)
      cyl(p, steel, x, 1.67, z, 0.073, 2.41)
    }
  for (let i = 0; i < 3; i++) {
    const y = 0.57 + i * 1.14
    box(p, white, 0, y, 0, 2.62, 0.33, 1.54, 0.139)
    box(p, pink, 0, y + 0.106, 0, 2.63, 0.138, 1.55)
    box(p, pearl, 0, y + 0.18, 0, 2.41, 0.08, 1.29)
  }
  for (let i = 0; i < 3; i++)
    box(p, [sky, aqua, white][i], 0.44, 0.884 + i * 0.217, 0, 1.122, 0.22, 0.988, 0.102)
  box(p, blue, -0.482, 2.1, 0, 1.2, 0.398, 0.935, 0.114)
  ball(p, white, -0.505, 2.37, 0, 0.325, 0.342, 0.129)
  bottle(p, 0.57, 1.93, 0.029, aqua, 0.717, 0.21)
  bottle(p, 0.977, 1.93, 0.18, yellow, 0.61)
  pipe(
    p,
    white,
    [
      [1.16, 2.72, 0],
      [1.62, 2.92, 0],
      [1.67, 3.39, 0],
      [1.26, 3.48, 0],
    ],
    0.073,
  )
  const machine = group(p, 0.45, 3.51, -0.02)
  box(machine, white, 0, 0, 0, 1.42, 0.943, 1.107, 0.18)
  box(machine, sky, 0, 0.032, 0.53, 1.18, 0.682, 0.116)
  box(machine, ink, -0.212, 0.084, 0.61, 0.592, 0.338, 0.07)
  pipe(
    machine,
    mint,
    [
      [-0.469, 0.076, 0.658],
      [-0.321, 0.076, 0.658],
      [-0.25, 0.177, 0.658],
      [-0.194, 0.016, 0.658],
      [-0.14, 0.099, 0.658],
      [0.001, 0.086, 0.658],
    ],
    0.014,
  )
  rod(machine, pink, [0.334, 0.047, 0.598], [0.334, 0.047, 0.723], 0.152)
  box(p, white, -0.92, 3.24, 0.395, 1.02, 0.27, 0.866)
  for (let i = 0; i < 3; i++) {
    const x = -1.24 + i * 0.32
    pipe(
      p,
      steel,
      [
        [x, 3.24, 0.56],
        [x, 2.76, 1],
        [x + 0.09, 1.37 - i * 0.19, 1.084],
        [x + 0.697, 1.34 - i * 0.17, 1.124],
        [0.54, 2.68, 0.5],
      ],
      0.04,
    )
    rod(p, white, [x, 3.16, 0.55], [x, 3.94, 0.236], 0.091, 0.113)
    rod(p, [mint, pink, blue][i], [x, 3.61, 0.38], [x, 3.771, 0.307], 0.123)
    pipe(
      p,
      steel,
      [
        [x, 3.936, 0.243],
        [x, 4.089, 0.17],
        [x - 0.068, 4.23, 0.28],
        [x - 0.11, 4.21, 0.367],
      ],
      0.044,
    )
    if (i === 0) ball(p, steel, x - 0.096, 4.226, 0.31, 0.102)
  }
}
export function clinic(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  const scene = new T.Scene()
  scene.background = new T.Color(0xe7f6ff)
  const sun = lighting(scene)
  sun.castShadow = true
  sun.shadow.intensity = 0.46
  add(scene, new T.DirectionalLight(0xf5fcff, 0.53), 1, 1, 6)
  sun.shadow.mapSize.set(1536, 1536)
  Object.assign(sun.shadow.camera, {
    left: -12,
    right: 12,
    bottom: -10,
    top: 11,
    near: 0.5,
    far: 34,
  })
  sun.shadow.normalBias = 0.027
  sun.shadow.bias = -0.00031
  sun.shadow.radius = 4
  const shadow = contact()
  shell(scene)
  cabinets(scene)
  chair(scene, shadow)
  cart(scene, shadow)
  const light = examLight(scene)
  const cam = new T.PerspectiveCamera(36.5, 1, 0.1, 65)
  const controls = new OrbitControls(cam, canvas)
  Object.assign(controls, {
    enabled: false,
    enablePan: false,
    minDistance: 7.4,
    maxDistance: 18,
    minPolarAngle: 0.99,
    maxPolarAngle: 1.74,
    minAzimuthAngle: -0.69,
    maxAzimuthAngle: 0.69,
  })
  let drawQueued = false
  function draw() {
    drawQueued = false
    renderer.render(scene, cam)
  }
  function scheduleDraw() {
    if (!drawQueued) {
      drawQueued = true
      requestAnimationFrame(draw)
    }
  }
  function reset() {
    cam.position.set(0, 4.6, 14.58)
    controls.target.set(0, 3.67, 0)
    controls.update()
    draw()
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    // Blurred backdrop only needs moderate pixels; interactive tour gets full crisp native DPR.
    const dpr = controls.enabled
      ? Math.min(3, Math.max(1, devicePixelRatio), Math.max(1, Math.sqrt(8000000 / (w * h))))
      : Math.min(devicePixelRatio, 1, Math.sqrt(921600 / (w * h)))
    const bw = Math.max(1, Math.round(w * dpr)),
      bh = Math.max(1, Math.round(h * dpr))
    if (canvas.width !== bw || canvas.height !== bh) renderer.setSize(bw, bh, false)
    cam.aspect = w / h
    cam.fov = cam.aspect < 1.36 ? Math.min(62, (36.5 * 1.36) / cam.aspect) : 36.5
    cam.updateProjectionMatrix()
    draw()
  }
  resize()
  reset()
  let resizeTimer
  new ResizeObserver(() => {
    if (import.meta.env?.MODE !== 'ios' || controls.enabled) return resize()
    clearTimeout(resizeTimer)
    resizeTimer = setTimeout(resize, 140)
  }).observe(canvas)
  controls.addEventListener('change', scheduleDraw)
  return {
    reset,
    draw,
    toggleLight(on) {
      light(on)
      draw()
    },
    tour(on) {
      controls.enabled = on
      resize()
      if (!on) reset()
    },
  }
}
