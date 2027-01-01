import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { fiberField } from '../src/volume.js'
import { bakeFibers, tubeSegments } from '../tools/fiber-atlas.mjs'
import { fdiCodes, glbUrl, info } from '../src/dentition.js'

// Test exactly the same addressing and trilinear interpolation as the shader.
// Never filter the page reference or let a texel bleed from the next brick.
function sample({ pages, atlas }, channel, x, y, z) {
  const q = [(x + 6.4) * 5, (y + 8.4) * 5, (z + 4.2) * 5]
  const [i, j, k] = q.map(Math.floor)
  const p = 4 * ((k * 72 + j) * 64 + i)
  if (pages[p + 3]) return pages[p + 3] / 510
  const local = q.map((v, n) => (v - Math.floor(v)) * 10 + pages[p + n])
  const corner = local.map(Math.floor)
  const f = local.map((v, n) => v - corner[n])
  let d = 0
  for (let m = 0; m < 8; m++) {
    let w = 1,
      index = 0
    for (let n = 2; n >= 0; n--) {
      const bit = (m >> n) & 1
      w *= bit ? f[n] : 1 - f[n]
      index = index * 176 + corner[n] + bit
    }
    d += w * (atlas[index * 3 + channel] - 128)
  }
  return d * 0.001
}

test('Fine nerve tips stay connected through page faces and independent of the two vessels', () => {
  const field = bakeFibers([
    [2, [-1, -0.55, -0.25, 0.06], [1, 0.45, 0.25, 0.021]],
    [2, [0, -0.05, 0, 0.045], [0.45, -0.5, 0.42, 0.024]],
    [0, [-1, 0.6, -0.8, 0.04], [1, 0.6, -0.8, 0.04]],
    [1, [-1, 0.8, -0.8, 0.04], [1, 0.8, -0.8, 0.04]],
  ])
  for (let i = 0; i <= 1000; i++) {
    const t = i / 1000
    const at = [-1 + 2 * t, -0.55 + t, -0.25 + 0.5 * t]
    assert.ok(sample(field, 2, ...at) < 0)
    assert.ok(sample(field, 2, 0.45 * t, -0.05 - 0.45 * t, 0.42 * t) < 0)
    assert.ok(sample(field, 0, ...at) > 0 && sample(field, 1, ...at) > 0)
    for (const channel of [0, 1]) {
      const y = 0.6 + 0.2 * channel
      assert.ok(sample(field, channel, at[0], y, -0.8) < 0)
      assert.ok(sample(field, channel, at[0], y + 0.08, -0.8) > 0)
    }
  }
  for (const x of [-0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8]) {
    const d = (dx) => sample(field, 2, x + dx, 0.5 * x - 0.02, 0.25 * x)
    assert.ok(Math.abs(d(-1e-6) - d(1e-6)) < 0.00001)
  }
  assert.ok(sample(field, 2, 0, -1, 0) > 0)
})

test('GLB and packaged fibers form three independent, connected trees including every tip', () => {
  const types = new Set(fdiCodes.map((n) => info(n).type))
  for (const code of [...types, 0]) {
    const file = code ? glbUrl(code) : './models/scan.glb'
    const segments = tubeSegments(fileURLToPath(new URL('../public/' + file, import.meta.url)))
    const name = code === 37 ? 'compact-pearl' : code === 0 ? 'compact-scan' : 'tooth-' + code
    const bytes = gunzipSync(
      readFileSync(new URL('../public/models/' + name + '.bin.gz', import.meta.url)),
    )
    const { pages, bundles: atlas } = fiberField(bytes, 192 * 150 * 130 * 4)
    const field = { pages, atlas }
    const counts = []
    for (let channel = 0; channel < 3; channel++) {
      // Connections must use a shared point. Merely counting paths cannot
      // catch a floating lingual root or a tiny gap in a horizontal arch.
      const graph = new Map()
      const key = (p) =>
        p
          .slice(0, 3)
          .map((x) => Math.round(x * 10000))
          .join()
      let last,
        count = 0
      for (const [id, a, b] of segments) {
        if (id !== channel) continue
        if (last !== a) count++
        last = b
        const length = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
        assert.ok(length > 0 && length < 0.2, file)
        assert.ok(Math.min(a[3], b[3]) >= 0.019)
        for (const t of [0, 0.5, 1]) {
          const point = a.slice(0, 3).map((x, i) => x + t * (b[i] - x))
          assert.ok(sample(field, id, ...point) < 0, file + ' disconnected near ' + point)
          for (const other of [0, 1, 2])
            if (other !== id)
              assert.ok(sample(field, other, ...point) > 0, file + ' crosses a neighboring lane')
        }
        const i = key(a),
          j = key(b)
        if (!graph.has(i)) graph.set(i, [])
        if (!graph.has(j)) graph.set(j, [])
        graph.get(i).push(j)
        graph.get(j).push(i)
      }
      const reach = new Set([graph.keys().next().value])
      for (const p of reach) for (const q of graph.get(p)) reach.add(q)
      assert.equal(reach.size, graph.size, file + ' isolated branch ' + channel)
      counts.push(count)
    }
    assert.ok(counts.every((n) => n >= 3))
    if (code === 37) assert.deepEqual(counts, [14, 14, 25])
    if (code === 34) assert.deepEqual(counts, [5, 5, 9])
    if (code === 0) assert.deepEqual(counts, [11, 11, 15])
  }
})
