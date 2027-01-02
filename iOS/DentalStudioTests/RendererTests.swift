import WebKit
import XCTest
@testable import DentalStudio

/// Run the bundled renderer in an on-screen view so WebKit schedules the
/// same WebGL frames and user-script callbacks as in the real application.
@MainActor
final class RendererTests: XCTestCase {
    private var studio: Studio!
    private var window: UIWindow!
    private var saveURL: URL!

    override func setUp() async throws {
        continueAfterFailure = false
        saveURL = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString + ".json")
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        window = UIWindow(windowScene: scene)
        window.rootViewController = UIViewController()
        window.makeKeyAndVisible()
        try await load()
    }

    private func load() async throws {
        studio?.webView.removeFromSuperview()
        studio = Studio(saveURL: saveURL)
        studio.webView.frame = CGRect(x: 0, y: 0, width: 360, height: 450)
        window.rootViewController?.view.addSubview(studio.webView)
        studio.startIfNeeded()
        try await waitFor("load", timeout: 32) { self.studio.ready }
    }

    override func tearDown() async throws {
        studio?.webView.removeFromSuperview()
        studio = nil
        window?.isHidden = true
        window = nil
        if let saveURL { try? FileManager.default.removeItem(at: saveURL) }
    }

    private func waitFor(_ label: String, timeout: Int = 5, until condition: () -> Bool) async throws {
        let end = ContinuousClock.now + .seconds(timeout)
        while !condition(), studio.failure == nil, ContinuousClock.now < end {
            try await Task.sleep(for: .milliseconds(40))
        }
        XCTAssertNil(studio.failure, label)
        XCTAssertTrue(condition(), "Timed out during \(label)")
    }

    private func screenshot() async throws {
        let result = try await studio.invoke("image")
        let bytes = try XCTUnwrap(Data(base64Encoded: result ?? ""))
        let image = try XCTUnwrap(UIImage(data: bytes)?.cgImage)
        XCTAssertGreaterThan(image.width, 350)
        XCTAssertGreaterThan(image.height, 440)
        // Quantize to a small sample and verify the rendered subject is visible.
        let side = 48
        var rgba = [UInt8](repeating: 0, count: side * side * 4)
        try rgba.withUnsafeMutableBytes { buffer in
            let ctx = try XCTUnwrap(CGContext(data: buffer.baseAddress, width: side, height: side, bitsPerComponent: 8,
                                              bytesPerRow: 4 * side, space: CGColorSpaceCreateDeviceRGB(),
                                              bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue))
            ctx.draw(image, in: CGRect(x: 0, y: 0, width: side, height: side))
        }
        let colored = stride(from: 0, to: rgba.count, by: 4).filter { rgba[$0] < 231 || rgba[$0+1] < 230 }
        XCTAssertGreaterThan(colored.count, 50, "Empty frame for \(studio.state)")
    }

    // Catch a camera reframe even when the native WKWebView itself did not move.
    private func modelBounds() async throws -> [Int] {
        let pixels = try await studio.webView.callAsyncJavaScript("""
          await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
          const source = document.querySelector('#viewport canvas')
          const copy = document.createElement('canvas')
          const w = copy.width = source.width, h = copy.height = source.height
          const context = copy.getContext('2d')
          context.drawImage(source, 0, 0)
          const rgba = context.getImageData(0, 0, w, h).data
          let left = w, right = 0, top = h, bottom = 0
          for (let y = 0; y < h; y++) {
            for (let x = 0, k = 4 * y * w + 3; x < w; x++, k += 4) {
              if (rgba[k] < 20) continue
              left = Math.min(x, left)
              right = Math.max(x, right)
              top = Math.min(y, top)
              bottom = Math.max(y, bottom)
            }
          }
          return [w, h, left, top, right, bottom]
          """, arguments: [:], in: nil, contentWorld: .page)
        let box = try XCTUnwrap(pixels as? [Int])
        XCTAssertEqual(box.count, 6)
        XCTAssertGreaterThan(box[4] - box[2], 100)
        XCTAssertGreaterThan(box[5] - box[3], 100)
        return box
    }

    func testSelectionAndLabelsPreserveFraming() async throws {
        let original = try await modelBounds()
        try await studio.invoke("select", 2)
        try await waitFor("pin cementum") { self.studio.state.pinned == 2 }
        let selection = try await modelBounds()
        XCTAssertEqual(selection, original)
        try await studio.invoke("tags")
        let tagged = try await modelBounds()
        XCTAssertEqual(tagged, original)
        let layer = try await studio.webView.evaluateJavaScript("""
          (() => {
            const box = document.querySelector('#labels [data-layer="2"] rect').getBoundingClientRect()
            const hit = document.elementFromPoint(box.left + 3, box.top + 10)
            return hit.closest('[data-layer]')?.dataset.layer
          })()
          """)
        XCTAssertEqual(layer as? String, "2")
        try await studio.invoke("visible", 5)
        try await waitFor("hide vein") { self.studio.state.opacity[5] == 0 }
        XCTAssertEqual(studio.state.pinned, 2)
        try await studio.invoke("select", 2)
        try await waitFor("clear") { self.studio.state.pinned == -1 }
        let cleared = try await modelBounds()
        XCTAssertEqual(cleared, original)

        try await studio.invoke("module", "disease")
        try await studio.invoke("jump", 1)
        let paused = try await modelBounds()
        try await studio.invoke("tags")
        let annotated = try await modelBounds()
        XCTAssertEqual(annotated, paused)
    }

    func testChoosingTeethInsideALesson() async throws {
        try await studio.invoke("module", "procedure")
        try await studio.invoke("lesson", 1)
        try await studio.invoke("jump", 8.4)
        try await studio.invoke("play")
        try await waitFor("started") { self.studio.state.playback?.playing == true }
        try await studio.invoke("atlas")
        try await waitFor("map") { self.studio.state.arch?.current == 37 }
        let position = try XCTUnwrap(studio.state.playback)
        XCTAssertFalse(position.playing)
        try await studio.invoke("fdi", 16)
        try await waitFor("preview") { self.studio.state.arch?.current == 16 }
        try await studio.invoke("atlas")
        try await waitFor("cancel") { self.studio.state.arch == nil }
        XCTAssertEqual(studio.state.tooth, 37)
        XCTAssertEqual(studio.state.playback?.elapsed, position.elapsed)

        for (action, code) in [("goTooth", 16), ("tooth", 11)] {
            try await studio.invoke("atlas")
            try await waitFor("re-open") { self.studio.state.arch != nil }
            try await studio.invoke("fdi", code)
            try await waitFor("select") { self.studio.state.arch?.current == code }
            try await studio.invoke(action, code)
            try await waitFor("apply") { self.studio.state.arch == nil && self.studio.state.tooth == code }
            XCTAssertEqual(studio.state.module, .procedure)
            XCTAssertEqual(studio.state.caseIndex, 1)
            XCTAssertEqual(studio.state.playback?.section, position.section)
            XCTAssertFalse(try XCTUnwrap(studio.state.playback).playing)
        }

        try await studio.invoke("atlas")
        try await waitFor("last map") { self.studio.state.arch != nil }
        try await studio.invoke("goAnatomy")
        try await waitFor("open anatomy") { self.studio.state.view == .anatomy && self.studio.state.arch == nil }
        XCTAssertEqual(studio.state.module, .explore)
        XCTAssertEqual(studio.state.tooth, 11)
    }

    func testAllTeethAndSpecimen() async throws {
        for tooth in studio.catalogue.teeth {
            try await studio.invoke("tooth", tooth.id)
            try await waitFor("tooth \(tooth.id)") { self.studio.state.tooth == tooth.id }
            XCTAssertEqual(studio.tooth?.id, tooth.id)
            XCTAssertFalse(studio.state.worn)
        }
        try await studio.invoke("tooth", 0)
        try await waitFor("specimen") { self.studio.state.worn }
        XCTAssertEqual(studio.state.view, .anatomy)
        try await screenshot()
        try await studio.invoke("module", "disease")
        try await waitFor("switch from CT") { self.studio.state.module == .disease }
        XCTAssertFalse(studio.state.worn)
        XCTAssertEqual(studio.state.tooth, 37)
    }

    func testLessonsAndControls() async throws {
        for mode in [StudioMode.disease, .procedure] {
            try await studio.invoke("module", mode.rawValue)
            for lesson in studio.catalogue.lessons(for: mode) {
                try await studio.invoke("lesson", lesson.id)
                try await waitFor(lesson.name) { self.studio.state.caseIndex == lesson.id }
                if lesson.manual {
                    try await studio.invoke("radius", 1.4)
                    try await studio.invoke("dragBur")
                    try await waitFor("bur") { self.studio.state.dragBur && self.studio.state.brushRadius == 1.4 }
                } else {
                    let final = lesson.stages.count - 1
                    try await studio.invoke("jump", final)
                    try await waitFor("end \(lesson.name)") { self.studio.state.playback?.section == final }
                    XCTAssertFalse(studio.state.playback?.playing ?? true)
                    try await studio.invoke("compare")
                    try await waitFor("compare") { self.studio.state.playback?.before == true }
                    try await studio.invoke("compare")
                    try await studio.invoke("jump", 0.5)
                    try await waitFor("scrub") { self.studio.state.playback?.section == 1 }
                }
            }
            try await screenshot()
        }
        try await studio.invoke("tour")
        try await waitFor("clinic") { self.studio.state.touring }
        try await studio.invoke("roomLight")
        try await screenshot()
        try await studio.invoke("plain")
        try await waitFor("clinic background") { !self.studio.state.touring && self.studio.state.plain }
        XCTAssertFalse(studio.state.lights)
    }

    func testOralLabelsOnShortAndTallStages() async throws {
        func names() async throws -> [String] {
            let result = try await studio.webView.callAsyncJavaScript("""
              await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
              return Array.from(document.querySelectorAll('#labels g[data-layer] text'), n => n.textContent)
            """, arguments: [:], in: nil, contentWorld: .page)
            return try XCTUnwrap(result as? [String])
        }
        try await studio.invoke("module", "procedure")
        try await studio.invoke("lesson", 6)
        try await studio.invoke("jump", 14)
        try await studio.invoke("view", "explode")
        try await studio.invoke("tags")
        for height in [242, 336, 500] {
            studio.webView.frame = CGRect(x: 0, y: 0, width: 360, height: height)
            try await studio.invoke("amount", 0.92)
            let parts = try await names()
            XCTAssertEqual(parts, ["种植牙冠", "修复基台", "种植体", "牙槽骨"])
            try await studio.invoke("amount", 0.25)
            let key = try await names()
            XCTAssertEqual(key, ["牙龈", "种植牙冠", "修复基台", "种植体", "牙槽骨"])
        }
        try await studio.invoke("lesson", 5)
        try await studio.invoke("jump", 10)
        try await studio.invoke("view", "explode")
        try await studio.invoke("tags")
        let socket = try await names()
        XCTAssertEqual(socket, ["牙槽骨"])
    }

    func testPracticeRoundTripAndRecovery() async throws {
        try await studio.invoke("tooth", 16)
        try await studio.invoke("module", "procedure")
        try await studio.invoke("lesson", 1)
        let wash = try XCTUnwrap(studio.catalogue.procedure[1].stages.first { $0.title == "冲洗根管" }).id - 1
        try await studio.invoke("jump", Double(wash) + 0.4)
        try await waitFor("second canal") { self.studio.state.playback?.values.count == 4 }
        let partial = try XCTUnwrap(studio.state.playback?.values)
        try await studio.invoke("practice")
        try await waitFor("handoff") { self.studio.state.practice != nil }
        XCTAssertEqual(studio.state.practice?.values, partial)
        try await studio.invoke("suspend")
        let export = try await studio.invoke("export")
        let json = try XCTUnwrap(export)
        XCTAssertTrue(json.contains("dental-studio/4"))
        try await waitFor("local save") { FileManager.default.fileExists(atPath: self.saveURL.path) }
        try await load()
        XCTAssertEqual(studio.state.practice?.values, partial)
        XCTAssertEqual(studio.state.tooth, 16)
        XCTAssertEqual(studio.state.practice?.phase, wash)
        try await studio.invoke("module", "")
        try await studio.invoke("import", json)
        try await waitFor("import") { self.studio.state.practice?.phase == wash }
        XCTAssertEqual(studio.state.practice?.values, partial)
        do {
            try await studio.invoke("import", "{\"format\":\"unknown\"}")
            XCTFail("Invalid document accepted")
        } catch { }
        let after = try await studio.invoke("export")
        XCTAssertEqual(json, after)
        try await screenshot()
    }
}

