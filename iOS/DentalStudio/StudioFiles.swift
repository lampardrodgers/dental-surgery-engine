import SwiftUI
import UniformTypeIdentifiers
import Photos

struct StudioDocument: FileDocument {
    static let readableContentTypes: [UTType] = [.json]
    static let maximumSize = 1024 * 1024
    let data: Data

    init(json: String) throws {
        data = Data(json.utf8)
        guard data.count <= Self.maximumSize else { throw CocoaError(.fileReadTooLarge) }
    }

    init(configuration: ReadConfiguration) throws {
        guard let data = configuration.file.regularFileContents,
              data.count <= Self.maximumSize else { throw CocoaError(.fileReadCorruptFile) }
        self.data = data
    }

    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: data)
    }

    static func read(_ url: URL) async throws -> String {
        try await Task.detached(priority: .userInitiated) {
            let access = url.startAccessingSecurityScopedResource()
            defer { if access { url.stopAccessingSecurityScopedResource() } }
            var error: NSError?
            var result: Result<String, Error> = .failure(CocoaError(.fileReadUnknown))
            NSFileCoordinator().coordinate(readingItemAt: url, options: .withoutChanges, error: &error) { source in
                result = Result {
                    let file = try FileHandle(forReadingFrom: source)
                    defer { try? file.close() }
                    let data = try file.read(upToCount: maximumSize + 1) ?? Data()
                    guard data.count <= maximumSize else { throw CocoaError(.fileReadTooLarge) }
                    guard let text = String(data: data, encoding: .utf8), !text.isEmpty else {
                        throw CocoaError(.fileReadCorruptFile)
                    }
                    return text
                }
            }
            if let error { throw error }
            return try result.get()
        }.value
    }
}

extension Workspace {
    func capture(_ studio: Studio) {
        guard !preparingImage else { return }
        preparingImage = true
        Task {
            defer { preparingImage = false }
            do {
                try await studio.invoke("suspend")
                guard let base64 = try await studio.invoke("image"),
                      let data = Data(base64Encoded: base64), let screenshot = UIImage(data: data) else {
                    throw CocoaError(.fileReadCorruptFile)
                }
                let model = studio.state.worn ? "CT" : String(studio.state.tooth)
                let name = studio.state.touring ? "三维诊所" : "牙齿-\(model)-\(studio.state.view.title)"
                image = StudioImage(name: name, png: data, preview: screenshot)
                sheet = .image
            } catch { studio.alert = "暂时无法生成图片，请重试。" }
        }
    }

    func save(_ studio: Studio) {
        Task {
            do {
                try await studio.invoke("suspend")
                guard let json = try await studio.invoke("export") else { throw CocoaError(.fileWriteUnknown) }
                document = try StudioDocument(json: json)
                exporting = true
            } catch { studio.alert = "无法生成演示文件，请重试。" }
        }
    }
}

struct StudioFiles: ViewModifier {
    let studio: Studio
    @Bindable var workspace: Workspace

    func body(content: Content) -> some View {
        content
            .fileExporter(isPresented: $workspace.exporting, document: workspace.document,
                          contentType: .json, defaultFilename: fileName) { result in
                switch result {
                case .success: studio.show("演示已保存")
                case .failure(let error): studio.alert = error.localizedDescription
                }
                workspace.document = nil
            }
            .fileImporter(isPresented: $workspace.importing, allowedContentTypes: [.json]) { result in
                Task {
                    do {
                        let text = try await StudioDocument.read(result.get())
                        try await studio.invoke("import", text)
                        studio.show("已载入演示")
                    } catch CocoaError.fileReadTooLarge {
                        studio.alert = "文件超过 1 MB，请选择牙齿实验室导出的 JSON 演示文件。"
                    } catch {
                        studio.alert = "无法载入，请选择牙齿实验室导出的有效 JSON 演示文件。"
                    }
                }
            }
    }

    private var fileName: String {
        let model = studio.state.worn ? "CT" : String(studio.state.tooth)
        return "Dental-Studio-\(model)-\(studio.state.view.rawValue)"
    }
}

struct StudioImage: Transferable {
    let name: String
    let png: Data
    let preview: UIImage

