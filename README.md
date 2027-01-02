# 牙齿实验室 · iPhone 与 iPad

这个分支维护 iOS App，支持 iOS / iPadOS 17 及以上。界面使用 SwiftUI，WebKit 在设备本地绘制 Three.js 场景。全部模型和教学内容随包安装，首次启动也可以离线使用。

[安装与操作说明](iOS/README.md) · [Xcode 项目](DentalStudio.xcodeproj) · [更新日志](CHANGELOG.md) · [Three.js 网页版与离线工作台](https://github.com/lampardrodgers/dental-surgery-engine/tree/main)

<p>
  <img src="docs/ios-home.png" width="30%" alt="iPhone 上的结构探索">
  <img src="docs/ios-arch.png" width="30%" alt="可旋转的牙位图">
  <img src="docs/ios-practice.png" width="30%" alt="根管治疗练习">
</p>

## 从源码运行

在仓库根目录运行以下命令。选择 DentalStudio 方案和目标设备，按 ⌘R 运行。

```sh
npm ci
open DentalStudio.xcodeproj
```

构建需要 Xcode 26 或更新版本、Node.js 22.12+ 或 24。真机调试需要在 Xcode 选择自己的签名团队。面向 Apple 芯片 Mac 的模拟器包可从 [iOS 版本页](https://github.com/lampardrodgers/dental-surgery-engine/releases/tag/V0.21.2) 下载。个人开发签名和设备配置不随公开版本分发。

## 主要功能

[下载新旧画面对照](https://github.com/lampardrodgers/dental-surgery-engine/releases/download/V0.18.1/Dental-Studio-Review.html) 后在浏览器里打开。可切换四个龋损阶段、外观与解剖，比较牙弓、牙冠、髓室和神经分支。


轻点牙齿或标注，组织说明与透明度滑杆就在图层栏内显示，模型、视角和按钮保持原位。再点一下、点空白处或点叉号即可取消。慢拖「组织图层」或把手可以停在中间。轻点标题或快速上下滑动可完全展开或收起。

<p>
  <img src="docs/ios-selected.png" width="30%" alt="轻点模型，原位显示组织说明和透明度">
  <img src="docs/ios-layers.png" width="30%" alt="展开图层后调节牙髓透明度">
  <img src="docs/ios-lesson.png" width="30%" alt="操作时间轴与演示说明">
</p>

- 点左上角牙名，用牙位图或搜索列表选择 32 个恒牙牙位，也可另选显微 CT 标本。重新打开时沿用上一次的选牙方式。支持七个组织图层、五种视图、三轴剖切和全屏观察。
- 查看 8 种病变和 6 套治疗演示，可拖动时间轴、变速、查看同视角对照。龋齿修复、根管治疗、牙冠修复、牙周洁治、拔牙和种植牙均可切换简化版（共 36 步）与完整版（共 88 步），两版都可中途接手练习。另有自由去除。
- 在「拔牙」中看牙冠和牙根一起离开牙槽窝。另选「种植牙」，从已愈合的缺牙区看到装冠和复诊。切到「拆解」可分别看牙冠、基台、种植体和牙槽骨。
- 龋损向深处发展时，原有受损表面仍可见。观察手术时，定位圈跟随器械工作端，根管冲洗时跟随液体前缘。换管时虚线渐隐，下一条通路随器械进入逐渐显现。
- 全屏也能播放、暂停和逐步查看。点时间轴左侧的时间按钮，立即暂停并回到本次演示的开头。
- 在解剖、拆解和透视视图中双指缩放或平移，松手恢复高清细节。点「神经」旁的准星可单独查看神经的走向与分叉。
- 恢复最近一次进度，与网页版交换 JSON 文件。可保存 PNG，或将 35 个预制 GLB 分享到其他应用。

<p>
  <img src="docs/ios-extraction.png" width="30%" alt="拔牙钳带着牙冠和牙根离开牙槽窝">
  <img src="docs/ios-implant.png" width="30%" alt="观察种植体进入牙槽骨">
  <img src="docs/ios-implant-restored.png" width="30%" alt="修复后的牙冠、基台和种植体">
</p>

<p>
  <img src="docs/ios-fullscreen.png" width="30%" alt="全屏演示的时间轴和播放控制">
  <img src="docs/ios-xray.png" width="30%" alt="放大查看透视中的神经与血管">
  <img src="docs/ios-nerve.png" width="30%" alt="独显神经分支">
</p>

<p>
  <img src="docs/ios-chapters.png" width="30%" alt="按章节查找治疗步骤">
  <img src="docs/ios-simple.png" width="30%" alt="在简化版第 9 步观察修复冠就位">
  <img src="docs/ios-drawer.png" width="30%" alt="跟手拖动图层栏，可停在半开位置">
</p>

![iPad 横屏练习与步骤](docs/ios-wide.png)

## 放大观察与演示清晰度

解剖、透视、拆解或暂停病变时，双指缩放和平移会复用当前角度下的牙体画面。先处理组织边缘，再按手势截取需要的区域。转动牙齿时会按新角度重新计算，连续掉帧才降低采样密度。手指短暂停住也会恢复完整细节。

8 种病变的播放、拖动进度和暂停共用同一分辨率与边缘抗锯齿。高负载的放大播放会分块检查变化，优先更新变化区域和高反差边缘。暂停、跳转、切换视角或导出都会恢复精确画面。手术播放和练习继续使用 4 倍多重采样绘制器械。

[RendererTests](iOS/DentalStudioTests/RendererTests.swift) 用 WebKit 实际绘制。复查时可运行 `testDiseaseMotion`、`testMagnifiedDiseasePlayback`、`testPausedDiseaseGestures` 与 `testRestorationMotion`。在 iPhone 17 Pro 模拟器的全屏画布中，8 种病变的播放首帧和拖回同一进度的画面都与暂停参考帧逐像素一致，画布为 1206 × 2622。模拟器数据无法直接推算真机帧率或功耗。

## 分支与资源

- [ios](https://github.com/lampardrodgers/dental-surgery-engine/tree/ios) 维护 App。原生界面和文件操作位于 [iOS/DentalStudio](iOS/DentalStudio)，[iOS/Renderer](iOS/Renderer) 负责三维场景与 SwiftUI 的通信。构建脚本使用仓库内的三维引擎源码、数据与模型，编译无需检出其他分支。
- [main](https://github.com/lampardrodgers/dental-surgery-engine/tree/main) 维护独立的 Three.js 网页、桌面离线包和模型工具。

App 和网页共用同一套牙体、牙弓排布及神经血管数据。细枝沿曲线按 0.02 模型单位采样，几何检查见 [tools/verify_geometry.py](tools/verify_geometry.py)。

模型、比例与流程均为教学示意，不用于诊疗。标本来源、改编说明和许可见 [ATTRIBUTION.md](ATTRIBUTION.md)。
