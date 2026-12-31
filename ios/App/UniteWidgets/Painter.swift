import UIKit

/// Draws one widget as a picture, so it can use the real sky and the app's own letters. Follows Painter.java and WidgetEvent.java on Android.
/// It brings its own black, because iOS lays a grey shine over a widget's card. On glass it has none, so the wallpaper shows through.
struct Painter {
    enum Kind: String, CaseIterable { case moon, sky, best, next }

    let look: Look
    let place: (lat: Double, lon: Double)
    let events: [Handover.Event]
    let now: Moment

    /// The picture, and its words for people who listen to their screen.
    static func draw(_ kind: Kind, size: CGSize, scale: CGFloat, zoom: CGFloat, glass: Bool, now: Moment, handover: Handover?) -> (picture: UIImage, said: String) {
        let format = UIGraphicsImageRendererFormat()
        format.scale = min(scale, 3)
        format.opaque = false
        format.preferredRange = .standard
        var said = ""
        // Working copies go as soon as each picture is done. iOS stops a widget that holds more than 30 MB.
        let picture = autoreleasepool {
            UIGraphicsImageRenderer(size: size, format: format).image { page in
                if !glass {
                    UIColor.black.setFill()
                    page.fill(CGRect(origin: .zero, size: size))
                }
                let look = Look(canvas: page.cgContext, size: size, scale: format.scale, zoom: zoom, glass: glass)
                let painter = Painter(look: look, place: handover.map { ($0.lat, $0.lon) } ?? usualPlace(), events: handover?.events ?? [], now: now)
                switch kind {
                case .moon: said = painter.moon()
                case .sky: said = painter.sky()
                case .best: said = painter.best()
                case .next: said = painter.next()
                }
            }
        }
        return (picture, said)
    }

    /// Before Unite has been opened: the largest city that keeps the phone's time.
    static func usualPlace(_ zone: TimeZone = .current) -> (lat: Double, lon: Double) {
        let name = zone.identifier == "Asia/Calcutta" ? "Asia/Kolkata" : zone.identifier
        let city = "/" + (name.components(separatedBy: "/").last ?? name)
        let zones = Files.lines("widget_zones.txt").map { $0.components(separatedBy: "|") }.filter { $0.count == 3 }
        if let row = zones.first(where: { $0[0] == name }) ?? zones.last(where: { $0[0].hasSuffix(city) }), let lat = Double(row[1]), let lon = Double(row[2]) { return (lat, lon) }
        // Somewhere on the right side of the world, when the zone is unknown.
        return (20, Double(zone.secondsFromGMT()) / 240)
    }

    private var wide: Bool { look.w >= Look.wide }
    private func horizon(_ time: Moment) -> Heavens.Horizon { Heavens.Horizon(time, place.lat, place.lon) }

    // MARK: 1. The Moon by itself, or with the nights ahead when there is room.

    private func moon() -> String {
        let angle = Heavens.moonAngle(now), name = Heavens.phaseName(angle), lit = Painter.lit(name, now), south: Double = place.lat < 0 ? 180 : 0
        let said = name + ", " + lit + " lit"
        if !wide {
            let lines = [Look.Line(.name, Look.moonlight, said, name + ", " + lit)]
            // Unlike Android's, it always has an edge around it on iPhone, so it keeps clear of that.
            let words = look.height(lines), size = min(look.w, look.h) - 2 * Look.bottom - words - 6, top = (look.h - size - words - 6) / 2
            look.moon(look.w / 2, top + size / 2, size, angle, south)
            look.write(lines, left: 8, top: top + size + 6, width: look.w - 16, centred: true)
            return said
        }
        let zoom = look.zoom, across = look.w - 2 * Look.margin
        let signs = Files.lines("widget_signs.txt"), sign = signs.count == 27 ? signs[Heavens.nakshatra(now)].components(separatedBy: "|") : ["", ""]
        let title = Look.Line(.title, Look.moonlight, said, name + ", " + lit)
        var below: CGFloat
        // A low one has room for the name and the week, and nothing between them.
        if look.h < 96 + 38 * zoom {
            look.write([title], left: Look.margin, top: 12, width: across)
            below = 12 + 20 * zoom + 8
        } else {
            look.write([title], left: Look.margin, top: 16, width: across)
            let line = 16 + 20 * zoom + 4
            look.stroke(Painter.drawing(sign[1], CGAffineTransform(a: 0.16, b: 0, c: 0, d: 0.16, tx: Look.margin, ty: line + (14 * zoom - 16) / 2)), look.quiet, 1.2)
            look.write([Look.Line(.tiny, look.quiet, "Moon in " + sign[0] + " nakshatra", sign[0] + " nakshatra", sign[0])], left: Look.margin + 22, top: line, width: across - 22)
            below = line + 14 * zoom + 8
        }
        let days = 16 * zoom, size = min((across + 8) / 7 - 8, 48, look.h - Look.bottom - days - 6 - below)
        if size < 12 { return said }
        // Moons and days are spread so the first moon stands on the same left edge as the words.
        let gap = (across - 7 * size) / 6, y = look.h - Look.bottom - days - 6 - size / 2
        for i in 0..<7 {
            let at = now + Moment(i) * Heavens.day, x = Look.margin + size / 2 + CGFloat(i) * (size + gap), day = Clock.day(at)
            look.moon(x, y, size, Heavens.moonAngle(at), south)
            let font = look.font(i == 0 ? .strong : .small, Look.Style.small.size * zoom)
            look.write(day, font, i == 0 ? Look.moonlight : look.quiet, x: x - Look.width(day, font) / 2, baseline: look.h - Look.bottom - days / 2 + 4 * zoom)
        }
        return said + ", " + sign[0] + " nakshatra"
    }

