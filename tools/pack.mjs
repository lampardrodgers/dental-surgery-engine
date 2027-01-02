// Build a file:// distribution. No external JS, CSS, model server, or CDN.
import { readFileSync, writeFileSync, copyFileSync, mkdirSync, readdirSync, cpSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const folder = 'dist/offline'
mkdirSync(folder + '/models', { recursive: true })
const text = (path) => readFileSync('dist/' + path, 'utf8')
const base64 = (path) => readFileSync('dist/' + path).toString('base64')
const binary = {}
for (const file of readdirSync('dist/models').filter((n) => n.endsWith('.bin.gz')))
  binary[file.slice(0, -7)] = base64('models/' + file)
cpSync('dist/models/teeth', folder + '/models/teeth', { recursive: true })
for (const name of ['pearl', 'scan', 'cutaway', 'arches'])
  copyFileSync('dist/models/' + name + '.glb', folder + '/models/' + name + '.glb')
copyFileSync('ATTRIBUTION.md', folder + '/ATTRIBUTION.md')
const images = [
  'overview.png',
  'anatomy.png',
  'hover.png',
  'highlight.png',
  'clinic.png',
  'arches.png',
  'tooth-list.png',
  'studio.png',
  'decay.png',
  'restoration.png',
  'endo.png',
  'irrigation.png',
  'endo-result.png',
  'temporary.png',
  'debridement.png',
  'extraction.png',
  'implant.png',
  'implant-parts.png',
  'periodontitis.png',
  'mobile-home.png',
  'mobile-layers.png',
  'mobile.png',
  'mobile-wide.png',
]
const localGuide = readFileSync('README.md', 'utf8')
  .split('## 开发与扩展')[0]
  .replaceAll('docs/', '')
writeFileSync(folder + '/README.md', localGuide)
for (const image of images) copyFileSync('docs/' + image, folder + '/' + image)
const licenses = ['three', 'lucide']
  .map((lib) => lib + '\n' + readFileSync('node_modules/' + lib + '/LICENSE', 'utf8'))
  .join('\n')
writeFileSync(folder + '/THIRD_PARTY.txt', licenses)
const html = text('index.html')
  .replaceAll('./dental-studio.png', 'data:image/png;base64,' + base64('dental-studio.png'))
  .replaceAll('./logo.svg', 'data:image/svg+xml;base64,' + base64('logo.svg'))
  .replace(
    /<link rel="stylesheet"[^>]+href="\.\/(.+?\.css)">/g,
    (_, css) => '<style>' + text(css) + '</style>',
  )
  .replace(
    /<script type="module"[^>]+src="\.\/(.+?\.js)"><\/script>/,
    (_, js) =>
      '<script>window.embeddedVolumes=' +
      JSON.stringify(binary) +
      '</script><script type="module">' +
      text(js).replaceAll('</script', '<\\/script') +
      '</script>',
  )
writeFileSync(folder + '/Dental-Studio.html', html)
execFileSync(
  'zip',
  [
    '-q',
    '-r',
    '../Dental-Studio.zip',
    'Dental-Studio.html',
    'models',
    'README.md',
    ...images,
    'ATTRIBUTION.md',
    'THIRD_PARTY.txt',
  ],
  { cwd: folder },
)

// A standalone, numerically sorted collection for import into a 3D editor.
const pack = 'dist/Dental-Models'
mkdirSync(pack, { recursive: true })
cpSync('dist/models/teeth', pack, { recursive: true })
copyFileSync('dist/models/pearl.glb', pack + '/37.glb')
copyFileSync('dist/models/arches.glb', pack + '/arches.glb')
copyFileSync('ATTRIBUTION.md', pack + '/ATTRIBUTION.md')
execFileSync('zip', ['-q', '../Dental-Models.zip', ...readdirSync(pack)], { cwd: pack })

// Serve the site directly from the archive root. The phone fetches only
// the volume for the current tooth. Exportable GLBs stay on the server
// until a user requests a download.
for (const file of ['ATTRIBUTION.md', 'THIRD_PARTY.txt'])
  copyFileSync(folder + '/' + file, 'dist/' + file)
execFileSync(
  'zip',
  [
    '-q',
    '-r',
    'Dental-Web.zip',
    'index.html',
    'assets',
    'logo.svg',
    'dental-studio.png',
    'models',
    'ATTRIBUTION.md',
    'THIRD_PARTY.txt',
  ],
  { cwd: 'dist' },
)
