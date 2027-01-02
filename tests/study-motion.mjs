import assert from 'node:assert/strict'

// Count real on-screen frames, multi-attachment ray passes and resolved
// colour frames separately. A reused crop must still move with every input.
export async function checkStudyMotion(page, width, disease = false) {
  for (const view of disease ? ['xray'] : ['anatomy', 'xray', 'explode']) {
    const result = await page.evaluate(
      async ({ view, touch, disease }) => {
        const tick = () => new Promise((resolve) => requestAnimationFrame(resolve))
        document.querySelector('[data-view="' + view + '"]').click()
        await tick()
        await tick()
        const canvas = document.querySelector('#viewport canvas')
        const rect = canvas.getBoundingClientRect()
        const captions = view === 'explode' ? [...document.querySelectorAll('#labels text')] : []
        const { width, height } = canvas
        const capture = canvas.setPointerCapture
        canvas.setPointerCapture = () => {}
        const gl = canvas.getContext('webgl2')
        const { drawElements, bindFramebuffer, viewport } = gl
        let target, counts, lastRaySize
        let size = width * height
        const ray = new WeakMap()
        gl.bindFramebuffer = function (kind, value) {
          if (kind !== gl.READ_FRAMEBUFFER) target = value
          return bindFramebuffer.call(this, kind, value)
        }
        gl.viewport = function (x, y, w, h) {
          size = w * h
          return viewport.call(this, x, y, w, h)
        }
        gl.drawElements = function (...args) {
          if (!target) counts.shown++
          else {
            if (!ray.has(target))
              ray.set(target, gl.getParameter(gl.DRAW_BUFFER1) === gl.COLOR_ATTACHMENT1)
            if (ray.get(target)) {
              counts.traced++
              lastRaySize = size
            } else counts.filtered++
          }
          return drawElements.apply(this, args)
        }
        const point = (type, id, x, y) =>
          canvas.dispatchEvent(
            new PointerEvent('pointer' + type, {
              pointerId: id,
              pointerType: touch ? 'touch' : 'mouse',
              isPrimary: id === 1,
              shiftKey: !touch,
              buttons: type === 'up' ? 0 : 1,
              button: 0,
              bubbles: true,
              clientX: rect.left + rect.width * (0.5 + x),
              clientY: rect.top + rect.height * (0.5 + y),
            }),
          )
        const at = (type, scale, x = 0, y = 0) => {
          if (touch) {
            point(type, 1, x - 0.09 * scale, y)
            point(type, 2, x + 0.09 * scale, y)
          } else point(type, 1, x, y)
        }
        const empty = () => ({ shown: 0, traced: 0, filtered: 0 })
        const snapshot = () => {
          const thumbnail = document.createElement('canvas')
          thumbnail.width = 224
          thumbnail.height = 260
          const ctx = thumbnail.getContext('2d')
          ctx.drawImage(canvas, 0, 0, 224, 260)
          return ctx.getImageData(0, 0, 224, 260).data
        }
        try {
          const zoom = (counts = empty())
          const shift = view === 'explode' && touch
          if (touch) at('down', 1, shift ? 0.2 : 0, shift ? -0.2 : 0)
          for (let i = 1; i <= 32; i++) {
            if (touch) {
              const dx = shift ? 0.2 * (1 - i / 32) : 0
              at('move', 1 + (3 * i) / 32, dx, -dx)
            } else
              canvas.dispatchEvent(
                new WheelEvent('wheel', { deltaY: -Math.log(4) / 0.0016 / 32, cancelable: true }),
              )
            await tick()
          }
          counts = empty()
          await new Promise((resolve) => setTimeout(resolve, 200))
          await tick()
          const held = lastRaySize
          const marker = document.querySelector('#targetMark')
          const mark = () => {
            const { e, f } = marker.transform.baseVal.getItem(0).matrix
            return [e, f]
          }
          const [x, y] = disease ? mark() : [0, 0]
          let drift = 0
          const pan = (counts = empty())
          if (!touch) at('down', 4)
          for (let i = 1; i <= 24; i++) {
            at('move', 4, 0.003 * i, -0.002 * i)
            await tick()
            if (disease && i >= 6) {
              const [u, v] = mark()
              drift = Math.max(
                drift,
                Math.hypot(u - x - 0.003 * i * rect.width, v - y + 0.002 * i * rect.height),
              )
            }
          }
          // The SVG nodes should survive the gesture. Faded captions can
          // travel off screen, but visible ones must fit in the canvas.
          const labels = captions.every((node) => {
            if (!node.isConnected) return false
            if (node.style.visibility === 'hidden') return true
            const box = node.getBoundingClientRect()
            return (
              box.left >= rect.left - 1 &&
              box.top >= rect.top - 1 &&
              box.right <= rect.right + 1 &&
              box.bottom <= rect.bottom + 1
            )
          })
          const before = snapshot()
          counts = empty()
          at('up', 4, 0.072, -0.048)
          await tick()
          await tick()
          const after = snapshot()
          const error = before.reduce((sum, n, i) => sum + Math.abs(n - after[i]), 0) / after.length
          return {
            zoom,
            pan,
            labels: labels && (view !== 'explode' || captions.length > 0),
            held,
            restored: lastRaySize,
            full: width * height,
            error,
            drift,
            fixed: canvas.width === width && canvas.height === height && !canvas.style.transform,
          }
        } finally {
          gl.viewport = viewport
          gl.drawElements = drawElements
          gl.bindFramebuffer = bindFramebuffer
          canvas.setPointerCapture = capture
        }
      },
      { view, touch: width < 600, disease },
    )
    const label = width + (disease ? ' disease ' : ' ') + view + ' ' + JSON.stringify(result)
    assert.ok(result.fixed && result.held === result.full && result.restored === result.full, label)
    assert.ok(result.labels && result.error < 4, label)
    assert.ok(result.drift < 0.1, label)
    for (const [action, n] of [
      ['zoom', 32],
      ['pan', 24],
    ]) {
      const { shown, traced, filtered } = result[action]
      assert.ok(shown >= n - 1 && traced > 0 && traced < shown * 0.6, label)
      assert.equal(filtered, traced, label)
    }
    console.log(label)
  }
}
