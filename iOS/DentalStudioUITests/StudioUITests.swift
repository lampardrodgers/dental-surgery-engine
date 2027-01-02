import XCTest

@MainActor
final class StudioUITests: XCTestCase {
    private let app = XCUIApplication()
    private var isWide: Bool { app.frame.width >= 700 || app.frame.width > app.frame.height }

    override func setUp() async throws {
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
        app.launchEnvironment["DENTAL_UI_TESTS"] = "1"
        app.launchArguments = ["-AppleLanguages", "(zh-Hans)", "-AppleLocale", "zh_CN"]
        app.launch()
        XCTAssertTrue(button("scene.immersive").waitForExistence(timeout: 25))
    }

    private func button(_ name: String) -> XCUIElement { app.buttons[name].firstMatch }

    private func tap(_ name: String, file: StaticString = #filePath, line: UInt = #line) {
        let item = button(name)
        XCTAssertTrue(item.exists || item.waitForExistence(timeout: 6), "Missing \(name)", file: file, line: line)
        item.tap()
    }

    private func capture(_ name: String) throws {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    /// Selection is a change of content, never a request to resize the scene.
    private func fixedGeometry() -> [CGRect] {
        let scene = app.webViews.firstMatch
        return [scene.frame, button("scene.reset").frame, button("scene.immersive").frame,
                button("view.anatomy").frame, button("studio.tooth").frame]
    }

    private func assertStationary(_ expected: [CGRect], file: StaticString = #filePath, line: UInt = #line) {
        let actual = fixedGeometry()
        print("Scene before \(expected[0]), after \(actual[0])")
        XCTAssertEqual(actual, expected, "Scene or controls moved", file: file, line: line)
    }

    private func settledHandle() -> CGFloat {
        let handle = button("layers.toggle")
        var last = handle.frame.minY
        // Wait for the native spring to finish before measuring. A starting
        // frame recorded in flight would mix opening the panel with a pick.
        for _ in 0..<12 {
            Thread.sleep(forTimeInterval: 0.12)
            let position = handle.frame.minY
            if abs(position - last) < 0.1 { return position }
            last = position
        }
        XCTFail("The layer panel did not settle")
        return last
    }

    func testDrawerTracksTheFinger() throws {
        guard !isWide else { return }
        let tab = button("view.whole").frame
        let closed = settledHandle()
        func drag(_ distance: CGFloat) -> CGFloat {
            let point = button("layers.toggle").coordinate(withNormalizedOffset: .init(dx: 0.6, dy: 0.45))
            point.press(forDuration: 0.09, thenDragTo: point.withOffset(CGVector(dx: 0, dy: distance)),
                        withVelocity: .init(rawValue: 120), thenHoldForDuration: 0.34)
            XCTAssertEqual(button("view.whole").frame, tab)
            return settledHandle()
        }
        let middle = drag(-92)
        try capture("DrawerHalf")
        XCTAssertGreaterThan(closed - middle, 50)
        XCTAssertLessThan(closed - middle, 137)
        let open = drag(-112)
        try capture("DrawerOpen")
        XCTAssertGreaterThan(middle - open, 43)
        XCTAssertTrue(button("layers.all").isHittable)
        let down = drag(90)
        XCTAssertGreaterThan(down - open, 42)
        XCTAssertLessThan(down, closed - 35)
        let end = drag(126)
        XCTAssertEqual(end, closed, accuracy: 1)
        XCTAssertFalse(button("layer.3").isHittable)
    }

    func testStructure() throws {
        try capture("Home")
        tap("view.anatomy")
        if !isWide { tap("layers.toggle"); _ = settledHandle() }
        let grid = fixedGeometry()
        let selectedRow = button("layer.3").frame
        tap("layer.3")
        let transparency = app.sliders["slider.transparency"]
        XCTAssertTrue(transparency.waitForExistence(timeout: 4))
        transparency.adjust(toNormalizedSliderPosition: 0.37)
        try capture("Layers")
        assertStationary(grid)
        XCTAssertEqual(button("layer.3").frame, selectedRow)
        tap("layer.3")
        XCTAssertTrue(transparency.waitForNonExistence(timeout: 4))
        assertStationary(grid)
        tap("solo.5")
        tap("layers.all")
        tap("visible.0")
        tap("layers.all")
        if !isWide { tap("layers.toggle"); _ = settledHandle() }
        tap("view.section")
        tap("横切")
        app.sliders["slider.amount"].adjust(toNormalizedSliderPosition: 0.68)
        try capture("Section")
        tap("view.explode")
        try capture("Explode")
        tap("view.xray")
        tap("scene.immersive")
        XCTAssertFalse(button("view.whole").exists)
        tap("scene.immersive")
        tap("view.whole")
        tap("scene.face")
        tap("scene.reset")
        XCUIDevice.shared.orientation = .landscapeLeft
        if button("layers.toggle").exists { tap("layers.toggle") }
        XCTAssertTrue(button("layer.0").waitForExistence(timeout: 5))
        try capture("WideLayers")
        XCUIDevice.shared.orientation = .portrait
    }
}

extension StudioUITests {
    func testArchAndPicker() throws {
        XCTAssertFalse(button("studio.atlas").exists)
        tap("studio.tooth")
        XCTAssertTrue(button("arch.anatomy").waitForExistence(timeout: 8))
        XCTAssertTrue(button("牙位图").isSelected)
        try capture("Arch")
        let archScene = app.webViews.firstMatch.frame
        tap("上颌")
        XCTAssertFalse(app.sliders["slider.angle"].exists)
        XCTAssertEqual(app.webViews.firstMatch.frame, archScene)
        app.descendants(matching: .any)["arch.gums"].firstMatch.tap()
        app.descendants(matching: .any)["arch.ids"].firstMatch.tap()
        tap("列表")
        tap("右上")
        XCTAssertFalse(button("arch.anatomy").exists)
        try capture("Teeth")
        tap("牙位图")
        XCTAssertTrue(button("上颌").isSelected)
        XCTAssertEqual(app.webViews.firstMatch.frame, archScene)
        tap("列表")
        tap("右上")
        if !button("tooth.16").isHittable || button("tooth.16").frame.maxY > app.frame.height - 85 {
            app.swipeUp()
        }
        tap("tooth.16")
        XCTAssertTrue(button("studio.tooth").waitForExistence(timeout: 6))
        XCTAssertTrue(button("studio.tooth").label.contains("第一磨牙"))
        try capture("UpperMolar")
        tap("studio.tooth")
        XCTAssertTrue(button("tooth.16").waitForExistence(timeout: 6))
        XCTAssertTrue(button("列表").isSelected)
        let scan = button("tooth.scan")
        if !scan.isHittable { app.swipeUp() }
        tap("tooth.scan")
        XCTAssertTrue(button("studio.tooth").waitForExistence(timeout: 6))
        XCTAssertTrue(button("studio.tooth").label.contains("标本"))
        try capture("Specimen")
        // A fresh web view and process should still open the last native layout.
        app.terminate()
        app.launch()
        XCTAssertTrue(button("studio.tooth").waitForExistence(timeout: 25))
        tap("studio.tooth")
        XCTAssertTrue(button("tooth.37").waitForExistence(timeout: 6))
        XCTAssertTrue(button("列表").isSelected)
        tap("牙位图")
        tap("arch.anatomy")
        XCTAssertTrue(button("studio.tooth").waitForExistence(timeout: 6))
        tap("studio.tooth")
        XCTAssertTrue(button("arch.open").waitForExistence(timeout: 6))
        tap("arch.back")
        XCTAssertTrue(button("studio.tooth").waitForExistence(timeout: 6))
    }

