import Foundation

/// The iPhone widgets' own sky against the app's: the same moments and limits as HeavensTest.java. Run by check-ios-widgets.sh.
@main struct Check {
    static var failed = false
    static func expect(_ ok: Bool, _ what: String) { if !ok { failed = true; print("WRONG: " + what) } }

    static func main() throws {
        let rows = try String(contentsOfFile: CommandLine.arguments[1], encoding: .utf8).split(separator: "\n").filter { !$0.hasPrefix("#") }
        var worst = [Double](repeating: 0, count: 7), moved = 0
        for row in rows {
            let f = row.split(separator: "|").map(String.init), t = Moment(f[0])!, h = Heavens.Horizon(t, Double(f[1])!, Double(f[2])!)
            for (i, spot) in f[3].split(separator: " ").enumerated() {
                let p = spot.split(separator: ",").map { Double($0)! * Heavens.rad }
                // Below the horizon nobody sees it, and the two treat the air's bending differently there.
                if p[0] / Heavens.rad < 1 { continue }
                let mine = i < 6 ? h.spot(Body.allCases[i]) : h.spot(Heavens.fixed(101.287, -16.716)), alt = mine.alt * Heavens.rad
                worst[i] = max(worst[i], acos(min(1, sin(p[0]) * sin(alt) + cos(p[0]) * cos(alt) * cos(p[1] - mine.az * Heavens.rad))) / Heavens.rad)
            }
            for (i, mag) in f[4].split(separator: " ").enumerated() { expect(abs(Double(mag)! - Heavens.magnitude(Body.allCases[i + 2], t)) < 0.35, "brightness of \(Body.allCases[i + 2]) at \(t)") }
            expect(abs((Double(f[5])! - Heavens.moonAngle(t) + 540).truncatingRemainder(dividingBy: 360) - 180) < 0.05, "Moon angle at \(t)")
            expect(abs(Double(f[6])! - Heavens.moonLit(t)) < 0.005, "lit part of the Moon at \(t)")
            if Int(f[7]) != Heavens.nakshatra(t) { moved += 1 }
        }
        print("\(rows.count) moments. Largest difference in degrees, Sun Moon Venus Mars Jupiter Saturn Sirius:", worst.map { String(format: "%.3f", $0) }.joined(separator: " "))
        expect(rows.count >= 100 && worst.allSatisfy { $0 < 0.15 }, "places in the sky")
        // Only a moment right on the line between two could differ.
        expect(moved <= 1, "\(moved) nakshatras")

        let night: Moment = 1_798_300_800_000
        expect(Heavens.phaseName(Heavens.moonAngle(night)) == "Waning gibbous", "phase")
        let map = Finder.inTheStars(night, 19.08, 72.88)
        expect(map.name == "Orion" && Heavens.place(map.found!.spot) == "High in the southeast", "Orion")
        expect(Finder.best(night, 19.08, 72.88).name == "Saturn", "best")
        // The app says Saturn sets at 12:54:50 am in India.
        expect(abs(Heavens.sets(.saturn, night, 19.08, 72.88)! - 1_798_313_090_000) < 2 * Heavens.minute, "Saturn's setting")
        // Summer nights that never get dark.
        expect(Finder.best(1_813_752_000_000, 69.65, 18.96).found == nil && Finder.inTheStars(night, -77.85, 166.67).found == nil, "midnight sun")
        print(failed ? "FAILED" : "All right")
        exit(failed ? 1 : 0)
    }
}
