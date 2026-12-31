# 牙齿实验室 · Dental Surgery Engine

一颗原创的彩色恒磨牙和一颗显微 CT 公开样例重建的三根磨牙。双根教学模型用圆润轮廓、可隐藏的笑脸和明快的组织配色展示内部结构。两个模型的几何与比例不同。

![双根恒磨牙与解剖视图](docs/overview.png)

## 直接使用

从 [GitHub Releases](https://github.com/lampardrodgers/dental-surgery-engine/releases/latest) 下载 **Dental-Studio.zip**，解压并双击 **Dental-Studio.html**。保留旁边的 models 文件夹以便导出 GLB。工作台使用 WebGL 2 和浏览器原生解压功能，推荐在近期版本的 Edge 中使用。打开后无需联网。

| 模式 | 可操作内容 |
| --- | --- |
| 三维诊所 | 拖动环视、滚轮或双指缩放、检查灯开关、恢复视角、切换白底和诊所背景 |
| 结构探索 | 切换笑脸、显隐七个图层、单独查看、透明叠加、三轴剖切、分层拆解 |
| 病变演示 | 窝沟龋、牙尖折裂、牙髓炎，支持前后切换和自动播放 |
| 手术演示 | 龋齿修复、根管治疗、自由去除 |
| 导出模型 | 下载预制 GLB，或用 JSON 保存和恢复当前演示 |

点顶部「诊所」即可环视房间，选择「回到牙齿」或按 Esc 退出。

![三维诊所](docs/clinic.png)

选择「手术演示 → 自由去除」，在模型上单击一次产生一个球形缺口，连续单击可以加深。拖动仍可旋转。可撤销或清空，切换到剖切视图检查结果。仅修改硬组织的显示，编辑不会写入原始数据。页面关闭前请先保存需要保留的演示，JSON 存档可以在离线版与网页间交换。相机按钮只保存画面。

![牙齿实验室的解剖工作台](docs/anatomy.png)

病变和手术场景使用原创恒磨牙。图中颜色、相对进度和组织去除仅表达几何关系，不模拟细胞、力学、疼痛、感染进展或临床器械参数。不能用于诊疗、手术规划或训练考核。

## 开发与扩展

使用 Node.js 22.12+ 或 24 和支持 WebGL 2 的浏览器。在仓库根目录运行以下命令，打开终端中显示的本地地址。

```sh
npm ci
npm run dev
```

拖动旋转，滚轮缩放，右键或 Shift 拖动平移。触屏支持双指缩放和平移。左侧可选图层调整透明度、独显或隐藏。解剖视图按根管弯曲开窗，刻意保留牙髓。剖切视图沿正、侧、横三个平面逐层查看。透视为透明叠加效果，不是影像学 X 光模拟。拆解将硬组织与牙髓分开，血管、神经跟随牙髓。

`npm test` 检查模型数据与根管连续性，`npm run build` 生成可部署在静态服务器的 dist 目录。`npm run offline` 重新打包 dist/Dental-Studio.zip，`npm run test:offline` 使用本机 Edge 在断网环境中检查离线产物，包括导入前后画面一致性。

### 场景

[src/engine.js](src/engine.js) 使用 Three.js 的 WebGLRenderer、RawShaderMaterial 和 Data3DTexture 采样牙体组织并写入正交相机空间的深度。[src/clinic.js](src/clinic.js) 使用独立的透视相机和 OrbitControls 渲染模型背景，只有视角、尺寸和灯光发生变化时重绘。

### 新增演示

- 在 [src/cases.js](src/cases.js) 的 disease 或 procedure 数组末尾增加条目，每个步骤依次提供中文标题、描述和效果参数。已有存档使用数组下标，保留现有顺序。
- [src/effects.glsl](src/effects.glsl) 中的 operate 修改组织边界，illustrate 调整显示颜色。所有效果在牙体局部坐标中计算。新增参数需在 [src/engine.js](src/engine.js) 中绑定。
- [src/edit.js](src/edit.js) 保存可逆的三维去除区域。[src/session.js](src/session.js) 验证存档格式及坐标范围，恢复时使用原始模型和操作记录重放。
- [tools/pearl.py](tools/pearl.py) 定义原创牙体形状，[tools/bundles.py](tools/bundles.py) 定义血管神经路径。原始网格和距离场共用坐标系。

![窝沟龋形态演示](docs/decay.png)

## 三维模型

| 文件 | 用途 |
| --- | --- |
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
```

体数据按切片、行、列排列，每点四个 uint8 值。前三项分别是外表面、釉质和髓腔的有符号距离（内负外正），第四项是估算的牙骨质厚度。解码方式为 (值 − 128) × 0.05 / 8 mm，远场在约 ±0.8 mm 截断。scan.bin.gz 为 332 × 300 × 260，pearl.bin.gz 为 384 × 300 × 260。血管神经另以 288 × 256 × 200 的三通道距离场保存。
