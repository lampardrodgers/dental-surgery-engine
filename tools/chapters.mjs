// Export all six procedures and the associated practice examples. Chapter
// boundaries in MP4 are rounded to milliseconds. Snap to whole frames before
// trimming, and rebuild captions so a nearby keyframe cannot leak old cues.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
const source = '.work/Dental-Studio-demo.mp4'
const { chapters, streams } = JSON.parse(
  execFileSync('ffprobe', [
    '-v',
    'error',
    '-show_chapters',
    '-show_streams',
    '-of',
    'json',
    source,
  ]),
)
const [n, d] = streams
  .find((s) => s.codec_type === 'video')
  .avg_frame_rate.split('/')
  .map(Number)
const frame = (ms) => Math.round((ms * n) / (1000 * d))
const captions = execFileSync(
  'ffmpeg',
  ['-v', 'error', '-i', source, '-map', '0:s:0', '-f', 'srt', '-'],
  { encoding: 'utf8' },
)
  .trim()
  .split(/\r?\n\r?\n/)
  .map((chunk) => {
    const [, times, ...lines] = chunk.split(/\r?\n/)
    const [a, b] = times
      .split(' --> ')
      .map((t) => Date.parse('1970-01-01T' + t.replace(',', '.') + 'Z'))
    return { a, b, lines }
  })
const stamp = (ms) => new Date(ms).toISOString().slice(11, 23).replace('.', ',')
for (const [name, stem] of [
  ['龋齿修复', 'Dental-Caries'],
  ['根管治疗', 'Dental-Root-Canal'],
  ['牙冠修复', 'Dental-Crown'],
  ['牙周洁治', 'Dental-Scaling'],
  ['拔牙', 'Dental-Extraction'],
  ['种植牙', 'Dental-Implant'],
]) {
  const k = chapters.findIndex((c) => c.tags.title === name)
  if (k < 0 || !chapters[k + 1]?.tags.title.includes('练习'))
    throw Error('Missing chapter for ' + name)
  const start = Math.round(Number(chapters[k].start_time) * 1000)
  const end = Math.round(Number(chapters[k + 1].end_time) * 1000)
  const output = '.work/' + stem + '.mp4'
  const body = chapters
    .slice(k, k + 2)
    .map((c) =>
      [
        '[CHAPTER]',
        'TIMEBASE=1/1000',
        'START=' + (Math.round(1000 * c.start_time) - start),
        'END=' + (Math.round(1000 * c.end_time) - start),
        'title=' + c.tags.title,
      ].join('\n'),
    )
    .join('\n')
  writeFileSync(
    output + '.ffmetadata',
    ';FFMETADATA1\ntitle=牙齿实验室 · ' + name + '\n' + body + '\n',
  )
  const cues = captions.filter(({ a, b }) => a >= start && b <= end)
  writeFileSync(
    output + '.srt',
    cues
      .map(({ a, b, lines }, i) =>
        [i + 1, stamp(a - start) + ' --> ' + stamp(b - start), ...lines, ''].join('\n'),
      )
      .join('\n'),
  )
  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-y',
    '-i',
    source,
    '-f',
    'ffmetadata',
    '-i',
    output + '.ffmetadata',
    '-f',
    'srt',
    '-i',
    output + '.srt',
    '-map',
    '0:v:0',
    '-map',
    '2:s',
    '-map_chapters',
    '1',
    '-map_metadata',
    '1',
    '-vf',
    'trim=start_frame=' + frame(start) + ':end_frame=' + frame(end) + ',setpts=PTS-STARTPTS',
    '-c:v',
    'libx264',
    '-crf',
    '16',
    '-preset',
    'fast',
    '-pix_fmt',
    'yuv420p',
    '-c:s',
    'mov_text',
    '-metadata:s:s:0',
    'language=zho',
    '-disposition:s:0',
    '0',
    '-movflags',
    '+faststart',
    output,
  ])
  console.log(output, (end - start) / 1000 + 's', cues.length + ' cues')
}
