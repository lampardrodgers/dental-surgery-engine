import SwiftUI

struct ControlPanel: View {
    @Environment(Studio.self) private var studio
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var contentHeight: CGFloat = 78
    let wide: Bool
    let compact: Bool
    let available: CGSize
    private var state: StudioState { studio.state }
    private var adjustments: Bool { state.view == .section || state.view == .explode }
    private var hasDrawer: Bool { state.isModel && !state.isTeaching && !wide && available.width < 700 }

    var body: some View {
        VStack(spacing: compact ? 5 : 7) {
            Group {
                if hasDrawer {
                    // Direct layout keeps every point of finger motion in this
                    // frame, without waiting for a ScrollView measurement.
                    VStack(spacing: 0) {
                        LayerPanel(wide: false, tablet: false, narrow: available.width < 354,
                                   limit: drawerLimit)
                        if adjustments {
                            Divider().padding(.bottom, 4)
                            SectionControls().padding(.bottom, 7)
                        }
                    }
                    .padding(.horizontal, 13)
                } else if wide && !compact && available.height >= 650 && !typeSize.isAccessibilitySize,
                          state.isModel && state.isTeaching, let lesson = studio.lesson, !lesson.manual {
                    VStack(spacing: 9) {
                        transport(lesson)
                        if adjustments { SectionControls() }
                        Divider()
                        LessonRail(lesson: lesson)
                    }
                    .padding(.horizontal, 15)
                    .padding(.vertical, 12)
                } else {
                    panelContent
                }
            }
            .studioGlass(in: RoundedRectangle(cornerRadius: compact ? 22 : 27, style: .continuous))
            if state.isModel {
                ProjectionBar(compact: compact)
                    .studioGlass(in: Capsule())
            }
        }
        .padding(.horizontal, wide ? 0 : 10)
        .padding(.trailing, wide ? 8 : 0)
        .padding(.bottom, wide ? 7 : 0)
    }

    private var drawerLimit: CGFloat {
        let settings: CGFloat = state.view == .section ? 81 : state.view == .explode ? 44 : 0
        return max(86, available.height - 447 - settings - (typeSize > .large ? 18 : 0))
    }

    @ViewBuilder private func transport(_ lesson: Lesson) -> some View {
        if let exercise = state.practice {
            PracticePanel(lesson: lesson, exercise: exercise, wide: wide && !compact)
        } else if state.editing {
            DrillPanel()
        } else if let playback = state.playback {
            PlaybackPanel(lesson: lesson, playback: playback, compact: compact)
        }
    }

    private var panelContent: some View {
        let maxHeight = max(138, available.height - (state.isModel ? 365 : 284))
        return ScrollView(.vertical) {
            VStack(spacing: 8) {
                if let arch = state.arch {
                    ArchPanel(arch: arch, wide: wide)
                } else if state.touring {
                    ClinicPanel(wide: wide)
                } else {
                    if compact && adjustments {
                        SectionControls()
                        Divider()
                    }
                    if !state.isTeaching {
                        LayerPanel(wide: wide, tablet: !wide, narrow: compact, limit: .infinity)
                    } else if let lesson = studio.lesson {
                        transport(lesson)
                    }
                    if !compact && adjustments {
                        Divider()
                        SectionControls()
                    }
                    if wide && !compact && state.isTeaching, let lesson = studio.lesson, !lesson.manual {
                        Divider().padding(.vertical, 4)
                        StageList(lesson: lesson)
                    }
                }
            }
            .padding(.horizontal, compact ? 12 : 15)
            .padding(.vertical, compact ? 8 : 10)
            .frame(maxWidth: .infinity)
            .onGeometryChange(for: CGFloat.self) { ceil($0.size.height) } action: { contentHeight = $0 }
        }
        .scrollBounceBehavior(.basedOnSize)
        .frame(height: wide ? nil : min(contentHeight, maxHeight))
    }
}

struct ProjectionBar: View {
    @Environment(Studio.self) private var studio
    @Environment(\.accessibilityReduceMotion) private var reduced
    @Namespace private var selector
    let compact: Bool

