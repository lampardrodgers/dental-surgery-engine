import SwiftUI
import WebKit

/// Only immutable build assets are readable by the renderer. User documents
/// and exportable models are kept outside this scheme.
final class BundleAssets: NSObject, WKURLSchemeHandler {
    static let scheme = "dental"
    static let start = URL(string: "dental://studio/index.html")!
    private let root = Bundle.main.bundleURL.appending(path: "Renderer", directoryHint: .isDirectory)

    func resource(for url: URL) -> (URL, String)? {
        let path = url.path(percentEncoded: false)
        guard url.scheme == Self.scheme, url.host == "studio", url.port == nil,
              !path.contains(".."), !path.contains("%") else { return nil }
        let components = path.split(separator: "/")
        let mime: String
        if path == "/index.html" {
            mime = "text/html"
        } else if components.count == 2, components.first == "assets", path.hasSuffix(".js") {
            mime = "text/javascript"
        } else if components.count == 2, components.first == "assets", path.hasSuffix(".css") {
            mime = "text/css"
        } else if components.count == 2, components.first == "models", path.hasSuffix(".bin.gz") {
            mime = "application/octet-stream"
        } else {
            return nil
        }
        return (root.appending(path: String(path.dropFirst())), mime)
    }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, let (file, mime) = resource(for: url) else {
            task.didFailWithError(URLError(.unsupportedURL))
            return
        }
        do {
            let data = try Data(contentsOf: file, options: [.mappedIfSafe])
            let headers = ["Content-Type": mime, "Content-Length": String(data.count),
                           "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store"]
            let response = HTTPURLResponse(url: url, statusCode: 200, httpVersion: nil, headerFields: headers)!
            task.didReceive(response)
            task.didReceive(data)
            task.didFinish()
        } catch {
            task.didFailWithError(error)
        }
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {
        // Mapped local files are delivered synchronously within start().
    }
}

@MainActor
private final class StudioMessages: NSObject, WKScriptMessageHandler {
    weak var owner: Studio?

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame,
              message.frameInfo.request.url?.scheme == BundleAssets.scheme,
              message.frameInfo.request.url?.host == "studio",
              let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
        owner?.receive(type, value: body["value"] as? String ?? "")
    }
}

struct ModelStage: UIViewRepresentable {
    let studio: Studio

    func makeUIView(context: Context) -> WKWebView {
        let view = studio.webView
        studio.startIfNeeded()
        return view
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}
}

@MainActor @Observable
final class Studio: NSObject, WKNavigationDelegate {
    @ObservationIgnored private(set) var webView: WKWebView
    @ObservationIgnored private var started = false
    @ObservationIgnored private var startupTask: Task<Void, Never>?
    @ObservationIgnored private var noticeTask: Task<Void, Never>?
    @ObservationIgnored private let saveURL: URL?
    @ObservationIgnored private let saveQueue = DispatchQueue(label: "studio.checkpoint", qos: .utility)
    @ObservationIgnored private var lastCheckpoint: String?
    private struct Command {
        let name: String
        let value: Any
        let didFinish: (() -> Void)?
    }
    @ObservationIgnored private var commands: [Command] = []
    @ObservationIgnored private var dispatching = false
    @ObservationIgnored private var failedRestarts = 0
    let catalogue: Catalogue
    private(set) var state = StudioState()
    private(set) var ready = false
    private(set) var busy = false
    private(set) var failure: String?
    private(set) var notice: String?
    var alert: String?

    var tooth: Tooth? { catalogue.tooth(state.tooth) }
    var selectedLayer: Tissue? { catalogue.layers.first { $0.id == state.pinned } }
    var lessons: [Lesson] { catalogue.lessons(for: state.module, edition: state.edition) }
    var lesson: Lesson? { lessons.first { $0.id == state.caseIndex } }

    static func forApp() -> Studio {
        #if DEBUG
        let environment = ProcessInfo.processInfo.environment
        if environment["DENTAL_UI_TESTS"] == "1" || environment["XCTestConfigurationFilePath"] != nil {
            return Studio(saveURL: nil)
        }
        #endif
        return Studio()
    }

