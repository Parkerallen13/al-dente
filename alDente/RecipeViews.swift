import SwiftData
import SwiftUI

// MARK: - Library

/// The Recipes tab: your library, sorted into collections you make yourself.
struct RecipesView: View {
    @Environment(\.modelContext) private var modelContext
    @Query(sort: \Recipe.savedAt, order: .reverse) private var recipes: [Recipe]
    @Query(sort: \RecipeCollection.createdAt) private var savedCollections: [RecipeCollection]

    @State private var search = ""
    @State private var filter: Filter = .all
    @State private var isNamingCollection = false
    @State private var newCollectionName = ""
    @State private var renaming: String?
    @State private var showsGenerator = false

    enum Filter: Hashable {
        case all, favorites
        case collection(String)
    }

    /// Collections you made, plus any a recipe is in.
    private var collections: [String] {
        var names = savedCollections.map(\.name)
        for name in recipes.compactMap(\.collection) where !names.contains(name) { names.append(name) }
        return names
    }

    private var shown: [Recipe] {
        let query = search.trimmingCharacters(in: .whitespaces).lowercased()
        return recipes.filter { recipe in
            let inFilter = switch filter {
            case .all: true
            case .favorites: recipe.isFavorite
            case .collection(let name): recipe.collection == name
            }
            return inFilter && (query.isEmpty || recipe.searchText.contains(query))
        }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                CozySearchField(prompt: "Search recipes, ingredients, tags", text: $search)
                chips
                if recipes.isEmpty {
                    emptyLibrary
                } else if shown.isEmpty {
                    EmptyNote("Nothing on the menu for that. Try an ingredient, a dish or a tag.")
                } else {
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 158), spacing: 14)], spacing: 14) {
                        ForEach(shown) { recipe in
                            NavigationLink {
                                RecipeDetailView(recipe: recipe)
                            } label: {
                                RecipeCard(title: recipe.title, meta: recipe.displayTime, imageData: recipe.imageData, isFavorite: recipe.isFavorite)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            }
            .padding()
        }
        .cozyScreen()
        .navigationTitle("Recipes")
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button("Random recipe") { showsGenerator = true }
            }
        }
        .sheet(isPresented: $showsGenerator) {
            NavigationStack { GenerateRecipeView() }
        }
        .alert("New collection", isPresented: $isNamingCollection) {
            TextField("Weeknight dinners", text: $newCollectionName)
            Button("Cancel", role: .cancel) { newCollectionName = "" }
            Button("Create") { createCollection() }
        } message: {
            Text("Sort recipes into it from any recipe's page.")
        }
        .alert("Rename collection", isPresented: Binding(get: { renaming != nil }, set: { if !$0 { renaming = nil } })) {
            TextField("Name", text: $newCollectionName)
            Button("Cancel", role: .cancel) { renaming = nil }
            Button("Rename") { renameCollection() }
        }
    }

    private var chips: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                Chip(title: "All", isOn: filter == .all) { filter = .all }
                Chip(title: "Favorites", systemImage: "star.fill", isOn: filter == .favorites) { filter = .favorites }
                ForEach(collections, id: \.self) { name in
                    Chip(title: name, isOn: filter == .collection(name)) {
                        filter = filter == .collection(name) ? .all : .collection(name)
                    }
                    .contextMenu {
                        Button("Rename", systemImage: "pencil") {
                            newCollectionName = name
                            renaming = name
                        }
                        Button("Delete collection", systemImage: "trash", role: .destructive) { deleteCollection(name) }
                    }
                }
                Chip(title: "+ New", isOn: false, dashed: true) { isNamingCollection = true }
            }
        }
    }

    private var emptyLibrary: some View {
        VStack(alignment: .leading, spacing: 12) {
            EmptyNote("Your cookbook is empty. Tap + to add a recipe from a link, a photo or your memory, or save one from the neighbors below.")
            SectionHeader("From your neighbors")
            NeighborShelf(recipes: Array(SampleData.neighborRecipes.prefix(10)))
        }
    }

    private func createCollection() {
        let name = newCollectionName.trimmingCharacters(in: .whitespaces)
        newCollectionName = ""
        guard !name.isEmpty, !collections.contains(name) else { return }
        modelContext.insert(RecipeCollection(name: name))
        filter = .collection(name)
    }

    private func renameCollection() {
        guard let from = renaming else { return }
        let to = newCollectionName.trimmingCharacters(in: .whitespaces)
        renaming = nil
        newCollectionName = ""
        guard !to.isEmpty, to != from else { return }
        for recipe in recipes where recipe.collection == from { recipe.collection = to }
        if let saved = savedCollections.first(where: { $0.name == from }) {
            if collections.contains(to) { modelContext.delete(saved) } else { saved.name = to }
        }
        if filter == .collection(from) { filter = .collection(to) }
    }

    private func deleteCollection(_ name: String) {
        for recipe in recipes where recipe.collection == name { recipe.collection = nil }
        for saved in savedCollections where saved.name == name { modelContext.delete(saved) }
        if filter == .collection(name) { filter = .all }
    }
}

