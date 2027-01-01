import SwiftUI

/// Keep the native menu stable while the renderer advances the playhead.
/// The catalogue and titles only change with the mode, tooth or edition.
private struct LessonPicker: View, Equatable {
    let studio: Studio
    let module: StudioMode
    let edition: CourseEdition
    let tooth: Int
    let selected: Int

    init(_ studio: Studio) {
        self.studio = studio
        let state = studio.state
        module = state.module
        edition = state.edition
        tooth = state.tooth
        selected = state.caseIndex
    }

    var body: some View {
        let choices = studio.catalogue.lessons(for: module, edition: edition)
        let model = studio.catalogue.tooth(tooth)
        Menu {
            Picker("选择示例", selection: Binding(
                get: { selected }, set: { id in if id != selected { studio.send("lesson", id) } }
            )) {
                ForEach(choices.sorted { !$0.manual && $1.manual }) { lesson in
                    Text(lesson.title(for: model)).foregroundStyle(.primary).tag(lesson.id)
                }
            }
            .pickerStyle(.inline)
        } label: {
            HStack(spacing: 6) {
                Text(choices.first { $0.id == selected }?.title(for: model) ?? "选择示例").font(.headline)
                Image(systemName: "chevron.up.chevron.down").font(.caption.bold())
            }
            .foregroundStyle(.primary)
            .lineLimit(1).minimumScaleFactor(0.75).frame(minHeight: 37)
        }
        .tint(.primary)
        .accessibilityIdentifier("lesson.choose")
    }
}

/// A native segmented control fits the phone in portrait and the iPad
/// sidebar. Fall back to a menu for narrow landscape and larger text.
private struct EditionPicker: View {
    @Environment(Studio.self) private var studio
    @Environment(\.dynamicTypeSize) private var typeSize

    private var choice: Binding<CourseEdition> {
        Binding(get: { studio.state.edition }, set: { edition in
            if edition != studio.state.edition {
                studio.send("edition", edition.rawValue)
            }
        })
    }

    private func count(_ edition: CourseEdition) -> Int {
        let lessons = studio.catalogue.lessons(for: .procedure, edition: edition)
        return (lessons.first { $0.id == studio.state.caseIndex }?.stages.count ?? 1) - 1
    }

    var body: some View {
        ViewThatFits(in: .horizontal) {
            if typeSize <= .xLarge {
                Picker("流程版本", selection: choice) {
                    ForEach(CourseEdition.allCases) { edition in
                        Text(edition.title).tag(edition)
                    }
                }
                .pickerStyle(.segmented)
                .frame(width: 124)
                .accessibilityIdentifier("lesson.edition")
            }
            Menu {
                Picker("流程版本", selection: choice) {
                    ForEach(CourseEdition.allCases) { edition in
                        Text("\(edition.title) · \(count(edition)) 步").tag(edition)
                    }
                }
            } label: {
                HStack(spacing: 3) {
                    Text(studio.state.edition.title)
                    Image(systemName: "chevron.down").font(.caption2.bold())
                }
                .font(.subheadline.weight(.medium)).fixedSize()
                .frame(minHeight: 40)
            }
            .accessibilityLabel("流程版本")
            .accessibilityValue(studio.state.edition.title)
            .accessibilityIdentifier("lesson.editionMenu")
        }
        .accessibilityHint(studio.state.practice == nil ? "切换版本并暂停在相应步骤" : "两个版本的练习进度分别保留")
    }
}

private struct StepsButton: View {
    @Environment(Studio.self) private var studio
    @Environment(Workspace.self) private var workspace

    var body: some View {
        Button("步骤", systemImage: "list.number") {
            workspace.present(.steps, studio: studio)
        }
        .font(.subheadline.weight(.medium)).fixedSize()
        .accessibilityIdentifier("lesson.steps")
    }
}

struct PlaybackPanel: View {
    @Environment(Studio.self) private var studio
    let lesson: Lesson
    let playback: Playback
    let compact: Bool
    private var procedure: Bool { studio.state.module == .procedure }

