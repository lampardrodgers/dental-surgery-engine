// A reversible distance field for user cuts. Each point is in the original
// model frame, so cuts stay registered when the camera and tissue layers move.
const size = [156, 180, 232]
const origin = [-7.8, -9, -11.6]
export function cutField(gl, program) {
  const target = gl.TEXTURE_3D
  const pixels = new Uint8Array(size[0] * size[1] * size[2]).fill(255)
  const history = []
  gl.activeTexture(gl.TEXTURE2)
  gl.bindTexture(target, gl.createTexture())
  for (const f of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R])
    gl.texParameteri(target, f, gl.CLAMP_TO_EDGE)
  for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(target, f, gl.LINEAR)
  gl.texImage3D(target, 0, gl.R8, ...size, 0, gl.RED, gl.UNSIGNED_BYTE, pixels)
  gl.uniform1i(gl.getUniformLocation(program, 'edits'), 2)
  gl.activeTexture(gl.TEXTURE0)
  function upload() {
    gl.activeTexture(gl.TEXTURE2)
    gl.texSubImage3D(target, 0, 0, 0, 0, ...size, gl.RED, gl.UNSIGNED_BYTE, pixels)
    gl.activeTexture(gl.TEXTURE0)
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
    for (const [p, r] of cuts) {
      history.push([p, r])
      stamp(p, r)
    }
    upload()
  }
  return {
    history,
    restore,
    add(p, r) {
      history.push([p, r])
      stamp(p, r)
      upload()
    },
    undo() {
      restore(history.slice(0, -1))
    },
    clear() {
      restore([])
    },
  }
}
