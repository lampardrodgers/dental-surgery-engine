import SwiftUI

@main
struct DentalStudioApp: App {
    var body: some Scene {
        WindowGroup { StudioView() }
    }
}

@MainActor @Observable
final class Workspace {
    enum Sheet: String, Identifiable {
        case steps, guide, models, image
        var id: Self { self }
    }
    var sheet: Sheet?
    var showingToothList = false
    var layerFraction: CGFloat = 0
    var immersive = false
    var importing = false
    var exporting = false
    var document: StudioDocument?
    var image: StudioImage?
    var preparingImage = false

    func present(_ sheet: Sheet, studio: Studio) {
        studio.send("suspend")
        self.sheet = sheet
    }
}

struct StudioView: View {
    @Environment(\.scenePhase) private var phase
    @State private var studio = Studio.forApp()
    @State private var workspace = Workspace()

    var body: some View {
        @Bindable var ui = workspace
        GeometryReader { bounds in
            let size = bounds.size
            let wide = size.width > size.height && size.width >= 510
            let compact = size.height < 530
            let layout = wide ? AnyLayout(HStackLayout(spacing: 0)) : AnyLayout(VStackLayout(spacing: 0))
            VStack(spacing: 0) {
                if !workspace.immersive {
                    StudioHeader(horizontal: size.width >= 650, compact: compact)
                        .disabled(!studio.ready || studio.busy)
                }
                layout {
                    VStack(spacing: 0) {
                        SceneArea(compact: compact)
                            .frame(maxWidth: .infinity, maxHeight: .infinity)
                        if workspace.immersive, studio.ready, studio.state.isModel,
                           let playback = studio.state.playback, studio.state.practice == nil {
                            // Keep the legend and root tips inside the interactive stage.
                            // A single row leaves room for the model on a short phone.
                            let inline = wide && size.width >= 580
                            PlaybackControls(playback: playback, compact: compact, inline: inline)
                                .padding(.horizontal, inline ? 17 : 15)
                                .padding(.vertical, inline ? 5 : 6)
                                .frame(maxWidth: inline ? 760 : 472)
                                .studioGlass(in: RoundedRectangle(cornerRadius: 30, style: .continuous))
                                .padding(.horizontal, 12)
                                .padding(.bottom, compact ? 2 : 5)
                                .disabled(studio.busy)
                        }
                    }
                    if !workspace.immersive {
                        ControlPanel(wide: wide, compact: compact, available: size)
                            .frame(width: wide ? min(392, max(285, size.width * 0.39)) : nil)
                            .padding(.bottom, wide ? 0 : bounds.safeAreaInsets.bottom > 12 ? -8 : 5)
                            .disabled(!studio.ready || studio.busy)
                    }
                }
                // Keep the original WKWebView and its selected tooth alive
                // while the native list is covering the 3D picker.
                .opacity(workspace.showingToothList ? 0 : 1)
                .allowsHitTesting(!workspace.showingToothList)
                .overlay {
                    if workspace.showingToothList {
                        ToothPicker()
                            .disabled(studio.busy)
                    }
                }
            }
        }
        .background { StudioBackdrop() }
        .overlay(alignment: .top) {
            if let text = studio.notice {
                Text(text)
                    .font(.subheadline.weight(.medium))
                    .padding(.horizontal, 16).padding(.vertical, 10)
                    .background(.regularMaterial, in: Capsule())
                    .shadow(color: .black.opacity(0.1), radius: 8)
                    .padding(.top, 8).allowsHitTesting(false)
                    .transition(.move(edge: .top).combined(with: .opacity))
            }
        }
        .animation(.easeInOut(duration: 0.18), value: studio.notice)
        .sheet(item: $ui.sheet, onDismiss: { workspace.image = nil }) { choice in
            switch choice {
            case .steps: LessonSteps()
            case .guide: StudyGuide()
            case .models: ModelLibrary()
            case .image:
                if let image = workspace.image {
                    ImagePreview(image: image)
                }
            }
        }
        .modifier(StudioFiles(studio: studio, workspace: workspace))
        .alert("牙齿实验室", isPresented: Binding(
            get: { studio.alert != nil }, set: { if !$0 { studio.alert = nil } }
        )) {
            Button("好", role: .cancel) {}
        } message: { Text(studio.alert ?? "") }
        .onChange(of: phase) { _, next in
            if next == .inactive || next == .background { studio.send("suspend") }
        }
        .onChange(of: studio.state.module) { _, _ in workspace.layerFraction = 0 }
        .onChange(of: studio.state.arch != nil) { _, open in
            workspace.layerFraction = 0
            if open { workspace.showingToothList = false }
        }
        .sensoryFeedback(.selection, trigger: studio.state.pinned) { _, next in
            next >= 0 && phase == .active
        }
        .sensoryFeedback(.selection, trigger: studio.state.arch?.current) { previous, next in
            previous != nil && next != nil
        }
        .sensoryFeedback(.success, trigger: studio.state.practice?.phase) { previous, next in
            guard let previous, let next else { return false }
            return next > previous
        }
        .onChange(of: studio.failure) { _, error in
            if error != nil {
                workspace.immersive = false
                workspace.showingToothList = false
            }
        }
        .environment(studio)
        .environment(workspace)
    }
}

