import UIKit

/// The star list, the lines between them, and the map they are drawn on. Follows Painter.Stars on Android.
enum Stars {
    private struct Star { let at: Vector; let magnitude: Double; let color: UIColor }

    /// Brightest first, 8 bytes each. See scripts/build-sky-data.mjs. The first 5000 reach past what the eye sees from a town.
    private static let list: [Star] = {
        let bytes = [UInt8](Files.data("stars.bin").prefix(8 * 5000))
        return stride(from: 0, to: bytes.count - 7, by: 8).map { i in
            func axis(_ n: Int) -> Double { Double(Int16(bitPattern: UInt16(bytes[i + n]) | UInt16(bytes[i + n + 1]) << 8)) / 32767 }
            // The same colours as starColor() in src/sky/catalogue.ts.
            let bv = Double(bytes[i + 7]) / 100 - 0.5
            let color: UInt32 = bv < 0 ? 0xFFA9C1FF : bv < 0.3 ? 0xFFD3E0FF : bv < 0.6 ? 0xFFFBF8FF : bv < 1 ? 0xFFFFF0D6 : bv < 1.5 ? 0xFFFFD9A0 : 0xFFFFB56B
            return Star(at: Vector(axis(0), axis(2), axis(4)), magnitude: Double(bytes[i + 6]) / 25 - 2, color: UIColor(color))
        }
    }()

    private static let figures: [(name: String, lines: [[Vector]])] = Files.lines("widget_lines.txt").map { row in
        let parts = row.components(separatedBy: "|")
        return (parts[0], parts.dropFirst().map { line in
            let n = line.split(separator: " ").compactMap { Double($0) }
            return stride(from: 0, to: n.count - 1, by: 2).map { Heavens.fixed(n[$0], n[$0 + 1]) }
        })
    }

    /// A flat map around one direction that keeps shapes true.
    struct Map {
        let ahead, right, up: Vector
        let scale: Double
        let x, y: CGFloat

        func put(_ v: Vector) -> CGPoint? {
            let front = 1 + Heavens.dot(v, ahead)
            if front < 0.4 { return nil }
            let k = 2 * scale / front
            return CGPoint(x: x + CGFloat(k * Heavens.dot(v, right)), y: y - CGFloat(k * Heavens.dot(v, up)))
        }
    }

    static func facing(_ h: Heavens.Horizon, _ az: Double, _ scale: Double, _ x: CGFloat, _ y: CGFloat) -> Map {
        let c = cos(az * Heavens.rad), s = sin(az * Heavens.rad)
        return Map(ahead: h.north * c + h.east * s, right: h.east * c - h.north * s, up: h.up, scale: scale, x: x, y: y)
    }

    /// How far the Moon's north leans to the right for someone standing here.
    static func moonTurn(_ h: Heavens.Horizon) -> Double {
        let moon = h.direction(.moon), map = facing(h, h.spot(.moon).az, 1000, 0, 0)
        guard let a = map.put(moon), let b = map.put(Heavens.unit(moon + Vector(0, 0, 0.02))) else { return 0 }
        return Double(atan2(b.x - a.x, a.y - b.y)) / Heavens.rad
    }

    /// The lines of one pattern, or of all. With `above`, only what stands over the horizon.
    private static func path(_ look: Look, _ map: Map, _ name: String?, above: Heavens.Horizon?) -> CGPath {
        let path = CGMutablePath()
        for figure in figures where name == nil || figure.name == name {
            for line in figure.lines {
                var down = false
                for v in line {
                    if let h = above, Heavens.dot(v, h.up) < 0 { down = false; continue }
                    guard let p = map.put(v), abs(p.x - look.w / 2) <= look.w * 1.5 else { down = false; continue }
                    if down { path.addLine(to: p) } else { path.move(to: p) }
                    down = true
                }
            }
        }
        return path
    }

    /// How much smaller the map must be to hold a pattern standing on `land`.
    static func fit(_ look: Look, _ h: Heavens.Horizon, _ az: Double, _ scale: Double, _ land: CGFloat, _ pattern: Finder.Pattern) -> Double {
        let middle = look.w / 2, box = path(look, facing(h, az, scale, middle, land), pattern.lines, above: h).boundingBoxOfPath
        if box.isNull { return 1 }
        let side = max(1, middle - box.minX, box.maxX - middle), tall = max(1, land - box.minY)
        return Double(min(1, (land - 10) / tall, (middle - 8) / side))
    }

    private static func stars(_ look: Look, _ map: Map, above: Heavens.Horizon?, faintest: Double, size: CGFloat) {
        let frame = CGRect(x: -5, y: -5, width: look.w + 10, height: look.h + 10)
        for star in list {
            if star.magnitude > faintest { break }
            let height = above.map { asin(Heavens.clamp(Heavens.dot(star.at, $0.up))) / Heavens.rad } ?? 90
            guard height >= 0.5, let p = map.put(star.at), frame.contains(p) else { continue }
            let r = size * CGFloat(max(0.32, 1.75 - 0.3 * star.magnitude))
            let shine = min(1, max(0.25, 1.15 - 0.16 * star.magnitude)) * min(1, 0.35 + height / 14)
            if star.magnitude < 1 { look.glow(p.x, p.y, r * 4, star.color, Int(85 * shine)) }
            look.dot(p.x, p.y, r, star.color.withAlphaComponent(CGFloat(shine)))
        }
    }