    /// How much of the Moon is lit, worded as on the app's Home: only a Full Moon is all of it.
    static func lit(_ name: String, _ time: Moment) -> String { "\(min(name == "Full Moon" ? 100 : 99, Int((Heavens.moonLit(time) * 100).rounded())))%" }

    /// The nakshatra signs are drawn with M, L, C and Z only, all measured from the corner.
    static func drawing(_ text: String, _ move: CGAffineTransform) -> CGPath {
        let path = CGMutablePath(), scan = Scanner(string: text)
        scan.charactersToBeSkipped = CharacterSet(charactersIn: " ,\n")
        var letter: Character = "M"
        func point() -> CGPoint? { guard let x = scan.scanDouble(), let y = scan.scanDouble() else { return nil }; return CGPoint(x: x, y: y) }
        while !scan.isAtEnd {
            if let next = scan.scanCharacters(from: .letters)?.last { letter = next }
            if letter == "Z" { path.closeSubpath(); letter = "M"; continue }
            guard let a = point() else { break }
            switch letter {
            case "M": path.move(to: a, transform: move); letter = "L"
            case "L": path.addLine(to: a, transform: move)
            case "C":
                guard let b = point(), let c = point() else { return path }
                path.addCurve(to: c, control1: a, control2: b, transform: move)
            default: return path
            }
        }
        return path
    }

    // MARK: 2. The real stars over this place, with the land along the bottom.

    private func sky() -> String {
        let target = Finder.inTheStars(now, place.lat, place.lon), spot = target.found?.spot, never = !target.live && target.time == now
        let title = spot != nil ? target.name + " is up" : never ? "No dark sky tonight" : "The stars are out"
        let second = never ? "" : target.live ? spot.map(Heavens.place) ?? "" : Clock.later(now, target.time)
        var lines = [Look.Line(.strong, Look.moonlight, title)]
        if !second.isEmpty { lines.append(Look.Line(.small, Look.haze, second, second.replacingOccurrences(of: " in the ", with: ", "))) }
        let land = look.h - Look.bottom - look.height(lines) - 2, az = spot?.az ?? 180, top = spot.map { max(62, min(86, $0.alt + 15)) } ?? 62
        let horizon = self.horizon(target.time)
        var scale = Double(land) / (2 * tan(top / 2 * Heavens.rad))
        // The whole pattern has to be in view, so the map shrinks until its highest star is.
        if let pattern = target.pattern { scale *= Stars.fit(look, horizon, az, scale, land, pattern) }
        Stars.draw(look, horizon, az, land: land, scale: scale, target: target, named: wide)
        look.writeLow(lines)
        return title + ". " + second
    }

    // MARK: 3. One big picture of the easiest thing to enjoy tonight.

