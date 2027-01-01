import { step, check, chapter, comfort, bite } from './course-steps.js'
import { extraction, implant } from './oral-courses.js'
import { originalCourses } from './simple.js'

// Timings control the animation only. The same chapters drive playback,
// practice, native controls and the file format on both platforms.
// Visual split of the illustrative filling, not a clinical dimension.
export const firstLayer = 0.48
const isolate = step(
  'dam',
  '橡皮障隔离',
  '橡皮障夹与支架',
  '橡皮障布',
  '蓝绿色障布隔开唾液和口腔软组织。接下来的剖面会隐去障布，以便观察牙齿内部。',
  '按住光点，看障布环绕牙颈、露出治疗牙。',
  1830,
)
const prepare = step(
  'prepare',
  '预备牙冠',
  '牙科手机 · 金刚砂车针',
  '保留的牙体与树脂核',
  '车针修整牙冠外层，给修复冠留出空间。沿牙颈部观察预备边缘。',
  '按住光点，跟随车针看牙冠轮廓逐渐缩小。',
  4760,
)
const crownSequence = [
  ...chapter(
    '预备与取模',
    prepare,
    step(
      'scan',
      '口扫取模',
      '口内扫描仪',
      '数字牙列模型',
      '扫描预备牙、边缘和邻牙，记录对颌与咬合关系。光带只展示单颗预备牙的采集范围。',
      '按住光点，跟随扫描光带检查牙冠和边缘。',
      2600,
    ),
    check(
      'register',
      '核对咬合记录',
      '上下牙列与咬合关系',
      '对颌扫描和咬合记录',
      '核对扫描边缘是否连续，再检查上下牙列的相对位置，为修复冠留出合适的咬合空间。',
      '观察预备体边缘，确认已记录邻接和咬合关系。',
    ),
  ),
  ...chapter(
    '过渡与制作',
    step(
      'temporary',
      '戴入临时冠',
      '临时冠 · 就位示意',
      '临时修复材料和暂粘剂',
      '本例采用分次修复。杏色临时冠保护预备牙并维持间隙，等待正式修复体完成。',
      '按住光点，观察杏色临时冠如何保护预备牙。',
      2050,
    ),
    check(
      'lab',
      '设计与制作全瓷冠',
      '修复体外形与色泽',
      '数字模型、氧化锆瓷块',
      '技工根据模型、比色与咬合记录设计并制作全瓷冠。此时口内仍是临时冠，画面跨越两次就诊。',
      '确认制作期间由临时冠保护牙体，下一步进入复诊。',
    ),
    step(
      'remove',
      '取下临时冠',
      '临时冠 · 移除示意',
      '暂粘剂残留',
      '复诊时取下临时冠，清洁残留的暂粘剂，再检查预备体与周围牙龈。',
      '按住光点，让临时冠离开并查看预备边缘。',
      1850,
    ),
  ),
  ...chapter(
    '试戴与粘固',
    step(
      'trial',
      '试戴修复冠',
      '全瓷冠 · 试戴示意',
      '氧化锆全瓷冠',
      '浅蓝色标出试戴冠。医生核对边缘密合度、邻接、颜色和咬合，必要时调整。',
      '按住光点，沿下缘查看试戴冠是否覆盖预备牙。',
      2100,
    ),
    step(
      'cement',
      '粘固修复冠',
      '全瓷冠 · 粘固示意',
      '牙科粘固剂',
      '试戴后按材料要求处理表面、隔湿并粘固。剖面中的青绿色细线标出粘固界面。',
      '按住光点，看全瓷冠抬起再就位，观察粘固界面。',
      2970,
    ),
    step(
      'margin',
      '清理余胶与复核边缘',
      '口镜与探针',
      '边缘多余粘固剂',
      '清除边缘及邻间残留的粘固剂，沿修复体与牙齿的交界复核密合情况。',
      '按住光点，沿牙颈部追踪修复冠的下缘。',
      2780,
    ),
    bite,
  ),
]
const followCrown = check(
  'follow',
  '复查与日常维护',
  '修复冠与周围牙龈',
  '边缘、咬合与清洁情况',
  '复查咀嚼感受、修复冠边缘和牙龈状态。日常清洁也要照顾到冠缘和邻间。',
  '观察冠缘，确认已说明日常清洁和复查安排。',
)