    init(saveURL: URL? = URL.applicationSupportDirectory.appending(path: "Recent.json")) {
        self.saveURL = saveURL
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.setURLSchemeHandler(BundleAssets(), forURLScheme: BundleAssets.scheme)
        let listener = StudioMessages()
        config.userContentController.add(listener, name: "studio")
        let errors = """
        window.addEventListener('error', e => {
          if (e.message) window.webkit.messageHandlers.studio.postMessage({type:'error',value:e.message})
        })
        window.addEventListener('unhandledrejection', e => {
          window.webkit.messageHandlers.studio.postMessage({type:'error',value:String(e.reason)})
        })
        """
        config.userContentController.addUserScript(WKUserScript(source: errors, injectionTime: .atDocumentStart,
                                                                forMainFrameOnly: true))
        webView = WKWebView(frame: .zero, configuration: config)
        do {
            catalogue = try Catalogue.load()
        } catch {
            catalogue = Catalogue(teeth: [], layers: [], disease: [], procedure: [], simplified: [])
            failure = "未找到牙齿资料，请重新构建 App。"
        }
        super.init()
        listener.owner = self
        webView.navigationDelegate = self
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.backgroundColor = .clear
        webView.scrollView.isScrollEnabled = false
        webView.scrollView.bounces = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.pinchGestureRecognizer?.isEnabled = false
        webView.allowsLinkPreview = false
        webView.accessibilityIdentifier = "studio.scene"
        #if DEBUG
        webView.isInspectable = true
        #endif
    }

    func startIfNeeded() {
        if !started { reload() }
    }

    func reload() {
        guard !catalogue.teeth.isEmpty else { return }
        started = true
        ready = false
        busy = false
        commands.removeAll()
        failure = nil
        webView.load(URLRequest(url: BundleAssets.start))
        startupTask?.cancel()
        startupTask = Task { [weak self] in
            try? await Task.sleep(for: .seconds(30))
            guard !Task.isCancelled, let self, !self.ready, self.failure == nil else { return }
            self.failure = "模型加载超时，请重试。"
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction) async -> WKNavigationActionPolicy {
        navigationAction.request.url == BundleAssets.start ? .allow : .cancel
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        if failedRestarts < 2 {
            failedRestarts += 1
            reload()
        } else {
            ready = false
            failure = "三维引擎已暂停。重新加载可恢复最近的进度。"
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
                 withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled {
            failure = "无法打开本机模型资源。\n" + error.localizedDescription
        }
    }

    fileprivate func receive(_ type: String, value: String) {
        switch type {
        case "ready":
            let saved = lastCheckpoint ?? saveURL.flatMap { try? String(contentsOf: $0, encoding: .utf8) }
            Task {
                do { _ = try await invoke("start", saved ?? "") }
                catch { failure = error.localizedDescription }
            }
        case "state":
            do {
                state = try JSONDecoder().decode(StudioState.self, from: Data(value.utf8))
                if !ready {
                    startupTask?.cancel()
                    ready = true
                    failure = nil
                    failedRestarts = 0
                }
            } catch {
                failure = "读取模型状态失败。\n" + String(describing: error)
            }
        case "checkpoint":
            lastCheckpoint = value
            guard let url = saveURL else { return }
            let data = Data(value.utf8)
            saveQueue.async { [weak self] in
                do {
                    try FileManager.default.createDirectory(at: url.deletingLastPathComponent(),
                                                            withIntermediateDirectories: true)
                    try data.write(to: url, options: [.atomic])
                } catch {
                    Task { @MainActor in self?.show("无法自动保存，请导出演示文件。") }
                }
            }
        case "notice": show(value)
        case "error":
            failure = "三维引擎遇到问题。\n" + value
            ready = false
        default: break
        }
    }

    func show(_ text: String) {
        notice = text
        noticeTask?.cancel()
        noticeTask = Task { [weak self] in
            try? await Task.sleep(for: .seconds(2.5))
            if !Task.isCancelled { self?.notice = nil }
        }
    }

    @discardableResult
    func invoke(_ name: String, _ value: Any = 0) async throws -> String? {
        try await webView.callAsyncJavaScript(
            "return await window.dental(action, value)",
            arguments: ["action": name, "value": value],
            in: nil, contentWorld: .page
        ) as? String
    }

    func send(_ action: String, _ value: Any = 0, didFinish: (() -> Void)? = nil) {
        guard ready else { didFinish?(); return }
        // Coalesce drag samples so a slow GPU cannot build a backlog of
        // obsolete slider positions. Preserve order across distinct actions.
        if commands.last?.name == action, ["time", "amount", "radius", "angle", "transparency"].contains(action) {
            commands.removeLast()
        }
        commands.append(Command(name: action, value: value, didFinish: didFinish))
        guard !dispatching else { return }
        dispatching = true
        Task {
            defer { dispatching = false }
            while !commands.isEmpty {
                let command = commands.removeFirst()
                busy = ["tooth", "atlas", "goTooth", "goAnatomy"].contains(command.name)
                do { try await invoke(command.name, command.value) }
                catch { alert = "操作未能完成。\n" + error.localizedDescription }
                command.didFinish?()
                busy = false
            }
        }
    }
}
