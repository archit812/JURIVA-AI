import SwiftUI
import WebKit
import LocalAuthentication
import Security
#if os(iOS)
import UIKit
import UserNotifications
#endif

// Do not fall back to a synced or unprotected secret if enrollment changes.
enum WorkspaceKey {
    enum Failure: Error { case denied }

    static func read(context: LAContext) throws -> Data {
        let base: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "com.juriva.briefreader.devices",
            kSecAttrAccount as String: "local-workspace",
            kSecUseAuthenticationContext as String: context
        ]
        var query = base
        query[kSecReturnData as String] = true
        var item: CFTypeRef?
        let result = SecItemCopyMatching(query as CFDictionary, &item)
        if result == errSecSuccess, let key = item as? Data, key.count == 32 { return key }
        guard result == errSecItemNotFound,
              let acl = SecAccessControlCreateWithFlags(nil,
                kSecAttrAccessibleWhenUnlockedThisDeviceOnly, .biometryCurrentSet, nil)
        else { throw Failure.denied }
        var bytes = [UInt8](repeating: 0, count: 32)
        guard SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess
        else { throw Failure.denied }
        let key = Data(bytes)
        var add = base
        add[kSecAttrAccessControl as String] = acl
        add[kSecValueData as String] = key
        guard SecItemAdd(add as CFDictionary, nil) == errSecSuccess else { throw Failure.denied }
        return key
    }
}

@MainActor
final class DeviceBridge: NSObject, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
    weak var web: WKWebView?
    var context: LAContext?
    var loaded = false
    var picking = false
    #if os(macOS)
    func webView(_ view: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor ([URL]?) -> Void) {
        guard frame.isMainFrame else { completionHandler(nil); return }
        let panel = NSOpenPanel()
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = false
        picking = true
        panel.begin { [weak self] status in
            self?.picking = false
            completionHandler(status == .OK ? panel.urls : nil)
        }
    }
    #endif

    func make() -> WKWebView {
        loaded = false
        let config = WKWebViewConfiguration()
        #if WORKSPACE_TEST
        config.websiteDataStore = .nonPersistent()
        #endif
        #if os(iOS)
        config.allowsInlineMediaPlayback = true
        #endif
        config.userContentController.add(self, name: "juriva")
        let view = WKWebView(frame: .zero, configuration: config)
        web = view
        view.uiDelegate = self
        view.navigationDelegate = self
        if let url = Bundle.main.url(forResource: "index", withExtension: "html"),
           let html = try? String(contentsOf: url, encoding: .utf8) {
            view.loadHTMLString(html, baseURL: URL(string: "https://mobile.juriva.invalid/"))
        } else {
            view.loadHTMLString("Missing workspace bundle. Rebuild the reader.", baseURL: nil)
        }
        return view
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
        decisionHandler(!loaded && action.navigationType == .other && action.targetFrame?.isMainFrame == true ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { loaded = true }

    func close() {
        context?.invalidate()
        context = nil
        web?.evaluateJavaScript("window.lockJuriva?.()")
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.webView === web, let action = message.body as? String else { return }
        if action == "unlock" && context == nil {
            let auth = LAContext()
            context = auth
            auth.localizedFallbackTitle = ""
            Task {
                defer { if context === auth { context = nil }; auth.invalidate() }
                do {
                    guard try await auth.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics,
                        localizedReason: "Open your paired Juriva workspace"), context === auth
                    else { throw WorkspaceKey.Failure.denied }
                    let key = try WorkspaceKey.read(context: auth).base64EncodedString()
                    guard context === auth else { return }
                    _ = try await web?.evaluateJavaScript("window.openJuriva('\(key)');void 0")
                } catch {
                    _ = try? await web?.evaluateJavaScript("document.getElementById('status').textContent='Check biometric enrollment and try again.'")
                }
            }
        }
        if action == "push" {
            #if os(iOS)
            DeviceDelegate.target = self
            Task {
                let enabled = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])
                if enabled == true { UIApplication.shared.registerForRemoteNotifications() }
                else { push("") }
            }
            #else
            push("")
            #endif
        }
    }

    func push(_ token: String) {
        web?.evaluateJavaScript("window.jurivaPush('\(token)');void 0")
    }
}

#if os(iOS)
@MainActor
final class DeviceDelegate: NSObject, UIApplicationDelegate {
    static weak var target: DeviceBridge?
    func application(_ app: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken token: Data) {
        Self.target?.push("apns:" + token.map { String(format: "%02x", $0) }.joined())
    }
    func application(_ app: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        Self.target?.push("")
    }
}
struct DeviceWebView: UIViewRepresentable {
    let bridge: DeviceBridge
    func makeUIView(context: Context) -> WKWebView { bridge.make() }
    func updateUIView(_ view: WKWebView, context: Context) {}
}
#else
struct DeviceWebView: NSViewRepresentable {
    let bridge: DeviceBridge
    func makeNSView(context: Context) -> WKWebView { bridge.make() }
    func updateNSView(_ view: WKWebView, context: Context) {}
}
#endif

struct DeviceWorkspace: View {
    @State private var bridge = DeviceBridge()
    @Environment(\.scenePhase) private var phase
    var body: some View {
        DeviceWebView(bridge: bridge)
            .privacySensitive()
            .opacity(phase == .active ? 1 : 0)
            .onChange(of: phase) { _, new in
                if new == .background { bridge.close() }
                #if os(macOS)
                if new == .inactive && bridge.context == nil && !bridge.picking { bridge.close() }
                #endif
            }
            .onDisappear { bridge.close() }
    }
}
