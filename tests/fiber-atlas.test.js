import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { bakeFibers, tubeSegments } from '../iOS/fiber-atlas.mjs'
import { fdiCodes, glbUrl, info } from '../src/dentition.js'

// Test exactly the same addressing and trilinear interpolation as FINE_FIBERS.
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

test('Every permanent tooth and the scan use their own GLB paths with no branch-to-branch joins', () => {
  const types = new Set(fdiCodes.map((n) => info(n).type))
  const files = [...Array.from(types, glbUrl), './models/scan.glb']
  for (const file of files) {
    const segments = tubeSegments(fileURLToPath(new URL('../public/' + file, import.meta.url)))
    const counts = [0, 0, 0]
    let last
    for (const [channel, a, b] of segments) {
      if (a !== last) counts[channel]++
      const length = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
      assert.ok(length > 0 && length < 0.2, file)
      assert.ok(a[3] >= 0.021 && b[3] >= 0.021)
      last = b
    }
    assert.ok(
      counts.every((count) => count >= 2),
      file,
    )
    if (file.endsWith('pearl.glb')) assert.deepEqual(counts, [12, 12, 12])
    if (file.endsWith('scan.glb')) assert.deepEqual(counts, [15, 15, 15])
  }
})
