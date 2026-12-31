import Foundation

/// Milliseconds since 1970, as the app and the Android widgets count.
typealias Moment = Int64
typealias Vector = SIMD3<Double>

enum Body: String, CaseIterable { case sun, moon, venus, mars, jupiter, saturn }

/// Height above the horizon and compass direction, in degrees.
struct Spot { let alt, az: Double }

/// Where the Sun, Moon, planets and stars are, worked out without the app or a connection.
/// Line for line the same as the Android widgets' Heavens.java: keep the two together. Directions are unit vectors in
/// J2000 equatorial axes, like the star list. Short forms of the formulas in Meeus, "Astronomical Algorithms", and JPL's
/// "Approximate Positions of the Planets" (good from 1800 to 2050). `scripts/check-ios-widgets.sh` compares it with the app's own engine.
enum Heavens {
    static let minute: Moment = 60_000, hour: Moment = 3_600_000, day: Moment = 86_400_000
    static let rad = Double.pi / 180
    private static let auKm = 149_597_870.7, earthKm = 6378.14

    /// North, east and straight up at a place and moment.
    struct Horizon {
        let time: Moment
        let north, east, up: Vector

        init(_ time: Moment, _ lat: Double, _ lon: Double) {
            self.time = time
            let t = centuries(time), days = t * 36525
            let sidereal = (280.46061837 + 360.98564736629 * days + 0.000387933 * t * t + lon) * rad
            let sinLat = sin(lat * rad), cosLat = cos(lat * rad), s = sin(sidereal), c = cos(sidereal)
            north = toJ2000(Vector(-sinLat * c, -sinLat * s, cosLat), t)
            east = toJ2000(Vector(-s, c, 0), t)
            up = toJ2000(Vector(cosLat * c, cosLat * s, sinLat), t)
        }

        /// Lifted a little near the horizon, as the air does.
        func spot(_ v: Vector) -> Spot {
            var alt = asin(clamp(dot(v, up))) / rad
            let az = atan2(dot(v, east), dot(v, north)) / rad
            if alt > -1 { alt += 1.02 / tan((alt + 10.3 / (alt + 5.11)) * rad) / 60 }
            return Spot(alt: alt, az: turn(az))
        }

        func spot(_ body: Body) -> Spot { spot(direction(body)) }

        /// As seen from this place. It matters for the Moon, which is close enough to shift by a degree.
        func direction(_ body: Body) -> Vector { unit(body == .moon ? moon(time) - up * earthKm : position(body, time)) }
    }

    static func centuries(_ time: Moment) -> Double { (Double(time) / 86_400_000 - 10_957.5) / 36_525 }
    static func dot(_ a: Vector, _ b: Vector) -> Double { (a * b).sum() }
    static func clamp(_ v: Double) -> Double { max(-1, min(1, v)) }
    static func length(_ v: Vector) -> Double { dot(v, v).squareRoot() }
    static func unit(_ v: Vector) -> Vector { v / length(v) }
    static func turn(_ degrees: Double) -> Double { (degrees.truncatingRemainder(dividingBy: 360) + 360).truncatingRemainder(dividingBy: 360) }
    static func apart(_ a: Vector, _ b: Vector) -> Double { acos(clamp(dot(unit(a), unit(b)))) / rad }
    static func fixed(_ ra: Double, _ dec: Double) -> Vector { Vector(cos(dec * rad) * cos(ra * rad), cos(dec * rad) * sin(ra * rad), sin(dec * rad)) }

    /// Undoes the slow turning of the Earth's axis since 2000.
    private static func toJ2000(_ v: Vector, _ t: Double) -> Vector {
        let zeta = (2306.2181 * t + 0.30188 * t * t) / 3600 * rad, z = (2306.2181 * t + 1.09468 * t * t) / 3600 * rad
        let theta = (2004.3109 * t - 0.42665 * t * t) / 3600 * rad
        let a = rotateZ(v, -z), c = cos(theta), s = sin(theta)
        return rotateZ(Vector(c * a.x + s * a.z, a.y, -s * a.x + c * a.z), -zeta)
    }

    private static func rotateZ(_ v: Vector, _ angle: Double) -> Vector {
        let c = cos(angle), s = sin(angle)
        return Vector(c * v.x - s * v.y, s * v.x + c * v.y, v.z)
    }

    /// From the plane of the Earth's orbit to the plane of its equator, both of J2000.
    private static func tilt(_ x: Double, _ y: Double, _ z: Double) -> Vector {
        let c = cos(23.43928 * rad), s = sin(23.43928 * rad)
        return Vector(x, c * y - s * z, s * y + c * z)
    }

    /// Ecliptic longitude measured from the equinox of the day.
    static func sunLongitude(_ time: Moment) -> Double {
        let t = centuries(time), m = (357.52911 + 35999.05029 * t) * rad
        let centre = (1.914602 - 0.004817 * t) * sin(m) + 0.019993 * sin(2 * m) + 0.000289 * sin(3 * m)
        return turn(280.46646 + 36000.76983 * t + centre - 0.00569)
    }

