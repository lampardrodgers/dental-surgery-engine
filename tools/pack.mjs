// Build a file:// distribution. No external JS, CSS, model server, or CDN.
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const folder = 'dist/offline'
mkdirSync(folder + '/models', { recursive: true })
const text = (path) => readFileSync('dist/' + path, 'utf8')
const base64 = (path) => readFileSync('dist/' + path).toString('base64')
const binary = {}
for (const name of ['pearl', 'scan', 'pearl-fibers', 'bundles'])
  binary[name] = base64('models/' + name + '.bin.gz')
for (const name of ['pearl', 'scan', 'cutaway'])
  copyFileSync('dist/models/' + name + '.glb', folder + '/models/' + name + '.glb')
for (const name of ['README.md', 'ATTRIBUTION.md']) copyFileSync(name, folder + '/' + name)
const licenses = ['three', 'lucide']
  .map((lib) => lib + '\n' + readFileSync('node_modules/' + lib + '/LICENSE', 'utf8'))
  .join('\n')
writeFileSync(folder + '/THIRD_PARTY.txt', licenses)
const html = text('index.html')
  .replaceAll('./logo.svg', 'data:image/svg+xml;base64,' + base64('logo.svg'))
  .replace(
    /<link rel="stylesheet"[^>]+href="\.\/(.+?\.css)">/,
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
    'ATTRIBUTION.md',
    'THIRD_PARTY.txt',
  ],
  { cwd: folder },
)
