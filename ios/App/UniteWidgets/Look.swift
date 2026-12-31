import CoreText
import ImageIO
import UIKit

/// The files the widgets read. They are the ones Android and the app use, put in the bundle by the Xcode project.
enum Files {
    static var folder = Bundle.main.bundleURL

    static func data(_ name: String) -> Data { (try? Data(contentsOf: folder.appendingPathComponent(name), options: .mappedIfSafe)) ?? Data() }
    static func lines(_ name: String) -> [String] { String(decoding: data(name), as: UTF8.self).split(separator: "\n").map(String.init) }

    /// `most` keeps a large photo from filling the little memory a widget has.
    static func picture(_ name: String, most: Int) -> CGImage? {
        guard let source = CGImageSourceCreateWithData(data(name) as CFData, nil) else { return nil }
        let options: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceThumbnailMaxPixelSize: most]
        return CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
    }
}

extension UIColor {
    /// 0xAARRGGBB, written as on Android.
    convenience init(_ argb: UInt32) {
        func part(_ shift: UInt32) -> CGFloat { CGFloat((argb >> shift) & 255) / 255 }
        self.init(red: part(16), green: part(8), blue: part(0), alpha: part(24))
    }
}

/// What every widget shares: the app's colours and letters, one left margin, and the Moon. Sizes are in points. Follows Look.java on Android.
final class Look {
    static let moonlight = UIColor(0xFFECE6D8), haze = UIColor(0xFFA9AFC0)
    static let margin: CGFloat = 16, bottom: CGFloat = 14, wide: CGFloat = 250

    enum Style {
        case title, strong, small, name, tiny
        /// Small, so the sky leads. `name` goes under the single Moon, `tiny` is for the nakshatra.
        var size: CGFloat {
            switch self {
            case .title: return 16
            case .strong: return 14
            case .small, .name: return 12
            case .tiny: return 11
            }
        }
        var line: CGFloat { size + (self == .tiny ? 3 : 4) }
        fileprivate var file: String { self == .title ? "widget_title.ttf" : self == .strong || self == .name ? "widget_strong.ttf" : "widget_text.ttf" }
    }

    struct Line {
        let style: Style
        let color: UIColor
        /// The same thing in fewer and fewer words. The first that fits is used.
        let words: [String]
        init(_ style: Style, _ color: UIColor, _ words: String...) { self.style = style; self.color = color; self.words = words }
    }

    let canvas: CGContext
    let w, h, scale: CGFloat
    /// Follows the phone's text size, within what a widget can hold.
    let zoom: CGFloat
    /// On glass, words need a little shadow to stand out from the wallpaper.
    let glass: Bool
    /// For the less important words. Lighter on glass, where grey would fade into the wallpaper.
    var quiet: UIColor { glass ? UIColor(0xFFE3E3E6) : Look.haze }

    init(canvas: CGContext, size: CGSize, scale: CGFloat, zoom: CGFloat, glass: Bool) {
        self.canvas = canvas
        w = size.width
        h = size.height
        self.scale = scale
        self.zoom = max(1, min(1.3, zoom))
        self.glass = glass
    }

    /// Room for a picture beside the words. When there isn't, it goes above them.
    var beside: Bool { w >= Look.wide && h < w * 0.72 }

    private static var faces: [String: CTFontDescriptor] = [:]

    func font(_ style: Style, _ size: CGFloat? = nil) -> UIFont {
        let size = size ?? style.size * zoom
        if Look.faces[style.file] == nil { Look.faces[style.file] = CTFontManagerCreateFontDescriptorFromData(Files.data(style.file) as CFData) }
        guard let face = Look.faces[style.file] else { return .systemFont(ofSize: size, weight: style == .strong || style == .name ? .medium : .regular) }
        return CTFontCreateWithFontDescriptor(face, size, nil) as UIFont
    }

    static func width(_ words: String, _ font: UIFont) -> CGFloat { (words as NSString).size(withAttributes: [.font: font]).width }

    /// Writes with the letters standing on `baseline`.
    func write(_ words: String, _ font: UIFont, _ color: UIColor, x: CGFloat, baseline: CGFloat) {
        canvas.saveGState()
        if glass { canvas.setShadow(offset: CGSize(width: 0, height: 1), blur: 5, color: UIColor(0xB0000000).cgColor) }
        (words as NSString).draw(at: CGPoint(x: x, y: baseline - font.ascender), withAttributes: [.font: font, .foregroundColor: color])
        canvas.restoreGState()
    }

    func height(_ lines: [Line]) -> CGFloat { lines.reduce(0) { $0 + $1.style.line * zoom } }

