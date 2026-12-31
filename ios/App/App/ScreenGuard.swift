import UIKit
import AVFoundation
import WebKit
import Capacitor

/// Holds the web view, and can move it inside the part of a secure text field that iOS leaves out of screenshots and recordings.
class HostViewController: UIViewController {
    private let web = AppViewController()
    private let field = UITextField()
    private var shield: UIView?

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        addChild(web)
        place(web.view, in: view)
        web.didMove(toParent: self)
    }

    func guardScreen(_ on: Bool) {
        if on, shield == nil {
            field.isSecureTextEntry = true
            field.layoutIfNeeded()
            // If a later iOS builds this field differently, the poster's watermark still protects it.
            guard let canvas = field.subviews.first(where: { String(describing: type(of: $0)).contains("Canvas") }) else { return }
            canvas.subviews.forEach { $0.removeFromSuperview() }
            canvas.isUserInteractionEnabled = true
            shield = canvas
            place(canvas, in: view)
            place(web.view, in: canvas)
        } else if !on, let canvas = shield {
            place(web.view, in: view)
            canvas.removeFromSuperview()
            shield = nil
        }
    }

    private func place(_ child: UIView, in parent: UIView) {
        child.translatesAutoresizingMaskIntoConstraints = false
        parent.addSubview(child)
        NSLayoutConstraint.activate([
            child.topAnchor.constraint(equalTo: parent.topAnchor), child.bottomAnchor.constraint(equalTo: parent.bottomAnchor),
            child.leadingAnchor.constraint(equalTo: parent.leadingAnchor), child.trailingAnchor.constraint(equalTo: parent.trailingAnchor)
        ])
    }

    override var childForStatusBarStyle: UIViewController? { web }
    override var childForStatusBarHidden: UIViewController? { web }
    override var childForHomeIndicatorAutoHidden: UIViewController? { web }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { web.supportedInterfaceOrientations }
}

class AppViewController: CAPBridgeViewController {
    /// Apple keeps each payment until Unite has given what was bought. Only here: Google Play finishes its own.
    override func instanceDescriptor() -> InstanceDescriptor {
        let descriptor = super.instanceDescriptor()
        descriptor.pluginConfigurations["NativePurchases"] = ["autoFinishTransactions": false]
        return descriptor
    }

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(ScreenGuardPlugin())
        bridge?.registerPluginInstance(AppSettingsPlugin())
        bridge?.registerPluginInstance(MoonWidgetPlugin())
    }
}

@objc(ScreenGuardPlugin)
class ScreenGuardPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "ScreenGuardPlugin"
    let jsName = "ScreenGuard"
    let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise)]

    override func load() {
        NotificationCenter.default.addObserver(self, selector: #selector(shot), name: UIApplication.userDidTakeScreenshotNotification, object: nil)
    }

    @objc private func shot() { notifyListeners("screenshot", data: [:]) }

    @objc func set(_ call: CAPPluginCall) {
        let on = call.getBool("on") ?? false
        DispatchQueue.main.async {
            (self.bridge?.viewController?.parent as? HostViewController)?.guardScreen(on)
            call.resolve()
        }
    }
}

/// What a web page can't do by itself: read the 12 or 24-hour clock chosen in the phone's settings, keep the screen on, hear whether music is already playing, empty the web view's cache, and find a newer Unite.
@objc(AppSettingsPlugin)
class AppSettingsPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "AppSettingsPlugin"
    let jsName = "AppSettings"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "clock", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "awake", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "quiet", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "newer", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "renew", returnType: CAPPluginReturnPromise)
    ]

    /// Unite's page in the App Store, once a newer version was found there.
    private var page: URL?

    /// Whether the App Store of this phone's country has a newer Unite that runs on it. Before Unite is public, there never is one.
    @objc func newer(_ call: CAPPluginCall) {
        guard let id = Bundle.main.bundleIdentifier, let have = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String,
              var address = URLComponents(string: "https://itunes.apple.com/lookup") else { call.resolve(["ready": false]); return }
        address.queryItems = [URLQueryItem(name: "bundleId", value: id), URLQueryItem(name: "country", value: Locale.current.regionCode ?? "US")]
        guard let url = address.url else { call.resolve(["ready": false]); return }
        URLSession.shared.dataTask(with: URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)) { data, _, _ in
            guard let data = data, let answer = try? JSONDecoder().decode(StoreAnswer.self, from: data) else { call.reject("No answer from the App Store"); return }
            DispatchQueue.main.async {
                let found = answer.results.first
                let ready = found.map { Self.isLater($0.version, than: have) && !Self.isLater($0.minimumOsVersion, than: UIDevice.current.systemVersion) } ?? false
                self.page = ready ? found?.trackViewUrl : nil
                call.resolve(["ready": self.page != nil, "version": found?.version ?? ""])
            }
        }.resume()
    }

    /// Apple lets no app update itself, so this opens Unite in the App Store, where the button says Update.
    @objc func renew(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let page = self.page else { call.reject("Nothing newer"); return }
            UIApplication.shared.open(page)
            call.resolve()
        }
    }

    private struct StoreAnswer: Decodable {
        struct Found: Decodable { let version: String; let minimumOsVersion: String; let trackViewUrl: URL }
        let results: [Found]
    }

    /// 1.10 is later than 1.9, and 1.0 is the same as 1.
    private static func isLater(_ a: String, than b: String) -> Bool {
        let (x, y) = (a.split(separator: ".").map { Int($0) ?? 0 }, b.split(separator: ".").map { Int($0) ?? 0 })
        for i in 0..<max(x.count, y.count) {
            let (m, n) = (i < x.count ? x[i] : 0, i < y.count ? y[i] : 0)
            if m != n { return m > n }
        }
        return false
    }

    /// Only copies of what came from the internet. What people saved in Unite is kept in local storage, which this leaves alone.
    @objc func clear(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let kinds: Set<String> = [WKWebsiteDataTypeDiskCache, WKWebsiteDataTypeMemoryCache]
            WKWebsiteDataStore.default().removeData(ofTypes: kinds, modifiedSince: .distantPast) { call.resolve() }
        }
    }

    /// Apple doesn't say whether the phone is on silent, but mutes the opening's music then by itself.
    @objc func quiet(_ call: CAPPluginCall) {
        call.resolve(["quiet": AVAudioSession.sharedInstance().isOtherAudioPlaying])
    }

    @objc func awake(_ call: CAPPluginCall) {
        let on = call.getBool("on") ?? false
        DispatchQueue.main.async {
            UIApplication.shared.isIdleTimerDisabled = on
            call.resolve()
        }
    }

    @objc func clock(_ call: CAPPluginCall) {
        let pattern = DateFormatter.dateFormat(fromTemplate: "j", options: 0, locale: Locale.current) ?? ""
        call.resolve(["hours": pattern.contains("a") ? 12 : 24])
    }
}
