import SwiftUI

enum StudioMode: String, CaseIterable, Decodable, Identifiable {
    case explore = "", disease, procedure
    var id: Self { self }

    var title: String {
        switch self {
        case .explore: "结构探索"
        case .disease: "病变演示"
        case .procedure: "手术演示"
        }
    }
}

enum Projection: String, CaseIterable, Decodable, Identifiable {
    case whole, anatomy, section, xray, explode
    var id: Self { self }

    var title: String {
        switch self {
        case .whole: "外观"
        case .anatomy: "解剖"
        case .section: "剖切"
        case .xray: "透视"
        case .explode: "拆解"
        }
    }

    var icon: String {
        switch self {
        case .whole: "cube"
        case .anatomy: "circle.lefthalf.filled"
        case .section: "square.split.2x1"
        case .xray: "circle.grid.cross"
        case .explode: "square.3.layers.3d"
        }
    }
}

struct Tooth: Decodable, Identifiable {
    let id: Int
    let name: String
    let description: String
    let features: [String]
    let file: String

    var title: String { "\(id)  \(name)" }
    var isFront: Bool { id % 10 < 4 }
}

struct Tissue: Decodable, Identifiable {
    let id: Int
    let name: String
    let color: String
    let detail: String

    var swatch: Color {
        let rgb = Int(color.dropFirst(), radix: 16) ?? 0
        return Color(red: Double(rgb >> 16) / 255,
                     green: Double((rgb >> 8) & 255) / 255,
                     blue: Double(rgb & 255) / 255)
    }
}

struct Lesson: Decodable, Identifiable {
    let id: Int
    let name: String
    let front: String?
    let manual: Bool
    let stages: [Stage]

    struct Stage: Decodable, Identifiable {
        let id: Int
        let title: String
        let detail: String
        let device: String?
        let material: String?
        let hint: String?
        let group: String?
        let observe: Bool
    }

    struct Chapter: Identifiable {
        let title: String
        let id: Int
        var steps: [Stage]
    }

    var chapters: [Chapter] {
        var sections: [Chapter] = []
        for stage in stages {
            let title = stage.group ?? (stages.last?.group == nil ? "演示步骤" : "病例概览")
            if sections.last?.title != title {
                sections.append(Chapter(title: title, id: stage.id, steps: []))
            }
            sections[sections.count - 1].steps.append(stage)
        }
        return sections
    }

    func title(for tooth: Tooth?) -> String {
        tooth?.isFront == true ? front ?? name : name
    }
}

enum CourseEdition: String, CaseIterable, Decodable, Identifiable {
    case simple, full
    var id: Self { self }
    var title: String { self == .simple ? "简化版" : "完整版" }
}

struct Catalogue: Decodable {
    let teeth: [Tooth]
    let layers: [Tissue]
    let disease: [Lesson]
    let procedure: [Lesson]
    let simplified: [Lesson]

    static func load(bundle: Bundle = .main) throws -> Self {
        let file = bundle.bundleURL.appending(path: "Catalogue.json")
        return try JSONDecoder().decode(Self.self, from: Data(contentsOf: file))
    }

    func tooth(_ id: Int) -> Tooth? { teeth.first { $0.id == id } }

    func lessons(for mode: StudioMode, edition: CourseEdition = .full) -> [Lesson] {
        switch mode {
        case .explore: []
        case .disease: disease
        case .procedure: edition == .simple ? simplified : procedure
        }
    }
}

struct Playback: Decodable, Equatable {
    let edition: CourseEdition
    let title, description, spot: String
    let device, material, supply: String
    let section: Int
    let playing, before, follows: Bool
    let elapsed, duration, speed: Double
    let values: [Double]
}

struct Exercise: Decodable, Equatable {
    let edition: CourseEdition
    let phase: Int
    let progress: Double
    let values: [Double]
    let canUndo, guided, showingBefore: Bool
    let spot: String

    var completed: Bool { values.isEmpty }
}

struct Arch: Decodable, Equatable {
    let current: Int
    let mode: String
    let showNumbers, showGums: Bool
    let angle: Double
}

struct StudioState: Decodable, Equatable {
    var tooth = 37
    var worn = false
    var module = StudioMode.explore
    var view = Projection.whole
    var opacity = [1.0, 1, 1, 0.78, 1, 1, 1]
    var pinned = -1
    var solo = -1
    var face = true
    var tags = false
    var rotate = false
    var zoom = 1.0
    var axis = 0
    var amount = 0.0
    var plain = false
    var touring = false
    var lights = true
    var clinic = false
    var notes = true
    var caseIndex = 0
    var brushRadius = 0.9
    var dragBur = false
    var strokes = 0
    var playback: Playback?
    var practice: Exercise?
    var arch: Arch?

    var edition: CourseEdition { practice?.edition ?? playback?.edition ?? .full }
    var isTeaching: Bool { module != .explore }
    var isModel: Bool { arch == nil && !touring }
    var canPractice: Bool { module == .procedure && !editing }
    var editing: Bool { module == .procedure && caseIndex == 2 }
}
