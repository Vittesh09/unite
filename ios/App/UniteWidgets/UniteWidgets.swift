import SwiftUI
import WidgetKit

@main
struct UniteWidgets: WidgetBundle {
    var body: some Widget {
        MoonWidget()
        SkyWidget()
        BestWidget()
        NextWidget()
    }
}

struct MoonWidget: Widget {
    var body: some WidgetConfiguration { widget(.moon, "Moon", "Pick the wide one to see the week") }
}

struct SkyWidget: Widget {
    var body: some WidgetConfiguration { widget(.sky, "The sky right now", "The real stars over you") }
}

struct BestWidget: Widget {
    var body: some WidgetConfiguration { widget(.best, "Best thing to see", "What to look for tonight, and where") }
}

struct NextWidget: Widget {
    var body: some WidgetConfiguration { widget(.next, "What’s next", "The next sky event") }
}

private func widget(_ kind: Painter.Kind, _ name: String, _ about: String) -> some WidgetConfiguration {
    StaticConfiguration(kind: kind.rawValue, provider: Times(minutes: kind == .sky || kind == .best ? 30 : 60)) { PictureView(kind: kind, date: $0.date) }
        .configurationDisplayName(name)
        .description(about)
        .supportedFamilies([.systemSmall, .systemMedium])
        .contentMarginsDisabled()
}

struct At: TimelineEntry { let date: Date }

/// Eight pictures at a time, on the hour or half hour. The sky turns 7° in half an hour, and iOS allows a few dozen redraws a day.
struct Times: TimelineProvider {
    let minutes: Double

    func placeholder(in context: Context) -> At { At(date: .now) }
    func getSnapshot(in context: Context, completion: @escaping (At) -> Void) { completion(At(date: .now)) }

    func getTimeline(in context: Context, completion: @escaping (Timeline<At>) -> Void) {
        let now = Date.now, step = minutes * 60
        let first = (now.timeIntervalSince1970 / step).rounded(.down) * step
        let dates = [now] + (1..<8).map { Date(timeIntervalSince1970: first + Double($0) * step) }
        completion(Timeline(entries: dates.map { At(date: $0) }, policy: .after(Date(timeIntervalSince1970: first + 8 * step))))
    }
}

struct PictureView: View {
    let kind: Painter.Kind
    let date: Date
    @Environment(\.displayScale) private var scale
    @Environment(\.dynamicTypeSize) private var type
    @Environment(\.widgetRenderingMode) private var mode
    @Environment(\.showsWidgetContainerBackground) private var card

    private var zoom: CGFloat {
        switch type {
        case .xSmall, .small, .medium, .large: return 1
        case .xLarge: return 1.1
        case .xxLarge: return 1.2
        default: return 1.3
        }
    }

    var body: some View {
        GeometryReader { space in
            if space.size.width > 40 && space.size.height > 40 {
                let drawn = Painter.draw(kind, size: space.size, scale: scale, zoom: zoom, glass: mode == .accented || !card,
                                         now: Moment(date.timeIntervalSince1970 * 1000), handover: Handover.saved())
                picture(Image(uiImage: drawn.picture), drawn.said)
            }
        }
        .unredacted()
        .containerBackground(.black, for: .widget)
    }

    /// Clear and tinted Home Screens would paint every picture one flat colour. This keeps the real ones.
    @ViewBuilder private func picture(_ image: Image, _ said: String) -> some View {
        if #available(iOS 18.0, *) {
            image.widgetAccentedRenderingMode(.fullColor).accessibilityLabel(said)
        } else {
            image.accessibilityLabel(said)
        }
    }
}