export const treatments = [
  {
    name: '龋齿修复',
    first: [
      '查看龋损',
      '对照深色龋损与下方红色牙髓。本例示范未露髓的窝洞，用光固化复合树脂分层修复。',
    ],
    tasks: [
      ...chapter(
        '检查与隔离',
        step(
          'mirror',
          '检查龋损与比色',
          '口镜、比色板',
          '龋损范围与牙髓状态',
          '结合病史、检查和必要的影像评估龋损深度与牙髓状态。确定适合直接修复后，记录牙色。',
          '按住光点，借口镜观察龋损位置和周围牙色。',
          1720,
        ),
        comfort,
        isolate,
      ),
      ...chapter(
        '窝洞处理',
        step(
          'bur',
          '去除龋损',
          '牙科手机 · 球形车针',
          '深色龋坏组织',
          '按龋损深度选择去龋范围。本例分区处理，保留髓腔上方的牙本质，观察深色区域缩小。',
          '按住三个光点或在其间拖动，观察深色组织逐区消失。',
          1150,
          'zones',
        ),
        step(
          'spray',
          '冲洗窝洞',
          '三用喷枪 · 吸唾器',
          '牙科用水',
          '水流带走窝洞内的碎屑，吸唾器带走积液。复核洞壁、洞底和隔湿情况。',
          '按住光点，看水流带走碎屑并从旁边吸出。',
          1600,
        ),
      ),
      ...chapter(
        '粘接处理',
        step(
          'brush',
          '涂布粘接剂',
          '一次性微刷',
          '自酸蚀粘接剂',
          '本例选用自酸蚀系统。微刷把粘接剂涂到窝洞内壁，蓝绿色薄层标出粘接界面。',
          '按住光点，观察蓝绿色薄层沿洞壁展开。',
        ),
        step(
          'air',
          '吹匀粘接层',
          '三用喷枪 · 气流',
          '粘接剂中的溶剂',
          '按所用粘接系统的要求吹匀薄层，帮助溶剂挥发。观察窝洞内壁的覆盖范围。',
          '按住光点，看气流扫过粘接层。',
          1220,
        ),
        step(
          'prime',
          '固化粘接层',
          '蓝光固化灯',
          '光固化型粘接剂',
          '光照使本例的粘接层固化。蓝绿色薄层变浅，窝洞中央仍是空的。',
          '按住光点，观察蓝色光束照向洞壁。',
          1260,
        ),
      ),
      ...chapter(
        '分层充填',
        step(
          'base',
          '填入第一层树脂',
          '树脂输送器',
          '光固化复合树脂',
          '本例分两层展示充填。蓝色树脂先适合洞底与侧壁，上方仍留有塑形空间。',
          '按住光点，观察树脂停留在窝洞下部。',
          1670,
        ),
        step(
          'baseLight',
          '固化第一层',
          '蓝光固化灯',
          '第一层复合树脂',
          '第一层在光照后变为浅色，便于与随后加入的表层树脂区分。',
          '按住光点，观察洞底的蓝色变浅。',
          1340,
        ),
        step(
          'inject',
          '表层树脂塑形',
          '树脂输送器',
          '光固化复合树脂',
          '补入表层树脂，塑造与周围牙体相接的轮廓。看蓝色表层与浅色底层如何衔接。',
          '按住光点，观察表层树脂逐渐恢复牙面轮廓。',
          1950,
        ),
        step(
          'lamp',
          '固化表层树脂',
          '蓝光固化灯',
          '表层复合树脂',
          '再次光照，完成表层树脂的固化。对照两层材料由蓝色过渡到牙色的过程。',
          '按住光点，观察表层的示意色变化。',
          1580,
        ),
      ),
      ...chapter(
        '修整与复查',
        step(
          'polish',
          '修形抛光',
          '低速手机 · 抛光杯',
          '树脂抛光膏',
          '修整边缘并抛光树脂表面。切到解剖视图，淡蓝线标出树脂与牙体的边界。',
          '按住光点，观察充填处逐渐与周围牙面衔接。',
        ),
        bite,
        check(
          'follow',
          '术后观察与复查',
          '修复边缘与牙髓反应',
          '敏感、疼痛与咬合感受',
          '复核边缘和咬合，交代清洁与复查。若疼痛持续、加重或咬合不适，需要联系牙医。',
          '比较充填区和周围牙面，确认本例已安排复查。',
        ),
      ),
    ],
  },
  {
    name: '根管治疗',
    first: ['查看髓腔', '本例深龋累及牙髓，剩余牙体较少。演示根管治疗后再做全冠修复的一种路径。'],
    tasks: [
      ...chapter(
        '诊断与隔离',
        check(
          'exam',
          '诊断与术前影像',
          '症状、牙髓和根尖周检查',
          '根尖片与可修复性',
          '综合问诊、牙髓及根尖周检查和影像判断病因，评估牙齿能否保留。透视图为模型示意。',
          '观察根尖与髓腔的相对位置，确认已评估牙齿能否修复。',
        ),
        comfort,
        isolate,
      ),
      ...chapter(
        '建立通路',
        step(
          'bur',
          '打开髓室',
          '牙科手机 · 车针',
          '龋坏组织与髓室顶',
          '去除龋坏组织，建立通向髓室的开口。看车针下方的硬组织逐渐减少。',
          '按住牙冠光点，看通向红色髓室的开口形成。',
          1890,
        ),
        step(
          'spoon',
          '清理髓室',
          '牙髓挖匙',
          '受累的冠髓组织',
          '清除髓室里的受累牙髓，露出髓室底。各条根管中仍能看见红色根髓。',
          '按住髓室光点，观察冠髓和根髓的区别。',
          1660,
        ),
        step(
          'locate',
          '寻找根管口',
          '根管探针',
          '髓室底与各根管入口',
          '逐一辨认髓室底到根管的入口。编号随本例牙位变化，实际根管数和走向可能不同。',
          '逐个按住编号，找到每条根管的入口。',
          1020,
          'canals',
        ),
      ),
      ...chapter(
        '测长与清理',
        step(
          'measure',
          '确定工作长度',
          '细锉与电子根尖定位仪',
          '工作长度与影像核对',
          '逐管测量，结合影像确认工作长度。图中仅追踪细锉走向，模型长度不能用于临床测量。',
          '逐个按住编号，观察细锉行进与定位标记。',
          1380,
          'canals',
        ),
        step(
          'glide',
          '建立滑行通道',
          '细小根管锉',
          '根管原始走向',
          '在测长和探查的基础上建立平顺、可重复进入的通道，为后续成形保留原有走向。',
          '逐个按住编号，沿根管弯曲处观察细锉。',
          1270,
          'canals',
        ),
        step(
          'file',
          '根管清理成形',
          '根管锉',
          '受累根髓及管壁碎屑',
          '根管锉沿弯曲通道修整管壁。临床上会配合反复冲洗，浅蓝轮廓标出清理后的空间。',
          '逐个按住编号，观察锉沿对应根管向下移动。',
          1950,
          'canals',
        ),
        step(
          'wash',
          '冲洗根管',
          '根管冲洗器 · 冲洗针',
          '次氯酸钠冲洗液',
          '冲洗液帮助清除有机残留和碎屑。蓝色表示液体流向，这里集中展示清理中反复进行的冲洗。',
          '逐个按住编号，观察蓝色液体沿根管流动。',
          1690,
          'canals',
        ),
      ),
      ...chapter(
        '试尖与充填',
        step(
          'dry',
          '吸干根管',
          '牙科镊子',
          '无菌吸潮纸尖',
          '纸尖吸收根管内的残余液体。看蓝色区域退去，医生会评估是否适合进入充填阶段。',
          '逐个按住编号，看纸尖吸走各根管中的液体。',
          1450,
          'canals',
        ),
        step(
          'fit',
          '主牙胶尖试尖',
          '牙科镊子',
          '主牙胶尖',
          '本例先核对主牙胶尖的长度和适合性，必要时用影像复核。试尖后取出，根管尚未封闭。',
          '逐个按住编号，看橙色主尖试入后退出。',
          1680,
          'canals',
        ),
        step(
          'cone',
          '根管充填',
          '牙科镊子',
          '牙胶尖、根管封闭剂',
          '牙胶尖与封闭剂共同填充根管空间。橙色显示留在管内的材料，髓室上方仍有开口。',
          '逐个按住编号，沿橙色路径检查哪些根管已经充填。',
          1750,
          'canals',
        ),
        check(
          'verify',
          '核对根充影像',
          '根管充填范围与均匀性',
          '术后根尖片',
          '结合术后影像复核根充长度和致密度，记录治疗结果。模型以橙色区分各条已充填的根管。',
          '沿每条橙色通道查看充填范围，确认已安排影像复核。',
        ),
      ),
      ...chapter(
        '冠方封闭',
        step(
          'inject',
          '封闭开口与建核',
          '树脂输送器',
          '复合树脂核材料',
          '封闭髓室和牙冠开口，重建冠部核心。本例因剩余牙体较少选择全冠，修复方式需个别评估。',
          '按住光点，看浅色材料填入髓室和开口。',
          1950,
        ),
      ),
      ...crownSequence,
      ...chapter(
        '疗效随访',
        check(
          'follow',
          '根尖周与修复体随访',
          '症状、功能和修复冠边缘',
          '根尖周变化与复查影像',
          '后续复诊结合症状、临床检查及复查影像评估根尖周变化，同时检查修复体。本图不预测愈合。',
          '观察根尖和冠部封闭，确认已安排临床与影像随访。',
        ),
      ),
    ],
  },
  null, // Free drilling keeps its existing case index in saved sessions.
  {
    name: '牙冠修复',
    first: ['牙冠缺损', '本例修复一处牙冠折损。观察两次就诊间临时冠与最终全瓷冠的区别。'],
    tasks: [
      ...chapter(
        '评估与重建',
        step(
          'mirror',
          '评估缺损与比色',
          '口镜、比色板',
          '剩余牙体与牙髓状态',
          '先核对牙髓、牙周和剩余牙体条件，结合影像确定修复方案，记录牙色及术前外形。',
          '按住光点，查看折裂区域与剩余牙体。',
          1780,
        ),
        comfort,
        step(
          'core',
          '重建缺损',
          '树脂输送器',
          '复合树脂核材料',
          '本例隔湿后用树脂重建折断的部分，为后续全瓷冠提供支撑。',
          '按住光点，看浅色树脂恢复缺失的轮廓。',
          2100,
        ),
      ),
      ...crownSequence,
      ...chapter('疗效随访', followCrown),
    ],
  },
  {
    name: '牙周洁治',
    first: ['查看牙石', '本例演示有龈下沉积物时的牙周基础治疗。常规洁牙的范围会随检查结果而变化。'],
    tasks: [
      ...chapter(
        '检查与准备',
        step(
          'probe',
          '牙周探诊与记录',
          '带刻度的牙周探针',
          '探诊深度、出血与牙石',
          '检查牙龈出血、附着和牙石分布，按需结合影像评估牙槽骨。这里仅示意探诊部位。',
          '按住光点，跟随刻度探针观察牙龈边缘。',
          2870,
        ),
        check(
          'hygiene',
          '菌斑控制与清洁指导',
          '牙龈边缘与牙间隙',
          '刷牙、邻间清洁与风险因素',
          '医生与患者一起找出容易漏刷的部位，讨论日常清洁方法和吸烟等风险因素。',
          '沿牙龈边缘查看沉积物，确认已讨论日常清洁。',
        ),
        comfort,
      ),
      ...chapter(
        '清除沉积物',
        step(
          'scaler',
          '龈上洁治',
          '超声洁治器',
          '冷却冲洗水',
          '工作尖沿牙颈移动，牙龈上方的黄褐色牙石逐渐脱落。水流冷却工作尖并带走碎屑。',
          '按住光点，沿牙颈观察龈上牙石逐渐消失。',
          4850,
        ),
        step(
          'debride',
          '龈下清创',
          '牙周刮治器',
          '龈下牙石和菌斑',
          '本例检查发现龈下沉积，另行清洁受累根面。剖面中深褐色沉积物逐渐减少。',
          '按住光点，查看龈缘下方深色沉积物的变化。',
          4350,
        ),
        step(
          'buff',
          '选择性抛光',
          '低速手机 · 橡皮杯',
          '牙科抛光膏',
          '按需去除残余外源性色斑并抛光。此时牙龈红肿尚未消退。',
          '按住光点，跟随抛光杯观察牙面光泽。',
          4050,
        ),
      ),
      ...chapter(
        '复评与维护',
        check(
          'home',
          '术后护理',
          '敏感与清洁情况',
          '个体化口腔卫生建议',
          '结合治疗范围说明可能出现的短期敏感和护理要点，确认居家清洁与复诊计划。',
          '观察清洁后的牙面，确认已经讨论护理与复诊安排。',
        ),
        check(
          'review',
          '牙周复评',
          '探诊与出血记录',
          '炎症变化与残余牙周袋',
          '时间快进至复诊，示意牙龈红肿逐渐减轻的一种情况。医生重新探诊，判断是否需要进一步治疗。',
          '对照红肿范围，确认已安排复评。牙龈变化需要时间。',
        ),
        check(
          'maintenance',
          '牙周支持治疗',
          '牙龈与根面',
          '个体化维护计划',
          '结合复评结果和风险制定维护计划，定期复查清洁情况与牙周状态，必要时再次治疗。',
          '查看复评后的牙龈，确认已制定后续维护计划。',
        ),
      ),
    ],
  },
  extraction,
  implant,
]