    var body: some View {
        HStack(spacing: 0) {
            ForEach(Projection.allCases) { view in
                let selected = studio.state.view == view
                Button {
                    if !selected { studio.send("view", view.rawValue) }
                } label: {
                    VStack(spacing: 3) {
                        Image(systemName: view.icon)
                            .font(.system(size: compact ? 17 : 19, weight: selected ? .semibold : .medium))
                            .frame(height: compact ? 18 : 21)
                        Text(view.title)
                            .font(.system(.caption, design: .rounded, weight: selected ? .bold : .medium))
                            .lineLimit(1).minimumScaleFactor(0.72)
                    }
                    .frame(maxWidth: .infinity, minHeight: compact ? 44 : 47)
                    .foregroundStyle(selected ? Color.white : Color.primary.opacity(0.68))
                    .background {
                        if selected {
                            Capsule().fill(.studioTint)
                                .overlay(Capsule().strokeBorder(.white.opacity(0.28), lineWidth: 1))
                                .shadow(color: .indigo.opacity(0.22), radius: 5, y: 2)
                                .matchedGeometryEffect(id: "view", in: selector)
                        }
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(selected ? .isSelected : [])
                .accessibilityIdentifier("view." + view.rawValue)
            }
        }
        .padding(compact ? 3 : 4)
        .animation(reduced ? nil : .snappy(duration: 0.29), value: studio.state.view)
    }
}

struct LayerPanel: View {
    @Environment(Studio.self) private var studio
    @Environment(Workspace.self) private var workspace
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(\.accessibilityReduceMotion) private var reduced
    @GestureState private var touching = false
    @State private var dragOrigin: CGFloat?
    @State private var sliderBounds = CGRect.zero
    @State private var lastDrag: Date = .distantPast
    let wide: Bool
    let tablet: Bool
    let narrow: Bool
    let limit: CGFloat
    private var state: StudioState { studio.state }
    private var collapsible: Bool { !wide && !tablet }
    private var columns: Int {
        if wide || narrow || typeSize.isAccessibilitySize { return 1 }
        if tablet { return typeSize > .xLarge ? 3 : 4 }
        return 2
    }
    private var rows: Int { (studio.catalogue.layers.count + columns) / columns }
    private var naturalHeight: CGFloat { CGFloat(rows) * 46 + 6 }
    private var travel: LayerTravel {
        let height = min(naturalHeight, limit)
        return LayerTravel(height: height, rows: min(rows, max(1, Int(height / 44))))
    }
    private var reveal: CGFloat {
        collapsible ? travel.height * workspace.layerFraction : naturalHeight
    }
    private var expanded: Bool { !collapsible || workspace.layerFraction > 0 }

    var body: some View {
        VStack(spacing: 0) {
            inspector
            if collapsible {
                if limit < naturalHeight {
                    ScrollView { grid }
                        .scrollDisabled(workspace.layerFraction < 1)
                        .frame(height: reveal)
                        .clipped()
                        .allowsHitTesting(reveal > 22)
                        .accessibilityHidden(!expanded)
                } else {
                    grid.frame(height: reveal, alignment: .top).clipped()
                        .allowsHitTesting(reveal > 22)
                        .accessibilityHidden(!expanded)
                        .simultaneousGesture(drag)
                }
            } else {
                grid
            }
        }
    }

    private var grid: some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 5), count: columns), spacing: 2) {
            ForEach(studio.catalogue.layers) { layer in LayerRow(tissue: layer) }
            Button("全部显示", systemImage: "eye") { studio.send("all") }
                .font(.subheadline.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.68)
                .frame(minHeight: 44)
                .accessibilityIdentifier("layers.all")
        }
        .padding(.vertical, 4)
        .fixedSize(horizontal: false, vertical: true)
    }

    private func settle(_ target: CGFloat) {
        withAnimation(reduced ? nil : .spring(duration: 0.33, bounce: 0.09)) {
            workspace.layerFraction = target
        }
    }

    private func toggle() {
        guard dragOrigin == nil, Date().timeIntervalSince(lastDrag) > 0.12 else { return }
        settle(expanded ? 0 : 1)
    }

    // Global coordinates stay fixed as the handle itself moves. Record the
    // initial fraction once and keep the last live height for the spring.
    private var drag: some Gesture {
        DragGesture(minimumDistance: 3, coordinateSpace: .global)
            .updating($touching) { _, active, _ in active = true }
            .onChanged { value in
                let delta = value.translation
                if dragOrigin == nil {
                    guard collapsible, abs(delta.height) > abs(delta.width) * 1.25,
                          studio.selectedLayer == nil || !sliderBounds.contains(value.startLocation) else { return }
                    dragOrigin = workspace.layerFraction
                }
                guard let start = dragOrigin else { return }
                lastDrag = .now
                workspace.layerFraction = travel.position(from: start, translation: delta.height) / travel.height
            }
            .onEnded { value in
                guard let start = dragOrigin else { return }
                dragOrigin = nil
                lastDrag = .now
                settle(travel.stop(from: start, translation: value.translation.height,
                                   prediction: value.predictedEndTranslation.height))
            }
    }

    private var inspector: some View {
        VStack(spacing: 0) {
            if collapsible {
                Capsule().fill(.secondary.opacity(0.38)).frame(width: 35, height: 4)
                    .padding(.top, 6).padding(.bottom, 1)
            }
            HStack(spacing: 6) {
                if collapsible {
                    Button(action: toggle) {
                        HStack(spacing: 5) {
                            heading
                            Image(systemName: "chevron.up").font(.caption.bold()).foregroundStyle(.secondary)
                                .rotationEffect(.degrees(expanded ? 180 : 0))
                        }
                        .frame(height: 34)
                        .contentShape(Rectangle().inset(by: -4))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(expanded ? "收起组织图层" : "展开组织图层")
                    .accessibilityValue("\(Int(workspace.layerFraction * 100))%")
                    .accessibilityIdentifier("layers.toggle")
                    .accessibilityAdjustableAction { direction in
                        settle(min(1, max(0, workspace.layerFraction + (direction == .increment ? 0.5 : -0.5))))
                    }
                } else {
                    heading
                }
                if let tissue = studio.selectedLayer {
                    opacityEditor(tissue)
                } else {
                    swatches
                }
            }
            .frame(height: 34)
            context
                .font(.caption)
                .lineLimit(narrow || typeSize > .large ? 2 : 1, reservesSpace: true)
                .minimumScaleFactor(0.78)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.bottom, 8)
        }
        .padding(.horizontal, 3)
        .contentShape(Rectangle())
        .simultaneousGesture(drag, including: collapsible ? .all : .subviews)
        .onChange(of: touching) { _, active in
            // A system interruption may cancel a gesture without onEnded.
            if !active, dragOrigin != nil {
                dragOrigin = nil
                settle(travel.stop(from: workspace.layerFraction, translation: 0, prediction: 0))
            }
        }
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
        let summary = HStack(spacing: -2) {
            ForEach(studio.catalogue.layers) { tissue in
                Circle().fill(tissue.swatch.gradient)
                    .overlay(Circle().stroke(Color.studioPanel, lineWidth: 1.5))
                    .frame(width: 18, height: 18)
                    .opacity(state.opacity[tissue.id] > 0 ? 1 : 0.18)
            }
        }
        .frame(maxWidth: .infinity, minHeight: 44, alignment: .trailing)
        .contentShape(Rectangle())
        if collapsible {
            Button(action: toggle) { summary }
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
                .onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: { sliderBounds = $0 }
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
            Text(instruction).foregroundStyle(.primary.opacity(0.65))
        }
    }

    private var instruction: String {
        if wide || tablet, !state.worn, let tooth = studio.tooth { return tooth.description }
        if expanded { return "轻点名称查看详情，准星独显，眼睛切换显隐。" }
        switch state.view {
        case .whole: return "点选牙齿查看组织 · 上滑展开图层"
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
            if action == "time" { studio.send("scrubbing", editing) }
        })
        .accessibilityLabel(title)
        .accessibilityIdentifier("slider." + action)
    }
}