    /// Stacks lines down from `top`, all on one left edge or all in the middle.
    func write(_ lines: [Line], left: CGFloat, top: CGFloat, width: CGFloat, centred: Bool = false) {
        var top = top
        for line in lines {
            var font = self.font(line.style)
            var words = line.words.first { Look.width($0, font) * 0.92 <= width } ?? line.words.last ?? ""
            // A narrow widget gets slightly smaller letters before it loses any words.
            let wide = Look.width(words, font)
            if wide > width { font = self.font(line.style, font.pointSize * max(0.8, width / wide * 0.99)) }
            if Look.width(words, font) > width {
                while !words.isEmpty && Look.width(words + "…", font) > width { words.removeLast() }
                words = words.trimmingCharacters(in: .whitespaces) + "…"
            }
            let box = line.style.line * zoom
            let start = centred ? left + (width - Look.width(words, font)) / 2 : left
            write(words, font, line.color, x: start, baseline: top + (box - (font.ascender - font.descender)) / 2 + font.ascender)
            top += box
        }
    }

    /// At the bottom left.
    func writeLow(_ lines: [Line]) { write(lines, left: Look.margin, top: h - Look.bottom - height(lines), width: w - Look.margin - 12) }

    private func gradient(_ colors: [UIColor], _ stops: [CGFloat]) -> CGGradient? {
        CGGradient(colorsSpace: CGColorSpace(name: CGColorSpace.sRGB), colors: colors.map(\.cgColor) as CFArray, locations: stops)
    }

    /// `strength` is from 0 to 255.
    func glow(_ x: CGFloat, _ y: CGFloat, _ radius: CGFloat, _ color: UIColor, _ strength: Int) {
        guard let light = gradient([color.withAlphaComponent(CGFloat(strength) / 255), color.withAlphaComponent(0)], [0, 1]) else { return }
        let middle = CGPoint(x: x, y: y)
        canvas.drawRadialGradient(light, startCenter: middle, startRadius: 0, endCenter: middle, endRadius: radius, options: [])
    }

    func dot(_ x: CGFloat, _ y: CGFloat, _ radius: CGFloat, _ color: UIColor) {
        canvas.setFillColor(color.cgColor)
        canvas.fillEllipse(in: CGRect(x: x - radius, y: y - radius, width: 2 * radius, height: 2 * radius))
    }

    /// Top to bottom, over the whole width.
    func sky(_ height: CGFloat, _ colors: [UIColor], _ stops: [CGFloat]) {
        guard let blend = gradient(colors, stops) else { return }
        canvas.saveGState()
        // A little further down, because the land dips below its line in places.
        canvas.clip(to: CGRect(x: 0, y: 0, width: w, height: height + 3))
        canvas.drawLinearGradient(blend, start: .zero, end: CGPoint(x: 0, y: height), options: .drawsAfterEndLocation)
        canvas.restoreGState()
    }

    /// A line that fades in from its start.
    func streak(from a: CGPoint, to b: CGPoint, width: CGFloat, _ first: UIColor, _ last: UIColor) {
        guard let blend = gradient([first, last], [0, 1]) else { return }
        canvas.saveGState()
        canvas.setLineWidth(width)
        canvas.setLineCap(.round)
        canvas.move(to: a)
        canvas.addLine(to: b)
        canvas.replacePathWithStrokedPath()
        canvas.clip()
        canvas.drawLinearGradient(blend, start: a, end: b, options: [.drawsBeforeStartLocation, .drawsAfterEndLocation])
        canvas.restoreGState()
    }

    func stroke(_ path: CGPath, _ color: UIColor, _ width: CGFloat) {
        canvas.setStrokeColor(color.cgColor)
        canvas.setLineWidth(width)
        canvas.setLineCap(.round)
        canvas.setLineJoin(.round)
        canvas.addPath(path)
        canvas.strokePath()
    }

    /// A planet's picture, `width` wide, with its middle at x, y.
    func picture(_ name: String, _ x: CGFloat, _ y: CGFloat, _ width: CGFloat) {
        guard let image = Look.cutOut(name, most: Int(width * scale)) else { return }
        let height = width * CGFloat(image.height) / CGFloat(image.width)
        UIImage(cgImage: image).draw(in: CGRect(x: x - width / 2, y: y - height / 2, width: width, height: height))
    }

