// Timeline data is separate from the renderer. The shader understands geometric
// effects, not the order in which a presenter chooses to display them.
export const lessons = {
  disease: [
    {
      name: '窝沟龋',
      stages: [
        ['健康牙冠', '沿着咬合面的沟窝观察牙釉质和下方的牙本质。', {}],
        ['釉质脱矿', '沟窝周围出现白垩色区域，表示早期矿物质流失。', { decay: 0.2 }],
        ['釉质龋', '牙冠表面出现局部缺损，深色显示病变区域。', { decay: 0.35 }],
        ['牙本质龋', '病变越过釉牙本质界，向牙本质内扩展。', { decay: 0.67 }],
        ['深部龋损', '病变接近髓室。病变颜色和进展速度均为示意。', { decay: 0.97 }],
      ],
    },
    {
      name: '牙尖折裂',
      stages: [
        ['完整牙尖', '从咬合面和侧方查看右侧牙尖。', {}],
        ['裂纹', '蓝灰线突出显示裂纹路径。', { fracture: 1 }],
        ['牙尖缺损', '部分牙尖脱落，可见缺损下方的牙本质。', { fracture: 2 }],
      ],
    },
    {
      name: '牙髓炎',
      stages: [
        ['正常牙髓', '观察髓室和根管内的血管神经。', {}],
        ['局部炎症示意', '髓室顶部的红色表示局部炎症范围。', { decay: 0.91, flare: 0.32 }],
        ['炎症范围扩大', '红色向根髓延伸。颜色不代表诊断分级。', { decay: 1, flare: 1 }],
      ],
    },
  ],
  procedure: [
    {
      name: '龋齿修复',
      stages: [
        ['查看病损', '深色标示牙冠窝沟附近的龋损。', { decay: 0.67 }],
        ['去除病损', '移除模型中的病变组织，观察保留的牙体。', { access: 1 }],
        ['填入修复材料', '浅蓝色突出显示填充区域。', { access: 1, resin: 1 }],
        ['修复后', '切换外观或剖切，比较修复后的外形与充填边界。', { access: 1, resin: 2 }],
      ],
    },
    {
      name: '根管治疗',
      stages: [
        ['观察髓腔', '牙髓和牙体病损以对比色显示。', { decay: 1, flare: 1 }],
        ['打开髓室', '显示从牙冠通向髓室的开口。', { access: 2, flare: 1 }],
        ['清理髓腔', '隐藏牙髓、血管和神经，展示清理后的空间。', { access: 2, endo: 1 }],
        ['根管充填', '橙色表示根管内的充填材料。', { access: 2, endo: 2 }],
        ['牙冠修复', '用浅色材料封闭牙冠开口。', { access: 2, endo: 3, resin: 2 }],
      ],
    },
    {
      name: '自由去除',
      manual: true,
      stages: [
        ['自由去除', '点击牙体可做球形去除。拖动仍可旋转，切换视图可检查内部。', { manual: 1 }],
      ],
    },
  ],
}
export function effectAt(module, caseIndex, step) {
  return lessons[module]?.[caseIndex]?.stages[step]?.[2] ?? {}
}
