import SwiftUI

struct ControlPanel: View {
    @Environment(Studio.self) private var studio
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var contentHeight: CGFloat = 78
    let wide: Bool
    let compact: Bool
    let available: CGSize
    private var state: StudioState { studio.state }

    var body: some View {
        // Reserve another line for the inspector at larger text sizes so the
        // last layer is not clipped by the view switcher on a short phone.
        let reserve: CGFloat = typeSize > .large && !state.isTeaching ? 346 : 372
        let maxHeight = max(138, available.height - (state.isModel ? reserve : 292))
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
                    if !selected { studio.send("view", view.rawValue) }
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
    private var collapsible: Bool { !wide && !tablet }
    private var expanded: Bool { !collapsible || workspace.expanded }

    private var columns: Int {
        if wide || narrow || typeSize.isAccessibilitySize { return 1 }
        if tablet { return typeSize > .xLarge ? 3 : 4 }
        return 2
    }

    var body: some View {
        VStack(spacing: 4) {
            inspector
            if expanded {
                LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: columns), spacing: 2) {
                    ForEach(studio.catalogue.layers) { layer in LayerRow(tissue: layer) }
                    Button("全部显示", systemImage: "eye") { studio.send("all") }
                        .font(.subheadline.weight(.medium)).frame(minHeight: 44)
                        .accessibilityIdentifier("layers.all")
                }
            }
        }
    }

    // The same two rows host the hint and the active tissue. In particular,
    // a pick never adds a view below the grid or changes the WebGL viewport.
    private var inspector: some View {
        VStack(spacing: 0) {
            if collapsible {
                Capsule().fill(.tertiary).frame(width: 35, height: 4)
            }
            HStack(spacing: 6) {
                if collapsible {
                    Button { workspace.expanded.toggle() } label: {
                        HStack(spacing: 5) {
                            heading
                            Image(systemName: expanded ? "chevron.down" : "chevron.up")
                                .font(.caption.bold()).foregroundStyle(.secondary)
                        }
                        .frame(height: 44)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(expanded ? "收起组织图层" : "展开组织图层")
                    .accessibilityIdentifier("layers.toggle")
                } else {
                    heading
                }
                if let tissue = studio.selectedLayer {
                    opacityEditor(tissue)
                } else {
                    swatches
                }
            }
            .frame(height: 44)
            context
                .font(.footnote)
                .lineLimit(narrow || typeSize > .large ? 2 : 1, reservesSpace: true)
                .minimumScaleFactor(0.78)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.bottom, 5)
        }
        .padding(.horizontal, 3)
        .contentShape(Rectangle())
        .simultaneousGesture(DragGesture(minimumDistance: 14).onEnded { gesture in
            let delta = gesture.translation
            if collapsible && abs(delta.height) > max(18, abs(delta.width) * 1.5) {
                workspace.expanded = delta.height < 0
            }
        })
    }

    private var heading: some View {
        let shortTitle = narrow || (!tablet && typeSize > .large)
        return HStack(spacing: 6) {
            if !shortTitle || typeSize <= .xLarge {
                Image(systemName: "square.3.layers.3d").foregroundStyle(.tint)
            }
            Text(shortTitle ? "图层" : "组织图层")
        }
        .font(.subheadline.weight(.semibold))
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
        .lineLimit(1).minimumScaleFactor(0.74)
        .fixedSize(horizontal: true, vertical: false)
    }

    @ViewBuilder private var swatches: some View {
        let summary = HStack(spacing: -3) {
            ForEach(studio.catalogue.layers) { tissue in
                Circle().fill(tissue.swatch.gradient)
                    .overlay(Circle().stroke(Color.studioPanel, lineWidth: 1.5))
                    .frame(width: 17, height: 17)
                    .opacity(state.opacity[tissue.id] > 0 ? 1 : 0.18)
            }
        }
        .frame(maxWidth: .infinity, minHeight: 44, alignment: .trailing)
        .contentShape(Rectangle())
        if collapsible {
            Button { workspace.expanded.toggle() } label: { summary }
                .buttonStyle(.plain).accessibilityHidden(true)
        } else {
            summary.accessibilityHidden(true)
        }
    }

    private func opacityEditor(_ tissue: Tissue) -> some View {
        let value = 1 - state.opacity[tissue.id]
        return HStack(spacing: 4) {
            if !narrow || typeSize <= .xLarge {
                Text("透明度").font(.caption).foregroundStyle(.secondary)
                    .lineLimit(1).minimumScaleFactor(0.7)
                    .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
            }
            ControlSlider(tissue.name + "透明度", value: value, action: "transparency")
                .frame(minWidth: 76)
                .id(tissue.id)
            PercentLabel(value: value)
                .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
            Button { studio.send("select", tissue.id) } label: {
                Image(systemName: "xmark.circle.fill").foregroundStyle(.secondary)
                    .frame(width: 38, height: 44).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("取消选择")
            .accessibilityIdentifier("layers.clear")
        }
    }

    @ViewBuilder private var context: some View {
        if let tissue = studio.selectedLayer {
            HStack(spacing: 6) {
                Circle().fill(tissue.swatch.gradient).frame(width: 10, height: 10)
                Text(tissue.name).fontWeight(.semibold).foregroundStyle(.primary)
                    .fixedSize(horizontal: true, vertical: false)
                Text(tissue.detail).foregroundStyle(.secondary)
            }
            .accessibilityElement(children: .combine)
            .accessibilityIdentifier("layers.selection")
        } else {
            Text(instruction).foregroundStyle(.secondary)
        }
    }

    private var instruction: String {
        if wide || tablet, !state.worn, let tooth = studio.tooth { return tooth.description }
        if expanded { return "点名称查看组织，准星独显，眼睛切换显隐。" }
        switch state.view {
        case .whole: return "轻点牙齿查看组织，向上滑动展开图层。"
        case .anatomy: return "轻点组织或标注查看详情，再点一次取消。"
        case .section: return "切换切面方向，拖动滑杆查看不同深度。"
        case .xray: return "轻点组织调整透明度，观察内部结构。"
        case .explode: return "拖动滑杆分开各层，轻点组织查看详情。"
        }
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
    @State private var revision = 0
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
            set: { sample in
                draft = sample
                revision += 1
                let latest = revision
                studio.send(action, sample) {
                    // The user may already have moved the thumb again while
                    // the renderer was acknowledging an earlier sample.
                    if revision == latest { draft = nil }
                }
            }
        ), in: range, step: step, onEditingChanged: { editing in
            if editing && action == "time" { studio.send("pause") }
        })
        .accessibilityLabel(title)
        .accessibilityIdentifier("slider." + action)
    }
}