    var body: some View {
        VStack(spacing: 4) {
            HStack(spacing: 4) {
                LessonPicker(studio).equatable().layoutPriority(1)
                Spacer(minLength: 0)
                if studio.state.canPractice {
                    EditionPicker()
                    StepsButton().labelStyle(.iconOnly).frame(minWidth: 34, minHeight: 40)
                    Button("练习") { studio.send("practice") }
                        .font(.subheadline.weight(.semibold))
                        .studioButton().fixedSize()
                        .accessibilityLabel("动手练习")
                        .accessibilityIdentifier("lesson.practice")
                } else {
                    StepsButton()
                }
            }
            if studio.state.notes {
                let phase = procedure
                    ? "\(playback.section) / \(lesson.stages.count - 1)"
                    : "\(Int((100 * playback.elapsed / playback.duration).rounded()))%"
                CuePanel(title: playback.title, detail: playback.description,
                         status: playback.before ? (procedure ? "治疗前" : "健康对照") : phase,
                         spot: playback.spot, values: playback.values, device: playback.device,
                         material: playback.material, supply: playback.supply, procedure: procedure)
            }
            PlaybackControls(playback: playback, compact: compact)
        }
    }
}

/// Both presentations operate the same player. Changing layout never seeks,
/// suspends playback, re-enables camera follow or starts a new lesson.
struct PlaybackControls: View {
    @Environment(Studio.self) private var studio
    let playback: Playback
    let compact: Bool
    var inline = false
    private var procedure: Bool { studio.state.module == .procedure }
    private var finished: Bool { playback.elapsed >= playback.duration }

    var body: some View {
        if inline {
            HStack(spacing: 16) {
                timeline
                transport.frame(width: 310)
            }
        } else {
            VStack(spacing: 0) {
                timeline
                transport
            }
        }
    }

    private var timeline: some View {
        HStack(spacing: 9) {
            Button {
                studio.send("jump", 0)
            } label: {
                HStack(spacing: 4) {
                    Image(systemName: "backward.end.fill")
                    Text(timestamp(playback.elapsed))
                }
                .padding(.horizontal, 8)
                .frame(minWidth: 60, minHeight: 27)
                .background(Color.accentColor.opacity(0.09), in: Capsule())
                .frame(minHeight: 44)
                .contentShape(Rectangle())
            }
            .buttonStyle(.borderless)
            .accessibilityLabel("回到开头")
            .accessibilityValue(timestamp(playback.elapsed))
            .accessibilityHint("暂停并返回当前演示的开始位置")
            .accessibilityIdentifier("lesson.rewind")
            .disabled(playback.elapsed <= 0 && !playback.playing)
            ControlSlider("连续演示进度", value: playback.elapsed, action: "time",
                          range: 0...max(1, playback.duration), step: 1)
            Text(timestamp(playback.duration)).foregroundStyle(.secondary)
        }
        .font(.caption.monospacedDigit().weight(.semibold))
        .lineLimit(1)
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
    }

    private func timestamp(_ ms: Double) -> String {
        let seconds = Int(ms / 1000)
        return String(format: "%d:%02d", seconds / 60, seconds % 60)
    }

    private var transport: some View {
        HStack(spacing: 2) {
            Menu {
                Picker("播放速度", selection: Binding(
                    get: { playback.speed }, set: { studio.send("rate", $0) }
                )) {
                    ForEach([0.5, 1, 1.5, 2], id: \.self) { n in
                        Text(n.formatted() + "×").tag(n)
                    }
                }
            } label: {
                HStack(spacing: 3) {
                    Text(playback.speed.formatted() + "×")
                        .font(.subheadline.weight(.semibold)).monospacedDigit()
                    if !compact { Image(systemName: "chevron.down").font(.caption2.bold()) }
                }
                .lineLimit(1).minimumScaleFactor(0.76)
                .frame(minWidth: 44, minHeight: 44)
                .contentShape(Rectangle())
            }
            .accessibilityLabel("播放速度")
            .accessibilityValue(playback.speed.formatted() + " 倍")
            .accessibilityIdentifier("lesson.rate")
            .frame(maxWidth: .infinity, alignment: .leading)
            action("上一步", "backward.fill", id: "previous") { studio.send("step", -1) }
                .disabled(playback.elapsed <= 0)
            Button { studio.send("play") } label: {
                Image(systemName: playback.playing ? "pause.fill" : finished ? "arrow.counterclockwise" : "play.fill")
                    .font(.system(size: 19, weight: .semibold)).foregroundStyle(.white)
                    .frame(width: 48, height: 48).background(Color.accentColor.gradient, in: Circle())
            }
            .accessibilityLabel(playback.playing ? "暂停" : finished ? "重播" : "播放")
            .accessibilityIdentifier("lesson.play")
            action("下一步", "forward.fill", id: "next") { studio.send("step", 1) }
                .disabled(finished)
            HStack(spacing: 2) {
                if procedure {
                    action("跟随器械", "scope", id: "follow", selected: playback.follows) {
                        studio.send("follow")
                    }
                }
                action(playback.before ? "返回当前画面" : procedure ? "对比治疗前" : "对比健康牙",
                       "rectangle.split.2x1", id: "compare", selected: playback.before) { studio.send("compare") }
                    .disabled(playback.elapsed <= 0)
            }
            .frame(maxWidth: .infinity, alignment: .trailing)
        }
        .padding(.bottom, compact ? 0 : 3)
    }

