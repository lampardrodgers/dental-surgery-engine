# 牙齿实验室 · Dental Surgery Engine

基于 Three.js 的彩色恒牙、病变与手术演示工作台。可以转动牙齿、逐层拆解，亲手完成龋齿修复、根管治疗、牙冠修复、牙周洁治、拔牙和种植牙六套示例。16 种原创牙型左右配对，覆盖 32 个恒牙牙位和智齿。另附一个用公开显微 CT 样例重建的三根磨牙标本，可对照观察。

当前分支 `main` 提供 Three.js 网页版。iPhone 和 iPad 用户可前往 [iOS 分支](https://github.com/lampardrodgers/dental-surgery-engine/tree/ios) 下载 App 工程和模拟器版本。

![三维牙齿实验室](docs/studio.png)

## 直接使用

[下载离线工作台](https://github.com/lampardrodgers/dental-surgery-engine/releases/latest/download/Dental-Studio.zip) · [下载手机与桌面网页包](https://github.com/lampardrodgers/dental-surgery-engine/releases/latest/download/Dental-Web.zip) · [下载 32 颗分层模型](https://github.com/lampardrodgers/dental-surgery-engine/releases/latest/download/Dental-Models.zip) · [观看实操录像](https://github.com/lampardrodgers/dental-surgery-engine/releases/latest/download/Dental-Studio-demo.mp4)

解压 **Dental-Studio.zip**，双击 **Dental-Studio.html**。保留旁边的 models 文件夹以便导出 GLB。工作台使用 WebGL 2 和浏览器原生解压功能，推荐在近期版本的 Edge 中使用。打开后无需联网。

[下载新旧画面对照](https://github.com/lampardrodgers/dental-surgery-engine/releases/download/V0.18.1/Dental-Studio-Review.html) 后可离线切换龋损阶段，比较牙弓、牙冠、髓室和神经分支。

配套录像由 V0.20.1 的离线工作台录制，包含 23 个章节和 112 条可选中文字幕。也可按病例下载单独的演示与练习录像。

[龋齿修复](https://github.com/lampardrodgers/dental-surgery-engine/releases/latest/download/Dental-Caries.mp4) · [根管治疗](https://github.com/lampardrodgers/dental-surgery-engine/releases/latest/download/Dental-Root-Canal.mp4) · [牙冠修复](https://github.com/lampardrodgers/dental-surgery-engine/releases/latest/download/Dental-Crown.mp4) · [牙周洁治](https://github.com/lampardrodgers/dental-surgery-engine/releases/latest/download/Dental-Scaling.mp4) · [拔牙](https://github.com/lampardrodgers/dental-surgery-engine/releases/latest/download/Dental-Extraction.mp4) · [种植牙](https://github.com/lampardrodgers/dental-surgery-engine/releases/latest/download/Dental-Implant.mp4)

| 模式 | 可操作内容 |
| --- | --- |
| 三维诊所 | 拖动环视、滚轮或双指缩放、检查灯开关、恢复视角、切换白底和诊所背景 |
| 选择牙位 | 点左上角牙名，在可旋转的牙位图或可搜索的列表中选牙。再次打开时沿用上次的方式 |
| 结构探索 | 切换笑脸、指向组织双向高亮、显隐七个图层、单独查看、透明叠加、三轴剖切、分层拆解 |
| 病变演示 | 窝沟龋或舌面龋、邻面龋、根面龋、折裂、牙髓炎、牙体磨损、根尖周炎、牙周病 |
| 手术演示 | 龋齿修复、根管治疗、牙冠修复、牙周洁治、拔牙、种植牙，简化版共 36 步，完整版共 88 步。两版均支持演示和练习，另有自由去除 |
| 导出模型 | 下载预制 GLB，或用 JSON 保存和恢复当前演示 |

### 在手机浏览器中操作

把 **Dental-Web.zip** 解压到静态网站目录，保留 `index.html`、`assets/`、`models/`、`logo.svg` 和 `dental-studio.png` 的相对位置。手机用浏览器打开网站地址即可。网页按当前牙位加载，首次打开 37 号牙只需下载约 2.8 MB 的模型数据。教学操作在浏览器本地完成，模型导出时才会下载完整 GLB。

- 竖屏时在顶部选牙或切换模式。单指转动，双指捏合缩放或平移。点一下组织即可固定高亮，再点一次或轻点空白取消。图层面板展开时，说明和透明度滑杆会在原位切换。
- 从底部上滑或点「展开查看」打开组织图层。病变和手术模式下点「步骤」，可选病例、跳转步骤，或与健康牙和术前状态对比。
- 时间轴可以来回拖动。点准星按钮恢复自动跟随。根管练习中按住编号操作，松手暂停。横屏时控制区移到侧面，保留演示位置。
- 右上角「…」可进入诊所、查看说明、截图或导出。图中比例和颜色经过简化，仅供教学。

<p>
  <img src="docs/mobile-home.png" width="29%" alt="手机竖屏的牙齿外观">
  <img src="docs/mobile-layers.png" width="29%" alt="牙髓高亮和组织面板">
  <img src="docs/mobile.png" width="29%" alt="冲洗根管时的器械、用液和实时标注">
</p>

![横屏根管治疗时间轴](docs/mobile-wide.png)

### 用牙位图或列表选牙

点左上角的牙名，第一次会打开「牙位图」。点击牙齿或编号预览，点「查看这颗牙」确认，双击三维牙齿也可直接打开。可调整开合、切换上下颌、隐藏编号与牙龈。正视图左边是患者右侧。

点顶部「列表」切换为按象限排列的牙位。搜索框可以跨象限查找牙号、名称或「智齿」，点一行直接切换。下次打开时浏览器会沿用上次的方式。若本地网页无法保存偏好，本次打开期间仍会记住选择。

演示中打开选牙会暂停。通过「用于演示」或列表换牙可保留当前步骤。关闭选牙不会更换牙齿。「看解剖」及列表里的显微 CT 标本会切换到结构探索。

![三维全口选牙](docs/arches.png)

![按象限列出牙位，可按编号、名称和智齿搜索](docs/tooth-list.png)

拖动旋转，滚轮缩放，右键或 Shift 拖动平移。触屏支持双指缩放和平移。左侧可选图层调整透明度、独显或隐藏。解剖视图按根管弯曲开窗，刻意保留牙髓。剖切视图沿正、侧、横三个平面逐层查看。透视通过透明叠加展示内部结构，和临床 X 光影像的成像方式不同。拆解将硬组织与牙髓分开，血管、神经跟随牙髓。

![牙齿实验室的解剖工作台](docs/anatomy.png)

**从模型找组织**。把鼠标移到剖开的牙齿上，图中轮廓、文字标注、左侧整行和组织说明会一起高亮。单击或轻触可以固定选择。

![鼠标指向牙本质时的联动说明](docs/hover.png)

**从组织找位置**。指向左侧图层或图上的文字，查看它在三维模型中的范围。当前组织用暖金色细边和柔和的亮面标出，周围组织保持原有颜色与亮度。外观模式下从图层点选牙髓、血管或神经，可在完整牙体上查看它的位置。

点选后可调节对应组织的透明度。再点同一组织、点模型旁的空白处或按 Esc，模型、标注和左栏会一起取消高亮，透明度调节栏也会收起。已调好的透明度会保留。要恢复各层的默认透明度，点「全部显示」。

![从左栏选中神经](docs/highlight.png)

如果只需要模型，可下载同一版本的 **Dental-Models.zip**。其中 11.glb 到 48.glb 按 FDI 编号存放 32 颗单牙，每颗独立分层。arches.glb 为排好位置的轻量全口外形，含上下颌分组、可单独选择的 FDI 节点和两块牙龈。导入 Blender 后用材质预览查看颜色，隐藏 Smile_ 开头的节点可关闭表情。

点顶部「诊所」即可环视房间，选择「回到牙齿」或按 Esc 退出。

![三维诊所](docs/clinic.png)

### 观察连续病变

选一颗恒牙进入「病变演示」，模型从初始状态连续变化。以 37 号牙的窝沟龋为例，可拖动时间轴，观察白斑如何变成缺损、进入黄色牙本质并靠近红色牙髓。白斑周围的受损范围会保留，中央逐渐出现开口。转到「外观」看入口，再回到「解剖」看深度。前牙的首个示例为舌面龋。

- 拖动时间轴可停在任意中间位置，点下方的名称可直接跳到一个节点。左右方向键微调聚焦的进度条，按住 Shift 加大步长。空格控制播放与暂停。系统开启减少动态效果时，病变等待手动播放。
- 选择 0.5、1、1.5 或 2 倍速。时间只表示演示进度。点击「对比健康牙」保留视角，再点一次返回当前画面。
- 指向病变、修复体或器械可查看说明。点右侧标注按钮后，也可用文字反查它在模型上的位置。

牙齿上方显示当前阶段，橙色圆环和引线指向当前病变。以牙周病为例，标记会从红肿的牙龈移向骨边缘，再指向退缩后露出的根面。旋转牙齿时标记跟随对应的三维位置。

桌面上的实时说明卡靠近牙齿右缘。把牙齿移到屏幕右边时，如果左侧空间更充足，卡片会自动换边。手机竖屏的说明卡位于牙齿下方。点右侧对话框按钮可收起或恢复说明卡，上方状态仍然可见。标签按钮单独切换组织与材料名称。三个模式的底部视图菜单位置相同。

![连续变化的龋损与对应说明](docs/decay.png)

![牙周病的根面暴露标注](docs/periodontitis.png)

### 跟随器械看治疗过程

桌面在「手术演示」标题旁选择简化版或完整版。手机点时间轴旁的版本名称，练习时点右上方的版本菜单。默认使用完整版，浏览器允许本地存储时会记住选择。

进入「手术演示」选择示例，点击「播放」。点「目录」可按章节跳到步骤开头，横滑数字栏可以选择已完成该步骤的画面。手机竖屏先展开「步骤」。青绿色引线跟随当前操作点，冲洗时定位圈跟随液体前缘。器械换管时，原有根管的虚线渐隐，下一条通路随器械进入逐渐显现。实时说明列出动作、器械、材料或处理对象。逐管操作时，卡片会标出当前根管的名称和序号，虚线指示路径。器械靠近牙体、接触、移动和收回时，可以暂停、倒放到上一步或拖动进度条。手动旋转、平移或缩放会关闭自动取景，点「跟随」重新开启。剖切和拆解时隐藏器械，方便单独检查组织。

演示中切换会暂停在相应操作。例如，根管冲洗从完整版第 10 步切到简化版第 4 步，正在冲洗的根管和进度会保留。没有直接对应的步骤会回到上一个共同结果，直接切回可恢复原位置。练习中切换时，两版在本次使用期间各自保留进度和撤销记录。存档只记录当前版本的进度。

| 演示 | 简化版 | 完整版 | 完整版的主要流程 |
| --- | ---: | ---: | --- |
| 龋齿修复 | 7 步 | 15 步 | 检查和比色、疼痛评估、橡皮障隔离、分区去龋、冲洗、自酸蚀粘接、分层充填和分别固化、修形、咬合检查与复查 |
| 根管治疗 | 9 步 | 26 步 | 诊断与影像、麻醉与隔离、开髓、寻找根管口、测长、滑行通道、成形与冲洗、干燥、试尖、根充与影像复核、冠方封闭、修复和随访 |
| 牙冠修复 | 4 步 | 14 步 | 评估、比色、建核、预备、数字取模与咬合记录、临时保护、制作、取临时冠、试戴、粘固、清理余胶与复查 |
| 牙周洁治 | 3 步 | 9 步 | 牙周探诊、清洁指导、舒适度评估、龈上洁治、本例所需的龈下清创、选择性抛光、护理、复评与维护 |
| 拔牙 | 5 步 | 10 步 | 评估与麻醉确认、分离龈缘、松动和整牙拔除、核对牙根与窝壁、清洁、止血、术后安排和复诊 |
| 种植牙 | 8 步 | 14 步 | 评估与规划、麻醉确认、显露和预备、植入、连接愈合基台、复查与骨结合、更换基台、取模、试戴固定、咬合检查和维护 |

六套示例仅供学习，步数不含起始观察画面。根管治疗示例包含后续全冠修复。实际治疗方案、复诊安排与材料依个体情况而异。[课程依据与示意范围](ATTRIBUTION.md)

**两种冲洗有不同的用途。** 龋齿修复用牙科用水带走窝洞里的碎屑，旁边的吸唾器带走积液。根管治疗示例用次氯酸钠冲洗液帮助清理管内残留。蓝色用于显示流向和范围。器械和液体的运动经过简化，清理与冲洗分开展示以便观察。[教学资料与限制](ATTRIBUTION.md)

![冲洗第二条根管时的器械、用液和流动前沿](docs/irrigation.png)

### 亲手修复一颗牙

在「手术演示」中选择六套示例中的任意一套，点击「动手练习」。也可以在播放中途点「动手练习」，接着完成当前操作。比如第二条根管冲洗到一半时接手，第一条的结果和第二条的部分进度都会保留。建议先用默认 37 号牙熟悉界面，再切换到 14 或 16 号观察根管的差别。

- 检查、影像复核和随访等观察步骤不会生成虚拟操作目标。旋转模型查看要点后，点「确认并继续」。
- 鼠标或手指按住蓝色编号，或按住引线另一端的光点。绿色进度环转满后，换下一个编号。同一步的各区域可按任意顺序完成。键盘可用 Tab 选择编号，按 Enter 分次推进。
- 在空白处拖动可旋转。用剖切或拆解检查内部，点「定位器械」回到操作视角。可以撤销、重练，完成后可对比治疗前后。
- 练习中点「导出模型 → 保存当前演示」得到 JSON。下次从「载入演示」打开，恢复到同一牙位、视角和各操作点的进度。自动演示也可以在两步之间保存，载入后会停在原位置。简化版手术进度使用 dental-studio/5，需要支持双版本的网页或 App。其他文件继续使用 dental-studio/4，仍支持导入前三版存档。关闭页面前请保存。相机按钮只保存画面。

**龋齿修复**的简化版有 7 步，完整版有 15 步。去龋时可在 3 个光点间拖动。蓝绿色薄层表示粘接界面，蓝色区域显示树脂填入的位置，固化后变为牙色。解剖视图的浅蓝线标出修复体边缘。

![牙钻与分区去龋练习](docs/restoration.png)

**根管治疗**的简化版有 9 步，完整版有 26 步。从寻找根管口、测长到试尖和充填时，每条根管各有一个可操作的编号。透视中可沿虚线观察器械走向。浅色轮廓表示清理后的空间，蓝色表示冲洗液。吸潮纸尖进入时，蓝色逐渐退去。橙色表示牙胶尖和根管封闭剂的充填范围。

![沿三条根管独立操作的练习画面](docs/endo.png)

![根管充填与冠部修复后的标注](docs/endo-result.png)

**牙冠修复**的完整版中，杏色表示临时冠，浅蓝色表示试戴冠。粘固后可在解剖视图查看青绿色的粘固界面。

![临时冠保护预备牙](docs/temporary.png)

**牙周洁治**的完整版中，切到解剖视图，龈缘下方的深褐色沉积物可与龈上牙石分开观察。后续复评单独展示牙龈状态的改变。

![龈下沉积物与根面](docs/debridement.png)

**拔牙**以一颗已萌出的牙为例。观察牙冠和牙根一同离开后留下的牙槽窝，继续播放可以看到血凝块形成、牙龈覆盖和骨组织改建。拖动时间轴可对照牙根与窝壁的形状。

![拔牙钳与牙槽窝](docs/extraction.png)

**种植牙**从另一处已愈合的单牙缺失区开始。蓝绿色的愈合基台在复查后取下，再换成金色的修复基台。使用「解剖」观察骨内螺纹，「剖切」查看连接处，或在「拆解」中打开标注逐件辨认。

![种植体进入预备好的牙槽骨](docs/implant.png)

![拆解查看牙冠、修复基台、种植体与牙槽骨](docs/implant-parts.png)

### 自由去除与保存

选择「手术演示 → 自由去除」，单击模型做一次球形去除，连续单击可以加深。开启「连续牙钻」后可沿表面按住拖动，一次撤销可移除整笔。关闭工具后可以转动牙齿。每颗牙单独保留编辑历史，JSON 只保存当前牙位，编辑不会改写原始数据。GLB 下载提供预制模型，病变和练习状态使用 JSON 保存。

所有 32 个原创牙位都支持演示。显微 CT 标本仅用于结构观察。图中配色、步骤和进度只表达形态变化，不模拟力学、感染进程、操作时长或临床器械参数。牙位、形态和病变均为教学示例，不能用于诊断、手术规划或临床训练考核。

## 开发与扩展

使用 Node.js 22.12+ 或 24 和支持 WebGL 2 的浏览器。在仓库根目录运行以下命令，打开终端中显示的本地地址。

```sh
npm ci
npm run dev
```

- `npm test` 检查七层模型、根管连续性、病灶定位、手机体数据、32 个牙位的提示落点和治疗状态、冠壳闭合和存档兼容性。
- `npm run build` 生成静态网页。`npm run offline` 构建离线工作台、静态网页和分层模型包，输出到 dist 目录。
- 本机预览手机布局可先运行 `npm run build`，再在可信局域网运行 `npm run preview:phone`。手机连同一 Wi-Fi，打开终端显示的 Network 地址。预览完成后用 Ctrl+C 停止服务。
- 构建离线版后，`npm run test:offline`、`npm run test:inspect`、`npm run test:practice`、`npm run test:editions`、`npm run test:playback` 和 `npm run test:materials` 使用本机 Edge 断网检查三维场景、牙位选择、缩放平移清晰度、七层联动、病变中间帧、材料拾取、器械提示、进度恢复、播放转练习和不同根管数量的操作。
- `npm run test:picker` 检查两种选牙方式、重新载入后的偏好、禁用存储时的回退、手机横竖屏、取消与演示中换牙。`npm run test:clarity` 在 3 倍手机和 2 倍桌面视窗上逐像素比较播放首帧与暂停画面，并检查后续运动帧的实际绘制尺寸和器械采样数。
- `npm run test:mobile` 在 Edge 触屏模拟环境验证双指缩放和平移、单指旋转、抽屉、选牙、长按、材料提示和横竖屏切换。设置 `TEST_URL` 可以对已部署的静态网页执行同样的测试。
- `npm run test:layout` 在五种桌面尺寸下测量说明卡与牙体边缘的实际距离，对比各模式的底部菜单位置，检查上方状态、平移避让、治疗前后对照和练习按钮。
- `npm run test:surface` 检查拖动中是否出现成排透明像素。`npm run test:regions` 将局部刷新和完整重绘逐像素比较。`npm run test:markers -- --all` 在 32 个牙位验证标记与画布中的牙体或器械重合。附加 `--simple` 检查简化版，附加 `--phone` 使用手机视窗和触摸输入。两项可同时使用。`npm run test:caries` 比较早期受损范围在后续各阶段的保留情况和倒拖结果。
- `npm run bench -- --full` 测量实际提交 WebGL 绘制的帧间隔和体渲染区域，并连续跑完 37 号牙的根管治疗。`npm run bench -- --oral --gpu` 可单独测量拔牙与种植牙。`npm run bench -- --courses` 可连续播放六套完整流程，分别统计时间轴刷新、器械活动期间最长绘制间隔和静止后 60 次刷新期间的绘制次数。帧率受设备、刷新率和并行负载影响。
- `npm run record` 使用本机 Edge 和 FFmpeg 录制真实离线工作台，生成含章节和可选中文字幕的 .work/Dental-Studio-demo.mp4。随后运行 `npm run record:focus` 可按章节导出六套示例及练习片段。

### 手术播放清晰度与性能

V0.20.1 在手术播放、拖动进度和练习过程中使用与暂停时相同的画布分辨率、牙体边缘滤波和器械 4 倍抗锯齿。牙体和器械在一个渲染通道中合成，只输出一次最终颜色，不再复制中间颜色和深度。

以下是同一台 Apple M5 Max 上两版各一次 `npm run bench -- --gpu` 取样。Edge 窗口为 1920 × 1080，设备像素比为 2，牙齿画布为 3456 × 1900，使用 37 号牙与完整版。首行为龋齿修复，后续各行来自根管治疗，逐管阶段取第一条根管。

| 操作 | V0.20.0 GPU 中位耗时 | V0.20.1 GPU 中位耗时 | V0.20.1 GPU 第 95 百分位 |
| --- | ---: | ---: | ---: |
| 窝洞冲洗 | 4.66 ms | 5.80 ms | 8.95 ms |
| 髓室清理 | 5.52 ms | 8.21 ms | 10.51 ms |
| 根管成形 | 5.08 ms | 6.38 ms | 8.52 ms |
| 根管冲洗 | 5.14 ms | 5.02 ms | 8.64 ms |
| 牙体预备 | 5.02 ms | 6.04 ms | 7.58 ms |
| 粘固 | 4.14 ms | 5.43 ms | 8.36 ms |

恢复清晰度后，部分阶段的 GPU 用时增加。这一轮新版各段仍约为每秒 60 帧。使用 `EXT_disjoint_timer_query_webgl2` 每三帧异步取样一次，包含器械与合成开销。静止的观察步骤会复用画面，检查卡顿可对照 `maxActiveGapMs` 和时间轴刷新间隔。桌面结果无法直接推算手机帧率或功耗。

### 场景

[src/engine.js](src/engine.js) 使用 Three.js 的 WebGLRenderer、RawShaderMaterial 和 Data3DTexture 采样牙体组织并写入正交相机空间的深度。[src/clinic.js](src/clinic.js) 使用独立的透视相机和 OrbitControls 渲染模型背景，只有视角、尺寸和灯光发生变化时重绘。

[src/inspector.js](src/inspector.js) 联动模型、组织行、说明和标注。体渲染一次同时输出颜色、深度、表面坐标及可见组织编号。鼠标从同一缓冲读取命中，不依赖近似包围盒。[src/inspect.glsl](src/inspect.glsl) 以屏幕像素为单位勾勒轮廓，悬停无需重复体渲染。

[src/envelope.js](src/envelope.js) 把占用区域投影到屏幕小块，缩短逐像素的射线步进范围。[src/regions.js](src/regions.js) 对比相邻状态，固定镜头下只重绘发生变化的部分。切换视角、剖面、牙位或未知状态时回到完整重绘。根管治疗使用独立的着色器分支。[src/pacing.js](src/pacing.js) 仍为结构观察手势与病变预览控制绘制量。手术演示与练习不降采样，播放暂停时可继续使用同一份牙体像素和深度。

### 新增演示

- 在 [src/cases.js](src/cases.js) 的 disease 数组末尾增加病变。每个节点提供中文标题、描述和效果参数。[src/pathology.js](src/pathology.js) 定义时长、观察提示和分段单调插值。完整手术流程从 [src/treatment.js](src/treatment.js) 生成。[src/simple.js](src/simple.js) 按器械标识复用步骤并保留原版文案、时长和合并动作。存档使用数组下标，保留现有顺序。
- [src/timeline.js](src/timeline.js) 按实际根管数安排器械进退、材料量、镜头和步骤时长。[src/player.js](src/player.js) 负责播放、定位、对比和练习交接。
- [src/features.js](src/features.js) 向着色器和提示框提供统一的病变与材料编号，供命中检测和标注使用。
- [src/effects.glsl](src/effects.glsl) 中的 operate 修改组织边界，illustrate 调整显示颜色。所有效果在牙体局部坐标中计算。新增参数需在 [src/engine.js](src/engine.js) 中绑定。
- [src/sites.js](src/sites.js) 从牙体数据采样入口、釉质及髓腔边界。[src/annotations.js](src/annotations.js) 根据当前病变和修复材料更新标注。[src/anchors.js](src/anchors.js) 确定病变前沿、器械接触点或材料位置，[src/callouts.js](src/callouts.js) 将它投影到当前视图并显示这一步的说明。
- [src/treatment.js](src/treatment.js) 定义演示和手动练习共用的步骤与进度。[src/practice.js](src/practice.js) 处理投影、拖动、长按和撤销。每个牙位的根管数由 [src/dentition.js](src/dentition.js) 提供。
- [src/surface.js](src/surface.js) 按与着色器相同的体素坐标插值。[src/procedure-motion.js](src/procedure-motion.js) 计算牙面和龈缘的操作点，[src/canal-motion.js](src/canal-motion.js) 处理弯曲器械、冲洗前缘与跨根管交接。
- [src/instruments.js](src/instruments.js) 在牙体相机中绘制三维器械。[src/crown.js](src/crown.js) 从对应牙冠外表面构造带内壁的修复冠。
- [src/edit.js](src/edit.js) 保存可逆的三维去除区域。[src/session.js](src/session.js) 验证存档格式及坐标范围，恢复时使用原始模型和操作记录重放。存档用带小数的节点位置记录连续进度，载入时按流程版本检查步骤编号和操作点。
- [tools/pearl.py](tools/pearl.py) 定义原创牙体形状，[tools/bundles.py](tools/bundles.py) 定义血管神经路径。原始网格和距离场共用坐标系。

## 三维模型

![16 种原创牙型的外观、解剖和顶视图](docs/dentition.png)

同名左右牙共用一套基础几何。牙冠、牙根、牙髓和血管神经在同一坐标系中生成。颊舌侧两根在正面会重叠，可旋转或使用轴向剖切查看。智齿的形态差异很大，展示上颌融合根、下颌弯曲双根各一个例子。牙弓排列与开合为示意。

| 文件 | 用途 |
| --- | --- |
| [arches.glb](public/models/arches.glb) | 全口外形与牙龈，32 个 FDI 节点可单独选取 |
| [其他分层牙位](public/models/teeth) | 按牙号命名，37 对应 pearl.glb |
| [pearl.glb](public/models/pearl.glb) | 双根恒磨牙，四髓角、三根管。隐藏 Smile_ 开头的节点可去掉笑脸 |
| [cutaway.glb](public/models/cutaway.glb) | 同一颗牙的曲面剖开展示版，牙髓半透明，可观察血管与神经 |
| [scan.glb](public/models/scan.glb) | 真实磨耗标本重建，显微 CT 序列提供外形与髓腔依据 |

在 Blender 的材质预览模式可以查看全部颜色。Enamel 牙釉质、Dentin 牙本质、Cementum 牙骨质、PulpSpace 髓腔、Artery 动脉、Vein 静脉、Nerve 神经均为独立命名对象。装饰是表面贴片。血管神经为示意绘制，并非实测。

- 使用 Y 向上、牙冠朝 +Y 的局部坐标，1 模型单位约为 1 mm。若导入工具按米解释 GLB，按 0.001 缩放至估计实物大小。完整教学模型与剖开版共用原点。网格经过独立简化，界面可能存在微小缝隙，避免直接当作有限元网格。
- 教学模型为原创示意，比例经过调整。标本来自压缩序列，尺寸为估计值。详见[标本来源、许可与精度限制](ATTRIBUTION.md)。仅供教学演示。

## 从数据重新生成

需 Python 3.12、FFmpeg、可用网络和约 10 GB 空余内存。渲染已有模型无需执行。

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r tools/requirements.txt
.venv/bin/python tools/reconstruct.py
.venv/bin/python tools/dentition.py --jobs 3
.venv/bin/python tools/fit_arch.py
node tools/export-arch.mjs
npm run models:compact -- --staged
.venv/bin/python tools/verify_geometry.py
```

体数据按切片、行、列排列，每点四个 uint8 值。前三项分别是外表面、釉质和髓腔的有符号距离（内负外正），第四项是估算的牙骨质厚度。解码方式为 (值 − 128) × 0.05 / 8 mm，远场在约 ±0.8 mm 截断。scan.bin.gz 为 332 × 300 × 260，pearl.bin.gz 为 384 × 300 × 260。独立的 `bundles.bin.gz` 和 `pearl-fibers.bin.gz` 提供对应的神经和血管。

其余牙型与移动端的 `compact-pearl.bin.gz`、`compact-scan.bin.gz` 使用 0.10 间距的组织场。解压后前 192 × 150 × 130 × 4 字节为组织，后面紧接神经与血管。左右牙共用基础数据，独立 GLB 直接保存镜像后的几何和三角形绕序。

网页、离线包和 iOS 使用相同的神经与血管数据。四字节标识 `DFB1` 后是 64 × 72 × 52 × 4 的索引表，随后是宽高各 176、深度可变的三通道距离场。沿曲线按 0.02 间距采样，每个局部块有 11 × 11 × 11 个采样点，相邻块共用边界值。只更新神经路径时可运行 `npm run models:compact` 复用现有组织场。

[牙弓生成器](tools/fit_arch.py) 依据牙面距离生成 [排布参数](src/arch-layout.json)。工作台与导出的全口模型共用这套参数。[几何检查](tools/verify_geometry.py) 核对组织连通、神经血管与髓腔的关系、牙弓开合间隙和导出方向。比例与开合均为教学示意，详见[模型取舍与参考资料](ATTRIBUTION.md)。
