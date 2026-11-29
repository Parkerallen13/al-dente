import SwiftData
import SwiftUI

/// Cozy's five tabs: Community, Recipes, the + button, Cookbook and Profile.
struct ContentView: View {
    @Environment(AppState.self) private var appState
    @Environment(\.modelContext) private var modelContext
    @State private var selection: AppTab = .community
    @State private var showsAdd = false

    enum AppTab: Hashable {
        case community, recipes, add, cookbook, profile
    }

    /// Picking + opens the add menu instead of switching tabs.
    private var tabSelection: Binding<AppTab> {
        Binding(
            get: { selection },
            set: { tab in
                if tab == .add { showsAdd = true } else { selection = tab }
            }
        )
    }

    var body: some View {
        Group {
            if appState.profile.hasStarted {
                TabView(selection: tabSelection) {
                    Tab("Community", systemImage: "person.2", value: AppTab.community) {
                        NavigationStack { CommunityHomeView() }
                    }
                    Tab("Recipes", systemImage: "frying.pan", value: AppTab.recipes) {
                        NavigationStack { RecipesView() }
                    }
                    Tab("Add", systemImage: "plus.circle.fill", value: AppTab.add) {
                        Color.page
                    }
                    Tab("Cookbook", systemImage: "book.pages", value: AppTab.cookbook) {
                        NavigationStack { CookbookView() }
                    }
                    Tab("Profile", systemImage: "person.crop.circle", value: AppTab.profile) {
                        NavigationStack { ProfileView() }
                    }
                    .badge(appState.profile.requests.count)
                }
                // A tab bar on iPhone; it can become a sidebar on iPad.
                .tabViewStyle(.sidebarAdaptable)
                .sheet(isPresented: $showsAdd) { AddMenuView() }
            } else {
                StartView()
            }
        }
        .tint(.plumText)
        .preferredColorScheme(appState.profile.appearance.colorScheme)
        .task { SampleData.seedIfNeeded(in: modelContext) }
    }
}

#Preview {
    let state = AppState()
    state.profile.hasStarted = true
    state.profile.name = "Julia"
    return ContentView()
        .environment(state)
        .modelContainer(for: AppSchema.models, inMemory: true)
}
