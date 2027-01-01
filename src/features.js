// Pick IDs 0–6 are the seven normal tissues. Other IDs are produced by
// the exact shader branch that paints the pathology or replacement material.
import { layers } from './state.js'
const parts = {
  CARIES: ['龋损', '#975322', '深色区域是正在扩展的龋损。切到解剖视图观察它与牙髓的距离。'],
  CRACK: ['折裂面', '#66556a', '断开的牙体露出了原先被牙釉质覆盖的内部组织。'],
  INFLAMED: ['受累牙髓', '#cc2541', '深红色示意本例中受累的牙髓，沿髓室和根管向下观察。'],
  NECROTIC: ['坏死牙髓示意', '#71393e', '暗色区域表示本例中失去活力的牙髓。'],
  APICAL: ['根尖周改变', '#ff703f', '根尖周围的范围标记，仅示意本例中受累的位置。'],
  WEAR: ['磨耗面', '#eba947', '局部变平，黄色部分表示暴露的牙本质。'],
  GUM: ['牙龈', '#f76b92', '包围牙颈部的软组织，在本例中会出现红肿或退缩。'],
  BONE: ['牙槽骨', '#edc781', '包绕、支持牙根的骨组织。本例以米色显示它的高度。'],
  STONE: ['牙石', '#c89947', '牙颈部的黄褐色沉积物。洁治演示显示其逐渐被去除的过程。'],
  OPENING: ['窝洞', '#d09652', '去除龋坏组织后留出的空间，底部仍有牙本质。'],
  BOND: ['粘接界面', '#1adbc9', '蓝绿色的示意薄层，帮助复合树脂与牙体粘接。'],
  RESTORATION: ['树脂充填', '#2bb7ec', '复合树脂占据原来的窝洞。解剖视图用蓝色边界显示充填范围。'],
  LUMEN: ['空根管', '#5881ab', '半透明轮廓表示清理后的空间。可与有液体或充填材料的根管对照。'],
  IRRIGANT: ['根管冲洗液', '#24b9fa', '本例使用次氯酸钠冲洗液。蓝色用于说明液体所在的范围。'],
  PACKING: ['根管充填', '#f89223', '橙色代表牙胶尖和根管封闭剂所占的空间。'],
  CORE: ['树脂核', '#6ecfed', '复合树脂构成的冠部核心，用于恢复缺损并支持修复冠。'],
  PREPARED: ['预备牙体', '#e4aa59', '牙冠已修整的部分，周围留有容纳修复冠的空间。'],
  PORCELAIN: ['修复冠', '#6dcef8', '外层的全瓷修复体，解剖视图用浅蓝线显示其内侧边缘。'],
  LUTING: ['粘固界面', '#13aca2', '青绿色细线表示全瓷冠和预备牙体之间的粘固剂。'],
  SUBGINGIVAL: ['龈下牙石', '#995431', '牙龈下方的深褐色沉积物。在剖面中可与龈上牙石分别对照。'],
  WATER: ['窝洞冲洗水', '#32aeff', '蓝色水流示意牙科用水带走碎屑，旁边的吸唾器吸走积液。'],
  CLOT: ['血凝块', '#c85979', '莓红色标出保护拔牙窝的血凝块，愈合过程中会逐渐被新生组织替代。'],
  FIXTURE: ['种植体', '#6c91b5', '带螺纹的钛种植体嵌在牙槽骨内，为上方修复体提供支持。'],
  CAP: ['愈合基台', '#68baca', '露在牙龈上方的短基台帮助周围软组织成形，修复时会取下。'],
  ABUTMENT: ['修复基台', '#deb164', '连接种植体和牙冠的部件。为方便辨认，图中用暖金色标出。'],
  CERAMIC: [
    '种植牙冠',
    '#91c9eb',
    '外形随牙位变化的全瓷冠。它由修复基台支撑，内部没有天然牙的牙髓和根管。',
  ],
  SOCKET: ['拔牙窝', '#ce8863', '牙根离开后留下的空间。观察窝壁，可以辨认原来牙根的轮廓。'],
  BED: ['种植窝', '#ce8863', '在缺牙区牙槽骨中预备的空间，用来容纳种植体。'],
}
const names = Object.keys(parts)
const all = [...layers, ...Object.values(parts)]
export const features = Object.fromEntries(names.map((key, i) => [key, layers.length + i]))
export const featureShader = Object.entries(features)
  .map(([key, id]) => 'const int PICK_' + key + ' = ' + id + ';')
  .join('\n')
export function describeFeature(id, fx = {}) {
  if (fx.oral && id === features.GUM)
    return ['牙龈', '#f88ca1', '粉色的软组织覆盖牙槽嵴，随治疗与愈合过程改变外形。']
  if (fx.oral && id === features.BONE)
    return ['牙槽骨', '#edc781', '米色部分示意支持牙根或种植体的牙槽骨。']
  if (id === features.CARIES && fx.decay < 0.27) {
    if (fx.site === 2) return ['根面变色', '#b9773f', '根面出现局限的黄褐色变色。']
    return ['脱矿区', '#9ac3d9', '釉质表面呈白垩色，牙体的外形仍然完整。']
  }
  if (id === features.CRACK && fx.fracture <= 1)
    return ['裂纹', '#65506a', '沿深色线观察裂纹在牙冠上的延伸。']
  if (id === features.GUM && fx.gum > 1 && fx.gum < 3)
    return ['红肿牙龈', '#ef465c', '牙龈的颜色和外形发生变化，对比下方的牙槽骨。']
  if (id === features.OPENING && fx.endo)
    return ['开髓通道', '#d09652', '从牙冠通向髓室的开口，器械沿这里进入。']
  if (id === features.CORE && fx.endo)
    return ['封闭材料', '#91d4f8', '这里是冠部的复合树脂核，下方的橙色部分是根管充填材料。']
  if (id === features.PORCELAIN && fx.temporary)
    return ['临时冠', '#ffba70', '杏色表示等待正式修复体期间保护预备牙的临时冠。']
  if (id === features.PORCELAIN && fx.trial)
    return ['试戴冠', '#6dcef8', '浅蓝色表示正在试戴的全瓷修复冠。']
  return all[id]
}
export function featureByName(name, fx) {
  if (name === '根髓') return 3
  if (name === '牙冠表面' || name === '天然牙') return 0
  return all.findIndex((_, i) => describeFeature(i, fx)[0] === name)
}
export const instrumentID = 254
