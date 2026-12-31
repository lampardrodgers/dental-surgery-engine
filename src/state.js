export const layers = [
  ['牙釉质', '#c4e3ff', '覆盖牙冠的坚硬外层，保护里面的牙本质。'],
  ['牙本质', '#ffbd47', '构成牙齿的主体，包围髓室和根管。'],
  ['牙骨质', '#eab581', '覆盖牙根表面的薄层，图中放大了厚度。'],
  ['牙髓', '#ff6b82', '位于髓室和根管内，含有血管和神经。'],
  ['动脉', '#f32e45', '向牙髓输送血液。红色路径为示意。'],
  ['静脉', '#448dfa', '负责血液回流。蓝色路径为示意。'],
  ['神经', '#ffdc32', '把刺激产生的感觉信号传出牙齿。黄色路径为示意。'],
]
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
export function orientation(worn = false) {
  return { yaw: worn ? -0.38 : -0.23, pitch: worn ? 0.29 : 0.2, zoom: 1, pan: [0, 0] }
}
export function view(name) {
  const opacity = [1, 1, 1, 0.78, 1, 1, 1]
  const base = {
    view: name,
    opacity,
    normal: [0, 0, 1],
    cut: 20,
    open: false,
    explode: 0,
    solo: -1,
  }
  switch (name) {
    case 'anatomy':
      return { ...base, cut: 0, open: true }
    case 'section':
      return { ...base, cut: 0 }
    case 'xray':
      return { ...base, opacity: [0.23, 0.21, 0.22, 0.6, 1, 1, 1] }
    case 'explode':
      return { ...base, explode: 0.92 }
    default:
      return base
  }
}
export const initial = () => ({
  ...view('whole'),
  ...orientation(),
  worn: false,
  tooth: 37,
  face: true,
  tags: false,
  selected: 0,
  pinned: -1,
  highlight: -1,
  reveal: -1,
  rotate: false,
})
export function setSolo(s, index) {
  if (s.solo === index) {
    s.opacity = s.previous
    s.solo = -1
    return
  }
  if (s.solo < 0) s.previous = s.opacity.slice()
  s.solo = index
  s.opacity = layers.map((_, i) => +(i === index))
}