extension Color {
    static let studioBackground = Color(uiColor: UIColor { trait in
        if trait.userInterfaceStyle == .dark {
            return UIColor(red: 16/255, green: 25/255, blue: 35/255, alpha: 1)
        }
        return UIColor(red: 245/255, green: 250/255, blue: 1, alpha: 1)
    })

    static let studioPanel = Color(uiColor: UIColor { trait in
        trait.userInterfaceStyle == .dark ? .secondarySystemBackground : .systemBackground
    })
}

struct SceneArea: View {
    @Environment(Studio.self) private var studio
    @Environment(Workspace.self) private var workspace
    let compact: Bool

    var body: some View {
        ZStack {
            ModelStage(studio: studio)
                .allowsHitTesting(studio.ready && !studio.busy)
            if let failure = studio.failure {
                ContentUnavailableView {
                    Label("模型未能载入", systemImage: "cube.transparent")
                } description: {
                    Text(failure).font(.footnote)
                } actions: {
                    Button("重新载入") { studio.reload() }.buttonStyle(.borderedProminent)
                }
                .background(Color.studioBackground)
            } else if !studio.ready {
                StudioBackdrop()
                ProgressView("正在载入三维模型…").font(.callout).foregroundStyle(.secondary)
                    .padding(22).studioGlass(in: RoundedRectangle(cornerRadius: 24))
            } else {
                SceneTools(compact: compact)
            }
            if studio.busy || workspace.preparingImage {
                ProgressView().padding(16).background(.regularMaterial, in: Circle())
            }
        }
        .clipped()
    }
}

struct SceneTools: View {
    @Environment(Studio.self) private var studio
    @Environment(Workspace.self) private var workspace
    let compact: Bool
    private var state: StudioState { studio.state }

    var body: some View {
        GeometryReader { geometry in
            let short = compact || geometry.size.height < 340
            let hasSpace = geometry.size.height > 432 && geometry.size.height > geometry.size.width * 1.13
            VStack(spacing: 0) {
                HStack(alignment: .top) {
                    tool(workspace.immersive ? "退出全屏" : "全屏观察",
                         workspace.immersive ? "arrow.down.right.and.arrow.up.left" : "arrow.up.left.and.arrow.down.right",
                         id: "immersive") {
                        workspace.immersive.toggle()
                    }
                    .floatingSurface()
                    Spacer()
                    if !workspace.immersive, state.isModel {
                        VStack(spacing: 0) {
                            if state.isTeaching {
                                tool("实时说明", "text.bubble", active: state.notes, id: "notes") {
                                    studio.send("calloutToggle")
                                }
                            } else if !state.worn && state.view == .whole {
                                tool("笑脸装饰", "face.smiling", active: state.face, id: "face") { studio.send("face") }
                            }
                            tool("结构与材料标注", "tag", active: state.tags, id: "tags") { studio.send("tags") }
                        }.floatingSurface()
                    }
                }
                Spacer(minLength: 0)
                if !workspace.immersive && state.isModel {
                    HStack(alignment: .bottom) {
                        if state.practice == nil {
                            tool("自动旋转", "rotate.3d", active: state.rotate, id: "orbit") { studio.send("orbit") }
                                .floatingSurface()
                        }
                        Spacer(minLength: 0)
                        tool("复位视角", "arrow.counterclockwise", id: "reset") { studio.send("reset") }
                            .floatingSurface()
                    }
                    .overlay(alignment: .bottom) {
                        if !state.tags && !state.isTeaching && hasSpace && state.pinned == -1 && !state.rotate {
                            Label("拖动旋转 · 双指缩放和平移", systemImage: "hand.draw")
                                .font(.caption.weight(.medium)).foregroundStyle(.primary.opacity(0.64))
                                .padding(.bottom, 12).allowsHitTesting(false)
                        }
                    }
                }
            }
            .padding(.horizontal, short ? 7 : 13).padding(.vertical, short ? 5 : 10)
        }
    }

    private func tool(_ name: String, _ symbol: String, active: Bool = false, id: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: 18, weight: .medium))
                .foregroundStyle(active ? Color.accentColor : Color.primary.opacity(0.73))
                .frame(width: 44, height: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(name)
        .accessibilityAddTraits(active ? .isSelected : [])
        .accessibilityIdentifier("scene." + id)
    }
}

extension View {
    @ViewBuilder func floatingSurface() -> some View {
        if #available(iOS 26.0, *) {
            glassEffect(.regular, in: Capsule())
        } else {
            background(.regularMaterial, in: Capsule())
                .shadow(color: .black.opacity(0.07), radius: 6, y: 2)
        }
    }
}
