import UIKit

/// Draws every iPhone widget as a picture, on black as iOS shows it. The same nights and places as PicturesTest.java. Run by check-ios-widgets.sh.
@main struct Draw {
    static func main() throws {
        Files.folder = URL(fileURLWithPath: CommandLine.arguments[1])
        let out = URL(fileURLWithPath: CommandLine.arguments[2]), night: Moment = 1_798_300_800_000, hour = Heavens.hour
        let small = CGSize(width: 164, height: 164), medium = CGSize(width: 344, height: 164), low = CGSize(width: 292, height: 141)

        func mumbai(_ title: String = "Moon close to Jupiter", _ direction: String = "Low in the east", _ at: Double = 1_798_390_800_000, _ art: String = "Moon+Jupiter") -> Handover {
            Handover(lat: 19.08, lon: 72.88, events: [Handover.Event(title: title, direction: direction, at: at, art: art)])
        }
        func draw(_ name: String, _ kind: Painter.Kind, _ size: CGSize, _ now: Moment, _ given: Handover?, zoom: CGFloat = 1, glass: Bool = false) throws {
            let (picture, said) = Painter.draw(kind, size: size, scale: 3, zoom: zoom, glass: glass, now: now, handover: given)
            let format = UIGraphicsImageRendererFormat()
            format.scale = 3
            let card = UIGraphicsImageRenderer(size: size, format: format).image { page in
                (glass ? UIColor(red: 0.45, green: 0.42, blue: 0.6, alpha: 1) : .black).setFill()
                page.fill(CGRect(origin: .zero, size: size))
                picture.draw(at: .zero)
            }
            try card.pngData()!.write(to: out.appendingPathComponent(name + ".png"))
            print(name + ": " + said)
        }

        for kind in Painter.Kind.allCases {
            try draw("\(kind)-medium", kind, medium, night, mumbai())
            try draw("\(kind)-small", kind, small, night, mumbai())
            try draw("\(kind)-low", kind, low, night, mumbai())
            try draw("\(kind)-large-text", kind, small, night, mumbai(), zoom: 1.3)
            try draw("\(kind)-glass", kind, small, night, mumbai(), glass: true)
            try draw("\(kind)-never-opened", kind, medium, night, nil)
        }
        for kind in [Painter.Kind.sky, .best] {
            try draw("\(kind)-noon", kind, medium, night - 9 * hour, mumbai())
            try draw("\(kind)-june", kind, medium, night + 172 * Heavens.day, mumbai())
            try draw("\(kind)-midnight-sun", kind, medium, 1_813_752_000_000, Handover(lat: 69.65, lon: 18.96, events: []))
        }
        try draw("best-april", .best, medium, night + 260 * Heavens.day, mumbai())
        try draw("sky-sydney", .sky, medium, night - 5 * hour, Handover(lat: -33.87, lon: 151.21, events: []))
        try draw("moon-sydney", .moon, small, night - 5 * hour, Handover(lat: -33.87, lon: 151.21, events: []))
        for art in ["Mars", "Saturn", "solar", "lunar", "meteors", "Moon"] { try draw("next-\(art)", .next, small, night, mumbai(art, "", 1_799_010_000_000, art)) }
    }
}