extension RendererTests {
    func testEditionSwitchAndRecovery() async throws {
        try await studio.invoke("tooth", 16)
        try await studio.invoke("module", "procedure")
        try await studio.invoke("lesson", 1)
        try await studio.invoke("jump", 9.41)
        try await waitFor("four canals") { self.studio.state.playback?.values.count == 4 }
        let original = try XCTUnwrap(studio.state.playback)
        XCTAssertEqual(original.section, 10)
        XCTAssertEqual(original.edition, .full)
        try await studio.invoke("edition", "simple")
        try await waitFor("short course") { self.studio.state.playback?.edition == .simple }
        let short = try XCTUnwrap(studio.state.playback)
        XCTAssertEqual(short.section, 4)
        XCTAssertEqual(short.title, "冲洗根管")
        XCTAssertLessThan(short.duration, original.duration)
        XCTAssertEqual(short.values, original.values)
        XCTAssertEqual(studio.lesson?.stages.count, 10)

        try await studio.invoke("practice")
        try await waitFor("short practice") { self.studio.state.practice?.phase == 3 }
        let shortWork = try XCTUnwrap(studio.state.practice)
        XCTAssertEqual(shortWork.values, original.values)
        try await studio.invoke("edition", "full")
        try await waitFor("separate full practice") { self.studio.state.practice?.phase == 0 }
        XCTAssertEqual(studio.state.edition, .full)
        try await studio.invoke("confirmStep")
        try await waitFor("full checkpoint") { self.studio.state.practice?.phase == 1 }
        try await studio.invoke("edition", "simple")
        try await waitFor("resume short") { self.studio.state.practice == shortWork }
        try await studio.invoke("edition", "invalid")
        XCTAssertEqual(studio.state.practice, shortWork)
        try await studio.invoke("suspend")
        let result = try await studio.invoke("export")
        let json = try XCTUnwrap(result)
        XCTAssertTrue(json.contains("dental-studio/5"))
        try await waitFor("short checkpoint") { (try? String(contentsOf: self.saveURL, encoding: .utf8)) == json }
        try await load()
        XCTAssertEqual(studio.state.practice, shortWork)
        XCTAssertEqual(studio.state.edition, .simple)
        try await studio.invoke("leaveAction")
        try await waitFor("short result") { self.studio.state.playback?.section == 3 }
        try await studio.invoke("practice")
        try await waitFor("same partial step") { self.studio.state.practice == shortWork }
        try await studio.invoke("leaveAction")
        try await studio.invoke("edition", "full")
        try await studio.invoke("import", json)
        try await waitFor("import short") { self.studio.state.practice == shortWork }
        try await screenshot()
    }

