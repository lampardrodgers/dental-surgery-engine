import SwiftUI

struct StudyGuide: View {
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Text("模型、颜色、器械与操作过程均为教学示意，不能用于诊断、治疗决策、手术规划或临床操作考核。")
                        .font(.subheadline).foregroundStyle(.secondary)
                } header: {
                    Text("牙齿实验室 · " + (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? ""))
                }
                Section("观察牙齿") {
                    tip("选择牙位", "viewfinder", "点左上角牙名，旋转牙位图并点选牙齿或编号，或切换到「列表」按牙号、名称查找。下次会打开上次使用的视图。左右按患者自身方向标记。演示中换牙会保留当前步骤。")
                    tip("移动模型", "hand.draw", "单指拖动旋转，双指捏合缩放、同时拖动平移。点回转箭头复位。左上角的双箭头可切换全屏。")
                    tip("组织和标注", "square.3.layers.3d", "轻点牙齿、标注或组织名称，下方会就地显示说明和透明度滑杆。再点一次、点空白处或点叉号可取消。上下拖动把手，慢拖可以停在中间。点准星独显，点眼睛切换显隐。")
                    tip("查看内部", "cube", "解剖沿根管开窗，剖切可切换正、侧、横三个平面。透视用透明叠加显示组织。拆解可分开各层，血管和神经跟随牙髓移动。")
                }
                Section("演示和练习") {
                    tip("切换流程版本", "rectangle.split.2x1", "简化版保留原版操作，完整版加入检查、准备和复查等步骤。切换时会暂停并尽量对齐当前操作。两版练习在本次使用中分别保留进度，存档记录当前版本。")
                    tip("选择示例", "list.number", "点病例名称切换示例。拖动时间轴可查看中间状态，点编号列表按章节跳到具体步骤。进入后可播放或接手练习。橙色标记指向病变，青绿色标记指向操作点。点气泡收起说明，点标签查看组织或材料名称。")
                    tip("全屏播放", "play.circle", "点左上角双箭头进入或退出全屏，演示会保持当前进度。点进度条左侧的时间按钮可暂停并回到开头，保留当前版本和倍速。")
                    tip("对比与跟随", "rectangle.split.2x1", "点分栏图标可与健康牙或治疗前的画面对照。手动调整镜头后自动跟随会暂停，点准星恢复。")
                    tip("动手练习", "hand.tap", "六套手术演示均可中途接手。按住蓝色编号或引线另一端的光点，松手暂停。绿色进度环转满后换下一个。剖切或拆解后点「定位器械」继续。")
                    tip("拔牙与种植牙", "square.3.layers.3d", "这是两个独立示例。拔牙后可以看到空出的牙槽窝逐渐愈合。种植牙从已愈合的缺牙区开始。安装牙冠后，点「拆解」分别看牙冠、基台、种植体和牙槽骨。")
                    tip("观察步骤", "checkmark.circle", "检查、影像复核与随访等环节需要先读提示、观察模型，再点「确认并继续」。每套示例只展示一种治疗路径。")
                    tip("自由去除", "pencil.tip", "在手术演示中选择「自由去除」。轻点牙体去除一处，打开连续牙钻后拖动去除，双指可以缩放和平移。撤销按整笔计算。每颗牙在本次使用期间分别保留记录。")
                }
                Section("存档与离线使用") {
                    tip("保存和恢复", "folder", "最近一次演示自动保存在本机，重新打开时暂停在保存位置。需要保留多个进度或换设备时，在「更多操作」中保存和载入 JSON。每个文件只保存当前牙位。")
                    tip("图片和模型", "square.and.arrow.up", "截图只保留模型画面或诊所。导出 GLB 可获得预制的分层模型。全部模型随 App 安装，浏览和练习不需要联网。")
                }
                Section("参考资料") {
                    NavigationLink("标本、教学依据与限制") { ReferenceText(file: "Sources.md", title: "资料与来源") }
                    NavigationLink("第三方软件许可") { ReferenceText(file: "ThirdParty.txt", title: "软件许可") }
                }
            }
            .navigationTitle("操作说明")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("完成") { dismiss() } } }
        }
    }

    private func tip(_ title: String, _ icon: String, _ text: String) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Label(title, systemImage: icon).font(.headline)
            Text(text).font(.subheadline).foregroundStyle(.secondary).lineSpacing(3)
        }.padding(.vertical, 3)
    }
}

private struct ReferenceText: View {
    let file: String
    let title: String
    var body: some View {
        let url = Bundle.main.bundleURL.appending(path: file)
        let content = (try? String(contentsOf: url, encoding: .utf8)) ?? "无法读取资料。"
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if file.hasSuffix(".md") {
                    ForEach(Array(content.split(separator: "\n").enumerated()), id: \.offset) { _, line in
                        if line.hasPrefix("#") {
                            Text(String(line.drop(while: { $0 == "#" || $0 == " " }))).font(.headline)
                        } else {
                            Text(LocalizedStringKey(String(line))).font(.subheadline).lineSpacing(3)
                        }
                    }
                } else {
                    Text(verbatim: content).font(.footnote)
                }
            }.textSelection(.enabled).padding()
        }
        .navigationTitle(title).navigationBarTitleDisplayMode(.inline)
    }
}
