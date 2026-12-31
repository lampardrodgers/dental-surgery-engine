// Reuse the live viewer's arch geometry and placement when exporting for Blender.
import { readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Scene } from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { buildArches, meshes, pose } from '../src/arch.js'

globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend?.()
  }
}

const data = gunzipSync(readFileSync('public/models/arch.bin.gz'))
const scene = new Scene()
const { arches } = buildArches(scene, meshes(data))
for (const { jaw, upper } of arches) pose(jaw, upper, (Math.PI * 40) / 180, true)
const glb = await new GLTFExporter().parseAsync(scene, { binary: true })
writeFileSync('public/models/arches.glb', new Uint8Array(glb))
