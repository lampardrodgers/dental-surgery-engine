# 牙齿实验室 · iOS 和 iPadOS

支持 iOS / iPadOS 17 及以上。App 随包安装全部模型和教学内容。第一次启动也能离线选牙、观察、播放和练习，无需启动网页服务。

<p>
  <img src="../docs/ios-home.png" width="30%" alt="从左上角选择牙位，从底部展开图层">
  <img src="../docs/ios-arch.png" width="30%" alt="在双颌视图中选择牙位">
  <img src="../docs/ios-teeth.png" width="30%" alt="按象限浏览和搜索牙位">
</p>

## 使用本机构建包

若已有 `iOS/build/DentalStudio-Simulator.zip`，在 Apple 芯片的 Mac 上解压。在 Xcode 的 Device Hub 或 Simulator 中启动一台 iPhone 或 iPad 模拟器，将 `DentalStudio.app` 拖到模拟器窗口，再点「牙齿实验室」。也可以将 `SIMULATOR_ID` 设为已启动的模拟器 UDID，使用下列命令安装。

```sh
xcrun simctl list devices booted
xcrun simctl install "${SIMULATOR_ID}" /path/to/DentalStudio.app
xcrun simctl launch "${SIMULATOR_ID}" com.lampardrodgers.DentalStudio
```

`iOS/build/DentalStudio-Development.ipa` 是真机开发包，只适用于签名描述文件登记的设备。请使用 Xcode 的设备管理窗口安装。也可以在仓库根目录按下面的方式解包并安装到已连接、已信任且已启用开发者模式的设备。将 `DEVICE_ID` 设为目标设备的标识符。

```sh
xcrun devicectl list devices
APP_DIR="$(mktemp -d)"
ditto -xk iOS/build/DentalStudio-Development.ipa "$APP_DIR"
xcrun devicectl device install app --device "${DEVICE_ID}" "$APP_DIR/Payload/DentalStudio.app"
```

描述文件过期或设备未登记时，请用自己的签名重新构建。构建包和个人签名配置均不纳入版本控制。

## 在 Mac 上运行

准备 Xcode 26 或更新版本、iOS 模拟器和 Node.js 22.12+ 或 24。在仓库根目录执行以下命令。

```sh
npm ci
open DentalStudio.xcodeproj
```

1. 在 Xcode 顶部选择 **DentalStudio** 和一个 iPhone 或 iPad 模拟器，按 **⌘R**。构建时会自动生成三维资源，无需另行运行 Vite。
2. 要在真机上调试，连接并信任设备，打开设备的开发者模式。在 **DentalStudio → Signing & Capabilities** 选择自己的 Team，按需调整 Bundle Identifier，再选中设备运行。

如果 Xcode 找不到 Node，先在终端执行 `command -v node`。可在本机的 `iOS/Local.xcconfig` 设置 `NODE_BINARY` 为返回的绝对路径。此文件也可设置 `DEVELOPMENT_TEAM`，已从版本控制中排除。

## 操作

iOS 26 及以上使用 SwiftUI 的 Liquid Glass，iOS 17 和 18 使用系统材质。图层栏可分段拖动。底部的五个视图按钮固定在手指容易够到的位置。

<p>
  <img src="../docs/ios-home.png" width="30%" alt="收起图层">
  <img src="../docs/ios-drawer.png" width="30%" alt="上拖后停在中间位置">
  <img src="../docs/ios-layers.png" width="30%" alt="完全展开后查看牙髓">
</p>

