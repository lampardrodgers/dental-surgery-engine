import SwiftUI

struct StudioHeader: View {
    @Environment(Studio.self) private var studio
    @Environment(Workspace.self) private var workspace
    @AppStorage("toothPicker.prefersList") private var prefersList = false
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

    private func showTeeth(list: Bool) {
        prefersList = list
        if list {
            // Open the list immediately, even before the arch has ever loaded.
            if state.arch == nil { studio.send("suspend") }
            workspace.showingToothList = true
        } else if state.arch != nil {
            workspace.showingToothList = false
        } else {
            studio.send("atlas")
        }
    }

    private func cancelPicker() {
        if state.arch != nil {
            studio.send("atlas") { workspace.showingToothList = false }
        } else {
            workspace.showingToothList = false
        }
    }

    private var pickerBar: some View {
        HStack(spacing: 8) {
            Button(action: cancelPicker) {
                Text("取消").font(.body.weight(.medium))
                    .frame(minWidth: 54, minHeight: 44).contentShape(Rectangle())
            }.accessibilityIdentifier("arch.back")
            Spacer(minLength: 0)
            Picker("选择牙位", selection: Binding(
                get: { workspace.showingToothList },
                set: { showTeeth(list: $0) }
            )) {
                Text("牙位图").tag(false)
                Text("列表").tag(true)
            }
            .pickerStyle(.segmented)
            .frame(maxWidth: 246)
            .accessibilityIdentifier("tooth.layout")
            Spacer(minLength: 0)
            Color.clear.frame(width: 54, height: 1).allowsHitTesting(false)
        }
        .accessibilityAction(.escape, cancelPicker)
    }

    var body: some View {
        VStack(spacing: compact ? 2 : 8) {
            HStack(spacing: compact ? 6 : 12) {
                if state.arch != nil || workspace.showingToothList {
                    pickerBar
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
                        Button { showTeeth(list: prefersList) } label: {
                            ToothTitle(tooth: state.worn ? nil : studio.tooth, compact: compact, selectable: true)
                        }
                        .buttonStyle(.plain)
                        .accessibilityHint("打开牙位图或列表，切换牙齿")
                        .accessibilityIdentifier("studio.tooth")
                    }
                    Spacer(minLength: 0)
                    if horizontal {
                        modePicker.frame(maxWidth: 360)
                        Spacer(minLength: 0)
                    }
                    more
                }
            }
            .frame(minHeight: 44)
            if !horizontal && state.isModel && !workspace.showingToothList { modePicker }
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
                .frame(width: 44, height: 44).contentShape(Circle()).floatingSurface()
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
                .background(.studioTint, in: RoundedRectangle(cornerRadius: 15, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 15, style: .continuous)
                    .strokeBorder(.white.opacity(0.36), lineWidth: 1))
                .shadow(color: .indigo.opacity(0.17), radius: 6, y: 3)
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
