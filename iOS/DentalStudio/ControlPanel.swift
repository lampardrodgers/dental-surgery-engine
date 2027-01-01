import SwiftUI

struct ControlPanel: View {
    @Environment(Studio.self) private var studio
    @Environment(Workspace.self) private var workspace
    @State private var contentHeight: CGFloat = 54
    let wide: Bool
    let compact: Bool
    let available: CGSize
    private var state: StudioState { studio.state }

    var body: some View {
        let maxHeight = max(138, available.height - (state.isModel ? 372 : 292))
        let shape = UnevenRoundedRectangle(topLeadingRadius: 23, bottomLeadingRadius: wide ? 23 : 0,
                                          bottomTrailingRadius: wide ? 23 : 0, topTrailingRadius: 23,
                                          style: .continuous)
        VStack(spacing: 0) {
            ScrollView(.vertical) {
                VStack(spacing: 8) {
                    if let arch = state.arch {
                        ArchPanel(arch: arch, wide: wide)
                    } else if state.touring {
                        ClinicPanel(wide: wide)
                    } else {
                        if compact && (state.view == .section || state.view == .explode) {
                            SectionControls()
                            Divider()
                        }
                        if !state.isTeaching {
                            LayerPanel(wide: wide && !compact, tablet: !wide && available.width >= 700,
                                       narrow: compact || available.width < 354)
                        } else if let lesson = studio.lesson {
                            if let exercise = state.practice {
                                PracticePanel(lesson: lesson, exercise: exercise, wide: wide && !compact)
                            } else if state.editing {
                                DrillPanel()
                            } else if let playback = state.playback {
                                PlaybackPanel(lesson: lesson, playback: playback, compact: compact)
                            }
                        }
                        if !compact && (state.view == .section || state.view == .explode) {
                            Divider()
                            SectionControls()
                        }
                        if wide && !compact && state.isTeaching, let lesson = studio.lesson, !lesson.manual {
                            Divider().padding(.vertical, 4)
                            StageList(lesson: lesson)
                        }
                    }
                }
                .padding(.horizontal, compact ? 12 : 16)
                .padding(.top, state.isTeaching || !state.isModel || wide ? 10 : 4)
                .padding(.bottom, state.isModel ? 5 : 12)
                .frame(maxWidth: .infinity)
                .onGeometryChange(for: CGFloat.self) { ceil($0.size.height) } action: { contentHeight = $0 }
            }
            .scrollBounceBehavior(.basedOnSize)
            .frame(height: wide ? nil : min(contentHeight, maxHeight))
            if state.isModel {
                Divider().padding(.horizontal, 12)
                ProjectionBar(compact: compact)
            }
        }
        .background {
            shape.fill(Color.studioPanel)
                .shadow(color: .black.opacity(0.065), radius: 14, y: -3)
                .ignoresSafeArea(.container, edges: wide ? [] : .bottom)
        }
        .padding(.trailing, wide ? 8 : 0)
        .padding(.bottom, wide ? 8 : 0)
    }
}

struct ProjectionBar: View {
    @Environment(Studio.self) private var studio
    let compact: Bool

    var body: some View {
        HStack(spacing: 3) {
            ForEach(Projection.allCases) { view in
                let selected = studio.state.view == view
                Button {
                    studio.send("view", view.rawValue)
                } label: {
                    VStack(spacing: 4) {
                        Image(systemName: view.icon)
                            .font(.system(size: compact ? 17 : 19, weight: .medium))
                            .frame(height: compact ? 18 : 21)
                        Text(view.title)
                            .font(.caption.weight(selected ? .semibold : .medium))
                            .lineLimit(1).minimumScaleFactor(0.72)
                    }
                    .foregroundStyle(selected ? Color.accentColor : Color.secondary)
                    .frame(maxWidth: .infinity, minHeight: compact ? 45 : 53)
                    .background(selected ? Color.accentColor.opacity(0.12) : .clear,
                                in: RoundedRectangle(cornerRadius: 15, style: .continuous))
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(selected ? .isSelected : [])
                .accessibilityIdentifier("view." + view.rawValue)
            }
        }
        .padding(.horizontal, 9)
        .padding(.vertical, compact ? 4 : 7)
    }
}

struct LayerPanel: View {
    @Environment(Studio.self) private var studio
    @Environment(Workspace.self) private var workspace
    @Environment(\.dynamicTypeSize) private var typeSize
    let wide: Bool
    let tablet: Bool
    let narrow: Bool
    private var state: StudioState { studio.state }
    private var expanded: Bool { workspace.expanded || wide || tablet }
    private var columns: Int {
        if narrow || typeSize.isAccessibilitySize { return 1 }
        if tablet { return typeSize > .xLarge ? 3 : 4 }
        return typeSize > .xLarge ? 1 : 2
    }