    func testToothSearchAndRotation() throws {
        tap("studio.tooth")
        tap("列表")
        let field = app.searchFields.firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 5))
        field.tap()
        field.typeText("16")
        XCTAssertTrue(button("tooth.16").waitForExistence(timeout: 4))
        XCTAssertFalse(button("tooth.37").exists)
        try capture("Search")
        tap("tooth.16")
        XCTAssertTrue(button("studio.tooth").waitForExistence(timeout: 6))
        XCTAssertTrue(button("studio.tooth").label.contains("第一磨牙"))
        tap("studio.tooth")
        XCTAssertTrue(button("tooth.16").waitForExistence(timeout: 6))
        XCTAssertTrue(button("右上").isSelected)
        XCUIDevice.shared.orientation = .landscapeLeft
        XCTAssertTrue(field.wait(for: \.isHittable, toEqual: true, timeout: 4))
        XCTAssertGreaterThan(app.frame.width, app.frame.height)
        try capture("WideList")
        tap("牙位图")
        XCTAssertTrue(button("arch.open").waitForExistence(timeout: 6))
        try capture("WideMap")
        tap("arch.back")
        XCTAssertTrue(button("studio.tooth").waitForExistence(timeout: 6))
        XCTAssertTrue(button("studio.tooth").label.contains("第一磨牙"))
        XCUIDevice.shared.orientation = .portrait
    }

    func testSwitchCourseEditions() throws {
        tap("手术演示")
        tap("lesson.choose")
        tap("根管治疗")
        try capture("CourseHeader")
        let chooser = app.segmentedControls["lesson.edition"].firstMatch
        XCTAssertTrue(chooser.waitForExistence(timeout: 6))
        let scene = app.webViews.firstMatch
        let frame = scene.frame
        let play = button("lesson.play").frame
        let short = chooser.buttons["简化版"]
        let full = chooser.buttons["完整版"]
        XCTAssertTrue(full.isSelected)
        short.tap()
        XCTAssertTrue(short.isSelected)
        XCTAssertEqual(scene.frame, frame)
        XCTAssertEqual(button("lesson.play").frame, play)
        try capture("SimplePlayback")
        tap("lesson.steps")
        let last = button("stage.9")
        if !last.isHittable { app.swipeUp() }
        XCTAssertTrue(last.waitForExistence(timeout: 3))
        XCTAssertFalse(button("stage.10").exists)
        try capture("SimpleChapters")
        tap("stage.9")
        XCTAssertTrue(app.staticTexts["戴入修复冠"].waitForExistence(timeout: 4))
        XCTAssertEqual(scene.frame, frame)
        full.tap()
        XCTAssertTrue(full.isSelected)
        XCTAssertFalse(app.staticTexts["戴入修复冠"].exists)
        short.tap()
        XCTAssertTrue(app.staticTexts["戴入修复冠"].waitForExistence(timeout: 4))
        try capture("SimpleCrown")
        tap("lesson.practice")
        XCTAssertTrue(button("practice.recenter").waitForExistence(timeout: 5))
        let target = scene.buttons.firstMatch
        XCTAssertTrue(target.waitForExistence(timeout: 4))
        target.press(forDuration: 0.32)
        XCTAssertTrue(button("practice.undo").isEnabled)
        try capture("SimpleExercise")
        full.tap()
        XCTAssertTrue(button("practice.confirm").waitForExistence(timeout: 4))
        XCTAssertFalse(button("practice.undo").isEnabled)
        short.tap()
        XCTAssertTrue(button("practice.recenter").waitForExistence(timeout: 4))
        XCTAssertTrue(button("practice.undo").isEnabled)
        tap("practice.exit")
        XCTAssertTrue(short.isSelected)
        tap("lesson.choose")
        tap("牙周洁治")
        XCTAssertTrue(short.isSelected)
        try capture("SimpleCleaning")
        if app.frame.width < 700 {
            XCUIDevice.shared.orientation = .landscapeLeft
            XCTAssertTrue(button("lesson.play").waitForExistence(timeout: 4))
            if button("lesson.editionMenu").exists {
                tap("lesson.editionMenu")
                try capture("NarrowChoice")
                tap("完整版 · 9 步")
            } else {
                full.tap()
            }
            XCUIDevice.shared.orientation = .portrait
            XCTAssertTrue(chooser.waitForExistence(timeout: 5))
            XCTAssertTrue(full.isSelected)
        }
        tap("lesson.choose")
        tap("自由去除")
        XCTAssertFalse(chooser.exists)
        XCTAssertFalse(button("lesson.editionMenu").exists)
        tap("病变演示")
        XCTAssertFalse(chooser.exists)
        XCTAssertFalse(button("lesson.editionMenu").exists)
    }

    func testPlaybackAndPractice() throws {
        tap("病变演示")
        let canvas = app.webViews.firstMatch
        let disease = canvas.frame
        tap("lesson.play")
        let slider = app.sliders["slider.time"]
        XCTAssertTrue(slider.waitForExistence(timeout: 4))
        slider.adjust(toNormalizedSliderPosition: 0.66)
        try capture("Disease")
        XCTAssertEqual(canvas.frame, disease)
        tap("lesson.compare")
        XCTAssertEqual(canvas.frame, disease)
        tap("lesson.compare")
        tap("手术演示")
        tap("lesson.choose")
        tap("根管治疗")
        let procedure = canvas.frame
        let controls = button("lesson.play").frame
        tap("lesson.steps")
        tap("lesson.chapters")
        tap("chapter.7")
        XCTAssertTrue(button("stage.10").waitForExistence(timeout: 4))
        try capture("Chapters")
        tap("stage.10")
        try capture("Canal")
        XCTAssertEqual(canvas.frame, procedure)
        XCTAssertEqual(button("lesson.play").frame, controls)
        tap("lesson.play")
        tap("lesson.play")
        tap("lesson.practice")
        XCTAssertTrue(button("practice.recenter").waitForExistence(timeout: 5))
        try capture("Practice")
        let practice = canvas.frame
        let target = app.webViews.firstMatch.buttons.firstMatch
        XCTAssertTrue(target.waitForExistence(timeout: 5))
        target.press(forDuration: 0.55)
        XCTAssertTrue(button("practice.undo").isEnabled)
        XCTAssertEqual(canvas.frame, practice)
        tap("结构探索")
        XCTAssertTrue(app.alerts.firstMatch.waitForExistence(timeout: 3))
        tap("继续练习")
        XCTAssertTrue(button("practice.undo").isEnabled)
        tap("practice.undo")
        XCTAssertEqual(canvas.frame, practice)
        tap("view.section")
        tap("practice.recenter")
        XCUIDevice.shared.orientation = .landscapeLeft
        XCTAssertTrue(button("practice.exit").waitForExistence(timeout: 6))
        try capture("WidePractice")
        tap("practice.exit")
        XCTAssertTrue(button("lesson.play").waitForExistence(timeout: 6))
        try capture("Wide")
        XCUIDevice.shared.orientation = .portrait
    }

    func testCheckpointsAndRestorationPractice() throws {
        tap("手术演示")
        tap("lesson.choose")
        tap("根管治疗")
        tap("lesson.practice")
        XCTAssertTrue(button("practice.confirm").waitForExistence(timeout: 5))
        let scene = app.webViews.firstMatch
        let work = scene.frame
        XCTAssertFalse(button("practice.undo").isEnabled)
        try capture("Observation")
        tap("practice.confirm")
        XCTAssertTrue(button("practice.undo").isEnabled)
        XCTAssertEqual(scene.frame, work)
        tap("practice.confirm")
        XCTAssertTrue(button("practice.recenter").waitForExistence(timeout: 4))
        XCTAssertEqual(scene.frame, work)
        try capture("Isolation")
        tap("practice.undo")
        XCTAssertTrue(button("practice.confirm").isHittable)
        tap("practice.exit")

        for (name, id) in [("牙冠修复", "Crown"), ("牙周洁治", "Scaling")] {
            tap("lesson.choose")
            tap(name)
            tap("lesson.practice")
            XCTAssertTrue(button("practice.recenter").waitForExistence(timeout: 4))
            let target = scene.buttons.firstMatch
            XCTAssertTrue(target.waitForExistence(timeout: 4))
            target.press(forDuration: 0.48)
            XCTAssertTrue(button("practice.undo").isEnabled)
            try capture(id)
            tap("practice.exit")
        }
    }

    func testDrillAndClinic() throws {
        tap("手术演示")
        tap("lesson.choose")
        tap("自由去除")
        let canvas = app.webViews.firstMatch
        canvas.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
        XCTAssertTrue(button("drill.undo").isEnabled)
        try capture("FreeDrill")
        tap("drill.undo")
        XCTAssertFalse(button("drill.undo").isEnabled)
        let surface = canvas.frame
        app.switches["drill.continuous"].tap()
        XCTAssertEqual(canvas.frame, surface)
        canvas.pinch(withScale: 1.38, velocity: 2)
        XCTAssertFalse(button("drill.undo").isEnabled, "Pinching cannot cut the tooth")
        tap("scene.reset")
        let start = canvas.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.45))
        let end = canvas.coordinate(withNormalizedOffset: CGVector(dx: 0.6, dy: 0.45))
        start.press(forDuration: 0.3, thenDragTo: end)
        XCTAssertTrue(button("drill.undo").isEnabled)
        tap("drill.undo")
        XCTAssertFalse(button("drill.undo").isEnabled)
        tap("studio.more")
        try capture("Menu")
        tap("三维诊所")
        XCTAssertTrue(button("clinic.reset").waitForExistence(timeout: 6))
        try capture("Clinic")
        tap("clinic.reset")
        tap("clinic.background")
        XCTAssertTrue(button("studio.more").waitForExistence(timeout: 4))
        tap("studio.more")
        tap("导出模型")
        try capture("Models")
        tap("完成")
    }
}

