import { lessons, effectAt } from './cases.js'
import { clamp } from './state.js'

// Progress is a teaching timeline. It is not a disease grade or real time.
// The numbered stages are landmarks: all geometry between them is continuous.
const durations = [
  [3200, 3350, 4050, 4600],
  [4600, 3650],
  [5200, 5850],
  [3300, 3300, 3950, 4600],
  [3600, 3750, 4100],
  [3050, 3650, 3950],
  [4600, 5300, 4350],
  [4200, 4600, 4650],
]
export const diseaseDurations = (index) => durations[index]
export function diseaseAt(index, position) {
  const last = lessons.disease[index].stages.length - 1
  const t = clamp(position, 0, last)
  const a = Math.floor(t),
    b = Math.min(last, a + 1),
    u = t - a
  const from = effectAt('disease', index, a),
    to = effectAt('disease', index, b)
  const effect = { ...from }
  for (const field of ['decay', 'flare', 'necrosis', 'apical', 'wear', 'gum', 'fracture']) {
    const x = from[field] || 0
    if (!x && !to[field]) continue
    // Use a monotone cubic between milestones to avoid sudden changes in
    // velocity. A plateau remains flat even next to a growing segment.
    const v = (n) => lessons.disease[index].stages[n]?.[2]?.[field] || 0
    const tangent = (p, q) => (p * q <= 0 ? 0 : (2 * p * q) / (p + q))
    const y = to[field] || 0,
      delta = y - x
    const m0 = a === 0 ? delta : tangent(x - v(a - 1), delta)
    const m1 = b === last ? delta : tangent(delta, v(b + 1) - y)
    const value = x + (3 - 2 * u) * u * u * delta + u * (1 - u) * ((1 - u) * m0 - u * m1)
    if (value > 0) effect[field] = value
  }
  if (index === 1) effect.fragment = true
  return effect
}

// What to follow while the lesion changes, including a film-independent
// color key. The keys remain meaningful when scrubbing in reverse.
const focus = [
  [
    ['白色斑块', '看釉质表面怎样失去光泽，轮廓仍保持完整。'],
    ['表面缺损', '看白斑逐渐变深，中央出现小凹陷，周围仍可见受损的釉质。'],
    ['向牙本质扩展', '表面缺损仍在。沿洞口往下看，深色病损进入黄色的牙本质并向周围扩展。'],
    ['靠近髓室', '注意深色病损与红色牙髓之间的黄色牙本质逐渐变薄。'],
  ],
  [
    ['裂纹延长', '沿牙冠表面观察深色细线，裂纹由上向下延伸。'],
    ['牙体分离', '看裂纹两侧的牙体分开，断面露出黄色牙本质。'],
  ],
  [
    ['炎症靠近髓角', '观察龋损加深，以及下方牙髓由粉红转为深红。'],
    ['炎症向根髓扩展', '深红区域逐渐向根管内延伸。颜色只表示本例的炎症范围。'],
  ],
  [
    ['邻面白斑', '观察牙冠侧面与相邻牙接触的区域，浅色斑块逐渐扩大。'],
    ['邻面缺损', '注意表面出现的小开口。'],
    ['向内扩展', '看病损在黄色牙本质中怎样扩展，外部入口仍较小。'],
    ['接近髓腔', '观察侧面的龋损与髓腔之间还剩多少牙本质。'],
  ],
  [
    ['根面变色', '观察暴露根面上的黄褐色斑块。'],
    ['浅表缺损', '注意变色的根面出现浅凹，范围逐渐增大。'],
    ['向根管靠近', '在解剖视图中观察病损向根管延伸。'],
  ],
  [
    ['高点变平', '留意牙冠顶部先出现的小平面。'],
    ['磨耗面扩大', '平坦区域逐渐连成一片，牙冠高度降低。'],
    ['牙本质露出', '观察白色外层之间露出的黄色牙本质。'],
  ],
  [
    ['受累牙髓', '沿深龋下方的牙髓向根尖观察。'],
    ['根尖周改变', '牙髓颜色变暗，根尖周围逐渐出现橙红色区域。'],
    ['根尖周范围扩大', '橙红色范围向外扩展。颜色不能用于判断病变类型。'],
  ],
  [
    ['牙龈红肿', '先看粉色边缘逐渐变红、肿胀，米色骨的高度暂时不变。'],
    ['骨支持减少', '在剖面中比较米色牙槽骨的上缘和牙颈部的距离。'],
    ['牙根逐渐暴露', '牙龈边缘退缩，露出的根面更多，骨支持继续减少。'],
  ],
]
export function diseaseCue(index, t) {
  const last = focus[index].length
  if (Number.isInteger(t)) return lessons.disease[index].stages[clamp(t, 0, last)].slice(0, 2)
  return focus[index][Math.floor(t)]
}
