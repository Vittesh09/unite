import UIKit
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
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(ScreenGuardPlugin())
        bridge?.registerPluginInstance(AppSettingsPlugin())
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

/// The 12 or 24-hour clock chosen in the phone's settings, which a web page can't see.
@objc(AppSettingsPlugin)
class AppSettingsPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "AppSettingsPlugin"
    let jsName = "AppSettings"
    let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "clock", returnType: CAPPluginReturnPromise)]

    @objc func clock(_ call: CAPPluginCall) {
        let pattern = DateFormatter.dateFormat(fromTemplate: "j", options: 0, locale: Locale.current) ?? ""
        call.resolve(["hours": pattern.contains("a") ? 12 : 24])
    }
}
