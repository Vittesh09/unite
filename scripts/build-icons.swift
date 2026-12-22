// Makes the iOS and Android app icons from resources/mark.svg. Run from the project folder: swift scripts/build-icons.swift
import AppKit

enum Shape { case full, rounded, circle, clear }
let mark = NSImage(contentsOfFile: "resources/mark.svg")!

func write(_ path: String, _ size: Int, _ shape: Shape, scale: CGFloat = 1) {
    // The App Store rejects icons with transparency, so the full tile has no alpha channel.
    let alpha: CGImageAlphaInfo = shape == .full ? .noneSkipLast : .premultipliedLast
    let context = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
                            space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: alpha.rawValue)!
    context.interpolationQuality = .high
    let side = CGFloat(size)
    let tile = CGRect(x: 0, y: 0, width: side, height: side)
    context.setFillColor(CGColor(red: 0, green: 0, blue: 0, alpha: 1))
    switch shape {
    case .full: context.fill(tile)
    case .rounded:
        context.addPath(CGPath(roundedRect: tile, cornerWidth: side * 0.2, cornerHeight: side * 0.2, transform: nil))
        context.fillPath()
    case .circle: context.fillEllipse(in: tile)
    case .clear: break
    }
    NSGraphicsContext.current = NSGraphicsContext(cgContext: context, flipped: false)
    let inset = side * (1 - scale) / 2
    mark.draw(in: tile.insetBy(dx: inset, dy: inset))
    let png = NSBitmapImageRep(cgImage: context.makeImage()!).representation(using: .png, properties: [:])!
    try! png.write(to: URL(fileURLWithPath: path))
}

write("ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png", 1024, .full)
for (density, factor) in [("mdpi", 1.0), ("hdpi", 1.5), ("xhdpi", 2), ("xxhdpi", 3), ("xxxhdpi", 4)] {
    let folder = "android/app/src/main/res/mipmap-\(density)/"
    write(folder + "ic_launcher.png", Int(48 * factor), .rounded)
    write(folder + "ic_launcher_round.png", Int(48 * factor), .circle)
    // Android crops this layer to any shape, so the mark stays inside its central safe circle.
    write(folder + "ic_launcher_foreground.png", Int(108 * factor), .clear, scale: 0.78)
}
