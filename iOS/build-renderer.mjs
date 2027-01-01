// The native UI and the renderer use the exact same teaching catalogue.
// The bundle has no CDN, local server or device-side Node dependency.
import { build } from 'vite'
import { copyFile, mkdir, readFile, writeFile, stat } from 'node:fs/promises'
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
            .replace('<link rel="icon" href="./logo.svg" />', '')
            .replace('<img src="./logo.svg" alt="" />', '')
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

// Keep the 3D textures at the mobile sampling resolution, even on large iPads.
// Original GLBs are only opened by the system share sheet.
await mkdir(join(renderer, 'models'), { recursive: true })
await mkdir(models, { recursive: true })
const types = new Set(fdiCodes.map((n) => info(n).type))
types.delete(37)
for (const name of [
  'arch',
  'compact-pearl',
  'compact-scan',
  ...Array.from(types, (n) => 'tooth-' + n),
]) {
  const file = name + '.bin.gz'
  await copyFile(join(root, 'public/models', file), join(renderer, 'models', file))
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
