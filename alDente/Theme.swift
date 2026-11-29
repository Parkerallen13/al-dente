import SwiftUI
import UIKit

// The Cozy palette from the web app (docs/elements/COLORS.md). Each color has a light
// and a dark value; light mode meets WCAG AA and dark mode WCAG AAA for text.
extension Color {
    private static func cozy(_ light: UInt32, _ dark: UInt32) -> Color {
        Color(UIColor { traits in
            UIColor(hex: traits.userInterfaceStyle == .dark ? dark : light)
        })
    }

    // Paper
    static let page = cozy(0xf8efdd, 0x100c09)
    static let card = cozy(0xfffaef, 0x1a1410)
    static let sand = cozy(0xf0e3cc, 0x272019)
    static let plate = cozy(0xebddc4, 0x342b23)
    static let plateIcon = cozy(0x877a6d, 0xb9a994)

    // Ink
    static let ink = cozy(0x2a211e, 0xfff7ea)
    static let softInk = cozy(0x5f544a, 0xe6d9c4)
    static let hairline = cozy(0x4e4441, 0xbfb7ad)
    static let fieldOutline = cozy(0x5f544a, 0xc9b9a2)
    static let divider = cozy(0xeadfc9, 0x76695c)

    // Plum
    static let plum = cozy(0x733048, 0x7a3150)
    static let plumText = cozy(0x733048, 0xf9d592)
    static let plumTint = cozy(0xf4e6eb, 0x46263a)
    static let plumTintDeep = cozy(0xeedce2, 0x52293f)

    // Mustard
    static let mustard = cozy(0xe3aa4a, 0xe3aa4a)
    static let mustardText = cozy(0x8a5a12, 0xf9d592)
    static let mustardTint = cozy(0xfbf1dd, 0x352a15)
    static let mustardTintDeep = cozy(0xf7e6c4, 0x45361a)

    // Herb
    static let herb = cozy(0x516e36, 0xb4d494)
    static let onHerb = cozy(0xffffff, 0x100c09)
    static let herbTint = cozy(0xe7eedf, 0x1f2a1b)

    /// A sample neighbor's avatar color, from its hex string ("#733048").
    init(hexString: String) {
        let value = UInt32(hexString.trimmingCharacters(in: CharacterSet(charactersIn: "#")), radix: 16) ?? 0x733048
        self.init(UIColor(hex: value))
    }
}

extension UIColor {
    convenience init(hex: UInt32) {
        self.init(
            red: CGFloat((hex >> 16) & 0xff) / 255,
            green: CGFloat((hex >> 8) & 0xff) / 255,
            blue: CGFloat(hex & 0xff) / 255,
            alpha: 1
        )
    }
}

// MARK: - Type

extension Font {
    /// Page titles, in plum: "Community", "Recipes".
    static let pageTitle = Font.system(.largeTitle, design: .serif, weight: .bold)
    static let sectionTitle = Font.system(.title2, design: .serif, weight: .semibold)
    /// Recipe names are the only italic in the app.
    static let recipeName = Font.system(.title3, design: .serif).italic()
}

/// Small spaced capitals, such as DINNER PARTIES and WHO'S GOING.
struct CozyLabel: View {
    let text: String

    init(_ text: String) { self.text = text }

    var body: some View {
        Text(text.uppercased())
            .font(.caption.weight(.semibold))
            .tracking(1)
            .foregroundStyle(Color.softInk)
    }
}

struct SectionHeader<Trailing: View>: View {
    let title: String
    @ViewBuilder var trailing: Trailing

    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(title)
                .font(.sectionTitle)
                .foregroundStyle(Color.ink)
            Spacer()
            trailing
                .font(.subheadline)
                .foregroundStyle(Color.plumText)
        }
        .padding(.top, 8)
    }
}

extension SectionHeader where Trailing == EmptyView {
    init(_ title: String) {
        self.title = title
        self.trailing = EmptyView()
    }
}

// MARK: - Buttons

/// The filled plum pill: "What's cooking?", "Start cooking", "RSVP".
struct PrimaryButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled
    @Environment(\.colorScheme) private var colorScheme

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(.headline, design: .serif))
            .foregroundStyle(.white)
            .padding(.vertical, 14)
            .padding(.horizontal, 20)
            .frame(maxWidth: .infinity)
            .background(Color.plum, in: Capsule())
            // Plum sits close to the dark page, so dark mode adds a cream ring.
            .overlay {
                if colorScheme == .dark {
                    Capsule().strokeBorder(Color(red: 1, green: 0.97, blue: 0.92).opacity(0.65), lineWidth: 1.5)
                }
            }
            .opacity(isEnabled ? (configuration.isPressed ? 0.85 : 1) : 0.5)
    }
}

/// The outlined ink pill: "Maybe", "Send to Cookbook", "Save".
struct OutlineButtonStyle: ButtonStyle {
    var compact = false

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(compact ? .subheadline : .headline, design: .serif).weight(.semibold))
            .foregroundStyle(Color.ink)
            .padding(.vertical, compact ? 7 : 14)
            .padding(.horizontal, compact ? 14 : 20)
            .frame(maxWidth: compact ? nil : .infinity)
            .background(Color.card, in: Capsule())
            .overlay(Capsule().strokeBorder(Color.hairline, lineWidth: 1.2))
            .opacity(configuration.isPressed ? 0.7 : 1)
    }
}

extension ButtonStyle where Self == PrimaryButtonStyle {
    static var cozyPrimary: PrimaryButtonStyle { PrimaryButtonStyle() }
}

