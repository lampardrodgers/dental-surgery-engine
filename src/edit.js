// A reversible distance field for user cuts. Each point is in the original
// model frame, so cuts stay registered when the camera and tissue layers move.
const size = [156, 180, 232]
const origin = [-7.8, -9, -11.6]
export function cutField() {
  const pixels = new Uint8Array(size[0] * size[1] * size[2]).fill(255)
  const history = []
  let revision = 0
  function upload() {
    revision++
  }
  function stamp(p, r) {
    const center = [-p[2], p[0], -p[1]].map((v, i) => (v - origin[i]) * 10 - 0.5)
    const min = center.map((v) => Math.max(0, Math.floor(v - r * 10 - 10)))
    const max = center.map((v, i) => Math.min(size[i], Math.ceil(v + r * 10 + 10)))
    for (let k = min[2]; k < max[2]; k++)
      for (let j = min[1]; j < max[1]; j++)
        for (let i = min[0]; i < max[0]; i++) {
          const index = (k * size[1] + j) * size[0] + i
          const d =
            Math.sqrt((i - center[0]) ** 2 + (j - center[1]) ** 2 + (k - center[2]) ** 2) * 0.1 - r
          pixels[index] = Math.min(pixels[index], Math.max(0, Math.round(128 + 128 * d)))
        }
  }
  function restore(cuts) {
    history.length = 0
    pixels.fill(255)
    for (const [p, r, continued] of cuts) {
      history.push(continued ? [p, r, true] : [p, r])
      stamp(p, r)
    }
    upload()
  }
  return {
    history,
    pixels,
    size,
    get revision() {
      return revision
    },
    restore,
    get count() {
      return history.reduce((n, e) => n + +!e[2], 0)
    },
    add(p, r, continued = false) {
      history.push(continued && history.length ? [p, r, true] : [p, r])
      stamp(p, r)
      upload()
    },
    undo() {
      let first = history.length - 1
      while (first > 0 && history[first][2]) first--
      restore(history.slice(0, first))
    },
    clear() {
      restore([])
    },
  }
}
