import SwiftData
import SwiftUI

/// A recipe split into device or book pages: ingredients first, then three steps a page.
struct BookPage: Hashable {
    enum Kind: Hashable { case ingredients, steps }
    let kind: Kind
    /// Ingredient lines (group names start with "§"), or step texts.
    let lines: [String]
    /// The number of the first step on a steps page.
    let firstStep: Int

    static func pages(for recipe: Recipe, firstIngredients: Int = 8, moreIngredients: Int = 12) -> [BookPage] {
        let items = recipe.ingredientGroups.flatMap { ($0.name.isEmpty ? [] : ["§" + $0.name]) + $0.items }
        var pages = [BookPage(kind: .ingredients, lines: Array(items.prefix(firstIngredients)), firstStep: 0)]
        var start = firstIngredients
        while start < items.count {
            pages.append(BookPage(kind: .ingredients, lines: Array(items[start..<min(start + moreIngredients, items.count)]), firstStep: 0))
            start += moreIngredients
        }
        let steps = recipe.allSteps
        for i in stride(from: 0, to: steps.count, by: 3) {
            pages.append(BookPage(kind: .steps, lines: Array(steps[i..<min(i + 3, steps.count)]), firstStep: i))
        }
        return pages
    }
}

/// The Cookbook tab. The al Dente cookbook is an e-ink kitchen device that doesn't exist yet,
/// so this is a simulator: pair it, send recipes to it, and use its four buttons.
struct CookbookView: View {
    @Environment(AppState.self) private var appState
    @Query(sort: \Recipe.savedAt, order: .reverse) private var library: [Recipe]
    @State private var showsSend = false

    private var onDevice: [Recipe] {
        appState.profile.cookbookItems.compactMap { item in library.first { $0.id == item.recipeID } }
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 20) {
                Text("The al Dente cookbook is a small e-ink screen for your kitchen. Send a recipe from your phone, then cook without touching your phone. This is a simulator, so you can try it now.")
                    .multilineTextAlignment(.center)
                    .foregroundStyle(Color.softInk)
                CookbookDevice(recipes: onDevice)
                if appState.profile.cookbookPaired {
                    Button("Send a recipe", systemImage: "paperplane") { showsSend = true }
                        .buttonStyle(.cozyPrimary)
                        .disabled(library.isEmpty)
                    if !onDevice.isEmpty {
                        VStack(alignment: .leading, spacing: 8) {
                            SectionHeader(title: "On your cookbook") { Text("\(onDevice.count)") }
                            ForEach(onDevice) { recipe in
                                HStack {
                                    Text(recipe.title).font(.recipeName)
                                    Spacer()
                                    Button("Remove", systemImage: "minus.circle") { appState.removeFromCookbook(recipe.id) }
                                        .labelStyle(.iconOnly)
                                        .foregroundStyle(Color.softInk)
                                }
                                .padding(.vertical, 6)
                                Divider().overlay(Color.divider)
                            }
                        }
                    }
                } else {
                    Text("Press \(Text("Select").bold()) on the device to pair it.")
                        .foregroundStyle(Color.softInk)
                }
                VStack(alignment: .leading, spacing: 8) {
                    Text("No cookbook device?").font(.headline)
                    Text("Read any recipe as a book page right in the app.")
                        .font(.subheadline)
                        .foregroundStyle(Color.softInk)
                    NavigationLink("Open book view") { BookShelfView() }
                        .buttonStyle(.cozyOutlineCompact)
                        .disabled(library.isEmpty)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding()
                .overlay(RoundedRectangle(cornerRadius: 22).strokeBorder(Color.divider, style: StrokeStyle(lineWidth: 1.5, dash: [6, 4])))
                if appState.profile.cookbookPaired {
                    Button("Unpair the cookbook", role: .destructive) {
                        appState.profile.cookbookPaired = false
                    }
                    .font(.footnote)
                }
            }
            .padding()
        }
        .cozyScreen()
        .navigationTitle("Cookbook")
        .sheet(isPresented: $showsSend) {
            NavigationStack { SendToCookbookView() }
        }
    }
}

/// The device itself: a grey e-ink panel with Previous, Next, Select and Back/Menu.
struct CookbookDevice: View {
    let recipes: [Recipe]
    @Environment(AppState.self) private var appState

    @State private var selection = 0
    @State private var open: Recipe?
    @State private var page = 0
    @State private var flash = false

    private enum Key: String, CaseIterable {
        case previous = "Previous", next = "Next", select = "Select", back = "Back/Menu"
    }

