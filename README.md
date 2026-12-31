# 牙齿实验室 · Dental Surgery Engine

一颗原创的彩色恒磨牙和一颗显微 CT 公开样例重建的三根磨牙。双根教学模型用圆润轮廓、可隐藏的笑脸和明快的组织配色展示内部结构。两个模型的几何与比例不同。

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