    private static let moonLon: [[Double]] = [
        [6.288774, 0, 0, 1, 0], [1.274027, 2, 0, -1, 0], [0.658314, 2, 0, 0, 0], [0.213618, 0, 0, 2, 0], [-0.185116, 0, 1, 0, 0], [-0.114332, 0, 0, 0, 2],
        [0.058793, 2, 0, -2, 0], [0.057066, 2, -1, -1, 0], [0.053322, 2, 0, 1, 0], [0.045758, 2, -1, 0, 0], [-0.040923, 0, 1, -1, 0], [-0.034720, 1, 0, 0, 0],
        [-0.030383, 0, 1, 1, 0], [0.015327, 2, 0, 0, -2], [-0.012528, 0, 0, 1, 2], [0.010980, 0, 0, 1, -2], [0.010675, 4, 0, -1, 0], [0.010034, 0, 0, 3, 0],
        [0.008548, 4, 0, -2, 0], [-0.007888, 2, 1, -1, 0], [-0.006766, 2, 1, 0, 0], [-0.005163, 1, 0, -1, 0], [0.004987, 1, 1, 0, 0], [0.004036, 2, -1, 1, 0]]
    private static let moonLat: [[Double]] = [
        [5.128122, 0, 0, 0, 1], [0.280602, 0, 0, 1, 1], [0.277693, 0, 0, 1, -1], [0.173237, 2, 0, 0, -1], [0.055413, 2, 0, -1, 1], [0.046271, 2, 0, -1, -1],
        [0.032573, 2, 0, 0, 1], [0.017198, 0, 0, 2, 1], [0.009266, 2, 0, 1, -1], [0.008822, 0, 0, 2, -1], [0.008216, 2, -1, 0, -1]]
    private static let moonFar: [[Double]] = [
        [-20905.355, 0, 0, 1, 0], [-3699.111, 2, 0, -1, 0], [-2955.968, 2, 0, 0, 0], [-569.925, 0, 0, 2, 0], [246.158, 2, 0, -2, 0], [-204.586, 2, -1, 0, 0],
        [-170.733, 2, 0, 1, 0], [-152.138, 2, -1, -1, 0]]

    private static func terms(_ list: [[Double]], _ t: Double, _ wave: (Double) -> Double) -> Double {
        let d = 297.8501921 + 445267.1114034 * t, m = 357.5291092 + 35999.0502909 * t
        let a = 134.9633964 + 477198.8675055 * t, f = 93.2720950 + 483202.0175233 * t
        var sum = 0.0
        for k in list {
            let angle: Double = k[1] * d + k[2] * m + k[3] * a + k[4] * f
            sum += k[0] * wave(angle * rad)
        }
        return sum
    }

    /// Ecliptic longitude measured from the equinox of the day.
    static func moonLongitude(_ time: Moment) -> Double {
        let t = centuries(time)
        return turn(218.3164477 + 481267.88123421 * t - 0.0015786 * t * t + terms(moonLon, t, sin))
    }

    /// From the middle of the Earth, in km.
    private static func moon(_ time: Moment) -> Vector {
        let t = centuries(time), far = 385000.56 + terms(moonFar, t, cos)
        let lon = (moonLongitude(time) - 1.396971 * t) * rad, lat = terms(moonLat, t, sin) * rad
        return tilt(far * cos(lat) * cos(lon), far * cos(lat) * sin(lon), far * sin(lat))
    }

    /// Size of orbit, how stretched, tilt, mean longitude, perihelion and node, each with its change a century.
    private static let earth = [1.00000261, 0.00000562, 0.01671123, -0.00004392, -0.00001531, -0.01294668, 100.46457166, 35999.37244981, 102.93768193, 0.32327364, 0, 0]
    private static let venus = [0.72333566, 0.0000039, 0.00677672, -0.00004107, 3.39467605, -0.0007889, 181.9790995, 58517.81538729, 131.60246718, 0.00268329, 76.67984255, -0.27769418]
    private static let mars = [1.52371034, 0.00001847, 0.0933941, 0.00007882, 1.84969142, -0.00813131, -4.55343205, 19140.30268499, -23.94362959, 0.44441088, 49.55953891, -0.29257343]
    private static let jupiter = [5.202887, -0.00011607, 0.04838624, -0.00013253, 1.30439695, -0.00183714, 34.39644051, 3034.74612775, 14.72847983, 0.21252668, 100.47390909, 0.20469106]
    private static let saturn = [9.53667594, -0.0012506, 0.05386179, -0.00050991, 2.48599187, 0.00193609, 49.95424423, 1222.49362201, 92.59887831, -0.41897216, 113.66242448, -0.28867794]

