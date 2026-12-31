import { BufferGeometry, Float32BufferAttribute } from 'three'

// Clip each triangle at the preparation margin, interpolating shared edges.
// Return a closed shell with an inner surface and a horizontal seating ring.
export function crownShell(source, margin = 2.18) {
  const input = source.getAttribute('position'),
    ids = source.index.array
  const p = [],
    faces = [],
    rim = [],
    vertices = new Map(),
    intersections = new Map()
  const add = (x, y, z) => p.push(x, y, z) / 3 - 1
  function keep(i) {
    if (!vertices.has(i)) vertices.set(i, add(input.getX(i), input.getY(i), input.getZ(i)))
    return vertices.get(i)
  }
  function intersect(a, b) {
    const key = Math.min(a, b) * input.count + Math.max(a, b)
    if (!intersections.has(key)) {
      const t = (margin - input.getY(a)) / (input.getY(b) - input.getY(a))
      const sample = (k) => input.getComponent(a, k) * (1 - t) + input.getComponent(b, k) * t
      intersections.set(key, add(sample(0), margin, sample(2)))
    }
    return intersections.get(key)
  }
  for (let k = 0; k < ids.length; k += 3) {
    const polygon = []
    let first, last
    for (let j = 0; j < 3; j++) {
      const a = ids[k + j],
        b = ids[k + ((j + 1) % 3)]
      const above = input.getY(a) >= margin
      if (above) polygon.push(keep(a))
      if (above !== input.getY(b) >= margin) {
        const cut = intersect(a, b)
        polygon.push(cut)
        if (above) first = cut
        else last = cut
      }
    }
    if (first !== undefined) rim.push([first, last])
    for (let j = 2; j < polygon.length; j++) faces.push(polygon[0], polygon[j - 1], polygon[j])
  }
  const n = p.length / 3
  for (let i = 0; i < n * 3; i += 3) {
    add(p[i] * 0.91, margin + (p[i + 1] - margin) * 0.916, p[i + 2] * 0.91)
  }
  const end = faces.length
  for (let i = 0; i < end; i += 3) faces.push(n + faces[i], n + faces[i + 2], n + faces[i + 1])
  for (const [a, b] of rim) faces.push(b, a, n + a, b, n + a, n + b)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(p, 3))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  return geometry
}
