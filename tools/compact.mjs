// Signed-distance fields for touch devices. Use the same 0.1-unit sample
// spacing as the other permanent teeth, without resizing a rendered image.
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync, gunzipSync } from 'node:zlib'
import { depth, planeBytes } from '../src/volume.js'
import { fdiCodes, glbUrl, info } from '../src/dentition.js'
import { fiberBytes } from './fiber-atlas.mjs'
import { fileURLToPath } from 'node:url'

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
          output[k++] = Math.round(average)
        }
      }
    }
  }
  if (k !== output.length) throw Error('Invalid output length')
  return output
}
// A compact tooth is still one fetch. The two high-resolution teeth
// share the identical sparse field with their compact counterparts.
const tissueBytes = (planeBytes * depth) / 8
const write = (name, bytes) => {
  const packed = gzipSync(bytes, { level: 6 })
  writeFileSync(file(name), packed)
  console.log(name, packed.length, 'bytes')
}
const staged = process.argv.includes('--staged')
const types = new Set(fdiCodes.map((n) => info(n).type))
for (const code of [...types, 0]) {
  const mesh = fileURLToPath(
    new URL('../public/' + (code ? glbUrl(code) : 'models/scan.glb'), import.meta.url),
  )
  const fibers = fiberBytes(mesh)
  if (code === 0 || code === 37) {
    const name = code ? 'pearl' : 'scan'
    const tissue = compact(name, 260, 300, depth, 4, code ? 0 : 52)
    write(code ? 'pearl-fibers' : 'bundles', fibers)
    write('compact-' + name, Buffer.concat([tissue, fibers]))
  } else {
    const name = 'tooth-' + code
    const source = staged
      ? new URL('../.work/dentition/' + name + '.bin.gz', import.meta.url)
      : file(name)
    const raw = gunzipSync(readFileSync(source))
    if (
      staged
        ? raw.length !== tissueBytes
        : raw.toString('ascii', tissueBytes, tissueBytes + 4) !== 'DFB1'
    )
      throw Error('Invalid tissue volume: ' + name)
    write(name, Buffer.concat([raw.subarray(0, tissueBytes), fibers]))
  }
}
