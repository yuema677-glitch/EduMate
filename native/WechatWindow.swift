import AppKit
import ScreenCaptureKit

// ScreenCaptureKit captures only the selected SCWindow, never an entire display.
@main struct WechatWindow {
    @available(macOS 14.0, *)
    static func key(_ w: SCWindow) -> String? {
        let work = CommandLine.arguments[1].hasPrefix("work-")
        guard let app = w.owningApplication, app.bundleIdentifier == (work ? "com.tencent.WeWorkMac" : "com.tencent.xinWeChat"),
              w.isOnScreen, w.windowLayer == 0, w.frame.width >= 260, w.frame.height >= 180,
              let title = w.title, !title.isEmpty else { return nil }
        return "\(w.windowID)\t\(app.processID)\t" + Data(title.utf8).base64EncodedString()
    }
    static func main() async throws {
        guard #available(macOS 14.0, *) else { exit(8) }
        let mode = CommandLine.arguments[1].replacingOccurrences(of: "work-", with: "")
        let windows = try await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: true).windows
        if mode == "list" {
            for w in windows { if let token = key(w) { print(token) } }
            return
        }
        guard mode == "capture", let token = readLine(),
              let w = windows.first(where: { key($0) == token }) else { exit(2) }
        let filter = SCContentFilter(desktopIndependentWindow: w)
        let config = SCStreamConfiguration()
        config.width = Int(w.frame.width * CGFloat(filter.pointPixelScale))
        config.height = Int(w.frame.height * CGFloat(filter.pointPixelScale))
        guard config.width * config.height <= 18000000 else { exit(5) }
        config.showsCursor = false
        config.ignoreShadowsSingleWindow = true
        let image = try await SCScreenshotManager.captureImage(contentFilter: filter, configuration: config)
        let verify = try await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: true)
        guard verify.windows.contains(where: { key($0) == token }),
              let data = NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:]) else { exit(7) }
        FileHandle.standardOutput.write(data)
    }
}