/// A recipe card: the plate, the name in italics and the time in small capitals.
struct RecipeCard: View {
    let title: String
    let meta: String
    var imageData: Data?
    var isFavorite = false

    var body: some View {
        VStack(spacing: 10) {
            RecipePlate(title: title, imageData: imageData, size: 112)
            Text(title)
                .font(.recipeName)
                .multilineTextAlignment(.center)
                .lineLimit(3)
                .foregroundStyle(Color.ink)
            if !meta.isEmpty {
                Text(meta.uppercased())
                    .font(.caption.weight(.semibold))
                    .tracking(1)
                    .foregroundStyle(Color.softInk)
            }
        }
        .frame(maxWidth: .infinity, minHeight: 220, alignment: .top)
        .padding(.vertical, 16)
        .padding(.horizontal, 10)
        .background(Color.card, in: RoundedRectangle(cornerRadius: 22))
        .overlay(RoundedRectangle(cornerRadius: 22).strokeBorder(Color.hairline, lineWidth: 1))
        .overlay(RoundedRectangle(cornerRadius: 17).strokeBorder(Color.plumTintDeep, lineWidth: 1).padding(5))
        .overlay(alignment: .topTrailing) {
            if isFavorite {
                Image(systemName: "star.fill")
                    .foregroundStyle(Color.mustard)
                    .padding(14)
            }
        }
        .accessibilityElement(children: .combine)
    }
}

