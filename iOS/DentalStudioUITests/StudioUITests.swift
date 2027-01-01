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

    func testStructure() throws {
        try capture("Home")
        tap("view.anatomy")
        if !isWide { tap("layers.toggle") }
        tap("layer.3")
        let transparency = app.sliders["slider.transparency"]
        XCTAssertTrue(transparency.waitForExistence(timeout: 4))
        transparency.adjust(toNormalizedSliderPosition: 0.37)
        try capture("Layers")
        tap("layer.3")
        XCTAssertFalse(transparency.exists)
        tap("solo.5")
        tap("layers.all")
        tap("visible.0")
        tap("layers.all")
        if !isWide { tap("layers.toggle") }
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
        tap("studio.atlas")
        XCTAssertTrue(button("arch.anatomy").waitForExistence(timeout: 8))
        try capture("Arch")
        tap("上颌")
        XCTAssertFalse(app.sliders["slider.angle"].exists)
        app.descendants(matching: .any)["arch.gums"].firstMatch.tap()
        app.descendants(matching: .any)["arch.ids"].firstMatch.tap()
        tap("arch.teeth")
        tap("右上")
        try capture("Teeth")
        if !button("tooth.16").isHittable || button("tooth.16").frame.maxY > app.frame.height - 85 {
            app.swipeUp()
        }
        tap("tooth.16")
        XCTAssertTrue(button("arch.anatomy").wait(for: \.isHittable, toEqual: true, timeout: 4))
        tap("arch.anatomy")
        XCTAssertTrue(button("studio.tooth").waitForExistence(timeout: 6))
        XCTAssertTrue(button("studio.tooth").label.contains("第一磨牙"))
        try capture("UpperMolar")
        tap("studio.tooth")
        let scan = button("tooth.scan")
        if !scan.isHittable { app.swipeUp() }
        tap("tooth.scan")
        XCTAssertTrue(button("studio.tooth").waitForExistence(timeout: 6))
        XCTAssertTrue(button("studio.tooth").label.contains("标本"))
        try capture("Specimen")
    }

    func testPlaybackAndPractice() throws {
        tap("病变演示")
        tap("lesson.play")
        let slider = app.sliders["slider.time"]
        XCTAssertTrue(slider.waitForExistence(timeout: 4))
        slider.adjust(toNormalizedSliderPosition: 0.66)
        try capture("Disease")
        tap("lesson.compare")
        tap("lesson.compare")
        tap("手术演示")
        tap("lesson.choose")
        tap("根管治疗")
        tap("lesson.steps")
        tap("stage.3")
        try capture("Canal")
        tap("lesson.play")
        tap("lesson.play")
        tap("lesson.practice")
        XCTAssertTrue(button("practice.recenter").waitForExistence(timeout: 5))
        try capture("Practice")
        let target = app.webViews.firstMatch.buttons.firstMatch
        XCTAssertTrue(target.waitForExistence(timeout: 5))
        target.press(forDuration: 0.55)
        XCTAssertTrue(button("practice.undo").isEnabled)
        tap("practice.undo")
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
        app.switches["drill.continuous"].tap()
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
        center.tap()
        let slider = app.sliders["slider.transparency"]
        XCTAssertTrue(slider.waitForExistence(timeout: 4))
        try capture("Pinned")
        let empty = canvas.coordinate(withNormalizedOffset: CGVector(dx: 0.15, dy: 0.82))
        empty.tap()
        XCTAssertTrue(slider.waitForNonExistence(timeout: 4))
        center.press(forDuration: 0.1, thenDragTo: center.withOffset(CGVector(dx: 104, dy: 6)))
        try capture("Turned")
        canvas.pinch(withScale: 1.45, velocity: 2)
        try capture("Zoom")
        tap("scene.reset")
        tap("scene.face")
        XCTAssertFalse(button("scene.face").isSelected)
        tap("scene.tags")
        XCTAssertTrue(button("scene.tags").isSelected)
        try capture("Labels")
    }

    func testShareAndFiles() throws {
        tap("studio.more")
        tap("保存图片")
        XCTAssertTrue(button("image.files").waitForExistence(timeout: 6))
        try capture("ImagePreview")
        tap("image.files")
        XCTAssertTrue(button("取消").waitForExistence(timeout: 6))
        try capture("ImageExport")
        tap("取消")
        tap("image.close")
        tap("studio.more")
        tap("保存当前演示")
        XCTAssertTrue(button("取消").waitForExistence(timeout: 6))
        try capture("Export")
        if button("取消").exists { tap("取消") } else { app.swipeDown() }
        tap("studio.more")
        tap("载入演示")
        XCTAssertTrue(button("取消").waitForExistence(timeout: 6))
        try capture("Import")
        if button("取消").exists { tap("取消") } else { app.swipeDown() }
        tap("studio.more")
        tap("操作说明与资料")
        try capture("Guide")
        tap("完成")
    }
}