const simplified = originalCourses(treatments)
export const plansFor = (edition) => (edition === 'simple' ? simplified : treatments)
const lookup = (plans) =>
  plans.map((plan) => plan && Object.fromEntries(plan.tasks.map(({ tool }, i) => [tool, i])))
const phases = lookup(treatments)
const simplePhases = lookup(simplified)
export function phaseOf(index, tool, edition = 'full') {
  const phase = (edition === 'simple' ? simplePhases : phases)[index]?.[tool]
  if (!Number.isInteger(phase)) throw new Error('Unknown treatment step: ' + tool)
  return phase
}
export function targetCount(task, channels) {
  return task?.kind === 'zones' ? 3 : task?.kind === 'canals' ? channels : task ? 1 : 0
}
// Keep full-course attempts compatible with existing version 4 files.
export function attemptAt(index, phase, values, edition) {
  return edition === 'simple' ? { index, phase, values, edition } : { index, phase, values }
}
export function newAttempt(index, channels, phase = 0, edition = 'full') {
  const task = plansFor(edition)[index].tasks[phase]
  return attemptAt(index, phase, new Array(targetCount(task, channels)).fill(0), edition)
}
export function progress(attempt) {
  const { index, phase, values } = attempt
  const fraction = values.reduce((sum, x) => sum + x, 0) / (values.length || 1)
  return (phase + fraction) / plansFor(attempt.edition)[index].tasks.length
}
export function advance(attempt, slot, amount, channels) {
  if (!Number.isFinite(amount) || amount <= 0 || attempt.values[slot] === undefined) return attempt
  const values = attempt.values.slice()
  values[slot] = Math.min(1, values[slot] + amount)
  if (values.every((x) => x >= 1))
    return newAttempt(attempt.index, channels, attempt.phase + 1, attempt.edition)
  return { ...attempt, values }
}