/// A sideways row of the sample neighbors' recipes.
struct NeighborShelf: View {
    let recipes: [RecipeData]
    var meta: (RecipeData) -> String = { $0.totalTime }

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 12) {
                ForEach(recipes, id: \.self) { data in
                    NavigationLink {
                        SharedRecipeView(data: data)
                    } label: {
                        RecipeCard(title: data.title, meta: meta(data))
                            .frame(width: 168)
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }
}

/// A recipe that isn't in your library yet (a neighbor's, or one in a post). If you've
/// already saved it, your copy opens instead.
struct SharedRecipeView: View {
    let data: RecipeData
    @Query private var library: [Recipe]
    @State private var preview: Recipe

    init(data: RecipeData) {
        self.data = data
        _preview = State(initialValue: Recipe(data))
    }

    var body: some View {
        if let saved = library.first(where: { (data.sampleID != nil && $0.sampleID == data.sampleID) || ($0.title == data.title && $0.author == data.author) }) {
            RecipeDetailView(recipe: saved)
        } else {
            RecipeDetailView(recipe: preview)
        }
    }
}

// MARK: - Recipe page

struct RecipeDetailView: View {
    @Bindable var recipe: Recipe
    @Environment(\.modelContext) private var modelContext
    @Environment(AppState.self) private var appState
    @Environment(\.dismiss) private var dismiss
    @Query(sort: \RecipeCollection.createdAt) private var savedCollections: [RecipeCollection]
    @Query private var library: [Recipe]

    @State private var factor: Double = 1
    @State private var checked = Set<Int>()
    @State private var doneSteps = Set<Int>()
    @State private var isEditing = false
    @State private var isCooking = false
    @State private var showsMadeIt = false
    @State private var showsPost = false
    @State private var showsCollections = false
    @State private var confirmsDelete = false
    @State private var sentToCookbook = false

    private static let factors: [Double] = [0.5, 1, 1.5, 2, 3, 4]

    /// Recipes you haven't saved have no model context.
    private var isSaved: Bool { recipe.modelContext != nil }

    private var flags: [RecipeText.DietFlag] {
        RecipeText.dietaryFlags(ingredients: recipe.allIngredients, dietary: appState.profile.dietary, other: appState.profile.dietaryOther)
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 20) {
                header
                stats
                if isSaved { collectionRow }
                if !flags.isEmpty { dietaryBanner }
                if !recipe.summary.isEmpty {
                    Text(recipe.summary)
                        .font(.body)
                        .foregroundStyle(Color.softInk)
                        .multilineTextAlignment(.center)
                }
                ingredients
                steps
                if !recipe.tips.isEmpty { tips }
                if isSaved { myNotes }
                sourceBox
            }
            .padding()
            .padding(.bottom, 12)
        }
        .cozyScreen()
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { toolbar }
        .safeAreaInset(edge: .bottom) { bottomBar }
        .fullScreenCover(isPresented: $isCooking) {
            CookModeView(recipe: recipe, factor: factor) {
                isCooking = false
                if isSaved { showsMadeIt = true }
            }
        }
        .sheet(isPresented: $isEditing) {
            NavigationStack { RecipeEditorView(mode: .edit(recipe)) }
        }
        .sheet(isPresented: $showsMadeIt) {
            NavigationStack { MadeItView(recipe: recipe) }
        }
        .sheet(isPresented: $showsPost) {
            NavigationStack { NewPostView(attached: recipe) }
        }
        .sheet(isPresented: $showsCollections) {
            NavigationStack { CollectionPicker(recipe: recipe) }
                .presentationDetents([.medium, .large])
        }
        .confirmationDialog("Delete \(recipe.title)?", isPresented: $confirmsDelete, titleVisibility: .visible) {
            Button("Delete recipe", role: .destructive) {
                appState.removeFromCookbook(recipe.id)
                modelContext.delete(recipe)
                dismiss()
            }
        } message: {
            Text("It's removed from your library and your cookbook. Posts that shared it keep their copy.")
        }
        .sensoryFeedback(.success, trigger: sentToCookbook)
    }

    // MARK: Header

    private var header: some View {
        VStack(spacing: 14) {
            RecipePlate(title: recipe.title, imageData: recipe.imageData, size: 190)
            FlowLayout(spacing: 8) {
                if recipe.source == .community || recipe.sampleID != nil {
                    Pill(text: "From the community", systemImage: "person.2", tint: .plumTint, foreground: .plumText)
                }
                ForEach(recipe.tags.prefix(3), id: \.self) { Pill(text: $0) }
            }
            Text(recipe.title)
                .font(.system(.largeTitle, design: .serif, weight: .bold))
                .multilineTextAlignment(.center)
            if !recipe.author.isEmpty {
                HStack(spacing: 8) {
                    Avatar(name: recipe.author, color: .softInk, size: 30)
                    Text(recipe.author).font(.headline)
                }
            }
        }
    }

    private var stats: some View {
        HStack(spacing: 10) {
            statBox("Total", recipe.displayTime.isEmpty ? "–" : recipe.displayTime)
            statBox("Serves", RecipeText.servings(in: RecipeText.scaleYield(recipe.yield, factor: factor)).map(String.init) ?? RecipeText.scaleYield(recipe.yield, factor: factor))
            statBox("Level", recipe.level.isEmpty ? "–" : recipe.level)
        }
    }

    private func statBox(_ label: String, _ value: String) -> some View {
        VStack(spacing: 4) {
            CozyLabel(label)
            Text(value)
                .font(.title3)
                .lineLimit(2)
                .minimumScaleFactor(0.7)
                .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .cozyCard(padding: 12, radius: 20)
        .accessibilityElement(children: .combine)
    }

    private var collectionRow: some View {
        Button { showsCollections = true } label: {
            HStack(spacing: 14) {
                Image(systemName: "list.bullet")
                    .frame(width: 44, height: 44)
                    .background(Color.sand, in: Circle())
                VStack(alignment: .leading, spacing: 2) {
                    Text("Collection").font(.headline)
                    Text(recipe.collection ?? "None yet: tap to sort it")
                        .font(.subheadline)
                        .foregroundStyle(Color.softInk)
                }
                Spacer()
                Image(systemName: "chevron.right").foregroundStyle(Color.softInk)
            }
            .cozyCard(padding: 14)
        }
        .buttonStyle(.plain)
    }

    private var dietaryBanner: some View {
        Text("\(Text("Heads up:").bold()) \(flags.map(\.description).joined(separator: " · ")). This is based on ingredient names, so check labels too.")
            .font(.subheadline)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(14)
            .background(Color.mustardTintDeep, in: RoundedRectangle(cornerRadius: 16))
    }

    // MARK: Ingredients

    private var ingredients: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text("Ingredients").font(.sectionTitle)
                Spacer()
                servingsStepper
            }
            ForEach(Array(recipe.ingredientGroups.enumerated()), id: \.offset) { groupIndex, group in
                // Rows are numbered across groups so each one keeps its own tick.
                let start = recipe.ingredientGroups.prefix(groupIndex).map(\.items.count).reduce(0, +)
                if !group.name.isEmpty {
                    CozyLabel(group.name).padding(.top, 4)
                }
                ForEach(Array(group.items.enumerated()), id: \.offset) { offset, item in
                    ingredientRow(item, id: start + offset)
                }
            }
            if recipe.ingredientGroups.isEmpty { EmptyNote("No ingredients yet.") }
        }
    }

    private var servingsStepper: some View {
        let position = Self.factors.firstIndex(of: factor) ?? 1
        return HStack(spacing: 8) {
            Button("Fewer servings", systemImage: "minus") { factor = Self.factors[max(0, position - 1)] }
                .disabled(position == 0)
                .frame(width: 34, height: 34)
                .background(Color.sand, in: Circle())
            Text(RecipeText.scaleYield(recipe.yield, factor: factor))
                .font(.subheadline)
                .lineLimit(1)
                .contentTransition(.numericText())
            Button("More servings", systemImage: "plus") { factor = Self.factors[min(Self.factors.count - 1, position + 1)] }
                .disabled(position == Self.factors.count - 1)
                .foregroundStyle(.white)
                .frame(width: 34, height: 34)
                .background(Color.plum, in: Circle())
        }
        .labelStyle(.iconOnly)
        .buttonStyle(.plain)
        .padding(4)
        .background(Color.card, in: Capsule())
        .overlay(Capsule().strokeBorder(Color.divider))
        .animation(.default, value: factor)
        .accessibilityElement(children: .contain)
    }

    private func ingredientRow(_ item: String, id: Int) -> some View {
        let scaled = RecipeText.scaleIngredient(item, factor: factor)
        let split = RecipeText.splitIngredient(scaled.qty + scaled.rest)
        let isChecked = checked.contains(id)
        return Button {
            if isChecked { checked.remove(id) } else { checked.insert(id) }
        } label: {
            HStack(alignment: .firstTextBaseline, spacing: 12) {
                Image(systemName: isChecked ? "checkmark.circle.fill" : "circle")
                    .foregroundStyle(isChecked ? Color.herb : Color.softInk)
                    .font(.title3)
                Text(split.amount)
                    .font(.body.weight(.semibold))
                    .frame(width: 92, alignment: .leading)
                Text(split.name)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            .strikethrough(isChecked, color: .softInk)
            .foregroundStyle(isChecked ? Color.softInk : Color.ink)
            .padding(.vertical, 8)
            .overlay(alignment: .bottom) { Divider().overlay(Color.divider) }
        }
        .buttonStyle(.plain)
        .accessibilityLabel(item)
        .accessibilityAddTraits(isChecked ? .isSelected : [])
    }

    // MARK: Steps

    private var steps: some View {
        let allSteps = recipe.allSteps
        let texts = RecipeText.steps(allSteps, ingredients: recipe.allIngredients, factor: factor)
        let next = allSteps.indices.first { !doneSteps.contains($0) }
        return VStack(alignment: .leading, spacing: 12) {
            Text("Steps").font(.sectionTitle)
            ForEach(Array(recipe.stepGroups.enumerated()), id: \.offset) { groupIndex, group in
                let start = recipe.stepGroups.prefix(groupIndex).map(\.steps.count).reduce(0, +)
                if !group.name.isEmpty { CozyLabel(group.name).padding(.top, 4) }
                ForEach(group.steps.indices, id: \.self) { offset in
                    let i = start + offset
                    if i < texts.count { stepRow(texts[i], index: i, isNext: i == next) }
                }
            }
            if allSteps.isEmpty { EmptyNote("No steps yet.") }
        }
    }

    private func stepRow(_ text: AttributedString, index: Int, isNext: Bool) -> some View {
        let isDone = doneSteps.contains(index)
        return Button {
            if isDone { doneSteps.remove(index) } else { doneSteps.insert(index) }
        } label: {
            HStack(alignment: .top, spacing: 12) {
                ZStack {
                    Circle().fill(isDone ? Color.herb : isNext ? Color.plum : Color.sand)
                    if isDone {
                        Image(systemName: "checkmark").foregroundStyle(Color.onHerb).font(.footnote.bold())
                    } else {
                        Text("\(index + 1)").font(.subheadline.bold()).foregroundStyle(isNext ? .white : Color.ink)
                    }
                }
                .frame(width: 30, height: 30)
                Text(text)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .foregroundStyle(isDone ? Color.softInk : Color.ink)
            }
            .padding(12)
            .background(isNext ? Color.plumTint : .clear, in: RoundedRectangle(cornerRadius: 16))
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Step \(index + 1): \(String(text.characters))")
        .accessibilityHint(isDone ? "Marked done" : "Double-tap to mark done")
    }

    private var tips: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Notes").font(.sectionTitle)
            ForEach(recipe.tips, id: \.self) { tip in
                Label(tip, systemImage: "lightbulb").font(.callout)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .background(Color.mustardTint, in: RoundedRectangle(cornerRadius: 16))
    }

    private var myNotes: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("Your notes").font(.sectionTitle)
                Spacer()
                StarRating(rating: $recipe.rating)
            }
            TextField("Only you see these. \"Less salt next time.\"", text: $recipe.myNotes, axis: .vertical)
                .lineLimit(2...6)
                .padding(12)
                .background(Color.card, in: RoundedRectangle(cornerRadius: 14))
                .overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(Color.fieldOutline))
            Text(recipe.cookedDates.isEmpty ? "You haven't made this yet." : "You've made this \(recipe.cookedDates.count) time\(recipe.cookedDates.count == 1 ? "" : "s"), last on \(recipe.cookedDates.last?.formatted(date: .abbreviated, time: .omitted) ?? "").")
                .font(.footnote)
                .foregroundStyle(Color.softInk)
        }
    }

    @ViewBuilder
    private var sourceBox: some View {
        if let url = recipe.sourceURL.flatMap(URL.init(string:)) {
            Link(destination: url) {
                Label("From \(recipe.sourceName ?? url.host ?? "the web")", systemImage: "link")
                    .font(.footnote)
                    .foregroundStyle(Color.plumText)
            }
        } else {
            Text(recipe.source.title)
                .font(.footnote)
                .foregroundStyle(Color.softInk)
        }
    }

    // MARK: Bars

    @ToolbarContentBuilder
    private var toolbar: some ToolbarContent {
        ToolbarItemGroup(placement: .topBarTrailing) {
            if isSaved {
                Button("Edit", systemImage: "pencil") { isEditing = true }
                ShareLink(item: recipe.plainText, subject: Text(recipe.title)) {
                    Label("Share", systemImage: "square.and.arrow.up")
                }
                Menu("More", systemImage: "ellipsis") {
                    Button(recipe.isFavorite ? "Remove from favorites" : "Add to favorites", systemImage: recipe.isFavorite ? "star.slash" : "star") {
                        recipe.isFavorite.toggle()
                    }
                    Button("Post to the community", systemImage: "person.2") { showsPost = true }
                    Button("I made this", systemImage: "checkmark.seal") { showsMadeIt = true }
                    Button("Delete recipe", systemImage: "trash", role: .destructive) { confirmsDelete = true }
                }
            } else {
                ShareLink(item: recipe.plainText, subject: Text(recipe.title)) {
                    Label("Share", systemImage: "square.and.arrow.up")
                }
                Button("Save to my recipes", systemImage: "bookmark") { save() }
            }
        }
    }

    private var bottomBar: some View {
        HStack(spacing: 12) {
            if isSaved {
                Button {
                    appState.sendToCookbook(recipe)
                    sentToCookbook.toggle()
                } label: {
                    // The short label keeps it on one line on narrow phones and large text sizes.
                    ViewThatFits {
                        Label(appState.isOnCookbook(recipe) ? "On Cookbook" : "Send to Cookbook", systemImage: "book.pages")
                        Label("Cookbook", systemImage: "book.pages")
                    }
                    .lineLimit(1)
                }
                .buttonStyle(.cozyOutline)
            } else {
                Button("Save", systemImage: "bookmark") { save() }
                    .buttonStyle(.cozyOutline)
            }
            Button("Start cooking", systemImage: "play.fill") { isCooking = true }
                .buttonStyle(.cozyPrimary)
                .disabled(recipe.allSteps.isEmpty)
        }
        .padding(.horizontal)
        .padding(.vertical, 10)
        .background {
            Color.card
                .shadow(color: .black.opacity(0.08), radius: 8, y: -2)
                .ignoresSafeArea()
        }
    }

    /// Copies a neighbor's or a post's recipe into your library.
    private func save() {
        guard !isSaved else { return }
        if library.contains(where: { $0.sampleID != nil && $0.sampleID == recipe.sampleID }) { return }
        modelContext.insert(recipe)
    }
}

