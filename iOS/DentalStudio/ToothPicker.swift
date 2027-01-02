import SwiftUI

struct ToothPicker: View {
    @Environment(Studio.self) private var studio
    @Environment(Workspace.self) private var workspace
    @State private var query = ""
    @State private var quadrant = 3
    private var selected: Int { studio.state.arch?.current ?? (studio.state.worn ? 0 : studio.state.tooth) }
    private var term: String { query.trimmingCharacters(in: .whitespacesAndNewlines) }

    private var teeth: [Tooth] {
        studio.catalogue.teeth.filter { tooth in
            term.isEmpty ? tooth.id / 10 == quadrant :
                tooth.title.localizedStandardContains(term) || (term == "智齿" && tooth.id % 10 == 8)
        }
    }

    private var showsSpecimen: Bool {
        term.isEmpty || "显微 CT 三根磨牙标本".localizedStandardContains(term)
    }

    private func choose(_ id: Int) {
        studio.send("tooth", id) { workspace.showingToothList = false }
    }

    var body: some View {
        VStack(spacing: 0) {
            ToothSearch(text: $query)
                .padding(.horizontal, 8)
            List {
                if term.isEmpty {
                    Section {
                        Picker("选择象限", selection: $quadrant) {
                            Text("右上").tag(1)
                            Text("左上").tag(2)
                            Text("左下").tag(3)
                            Text("右下").tag(4)
                        }
                        .pickerStyle(.segmented).accessibilityIdentifier("tooth.quadrant")
                    } footer: {
                        Text("FDI 编号按患者自身左右标记。")
                    }
                    .listRowInsets(EdgeInsets()).listRowBackground(Color.clear)
                }
                Section {
                    ForEach(teeth) { tooth in
                        Button { choose(tooth.id) } label: {
                            HStack(spacing: 12) {
                                Text(String(tooth.id)).font(.headline.monospacedDigit())
                                    .frame(width: 38, height: 38).foregroundStyle(.tint)
                                    .background(Color.accentColor.opacity(0.1), in: RoundedRectangle(cornerRadius: 11))
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(tooth.name).font(.body.weight(.medium))
                                    Text(tooth.features.joined(separator: " · ")).font(.caption).foregroundStyle(.secondary)
                                }
                                Spacer()
                                if tooth.id == selected { Image(systemName: "checkmark").foregroundStyle(.tint) }
                            }
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain).accessibilityIdentifier("tooth.\(tooth.id)")
                        .accessibilityAddTraits(tooth.id == selected ? .isSelected : [])
                    }
                    if teeth.isEmpty && !showsSpecimen { Text("未找到匹配的牙位").foregroundStyle(.secondary) }
                }
                if showsSpecimen {
                    Section {
                        Button { choose(0) } label: {
                            HStack {
                                Label("三根磨牙标本", systemImage: "viewfinder.circle")
                                Spacer()
                                if selected == 0 { Image(systemName: "checkmark") }
                            }
                        }.accessibilityIdentifier("tooth.scan")
                    } header: {
                        Text("显微 CT 标本")
                    } footer: {
                        Text("仅供结构观察。选择标本会回到「结构探索」。")
                    }
                }
            }
            .onAppear { quadrant = selected == 0 ? 3 : selected / 10 }
            .contentMargins(.top, 10, for: .scrollContent)
            .scrollDismissesKeyboard(.interactively)
            .scrollContentBackground(.hidden)
        }
        .frame(maxWidth: 720)
    }
}

// Keep the system search field beside the list without adding a second
// navigation bar below the shared map/list switch.
private struct ToothSearch: UIViewRepresentable {
    @Binding var text: String

    func makeCoordinator() -> Coordinator { Coordinator(text: $text) }

    func makeUIView(context: Context) -> UISearchBar {
        let bar = UISearchBar()
        bar.searchBarStyle = .minimal
        bar.placeholder = "牙号或名称，如 16、智齿"
        bar.searchTextField.accessibilityIdentifier = "tooth.search"
        bar.delegate = context.coordinator
        return bar
    }

    func updateUIView(_ bar: UISearchBar, context: Context) {
        if bar.text != text { bar.text = text }
    }

    final class Coordinator: NSObject, UISearchBarDelegate {
        @Binding var text: String

        init(text: Binding<String>) { _text = text }

        func searchBar(_ searchBar: UISearchBar, textDidChange searchText: String) {
            text = searchText
        }

