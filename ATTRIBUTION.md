# 标本出处与改编记录

**Vera Haponava (2026).** [Micro-CT scans of archaeological human teeth from the Belarusian sites of Połack, Pahošča and Niaśviž, 0900–1800](https://doi.org/10.7488/ds/8085). University of Edinburgh, School of History, Classics and Archaeology. [DataShare 样例记录](https://datashare.ed.ac.uk/items/4babe6b8-d9e8-464a-80cd-653e8d829e7e/full). 原始数据及本项目改编模型按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 提供。再分发模型时请保留作者、来源、许可和改编说明。原作者及机构未对本软件做背书。

## 原创恒磨牙

pearl、cutaway 和 pearl-fibers 为独立的程序化模型，不使用标本切片。选择双根三根管、四髓角的恒磨牙示意构型。放大了管腔、牙骨质和血管神经的显示宽度，未模拟组织学微结构。血管与神经是绘制的路径，局部分支可能互相交叠。参考 [美国牙科协会的牙体组织图解](https://www.mouthhealthy.org/all-topics-a-z/tooth) 和[下颌第二磨牙根管形态研究](https://pubmed.ncbi.nlm.nih.gov/20647088/)。

## 从切片到模型

scan 与 bundles 仅使用公开样例 Full_Tooth_Micro-CT_Scans_Video.mp4 的图像帧，未使用音频。665 帧，1024 × 1024，牙冠至牙根。未将其他标本的外表面与本牙拼合，未根据形态强行指派 FDI 牙位。源样例包含明显磨耗和裂隙。

- **scan** 采用灰度阈值、形态学闭合、连通域和距离场平滑处理。去除部分裂隙与孤立低密度点。根据切片补通四个根尖附近的短段。小侧支、裂纹及微细结构可能缺失或发生偏移。
- **V0.1.0 中的 molar** 在上述基础上，用磨耗面位置约束程序化牙尖与沟窝，补全咬合面釉质。复原形态是假设，不代表标本磨耗前的真实状态。
- **Enamel / Dentin** 是高密度釉质及其余硬组织的近似分割。**Cementum** 是沿根面估算的薄壳，向根尖逐渐增厚。**PulpSpace** 来自低密度髓腔与根管空间，填色表示牙髓所在区域，不含实测软组织。
- 数据集 README 给出的原始体素范围为 22–26 μm，未标明样例视频的精确标定。假设每帧为相邻等距切片，取 25 μm，2×2×2 降采样为约 0.05 mm 网格。压缩、插值和阈值都会影响结果。尺寸只作展示参考。

仅用于形态观察和软件演示。未经临床验证，不能用于诊断、手术规划、配准、器械导航或治疗决策。

## 教学内容依据

- [美国国立牙科与颅面研究所 · 牙齿充填](https://www.nidcr.nih.gov/health-info/dental-fillings) 提供去除龋坏组织和充填的基本概念。
- [美国牙髓病协会 · 根管治疗](https://www.aae.org/patients/root-canal-treatment/what-is-a-root-canal/) 提供牙髓、根管清理与充填的基础说明。

教学场景不含个体影像或病历。病变、去除和充填由几何函数生成，步骤为概念摘要。材料配色、病损深度和组织边界均为视觉示意。
