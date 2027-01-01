import test from 'node:test'
import assert from 'node:assert/strict'
import { oralSplit } from '../src/annotations.js'
import { phaseOf, plansFor, treatmentEffect } from '../src/treatment.js'
import {
  capLift,
  ceramicLift,
  fixtureLift,
  postLift,
  removal,
  movedPoint,
  neckY,
  socketDepth,
  seatY,
  drillTip,
} from '../src/oral-motion.js'

const effect = (index, tool, value, edition) =>
  treatmentEffect(index, phaseOf(index, tool, edition), [value], 3, edition)
const labels = (state) =>
  oralSplit(state)
    .filter(Boolean)
    .map(([name]) => name)

for (const edition of ['full', 'simple']) {
  test(edition + ' extraction retains the socket and heals without returning the tooth', () => {
    const at = (tool, n) => effect(5, tool, n, edition)
    assert.deepEqual(labels(at('loosen', 0)), ['天然牙', '牙槽骨'])
    assert.equal(at('extract', 0).loosen, 1)
    assert.equal(at('extract', 1).clot, 0)
    for (const tool of ['rinseSocket', 'gauze', 'healSocket']) {
      for (const value of [0, 0.5, 1]) {
        const fx = at(tool, value)
        assert.equal(fx.extract, 1)
        assert.equal(fx.clot, tool === 'gauze' ? value : tool === 'healSocket' ? 1 : 0)
        assert.equal(fx.healing, tool === 'healSocket' ? value : 0)
        assert.deepEqual(labels(fx), ['牙槽骨'])
      }
    }
    assert.deepEqual(at('extract', 1), at('rinseSocket', 0))
    assert.deepEqual(
      at('healSocket', 1),
      treatmentEffect(5, plansFor(edition)[5].tasks.length, [], 3, edition),
    )
  })

  test(edition + ' implant includes a separate healing interval before restoration', () => {
    const at = (tool, n) => effect(6, tool, n, edition)
    const steps = [
      'expose',
      'osteotomy',
      'fixture',
      'healingCap',
      'integrate',
      'uncap',
      'abutment',
      'ceramic',
    ]
    for (let i = 1; i < steps.length; i++) {
      assert.deepEqual(at(steps[i - 1], 1), at(steps[i], 0))
    }
    assert.deepEqual(labels(at('expose', 0)), ['牙槽骨'])
    assert.equal(at('fixture', 0).socket, 1)
    assert.equal(at('healingCap', 0).fixture, 1)
    assert.deepEqual(labels(at('integrate', 0.5)), ['愈合基台', '牙槽骨', '种植体'])
    assert.equal(at('uncap', 0).integrated, 1)
    assert.equal(at('abutment', 0).uncap, 1)
    assert.deepEqual(labels(at('uncap', 1)), ['牙槽骨', '种植体'])
    assert.deepEqual(labels(at('ceramic', 0)), ['修复基台', '牙槽骨', '种植体'])
    assert.deepEqual(labels(at('ceramic', 1)), ['种植牙冠', '修复基台', '牙槽骨', '种植体'])
    assert.deepEqual(
      at('ceramic', 1),
      treatmentEffect(6, plansFor(edition)[6].tasks.length, [], 3, edition),
    )
  })
}

test('Fixture, cap, post and crown reach their own seats without reversing', () => {
  for (const lift of [fixtureLift, (t) => capLift(t, 0), postLift, ceramicLift]) {
    assert.ok(lift(0) > 38)
    for (let i = 1; i <= 100; i++) assert.ok(lift(i / 100) <= lift((i - 1) / 100))
    assert.equal(lift(1), 0)
  }
  assert.equal(capLift(1, 1), capLift(0, 0))
  assert.equal(drillTip(0), seatY)
  assert.equal(drillTip(1), seatY - socketDepth)
  assert.ok(fixtureLift(0.15) > socketDepth + 1.8)
})

test('Extraction carries the whole tooth clear before moving it out of view', () => {
  assert.ok(movedPoint([0, -8.2, 0], removal(1, 0.66))[1] > 2.3)
  assert.ok(removal(1, 1).y > 40)
  const point = [4, neckY, 0]
  for (let i = 0; i <= 100; i++) {
    const pose = removal(1, i / 100)
    const top = movedPoint(point, pose)
    const root = movedPoint([4, -6, 0], pose)
    assert.ok(Math.abs(Math.hypot(top[0] - root[0], top[1] - root[1]) - (neckY + 6)) < 1e-7)
  }
})