extension StudioUITests {
    func testSceneGestures() throws {
        let canvas = app.webViews.firstMatch
        let center = canvas.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.51))
        let baseline = fixedGeometry()
        center.tap()
        let slider = app.sliders["slider.transparency"]
        XCTAssertTrue(slider.waitForExistence(timeout: 4))
        try capture("Pinned")
        assertStationary(baseline)
        let empty = canvas.coordinate(withNormalizedOffset: CGVector(dx: 0.15, dy: 0.82))
        empty.tap()
        XCTAssertTrue(slider.waitForNonExistence(timeout: 4))
        assertStationary(baseline)
        center.press(forDuration: 0.1, thenDragTo: center.withOffset(CGVector(dx: 104, dy: 6)))
        try capture("Turned")
        canvas.pinch(withScale: 1.45, velocity: 2)
        try capture("Zoom")
        tap("scene.reset")
        tap("scene.face")
        XCTAssertFalse(button("scene.face").isSelected)
        tap("scene.tags")
        XCTAssertTrue(button("scene.tags").isSelected)
        assertStationary(baseline)
        try capture("Labels")
        if canvas.frame.width < 620 {
            // The bottom-centre label is the vein, between the other two
            // entries. Hit the edge of its touch area, outside the glyphs.
            let legend = canvas.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 1))
            legend.withOffset(CGVector(dx: -24, dy: -17)).tap()
            XCTAssertTrue(slider.waitForExistence(timeout: 4))
            XCTAssertTrue(slider.label.contains("静脉"))
            assertStationary(baseline)
            tap("layers.clear")
            XCTAssertTrue(slider.waitForNonExistence(timeout: 4))
            assertStationary(baseline)
        }
    }

    func testShareAndFiles() throws {
        // The system file picker runs in another process. The app's
        // underlying controls can exist before they can receive a tap.
        func dismissPicker(returningTo id: String) {
            let cancel = button("取消")
            XCTAssertTrue(cancel.wait(for: \.isHittable, toEqual: true, timeout: 6))
            cancel.tap()
            XCTAssertTrue(button(id).wait(for: \.isHittable, toEqual: true, timeout: 6))
        }

        tap("studio.more")
        tap("保存图片")
        XCTAssertTrue(button("image.files").waitForExistence(timeout: 6))
        try capture("ImagePreview")
        tap("image.files")
        XCTAssertTrue(button("取消").waitForExistence(timeout: 6))
        try capture("ImageExport")
        dismissPicker(returningTo: "image.close")
        tap("image.close")
        XCTAssertTrue(button("studio.more").wait(for: \.isHittable, toEqual: true, timeout: 6))
        tap("studio.more")
        tap("保存当前演示")
        XCTAssertTrue(button("取消").waitForExistence(timeout: 6))
        try capture("Export")
        dismissPicker(returningTo: "studio.more")
        tap("studio.more")
        tap("载入演示")
        XCTAssertTrue(button("取消").waitForExistence(timeout: 6))
        try capture("Import")
        dismissPicker(returningTo: "studio.more")
        tap("studio.more")
        tap("操作说明与资料")
        try capture("Guide")
        tap("完成")
    }
}