    func testAllExercisesThroughCompletion() async throws {
        try await exerciseAll(.full)
    }

    func testOriginalExercisesThroughCompletion() async throws {
        try await exerciseAll(.simple)
    }

    private func exerciseAll(_ edition: CourseEdition) async throws {
        try await studio.invoke("module", "procedure")
        try await studio.invoke("edition", edition.rawValue)
        try await waitFor("edition") { self.studio.state.playback?.edition == edition }
        let lessons = studio.catalogue.lessons(for: .procedure, edition: edition)
        for index in [0, 1, 3, 4, 5, 6] {
            try await studio.invoke("lesson", index)
            try await studio.invoke("practice")
            try await waitFor("begin") { self.studio.state.practice != nil }
            let count = lessons[index].stages.count - 1
            for phase in 0..<count {
                let exercise = try XCTUnwrap(studio.state.practice)
                XCTAssertEqual(exercise.phase, phase)
                let points = exercise.values.count
                XCTAssertTrue((1...4).contains(points))
                if lessons[index].stages[phase + 1].observe {
                    let marks = try await studio.webView.evaluateJavaScript("document.querySelectorAll('#spots .target').length")
                    XCTAssertEqual(marks as? Int, 0)
                    try await studio.invoke("confirmStep")
                    try await waitFor("confirmation") { self.studio.state.practice?.phase == phase + 1 }
                    continue
                }
                // The same accessibility activation as a keyboard or VoiceOver
                // user. Complete one numbered handle at a time, in reverse order.
                for slot in (0..<points).reversed() {
                    let activated = try await studio.webView.callAsyncJavaScript("""
                        const mark = document.querySelector('#spots [data-slot="' + slot + '"]')
                        if (!mark || mark.hidden) return false
                        for (let i = 0; i < 4; ++i) mark.click()
                        return true
                        """, arguments: ["slot": slot], in: nil, contentWorld: .page)
                    XCTAssertEqual(activated as? Bool, true)
                    try await waitFor("phase \(phase) slot \(slot)") {
                        guard let next = self.studio.state.practice else { return false }
                        return next.phase > phase || next.values[slot] == 1
                    }
                }
            }
            XCTAssertEqual(studio.state.practice?.phase, count)
            XCTAssertEqual(studio.state.practice?.progress, 1)
            try await studio.invoke("recenter")
            try await waitFor("show comparison") { self.studio.state.practice?.showingBefore == true }
            try await studio.invoke("recenter")
            try await screenshot()
            try await studio.invoke("stepUndo")
            try await waitFor("undo") { self.studio.state.practice?.phase == count - 1 }
            try await studio.invoke("restart")
            try await waitFor("restart") { self.studio.state.practice?.progress == 0 }
            try await studio.invoke("leaveAction")
            try await waitFor("leave") { self.studio.state.practice == nil }
        }
    }
}

