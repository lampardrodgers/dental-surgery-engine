// Props for assessment, isolation and restoration. Only the sheet uses
// fixed tooth axes. The other instruments use the camera-facing handpiece frame.
import * as T from 'three'
import { ball, box, cyl, group, mesh, pipe, ring, rod } from './shapes.js'
const steel = 0xb3cade,
  blue = 0x286ada,
  ink = 0x284465,
  white = 0xf3faff,
  mint = 0x12c4af

function grip(parent, y, accent) {
  cyl(parent, steel, 0, y + 0.26, 0, 0.29, 0.56, 0.11)
  cyl(parent, white, 0, y + 2.78, 0, 0.32, 4.55, 0.29)
  for (let i = 0; i < 7; i++) cyl(parent, steel, 0, y + 1.3 + i * 0.22, 0, 0.32, 0.08)
  for (const d of [0.63, 4.7]) cyl(parent, accent, 0, y + d, 0, 0.33, 0.16)
  cyl(parent, steel, 0, y + 5.45, 0, 0.14, 0.8, 0.314)
}
function mirror(g) {
  const disk = group(g, 0, 1.04, 0)
  disk.rotation.x = -0.24
  disk.rotation.y = -0.38
  ring(disk, steel, 0, 0, 0, 1, 0.091)
  cyl(disk, ink, 0, 0, -0.025, 1, 0.14).rotation.x = Math.PI / 2
  cyl(disk, 0x9dd8e8, 0, 0, 0.059, 0.956, 0.044).rotation.x = Math.PI / 2
  for (const d of [-0.34, -0.02]) {
    const beam = box(disk, 0xdbf9ff, d, 0, 0.083, d === -0.34 ? 0.23 : 0.072, 1.48, 0.018)
    beam.rotation.z = -0.53
  }
  pipe(
    g,
    steel,
    [
      [0, 2, 0],
      [0.08, 2.4, 0],
      [0.54, 2.88, 0],
      [0.64, 3.4, 0],
    ],
    0.096,
  )
  grip(group(g, 0.64, 0, 0), 3.31, blue)
  return disk
}
function explorer(g, blade = false) {
  pipe(
    g,
    steel,
    [
      [0, 0, 0],
      [0, 0.98, 0],
      [0.35, 1.36, 0],
      [0.12, 1.94, 0],
      [0, 2.23, 0],
    ],
    0.073,
  )
  if (blade) {
    ball(g, 0xa0b7ce, -0.16, 0.037, 0, 0.26, 0.081, 0.126).rotation.z = 0.24
  } else {
    for (const h of [0.19, 0.49, 0.79]) cyl(g, ink, 0, h, 0, 0.081, 0.13)
    ball(g, steel, 0, 0, 0, 0.071)
  }
  grip(g, 2.2, blade ? mint : blue)
}
function scan(g) {
  const head = group(g, 0, 1.86, 0)
  box(head, white, 1.65, 0.24, 0, 4.95, 1.16, 1.66, 0.34)
  box(head, ink, 0.07, -0.29, 0, 1.47, 0.15, 1.29)
  box(head, 0x46ffee, 0.07, -0.37, 0, 1.08, 0.042, 0.87)
  box(head, ink, 3.66, 0.24, 0, 0.21, 1.21, 1.72, 0.13)
  box(head, white, 5.59, 0.24, 0, 3.76, 1.54, 1.91, 0.55)
  box(head, blue, 5.27, 0.18, 0.93, 1.12, 0.58, 0.083)
  ball(head, mint, 4.27, 0.18, 0.89, 0.128)
  const light = group(g)
  const ray = new T.MeshBasicMaterial({
    color: 0x31fcea,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  })
  box(light, ray, 0, 0.77, 0, 0.1, 1.5, 2.67, 0.02)
  box(light, 0x04ebd7, 0, 0.047, 0, 0.093, 0.072, 2.67)
  return { light, head }
}
function bite(g) {
  box(g, 0x4e71e6, 0, 0.04, 0, 6.44, 0.079, 2.81, 0.038)
  for (const sign of [-1, 1]) {
    box(g, steel, 3.34, sign * 0.144, 0, 1.24, 0.2, 2.11)
    rod(g, steel, [3.75, sign * 0.14, 0], [6.78, sign * 0.42, 0], 0.16, 0.269)
    rod(g, steel, [6.78, sign * 0.42, 0], [9.13, 0, 0], 0.269, 0.226)
  }
}
function air(g) {
  pipe(
    g,
    steel,
    [
      [0, 1.03, 0],
      [0.29, 1.92, 0],
      [1.02, 2.49, 0],
      [1.07, 3.28, 0],
    ],
    0.137,
  )
  grip(group(g, 1.07, 0, 0), 3.13, mint)
  const breeze = group(g)
  for (const dx of [-1, 0, 1]) {
    pipe(
      breeze,
      0x92e6fa,
      [
        [dx * 0.33, -0.23, 0.02],
        [dx * 0.26, 0.27, 0.03],
        [dx * 0.08, 0.85, 0.012],
      ],
      0.032,
    )
  }
  return breeze
}
function dam(g) {
  // Make an elliptical collar for each tooth and stretch the outer edge
  // into a rounded square. The folded silicone rises to the clamp.
  const geometry = new T.RingGeometry(1, 1.67, 92, 7)
  const vertices = geometry.attributes.position
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i),
      y = vertices.getY(i)
    const r = Math.hypot(x, y),
      t = (r - 1) / 0.67
    const scale = 1 + t * (r / Math.pow(x ** 6 + y ** 6, 1 / 6) - 1)
    vertices.setXYZ(
      i,
      x * scale,
      -0.25 * Math.sin(t * Math.PI) + 0.032 * Math.cos(8 * Math.atan2(x, y)),
      y * scale,
    )
  }
  geometry.computeVertexNormals()
  mesh(
    g,
    geometry,
    new T.MeshStandardMaterial({ color: 0x29cbb3, side: T.DoubleSide, roughness: 0.72 }),
  )
  ring(g, 0x087f89, 0, 0, 0, 0.995, 0.027).rotation.x = Math.PI / 2
  for (const sign of [-1, 1]) {
    box(g, steel, sign * 1.045, 0.08, 0, 0.19, 0.088, 0.63, 0.04)
    for (const dz of [-0.19, 0.19])
      ring(g, ink, sign * 1.046, 0.13, dz, 0.041, 0.015).rotation.x = Math.PI / 2
  }
  pipe(
    g,
    steel,
    [
      [-1.03, 0.07, -0.29],
      [-0.86, 0.48, -0.95],
      [0, 0.55, -1.23],
      [0.86, 0.48, -0.95],
      [1.03, 0.07, -0.29],
    ],
    0.046,
  )
}
export const chairside = {
  mirror,
  dam,
  probe: explorer,
  debride: (g) => explorer(g, true),
  scan,
  bite,
  air,
}