/// One to five stars; tapping the current rating clears it.
struct StarRating: View {
    @Binding var rating: Int
    var size: Font = .title3

    var body: some View {
        HStack(spacing: 4) {
            ForEach(1...5, id: \.self) { star in
                Button {
                    rating = rating == star ? 0 : star
                } label: {
                    Image(systemName: star <= rating ? "star.fill" : "star")
                        .foregroundStyle(star <= rating ? Color.mustard : Color.softInk)
                        .font(size)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("\(star) star\(star == 1 ? "" : "s")")
            }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Your rating")
        .accessibilityValue(rating == 0 ? "Not rated" : "\(rating) of 5")
    }
}

/// Wraps its children onto new lines, centered, like the tag pills.
struct FlowLayout: Layout {
    var spacing: CGFloat = 8

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let rows = rows(for: subviews, width: proposal.width ?? .infinity)
        let height = rows.map(\.height).reduce(0, +) + spacing * CGFloat(max(0, rows.count - 1))
        let width = rows.map(\.width).max() ?? 0
        return CGSize(width: proposal.width ?? width, height: height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var y = bounds.minY
        for row in rows(for: subviews, width: bounds.width) {
            var x = bounds.minX + (bounds.width - row.width) / 2
            for index in row.indices {
                let size = subviews[index].sizeThatFits(.unspecified)
                subviews[index].place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(size))
                x += size.width + spacing
            }
            y += row.height + spacing
        }
    }

    private struct Row {
        var indices: [Int] = []
        var width: CGFloat = 0
        var height: CGFloat = 0
    }

    private func rows(for subviews: Subviews, width: CGFloat) -> [Row] {
        var rows: [Row] = []
        var current = Row()
        for index in subviews.indices {
            let size = subviews[index].sizeThatFits(.unspecified)
            let added = current.indices.isEmpty ? size.width : current.width + spacing + size.width
            if added > width, !current.indices.isEmpty {
                rows.append(current)
                current = Row()
            }
            current.width = current.indices.isEmpty ? size.width : current.width + spacing + size.width
            current.height = max(current.height, size.height)
            current.indices.append(index)
        }
        if !current.indices.isEmpty { rows.append(current) }
        return rows
    }
}

// MARK: - Collections

struct CollectionPicker: View {
    @Bindable var recipe: Recipe
    @Environment(\.modelContext) private var modelContext
    @Environment(\.dismiss) private var dismiss
    @Query(sort: \RecipeCollection.createdAt) private var savedCollections: [RecipeCollection]
    @Query private var recipes: [Recipe]
    @State private var newName = ""