    var body: some View {
        VStack(spacing: 4) {
            if !wide && !tablet { handle }
            else {
                HStack {
                    Label("组织图层", systemImage: "square.3.layers.3d")
                        .font(.headline).foregroundStyle(.tint)
                    Spacer()
                    if wide { restoreAll }
                    if tablet, !state.worn, let tooth = studio.tooth {
                        Text(tooth.description).font(.footnote).foregroundStyle(.secondary)
                    }
                }
            }
            if expanded {
                if wide {
                    ForEach(studio.catalogue.layers) { layer in
                        LayerRow(tissue: layer)
                    }
                } else {
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: columns), spacing: 1) {
                        ForEach(studio.catalogue.layers) { layer in
                            LayerRow(tissue: layer)
                            if columns == 1 && layer.id == state.pinned { TissueDetail(tissue: layer) }
                        }
                        restoreAll
                    }
                }
            }
            if let selected = studio.selectedLayer, !expanded || wide || columns > 1 {
                TissueDetail(tissue: selected)
            } else if wide && !state.worn, let tooth = studio.tooth {
                Text(tooth.description).font(.subheadline).foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity, alignment: .leading).padding(.top, 8)
            }
        }
    }

    private var restoreAll: some View {
        Button("全部显示", systemImage: "eye") { studio.send("all") }
            .font(.subheadline.weight(.medium)).frame(minHeight: 40)
            .accessibilityIdentifier("layers.all")
    }

    private var handle: some View {
        Button {
            workspace.expanded.toggle()
        } label: {
            VStack(spacing: 2) {
                Capsule().fill(.tertiary).frame(width: 35, height: 4)
                HStack(spacing: 8) {
                    Image(systemName: "square.3.layers.3d").foregroundStyle(.tint)
                    Text("组织图层").font(.headline)
                    Spacer()
                    if !expanded {
                        HStack(spacing: -3) {
                            ForEach(studio.catalogue.layers) { tissue in
                                Circle().fill(tissue.swatch.gradient)
                                    .overlay(Circle().stroke(Color.studioPanel, lineWidth: 1.5))
                                    .frame(width: 16, height: 16)
                                    .opacity(state.opacity[tissue.id] > 0 ? 1 : 0.17)
                            }
                        }
                    }
                    Image(systemName: expanded ? "chevron.down" : "chevron.up")
                        .font(.footnote.weight(.semibold)).foregroundStyle(.secondary)
                }
                .frame(minHeight: 40).padding(.horizontal, 3)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(expanded ? "收起组织图层" : "展开组织图层")
        .accessibilityIdentifier("layers.toggle")
        .simultaneousGesture(DragGesture(minimumDistance: 12).onEnded { gesture in
            if abs(gesture.translation.height) > 15 { workspace.expanded = gesture.translation.height < 0 }
        })
    }
}

private struct LayerRow: View {
    @Environment(Studio.self) private var studio
    let tissue: Tissue
    var body: some View {
        let id = tissue.id
        let selected = studio.state.pinned == id
        let shown = studio.state.opacity[id] > 0
        let solo = studio.state.solo == id
        HStack(spacing: 0) {
            Button {
                studio.send("select", id)
            } label: {
                HStack(spacing: 6) {
                    Circle().fill(tissue.swatch.gradient)
                        .overlay(Circle().strokeBorder(.black.opacity(0.09)))
                        .frame(width: 14, height: 14)
                    Text(tissue.name).font(.subheadline.weight(.medium))
                        .lineLimit(1).minimumScaleFactor(0.65)
                }.padding(.leading, 6)
                    .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                    .contentShape(Rectangle())
            }
            .opacity(shown ? 1 : 0.45)
            .accessibilityIdentifier("layer.\(id)")
            .accessibilityAddTraits(selected ? .isSelected : [])
            Button { studio.send("solo", id) } label: {
                Image(systemName: "scope").frame(width: 39, height: 44).contentShape(Rectangle())
                    .foregroundStyle(solo ? Color.accentColor : .secondary)
            }
            .accessibilityLabel((solo ? "取消独显" : "单独查看") + tissue.name)
            .accessibilityIdentifier("solo.\(id)")
            Button { studio.send("visible", id) } label: {
                Image(systemName: shown ? "eye" : "eye.slash")
                    .frame(width: 40, height: 44).contentShape(Rectangle())
                    .foregroundStyle(shown ? .secondary : .tertiary)
            }
            .accessibilityLabel((shown ? "隐藏" : "显示") + tissue.name)
            .accessibilityIdentifier("visible.\(id)")
        }
        .font(.subheadline)
        .buttonStyle(.plain)
        .background(selected ? Color.orange.opacity(0.12) : solo ? Color.accentColor.opacity(0.1) : .clear,
                    in: RoundedRectangle(cornerRadius: 12))
    }
}

private struct TissueDetail: View {
    @Environment(Studio.self) private var studio
    let tissue: Tissue

    var body: some View {
        let value = 1 - studio.state.opacity[tissue.id]
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 10) {
                Text(tissue.name + "透明度").font(.subheadline.weight(.semibold))
                ControlSlider("透明度", value: value, action: "transparency")
                PercentLabel(value: value)
                Button { studio.send("select", tissue.id) } label: {
                    Image(systemName: "xmark.circle.fill").foregroundStyle(.secondary).frame(width: 30, height: 40)
                }
                .accessibilityLabel("取消选择")
            }
            Text(tissue.detail).font(.footnote).foregroundStyle(.secondary)
                .fixedSize(horizontal: false, vertical: true)
        }.padding(.horizontal, 4).padding(.bottom, 5)
    }
}