extension StudioUITests {
    func testImmersivePlaybackAndRewind() throws {
        let play = button("lesson.play")
        let rewind = button("lesson.rewind")
        let time = app.sliders["slider.time"]
        let toggle = button("scene.immersive")
        tap("手术演示")
        tap("lesson.choose")
        tap("根管治疗")
        XCTAssertTrue(rewind.waitForExistence(timeout: 5))
        XCTAssertFalse(rewind.isEnabled)
        time.adjust(toNormalizedSliderPosition: 0.38)
        XCTAssertTrue(rewind.wait(for: \.isEnabled, toEqual: true, timeout: 5))
        try capture("Controls")
        tap("scene.immersive")
        XCTAssertFalse(button("lesson.practice").exists)
        XCTAssertTrue(play.isHittable)
        XCTAssertTrue(time.isHittable)
        XCTAssertTrue(rewind.isEnabled)
        let frame = app.webViews.firstMatch.frame
        try capture("Immersive")
        play.tap()
        XCTAssertTrue(play.wait(for: \.label, toEqual: "暂停", timeout: 4))
        play.tap()
        XCTAssertTrue(play.wait(for: \.label, toEqual: "播放", timeout: 4))
        tap("lesson.compare")
        rewind.tap()
        XCTAssertTrue(rewind.wait(for: \.isEnabled, toEqual: false, timeout: 4))
        XCTAssertEqual(rewind.value as? String, "0:00")
        XCTAssertFalse(button("lesson.compare").isEnabled)
        XCTAssertEqual(app.webViews.firstMatch.frame, frame)
        tap("lesson.next")
        XCTAssertTrue(rewind.wait(for: \.isEnabled, toEqual: true, timeout: 5))
        rewind.tap()
        XCTAssertTrue(rewind.wait(for: \.isEnabled, toEqual: false, timeout: 5))
        XCUIDevice.shared.orientation = .landscapeLeft
        XCTAssertTrue(play.wait(for: \.isHittable, toEqual: true, timeout: 6))
        XCTAssertTrue(time.isHittable)
        time.adjust(toNormalizedSliderPosition: 0.72)
        try capture("ImmersiveWide")
        play.tap()
        XCTAssertTrue(play.wait(for: \.label, toEqual: "暂停", timeout: 4))
        toggle.tap()
        XCTAssertTrue(play.wait(for: \.label, toEqual: "暂停", timeout: 4))
        XCUIDevice.shared.orientation = .portrait
        XCTAssertTrue(rewind.wait(for: \.isHittable, toEqual: true, timeout: 5))
        rewind.tap()
        XCTAssertTrue(rewind.wait(for: \.isEnabled, toEqual: false, timeout: 5))
        XCTAssertEqual(play.label, "播放")
        tap("lesson.practice")
        toggle.tap()
        XCTAssertFalse(play.exists)
        XCTAssertFalse(rewind.exists)
        toggle.tap()
        tap("practice.exit")
        tap("病变演示")
        toggle.tap()
        XCTAssertTrue(play.isHittable)
        time.adjust(toNormalizedSliderPosition: 0.52)
        XCTAssertTrue(rewind.wait(for: \.isEnabled, toEqual: true, timeout: 5))
        try capture("PathologyWidePlayer")
        rewind.tap()
        XCTAssertTrue(rewind.wait(for: \.isEnabled, toEqual: false, timeout: 5))
        toggle.tap()
        XCTAssertEqual(play.label, "播放")
    }
}

