import { fiberField } from '../src/volume.js'
import { Matrix4 } from 'three'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { fdiCodes, info, landmarks, glbUrl } from '../src/dentition.js'
import { saveSession, readSession } from '../src/session.js'
import { initial } from '../src/state.js'

const file = (path) => readFileSync(new URL('../public/' + path, import.meta.url))
test('32 FDI positions and paired seven-layer GLBs', () => {
  assert.equal(new Set(fdiCodes).size, 32)
  assert.equal(new Set(fdiCodes.map((c) => info(c).type)).size, 16)
  for (const code of fdiCodes) {
    const d = info(code)
    const other = info(code + d.sign * 10)
    assert.equal(d.type, other.type)
    assert.equal(d.sign, -other.sign)
    const glb = file(glbUrl(code))
    const { meshes, nodes, materials } = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)))
    assert.equal(glb.readUInt32LE(8), glb.length)
    const colors = new Set()
    for (const name of ['Enamel', 'Dentin', 'Cementum', 'PulpSpace', 'Artery', 'Vein', 'Nerve']) {
      const mesh = meshes.find((m) => m.name === name)
      assert.ok(mesh, code + ' ' + name)
      colors.add(materials[mesh.primitives[0].material].pbrMetallicRoughness.baseColorFactor.join())
    }
    assert.equal(colors.size, 7)
    assert.ok(nodes.some((n) => n.name.startsWith('Smile_')))
    const state = { ...initial(), tooth: code }
    assert.equal(readSession(saveSession(state, 0, 0, 0.9, [])).state.tooth, code)
  }
})
test('Every generated canal is continuous through pulp and markers locate four tissues', () => {
  for (const code of fdiCodes.filter((n) => !info(n).mirror && n !== 37)) {
    const data = gunzipSync(file('models/tooth-' + code + '.bin.gz'))
    assert.ok(fiberField(data, 192 * 150 * 130 * 4).bundles.length > 0)
    const d = info(code)
    for (const path of d.paths)
      for (let j = 1; j < path.length; j++)
        for (let k = 0; k <= 20; k++) {
          const [x, y, z] = path[j].map((value, a) => value + ((path[j - 1][a] - value) * k) / 20)
          const i =
            ((Math.floor(109 - y * 10) * 150 + Math.floor(75 + x * 10)) * 130 +
              Math.floor(65 - z * 10)) *
            4
          assert.ok(data[i] < 128 && data[i + 2] < 128, code + ' at ' + [x, y, z])
        }
    for (const n of [code, code + 10]) {
      assert.equal(landmarks(data, n, false).length, 4, 'anatomy ' + n)
      assert.equal(landmarks(data, n, true).length, 2, 'external ' + n)
    }
  }
})
test('Arch includes a valid indexed tooth surface for each design', () => {
  const data = gunzipSync(file('models/arch.bin.gz'))
  const left = new Set(fdiCodes.map((n) => info(n).type))
  let i = 0
  while (i < data.length) {
    const key = data.readUInt16LE(i),
      v = data.readUInt16LE(i + 2),
      n = data.readUInt16LE(i + 4)
    assert.ok(left.delete(key))
    assert.ok(v > 2000 && n % 3 === 0)
    i += 6 + v * 6
    for (let end = i + n * 2; i < end; i += 2) assert.ok(data.readUInt16LE(i) < v)
  }
  assert.equal(i, data.length)
  assert.equal(left.size, 0)
})

test('GLB arch has 32 individually selectable FDI nodes and two gingiva meshes', () => {
  const glb = file('models/arches.glb')
  const { nodes } = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)))
  for (const node of nodes) {
    assert.ok(
      (node.scale || [1, 1, 1]).every((n) => n > 0),
      'Reflection in ' + node.name,
    )
    if (node.matrix) assert.ok(new Matrix4().fromArray(node.matrix).determinant() > 0)
  }
  for (const name of [...fdiCodes.map((c) => 'FDI_' + c), 'Gingiva_Upper', 'Gingiva_Lower']) {
    const matches = nodes.filter((n) => n.name === name && Number.isInteger(n.mesh))
    assert.equal(matches.length, 1, name)
  }
})