    static var transferRepresentation: some TransferRepresentation {
        DataRepresentation(exportedContentType: .png) { $0.png }
            .suggestedFileName { $0.name + ".png" }
    }
}

struct ImagePreview: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(Studio.self) private var studio
    @State private var saving = false
    @State private var exporting = false
    @State private var message: String?
    let image: StudioImage

    var body: some View {
        let preview = Image(uiImage: image.preview)
        NavigationStack {
            VStack(spacing: 18) {
                preview.resizable().scaledToFit()
                    .clipShape(RoundedRectangle(cornerRadius: 18))
                    .accessibilityLabel(image.name)
                HStack {
                    Button {
                        exporting = true
                    } label: {
                        Text("存储到文件").frame(maxWidth: .infinity)
                    }.buttonStyle(.bordered).accessibilityIdentifier("image.files")
                    Button {
                        Task { await addToPhotos() }
                    } label: {
                        Text("存储到照片").frame(maxWidth: .infinity)
                    }.buttonStyle(.borderedProminent).disabled(saving)
                }
                .font(.subheadline.weight(.semibold)).controlSize(.large)
            }
            .padding()
            .navigationTitle("图片预览")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("关闭") { dismiss() }.accessibilityIdentifier("image.close")
                }
                ToolbarItem(placement: .primaryAction) {
                    ShareLink(item: image, preview: SharePreview(image.name, image: preview)) {
                        Label("分享图片", systemImage: "square.and.arrow.up")
                    }.accessibilityIdentifier("image.share")
                }
            }
        }
        .fileExporter(isPresented: $exporting, item: image, contentTypes: [.png],
                      defaultFilename: image.name) { result in
            switch result {
            case .success: finished()
            case .failure(let error): message = error.localizedDescription
            }
        }
        .alert("图片未保存", isPresented: Binding(
            get: { message != nil }, set: { if !$0 { message = nil } }
        )) {
            Button("好", role: .cancel) {}
        } message: { Text(message ?? "") }
    }

    private func addToPhotos() async {
        saving = true
        defer { saving = false }
        let status = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
        guard status == .authorized || status == .limited else {
            message = "可在系统设置中允许添加照片，或选择「存储到文件」。"
            return
        }
        do {
            let png = image.png
            try await PHPhotoLibrary.shared().performChanges {
                PHAssetCreationRequest.forAsset().addResource(with: .photo, data: png, options: nil)
            }
            finished()
        } catch { message = error.localizedDescription }
    }

    private func finished() {
        dismiss()
        studio.show("图片已保存")
    }
}

struct ModelLibrary: View {
    @Environment(Studio.self) private var studio
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                Section {
                    if !studio.state.worn, let tooth = studio.tooth {
                        share(tooth.file, label: tooth.title + " · 当前牙位")
                    }
                    share("arches.glb", label: "全口牙弓与牙龈")
                    share("cutaway.glb", label: "彩色解剖剖面")
                    share("scan.glb", label: "三根磨牙标本")
                } header: {
                    Text("预制三维模型 · GLB")
                } footer: {
                    Text("可分享或存储到「文件」。病变、练习和去除记录请用「保存当前演示」另存为 JSON。标本由 Vera Haponava（2026）的显微 CT 样例改编，按 CC BY 4.0 提供，再分发时请保留署名与改编说明。")
                }
                Section {
                    ShareLink(item: Bundle.main.bundleURL.appending(path: "Sources.md")) {
                        Label("标本来源和改编说明", systemImage: "doc.text")
                    }
                }
                Section("32 个恒牙牙位") {
                    ForEach(studio.catalogue.teeth) { tooth in
                        share(tooth.file, label: tooth.title)
                    }
                }
            }
            .navigationTitle("导出模型")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("完成") { dismiss() } } }
        }
    }

    private func share(_ file: String, label: String) -> some View {
        let url = Bundle.main.bundleURL.appending(path: "Models").appending(path: file)
        return ShareLink(item: url) {
            HStack {
                Text(label).foregroundStyle(.primary)
                Spacer()
                Image(systemName: "square.and.arrow.up")
            }
        }
    }
}
