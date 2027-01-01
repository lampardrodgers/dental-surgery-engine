import SwiftUI

/// One continuous backdrop keeps the glass legible through the safe areas
/// and when the model's frame changes height.
struct StudioBackdrop: View {
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        let dark = scheme == .dark
        GeometryReader { proxy in
            let radius = max(proxy.size.width, proxy.size.height * 0.64)
            ZStack {
                LinearGradient(colors: dark
                    ? [Color(hex: 0x111B37), Color(hex: 0x192D46), Color(hex: 0x151932)]
                    : [Color(hex: 0xF1F5FF), Color(hex: 0xDEEEFF), Color(hex: 0xEFF6FF)],
                    startPoint: .top, endPoint: .bottom)
                RadialGradient(colors: [Color(hex: 0x88EADF).opacity(dark ? 0.14 : 0.45), .clear],
                               center: .init(x: 0.02, y: 0.57), startRadius: 0, endRadius: radius * 0.71)
                RadialGradient(colors: [Color(hex: 0xBAA6FF).opacity(dark ? 0.18 : 0.47), .clear],
                               center: .init(x: 1, y: 0.71), startRadius: 0, endRadius: radius * 0.77)
                RadialGradient(colors: [Color(hex: 0x88CDFF).opacity(dark ? 0.18 : 0.45), .clear],
                               center: .init(x: 0.88, y: 0.13), startRadius: 0, endRadius: radius * 0.66)
            }
        }
        .ignoresSafeArea()
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

extension Color {
    init(hex rgb: UInt32) {
        self.init(red: Double((rgb >> 16) & 255) / 255,
                  green: Double((rgb >> 8) & 255) / 255, blue: Double(rgb & 255) / 255)
    }
}

extension ShapeStyle where Self == LinearGradient {
    static var studioTint: LinearGradient {
        LinearGradient(colors: [Color(hex: 0x57A8FF), Color(hex: 0x4276F5), Color(hex: 0x655BEB)],
                       startPoint: .topLeading, endPoint: .bottomTrailing)
    }
}

extension View {
    @ViewBuilder func studioGlass<S: InsettableShape>(in shape: S) -> some View {
        if #available(iOS 26.0, *) {
            glassEffect(.regular, in: shape)
        } else {
            background(.regularMaterial, in: shape)
                .overlay(shape.strokeBorder(.white.opacity(0.35), lineWidth: 0.8).allowsHitTesting(false))
                .shadow(color: .black.opacity(0.06), radius: 8, y: 3)
        }
    }

    @ViewBuilder func studioButton() -> some View {
        if #available(iOS 26.0, *) {
            buttonStyle(.glass)
        } else {
            buttonStyle(.bordered).buttonBorderShape(.capsule)
        }
    }
}

/// Settled travel is a fraction of the available grid. Keeping it normalized
/// preserves the open rows across font, orientation and window size changes.
struct LayerTravel {
    let height: CGFloat
    let rows: Int

    func position(from fraction: CGFloat, translation: CGFloat) -> CGFloat {
        min(height, max(0, height * fraction - translation))
    }

    func stop(from fraction: CGFloat, translation: CGFloat, prediction: CGFloat) -> CGFloat {
        guard height > 0 else { return 0 }
        let projected = prediction - translation
        if abs(projected) > 84 { return projected < 0 ? 1 : 0 }
        let lift = position(from: fraction, translation: translation + projected * 0.32)
        let detents = CGFloat(max(1, rows))
        return (lift / height * detents).rounded() / detents
    }
}