extension ButtonStyle where Self == OutlineButtonStyle {
    static var cozyOutline: OutlineButtonStyle { OutlineButtonStyle() }
    static var cozyOutlineCompact: OutlineButtonStyle { OutlineButtonStyle(compact: true) }
}

/// A filter chip: plum when chosen, outlined at rest.
struct Chip: View {
    let title: String
    var systemImage: String?
    let isOn: Bool
    var dashed = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 4) {
                if let systemImage { Image(systemName: systemImage) }
                Text(title)
            }
            .font(.system(.subheadline, design: .serif))
            .foregroundStyle(isOn ? .white : Color.ink)
            .padding(.vertical, 8)
            .padding(.horizontal, 14)
            .background(isOn ? Color.plum : Color.card, in: Capsule())
            .overlay {
                if !isOn {
                    Capsule().strokeBorder(Color.hairline, style: StrokeStyle(lineWidth: 1, dash: dashed ? [4, 3] : []))
                }
            }
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isOn ? .isSelected : [])
    }
}

/// A rounded tag such as POTLUCK or FROM THE COMMUNITY.
struct Pill: View {
    let text: String
    var systemImage: String?
    var tint: Color = .sand
    var foreground: Color = .ink

    var body: some View {
        HStack(spacing: 4) {
            if let systemImage { Image(systemName: systemImage) }
            Text(text.uppercased())
        }
        .font(.caption.weight(.semibold))
        .tracking(0.8)
        .foregroundStyle(foreground)
        .padding(.vertical, 6)
        .padding(.horizontal, 10)
        .background(tint, in: Capsule())
    }
}

// MARK: - Surfaces

extension View {
    /// A cream card with an ink hairline.
    func cozyCard(padding: CGFloat = 16, radius: CGFloat = 22) -> some View {
        self
            .padding(padding)
            .background(Color.card, in: RoundedRectangle(cornerRadius: radius))
            .overlay(RoundedRectangle(cornerRadius: radius).strokeBorder(Color.hairline, lineWidth: 1))
    }

    /// The page background and serif type used on every screen.
    func cozyScreen() -> some View {
        self
            .fontDesign(.serif)
            .foregroundStyle(Color.ink)
            .background(Color.page.ignoresSafeArea())
            .scrollContentBackground(.hidden)
            .toolbarBackground(Color.page, for: .navigationBar)
    }
}

/// The search field with a magnifying glass.
struct CozySearchField: View {
    let prompt: String
    @Binding var text: String

    var body: some View {
        HStack(spacing: 10) {
            Image(systemName: "magnifyingglass")
                .foregroundStyle(Color.ink)
            TextField(prompt, text: $text)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
            if !text.isEmpty {
                Button("Clear", systemImage: "xmark.circle.fill") { text = "" }
                    .labelStyle(.iconOnly)
                    .foregroundStyle(Color.softInk)
            }
        }
        .padding(.vertical, 12)
        .padding(.horizontal, 16)
        .background(Color.card, in: RoundedRectangle(cornerRadius: 18))
        .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(Color.fieldOutline, lineWidth: 1))
    }
}

// MARK: - Pictures

/// The round plate: a recipe's photo, or its first letter when it has none.
struct RecipePlate: View {
    let title: String
    var imageData: Data?
    var size: CGFloat = 120
    var tint: Color = .plate

    var body: some View {
        ZStack {
            Circle().fill(tint)
            if let imageData, let image = UIImage(data: imageData) {
                Image(uiImage: image)
                    .resizable()
                    .scaledToFill()
                    .clipShape(Circle())
            } else {
                Circle()
                    .strokeBorder(Color.plateIcon.opacity(0.35), lineWidth: 1)
                    .padding(size * 0.1)
                Text(String(title.first ?? "?").uppercased())
                    .font(.system(size: size * 0.42, design: .serif))
                    .foregroundStyle(Color.plumText)
            }
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

/// A person's initials on their color, or the profile photo.
struct Avatar: View {
    let name: String
    var color: Color = .plum
    var imageData: Data?
    var size: CGFloat = 40

    private var initials: String {
        let parts = name.split(separator: " ").prefix(2)
        return parts.compactMap { $0.first.map(String.init) }.joined().uppercased()
    }

    var body: some View {
        ZStack {
            if let imageData, let image = UIImage(data: imageData) {
                Image(uiImage: image).resizable().scaledToFill()
            } else {
                color
                Text(initials.isEmpty ? "?" : initials)
                    .font(.system(size: size * 0.38, design: .serif))
                    .foregroundStyle(.white)
            }
        }
        .frame(width: size, height: size)
        .clipShape(Circle())
        .accessibilityHidden(true)
    }
}

/// Overlapping avatars for "Who's going".
struct AvatarStack: View {
    let people: [Person]
    var limit = 5
    var size: CGFloat = 34

    var body: some View {
        HStack(spacing: -size * 0.3) {
            ForEach(people.prefix(limit)) { person in
                Avatar(name: person.full, color: person.color, size: size)
                    .overlay(Circle().strokeBorder(Color.page, lineWidth: 2))
            }
            if people.count > limit {
                Text("+\(people.count - limit)")
                    .font(.caption.weight(.semibold))
                    .frame(width: size, height: size)
                    .background(Color.sand, in: Circle())
                    .overlay(Circle().strokeBorder(Color.page, lineWidth: 2))
            }
        }
        .accessibilityHidden(true)
    }
}

/// A message shown when a list is empty.
struct EmptyNote: View {
    let text: String

    init(_ text: String) { self.text = text }

    var body: some View {
        Text(text)
            .font(.callout)
            .foregroundStyle(Color.softInk)
            .multilineTextAlignment(.center)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 24)
    }
}