    var body: some View {
        VStack(spacing: 14) {
            screen
                .frame(maxWidth: .infinity)
                .frame(height: 380)
                .background(Color(white: flash ? 0.78 : 0.9))
                .clipShape(RoundedRectangle(cornerRadius: 6))
                .overlay(RoundedRectangle(cornerRadius: 6).strokeBorder(.black, lineWidth: 2.5))
                .environment(\.colorScheme, .light)
                .accessibilityElement(children: .combine)
                .accessibilityLabel("Cookbook screen")
            HStack {
                ForEach(Key.allCases, id: \.self) { key in
                    Button { press(key) } label: {
                        VStack(spacing: 6) {
                            Capsule().fill(Color(white: 0.63)).frame(width: 46, height: 14)
                                .overlay(Capsule().strokeBorder(.black, lineWidth: 2))
                            Text(key.rawValue).font(.system(.caption, design: .serif)).foregroundStyle(.white)
                        }
                        .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(key.rawValue)
                }
            }
        }
        .padding(18)
        .background(Color(white: 0.34), in: RoundedRectangle(cornerRadius: 30))
        .frame(maxWidth: 360)
        .sensoryFeedback(.selection, trigger: flash)
    }

    @ViewBuilder
    private var screen: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("AL DENTE").font(.system(.caption, design: .serif).bold()).tracking(1.5)
                Spacer()
                Text(statusText).font(.system(.caption, design: .serif).bold())
            }
            Rectangle().frame(height: 2.5)
            if !appState.profile.cookbookPaired {
                Spacer()
                Text("Hold Select to pair").font(.system(.title3, design: .serif).bold()).frame(maxWidth: .infinity)
                Spacer()
            } else if let open {
                recipePage(open)
            } else if recipes.isEmpty {
                Spacer()
                Text("No recipes yet.\nSend one from your phone.")
                    .font(.system(.body, design: .serif))
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity)
                Spacer()
            } else {
                list
            }
        }
        .foregroundStyle(.black)
        .padding(16)
    }

    private var statusText: String {
        guard appState.profile.cookbookPaired else { return "Ready" }
        if let open { return "\(page + 1)/\(BookPage.pages(for: open).count)" }
        return "\(recipes.count) recipe\(recipes.count == 1 ? "" : "s")"
    }

    private var list: some View {
        let start = max(0, min(selection - 3, recipes.count - 7))
        return VStack(alignment: .leading, spacing: 4) {
            Text("Your recipes").font(.system(.headline, design: .serif))
            ForEach(Array(recipes.enumerated()).dropFirst(start).prefix(7), id: \.element.id) { index, recipe in
                HStack {
                    Text(recipe.title).lineLimit(1)
                    Spacer()
                    Text(recipe.displayTime)
                }
                .font(.system(.subheadline, design: .serif))
                .padding(.vertical, 5)
                .padding(.horizontal, 8)
                .foregroundStyle(index == selection ? Color.white : Color.black)
                .background(index == selection ? Color.black : Color.clear)
            }
            Spacer()
            HStack {
                Text("Select: open")
                Spacer()
                Text("Next/Prev: move")
            }
            .font(.system(.caption2, design: .serif))
        }
    }

    private func recipePage(_ recipe: Recipe) -> some View {
        let pages = BookPage.pages(for: recipe)
        let current = pages[min(page, pages.count - 1)]
        let steps = RecipeText.steps(recipe.allSteps, ingredients: recipe.allIngredients)
        return VStack(alignment: .leading, spacing: 8) {
            Text(recipe.title).font(.system(.headline, design: .serif)).lineLimit(1)
            switch current.kind {
            case .ingredients:
                ForEach(current.lines, id: \.self) { line in
                    if line.hasPrefix("§") {
                        Text(line.dropFirst().uppercased()).font(.system(.caption, design: .serif).bold())
                    } else {
                        Text("□ \(line)").font(.system(.footnote, design: .serif))
                    }
                }
            case .steps:
                ForEach(current.lines.indices, id: \.self) { offset in
                    let number = current.firstStep + offset
                    HStack(alignment: .top) {
                        Text("\(number + 1).").bold()
                        Text(number < steps.count ? steps[number] : AttributedString(current.lines[offset]))
                    }
                    .font(.system(.footnote, design: .serif))
                }
            }
            Spacer(minLength: 0)
            HStack {
                Text("Back: list")
                Spacer()
                Text("Next/Prev: page")
            }
            .font(.system(.caption2, design: .serif))
        }
    }

    private func press(_ key: Key) {
        // A quick flash, like an e-ink panel redrawing.
        flash = true
        Task {
            try? await Task.sleep(for: .milliseconds(120))
            flash = false
        }
        guard appState.profile.cookbookPaired else {
            if key == .select { appState.profile.cookbookPaired = true }
            return
        }
        if let open {
            let count = BookPage.pages(for: open).count
            switch key {
            case .next: page = min(page + 1, count - 1)
            case .previous: page = max(page - 1, 0)
            case .back: self.open = nil
            case .select: if page < count - 1 { page += 1 }
            }
        } else if !recipes.isEmpty {
            switch key {
            case .next: selection = min(selection + 1, recipes.count - 1)
            case .previous: selection = max(selection - 1, 0)
            case .select:
                open = recipes[min(selection, recipes.count - 1)]
                page = 0
            case .back: selection = 0
            }
        }
    }
}