extension RendererTests {
    func testRewindPreservesCourseOptions() async throws {
        try await studio.invoke("module", "procedure")
        try await studio.invoke("lesson", 1)
        try await studio.invoke("edition", "simple")
        try await studio.invoke("rate", 1.5)
        try await studio.invoke("view", "xray")
        try await studio.invoke("jump", 9)
        try await studio.invoke("compare")
        try await waitFor("comparison at end") { self.studio.state.playback?.before == true }
        try await studio.invoke("jump", 0)
        try await waitFor("first frame") { self.studio.state.playback?.elapsed == 0 }
        let state = try XCTUnwrap(studio.state.playback)
        XCTAssertFalse(state.before || state.playing || state.follows)
        XCTAssertEqual(state.section, 0)
        XCTAssertEqual(state.speed, 1.5)
        XCTAssertEqual(state.edition, .simple)
        XCTAssertEqual(studio.state.view, .xray)
        XCTAssertEqual(studio.state.caseIndex, 1)
        try await studio.invoke("play")
        try await waitFor("resume") { (self.studio.state.playback?.elapsed ?? 0) > 50 }
        try await studio.invoke("jump", 0)
        try await waitFor("rewind while playing") { self.studio.state.playback?.elapsed == 0 }
        XCTAssertFalse(try XCTUnwrap(studio.state.playback).playing)
    }

