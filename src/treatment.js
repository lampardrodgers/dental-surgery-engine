// These timings are presentation controls, not treatment parameters.
// Each entry drives the sidebar, moving instruments and hands-on coach.
const step = (tool, title, device, material, result, hint, ms = 1500, kind = 'single') => ({
  tool,
  title,
  device,
  material,
  result,
  hint,
  ms,
  kind,
})
const prepare = step(
  'prepare',
  '预备牙冠',
  '牙科手机 · 金刚砂车针',
  '保留的牙体与树脂核',
  '车针修整牙冠外层，给修复冠留出空间。看颈部边缘逐渐显露。',
  '按住光点，跟随车针看牙冠轮廓逐渐缩小。',
  4760,
)
const porcelain = step(
  'crown',
  '戴入修复冠',
  '全瓷冠 · 就位示意',
  '氧化锆全瓷冠、粘固剂',
  '全瓷冠包覆预备后的牙体。本例用浅蓝线标出修复冠与牙体的交界。',
  '按住光点，看蓝色示意冠落下并恢复牙色。',
  1950,
)
const polish = step(
  'polish',
  '修形抛光',
  '低速手机 · 抛光杯',
  '树脂抛光膏',
  '抛光杯抚平修复体表面。切到解剖视图，淡蓝线标出树脂与牙体的边界。',
  '按住光点，观察充填处逐渐与周围牙面衔接。',
  1550,
)
export const treatments = [
  {
    name: '龋齿修复',
    first: ['查看龋损', '对照深色龋损与下方红色牙髓。播放后，车针将从龋损的一侧逐区移动。'],
    tasks: [
      step(
        'bur',
        '去除龋损',
        '牙科手机 · 球形车针',
        '深色龋坏组织',
        '车针分区去除龋坏组织。观察深色区域缩小，髓腔上方仍保留一层牙本质。',
        '按住三个光点或在其间拖动，观察深色组织逐区消失。',
        1150,
        'zones',
      ),
      step(
        'spray',
        '冲洗窝洞',
        '三用喷枪 · 吸唾器',
        '牙科用水',
        '水流带走窝洞内的碎屑，吸唾器带走积液。蓝色水迹用于显示流向。',
        '按住光点，看水流带走碎屑并从旁边吸出。',
        1600,
      ),
      step(
        'brush',
        '涂布粘接剂',
        '一次性微刷',
        '自酸蚀粘接剂',
        '微刷把粘接剂涂到窝洞内壁。蓝绿色薄层表示树脂与牙体之间的粘接界面。',
        '按住光点，观察蓝绿色薄层沿洞壁展开。',
        1550,
      ),
      step(
        'prime',
        '固化粘接层',
        '蓝光固化灯',
        '光固化型粘接剂',
        '光照使本例的粘接层固化。看洞壁上的蓝绿色薄层变浅，中央仍是空的。',
        '按住光点，观察蓝色光束照向洞壁。',
        1260,
      ),
      step(
        'inject',
        '树脂充填',
        '树脂输送器',
        '光固化复合树脂',
        '复合树脂逐渐占据窝洞。蓝色用于显示充填范围，留意洞底和侧壁。',
        '按住光点，观察树脂从洞底向牙面填充。',
        1950,
      ),
      step(
        'lamp',
        '固化树脂',
        '蓝光固化灯',
        '光固化复合树脂',
        '光照使树脂硬化。示意色从蓝色过渡到牙色，方便辨认完成范围。',
        '按住光点，观察充填材料的示意色变化。',
        1580,
      ),
      polish,
    ],
  },
  {
    name: '根管治疗',
    first: ['查看髓腔', '深龋下方是受累的红色牙髓。接下来观察从髓室进入根管的路径。'],
    tasks: [
      step(
        'bur',
        '打开髓室',
        '牙科手机 · 车针',
        '龋坏组织与髓室顶',
        '从牙冠建立通向髓室的开口。看车针下方的硬组织逐渐减少。',
        '按住牙冠光点，看通向红色髓室的开口形成。',
        1890,
      ),
      step(
        'spoon',
        '清理髓室',
        '牙髓挖匙',
        '受累的冠髓组织',
        '清除髓室里的受累牙髓，露出根管口。各条根管中仍能看见红色根髓。',
        '按住髓室光点，观察冠髓和根髓的区别。',
        1660,
      ),
      step(
        'file',
        '根管清理成形',
        '根管锉',
        '受累根髓及管壁碎屑',
        '根管锉沿弯曲的通道移动，清除组织并修整管壁。浅蓝轮廓表示清理后的空间。',
        '逐个按住编号，观察锉沿对应根管向下移动。',
        1950,
        'canals',
      ),
      step(
        'wash',
        '冲洗根管',
        '根管冲洗器 · 冲洗针',
        '次氯酸钠冲洗液',
        '冲洗液帮助清除有机残留和碎屑。蓝色流线显示液体走向，清理与冲洗在临床上常交替进行。',
        '逐个按住编号，观察蓝色液体沿根管流动。',
        1690,
        'canals',
      ),
      step(
        'dry',
        '吸干根管',
        '牙科镊子',
        '无菌吸潮纸尖',
        '纸尖吸收根管内的残余液体。看蓝色区域退去，留下清理后的通道。',
        '逐个按住编号，看纸尖吸走各根管中的液体。',
        1450,
        'canals',
      ),
      step(
        'cone',
        '根管充填',
        '牙科镊子',
        '牙胶尖、根管封闭剂',
        '牙胶尖与封闭剂共同填充根管空间。橙色表示充填范围，髓室上方仍留有开口。',
        '逐个按住编号，沿橙色路径检查哪些根管已经充填。',
        1750,
        'canals',
      ),
      step(
        'inject',
        '封闭开口',
        '树脂输送器',
        '复合树脂核材料',
        '封闭髓室和牙冠开口，重建冠部核心。浅色树脂下方保留橙色根管充填。',
        '按住光点，看浅色材料填入髓室和开口。',
        1950,
      ),
      prepare,
      porcelain,
    ],
  },
  null,
  {
    name: '牙冠修复',
    first: ['牙冠缺损', '本例修复一处牙冠折损。先重建缺失的部分，再为全瓷冠留出空间。'],
    tasks: [
      step(
        'core',
        '重建缺损',
        '树脂输送器',
        '复合树脂核材料',
        '浅色树脂逐渐补回折断的部分，为后续修复冠提供支撑。',
        '',
        2100,
      ),
      prepare,
      step(
        'trial',
        '试戴修复冠',
        '全瓷冠 · 试戴示意',
        '氧化锆全瓷冠',
        '观察蓝色示意冠如何套在预备后的牙冠上，沿下缘查看修复体覆盖的范围。',
        '',
        2100,
      ),
      step(
        'cement',
        '粘固修复冠',
        '氧化锆全瓷冠',
        '牙科粘固剂',
        '试戴冠抬起后重新就位。粘固剂将修复冠固定在牙体上，剖面中的青绿色细线标出粘固界面。',
        '',
        2970,
      ),
    ],
  },
  {
    name: '牙周洁治',
    first: ['查看牙石', '牙龈边缘的黄褐色沉积物表示牙石。注意比较清洁前后的牙颈部和牙龈颜色。'],
    tasks: [
      step(
        'scaler',
        '清除牙石',
        '超声洁治器',
        '冷却冲洗水',
        '振动的工作尖沿牙颈部移动，牙石逐渐脱落。喷出的水流冷却工作尖并带走碎屑。',
        '',
        4850,
      ),
      step(
        'buff',
        '牙面抛光',
        '低速手机 · 橡皮杯',
        '牙科抛光膏',
        '橡皮杯沿牙面移动，清除残余软垢并抛光。牙龈的红肿暂时仍在。',
        '',
        4050,
      ),
      step(
        'review',
        '后续观察',
        '复查牙龈',
        '无新增材料',
        '时间快进，示意后续护理中牙龈红肿逐渐减轻的一种情况。变化不会在洁治后立刻发生。',
        '',
        2450,
      ),
    ],
  },
]
export function targetCount(task, channels) {
  return task?.kind === 'zones' ? 3 : task?.kind === 'canals' ? channels : task ? 1 : 0
}
export function newAttempt(index, channels, phase = 0) {
  const task = treatments[index].tasks[phase]
  return { index, phase, values: new Array(targetCount(task, channels)).fill(0) }
}
export function progress(attempt) {
  const { index, phase, values } = attempt
  const fraction = values.reduce((sum, x) => sum + x, 0) / (values.length || 1)
  return (phase + fraction) / treatments[index].tasks.length
}
export function advance(attempt, slot, amount, channels) {
  if (!Number.isFinite(amount) || amount <= 0 || attempt.values[slot] === undefined) return attempt
  const values = attempt.values.slice()
  values[slot] = Math.min(1, values[slot] + amount)
  if (values.every((x) => x >= 1)) return newAttempt(attempt.index, channels, attempt.phase + 1)
  return { ...attempt, values }
}

