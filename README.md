# Dental Surgery Engine · 单牙模拟引擎

基于真实磨牙显微 CT 公开样例的分层三维教学模型。保留磨耗标本及示意复原牙冠两个版本。三个牙根、髓室和细根管均来自同一组切片。

## 三维模型

- [牙冠复原版](public/models/molar.glb) 和 [磨耗标本版](public/models/scan.glb) 可以直接导入 Blender。每版约 57 万三角面，独立选择 Enamel（牙釉质）、Dentin（牙本质）、Cementum（牙骨质）和 PulpSpace（髓腔与根管）即可隐藏、拆解和重新着色。
- 使用 Y 向上、牙冠朝 +Y 的局部坐标，1 模型单位约为 1 mm。若导入工具按米解释 GLB，按 0.001 缩放至估计实物大小。两版共用原点。网格经过独立简化，界面可能存在微小缝隙，避免直接当作有限元网格。
- 牙骨质及复原咬合面为示意生成。数据来自压缩序列，比例为估计值。详见[标本来源、许可与精度限制](ATTRIBUTION.md)。仅供教学演示。

## 从数据重新生成

需 Python 3.12、FFmpeg、可用网络和约 10 GB 空余内存。渲染已有模型无需执行。

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r tools/requirements.txt
.venv/bin/python tools/reconstruct.py
```

体数据按切片、行、列排列，每点四个 uint8 值。前三项分别是外表面、釉质和髓腔的有符号距离（内负外正），第四项是估算的牙骨质厚度。解码方式为 (值 − 128) × 0.05 / 8 mm，远场在约 ±0.8 mm 截断。scan.bin.gz 为 332 × 300 × 260，复原版在头部预留 52 层，再用 molar.bin.gz 覆盖前 114 层。
