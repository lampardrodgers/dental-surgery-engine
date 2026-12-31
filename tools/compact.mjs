// Signed-distance fields for touch devices. Use the same 0.1-unit sample
// spacing as the other permanent teeth, without resizing a rendered image.
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync, gunzipSync } from 'node:zlib'
import { depth, planeBytes } from '../src/volume.js'

const file = (name) => new URL('../public/models/' + name + '.bin.gz', import.meta.url)
function compact(name, width, height, layers, channels, padding = 0) {
  const data = gunzipSync(readFileSync(file(name)))
  const scanline = width * channels,
    plane = height * scanline
  if (data.length !== plane * (layers - padding)) throw Error(name + ' has unexpected dimensions')
  const output = Buffer.alloc((plane * layers) / 8, 255)
  let k = (padding * plane) / 8
  for (let z = 0; z < layers - padding; z += 2) {
    for (let y = 0; y < height; y += 2) {
      for (let i = z * plane + y * scanline, limit = i + scanline; i < limit; i += channels * 2) {
        for (let p = i; p < i + channels; p++) {
          const q = p + plane,
            r = p + scanline,
            s = q + scanline
          const average =
            (data[p] +
              data[p + channels] +
              data[q] +
              data[q + channels] +
              data[r] +
              data[r + channels] +
              data[s] +
              data[s + channels]) /
            8
          // Preserve the narrowest neurovascular branches through interpolation.
          // Four code units in this field correspond to 0.012 model units.
          output[k++] = Math.max(0, Math.round(average - (channels === 3 && average < 176 ? 4 : 0)))
        }
      }
    }
  }
  if (k !== output.length) throw Error('Invalid output length')
  return output
}
for (const [name, fibers, padding] of [
  ['pearl', 'pearl-fibers', 0],
  ['scan', 'bundles', 52],
]) {
  const tissue = compact(name, 260, 300, depth, 4, padding)
  if (tissue.length !== (planeBytes * depth) / 8) throw Error('Incorrect tissue size')
  const paths = compact(fibers, 200, 256, 288, 3)
  const compressed = gzipSync(Buffer.concat([tissue, paths]), { level: 6 })
  writeFileSync(file('compact-' + name), compressed)
  console.log(name, compressed.length, 'bytes')
}
