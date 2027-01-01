# 标本出处与改编记录

**Vera Haponava (2026).** [Micro-CT scans of archaeological human teeth from the Belarusian sites of Połack, Pahošča and Niaśviž, 0900–1800](https://doi.org/10.7488/ds/8085). University of Edinburgh, School of History, Classics and Archaeology. [DataShare 样例记录](https://datashare.ed.ac.uk/items/4babe6b8-d9e8-464a-80cd-653e8d829e7e/full). 原始数据及本项目改编模型按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 提供。再分发模型时请保留作者、来源、许可和改编说明。原作者及机构未对本软件做背书。

## 原创恒磨牙

pearl、cutaway 和 pearl-fibers 为独立的程序化模型，不使用标本切片。选择双根三根管、四髓角的恒磨牙示意构型。放大了管腔、牙骨质和血管神经的显示宽度，未模拟组织学微结构。模型沿根管走向绘制神经、动脉和静脉，用平滑弧线衔接髓室和髓角。参考 [美国牙科协会的牙体组织图解](https://www.mouthhealthy.org/all-topics-a-z/tooth) 和[下颌第二磨牙根管形态研究](https://pubmed.ncbi.nlm.nih.gov/20647088/)。

## 恒牙与牙弓

每一类牙选取一种易辨认的代表外形。切牙使用扇形冠髓，两侧略高，髓角的数量与显著程度存在个体差异。上颌磨牙加宽颊舌径，保留从近中舌尖到远中颊尖的斜嵴。牙颈线向邻面起伏。参考[前牙形态](https://www.intechopen.com/chapters/56461)、[牙冠径线研究](https://pmc.ncbi.nlm.nih.gov/articles/PMC12126891/)、[上颌第一磨牙图解](https://mhcc.pressbooks.pub/app/uploads/sites/33/2021/09/4.15-Drawing-max-1st-molar.pdf#page=5)和[釉牙骨质界研究](https://pubmed.ncbi.nlm.nih.gov/11199788/)。

保留短圆轮廓和适度加宽的根管，方便在小屏上对照。牙弓按实际生成的牙面逐颗排布，合口时保留少量间隙，便于区分相邻轮廓。开合是教学动画，无法表达个人动态咬合或关节运动。

神经和血管用三组独立曲线表现，从根尖内侧延伸到冠髓。分支参考[人牙髓三维成像](https://pmc.ncbi.nlm.nih.gov/articles/PMC6659648/)和[牙髓神经丛研究](https://pmc.ncbi.nlm.nih.gov/articles/PMC3800706/)。图中省略显微末梢、毛细血管网与根尖外的神经血管干。线径、颜色和分叉位置均为示意。

## 从切片到模型

scan 与 bundles 仅使用公开样例 Full_Tooth_Micro-CT_Scans_Video.mp4 的图像帧，未使用音频。665 帧，1024 × 1024，牙冠至牙根。未将其他标本的外表面与本牙拼合，未根据形态强行指派 FDI 牙位。源样例包含明显磨耗和裂隙。

- **scan** 采用灰度阈值、形态学闭合、连通域和距离场平滑处理。去除部分裂隙与孤立低密度点。根据切片补通四个根尖附近的短段。小侧支、裂纹及微细结构可能缺失或发生偏移。
- **bundles** 以分割出的髓腔为约束，沿四条根管生成并调整示意路径。切片没有提供这些软组织的实际形态。
- **V0.1.0 中的 molar** 在上述基础上，用磨耗面位置约束程序化牙尖与沟窝，补全咬合面釉质。复原形态是假设，不代表标本磨耗前的真实状态。
- **Enamel / Dentin** 是高密度釉质及其余硬组织的近似分割。**Cementum** 是沿根面估算的薄壳，向根尖逐渐增厚。**PulpSpace** 来自低密度髓腔与根管空间，填色表示牙髓所在区域，不含实测软组织。
- 数据集 README 给出的原始体素范围为 22–26 μm，未标明样例视频的精确标定。假设每帧为相邻等距切片，取 25 μm，2×2×2 降采样为约 0.05 mm 网格。压缩、插值和阈值都会影响结果。尺寸只作展示参考。

仅用于形态观察和软件演示。未经临床验证，不能用于诊断、手术规划、配准、器械导航或治疗决策。

## 教学内容依据

- 龋损从脱矿到形成缺损的表现参考 [NIDCR 的龋病过程说明](https://www.nidcr.nih.gov/health-info/tooth-decay/more-info/tooth-decay-process)。早期白斑可能再矿化，本演示选择持续进展的情形，已有龋洞在修复前保留。去龋和充填参考 [NIDCR 的牙齿充填资料](https://www.nidcr.nih.gov/health-info/dental-fillings) 与 [ADA 的牙色树脂介绍](https://www.mouthhealthy.org/all-topics-a-z/fillings-tooth-colored)。
- 髓室、根管清理、充填和冠部修复的概念参考 [美国牙髓病协会的根管治疗说明](https://www.aae.org/patients/root-canal-treatment/what-is-a-root-canal/)。根尖周改变参考[该协会的牙髓病理资料](https://www.aae.org/specialty/a-concise-guide-to-pathology-within-endodontics/)。
- 牙周支持组织、牙石与清洁示例参考 [NIDCR 的牙周病资料](https://www.nidcr.nih.gov/health-info/gum-disease)。折裂和磨损示例参考 [AAE 的牙裂资料](https://www.aae.org/patients/dental-symptoms/cracked-teeth/)和 [ADA 对牙体硬组织丧失的说明](https://www.ada.org/resources/ada-library/oral-health-topics/dental-erosion)。磨耗平面只演示轮廓变化，不推断成因。
- 龋齿修复的材料与固化示意参考 [Cleveland Clinic 充填材料说明](https://my.clevelandclinic.org/health/treatments/17002-dental-fillings)和[粘接说明](https://my.clevelandclinic.org/health/treatments/10922-dental-bonding)。自酸蚀粘接剂仅为一个例子，可参阅[粘接材料研究](https://pmc.ncbi.nlm.nih.gov/articles/PMC5748457/)。牙科用水的用途参考[伊利诺伊大学芝加哥分校的介绍](https://mie.uic.edu/news-stories/uic-engineers-invention-improves-dental-safety/)。
- 根管内器械、牙胶尖与封闭剂参考 [AAE 分步说明](https://www.aae.org/patients/root-canal-treatment/what-is-a-root-canal/root-canal-explained/)。冲洗用液参考 [AAE 冲洗与消毒资料](https://www.aae.org/specialty/update-on-irrigation-disinfection/)。吸潮纸尖的材料示例见[根管充填研究](https://pmc.ncbi.nlm.nih.gov/articles/PMC9469406/)。画面将清理、冲洗和吸干分段呈现，实际清理、成形与冲洗可交替进行。
- 修复冠的材料、预备、试戴和固定参考 [Cleveland Clinic 牙冠介绍](https://my.clevelandclinic.org/health/treatments/10923-dental-crowns)，洁治和抛光参考[牙齿清洁说明](https://my.clevelandclinic.org/health/diagnostics/11187-dental-check-up)。

- 分层充填与分别光固化参考[复合树脂临床操作指南](https://pmc.ncbi.nlm.nih.gov/articles/PMC11748045/)和[直接修复分层技术综述](https://pmc.ncbi.nlm.nih.gov/articles/PMC5799982/)。本例用两层帮助辨认变化，并不限定实际层数或材料。
- 橡皮障隔离、根管探查、工作长度和影像核对参考 [AAE 治疗标准](https://www.aae.org/specialty/wp-content/uploads/sites/2/2019/11/TreatmentStandards_2019.pdf)，滑行通道和试尖参考[根管治疗临床研究](https://pmc.ncbi.nlm.nih.gov/articles/PMC10453118/)及[根管充填综述](https://pmc.ncbi.nlm.nih.gov/articles/PMC11991912/)。本例在根充后做全冠，其他牙齿的修复选择可能不同。
- 数字取模、临时冠和最终修复参考 Cleveland Clinic 的[牙列印模](https://my.clevelandclinic.org/health/diagnostics/22671-dental-impressions)和[分次牙冠修复](https://my.clevelandclinic.org/health/treatments/10923-dental-crowns)。口扫与咬合纸仅展示单牙位置。
- 龈上、龈下处理和复评的区别参考 [ADA 牙周清洁说明](https://www.mouthhealthy.org/all-topics-a-z/scaling-and-root-planing)与 [EFP 牙周治疗阶段说明](https://www.efp.org/publications-hub/what-are-the-choices-for-clinicians-when-moving-to-step-3-of-periodontal-therapy/)。龈下清创适用于本例，不是每次洁牙的固定步骤。牙龈变化用于说明复评时点，不代表治疗后立即消肿或牙槽骨再生。
- 已萌出牙的普通拔除、拔牙窝检查、压迫止血与创面愈合参考 [Cleveland Clinic 拔牙说明](https://my.clevelandclinic.org/health/treatments/22120-tooth-extraction)。模型把牙根周围的活动间隙放大，并压缩了愈合时间。复杂拔除、缝合与植骨需个别评估。
- 已愈合缺牙区的单颗种植修复参考 [Mayo Clinic 种植牙手术说明](https://www.mayoclinic.org/tests-procedures/dental-implant-surgery/about/pac-20384622)和 [Leeds Teaching Hospitals 种植治疗说明](https://www.leedsth.nhs.uk/patients/resources/dental-implants/)。本例采用一期愈合，复查后再完成修复，与拔牙示例各自独立。软组织开口、骨内预备及骨结合为简化示意，基台配色用于区分部件。

病损、去除和充填均由几何函数生成。器械、牙槽骨与牙龈使用简化造型。三处去龋目标、根管引线、动画时长和颜色仅用于交互，不能作为操作顺序、角度、剂量、工作长度或疗效的依据。检查、疼痛管理、测长、影像复核和随访均为教学提示或模型动画。没有真实病历、诊断功能或可用的临床测量值。每颗牙的治疗过程是一个示范，不代表该牙位都需要或适合同一种修复方式。

## 原创恒牙系列与全口模型

32 个牙位来自 16 个独立的示意设计及其左右镜像，编号遵循 [FDI 双位数牙位图](https://adpa.com.au/common/Uploaded%20files/ADPA%20Files/CPD%40Home/Webinars/CPD%40HOME%20-%20Record%20Keeping%202022.pdf#page=23)。每一对共用基础形态，左右方向按牙位调整。全口展示按弧线近似排布，牙龈为示意。未模拟真实牙槽窝、牙周膜、咬合接触或颞下颌关节运动。牙根、牙尖、根管与髓角数量均描述画面中的具体例子，非所有成年人的固定解剖。上颌第三磨牙示例为融合根，下颌第三磨牙示例为弯曲双根，均按萌出状态展示。

主要参考 [NCBI Bookshelf 的恒牙解剖概述](https://www.ncbi.nlm.nih.gov/books/NBK570590/)、[前磨牙根和根管变异研究](https://pubmed.ncbi.nlm.nih.gov/38835024/) 和[恒牙根管形态研究](https://pubmed.ncbi.nlm.nih.gov/27883205/)。未从这些资料提取图片或网格。单牙的造型、颜色和尺寸经过简化，牙冠统一朝上。内部组织均为教学表达，未依据患者影像逐个重建。