export function treatmentEffect(index, phase, values = [], channels = 4) {
  const at = (n, i = 0) => (n < phase ? 1 : n > phase ? 0 : values[i] || 0)
  const group = (n, nItems) => Array.from({ length: nItems }, (_, i) => at(n, i))
  if (index === 0) {
    const cuts = group(0, 3)
    const carved = cuts.every((n) => n >= 1)
    return {
      centered: true,
      access: cuts.some((n) => n > 0) ? 1 : 0,
      cuts,
      decay: carved ? 0 : 0.67,
      spray: at(1),
      bond: at(2),
      primer: at(3),
      resin: at(4),
      cure: at(5),
      polish: at(6),
    }
  }
  if (index === 1) {
    const paths = (n) => group(n, 4).map((p, i) => (i < channels ? p : 0))
    return {
      centered: true,
      access: at(0) > 0 ? 2 : 0,
      cuts: [at(0), 0, 0],
      decay: at(0) < 1 ? 1 : 0,
      flare: 1,
      endo: 1,
      chamber: at(1),
      clean: paths(2),
      rinse: paths(3),
      dry: paths(4),
      fill: paths(5),
      resin: at(6),
      cure: at(6),
      polish: at(6),
      reduction: at(7),
      crown: at(8),
    }
  }
  if (index === 3) {
    const cement = at(3)
    const lift = Math.sin(Math.PI * Math.min(1, cement / 0.74)) ** 2
    return {
      core: at(0),
      fracture: at(0) < 1 ? 2 : 0,
      reduction: at(1),
      crown: at(2) * (1 - lift),
      trial: at(2) * (1 - cement),
      cement,
    }
  }
  if (index === 4) return { gum: 2 - at(2), calculus: 1 - at(0), buff: at(1) }
  return { manual: 1 }
}