private struct SectionControls: View {
    @Environment(Studio.self) private var studio
    var body: some View {
        let state = studio.state
        let cutting = state.view == .section
        VStack(spacing: 2) {
            if cutting {
                Picker("切面方向", selection: Binding(get: { state.axis }, set: { studio.send("axis", $0) })) {
                    Text("正切").tag(0)
                    Text("侧切").tag(1)
                    Text("横切").tag(2)
                }.pickerStyle(.segmented).accessibilityIdentifier("section.axis")
            }
            HStack(spacing: 10) {
                let label = cutting ? "切面位置" : "拆解间距"
                Text(label).font(.subheadline)
                ControlSlider(label, value: state.amount, action: "amount", range: (cutting ? -1 : 0)...1)
                PercentLabel(value: state.amount)
            }
        }
    }
}

struct PercentLabel: View {
    let value: Double
    var body: some View {
        Text("\(Int((value * 100).rounded()))%")
            .monospacedDigit().font(.footnote.weight(.medium))
            .foregroundStyle(.tint).frame(minWidth: 40, alignment: .trailing)
    }
}

/// Keep the thumb under the finger while WebKit renders a slower frame.
struct ControlSlider: View {
    @Environment(Studio.self) private var studio
    @State private var draft: Double?
    let title: String
    let value: Double
    let action: String
    let range: ClosedRange<Double>
    let step: Double

    init(_ title: String, value: Double, action: String, range: ClosedRange<Double> = 0...1, step: Double = 0.01) {
        self.title = title
        self.value = value
        self.action = action
        self.range = range
        self.step = step
    }

    var body: some View {
        Slider(value: Binding(
            get: { min(range.upperBound, max(range.lowerBound, draft ?? value)) },
            set: { draft = $0; studio.send(action, $0) }
        ), in: range, step: step, onEditingChanged: { editing in
            if editing && action == "time" { studio.send("pause") }
            if !editing { draft = nil }
        })
        .accessibilityLabel(title)
        .accessibilityIdentifier("slider." + action)
    }
}