    private var collections: [String] {
        var names = savedCollections.map(\.name)
        for name in recipes.compactMap(\.collection) where !names.contains(name) { names.append(name) }
        return names
    }

    var body: some View {
        List {
            Section {
                ForEach(collections, id: \.self) { name in
                    Button {
                        recipe.collection = recipe.collection == name ? nil : name
                        dismiss()
                    } label: {
                        HStack {
                            Text(name)
                            Spacer()
                            if recipe.collection == name { Image(systemName: "checkmark").foregroundStyle(Color.plumText) }
                        }
                    }
                }
                if collections.isEmpty {
                    Text("No collections yet. Make your first one below.").foregroundStyle(Color.softInk)
                }
            }
            Section("New collection") {
                HStack {
                    TextField("Weeknight dinners", text: $newName)
                    Button("Add") {
                        let name = newName.trimmingCharacters(in: .whitespaces)
                        guard !name.isEmpty else { return }
                        if !collections.contains(name) { modelContext.insert(RecipeCollection(name: name)) }
                        recipe.collection = name
                        dismiss()
                    }
                    .disabled(newName.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
        }
        .listRowBackground(Color.card)
        .cozyScreen()
        .navigationTitle("Collection")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Done") { dismiss() } }
        }
    }
}

// MARK: - Editing and reviewing

/// Every import opens here so you can fix anything before saving; also used to edit.
struct RecipeEditorView: View {
    enum Mode {
        case review(RecipeData, imageData: Data?)
        case edit(Recipe)
    }

    let mode: Mode
    var onSaved: ((Recipe) -> Void)?

    @Environment(\.modelContext) private var modelContext
    @Environment(\.dismiss) private var dismiss
    @State private var title = ""
    @State private var summary = ""
    @State private var author = ""
    @State private var yield = ""
    @State private var totalTime = ""
    @State private var level = ""
    @State private var ingredientsText = ""
    @State private var stepsText = ""
    @State private var tagsText = ""
    @State private var loaded = false

    var body: some View {
        Form {
            Section("Name") {
                TextField("Grandma's lasagna", text: $title)
                    .font(.recipeName)
                TextField("What makes it good (optional)", text: $summary, axis: .vertical)
                TextField("Whose recipe is it? (optional)", text: $author)
            }
            Section("Details") {
                LabeledContent("Makes") { TextField("4 servings", text: $yield).multilineTextAlignment(.trailing) }
                LabeledContent("Total time") { TextField("45 min", text: $totalTime).multilineTextAlignment(.trailing) }
                Picker("Level", selection: $level) {
                    Text("Not set").tag("")
                    ForEach(["Easy", "Medium", "Project"], id: \.self) { Text($0).tag($0) }
                }
            }
            Section {
                TextField("2 cups flour\n1 tsp salt", text: $ingredientsText, axis: .vertical)
                    .lineLimit(6...30)
            } header: {
                Text("Ingredients")
            } footer: {
                Text("One per line. A line ending in a colon (\"For the sauce:\") starts a group.")
            }
            Section {
                TextField("Heat the oven to 400°F.\nMix everything together.", text: $stepsText, axis: .vertical)
                    .lineLimit(6...30)
            } header: {
                Text("Steps")
            } footer: {
                Text("One per line, in order. Times like \"10 minutes\" get a timer in cook mode.")
            }
            Section("Tags") {
                TextField("Italian, dinner", text: $tagsText)
            }
        }
        .listRowBackground(Color.card)
        .cozyScreen()
        .navigationTitle(isReview ? "Check it over" : "Edit recipe")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) {
                Button(isReview ? "Save" : "Done") { save() }
                    .disabled(title.trimmingCharacters(in: .whitespaces).isEmpty)
            }
        }
        .onAppear(perform: load)
    }