    /// From the Sun, in astronomical units.
    private static func orbit(_ e: [Double], _ t: Double) -> Vector {
        let a = e[0] + e[1] * t, ecc = e[2] + e[3] * t, inc = (e[4] + e[5] * t) * rad
        let mean = e[6] + e[7] * t, peri = e[8] + e[9] * t, node = e[10] + e[11] * t
        let m = turn(mean - peri) * rad, w = (peri - node) * rad, n = node * rad
        var anomaly = m
        for _ in 0..<8 { anomaly -= (anomaly - ecc * sin(anomaly) - m) / (1 - ecc * cos(anomaly)) }
        let x = a * (cos(anomaly) - ecc), y = a * (1 - ecc * ecc).squareRoot() * sin(anomaly)
        let cw = cos(w), sw = sin(w), cn = cos(n), sn = sin(n), ci = cos(inc), si = sin(inc)
        let px: Double = (cw * cn - sw * sn * ci) * x + (-sw * cn - cw * sn * ci) * y
        let py: Double = (cw * sn + sw * cn * ci) * x + (-sw * sn + cw * cn * ci) * y
        return tilt(px, py, sw * si * x + cw * si * y)
    }

    /// From the middle of the Earth, in astronomical units.
    static func position(_ body: Body, _ time: Moment) -> Vector {
        let t = centuries(time), here = orbit(earth, t), e: [Double]
        switch body {
        case .moon: return moon(time) / auKm
        case .sun: return -here
        case .venus: e = venus
        case .mars: e = mars
        case .jupiter: e = jupiter
        case .saturn: e = saturn
        }
        // Light left the planet a little while ago.
        let far = length(orbit(e, t) - here)
        return orbit(e, t - far * 0.0057755183 / 36525) - here
    }

    /// How bright a planet looks. Smaller is brighter.
    static func magnitude(_ body: Body, _ time: Moment) -> Double {
        let geo = position(body, time), helio = geo - position(.sun, time)
        let i = apart(geo, helio), size = 5 * log10(length(helio) * length(geo))
        switch body {
        case .venus: return -4.40 + size + 0.0009 * i + 0.000239 * i * i - 0.00000065 * i * i * i
        case .mars: return -1.52 + size + 0.016 * i
        case .jupiter: return -9.40 + size + 0.005 * i
        case .saturn:
            let rings = abs(dot(unit(geo), fixed(40.589, 83.537)))
            return -8.88 + size + 0.044 * i - 2.60 * rings + 1.25 * rings * rings
        default: return -10
        }
    }

    /// Degrees the Moon is ahead of the Sun: 0 new, 90 first quarter, 180 full, 270 last quarter.
    static func moonAngle(_ time: Moment) -> Double { turn(moonLongitude(time) - sunLongitude(time)) }

    /// How much of the Moon's face is lit, 0 to 1.
    static func moonLit(_ time: Moment) -> Double { (1 - cos(apart(position(.moon, time), position(.sun, time)) * rad)) / 2 }

    /// Same names and limits as phaseName() in src/astro/ephemeris.ts.
    static func phaseName(_ angle: Double) -> String {
        if angle < 6.5 || angle > 353.5 { return "New Moon" }
        if abs(angle - 90) < 6.5 { return "First quarter" }
        if abs(angle - 180) < 6.5 { return "Full Moon" }
        if abs(angle - 270) < 6.5 { return "Last quarter" }
        if angle < 90 { return "Waxing crescent" }
        if angle < 180 { return "Waxing gibbous" }
        return angle < 270 ? "Waning gibbous" : "Waning crescent"
    }

    /// Which of the 27 nakshatras the Moon is in, from 0. The same Lahiri offset as src/pro/nakshatra.ts.
    static func nakshatra(_ time: Moment) -> Int {
        let offset = 23.8571 + 50.2788 / 3600 * centuries(time) * 100
        return Int(turn(moonLongitude(time) - offset) / (360.0 / 27)) % 27
    }

    /// What to call a direction. The same words as whereIs() in src/astro/tonight-line.ts.
    static func place(_ s: Spot) -> String {
        if s.alt >= 65 { return "Almost overhead" }
        let points = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"]
        return (s.alt >= 35 ? "High in the " : s.alt >= 18 ? "In the " : "Low in the ") + points[Int((s.az / 45).rounded()) % 8]
    }

    /// The next time it goes below the horizon within a day.
    static func sets(_ body: Body, _ from: Moment, _ lat: Double, _ lon: Double) -> Moment? {
        var before = Horizon(from, lat, lon).spot(body).alt
        for t in stride(from: from + 5 * minute, through: from + day, by: Int(5 * minute)) {
            let alt = Horizon(t, lat, lon).spot(body).alt
            if before > 0 && alt <= 0 { return t - Moment((Double(5 * minute) * (alt / (alt - before))).rounded()) }
            before = alt
        }
        return nil
    }
}
