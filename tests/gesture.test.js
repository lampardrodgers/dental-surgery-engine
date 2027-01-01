import test from 'node:test'
import assert from 'node:assert/strict'
import { canvasGesture, withinTap } from '../src/gesture.js'

const point = (x, y, id = 1, type = 'pointermove') => ({
  clientX: x,
  clientY: y,
  pointerId: id,
  pointerType: 'touch',
  isPrimary: id === 1,
  button: 0,
  type,
})
test('A slightly unsteady tap cannot rotate a tooth or stop camera follow', () => {
  const g = canvasGesture()
  g.begin(point(100, 100))
  for (let i = 0; i < 8; i++) {
    assert.equal(g.move(point(104, 103)), null)
    assert.equal(g.move(point(99, 97)), null)
  }
  assert.equal(g.end(point(104, 104, 1, 'pointerup')), true)
  assert.equal(g.size, 0)
  assert.ok(!withinTap({ ...point(100, 100), pointerType: 'mouse' }, point(104, 104)))
})

test('A drag that returns to its starting point is not a tap or cut', () => {
  const g = canvasGesture()
  g.begin(point(10, 10))
  assert.equal(g.move(point(14, 11)), null)
  assert.deepEqual(g.move(point(18, 10)), { dx: 8, dy: 0 })
  assert.deepEqual(g.move(point(10, 10)), { dx: -8, dy: 0 })
  assert.equal(g.end(point(10, 10, 1, 'pointerup')), false)
})

test('A pinch cannot select, drill or rotate on releasing either finger', () => {
  for (const firstUp of [1, 2]) {
    const g = canvasGesture()
    g.begin(point(10, 30))
    g.begin(point(30, 30, 2))
    assert.deepEqual(g.move(point(40, 30, 2)), {
      dx: 10,
      dy: 0,
      pinch: { x: 20, y: 30, scale: 1.5 },
    })
    assert.equal(g.end(point(30, 30, firstUp, 'pointerup')), false)
    assert.equal(g.move(point(55, 55, 3 - firstUp)), null)
    assert.equal(g.end(point(55, 55, 3 - firstUp, 'pointerup')), false)
    assert.equal(g.size, 0)
    g.begin(point(55, 55))
    assert.ok(g.end(point(55, 55, 1, 'pointerup')))
  }
})

test('Cancelled touches and lost capture cannot produce a pick', () => {
  const g = canvasGesture()
  for (const type of ['pointercancel', 'lostpointercapture']) {
    g.begin(point(25, 50))
    assert.equal(g.end(point(25, 50, 1, type)), false)
    assert.equal(g.end(point(25, 50, 1, 'pointerup')), false)
    assert.equal(g.size, 0)
  }
})