    private func best() -> String {
        let target = Finder.best(now, place.lat, place.lon), beside = look.beside
        guard let spot = target.found?.spot else {
            let never = !target.live && target.time == now, title = never ? "No dark sky" : "Stars"
            let lines = [Look.Line(.title, Look.moonlight, title), Look.Line(.small, look.quiet, never ? "Tonight" : target.live ? "Out now" : Clock.later(now, target.time))]
            if never {
                let space = look.h - Look.bottom - look.height(lines), size = beside ? look.h * 0.7 : min(space - 16, look.w * 0.6)
                let x = beside ? look.w - look.h * 0.56 : look.w / 2, y = beside ? look.h / 2 : space / 2 + 2
                look.glow(x, y, size * 0.7, UIColor(0xFFFFC860), 0x80)
                look.dot(x, y, size / 2, UIColor(0xFFFFE2A0))
            }
            look.writeLow(lines)
            return title
        }
        let direction = Heavens.place(spot), later = Clock.later(now, target.time)
        var lines = [Look.Line(.title, Look.moonlight, target.name, target.name.replacingOccurrences(of: "The ", with: ""))]
        if target.live || wide { lines.append(Look.Line(.small, look.quiet, direction, direction.replacingOccurrences(of: " in the ", with: ", "))) }
        if !target.live {
            lines.append(Look.Line(.small, look.quiet, later))
        } else if wide, let body = target.body, let set = Heavens.sets(body, now, place.lat, place.lon) {
            lines.append(Look.Line(.small, look.quiet, "Sets at " + Clock.time(set)))
        }
        let words = look.h - Look.bottom - look.height(lines)
        // Beside the words when there is room, above them when there isn't.
        let x = beside ? look.w - look.h * 0.56 : look.w / 2, y = beside ? look.h / 2 : (words + 4) / 2 + 3
        let room = beside ? look.h * 0.76 : min(words - 14, look.w * 0.62)
        if let pattern = target.pattern {
            Stars.portrait(look, horizon(target.time), pattern, x, y, beside ? look.h * 0.8 : min(words - 20, look.w - 32))
        } else if let body = target.body {
            if body == .moon { look.moon(x, y, room, Heavens.moonAngle(target.time), Stars.moonTurn(self.horizon(target.time))) } else { planet(body, x, y, room) }
        }
        look.writeLow(lines)
        return target.name + ". " + direction + (target.live ? "" : ", " + later)
    }

    /// The pictures are 760 wide, with a ball of about 430, and Saturn's rings about 610.
    private func planet(_ body: Body, _ x: CGFloat, _ y: CGFloat, _ room: CGFloat) {
        let width = body == .saturn ? min(room * 2.4, look.beside ? 1000 : (look.w - 16) * 760 / 610) : room * 760 / 440
        // Its night side stays dark, like the Moon's.
        look.dot(x, y, width * (body == .saturn ? 128 : 205) / 760, .black)
        look.picture("widget_\(body.rawValue).webp", x, y, width)
    }

    // MARK: 4. The next thing worth looking up for.

    private func next() -> String {
        // An event stays for an hour after its best moment.
        let from = now - Heavens.hour
        let event = events.first { $0.at > Double(from) } ?? own(from), at = Moment(event.at)
        let nights = Clock.nights(from: now, to: at), time = Clock.time(at)
        let when = nights <= 0 ? (Finder.sunAltitude(at, place.lat, place.lon) > 0 ? "Today" : "Tonight") : nights == 1 ? "Tomorrow" : "In \(nights) days"
        var lines = [Look.Line(.title, Look.moonlight, when), Look.Line(.small, wide ? Look.moonlight : look.quiet, event.title, event.title.replacingOccurrences(of: " close to ", with: ", "))]
        if wide { lines.append(Look.Line(.small, look.quiet, nights > 1 ? Clock.date(at - 5 * Heavens.hour) : event.direction.isEmpty ? time : event.direction + ", " + time)) }
        draw(event, at, words: look.h - Look.bottom - look.height(lines))
        look.writeLow(lines)
        return when + ", " + event.title
    }

    /// Peak dates and radiants of the strongest showers, as in src/astro/sky-events.ts: month, day, declination.
    private static let showers: [(name: String, month: Int, day: Int, dec: Double)] = [("Quadrantid", 1, 3, 49), ("Eta Aquariid", 5, 6, -1), ("Perseid", 8, 12, 58), ("Geminid", 12, 14, 33)]

    /// The Moon and meteors are worked out here if the app's events run out, or it was never opened.
    private func own(_ from: Moment) -> Handover.Event {
        var all: [Handover.Event] = []
        let year = Calendar.current.component(.year, from: Date(timeIntervalSince1970: Double(from) / 1000))
        for shower in Painter.showers where 90 - abs(place.lat - shower.dec) > 20 {
            for y in [year, year + 1] {
                guard let peak = Calendar.current.date(from: DateComponents(year: y, month: shower.month, day: shower.day, hour: 23)) else { continue }
                all.append(Handover.Event(title: shower.name + " meteors", direction: "", at: peak.timeIntervalSince1970 * 1000, art: "meteors"))
            }
        }
        // One is never more than a month away, so there is always something.
        for t in stride(from: from, to: from + 31 * Heavens.day, by: Int(Heavens.hour)) where Heavens.moonAngle(t) < 180 && Heavens.moonAngle(t + Heavens.hour) >= 180 {
            all.append(Handover.Event(title: "Full Moon", direction: "", at: Double(t + Heavens.hour / 2), art: "Moon"))
        }
        return all.filter { $0.at > Double(from) }.min { $0.at < $1.at } ?? Handover.Event(title: "Full Moon", direction: "", at: Double(now), art: "Moon")
    }