- **选择牙位**。点左上角牙名，首次打开「牙位图」。调整开合、切换上下颌或显示牙龈与编号，点牙齿或编号预览。点上方「列表」可按象限、牙号、名称或「智齿」查找。选择方式保存在本机，退出并重新启动后仍然有效。
- **演示中换牙**。打开选牙会暂停。点「用于演示」或列表中的牙齿，换牙后保留当前步骤。点「取消」返回原来的牙位。「看解剖」和列表里的显微 CT 标本会切换至结构探索。
- **移动模型**。单指拖动旋转，双指捏合缩放，双指同向拖动平移。在解剖、拆解和透视视图中，移动时优先保持流畅，松手或稍作停顿后自动恢复高清显示。拖动「拆解间距」时也可以观察每层组织的相对位置。点左上方双箭头全屏观察，点右下方回转箭头复位。右上角的「…」可打开三维诊所、切换白底和查阅说明。
- **查看组织**。iPhone 竖屏拖动「组织图层」或上方把手，慢拖可停在中间，只露出需要的几排。快滑或点标题可完全展开或收起。横屏在右侧操作。轻点组织或标注可固定高亮。组织说明与透明度滑杆会在原位出现。准星用于独显，眼睛控制显隐，隐藏其他组织时保留当前选择。再点同一组织、点空白处或点叉号可取消。底栏提供外观、解剖、剖切、透视和拆解五种视图。
- **选择流程**。在「手术演示」的病例名旁切换简化版和完整版，窄屏点当前版本打开菜单。简化版沿用原版的讲解和操作，默认的完整版增加检查、准备和复查。
- **观看演示**。切到病变或手术模式，点示例名称切换病例。拖动时间轴查看进度，或点编号列表，再从左上角的章节菜单跳转。点中某一步会停在该步开始处，可直接播放或练习。iPad 横屏下控制区和步骤列表可以分开操作，当前步骤会随进度滚入视野。手动移动镜头后，点播放区的准星恢复跟随。气泡和标签分别控制实时说明和模型标注。
- **全屏和回到开头**。进入或退出全屏时保持当前进度。全屏底栏支持播放、暂停、前后切换步骤、变速、拖动进度和对比。点进度条左侧带回退图标的时间按钮，即可退出对比，暂停在演示首帧。已选的课程版本、倍速和手动视角都会保留。
- **动手练习**。六套治疗都可从当前进度接手。检查、影像核对、随访等观察步骤先查看模型与要点，再点「确认并继续」。按住蓝色编号或对应光点操作，松手暂停，完成一个位置再换下一个。切换视角后，点「定位器械」返回操作位置。手术菜单中的「自由去除」支持点按、连续拖动、调整半径和按笔撤销。开启连续牙钻时仍可双指缩放和平移，合起或松开双指不会单独留下一笔。

<p>
  <img src="../docs/ios-fullscreen.png" width="30%" alt="全屏播放与回到开头">
  <img src="../docs/ios-xray.png" width="30%" alt="透视模式下放大神经与血管">
  <img src="../docs/ios-nerve.png" width="30%" alt="在组织图层中单独查看神经">
</p>

<p>
  <img src="../docs/ios-simple.png" width="30%" alt="简化版根管治疗的戴冠步骤">
  <img src="../docs/ios-canal.png" width="30%" alt="观察器械靠近根管入口">
  <img src="../docs/ios-observation.png" width="30%" alt="术前观察步骤提供确认按钮">
</p>

暂停病变后也可以用双指放大和移动，指示线会跟住观察点。播放和拖进度时保持牙体边缘平滑。在大幅放大、设备持续掉帧的情况下，旋转时的细节会暂时减少，手指停稳后自动恢复。

### 六套治疗流程

演示中切换会暂停在相应操作。例如，根管冲洗从完整版第 10 步切到简化版第 4 步，正在冲洗的根管和进度会保留。没有直接对应的步骤会回到上一个共同结果，直接切回可恢复原位置。练习中切换时，两版在本次使用期间各自保留进度和撤销记录。存档只记录当前版本的进度。

| 病例 | 简化版 | 完整版 | 完整版的观察重点 |
| --- | ---: | ---: | --- |
| 龋齿修复 | 7 步 | 15 步 | 隔离、分区去龋、粘接剂吹匀和固化、分层充填、修形与咬合复核 |
| 根管治疗 | 9 步 | 26 步 | 寻找根管口、逐管测长、建立滑行通道、清理与冲洗、干燥、试尖、充填、影像复核、冠方封闭和修复 |
| 牙冠修复 | 4 步 | 14 步 | 评估比色、重建和预备、口扫与咬合记录、临时冠、制作、试戴、粘固、余胶清理和复查 |
| 牙周洁治 | 3 步 | 9 步 | 探诊、清洁指导、龈上与龈下处理、选择性抛光、护理、复评和维护 |
| 拔牙 | 5 步 | 10 步 | 评估与麻醉确认、分离龈缘、松动和整牙拔除、核对牙根与窝壁、清洁、止血、术后安排和复诊 |
| 种植牙 | 8 步 | 14 步 | 评估与规划、麻醉确认、显露和预备、植入、连接愈合基台、复查与骨结合、更换基台、取模、试戴固定、咬合检查和维护 |

拔牙与种植牙分别演示两个病例。拔牙后以莓红色标出血凝块，复诊时可以观察牙龈覆盖创面。种植牙从已愈合的单牙缺失区开始，蓝绿色的愈合基台和金色的修复基台先后出现。解剖视图打开骨壁，剖切可以切开种植体，拆解可以分开查看各部件。

