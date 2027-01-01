// The native UI and the renderer use the exact same teaching catalogue.
// The bundle has no CDN, local server or device-side Node dependency.
import { build } from 'vite'
import { packModel } from './fiber-atlas.mjs'
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, writeFile, stat, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fdiCodes, info, glbUrl } from '../src/dentition.js'
import { layers } from '../src/state.js'
import { lessons, lessonsFor } from '../src/cases.js'
import { plansFor } from '../src/treatment.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const output = process.argv[2]
if (!output) throw Error('Missing iOS resources directory')
const renderer = join(output, 'Renderer')
const models = join(output, 'Models')
await build({
  root,
  mode: 'ios',
  configFile: false,
  base: './',
  publicDir: false,
  plugins: [
    {
      name: 'dental-ios',
      transformIndexHtml: {
        order: 'pre',
        handler(html) {
          return html
            .replace('./src/mobile.css', './iOS/Renderer/stage.css')
            .replace(/<link rel="(?:icon|apple-touch-icon)"[^>]*>/g, '')
            .replace('<img src="./dental-studio.png" alt="" />', '')
            .replace(
              'width=device-width,initial-scale=1,viewport-fit=cover',
              'width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no',
            )
        },
      },
    },
  ],
  build: {
    target: 'safari17',
    outDir: renderer,
    emptyOutDir: true,
    chunkSizeWarningLimit: 1200,
    modulePreload: false,
  },
})

const teeth = fdiCodes.map((id) => {
  const { name, description, roots, channels, cusps, type } = info(id)
  const features = [
    type === 18 ? '融合根' : roots + ' 根',
    channels + ' 根管',
    cusps ? cusps + ' 个主牙尖' : '切缘',
  ]
  return { id, name, description, features, file: glbUrl(id).split('/').at(-1) }
})
const catalogue = {
  teeth,
  layers: layers.map(([name, color, detail], id) => ({ id, name, color, detail })),
  ...Object.fromEntries(
    Object.entries({ ...lessons, simplified: lessonsFor('procedure', 'simple') }).map(
      ([mode, group]) => [
        mode,
        group.map(({ name, front, stages, manual }, id) => ({
          id,
          name,
          front,
          manual: !!manual,
          stages: stages.map(([title, detail], n) => {
            const plans = plansFor(mode === 'simplified' ? 'simple' : 'full')
            const task = mode === 'disease' ? undefined : plans[id]?.tasks[n - 1]
            return {
              id: n,
              title,
              detail,
              device: task?.device,
              material: task?.material,
              hint: task?.hint,
              group: task?.group,
              observe: task?.kind === 'observe',
            }
          }),
        })),
      ],
    ),
  ),
}
await writeFile(join(output, 'Catalogue.json'), JSON.stringify(catalogue))
const licenses = await Promise.all(
  ['three', 'lucide'].map(
    async (lib) =>
      lib + '\n' + (await readFile(join(root, 'node_modules', lib, 'LICENSE'), 'utf8')),
  ),
)
await writeFile(join(output, 'ThirdParty.txt'), licenses.join('\n'))
await copyFile(join(root, 'ATTRIBUTION.md'), join(output, 'Sources.md'))

// Reuse the mobile shell. Reconstruct the much thinner nerves and vessels
// from the corresponding GLB before bundling. Cache outside the signed app.
const cache = join(root, '.work', 'ios-fibers')
await mkdir(cache, { recursive: true })
await mkdir(join(renderer, 'models'), { recursive: true })
await mkdir(models, { recursive: true })
const atlasVersion = await readFile(new URL('./fiber-atlas.mjs', import.meta.url))
const types = new Set(fdiCodes.map((n) => info(n).type))
await copyFile(join(root, 'public/models/arch.bin.gz'), join(renderer, 'models/arch.bin.gz'))
for (const code of [...types, 0]) {
  const file =
    (code === 0 ? 'compact-scan' : code === 37 ? 'compact-pearl' : 'tooth-' + code) + '.bin.gz'
  const volume = join(root, 'public/models', file)
  const mesh = join(root, 'public', code ? glbUrl(code) : 'models/scan.glb')
  const key = createHash('sha256')
    .update(atlasVersion)
    .update(await readFile(volume))
    .update(await readFile(mesh))
    .digest('hex')
  const packed = join(cache, key + '.bin.gz')
  const to = join(renderer, 'models', file)
  if (!(await stat(packed).catch(() => null))) {
    // Publish only a completed cache entry, even if two builds overlap.
    const temp = packed + '.' + process.pid
    await writeFile(temp, packModel(volume, mesh))
    await rename(temp, packed)
  }
  await copyFile(packed, to)
}
const files = [
  ...fdiCodes.map(glbUrl),
  ...['arches', 'scan', 'cutaway'].map((n) => 'models/' + n + '.glb'),
]
for (const path of files) {
  const from = join(root, 'public', path)
  const to = join(models, path.split('/').at(-1))
  const prior = await stat(to).catch(() => null)
  const source = await stat(from)
  if (!prior || prior.size !== source.size || prior.mtimeMs < source.mtimeMs)
    await copyFile(from, to)
}
