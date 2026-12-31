import Foundation
import Security

/// What Unite tells its widgets: the chosen place and the coming months of events. It never leaves the phone.
/// It goes through the keychain because the app and its widgets can share that without registering an App Group with Apple.
/// Both name the same group first in their entitlements, so neither has to name it here.
struct Handover: Codable, Equatable {
    struct Event: Codable, Equatable {
        let title: String
        let direction: String
        let at: Double
        let art: String
        enum CodingKeys: String, CodingKey { case title, direction = "where", at, art }
    }

    let lat, lon: Double
    var events: [Event]

    private static let item: [CFString: Any] = [kSecClass: kSecClassGenericPassword, kSecAttrService: "com.unite.astronomy.widgets", kSecAttrAccount: "sky"]

    static func saved() -> Handover? {
        var found: CFTypeRef?
        let query = item.merging([kSecReturnData: true]) { $1 }
        guard SecItemCopyMatching(query as CFDictionary, &found) == errSecSuccess, let data = found as? Data else { return nil }
        return try? JSONDecoder().decode(Handover.self, from: data)
    }

    func save() -> OSStatus {
        guard let data = try? JSONEncoder().encode(self) else { return errSecParam }
        // Readable while the phone is locked, since widgets are redrawn then too. Not copied to other devices.
        let values: [CFString: Any] = [kSecValueData: data, kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]
        let status = SecItemUpdate(Self.item as CFDictionary, values as CFDictionary)
        return status == errSecItemNotFound ? SecItemAdd(Self.item.merging(values) { $1 } as CFDictionary, nil) : status
    }
}