步数不含起始观察画面。根管示例包含后续全冠修复，牙周示例在完整版中展示龈下清创。各示例只展示一种路径。模型没有临床测量或诊断功能。[资料和示意范围](../ATTRIBUTION.md)

<p>
  <img src="../docs/ios-ipad.png" width="38%" alt="iPad 竖屏观察牙髓和七个组织图层">
  <img src="../docs/ios-wide.png" width="60%" alt="iPad 横屏将练习步骤放在模型右侧">
</p>

## 文件与隐私

- 最近一个牙位的视角、图层、演示位置、练习进度和自由去除记录自动保存在 App 沙盒的 `Library/Application Support/Recent.json`。重新启动时恢复并暂停。需要保留多个进度时，在切换牙位或退出练习前，点「… → 保存当前演示」。
- 「载入演示」支持网页版与 App 共用的 JSON 文件，单个文件上限为 1 MB。简化版手术进度使用 dental-studio/5，需要支持双版本的网页或 App。其他文件继续使用 dental-studio/4，仍支持导入前三版存档。每份文件保存当前牙位。独立的牙弓和诊所镜头不写入演示文件。
- 「保存图片」生成不含控制面板的 PNG，可分享或存到「文件」。只有选择「存储到照片」时才申请添加照片的权限。
- 「导出模型」可分享 32 颗恒牙、全口牙弓、彩色剖面和三根磨牙标本，共 35 个预制 GLB。要保存自定义的病变状态、练习或去除记录，请使用 JSON。
- 界面内的「操作说明与资料」包含教学限制、标本来源和第三方许可。标本的再分发要求见 [ATTRIBUTION.md](../ATTRIBUTION.md)。模型和流程仅供教学演示。

## 代码与测试

SwiftUI 管理界面和系统文件操作，WebKit 负责绘制 Three.js 场景、处理画布触摸和定位标注。[构建脚本](build-renderer.mjs) 从网页项目读取教学目录和模型，随 App 打包 18 份移动端体数据及全尺寸导出文件。[本地资源处理器](DentalStudio/Renderer.swift) 仅向三维页面开放渲染所需的文件。[控制接口](Renderer/bridge.js) 把 SwiftUI 的操作交给共用引擎，并把当前状态传回 SwiftUI。

[神经与血管生成脚本](fiber-atlas.mjs) 从已有 GLB 中读取分支的几何连接和半径，仅在管线附近把采样间距从 0.10 个模型单位缩小到 0.02。左右镜像牙位共用体数据，覆盖 32 个牙位与显微 CT 标本。神经与血管沿用教学模型的示意路径，没有增加医学采集数据。生成结果按模型和脚本内容缓存在 `.work/ios-fibers/`，删除后下次构建会自动重建。

选定模拟器后按 **⌘U**，或在仓库根目录运行以下命令。把 `SIMULATOR_ID` 设置为已安装的模拟器 UDID。

```sh
xcrun simctl list devices available
xcodebuild -project DentalStudio.xcodeproj -scheme DentalStudio \
  -destination "platform=iOS Simulator,id=${SIMULATOR_ID}" \
  -parallel-testing-enabled NO test
npm test
```

- [资源和文件测试](DentalStudioTests/StudioTests.swift) 检查目录、GLB、本地加载边界与文件大小限制。
- [管线测试](../tests/fiber-atlas.test.js) 检查模型分支连接、末梢和分块边界的连续性。[手势测试](../tests/gesture.test.js) 检查双指事件顺序、放大上限、偏心缩放、画面边缘和快速反向平移。
- [渲染集成测试](DentalStudioTests/RendererTests.swift) 在 WebKit 中检查解剖、拆解、透视和暂停病变后放大四倍的画面对齐、重绘和高清恢复，比较 8 种病变的播放首帧与暂停画面，检查放大播放后切换健康对照能否精确还原，比较选中组织和切换标注前后的模型像素边界，加载所有牙位和标本，轮流检查 8 种病变、6 套治疗、自由牙钻与诊所，走完简化版 36 步与完整版 88 步练习和观察确认，并验证演示存取和中途恢复。
- [界面测试](DentalStudioUITests/StudioUITests.swift) 通过真实界面控件操作选牙、图层、手势、横竖屏、播放、练习、诊所与系统文件面板。检查点选、取消、调节透明度以及切换阶段时视窗和按钮的位置，验证连续牙钻模式下双指缩放不会误操作。主要画面会作为附件保存到 Xcode 测试报告。