    static func draw(_ look: Look, _ h: Heavens.Horizon, _ az: Double, land: CGFloat, scale: Double, target: Finder.Target, named: Bool) {
        // In a summer night that never gets dark there are no stars to show.
        let dark = target.found != nil || Heavens.dot(h.direction(.sun), h.up) < -0.07
        look.sky(land, (dark ? [0xFF03050D, 0xFF0A1226, 0xFF1F2C4A] : [0xFF1B2A4E, 0xFF4A5C86, 0xFFC79A7E]).map { UIColor($0) }, [0, 0.65, 1])
        let map = facing(h, az, scale, look.w / 2, land)
        // A smaller map shows fewer of the faint ones, so it never turns into dust.
        if dark {
            stars(look, map, above: h, faintest: max(3.6, min(5.6, 5.6 + 2 * log2(scale / 78))), size: 1)
            look.stroke(path(look, map, nil, above: h), UIColor(0x17ECE6D8), 0.8)
        }
        var taken: [CGRect] = []
        if let pattern = target.pattern {
            let lines = path(look, map, pattern.lines, above: h)
            look.stroke(lines, UIColor(0xD9ECE6D8), 1)
            taken.append(lines.boundingBoxOfPath)
        }
        if h.spot(.moon).alt > 0, let p = map.put(h.direction(.moon)) {
            look.glow(p.x, p.y, 26, UIColor(0xFFFFE9C0), Int(102 * max(0.15, Heavens.moonLit(h.time))))
            look.moon(p.x, p.y, 12, Heavens.moonAngle(h.time), moonTurn(h))
            taken.append(CGRect(x: p.x - 9, y: p.y - 9, width: 18, height: 18))
        }

        /// Writes a name beside a light, unless it would run into something or off the edge.
        func name(_ name: String, _ p: CGPoint) -> Bool {
            let font = look.font(.small)
            let box = CGRect(x: p.x + 7, y: p.y - 8 * look.zoom, width: 2 + Look.width(name, font), height: 16 * look.zoom)
            if p.x < 4 || box.maxX > look.w - 8 || box.minY < 4 || box.maxY > land - 3 || taken.contains(where: { $0.intersects(box) }) { return false }
            look.write(name, font, Look.haze, x: box.minX + 1, baseline: p.y + 4 * look.zoom)
            taken.append(box)
            return true
        }
        var names = 0
        for planet in Finder.planets {
            let mag = Heavens.magnitude(planet, h.time)
            guard mag <= (dark ? 2 : -3), h.spot(planet).alt > 1, let p = map.put(h.direction(planet)) else { continue }
            let color = UIColor(planet == .mars ? 0xFFFFA070 : planet == .saturn ? 0xFFFFE6B0 : 0xFFFFF6E2), r = CGFloat(max(1.3, 1.9 - 0.3 * mag))
            look.glow(p.x, p.y, r * 4, color, 0x60)
            look.dot(p.x, p.y, r, color)
            if named && names < 2 && name(Finder.nameOf(planet), p) { names += 1 }
        }
        let sirius = Heavens.fixed(101.287, -16.716)
        if named && dark && names < 2 && Heavens.dot(sirius, h.up) > 0.05, let p = map.put(sirius) { _ = name("Sirius", p) }

        let ground = CGMutablePath()
        ground.move(to: CGPoint(x: 0, y: look.h))
        for i in stride(from: CGFloat(0), through: look.w + 3, by: 3) { ground.addLine(to: CGPoint(x: i, y: land - 1.5 - 2.2 * sin(i / 37) - 1.6 * sin(i / 13 + 1))) }
        ground.addLine(to: CGPoint(x: look.w + 3, y: look.h))
        look.canvas.setFillColor(UIColor.black.cgColor)
        look.canvas.addPath(ground)
        look.canvas.fillPath()
    }

    /// One pattern, filling a square of `size`, turned the way it stands in the sky.
    static func portrait(_ look: Look, _ h: Heavens.Horizon, _ pattern: Finder.Pattern, _ x: CGFloat, _ y: CGFloat, _ size: CGFloat) {
        let ahead = pattern.at, up = Heavens.unit(h.up - ahead * Heavens.dot(h.up, ahead))
        let right = Vector(ahead.y * up.z - ahead.z * up.y, ahead.z * up.x - ahead.x * up.z, ahead.x * up.y - ahead.y * up.x)
        // Measured once at any size, to learn how big it is and where its middle is.
        let box = path(look, Map(ahead: ahead, right: right, up: up, scale: 100, x: x, y: y), pattern.lines, above: nil).boundingBoxOfPath
        if box.isNull { return }
        let k = size / max(box.width, box.height, 1)
        let map = Map(ahead: ahead, right: right, up: up, scale: 100 * Double(k), x: x - (box.midX - x) * k, y: y - (box.midY - y) * k)
        stars(look, map, above: nil, faintest: 5.2, size: 1.25)
        look.stroke(path(look, map, pattern.lines, above: nil), UIColor(0x99ECE6D8), 1)
    }
}