extension StudioUITests {
    func testZoomAndMoveCutawayAndParts() throws {
        let model = app.webViews.firstMatch
        tap("view.anatomy")
        let cutaway = fixedGeometry()
        model.pinch(withScale: 2.2, velocity: 2.3)
        let crown = model.coordinate(withNormalizedOffset: .init(dx: 0.36, dy: 0.39))
        crown.press(forDuration: 0.08, thenDragTo: crown.withOffset(.init(dx: 58, dy: -21)))
        try capture("AnatomyZoom")
        assertStationary(cutaway)
        tap("scene.reset")
        tap("view.explode")
        let amount = app.sliders["slider.amount"]
        XCTAssertTrue(amount.waitForExistence(timeout: 4))
        let parts = fixedGeometry()
        amount.adjust(toNormalizedSliderPosition: 0.64)
        model.pinch(withScale: 1.65, velocity: 1.9)
        let dentin = model.coordinate(withNormalizedOffset: .init(dx: 0.74, dy: 0.24))
        dentin.press(forDuration: 0.08, thenDragTo: dentin.withOffset(.init(dx: -52, dy: 22)))
        try capture("ExplodedZoom")
        assertStationary(parts)
        amount.adjust(toNormalizedSliderPosition: 0.37)
        amount.adjust(toNormalizedSliderPosition: 0.91)
        tap("scene.reset")
        assertStationary(parts)
        tap("scene.immersive")
        let expanded = model.frame
        model.pinch(withScale: 1.54, velocity: 1.8)
        try capture("ExplodedImmersive")
        XCTAssertEqual(model.frame, expanded)
        tap("scene.immersive")
        tap("view.anatomy")
        assertStationary(cutaway)
    }

