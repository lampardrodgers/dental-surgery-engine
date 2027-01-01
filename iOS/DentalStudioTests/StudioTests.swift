import XCTest
@testable import DentalStudio

final class StudioTests: XCTestCase {
    func testDrawerTravel() {
        let travel = LayerTravel(height: 190, rows: 4)
        for dy in 0...190 {
            let distance = CGFloat(dy)
            XCTAssertEqual(travel.position(from: 0, translation: -distance), distance)
            XCTAssertEqual(travel.position(from: 1, translation: distance), 190 - distance)
        }
        XCTAssertEqual(travel.stop(from: 0, translation: -89, prediction: -94), 0.5)
        XCTAssertEqual(travel.stop(from: 1, translation: 42, prediction: 48), 0.75)
        XCTAssertEqual(travel.stop(from: 0, translation: -26, prediction: -180), 1)
        XCTAssertEqual(travel.stop(from: 1, translation: 16, prediction: 142), 0)
    }

    func testBundle() throws {
        let catalogue = try Catalogue.load()
        XCTAssertEqual(catalogue.teeth.map(\.id), (1...4).flatMap { q in (1...8).map { 10 * q + $0 } })
        XCTAssertEqual(catalogue.layers.count, 7)
        XCTAssertEqual(catalogue.disease.count, 8)
        XCTAssertEqual(catalogue.procedure.map(\.stages.count), [16, 27, 1, 15, 10, 11, 15])
        let short = catalogue.lessons(for: .procedure, edition: .simple)
        XCTAssertEqual(short.map(\.stages.count), [8, 10, 1, 5, 4, 6, 9])
        XCTAssertEqual(short.map(\.name), catalogue.procedure.map(\.name))
        XCTAssertEqual(short[0].stages[5].title, "树脂充填")
        XCTAssertEqual(short[1].stages[9].title, "戴入修复冠")
        XCTAssertTrue(short[2].manual)
        XCTAssertTrue(short[4].stages[3].observe)
        for lesson in short where !lesson.manual {
            XCTAssertTrue(lesson.stages.dropFirst().allSatisfy { $0.hint?.isEmpty == false && $0.group != nil })
            XCTAssertEqual(lesson.chapters.flatMap(\.steps).map(\.id), lesson.stages.map(\.id))
        }
        for lesson in catalogue.procedure where !lesson.manual {
            XCTAssertEqual(lesson.chapters.flatMap(\.steps).map(\.id), lesson.stages.map(\.id))
            XCTAssertTrue(lesson.stages.dropFirst().allSatisfy { $0.hint?.isEmpty == false && $0.group != nil })
            XCTAssertTrue(lesson.stages.contains(where: \.observe))
        }
        XCTAssertEqual(catalogue.disease[0].title(for: catalogue.tooth(11)), "舌面龋")
        XCTAssertEqual(catalogue.tooth(16)?.features[1], "4 根管")
        for file in catalogue.teeth.map(\.file) + ["cutaway.glb", "scan.glb", "arches.glb"] {
            let url = Bundle.main.bundleURL.appending(path: "Models").appending(path: file)
            let data = try Data(contentsOf: url, options: .mappedIfSafe)
            XCTAssertEqual(data.prefix(4), Data("glTF".utf8), file)
        }
    }
}

extension StudioTests {
    @MainActor
    func testPrivateAssets() throws {
        let assets = BundleAssets()
        for path in ["dental://studio/index.html", "dental://studio/models/arch.bin.gz",
                     "dental://studio/models/compact-pearl.bin.gz", "dental://studio/models/compact-scan.bin.gz"] {
            let (url, _) = try XCTUnwrap(assets.resource(for: try XCTUnwrap(URL(string: path))))
            XCTAssertTrue(FileManager.default.fileExists(atPath: url.path))
        }
        for path in ["https://studio/index.html", "dental://external/index.html", "dental://studio/Models/11.glb",
                     "dental://studio/assets/%2E%2E/Secrets.js", "dental://studio/models/Recent.json"] {
            XCTAssertNil(assets.resource(for: try XCTUnwrap(URL(string: path))))
        }
    }

    func testFileReaderLimit() async throws {
        let url = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: url) }
        let doc = try StudioDocument(json: "{\"tooth\":37}")
        try doc.data.write(to: url)
        let text = try await StudioDocument.read(url)
        XCTAssertEqual(text, "{\"tooth\":37}")
        try Data(repeating: 65, count: StudioDocument.maximumSize + 1).write(to: url)
        do {
            _ = try await StudioDocument.read(url)
            XCTFail("Oversize document accepted")
        } catch CocoaError.fileReadTooLarge {}
    }
}