    /// The planet pictures are on black, which would show as a box on glass. So the darker a point is, the more it lets through.
    /// Opened straight into the one copy that is kept, to stay small in memory.
    private static func cutOut(_ name: String, most: Int) -> CGImage? {
        guard let source = CGImageSourceCreateWithData(Files.data(name) as CFData, nil),
              let image = CGImageSourceCreateImageAtIndex(source, 0, [kCGImageSourceShouldCache: false] as CFDictionary) else { return nil }
        let w = min(most, image.width), h = image.height * w / image.width
        guard let space = CGColorSpace(name: CGColorSpace.sRGB),
              let page = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue),
              let raw = page.data else { return nil }
        page.interpolationQuality = .high
        autoreleasepool { page.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h)) }
        let pixels = raw.bindMemory(to: UInt8.self, capacity: w * h * 4)
        for i in stride(from: 0, to: w * h * 4, by: 4) { pixels[i + 3] = UInt8(min(255, 3 * Int(max(pixels[i], pixels[i + 1], pixels[i + 2])))) }
        return page.makeImage()
    }

    /// The Moon with its middle at x, y. `turn` is in degrees, clockwise.
    func moon(_ x: CGFloat, _ y: CGFloat, _ size: CGFloat, _ angle: Double, _ turn: Double) {
        guard let disc = Look.moonDisc(max(8, Int((size * scale).rounded())), angle) else { return }
        canvas.saveGState()
        canvas.translateBy(x: x, y: y)
        canvas.rotate(by: CGFloat(turn * Heavens.rad))
        UIImage(cgImage: disc).draw(in: CGRect(x: -size / 2, y: -size / 2, width: size, height: size))
        canvas.restoreGState()
    }

    /// The app's moon.webp at half its size. Opening the full one takes 13 MB for a moment, and a widget has 30 in all.
    private static let moonPhoto = Files.picture("moon-small.webp", most: 540)

    /// The near side from a real photo map, lit for its phase. The same shading as src/ui/moon-disc.ts.
    private static func moonDisc(_ size: Int, _ angle: Double) -> CGImage? {
        guard let photo = moonPhoto, let space = CGColorSpace(name: CGColorSpace.sRGB),
              let page = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: size * 4, space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue),
              let raw = page.data else { return nil }
        page.interpolationQuality = .high
        page.draw(photo, in: CGRect(x: 0, y: 0, width: size, height: size))
        let pixels = raw.bindMemory(to: UInt8.self, capacity: size * size * 4)
        let phase = angle * Heavens.rad, sunX = sin(phase), sunZ = -cos(phase), r = Double(size) / 2
        for y in 0..<size {
            let ny = (Double(y) + 0.5 - r) / r
            for x in 0..<size {
                let nx = (Double(x) + 0.5 - r) / r, r2 = nx * nx + ny * ny, p = pixels + (y * size + x) * 4
                if r2 >= 1 || p[3] == 0 { p[0] = 0; p[1] = 0; p[2] = 0; p[3] = 0; continue }
                let light = min(1, max(0, nx * sunX + (1 - r2).squareRoot() * sunZ) * 2.4), level = 0.045 + 1.2 * light.squareRoot()
                // The last pixel fades, so the edge is smooth on any wallpaper.
                let was = Double(p[3]), alpha = was * min(1, (1 - r2.squareRoot()) * r)
                func shade(_ v: UInt8, _ tint: Double) -> UInt8 { UInt8(min(255, Double(v) / was * 255 * level * tint) * alpha / 255) }
                p[0] = shade(p[0], 1)
                p[1] = shade(p[1], 0.985)
                p[2] = shade(p[2], 0.95)
                p[3] = UInt8(alpha)
            }
        }
        return page.makeImage()
    }
}

/// Times and days in words, as the app writes them.
enum Clock {
    private static func written(_ time: Moment, _ pattern: String) -> String {
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.dateFormat = pattern
        return format.string(from: Date(timeIntervalSince1970: Double(time) / 1000))
    }

    static func day(_ time: Moment) -> String { written(time, "EEE") }
    static func date(_ time: Moment) -> String { written(time, "EEEE d MMMM") }

    /// By the phone's own 12 or 24-hour clock.
    static func time(_ time: Moment) -> String {
        let twelve = (DateFormatter.dateFormat(fromTemplate: "j", options: 0, locale: .current) ?? "").contains("a")
        return written(time, twelve ? "h:mm a" : "HH:mm").lowercased()
    }

    /// Whole days from one night to another. Until 5 in the morning it is still last evening's night.
    static func nights(from: Moment, to: Moment) -> Int {
        func night(_ time: Moment) -> Date { Calendar.current.startOfDay(for: Date(timeIntervalSince1970: Double(time - 5 * Heavens.hour) / 1000)) }
        return Calendar.current.dateComponents([.day], from: night(from), to: night(to)).day ?? 0
    }

    /// When something seen later can be seen: "Tonight, 7:15 pm", or "Tomorrow, 1:10 am" in the small hours.
    static func later(_ now: Moment, _ then: Moment) -> String { (nights(from: now, to: then) == 0 ? "Tonight, " : "Tomorrow, ") + time(then) }
}