    private func action(_ name: String, _ icon: String, id: String, selected: Bool = false,
                        perform: @escaping () -> Void) -> some View {
        Button(action: perform) {
            Image(systemName: icon)
                .font(.system(size: 18, weight: .medium))
                .frame(width: compact ? 38 : 44, height: 44)
                .background(selected ? Color.accentColor.opacity(0.12) : .clear, in: Circle())
                .contentShape(Rectangle())
        }
        .accessibilityLabel(name).accessibilityIdentifier("lesson." + id)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

private struct CuePanel: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    let title, detail, status, spot: String
    let values: [Double]
    let device, material, supply: String
    let procedure: Bool

    var body: some View {
        let color = procedure ? Color.teal : .orange
        VStack(alignment: .leading, spacing: 5) {
            HStack(spacing: 6) {
                Circle().fill(color).frame(width: 8, height: 8)
                Text(title).font(.subheadline.weight(.semibold)).accessibilityIdentifier("lesson.title")
                Spacer(minLength: 2)
                if !spot.isEmpty { Text(spot).font(.caption).foregroundStyle(.secondary) }
                Text(status).font(.caption.monospacedDigit().weight(.medium)).foregroundStyle(.secondary)
            }.lineLimit(1).minimumScaleFactor(0.7)
            Text(detail)
                .font(.footnote)
                .lineSpacing(2)
                .lineLimit(typeSize.isAccessibilitySize ? 5 : typeSize > .large ? 3 : 2, reservesSpace: true)
                .minimumScaleFactor(0.78)
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
            if !device.isEmpty {
                Group {
                    if typeSize > .xLarge {
                        VStack(alignment: .leading, spacing: 2) { supplies }
                    } else {
                        HStack(spacing: 8) { supplies }
                            .lineLimit(1).minimumScaleFactor(0.75)
                    }
                }
                .font(.caption.weight(.medium))
            }
            if procedure {
                HStack(spacing: 4) {
                    ForEach(values.indices, id: \.self) { i in
                        ProgressView(value: values[i])
                            .tint(color)
                            .accessibilityLabel("操作点 \(i + 1)")
                    }
                }
                .frame(height: 4)
            }
        }
        .padding(.horizontal, 12).padding(.vertical, 9)
        .background(color.opacity(0.075), in: RoundedRectangle(cornerRadius: 14))
    }

    @ViewBuilder private var supplies: some View {
        Text(device).foregroundStyle(.secondary)
        Text(supply + "  " + material).foregroundStyle(.primary)
    }
}

struct PracticePanel: View {
    @Environment(Studio.self) private var studio
    @State private var restarting = false
    let lesson: Lesson
    let exercise: Exercise
    let wide: Bool

