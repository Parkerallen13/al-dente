import SwiftData
import SwiftUI

@main
struct AlDenteApp: App {
    @State private var appState = AppState()

    init() {
        // Page titles are bold serif in plum, like the web app's; inline titles are ink.
        let serif = { (style: UIFont.TextStyle, weight: UIFont.Weight) -> UIFont in
            let base = UIFont.preferredFont(forTextStyle: style)
            let descriptor = base.fontDescriptor.withDesign(.serif)?
                .addingAttributes([.traits: [UIFontDescriptor.TraitKey.weight: weight]]) ?? base.fontDescriptor
            return UIFont(descriptor: descriptor, size: 0)
        }
        let appearance = UINavigationBar.appearance()
        appearance.largeTitleTextAttributes = [.font: serif(.largeTitle, .bold), .foregroundColor: UIColor(Color.plumText)]
        appearance.titleTextAttributes = [.font: serif(.headline, .semibold), .foregroundColor: UIColor(Color.ink)]
    }

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environment(appState)
        }
        .modelContainer(for: AppSchema.models)
    }
}