    private var isReview: Bool {
        if case .review = mode { return true }
        return false
    }

    private func load() {
        guard !loaded else { return }
        loaded = true
        let data: RecipeData = switch mode {
        case .review(let data, _): data
        case .edit(let recipe): recipe.data
        }
        title = data.title == "Untitled recipe" ? "" : data.title
        summary = data.summary
        author = data.author
        yield = data.yield
        totalTime = data.totalTime
        level = data.level
        ingredientsText = data.ingredientGroups.flatMap { ($0.name.isEmpty ? [] : ["\($0.name):"]) + $0.items }.joined(separator: "\n")
        stepsText = data.stepGroups.flatMap { ($0.name.isEmpty ? [] : ["\($0.name):"]) + $0.steps }.joined(separator: "\n")
        tagsText = data.tags.joined(separator: ", ")
    }

    /// Lines into groups: a short line ending in ":" names the group below it.
    private func groups(_ text: String) -> [(name: String, items: [String])] {
        var result: [(name: String, items: [String])] = []
        for raw in text.components(separatedBy: .newlines) {
            let line = raw.trimmingCharacters(in: .whitespaces)
            guard !line.isEmpty else { continue }
            if line.hasSuffix(":"), line.count <= 40 {
                result.append((String(line.dropLast()), []))
            } else if result.isEmpty {
                result.append(("", [line]))
            } else {
                result[result.count - 1].items.append(line)
            }
        }
        return result.filter { !$0.items.isEmpty }
    }

