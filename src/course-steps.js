export const step = (tool, title, device, material, result, hint, ms = 1550, kind = 'single') => ({
  tool,
  title,
  device,
  material,
  result,
  hint,
  ms,
  kind,
})
export const check = (tool, title, focus, detail, result, hint) =>
  step(tool, title, focus, detail, result, hint, 1750, 'observe')
export const chapter = (group, ...tasks) => tasks.map((task) => ({ ...task, group }))

export const comfort = check(
  'comfort',
  '确认麻醉与舒适度',
  '病史与疼痛评估',
  '按需局部麻醉',
  '医生结合病史与治疗范围选择麻醉方案，确认患者舒适后再继续。本图不演示注射。',
  '确认本例已完成疼痛评估，并与患者约定暂停信号。',
)

export const bite = step(
  'bite',
  '检查与调整咬合',
  '咬合纸夹',
  '咬合纸',
  '咬合纸帮助定位过早接触。医生会结合患者感受调整、抛光并复核。单牙视图仅示意记录位置。',
  '按住光点，看咬合纸移到牙尖或切缘，留意接触区域。',
  1740,
)