    func testFullScreenNervesAndXRay() throws {
        tap("view.xray")
        if !isWide { tap("layers.toggle"); _ = settledHandle() }
        tap("solo.6")
        if !isWide { tap("layers.toggle"); _ = settledHandle() }
        tap("scene.immersive")
        let scene = app.webViews.firstMatch
        let frame = scene.frame
        try capture("NerveOverview")
        scene.pinch(withScale: 2.1, velocity: 1.7)
        try capture("NerveDetail")
        XCTAssertEqual(scene.frame, frame)
        tap("scene.immersive")
        tap("scene.reset")
        if !isWide { tap("layers.toggle"); _ = settledHandle() }
        tap("layers.all")
        if !isWide { tap("layers.toggle"); _ = settledHandle() }
        tap("view.whole")
        tap("view.xray")
        tap("scene.immersive")
        scene.pinch(withScale: 3, velocity: 2.2)
        let start = scene.coordinate(withNormalizedOffset: .init(dx: 0.4, dy: 0.6))
        start.press(forDuration: 0.08, thenDragTo: start.withOffset(.init(dx: 64, dy: -32)))
        try capture("XRayDetail")
        XCTAssertEqual(scene.frame, frame)
        tap("scene.immersive")
        XCTAssertTrue(button("scene.reset").isHittable)
        tap("scene.reset")
    }

