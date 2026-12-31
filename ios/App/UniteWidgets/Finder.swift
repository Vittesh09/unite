import Foundation

/// Chooses what is worth looking at, and when. Now if it is dark, otherwise this evening. The same choices as Finder.java on Android.
enum Finder {
    struct Pattern {
        let name: String
        /// Its name in the list of lines.
        let lines: String
        let at: Vector
        init(_ name: String, _ lines: String, _ ra: Double, _ dec: Double) { self.name = name; self.lines = lines; at = Heavens.fixed(ra, dec) }
    }

    /// Patterns most people can pick out. The same list as src/astro/tonight-line.ts.
    static let patterns = [
        Pattern("Orion", "Orion", 84.05, -1.2), Pattern("Scorpius", "Scorpius", 252, -32), Pattern("The Great Bear", "Ursa Major", 186, 56), Pattern("Leo", "Leo", 160, 16),
        Pattern("Cygnus", "Cygnus", 305, 41), Pattern("Cassiopeia", "Cassiopeia", 14, 60), Pattern("The Southern Cross", "Crux", 187, -60), Pattern("Taurus", "Taurus", 68, 18),
        Pattern("Gemini", "Gemini", 107, 24), Pattern("Pegasus", "Pegasus", 350, 21), Pattern("Boötes", "Boötes", 218, 28), Pattern("Sagittarius", "Sagittarius", 280, -28), Pattern("Virgo", "Virgo", 200, -4)]
    static let planets: [Body] = [.venus, .jupiter, .mars, .saturn]

    enum Thing { case body(Body), pattern(Pattern) }

    /// One moment, and the thing to look at then. No thing when nothing stands out, or when it never gets dark.
    struct Target {
        let time: Moment
        let live: Bool
        var found: (thing: Thing, spot: Spot)?

        var name: String {
            switch found?.thing {
            case .pattern(let p): return p.name
            case .body(let b): return nameOf(b)
            case nil: return ""
            }
        }
        var pattern: Pattern? { if case .pattern(let p) = found?.thing { return p } else { return nil } }
        var body: Body? { if case .body(let b) = found?.thing { return b } else { return nil } }
    }

    static func nameOf(_ body: Body) -> String {
        switch body {
        case .sun: return "The Sun"
        case .moon: return "The Moon"
        default: return body.rawValue.capitalized
        }
    }

    static func sunAltitude(_ time: Moment, _ lat: Double, _ lon: Double) -> Double { Heavens.Horizon(time, lat, lon).spot(.sun).alt }

    /// Now if stars are out, otherwise when they next come out. Where summer nights stay bright, the darkest moment.
    static func whenDark(_ now: Moment, _ lat: Double, _ lon: Double) -> Moment? {
        if sunAltitude(now, lat, lon) < -8 { return now }
        var darkest = now, low = 90.0
        for t in stride(from: now, to: now + Heavens.day, by: Int(5 * Heavens.minute)) {
            let alt = sunAltitude(t, lat, lon)
            if alt < -10 { return t }
            if alt < low { low = alt; darkest = t }
        }
        return low < -4 ? darkest : nil
    }

    /// For the star map: a pattern if a good one is up, then whatever is brightest.
    static func inTheStars(_ now: Moment, _ lat: Double, _ lon: Double) -> Target {
        guard let time = whenDark(now, lat, lon) else { return Target(time: now, live: false) }
        let horizon = Heavens.Horizon(time, lat, lon)
        return Target(time: time, live: time == now, found: pattern(horizon, 25) ?? bright(horizon, 10))
    }

    /// The easiest thing to enjoy: the brightest planet that is well up, then the Moon, then a pattern.
    static func best(_ now: Moment, _ lat: Double, _ lon: Double) -> Target {
        guard let time = whenDark(now, lat, lon) else { return Target(time: now, live: false) }
        let horizon = Heavens.Horizon(time, lat, lon)
        return Target(time: time, live: time == now, found: bright(horizon, 15) ?? pattern(horizon, 25) ?? bright(horizon, 5))
    }

    private static func bright(_ horizon: Heavens.Horizon, _ lowest: Double) -> (Thing, Spot)? {
        var best: (Thing, Spot)?, magnitude = 1.5
        for planet in planets {
            let spot = horizon.spot(planet), mag = Heavens.magnitude(planet, horizon.time)
            if spot.alt < lowest || mag >= magnitude { continue }
            magnitude = mag
            best = (.body(planet), spot)
        }
        if best != nil { return best }
        let moon = horizon.spot(.moon)
        return moon.alt >= lowest && Heavens.moonLit(horizon.time) > 0.02 ? (.body(.moon), moon) : nil
    }

    private static func pattern(_ horizon: Heavens.Horizon, _ lowest: Double) -> (Thing, Spot)? {
        var best: (Thing, Spot)?
        for p in patterns {
            let spot = horizon.spot(p.at)
            if spot.alt < lowest { continue }
            // Orion and Scorpius are the ones everybody knows, so they win whenever they are well up.
            if p.name == "Orion" || p.name == "Scorpius" { return (.pattern(p), spot) }
            // Half way up is easier on the neck, and on the map, than straight overhead.
            if best == nil || abs(spot.alt - 50) < abs(best!.1.alt - 50) { best = (.pattern(p), spot) }
        }
        return best
    }
}