export function treatmentEffect(index, phase, values = [], channels = 4, edition = 'full') {
  const simple = edition === 'simple'
  const at = (tool, i = 0) => {
    const n = phaseOf(index, tool, edition)
    return n < phase ? 1 : n > phase ? 0 : values[i] || 0
  }
  const group = (tool, count) => Array.from({ length: count }, (_, i) => at(tool, i))
  if (index === 0) {
    const cuts = group('bur', 3)
    return {
      centered: true,
      access: cuts.some((n) => n > 0) ? 1 : 0,
      cuts,
      decay: cuts.every((n) => n >= 1) ? 0 : 0.67,
      spray: at('spray'),
      bond: at('brush'),
      air: simple ? 0 : at('air'),
      primer: at('prime'),
      resin: simple ? at('inject') : firstLayer * at('base') + (1 - firstLayer) * at('inject'),
      baseCure: at(simple ? 'lamp' : 'baseLight'),
      cure: at('lamp'),
      polish: at('polish'),
    }
  }
  if (index === 1 || index === 3) {
    const combined = index === 1 && simple
    const cement = combined ? 0 : at('cement')
    const lift = Math.sin(Math.PI * Math.min(1, cement / 0.74)) ** 2
    const temporary = simple ? 0 : at('temporary') * (1 - at('remove'))
    const restoration = {
      reduction: at('prepare'),
      crown: combined ? at('crown') : temporary + at('trial') * (1 - lift),
      temporary,
      trial: combined ? 0 : at('trial') * (1 - cement),
      cement,
    }
    if (index === 3) return { ...restoration, core: at('core'), fracture: at('core') < 1 ? 2 : 0 }
    const paths = (tool) => group(tool, 4).map((v, i) => (i < channels ? v : 0))
    return {
      ...restoration,
      centered: true,
      access: at('bur') > 0 ? 2 : 0,
      cuts: [at('bur'), 0, 0],
      decay: at('bur') < 1 ? 1 : 0,
      flare: 1,
      endo: 1,
      chamber: at('spoon'),
      clean: paths('file'),
      rinse: paths('wash'),
      dry: paths('dry'),
      fill: paths('cone'),
      resin: at('inject'),
      cure: at('inject'),
      polish: at('inject'),
    }
  }
  if (index === 4)
    return {
      gum: 2 - at('review'),
      calculus: 1 - at('scaler'),
      subgingival: simple ? 0 : 1 - at('debride'),
      buff: at('buff'),
    }
  if (index === 5)
    return {
      oral: 'extraction',
      release: simple ? 0 : at('release'),
      loosen: at('loosen'),
      extract: at('extract'),
      clot: at('gauze'),
      healing: at('healSocket'),
    }
  if (index === 6)
    return {
      oral: 'implant',
      expose: at('expose'),
      socket: at('osteotomy'),
      fixture: at('fixture'),
      cap: at('healingCap'),
      integrated: at('integrate'),
      uncap: at('uncap'),
      abutment: at('abutment'),
      ceramic: at('ceramic'),
    }
  return { manual: 1 }
}