    func testExampleMenus() throws {
        tap("病变演示")
        tap("lesson.choose")
        XCTAssertTrue(button("牙周病").isEnabled)
        try capture("DiseaseOptions")
        tap("牙周病")
        tap("lesson.steps")
        XCTAssertTrue(button("stage.1").isEnabled)
        try capture("DiseaseSteps")
        tap("stage.1")
        tap("lesson.choose")
        XCTAssertTrue(button("牙髓炎").isEnabled)
        try capture("DiseasePaused")
        tap("牙髓炎")
        tap("手术演示")
        tap("lesson.choose")
        XCTAssertTrue(button("拔牙").isEnabled)
        XCTAssertTrue(button("种植牙").isEnabled)
        try capture("SurgeryOptions")
        tap("根管治疗")
    }

    func testExtractionAndImplant() throws {
        tap("手术演示")
        let chooser = app.segmentedControls["lesson.edition"].firstMatch
        let canvas = app.webViews.firstMatch
        let frame = canvas.frame
        for (name, intro, third, id) in [
            ("拔牙", "认识牙槽窝", "清洁拔牙窝", "Extraction"),
            ("种植牙", "观察缺牙区", "植入种植体", "Implant"),
        ] {
            tap("lesson.choose")
            tap(name)
            XCTAssertTrue(app.staticTexts[intro].waitForExistence(timeout: 5))
            XCTAssertTrue(chooser.buttons["完整版"].isSelected)
            XCTAssertEqual(canvas.frame, frame)
            try capture(id + "Overview")
            chooser.buttons["简化版"].tap()
            tap("lesson.steps")
            tap("stage.3")
            XCTAssertTrue(app.staticTexts[third].waitForExistence(timeout: 5))
            try capture(id + "Simple")
            chooser.buttons["完整版"].tap()
            XCTAssertTrue(app.staticTexts[third].waitForExistence(timeout: 5))
            tap("lesson.rewind")
            XCTAssertTrue(app.staticTexts[intro].waitForExistence(timeout: 5))
            let time = app.sliders["slider.time"]
            time.adjust(toNormalizedSliderPosition: name == "拔牙" ? 0.39 : 0.235)
            try capture(id + "InProgress")
            XCTAssertEqual(canvas.frame, frame)
            tap("lesson.compare")
            try capture(id + "Before")
            tap("lesson.compare")
            if name == "种植牙" {
                tap("lesson.steps")
                tap("lesson.chapters")
                tap("chapter.14")
                tap("stage.14")
                XCTAssertTrue(app.staticTexts["复诊与日常维护"].waitForExistence(timeout: 5))
                try capture("ImplantRestored")
                tap("scene.tags")
                try capture("ImplantLabels")
                tap("view.explode")
                XCTAssertTrue(app.sliders["slider.amount"].waitForExistence(timeout: 4))
                XCTAssertTrue(button("view.explode").isSelected)
                try capture("ImplantParts")
                tap("scene.tags")
                tap("view.anatomy")
            }
            tap("lesson.rewind")
            tap("lesson.practice")
            XCTAssertTrue(button("practice.confirm").waitForExistence(timeout: 5))
            tap("practice.confirm")
            tap("practice.confirm")
            XCTAssertTrue(button("practice.recenter").waitForExistence(timeout: 5))
            let target = canvas.buttons.firstMatch
            XCTAssertTrue(target.waitForExistence(timeout: 4))
            target.press(forDuration: 0.48)
            XCTAssertTrue(button("practice.undo").isEnabled)
            try capture(id + "Practice")
            tap("practice.exit")
        }
    }
}
