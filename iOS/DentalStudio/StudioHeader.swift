import SwiftUI

struct StudioHeader: View {
    @Environment(Studio.self) private var studio
    @Environment(Workspace.self) private var workspace
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var pendingMode: StudioMode?
    let horizontal: Bool
    let compact: Bool

    private var state: StudioState { studio.state }

    private var modePicker: some View {
        Picker("学习模式", selection: Binding(
            get: { state.module }, set: { mode in
                guard mode != state.module else { return }
                if let practice = state.practice, !practice.completed, practice.progress > 0 {
                    pendingMode = mode
                } else {
                    studio.send("module", mode.rawValue)
                }
            }
        )) {
            ForEach(StudioMode.allCases) { mode in Text(mode.title).tag(mode) }
        }
        .pickerStyle(.segmented)
        .accessibilityIdentifier("studio.mode")
        .alert("退出当前练习？", isPresented: Binding(
            get: { pendingMode != nil }, set: { if !$0 { pendingMode = nil } }
        ), presenting: pendingMode) { destination in
            Button("退出并切换", role: .destructive) {
                studio.send("module", destination.rawValue)
            }
            Button("继续练习", role: .cancel) {}
        } message: { destination in
            Text("切换到「\(destination.title)」后，未完成的操作不会保留。")
        }
    }

    var body: some View {
        VStack(spacing: compact ? 2 : 8) {
            HStack(spacing: compact ? 6 : 12) {
                if state.arch != nil {
                    Button { studio.send("atlas") } label: {
                        Label("返回单牙", systemImage: "chevron.backward")
                            .font(.subheadline.weight(.medium))
                    }.accessibilityIdentifier("arch.back")
                    Spacer()
                    Text("全口牙弓").font(.headline)
                    Spacer()
                    Button("选牙位") { workspace.present(.teeth, studio: studio) }
                        .font(.subheadline.weight(.semibold)).accessibilityIdentifier("arch.teeth")
                } else if state.touring {
                    Button { studio.send("tour") } label: {
                        Label("回到牙齿", systemImage: "chevron.backward")
                    }.accessibilityIdentifier("tour.back")
                    Spacer()
                    Text("三维诊所").font(.headline)
                    Spacer()
                    Button { workspace.capture(studio) } label: {
                        Label("保存图片", systemImage: "camera").labelStyle(.iconOnly)
                            .frame(width: 44, height: 44)
                    }.disabled(workspace.preparingImage)
                } else {
                    if state.practice != nil {
                        ToothTitle(tooth: studio.tooth, compact: compact)
                    } else {
                        Button { workspace.present(.teeth, studio: studio) } label: {
                            ToothTitle(tooth: state.worn ? nil : studio.tooth, compact: compact, selectable: true)
                        }
                        .buttonStyle(.plain)
                        .accessibilityIdentifier("studio.tooth")
                    }
                    Spacer(minLength: 0)
                    if horizontal {
                        modePicker.frame(maxWidth: 360)
                        Spacer(minLength: 0)
                    }
                    if state.practice == nil {
                        Button { studio.send("atlas") } label: {
                            let label = Label("牙弓", systemImage: "viewfinder")
                                .font(.subheadline.weight(.semibold))
                            if typeSize > .xLarge && (!horizontal || compact) {
                                label.labelStyle(.iconOnly).frame(minWidth: 28, minHeight: 29)
                            } else {
                                label.labelStyle(.titleAndIcon).fixedSize()
                            }
                        }
                        .buttonStyle(.bordered).buttonBorderShape(.capsule)
                        .accessibilityLabel("全口牙弓").accessibilityIdentifier("studio.atlas")
                    }
                    more
                }
            }
            .frame(minHeight: 44)
            if !horizontal && state.isModel { modePicker }
        }
        .padding(.horizontal, compact ? 8 : 16)
        .padding(.top, compact ? 1 : 5)
        .padding(.bottom, compact ? 3 : 6)
    }

    private var more: some View {
        Menu {
            Section {
                Button("保存图片", systemImage: "camera") { workspace.capture(studio) }
                    .disabled(workspace.preparingImage)
                Button("保存当前演示", systemImage: "square.and.arrow.down") { workspace.save(studio) }
                Button("载入演示", systemImage: "folder") {
                    studio.send("suspend")
                    workspace.importing = true
                }
                Button("导出模型", systemImage: "cube.box") { workspace.present(.models, studio: studio) }
            }
            Section {
                Button("三维诊所", systemImage: "building.2") { studio.send("tour") }
                    .disabled(!state.clinic)
                Toggle(isOn: Binding(get: { state.plain }, set: { _ in studio.send("plain") })) {
                    Label("白色背景", systemImage: "rectangle")
                }.disabled(!state.clinic)
                Menu("调整视角", systemImage: "magnifyingglass") {
                    Button("放大", systemImage: "plus.magnifyingglass") { studio.send("zoomIn") }
                        .disabled(state.zoom >= 5)
                    Button("缩小", systemImage: "minus.magnifyingglass") { studio.send("zoomOut") }
                        .disabled(state.zoom <= 0.56)
                    Button("复位视角", systemImage: "arrow.counterclockwise") { studio.send("reset") }
                }
            }
            Button("操作说明与资料", systemImage: "questionmark.circle") { workspace.present(.guide, studio: studio) }
        } label: {
            Image(systemName: "ellipsis").font(.headline)
                .frame(width: 44, height: 44).contentShape(Circle())
        }
        .foregroundStyle(.primary)
        .accessibilityLabel("更多操作")
        .accessibilityIdentifier("studio.more")
    }
}

struct ToothTitle: View {
    let tooth: Tooth?
    var compact = false
    var selectable = false

    var body: some View {
        HStack(spacing: 10) {
            Text(tooth.map { String($0.id) } ?? "CT")
                .font(.system(compact ? .headline : .title3, design: .rounded).weight(.bold))
                .monospacedDigit()
                .lineLimit(1).minimumScaleFactor(0.5)
                .foregroundStyle(.white)
                .frame(width: compact ? 36 : 42, height: compact ? 36 : 42)
                .background(LinearGradient(colors: [Color(red: 0.25, green: 0.65, blue: 1),
                                                     Color(red: 0.10, green: 0.36, blue: 0.94)],
                                           startPoint: .topLeading, endPoint: .bottomTrailing),
                            in: RoundedRectangle(cornerRadius: 13, style: .continuous))
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 5) {
                    Text(tooth?.name ?? "三根磨牙标本")
                        .font(compact ? .subheadline.weight(.semibold) : .headline)
                    if selectable {
                        Image(systemName: "chevron.down").font(.caption2.bold()).foregroundStyle(.secondary)
                    }
                }
                if !compact {
                    if let tooth {
                        let full = tooth.features.joined(separator: " · ")
                        ViewThatFits(in: .horizontal) {
                            Text(full).fixedSize()
                            Text(tooth.features.prefix(2).joined(separator: " · "))
                        }
                        .font(.caption).foregroundStyle(.secondary)
                        .accessibilityLabel(full)
                    } else {
                        Text("显微 CT · 仅供结构观察").font(.caption).foregroundStyle(.secondary)
                    }
                }
            }
            .lineLimit(1).minimumScaleFactor(0.76)
        }
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}
