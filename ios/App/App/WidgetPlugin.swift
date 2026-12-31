import Capacitor
import WidgetKit

/// Tells the Home Screen widgets which place and events the app shows. The same name as on Android, so the web side has one call.
@objc(MoonWidgetPlugin)
class MoonWidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "MoonWidgetPlugin"
    let jsName = "MoonWidget"
    let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "refresh", returnType: CAPPluginReturnPromise)]

    @objc func refresh(_ call: CAPPluginCall) {
        guard let lat = call.getDouble("lat"), let lon = call.getDouble("lon") else { call.reject("No place"); return }
        let before = Handover.saved()
        var events = before?.events ?? []
        if let given = call.getArray("events"), let data = try? JSONSerialization.data(withJSONObject: given),
           let read = try? JSONDecoder().decode([Handover.Event].self, from: data) { events = read }
        // A kilometre is close enough for the sky.
        let now = Handover(lat: (lat * 100).rounded() / 100, lon: (lon * 100).rounded() / 100, events: events)
        // iOS allows only so many redraws a day.
        if now != before {
            let status = now.save()
            if status != errSecSuccess { call.reject("Not saved: \(status)"); return }
            WidgetCenter.shared.reloadAllTimelines()
        }
        call.resolve()
    }
}