    private func draw(_ event: Handover.Event, _ at: Moment, words: CGFloat) {
        let h = horizon(at), beside = look.beside
        let x = beside ? look.w - look.h * 0.56 : look.w / 2, y = beside ? look.h / 2 : words / 2 + 2, room = beside ? look.h * 0.7 : min(words - 16, look.w * 0.6)
        if event.art.hasPrefix("Moon+") { meeting(h, at, Painter.body(String(event.art.dropFirst(5))), words); return }
        switch event.art {
        case "meteors": meteors(words)
        case "solar":
            look.glow(x, y, room * 0.75, UIColor(0xFFFFC860), 0x70)
            look.dot(x, y, room / 2, UIColor(0xFFFFE2A0))
            // How much is covered differs from place to place, so this is only a sign for it. Cut out, so it is right on glass too.
            look.canvas.setBlendMode(.clear)
            look.dot(x + room * 0.27, y - room * 0.2, room / 2, .black)
            look.canvas.setBlendMode(.normal)
        case "lunar":
            look.moon(x, y, room, 180, Stars.moonTurn(h))
            look.dot(x, y, room / 2, UIColor(0x66A02C10))
        case "Moon": look.moon(x, y, room, Heavens.moonAngle(at), Stars.moonTurn(h))
        default: planet(Painter.body(event.art), x, y, room)
        }
    }

    private static func body(_ name: String) -> Body {
        let body = Body(rawValue: name.lowercased()) ?? .saturn
        return body == .sun || body == .moon ? .saturn : body
    }

    /// The Moon and a planet as far apart, and on the same sides of each other, as they will be.
    private func meeting(_ h: Heavens.Horizon, _ at: Moment, _ planet: Body, _ words: CGFloat) {
        let moon = h.direction(.moon), other = h.direction(planet), map = Stars.facing(h, h.spot(.moon).az, 1, 0, 0)
        guard let a = map.put(moon), let b = map.put(other) else { return }
        // True to scale, in moon widths, for as long as both fit.
        let apart = CGFloat(Heavens.apart(moon, other) / 0.53), far = max(0.0001, hypot(b.x - a.x, b.y - a.y))
        let dx = (b.x - a.x) / far * apart, dy = (b.y - a.y) / far * apart, beside = look.beside
        let left = beside ? look.w * 0.56 : 14, right = look.w - 20, top: CGFloat = 18, bottom = beside ? look.h - 20 : words - 6
        let size = max(14, min(beside ? 44 : 34, (right - left) / (abs(dx) + 1), (bottom - top) / (abs(dy) + 1)))
        let cx = (left + right) / 2, cy = (top + bottom) / 2, mx = cx - dx * size / 2, my = cy - dy * size / 2, px = cx + dx * size / 2, py = cy + dy * size / 2
        look.glow(mx, my, size * 1.15, UIColor(0xFFFFEECB), 0x50)
        look.glow(px, py, max(12, size * 0.6), UIColor(0xFFFFE2B0), 0x60)
        look.moon(mx, my, size, Heavens.moonAngle(at), Stars.moonTurn(h))
        look.dot(px, py, 2.8, UIColor(planet == .mars ? 0xFFFFA070 : 0xFFFFF3D8))
    }

    private func meteors(_ words: CGFloat) {
        // Start and length of each streak, as parts of the space it has.
        let streaks: [(CGFloat, CGFloat, CGFloat)] = [(0.92, 0.1, 0.5), (0.55, 0.16, 0.3), (0.98, 0.5, 0.34), (0.7, 0.55, 0.18)]
        let left = look.beside ? look.w * 0.5 : 12, right = look.w - 14, bottom = look.beside ? look.h - 16 : words
        for s in streaks {
            let x = left + (right - left) * s.0, y = 12 + (bottom - 12) * s.1, n = min(right - left, bottom) * s.2
            look.streak(from: CGPoint(x: x, y: y), to: CGPoint(x: x - n * 1.2, y: y + n), width: 1.8, UIColor(0x00ECE6D8), UIColor(0xFFFFF8E8))
            look.glow(x - n * 1.2, y + n, 7, UIColor(0xFFFFF8E8), 0x70)
        }
    }
}
