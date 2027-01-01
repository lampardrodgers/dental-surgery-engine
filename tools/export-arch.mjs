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
for (const { jaw, upper } of arches) {
  pose(jaw, upper, (Math.PI * 40) / 180, true)
  // The jaw's Y reflection commutes with each tooth's Y rotation. Bake
  // all scales per instance, leaving pivots and jaw rotations editable.
  for (const obj of jaw.children) {
    const { x, y, z } = obj.scale
    const sy = y * jaw.scale.y
    obj.position.y *= jaw.scale.y
    const geometry = obj.geometry.clone().scale(x, sy, z)
    if (x * sy * z < 0) {
      const index = geometry.index.array
      for (let i = 0; i < index.length; i += 3) {
        const a = index[i]
        index[i] = index[i + 1]
        index[i + 1] = a
      }
    }
    geometry.computeVertexNormals()
    obj.geometry = geometry
    obj.scale.set(1, 1, 1)
  }
  jaw.scale.y = 1
}
const glb = await new GLTFExporter().parseAsync(scene, { binary: true })
writeFileSync('public/models/arches.glb', new Uint8Array(glb))