    var body: some View {
        let stage = lesson.stages[min(exercise.phase + 1, lesson.stages.count - 1)]
        VStack(spacing: 7) {
            HStack(spacing: 4) {
                Text(lesson.name).font(.headline).lineLimit(1).minimumScaleFactor(0.78)
                    .layoutPriority(1)
                Spacer(minLength: 0)
                EditionPicker()
                StepsButton().labelStyle(.iconOnly).frame(minWidth: 34, minHeight: 40)
                Button(exercise.completed ? "查看结果" : "退出练习") { studio.send("leaveAction") }
                    .font(.subheadline.weight(.semibold)).fixedSize()
                    .accessibilityIdentifier("practice.exit")
            }.frame(minHeight: 40)
            HStack {
                ProgressView(value: exercise.progress).tint(.teal).accessibilityIdentifier("practice.progress")
                PercentLabel(value: exercise.progress)
            }
            if exercise.completed {
                Label(exercise.showingBefore ? "治疗前" : "练习完成", systemImage: exercise.showingBefore ? "clock" : "checkmark.circle.fill")
                    .font(.headline).foregroundStyle(.teal).padding(.vertical, 6)
                Text("切换外观和解剖视图，观察治疗前后的差异。").font(.footnote)
            } else if studio.state.notes {
                CuePanel(title: stage.title, detail: exercise.guided ? stage.hint ?? stage.detail : "点「定位器械」回到操作视角。",
                         status: "\(exercise.phase + 1) / \(lesson.stages.count - 1)", spot: exercise.spot,
                         values: exercise.values, device: stage.device ?? "", material: stage.material ?? "",
                         supply: stage.observe ? "核对" : "对象与材料", procedure: true)
                if wide { Text(stage.detail).font(.footnote).foregroundStyle(.secondary) }
            } else {
                Text(stage.observe ? stage.hint ?? stage.detail : stage.title)
                    .font(.footnote).lineLimit(2, reservesSpace: true)
            }
            HStack(spacing: 8) {
                Button("撤销") { studio.send("stepUndo") }
                    .disabled(!exercise.canUndo).accessibilityIdentifier("practice.undo")
                Spacer(minLength: 0)
                if stage.observe && !exercise.completed {
                    Button("确认并继续") { studio.send("confirmStep") }
                        .buttonStyle(.borderedProminent)
                        .accessibilityIdentifier("practice.confirm")
                } else {
                    Button(exercise.completed ? (exercise.showingBefore ? "看治疗后" : "对比治疗前") : "定位器械") {
                        studio.send("recenter")
                    }
                    .buttonStyle(.borderedProminent).accessibilityIdentifier("practice.recenter")
                }
                Spacer(minLength: 0)
                Button("重练") { restarting = true }.accessibilityIdentifier("practice.restart")
                    .confirmationDialog("从头开始这次练习？", isPresented: $restarting, titleVisibility: .visible) {
                        Button("重新练习", role: .destructive) { studio.send("restart") }
                    }
            }
            .font(.subheadline.weight(.medium)).buttonStyle(.bordered)
            .padding(.vertical, 3)
        }
    }
}

struct DrillPanel: View {
    @Environment(Studio.self) private var studio
    @State private var clearing = false
    private var state: StudioState { studio.state }

    var body: some View {
        VStack(spacing: 6) {
            HStack {
                LessonPicker(studio).equatable()
                Spacer()
                Toggle("连续牙钻", isOn: Binding(get: { state.dragBur }, set: { _ in studio.send("dragBur") }))
                    .font(.subheadline).fixedSize()
                    .accessibilityIdentifier("drill.continuous")
            }
            if state.notes {
                Text(state.view == .explode ? "切回外观或剖切视图后可继续去除。" :
                     state.dragBur ? "按住牙体拖动去除，抬手完成一笔。关闭牙钻可旋转。" : "轻点牙体做球形去除，拖动旋转。开启连续牙钻可沿表面移动。")
                    .font(.footnote).foregroundStyle(.secondary)
                    .lineLimit(2, reservesSpace: true).minimumScaleFactor(0.78)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            HStack {
                Text("去除半径").font(.subheadline)
                ControlSlider("去除半径", value: state.brushRadius, action: "radius", range: 0.3...1.8, step: 0.1)
                Text(state.brushRadius.formatted(.number.precision(.fractionLength(1)))).monospacedDigit()
            }
            HStack {
                Text("已去除 \(state.strokes) 笔").monospacedDigit().foregroundStyle(.secondary)
                    .accessibilityIdentifier("drill.strokes")
                Spacer()
                Button("撤销", systemImage: "arrow.uturn.backward") { studio.send("undo") }
                    .accessibilityIdentifier("drill.undo").disabled(state.strokes == 0)
                Button("清空", role: .destructive) { clearing = true }
                    .disabled(state.strokes == 0)
                    .confirmationDialog("清空这颗牙的全部去除记录？", isPresented: $clearing, titleVisibility: .visible) {
                        Button("清空记录", role: .destructive) { studio.send("clear") }
                    }
            }
            .buttonStyle(.bordered).font(.subheadline).padding(.bottom, 4)
        }
    }
}

struct LessonSteps: View {
    @Environment(Studio.self) private var studio
    @Environment(\.dismiss) private var dismiss
    @State private var detent = PresentationDetent.large

