import { treatments, treatmentEffect } from './treatment.js'
// Indices are stable across saved demonstrations. The same progression can
// be viewed on different teeth; the entry site comes from the loaded volume.
export const lessons = {
  disease: [
    {
      name: '窝沟龋',
      front: '舌面龋',
      stages: [
        ['健康牙冠', '观察完整的牙釉质，以及它包裹的黄色牙本质。', {}],
        ['早期脱矿', '表面呈白垩色，牙体轮廓仍然完整。早期损害有机会再矿化。', { decay: 0.2 }],
        ['釉质龋', '局部出现小的表面缺损。切到剖面可以观察病变深度。', { decay: 0.36 }],
        ['牙本质龋', '龋损越过釉牙本质界，在牙本质内向周围扩展。', { decay: 0.67 }],
        ['深部龋损', '病损更靠近髓室，牙髓上方剩余的牙本质变薄。', { decay: 0.97 }],
      ],
    },
    {
      name: '牙尖折裂',
      front: '切缘折裂',
      stages: [
        ['完整牙冠', '观察右侧牙冠轮廓。', {}],
        ['裂纹', '深色细线表示一条裂纹，尚未显示牙体碎片脱落。', { fracture: 1 }],
        ['局部折断', '部分牙体脱落，可见缺损处暴露的牙本质。', { fracture: 2 }],
      ],
    },
    {
      name: '牙髓炎',
      stages: [
        ['健康牙髓', '从髓角到根管观察牙髓和血管神经。', {}],
        ['局部炎症', '深红色标出邻近龋损的冠髓区域。', { decay: 0.91, flare: 0.29 }],
        [
          '炎症范围扩大',
          '红色向根髓延伸。这是可能的病程，颜色不代表临床分级。',
          { decay: 1, flare: 0.96 },
        ],
      ],
    },
    {
      name: '邻面龋',
      site: 1,
      stages: [
        ['接触区', '邻面是与相邻牙齿相对的表面。旋转到侧方观察。', {}],
        ['邻面脱矿', '白色区域位于牙冠侧面，正面不一定能直接看到。', { decay: 0.22 }],
        ['表面缺损', '釉质局部失去连续性，外部入口较小。', { decay: 0.41 }],
        ['向内扩展', '病变在牙本质内扩大。切回外观可对比入口与内部的大小。', { decay: 0.7 }],
        ['接近髓腔', '深色病损从牙冠侧面延伸向髓腔。', { decay: 0.98 }],
      ],
    },
    {
      name: '根面龋',
      site: 2,
      stages: [
        ['暴露的牙根', '示例假设牙龈退缩，颈部下方的根面暴露。', {}],
        ['根面变色', '黄褐色区域表示早期根面病损。牙根表面由牙骨质覆盖。', { decay: 0.23 }],
        ['浅表缺损', '表面出现较宽、较浅的缺损。', { decay: 0.54 }],
        ['累及牙本质', '龋损从暴露根面向根管方向扩展。', { decay: 0.84 }],
      ],
    },
    {
      name: '牙体磨损',
      stages: [
        ['原始形态', '观察牙冠顶部的起伏和外层釉质。', {}],
        ['局部磨平', '高点出现平坦的磨耗面，原本圆润的轮廓发生变化。', { wear: 0.29 }],
        ['磨耗加重', '釉质变薄，磨耗面逐渐连成片。', { wear: 0.6 }],
        ['牙本质暴露', '牙冠变短，黄色区域表示暴露的牙本质。', { wear: 1 }],
      ],
    },
    {
      name: '根尖周炎',
      stages: [
        ['正常根尖', '顺着根管向下看，根尖周围没有高亮标记。', {}],
        ['牙髓病变', '牙髓病变可能向根尖周围组织发展。', { decay: 1, flare: 1 }],
        [
          '根尖周改变',
          '橙红色标记位于根尖周围，示意炎症所累及的范围。',
          { decay: 1, necrosis: 1, apical: 0.46 },
        ],
        [
          '范围扩大',
          '高亮范围扩大，仅示意一种可能情形，不表示脓肿或囊肿的诊断。',
          { decay: 1, necrosis: 1, apical: 1 },
        ],
      ],
    },
    {
      name: '牙周病',
      stages: [
        ['牙周支持组织', '粉色为牙龈，米色为牙槽骨示意。可用剖切查看支持高度。', { gum: 1 }],
        ['牙龈炎', '牙龈边缘变红、肿胀。此时图中牙槽骨高度仍保持不变。', { gum: 2 }],
        ['牙周炎', '图示部分支持组织丧失，牙槽骨高度下降。', { gum: 3 }],
        ['根面暴露', '骨支持进一步减少，示例同时显示退缩的牙龈和暴露根面。', { gum: 4 }],
      ],
    },
  ],
  procedure: [
    ...treatments.map((plan) => ({
      name: plan.name,
      stages: [plan.first, ...plan.tasks.map((task) => [task.title, task.result])],
    })),
    {
      name: '自由去除',
      manual: true,
      stages: [
        ['自由去除', '点击牙体做球形去除，拖动旋转。可随时切换视图检查内部。', { manual: 1 }],
      ],
    },
    {
      name: '牙冠修复',
      stages: [
        ['牙冠缺损', '本例牙冠有一处较大折损。', { fracture: 2 }],
        ['牙体预备', '浅色牙体外层减少，为修复体留出空间。', { reduction: 1 }],
        ['修复体试戴', '蓝色示意修复冠的覆盖范围。', { crown: 1, trial: 1 }],
        ['修复完成', '示例采用牙色全冠，剖开后可见修复体边界。', { crown: 1 }],
      ],
    },
    {
      name: '牙周洁治',
      stages: [
        ['牙龈边缘', '牙颈处的黄色沉积物示意牙石，边缘牙龈发红。', { gum: 2, calculus: 1 }],
        ['清除沉积物', '对比清除部分沉积物后的根面与牙颈。', { gum: 2, calculus: 0.51 }],
        ['清洁后', '牙石去除后，牙龈仍可能发红。', { gum: 2 }],
        ['后续观察', '示意一段时间后牙龈炎症减轻的情况。', { gum: 1 }],
      ],
    },
  ],
}
export function effectAt(module, index, n, channels = 4) {
  if (module === 'procedure' && index < 2) return treatmentEffect(index, n, [], channels)
  const lesson = lessons[module]?.[index]
  return {
    centered: module === 'disease' ? [0, 2, 3, 6].includes(index) : index !== 2,
    site: lesson?.site || 0,
    ...lesson?.stages[n]?.[2],
  }
}