/// Pick recipes from your library to send to the cookbook.
struct SendToCookbookView: View {
    @Environment(AppState.self) private var appState
    @Environment(\.dismiss) private var dismiss
    @Query(sort: \Recipe.savedAt, order: .reverse) private var library: [Recipe]
    @State private var search = ""

    var body: some View {
        List {
            ForEach(library.filter { search.isEmpty || $0.searchText.contains(search.lowercased()) }) { recipe in
                HStack {
                    VStack(alignment: .leading) {
                        Text(recipe.title).font(.recipeName)
                        Text(recipe.displayTime).font(.caption).foregroundStyle(Color.softInk)
                    }
                    Spacer()
                    if appState.isOnCookbook(recipe) {
                        Label("Sent", systemImage: "checkmark").foregroundStyle(Color.herb)
                    } else {
                        Button("Send") { appState.sendToCookbook(recipe) }
                            .buttonStyle(.cozyOutlineCompact)
                    }
                }
            }
        }
        .searchable(text: $search, prompt: "Search your recipes")
        .listRowBackground(Color.card)
        .cozyScreen()
        .navigationTitle("Send to Cookbook")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } }
        }
    }
}

// MARK: - Book view

struct BookShelfView: View {
    @Query(sort: \Recipe.title) private var library: [Recipe]

    var body: some View {
        List(library) { recipe in
            NavigationLink { BookView(recipe: recipe) } label: {
                HStack(spacing: 12) {
                    RecipePlate(title: recipe.title, imageData: recipe.imageData, size: 44)
                    Text(recipe.title).font(.recipeName)
                }
            }
        }
        .listRowBackground(Color.card)
        .cozyScreen()
        .navigationTitle("Book view")
    }
}

/// Reads a recipe as book pages: a cover, then the ingredients and the steps.
struct BookView: View {
    let recipe: Recipe

    var body: some View {
        let pages = BookPage.pages(for: recipe, firstIngredients: 14, moreIngredients: 18)
        let steps = RecipeText.steps(recipe.allSteps, ingredients: recipe.allIngredients)
        TabView {
            bookPage {
                VStack(spacing: 18) {
                    Spacer()
                    RecipePlate(title: recipe.title, imageData: recipe.imageData, size: 150)
                    Text(recipe.title).font(.system(.largeTitle, design: .serif).italic()).multilineTextAlignment(.center)
                    if !recipe.author.isEmpty { Text(recipe.author).foregroundStyle(Color.softInk) }
                    if !recipe.summary.isEmpty { Text(recipe.summary).multilineTextAlignment(.center) }
                    Text([recipe.yield, recipe.displayTime].filter { !$0.isEmpty }.joined(separator: " · "))
                        .font(.footnote)
                        .foregroundStyle(Color.softInk)
                    Spacer()
                }
                .frame(maxWidth: .infinity)
            }
            ForEach(pages, id: \.self) { page in
                bookPage {
                    VStack(alignment: .leading, spacing: 12) {
                        CozyLabel(page.kind == .ingredients ? "Ingredients" : "Steps")
                        switch page.kind {
                        case .ingredients:
                            ForEach(page.lines, id: \.self) { line in
                                if line.hasPrefix("§") {
                                    Text(line.dropFirst()).font(.headline).padding(.top, 6)
                                } else {
                                    Text("· \(line)")
                                }
                            }
                        case .steps:
                            ForEach(page.lines.indices, id: \.self) { offset in
                                let number = page.firstStep + offset
                                HStack(alignment: .top, spacing: 10) {
                                    Text("\(number + 1)").font(.title2.bold()).foregroundStyle(Color.plumText)
                                    Text(number < steps.count ? steps[number] : AttributedString(page.lines[offset])).font(.title3)
                                }
                            }
                        }
                        Spacer()
                    }
                }
            }
        }
        .tabViewStyle(.page(indexDisplayMode: .always))
        .indexViewStyle(.page(backgroundDisplayMode: .always))
        .cozyScreen()
        .navigationTitle(recipe.title)
        .navigationBarTitleDisplayMode(.inline)
    }

    private func bookPage<Content: View>(@ViewBuilder content: () -> Content) -> some View {
        content()
            .padding(24)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            .background(Color.card, in: RoundedRectangle(cornerRadius: 8))
            .shadow(color: .black.opacity(0.12), radius: 6, y: 3)
            .padding(.horizontal, 20)
            .padding(.top, 12)
            .padding(.bottom, 48)
    }
}
