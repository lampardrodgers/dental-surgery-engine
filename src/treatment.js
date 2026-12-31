// Each row describes one user action. A playback stage is the state after an
// action; interactive practice can stop anywhere inside it. Times are UI only.
export const treatments = [
  {
    name: '龋齿修复',
    first: ['查看龋损', '深色为龋损，橙色为周围受累区。查看外观和剖面，比较入口与内部范围。'],
    tasks: [
      [
        'bur',
        '去除龋损',
        '病变组织被移除，保留髓腔上方的牙本质。',
        '沿三个光点移动或分别按住，观察龋坏组织逐区消失。',
        930,
        'zones',
      ],
      [
        'brush',
        '粘接处理',
        '蓝绿色薄层示意修复材料与牙体之间的粘接界面。',
        '按住光点，用小刷子覆盖窝洞内壁。',
        1230,
      ],
      [
        'inject',
        '树脂充填',
        '蓝色为树脂示意，材料逐渐占据缺损。',
        '按住光点，观察树脂从洞底向外填充。',
        1660,
      ],
      [
        'lamp',
        '光固化',
        '浅蓝色逐渐变成牙色，示意所选树脂的固化。',
        '按住光点开启蓝光，留意充填材料的颜色变化。',
        1430,
      ],
      [
        'polish',
        '修形抛光',
        '修复体与原有牙冠轮廓衔接。解剖视图中保留淡蓝色边界。',
        '按住光点，抛光修复体表面。',
        1300,
      ],
    ],
  },
  {
    name: '根管治疗',
    first: ['查看髓腔', '示例从深龋累及牙髓开始，红色突出显示受累牙髓。'],
    tasks: [
      [
        'bur',
        '打开髓室',
        '从牙冠至髓室建立通道，打开的空间可从外观或剖面查看。',
        '按住牙冠光点，观察通向髓室的开口逐渐形成。',
        1670,
      ],
      [
        'spoon',
        '清理髓室',
        '冠髓已移除，根管内仍能看到根髓。',
        '按住髓室光点，观察冠髓和根髓的区别。',
        1260,
      ],
      [
        'file',
        '根管清理成形',
        '根管内的牙髓组织被移除，显示经过清理和成形的空间。',
        '逐个按住根管光点，器械会沿模型里的弯曲路径前进。',
        1640,
        'canals',
      ],
      [
        'wash',
        '冲洗清洁',
        '蓝色表示冲洗液流经的范围。临床清洁和成形常交替进行。',
        '逐个按住光点，蓝色示意冲洗液到达的范围。',
        1050,
        'canals',
      ],
      [
        'cone',
        '根管充填',
        '橙色为牙胶等根管充填材料，髓室上部仍待封闭。',
        '按住各根管光点，观察橙色充填材料。',
        1390,
        'canals',
      ],
      [
        'inject',
        '封闭开口',
        '髓室和牙冠开口封闭，橙色根管充填保留。',
        '按住光点，让浅色修复材料填入髓室及开口。',
        1380,
      ],
      [
        'crown',
        '牙冠修复',
        '本例采用覆盖牙冠的修复方式。浅蓝轮廓用于区分修复体与原牙体。',
        '按住光点，观察示意修复冠就位。',
        1320,
      ],
    ],
  },
].map((plan) => ({
  ...plan,
  tasks: plan.tasks.map(([tool, title, result, hint, ms, kind = 'single']) => ({
    tool,
    title,
    result,
    hint,
    ms,
    kind,
  })),
}))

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
  const group = (n, size) => Array.from({ length: size }, (_, i) => at(n, i))
  if (index === 0) {
    const cuts = group(0, 3)
    return {
      centered: true,
      access: cuts.some((n) => n > 0) ? 1 : 0,
      cuts,
      decay: cuts.every((n) => n >= 1) ? 0 : 0.67,
      bond: at(1),
      resin: at(2),
      cure: at(3),
      polish: at(4),
    }
  }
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
    fill: paths(4),
    resin: at(5),
    cure: at(5),
    polish: at(5),
    crown: at(6),
    reduction: phase === 6 && at(6) > 0 ? 1 : 0,
  }
}

// Kinematic preview uses the exact same state and instrument as practice.
// A completed zone remains complete while the tool moves to the next one.
export function demoFrame(index, phase, channels, elapsed) {
  const task = treatments[index].tasks[phase]
  const n = targetCount(task, channels)
  const duration = task.ms * 0.89
  const t = Math.min(n, Math.max(0, elapsed / duration))
  const slot = Math.min(n - 1, Math.floor(t))
  const values = Array.from({ length: n }, (_, i) => Math.min(1, Math.max(0, t - i)))
  const attempt = { index, phase, values }
  const action = { task, index, slot, value: values[slot], down: true, automatic: true }
  return { attempt, action, done: t >= n, effect: treatmentEffect(index, phase, values, channels) }
}
