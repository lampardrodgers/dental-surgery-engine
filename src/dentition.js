import forms from './dental-data.json' with { type: 'json' }

export const toothNames = [
  '',
  '中切牙',
  '侧切牙',
  '尖牙',
  '第一前磨牙',
  '第二前磨牙',
  '第一磨牙',
  '第二磨牙',
  '第三磨牙',
]
export const quadrants = ['', '右上', '左上', '左下', '右下']
const traits = {
  11: '宽切缘与较方的近中角，背面保留舌隆突和浅窝。',
  12: '切缘较窄，远中角更圆，根尖向远中弯曲。',
  13: '单个突出牙尖，唇面有纵嵴，根较长。',
  14: '颊舌两个牙尖，示例采用分离的颊根和腭根。',
  15: '两个牙尖高度相近，示例采用单根单管。',
  16: '四个主牙尖，斜嵴连接近舌尖和远颊尖。近中颊根在本例中有两根管。',
  17: '远中舌尖较小，三根比第一磨牙更靠拢。',
  18: '智齿示例。三个牙尖，三根聚拢融合，保留三个根管。',
  31: '切缘小巧、近乎对称，牙根窄而扁。',
  32: '较中切牙略宽，切缘向远中倾斜。',
  33: '单尖、长根，外形较上颌尖牙窄。',
  34: '较高的颊尖，较低的舌尖，单根。',
  35: '一个颊尖和两个舌尖，咬合面有 Y 形沟。',
  36: '三个颊尖和两个舌尖，近中根含两根管。',
  37: '四个牙尖，两根三管。近中根内有颊侧和舌侧两根管。',
  38: '智齿示例。四个牙尖，两根向远中弯曲。',
}
export const fdiCodes = Object.keys(quadrants)
  .slice(1)
  .flatMap((q) => Array.from({ length: 8 }, (_, i) => 10 * Number(q) + i + 1))
export function info(code = 37) {
  const zone = Math.floor(code / 10)
  const index = code % 10
  const mirror = zone === 2 || zone === 4
  const type = code - (mirror ? 10 : 0)
  const form = forms[type]
  if (!form) throw Error('牙位不存在')
  const name = quadrants[zone] + toothNames[index]
  const first = form.paths[0]
  const last =
    type === 16
      ? form.paths[2]
      : [17, 18].includes(type)
        ? form.paths[1]
        : index === 4
          ? first
          : form.paths.at(-1)
  return {
    ...form,
    code,
    type,
    zone,
    index,
    name,
    mirror,
    sign: mirror ? -1 : 1,
    description: traits[type],
    channels: form.paths.length,
    section: [first[0][2], first.at(-1)[2], last[0][2], last.at(-1)[2]],
  }
}
export function toothFeatures({ type, roots, channels, cusps }) {
  return [
    type === 18 ? '融合根' : roots + ' 根',
    channels + ' 根管',
    cusps ? cusps + ' 个主牙尖' : '切缘',
  ]
}
export const modelKey = (state) =>
  state.worn ? 'scan' : state.tooth === 37 ? 'pearl' : String(state.tooth)
export const glbUrl = (code) =>
  code === 37 ? './models/pearl.glb' : './models/teeth/' + code + '.glb'

// The cut is curved through the near roots. Clinical overlays and
// the gingival instruments must use this very same section as the shader.
export function sectionDepth(d, x, y) {
  const [z0, z1, z2, z3] = d.section
  const mix = (a, b, t) => a + (b - a) * Math.min(1, Math.max(0, t))
  const smooth = (t) => {
    const v = mix(0, 1, t)
    return v * v * (3 - 2 * v)
  }
  if (d.type === 37) {
    const w = 1 - smooth((x * d.sign + 2) / 3)
    const depth = w * (1.28 - 0.72 * mix(0, 1, (2.35 - y) / 9.9) ** 2)
    return depth - 0.14 + 0.17 * (y - 5 + Math.sqrt((y - 5) ** 2 + 1.55))
  }

  const t = (2.35 - y) / 9.45
  const w = smooth((x * d.sign + 1.85) / 3.7)
  return (
    mix(mix(z0, z1, t), mix(z2, z3, t), w) * (1 - smooth((y - 2.3) / 3.3)) -
    0.115 +
    0.17 * Math.max(0, y - 5)
  )
}

// Locate annotation endpoints from the current volume, rather than reusing a
// landmark belonging to another tooth. Coordinates match sectionDist in GLSL.
export function landmarks(bytes, code, whole) {
  const d = info(code)
  const pitch = bytes.length === 384 * 300 * 260 * 4 ? 0.05 : 0.1
  const at = (x, y, z) => {
    const j = Math.floor((7.5 + x * d.sign) / pitch)
    const k = Math.floor((10.9 - y) / pitch)
    const i = Math.floor((6.5 - z) / pitch)
    const ix = ((k * Math.round(15 / pitch) + j) * Math.round(13 / pitch) + i) * 4
    if (bytes[ix] >= 128) return -1
    if (bytes[ix + 2] < 128) return 3
    if (bytes[ix + 1] < 128) return 0
    return bytes[ix] + bytes[ix + 3] >= 256 ? 2 : 1
  }
  // A curved open view retains the entire pulp. Mark its front-facing surface.
  const find = (id, y, dy) => {
    const samples = []
    for (let x = -6.88; x < 7.25; x += 0.043) {
      let z = sectionDepth(d, x, y)
      if (whole || id === 3) {
        for (z = 6; z > -4; z -= 0.076) {
          const layer = at(x, y, z)
          if (layer === id || (whole && layer >= 0)) break
        }
      }
      if (at(x, y, z) === id) samples.push([x, y, z])
    }
    return samples.length
      ? [id, samples[Math.floor((samples.length - 1) * [0.85, 0.82, 0.998, 0.72][id])], dy]
      : null
  }
  return (
    whole
      ? [find(0, 5.5, -36), find(2, -2.35, 21)]
      : [
          find(0, d.cusps ? 7.25 : 8.18, -24),
          find(1, 4.8, -7),
          find(3, 2.43, 11),
          find(2, -2.23, 24),
        ]
  ).filter(Boolean)
}
