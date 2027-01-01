// The original short demonstrations share tools with the expanded lessons.
// Keep their own narration, chapter boundaries and single-pass actions.
// Explicit tool IDs keep this order stable as the full courses evolve.
export function originalCourses(full) {
  function shortCourse(index, first, entries) {
    const lesson = full[index]
    const byTool = new Map(lesson.tasks.map((task) => [task.tool, task]))
    const tasks = entries.map(([tool, original]) => {
      const shared = byTool.get(tool)
      if (!shared && tool !== 'crown') throw Error('Missing shared treatment step: ' + tool)
      return { ...shared, tool, ...original }
    })
    return { name: lesson.name, first, tasks }
  }
  return [
    shortCourse(
      0,
      ['查看龋损', '对照深色龋损与下方红色牙髓。播放后，车针将从龋损的一侧逐区移动。'],
      [
        [
          'bur',
          {
            group: '窝洞处理',
            result: '车针分区去除龋坏组织。观察深色区域缩小，髓腔上方仍保留一层牙本质。',
          },
        ],
        [
          'spray',
          {
            group: '窝洞处理',
            result: '水流带走窝洞内的碎屑，吸唾器带走积液。蓝色水迹用于显示流向。',
          },
        ],
        [
          'brush',
          {
            group: '粘接处理',
            result: '微刷把粘接剂涂到窝洞内壁。蓝绿色薄层表示树脂与牙体之间的粘接界面。',
          },
        ],
        [
          'prime',
          {
            group: '粘接处理',
            result: '光照使本例的粘接层固化。看洞壁上的蓝绿色薄层变浅，中央仍是空的。',
          },
        ],
        [
          'inject',
          {
            group: '充填与修整',
            title: '树脂充填',
            result: '复合树脂逐渐占据窝洞。蓝色用于显示充填范围，留意洞底和侧壁。',
            hint: '按住光点，观察树脂从洞底向牙面填充。',
            singleFill: true,
          },
        ],
        [
          'lamp',
          {
            group: '充填与修整',
            title: '固化树脂',
            material: '光固化复合树脂',
            result: '光照使树脂硬化。示意色从蓝色过渡到牙色，方便辨认完成范围。',
            hint: '按住光点，观察充填材料的示意色变化。',
          },
        ],
        [
          'polish',
          {
            group: '充填与修整',
            result: '抛光杯抚平修复体表面。切到解剖视图，淡蓝线标出树脂与牙体的边界。',
          },
        ],
      ],
    ),
    shortCourse(
      1,
      ['查看髓腔', '深龋下方是受累的红色牙髓。接下来观察从髓室进入根管的路径。'],
      [
        [
          'bur',
          { group: '建立通路', result: '从牙冠建立通向髓室的开口。看车针下方的硬组织逐渐减少。' },
        ],
        [
          'spoon',
          {
            group: '建立通路',
            result: '清除髓室里的受累牙髓，露出根管口。各条根管中仍能看见红色根髓。',
          },
        ],
        [
          'file',
          {
            group: '清理与充填',
            result: '根管锉沿弯曲的通道移动，清除组织并修整管壁。浅蓝轮廓表示清理后的空间。',
          },
        ],
        [
          'wash',
          {
            group: '清理与充填',
            result:
              '冲洗液帮助清除有机残留和碎屑。蓝色流线显示液体走向，清理与冲洗在临床上常交替进行。',
          },
        ],
        [
          'dry',
          {
            group: '清理与充填',
            result: '纸尖吸收根管内的残余液体。看蓝色区域退去，留下清理后的通道。',
          },
        ],
        [
          'cone',
          {
            group: '清理与充填',
            result: '牙胶尖与封闭剂共同填充根管空间。橙色表示充填范围，髓室上方仍留有开口。',
          },
        ],
        [
          'inject',
          {
            group: '冠部修复',
            title: '封闭开口',
            result: '封闭髓室和牙冠开口，重建冠部核心。浅色树脂下方保留橙色根管充填。',
          },
        ],
        [
          'prepare',
          { group: '冠部修复', result: '车针修整牙冠外层，给修复冠留出空间。看颈部边缘逐渐显露。' },
        ],
        [
          'crown',
          {
            group: '冠部修复',
            title: '戴入修复冠',
            device: '全瓷冠 · 就位示意',
            material: '氧化锆全瓷冠、粘固剂',
            result: '全瓷冠包覆预备后的牙体。本例用浅蓝线标出修复冠与牙体的交界。',
            hint: '按住光点，看蓝色示意冠落下并恢复牙色。',
            ms: 1950,
            kind: 'single',
          },
        ],
      ],
    ),
    null,
    shortCourse(
      3,
      ['牙冠缺损', '本例修复一处牙冠折损。先重建缺失的部分，再为全瓷冠留出空间。'],
      [
        [
          'core',
          { group: '重建与预备', result: '浅色树脂逐渐补回折断的部分，为后续修复冠提供支撑。' },
        ],
        [
          'prepare',
          {
            group: '重建与预备',
            result: '车针修整牙冠外层，给修复冠留出空间。看颈部边缘逐渐显露。',
          },
        ],
        [
          'trial',
          {
            group: '试戴与粘固',
            result: '观察蓝色示意冠如何套在预备后的牙冠上，沿下缘查看修复体覆盖的范围。',
          },
        ],
        [
          'cement',
          {
            group: '试戴与粘固',
            device: '氧化锆全瓷冠',
            result:
              '试戴冠抬起后重新就位。粘固剂将修复冠固定在牙体上，剖面中的青绿色细线标出粘固界面。',
          },
        ],
      ],
    ),
    shortCourse(
      4,
      ['查看牙石', '牙龈边缘的黄褐色沉积物表示牙石。注意比较清洁前后的牙颈部和牙龈颜色。'],
      [
        [
          'scaler',
          {
            group: '清洁与抛光',
            title: '清除牙石',
            result: '振动的工作尖沿牙颈部移动，牙石逐渐脱落。喷出的水流冷却工作尖并带走碎屑。',
          },
        ],
        [
          'buff',
          {
            group: '清洁与抛光',
            title: '牙面抛光',
            result: '橡皮杯沿牙面移动，清除残余软垢并抛光。牙龈的红肿暂时仍在。',
          },
        ],
        [
          'review',
          {
            group: '后续观察',
            title: '后续观察',
            device: '复查牙龈',
            material: '无新增材料',
            result:
              '时间快进，示意后续护理中牙龈红肿逐渐减轻的一种情况。变化不会在洁治后立刻发生。',
            ms: 2450,
            hint: '观察牙龈颜色的变化，确认已了解这是后续复查的示意。',
          },
        ],
      ],
    ),
    shortCourse(
      5,
      [
        '观察牙根',
        '假设已完成检查、知情同意与麻醉。观察这颗已萌出的牙怎样离开牙槽窝，再看看创面如何愈合。',
      ],
      [
        ['loosen', {}],
        ['extract', {}],
        ['rinseSocket', { result: '核对牙根和窝壁后，医生按需清洁拔牙窝。蓝色水流表示冲洗范围。' }],
        ['gauze', {}],
        ['healSocket', {}],
      ],
    ),
    shortCourse(
      6,
      ['观察缺牙区', '从已愈合的缺牙区开始。假设已完成评估、规划与麻醉，本例无需植骨。'],
      [
        ['expose', {}],
        ['osteotomy', {}],
        ['fixture', {}],
        [
          'healingCap',
          { result: '本例连接愈合基台，牙龈在它周围闭合。圆顶露在牙龈上方，最终牙冠还未安装。' },
        ],
        ['integrate', {}],
        ['uncap', {}],
        ['abutment', {}],
        [
          'ceramic',
          { result: '取模、制作并试戴后固定牙冠，检查咬合。日后仍需清洁维护与定期复诊。' },
        ],
      ],
    ),
  ]
}