    /// Reproduce both simultaneous input samples in each frame. Use the bundled
    /// WebKit renderer, including the real gesture math and drawing schedule.
    private func checkMagnifiedGestures(_ view: Projection) async throws {
        studio.webView.frame = window.bounds
        try await studio.invoke("view", view.rawValue)
        try await waitFor(view.title) { self.studio.state.view == view }
        let report = try await studio.webView.callAsyncJavaScript("""
            const canvas = document.querySelector('#viewport canvas')
            const tick = () => new Promise(done => requestAnimationFrame(done))
            const wait = ms => new Promise(done => setTimeout(done, ms))
            await wait(170)
            await tick()
            const width = canvas.width, height = canvas.height
            const frame = canvas.getBoundingClientRect()
            // Compare the last displayed pan against a fresh full-density
            // render of that pose. A shifted crop can still draw on every tick.
            const thumbnail = document.createElement('canvas')
            thumbnail.width = 72
            thumbnail.height = 90
            const context = thumbnail.getContext('2d')
            const snapshot = () => {
              context.clearRect(0, 0, 72, 90)
              context.drawImage(canvas, 0, 0, 72, 90)
              return context.getImageData(0, 0, 72, 90).data
            }
            const capture = canvas.setPointerCapture
            canvas.setPointerCapture = () => {} // synthetic touches have no system capture
            const pointer = (type, id, x, y) => canvas.dispatchEvent(new PointerEvent('pointer' + type, {
              bubbles: true, pointerId: id, isPrimary: id === 1, pointerType: 'touch',
              clientX: frame.left + x * frame.width / 360, clientY: frame.top + y * frame.height / 450,
              buttons: type === 'up' ? 0 : 1, button: 0
            }))
            const times = {}
            const gl = canvas.getContext('webgl2')
            const viewport = gl.viewport, bind = gl.bindFramebuffer, draw = gl.drawElements
            let size = width * height, offscreen = null, latest = 0, lightFrames = 0
            const targets = new WeakMap()
            let filtered = 0
            let shown = 0, traced = 0
            const draws = {}
            gl.viewport = function(x,y,w,h) {
              size = w*h
              return viewport.call(gl,x,y,w,h)
            }
            gl.bindFramebuffer = function(kind,value) {
              if(kind !== gl.READ_FRAMEBUFFER) offscreen = value
              return bind.call(gl,kind,value)
            }
            gl.drawElements = function(...args) {
              if (offscreen) {
                // Only the ray pass writes both paint and surface identity.
                if (!targets.has(offscreen))
                  targets.set(offscreen, gl.getParameter(gl.DRAW_BUFFER1) === gl.COLOR_ATTACHMENT1)
                if (targets.get(offscreen)) {
                  latest = size
                  traced++
                  if (size < width * height) lightFrames++
                } else filtered++
              } else shown++
              return draw.apply(gl,args)
            }
            const stats = async (name, move) => {
              const samples = []
              let last = await tick()
              const before = [shown, traced, filtered]
              for (let i = 0; i < 42; ++i) {
                move(i)
                const next = await tick()
                if (i >= 6) samples.push(next - last)
                last = next
              }
              samples.sort((a,b) => a - b)
              times[name] = [samples[18], samples[34], samples.reduce((a,b)=>a+b,0) / samples.length]
              draws[name] = [shown - before[0], traced - before[1], filtered - before[2]]
            }
            try {
              await tick()
              await tick()
              const label = document.querySelector('#labels [data-layer="1"] text')
              const initialX = label?.getBoundingClientRect().left
              // Zoom in on the dentin, away from the gap between split parts.
              const dx = split ? 78 : 0, dy = split ? -80 : 0
              pointer('down', 1, 145 + dx, 225 + dy)
              pointer('down', 2, 215 + dx, 225 + dy)
              await stats('pinch', i => {
                const factor = 1 - (i + 1) / 42
                pointer('move', 1, 145 + dx * factor - (i + 1) * 2.5, 225 + dy * factor)
                pointer('move', 2, 215 + dx * factor + (i + 1) * 2.5, 225 + dy * factor)
              })
              const labelTracked = !!label?.isConnected && initialX !== label.getBoundingClientRect().left
              const pinchPixels = latest
              await wait(220)
              await tick()
              const held = latest === width * height
              await stats('pan4x', i => {
                const dx = 18 * Math.sin(i * 0.2), dy = 40 * Math.sin(i * 0.17)
                pointer('move', 1, 40 + dx, 225 + dy)
                pointer('move', 2, 320 + dx, 225 + dy)
              })
              const panPixels = latest
              const during = snapshot()
              pointer('up', 1, 40, 225)
              pointer('up', 2, 320, 225)
              await wait(200)
              await tick()
              const lifted = latest === width * height
              const after = snapshot()
              const difference = during.reduce((sum, x, i) => sum + Math.abs(x - after[i]), 0) / after.length
              pointer('down', 1, 105, 225)
              await stats('turn4x', i => pointer('move', 1, 105 + i * 2.5, 225 + 20 * Math.cos(i*.2)))
              const rotationPixels = latest
              pointer('cancel', 1, 200, 222)
              await wait(250)
              await tick()
              return {times: JSON.stringify(times), fixed: width === canvas.width && height === canvas.height,
                      reduced: lightFrames, restored: latest === width * height, held, lifted, labelTracked,
                      pixels: [pinchPixels, panPixels, rotationPixels], draws, difference,
                      w: canvas.width, h: canvas.height, transform: canvas.style.transform}
            } finally {
              gl.viewport = viewport
              gl.bindFramebuffer = bind
              gl.drawElements = draw
              canvas.setPointerCapture = capture
            }
            """, arguments: ["split": view == .explode], in: nil, contentWorld: .page)
        let result = try XCTUnwrap(report as? [String: Any])
        let draws = try XCTUnwrap(result["draws"] as? [String: [Int]])
        XCTAssertEqual(result["fixed"] as? Bool, true)
        XCTAssertEqual(result["held"] as? Bool, true)
        XCTAssertEqual(result["lifted"] as? Bool, true)
        XCTAssertLessThan(try XCTUnwrap(result["difference"] as? Double), 5)
        if view == .explode { XCTAssertEqual(result["labelTracked"] as? Bool, true) }
        let screen = try XCTUnwrap(result["w"] as? Int) * XCTUnwrap(result["h"] as? Int)
        let pixels = try XCTUnwrap(result["pixels"] as? [Int])
        print("MOTIONREPORT", view.rawValue, draws, pixels, result["times"] ?? "")
        XCTAssertEqual(pixels.count, 3)
        for value in pixels {
            XCTAssertGreaterThanOrEqual(value, min(screen, 480_000), view.rawValue)
            XCTAssertLessThanOrEqual(value, screen, view.rawValue)
        }
        // A full-size pan cache is allowed. The live angle is the only
        // operation that always needs a new volume on every frame.
        XCTAssertGreaterThanOrEqual(pixels[0], min(screen, 750_000))
        XCTAssertGreaterThanOrEqual(pixels[1], min(screen, 750_000))
        // Reuse must skip the expensive volume pass, never the visible frame.
        for name in ["pinch", "pan4x", "turn4x"] {
            let counts = try XCTUnwrap(draws[name])
            XCTAssertEqual(counts.count, 3)
            XCTAssertGreaterThan(counts[0], 37, name)
            if name == "turn4x" {
                XCTAssertGreaterThan(counts[1], 37)
            } else {
                XCTAssertEqual(counts[1], counts[2], name)
                XCTAssertGreaterThan(counts[1], 0)
                XCTAssertLessThan(counts[1], counts[0] / 2, name)
            }
        }
        if pixels[2] < screen {
            XCTAssertGreaterThan(try XCTUnwrap(result["reduced"] as? Int), 37)
        }
        XCTAssertEqual(result["restored"] as? Bool, true)
        XCTAssertEqual(result["transform"] as? String, "")
        let exported = try await studio.invoke("export")
        let session = try XCTUnwrap(exported)
        let raw = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(session.utf8)) as? [String: Any])
        let controls = try XCTUnwrap(raw["controls"] as? [String: Any])
        XCTAssertEqual(try XCTUnwrap(controls["zoom"] as? Double), 4, accuracy: 0.02)
        XCTAssertEqual(controls["view"] as? String, view.rawValue)
        XCTAssertNotEqual(controls["pan"] as? [Double], [0, 0])
        try await screenshot()
    }

    func testMagnifiedXRayGestures() async throws { try await checkMagnifiedGestures(.xray) }
    func testMagnifiedAnatomyGestures() async throws { try await checkMagnifiedGestures(.anatomy) }
    func testMagnifiedExplodedGestures() async throws { try await checkMagnifiedGestures(.explode) }

    func testGuideStaysOnOneSideAcrossTheCavity() async throws {
        studio.webView.frame = window.bounds
        try await studio.invoke("module", "procedure")
        try await studio.invoke("edition", "full")
        let result = try await studio.webView.callAsyncJavaScript("""
            const tick = () => new Promise(done => requestAnimationFrame(done))
            await dental('lesson', 0)
            const path = document.getElementById('leader')
            const marker = document.getElementById('targetMark')
            const ends = [], contacts = []
            for (let i=0;i<=24;i++) {
              await dental('jump',5.29 + i*.018)
              await tick()
              await tick()
              if (!path.getAttribute('d')) continue
              const length = path.getTotalLength()
              for (let k=0;k<=length;k+=2) {
                const point = path.getPointAtLength(k)
                if (point.y < 60 && point.x < 64) return false
              }
              ends.push(path.getPointAtLength(length).x)
              contacts.push(marker.transform.baseVal.consolidate().matrix.e)
            }
            const travel = a => Math.max(...a) - Math.min(...a)
            return ends.length === 25 && travel(contacts) > 5 && travel(ends) < 1
            """, arguments: [:], in: nil, contentWorld: .page)
        XCTAssertEqual(result as? Bool, true)
    }

    func testPausedDiseaseGestures() async throws {
        try await studio.invoke("module", "disease")
        try await studio.invoke("lesson", 7)
        try await studio.invoke("jump", 2.4)
        try await checkMagnifiedGestures(.xray)
    }

    func testMagnifiedDiseasePlayback() async throws {
        // Exercise the high-load path on both phone and tablet simulators.
        let side = ceil(2050 / studio.webView.traitCollection.displayScale)
        studio.webView.frame = CGRect(x: 0, y: 0, width: side, height: side)
        try await studio.invoke("module", "disease")
        try await studio.invoke("lesson", 7)
        try await studio.invoke("jump", 2.61)
        try await studio.invoke("view", "xray")
        let report = try await studio.webView.callAsyncJavaScript("""
            const canvas = document.querySelector('#viewport canvas')
            const tick = () => new Promise(done => requestAnimationFrame(done))
            for (let i = 0; i < 8; ++i) await dental('zoomIn')
            await tick()
            await tick()
            const gl = canvas.getContext('webgl2')
            const draw = gl.drawElements
            const {width, height} = canvas
            let probes = 0, native = 0
            gl.drawElements = function(...args) {
              if (gl.getParameter(gl.DRAW_BUFFER1) === gl.COLOR_ATTACHMENT1) {
                const [, , w, h] = gl.getParameter(gl.VIEWPORT)
                if (w === width && h === height) native++
                else probes++
              }
              return draw.apply(this, args)
            }
            try {
              await dental('play')
              for (let i = 0; i < 18; ++i) await tick()
              const active = [probes, native]
              probes = native = 0
              await dental('pause')
              await tick()
              const restored = native > 0
              const paused = canvas.toDataURL()
              await dental('compare')
              await tick()
              const different = paused !== canvas.toDataURL()
              await dental('compare')
              await tick()
              const exact = paused === canvas.toDataURL()
              await dental('jump', 1.2)
              await tick()
              return {active, width, height, restored, different, exact, probes, error:gl.getError()}
            } finally {
              gl.drawElements = draw
            }
            """, arguments: [:], in: nil, contentWorld: .page)
        let result = try XCTUnwrap(report as? [String: Any])
        print("MAGNIFIEDREPORT", result)
        let active = try XCTUnwrap(result["active"] as? [Int])
        XCTAssertTrue(active.count == 2 && active[0] > 0 && active[1] >= active[0])
        XCTAssertEqual(result["restored"] as? Bool, true)
        XCTAssertEqual(result["different"] as? Bool, true)
        XCTAssertEqual(result["exact"] as? Bool, true)
        XCTAssertEqual(result["probes"] as? Int, 0)
        XCTAssertEqual(result["error"] as? Int, 0)
    }

    func testDiseaseMotion() async throws {
        studio.webView.frame = window.bounds
        try await studio.invoke("module", "disease")
        try await studio.invoke("pause")
        let report = try await studio.webView.callAsyncJavaScript("""
            const canvas = document.querySelector('#viewport canvas')
            const tick = () => new Promise(done => requestAnimationFrame(done))
            const gl = canvas.getContext('webgl2')
            const original = gl.viewport
            const samples = [2.52, 1.61, 1.45, 2.81, 2.18, 1.67, 2.49, 2.44]
            const table = []
            for (const [i, pos] of samples.entries()) {
              await dental('lesson', i)
              await dental('jump', pos)
              await tick()
              await tick()
              const bar = document.querySelector('#timeline')
              const initial = Number(bar.value)
              const w = canvas.width, h = canvas.height
              const still = canvas.toDataURL()
              let native = true
              gl.viewport = function(x, y, width, height) {
                native &&= width === w && height === h
                return original.call(gl, x, y, width, height)
              }
              try {
                await dental('scrubbing', true)
                await dental('jump', pos - 0.15)
                await tick()
                await dental('jump', pos)
                await tick()
                const scrub = canvas.toDataURL() === still
                await dental('scrubbing', false)
                await tick()
                await dental('play')
                await tick()
                const first = canvas.toDataURL() === still
                for (let k = 0; k < 12; k++) await tick()
                await dental('pause')
                await tick()
                const advanced = Number(bar.value) > initial && canvas.toDataURL() !== still
                table.push([i, w, h, native && canvas.width === w && canvas.height === h, scrub, first, advanced])
              } finally {
                gl.viewport = original
              }
            }
            return {passed: table.every(row => row.slice(3).every(Boolean)), table: JSON.stringify(table)}
            """, arguments: [:], in: nil, contentWorld: .page)
        let result = try XCTUnwrap(report as? [String: Any])
        print("DISEASEREPORT", result["table"] ?? "")
        XCTAssertEqual(result["passed"] as? Bool, true)
    }

    /// Exercise the WebKit render path. Count actual WebGL work, rather
    /// than assuming a desktop GPU's frame rate represents an iPhone.
    func testRestorationMotion() async throws {
        studio.webView.frame = window.bounds
        try await studio.invoke("module", "procedure")
        try await studio.invoke("edition", "full")
        let report = try await studio.webView.callAsyncJavaScript("""
            const canvas = document.querySelector('#viewport canvas')
            const tick = () => new Promise(done => requestAnimationFrame(done))
            const gl = canvas.getContext('webgl2')
            const original = {}
            const hook = (name, f) => {
              original[name] = gl[name]
              gl[name] = function(...args) {
                f(...args)
                return original[name].apply(gl, args)
              }
            }
            const output = []
            await dental('pause')
            await tick()
            await tick()
            const native = canvas.width * canvas.height
            let buffer = false, pixels = native, record
            hook('bindFramebuffer', (kind,target) => {
              if (kind !== gl.READ_FRAMEBUFFER) buffer = !!target
            })
            hook('viewport', (x,y,w,h) => pixels = w*h)
            hook('drawElements', (kind,n) => {
              if (!record || !buffer) return
              if (n === 6) record.minPixels = Math.min(record.minPixels, pixels)
              if (n > 6 && !record.samples) record.samples = gl.getParameter(gl.SAMPLES)
            })
            hook('blitFramebuffer', () => { if(record) ++record.resolves })
            const run = async (lesson,pos) => {
              await dental('lesson',lesson)
              await dental('jump',pos)
              for (let k=0;k<6;k++) await tick()
              // Play draws this cursor before advancing the clock. Compare
              // it to the stationary frame outside the timed loop.
              const reference = canvas.toDataURL()
              const stats = {minPixels:Infinity, samples:0, resolves:0}
              const samples = []
              await dental('play')
              await tick()
              const matches = canvas.toDataURL() === reference
              await tick()
              record = stats
              let previous = await tick()
              for(let i=0;i<28;i++) {
                const now = await tick()
                samples.push(now-previous)
                previous=now
              }
              record=null
              await dental('pause')
              samples.sort((a,b)=>a-b)
              output.push([lesson,pos,native,stats.minPixels,stats.samples,stats.resolves,matches,
                Math.round(samples[14]),Math.round(samples[26]),Math.round(samples[27])])
              return matches && stats.minPixels===native && stats.samples>=4 &&
                stats.resolves<=29 && canvas.width*canvas.height===native
            }
            const ok=[]
            try {
              for(const [i,position] of [[0,3.3],[0,4.36],[1,8.35],[3,2.36],[3,3.4],[4,3.39],[5,4.3],[6,4.35]]) {
                ok.push(await run(i,position))
              }
              return {passed:ok.every(Boolean), table:JSON.stringify(output)}
            } finally {
              for (const [name,fn] of Object.entries(original)) gl[name]=fn
            }
            """, arguments: [:], in: nil, contentWorld: .page)
        let result = try XCTUnwrap(report as? [String: Any])
        print("PLAYREPORT", result["table"] ?? "")
        XCTAssertEqual(result["passed"] as? Bool, true)
        try await screenshot()
    }
}