    var body: some View {
        NavigationStack {
            ScrollViewReader { proxy in
                if let lesson = studio.lesson {
                    List {
                        StageList(lesson: lesson, didChoose: { dismiss() })
                    }
                    .listStyle(.insetGrouped)
                    .scrollContentBackground(.hidden)
                    .background(StudioBackdrop())
                    .onAppear {
                        let active = studio.state.practice.map { $0.phase + 1 } ?? studio.state.playback?.section ?? 0
                        if active > 1 {
                            proxy.scrollTo(min(active, lesson.stages.count - 1), anchor: .center)
                        }
                    }
                    .navigationTitle(lesson.title(for: studio.tooth))
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar {
                        if lesson.chapters.count > 1 {
                            ToolbarItem(placement: .topBarLeading) {
                                Menu("章节", systemImage: "list.bullet.indent") {
                                    ForEach(lesson.chapters) { chapter in
                                        if chapter.id > 0 || studio.state.practice == nil {
                                            Button(chapter.title) {
                                                withAnimation { proxy.scrollTo(chapter.id, anchor: .center) }
                                            }
                                            .accessibilityIdentifier("chapter.\(chapter.id)")
                                        }
                                    }
                                }
                                .accessibilityIdentifier("lesson.chapters")
                            }
                        }
                        ToolbarItem(placement: .confirmationAction) { Button("完成") { dismiss() } }
                    }
                }
            }
        }
        .presentationDetents([.medium, .large], selection: $detent)
        .presentationDragIndicator(.visible)
    }
}

/// The iPad sidebar keeps the controls reachable while a long course plays.
/// Scroll only on a step transition so the user can read ahead between steps.
struct LessonRail: View {
    @Environment(Studio.self) private var studio
    let lesson: Lesson

    var body: some View {
        let state = studio.state
        let current = state.practice.map { $0.phase + 1 } ?? state.playback?.section ?? 0
        ScrollViewReader { proxy in
            ScrollView {
                VStack(spacing: 6) {
                    StageList(lesson: lesson)
                }
                .padding(.vertical, 3)
            }
            .scrollBounceBehavior(.basedOnSize)
            .onChange(of: current, initial: true) { _, next in
                proxy.scrollTo(min(lesson.stages.count - 1, next), anchor: .center)
            }
        }
        .id(lesson.name + studio.state.edition.rawValue)
    }
}

struct StageList: View {
    @Environment(Studio.self) private var studio
    let lesson: Lesson
    var didChoose: (() -> Void)?
    private var exercise: Exercise? { studio.state.practice }

    var body: some View {
        let current = exercise.map { $0.phase + 1 } ?? studio.state.playback?.section
        ForEach(lesson.chapters) { chapter in
            let stages = chapter.steps.filter { $0.id > 0 || exercise == nil }
            if !stages.isEmpty {
                Section {
                    ForEach(stages) { stage in
                        let active = current == stage.id
                        let row = stageRow(stage, active: active, done: (current ?? -1) > stage.id)
                        Group {
                            if exercise != nil {
                                row.accessibilityElement(children: .combine)
                            } else {
                                Button {
                                    studio.send("cue", stage.id)
                                    didChoose?()
                                } label: { row }
                                .buttonStyle(.plain)
                                .accessibilityIdentifier("stage.\(stage.id)")
                            }
                        }
                        .accessibilityAddTraits(active ? .isSelected : [])
                        .id(stage.id)
                        .listRowInsets(EdgeInsets(top: 3, leading: 7, bottom: 3, trailing: 7))
                    }
                } header: {
                    HStack {
                        Text(chapter.title)
                        Spacer()
                        if let first = stages.first, let last = stages.last, first.id != last.id {
                            Text("\(first.id)–\(last.id)").monospacedDigit()
                        }
                    }
                    .font(.subheadline.weight(.semibold)).foregroundStyle(.secondary)
                    .accessibilityAddTraits(.isHeader)
                }
            }
        }
    }

    private func stageRow(_ stage: Lesson.Stage, active: Bool, done: Bool) -> some View {
        HStack(alignment: .top, spacing: 10) {
            Text(done ? "✓" : stage.id == 0 ? "始" : String(stage.id))
                .font(.caption.weight(.bold))
                .foregroundStyle(done ? Color.teal : active ? .white : .secondary)
                .frame(width: 26, height: 26)
                .background(active ? Color.accentColor : Color.secondary.opacity(0.11), in: Circle())
            VStack(alignment: .leading, spacing: 5) {
                HStack {
                    Text(stage.title).font(.subheadline.weight(.semibold)).foregroundStyle(.primary)
                    Spacer(minLength: 3)
                    if stage.observe {
                        Label("观察", systemImage: "eye").font(.caption2.weight(.medium))
                            .foregroundStyle(.teal).fixedSize()
                    }
                }.frame(minHeight: 26)
                if stage.group == nil || didChoose != nil && (active || exercise != nil) {
                    Text(stage.detail).font(.footnote).foregroundStyle(stage.group == nil ? Color.primary : Color.secondary)
                    if let device = stage.device, let material = stage.material {
                        Text(device + " · " + material).font(.caption).foregroundStyle(.secondary)
                    }
                }
            }
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .multilineTextAlignment(.leading)
        .padding(10)
        .background(active ? Color.accentColor.opacity(0.09) : Color.clear,
                    in: RoundedRectangle(cornerRadius: 13))
        .contentShape(Rectangle())
    }
}