    private func save() {
        let ingredientGroups = groups(ingredientsText).map { IngredientGroup(name: $0.name, items: $0.items) }
        let stepGroups = groups(stepsText).map { StepGroup(name: $0.name, steps: $0.items) }
        let tags = tagsText.split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
        let recipe: Recipe
        switch mode {
        case .review(let data, let imageData):
            recipe = Recipe(data, imageData: imageData)
            modelContext.insert(recipe)
        case .edit(let existing):
            recipe = existing
        }
        recipe.title = title.trimmingCharacters(in: .whitespaces)
        recipe.summary = summary
        recipe.author = author
        recipe.yield = yield
        recipe.totalTime = totalTime
        recipe.level = level
        recipe.ingredientGroups = ingredientGroups
        recipe.stepGroups = stepGroups
        recipe.tags = tags
        onSaved?(recipe)
        dismiss()
    }
}

// MARK: - I made this

struct MadeItView: View {
    @Bindable var recipe: Recipe
    @Environment(\.modelContext) private var modelContext
    @Environment(AppState.self) private var appState
    @Environment(\.dismiss) private var dismiss
    @Query(filter: #Predicate<CookingGroup> { $0.isJoined }, sort: \CookingGroup.name) private var groups: [CookingGroup]
    @State private var rating = 0
    @State private var shares = false
    @State private var caption = ""
    @State private var groupKey = ""

    var body: some View {
        Form {
            Section {
                VStack(spacing: 12) {
                    RecipePlate(title: recipe.title, imageData: recipe.imageData, size: 96)
                    Text("How did it go?").font(.sectionTitle)
                    StarRating(rating: $rating, size: .largeTitle)
                    Text(recipe.cookedDates.isEmpty ? "First time making this one." : "You've made this \(recipe.cookedDates.count) time\(recipe.cookedDates.count == 1 ? "" : "s") before.")
                        .font(.footnote)
                        .foregroundStyle(Color.softInk)
                }
                .frame(maxWidth: .infinity)
            }
            Section {
                Toggle("Tell a group about it", isOn: $shares)
                if shares {
                    Picker("Group", selection: $groupKey) {
                        ForEach(groups) { Text($0.name).tag($0.key) }
                    }
                    TextField("How it went, what you'd change", text: $caption, axis: .vertical)
                        .lineLimit(3...6)
                }
            }
        }
        .listRowBackground(Color.card)
        .cozyScreen()
        .navigationTitle("I made this")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Not now") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) { Button("Log it") { log() } }
        }
        .onAppear {
            rating = recipe.rating
            groupKey = groups.first?.key ?? ""
        }
    }

    private func log() {
        recipe.cookedDates.append(.now)
        if rating > 0 { recipe.rating = rating }
        if shares, !groupKey.isEmpty {
            let text = caption.trimmingCharacters(in: .whitespacesAndNewlines)
            modelContext.insert(Post(authorName: appState.displayName, isMine: true, groupKey: groupKey, kind: .made,
                                     caption: text.isEmpty ? "Made \(recipe.title) tonight." : text,
                                     recipe: recipe.data, rating: rating))
        }
        dismiss()
    }
}
