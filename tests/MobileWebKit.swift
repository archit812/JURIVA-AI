import AppKit
import WebKit

@main
struct MobileWebKit {
    @MainActor static func main() {
        let app = NSApplication.shared
        let bridge = DeviceBridge()
        let view = bridge.make()
        view.frame = NSRect(x: 0, y: 0, width: 390, height: 800)
        Task { @MainActor in
            defer { withExtendedLifetime(bridge) {} }
            do {
                for _ in 0..<100 {
                    if bridge.loaded { break }
                    try await Task.sleep(for: .milliseconds(100))
                }
                guard bridge.loaded else { print("Navigation failed"); exit(1) }
                let result = try await view.callAsyncJavaScript("""
                    if(!isSecureContext || !crypto.subtle || !indexedDB || !window.openJuriva)
                        throw Error("Unavailable web platform API")
                    await window.openJuriva(btoa("x".repeat(32)))
                    if(!document.body.innerText.includes("Pair with your Mac")) throw Error(document.body.innerText)
                    window.lockJuriva()
                    return document.body.innerText.includes("Workspace locked")
                    """, arguments: [:], in: nil, contentWorld: .page)
                guard result as? Bool == true else { exit(1) }
                print("WKWebView workspace, ephemeral storage, test key and lock passed")
                exit(0)
            } catch { print(error); exit(1) }
        }
        app.run()
    }
}
