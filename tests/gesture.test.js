import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { canvasGesture, withinTap, pinchFrame, panWindow } from '../src/gesture.js'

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

test('Two-finger panning at the zoom limits is independent of touch delivery order', () => {
  for (const zoom of [0.56, 1, 5]) {
    for (const reverse of [false, true]) {
      const gesture = canvasGesture(),
        pinch = pinchFrame()
      const state = { zoom, pan: [1, -2] }
      gesture.begin(point(10, 30))
      gesture.begin(point(80, 30, 2))
      const samples = [point(28, 24), point(98, 24, 2)]
      for (const e of reverse ? samples.reverse() : samples) pinch.add(gesture.move(e))
      let reads = 0
      const bounds = () => {
        reads++
        return { left: 0, top: 0, width: 180, height: 320 }
      }
      pinch.apply(state, 10, bounds)
      pinch.apply(state, 10, bounds)
      assert.equal(reads, 1)
      assert.ok(Math.abs(state.zoom - zoom) < 1e-9)
      assert.ok(Math.abs(state.pan[0] - 2.8) < 1e-9)
      assert.ok(Math.abs(state.pan[1] + 2.6) < 1e-9)
    }
  }
})

test('Zoom retains the same model point between the fingers with an inset camera', () => {
  const frame = pinchFrame()
  const state = { zoom: 1, pan: [0, 0], framePadding: [4, 8, 36, 24] }
  frame.add({ dx: 48, dy: 0, pinch: { x: 120, y: 88, scale: 2 } })
  frame.apply(state, 20, () => ({ left: 2, top: 2, width: 200, height: 300 }))
  assert.equal(state.zoom, 2)
  assert.ok(Math.abs(state.pan[0] - 0.1) < 1e-9)
  assert.equal(state.pan[1], 1.75)
})

test('Two-finger crops preserve the same world-space rays on all four edges', () => {
  const w = 402,
    h = 780
  const right = new Vector3(0.8, 0, 0.6)
  const up = new Vector3(-0.36, 0.8, 0.48)
  const pose = (x, y, unit) => ({
    right,
    up,
    unit,
    center: new Vector3(1, -2, 0.5).addScaledVector(right, x).addScaledVector(up, y),
  })
  const point = (view, u, v) =>
    view.center
      .clone()
      .addScaledVector(view.right, ((u - 0.5) * w) / view.unit)
      .addScaledVector(view.up, ((v - 0.5) * h) / view.unit)
  let frame = panWindow(null, pose(0, 0, 80), w, h)
  let redraws = 0
  for (let i = 0; i <= 300; i++) {
    const view = pose(1.8 * Math.cos(i / 21), Math.sin(i / 14), 70 + 24 * Math.sin(i / 43))
    const next = panWindow(frame, view, w, h)
    if (next.source !== frame.source) redraws++
    const [x, y, scale] = next.crop
    assert.ok(x >= 0 && y >= 0 && x + scale <= 1 && y + scale <= 1)
    for (const u of [0, 0.5, 1])
      for (const v of [0, 0.5, 1]) {
        const fromWindow = point(next.source, x + u * scale, y + v * scale)
        assert.ok(fromWindow.distanceTo(point(view, u, v)) < 1e-10)
      }
    frame = next
  }
  assert.ok(redraws > 0 && redraws < 90)
})

test('Rebuild the visible region for a new angle, viewport or large zoom change', () => {
  const pose = {
    right: new Vector3(1, 0, 0),
    up: new Vector3(0, 1, 0),
    center: new Vector3(),
    unit: 32,
  }
  const f = (value = pose, w = 400, h = 800) => panWindow(first, value, w, h).source
  const first = panWindow(null, pose, 400, 800)
  assert.equal(f({ ...pose, center: new Vector3(-0.5, 1, 0) }), first.source)
  assert.notEqual(f({ ...pose, center: new Vector3(1.1, 0, 0) }), first.source)
  assert.notEqual(f({ ...pose, right: new Vector3(0, 0, 1) }), first.source)
  assert.notEqual(f({ ...pose, up: new Vector3(0, 0, 1) }), first.source)
  assert.notEqual(f({ ...pose, unit: 44 }), first.source)
  assert.notEqual(f({ ...pose, unit: 22 }), first.source)
  assert.notEqual(f(pose, 800, 400), first.source)
})
