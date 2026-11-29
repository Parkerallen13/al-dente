import SwiftData
import SwiftUI

#if DEBUG
/// An in-memory store with the samples and a couple of saved recipes, for previews.
@MainActor
enum PreviewData {
    static let container: ModelContainer = {
        let schema = Schema(AppSchema.models)
        // swiftlint:disable:next force_try
        let container = try! ModelContainer(for: schema, configurations: ModelConfiguration(isStoredInMemoryOnly: true))
        SampleData.seedIfNeeded(in: container.mainContext)
        for id in ["n-spaghetti-pomodoro", "n-miso-ramen", "n-butter-chicken", "n-focaccia"] {
            if let data = SampleData.neighborRecipe(id) { container.mainContext.insert(Recipe(data)) }
        }
        return container
    }()

    static var appState: AppState {
        let state = AppState()
        state.profile.hasStarted = true
        state.profile.name = "Julia"
        state.profile.dietary = [.dairyFree]
        state.profile.cookbookPaired = true
        return state
    }

    static var recipe: Recipe {
        (try? container.mainContext.fetch(FetchDescriptor<Recipe>(predicate: #Predicate { $0.sampleID == "n-spaghetti-pomodoro" })))?.first ?? Recipe(RecipeData(title: "Preview"))
    }

    static var dinner: DinnerParty {
        (try? container.mainContext.fetch(FetchDescriptor<DinnerParty>(predicate: #Predicate { $0.key == "e-backyard-bbq" })))?.first
            ?? DinnerParty(key: "preview", title: "Preview", hostID: "maya", date: .now, area: "Whittier", location: "Here", seats: 8, style: .potluck)
    }
}

extension View {
    func previewEnvironment() -> some View {
        environment(PreviewData.appState).modelContainer(PreviewData.container)
    }
}

#Preview("Recipe") {
    NavigationStack { RecipeDetailView(recipe: PreviewData.recipe) }.previewEnvironment()
}

#Preview("Recipes") {
    NavigationStack { RecipesView() }.previewEnvironment()
}

#Preview("Dinner") {
    NavigationStack { DinnerDetailView(dinner: PreviewData.dinner) }.previewEnvironment()
}

#Preview("Cook mode") {
    CookModeView(recipe: PreviewData.recipe, factor: 1) {}.previewEnvironment()
}

#Preview("Cookbook") {
    NavigationStack { CookbookView() }.previewEnvironment()
}

#Preview("Profile") {
    NavigationStack { ProfileView() }.previewEnvironment()
}
#endif