        func searchBarSearchButtonClicked(_ searchBar: UISearchBar) {
            searchBar.resignFirstResponder()
        }
    }
}

struct ArchPanel: View {
    @Environment(Studio.self) private var studio
    @Environment(\.dynamicTypeSize) private var typeSize
    let arch: Arch
    let wide: Bool

    var body: some View {
        VStack(spacing: 10) {
            Picker("牙弓视图", selection: Binding(get: { arch.mode }, set: { studio.send("jaw", $0) })) {
                Text("双颌").tag("both")
                Text("上颌").tag("upper")
                Text("下颌").tag("lower")
            }.pickerStyle(.segmented).accessibilityIdentifier("arch.jaw")

            HStack {
                Toggle("牙龈", isOn: Binding(get: { arch.showGums }, set: { _ in studio.send("gum") }))
                    .accessibilityIdentifier("arch.gums")
                Toggle("编号", isOn: Binding(get: { arch.showNumbers }, set: { _ in studio.send("ids") }))
                    .accessibilityIdentifier("arch.ids")
                Spacer()
                Button("复位", systemImage: "arrow.counterclockwise") { studio.send("archReset") }
            }
            .toggleStyle(.button).font(.subheadline.weight(.medium))

            Group {
                if arch.mode == "both" {
                    HStack(spacing: 12) {
                        Text("开合").font(.subheadline)
                        ControlSlider("开合角度", value: arch.angle, action: "angle", range: 0...90, step: 1)
                        Text("\(Int(arch.angle))°").font(.subheadline.monospacedDigit())
                            .frame(minWidth: 35, alignment: .trailing)
                    }
                } else {
                    Label("轻点牙齿或编号，选择要查看的牙位。", systemImage: "hand.tap")
                        .font(.footnote).foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            .frame(minHeight: 44)
            Divider()
            if let tooth = studio.catalogue.tooth(arch.current) {
                ToothTitle(tooth: tooth)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .accessibilityIdentifier("arch.selected")
                Text(tooth.description)
                    .font(.footnote).foregroundStyle(.secondary)
                    .lineLimit(wide || typeSize > .large ? 2 : 1, reservesSpace: true)
                    .minimumScaleFactor(0.82)
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            HStack {
                Button { studio.send("goAnatomy") } label: {
                    Text("看解剖").frame(maxWidth: .infinity)
                }
                .buttonStyle(.bordered).accessibilityIdentifier("arch.anatomy")
                Button { studio.send("goTooth") } label: {
                    Text(studio.state.isTeaching ? "用于演示" : "查看这颗牙").frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent).accessibilityIdentifier("arch.open")
            }.font(.subheadline.weight(.semibold)).controlSize(.large)
            if wide {
                Text("轻点三维牙齿或编号选牙，拖动旋转，双指缩放。正视图左边是患者右侧。")
                    .font(.footnote).foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
    }
}

struct ClinicPanel: View {
    @Environment(Studio.self) private var studio
    let wide: Bool
    var body: some View {
        VStack(spacing: 15) {
            HStack {
                Toggle(isOn: Binding(get: { studio.state.lights }, set: { _ in studio.send("roomLight") })) {
                    Label("检查灯", systemImage: studio.state.lights ? "lightbulb.fill" : "lightbulb")
                }
                .toggleStyle(.button).accessibilityIdentifier("clinic.light")
                Spacer()
                Button("复位诊所", systemImage: "arrow.counterclockwise") { studio.send("roomReset") }
                    .accessibilityIdentifier("clinic.reset")
            }
            Text("拖动环视诊所，双指捏合调整距离。")
                .font(.footnote).foregroundStyle(.secondary)
                .frame(maxWidth: .infinity, alignment: .leading)
            let buttons = wide ? AnyLayout(VStackLayout(spacing: 10)) : AnyLayout(HStackLayout(spacing: 10))
            buttons {
                Button { studio.send("plain") } label: {
                    Text(studio.state.plain ? "使用诊所背景" : "使用白底").frame(maxWidth: .infinity)
                }.buttonStyle(.bordered).accessibilityIdentifier("clinic.background")
                Button { studio.send("tour") } label: {
                    Text("回到牙齿").frame(maxWidth: .infinity)
                }.buttonStyle(.borderedProminent)
            }.controlSize(.large).font(.subheadline.weight(.medium))
        }
    }
}
