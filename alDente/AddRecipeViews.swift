import PhotosUI
import SwiftData
import SwiftUI

/// What the + button offers: share a post, host a dinner, start a group, or add a recipe.
struct AddMenuView: View {
    @Environment(\.dismiss) private var dismiss
    @State private var path: [AddRoute] = []

    enum AddRoute: Hashable {
        case recipe, post, dinner, group
    }

    var body: some View {
        NavigationStack(path: $path) {
            List {
                Section {
                    row("Add a recipe", "From a link, a photo, pasted text, or your memory", "book.closed", .recipe)
                    row("New post", "Share a dish or any kitchen thought", "square.and.pencil", .post)
                    row("Host a dinner party", "Pick a date, invite friends, sort who brings what", "fork.knife", .dinner)
                    row("New group", "Start a group for your table or your block", "person.3", .group)
                }
            }
            .listRowBackground(Color.card)
            .cozyScreen()
            .navigationTitle("Add")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } }
            }
            .navigationDestination(for: AddRoute.self) { route in
                switch route {
                case .recipe: AddRecipeView(finish: { dismiss() })
                case .post: NewPostView(onDone: { dismiss() })
                case .dinner: HostDinnerView(onDone: { dismiss() })
                case .group: NewGroupView(onDone: { dismiss() })
                }
            }
        }
    }

    private func row(_ title: String, _ detail: String, _ symbol: String, _ route: AddRoute) -> some View {
        NavigationLink(value: route) {
            HStack(spacing: 14) {
                Image(systemName: symbol)
                    .font(.title3)
                    .foregroundStyle(Color.plumText)
                    .frame(width: 44, height: 44)
                    .background(Color.plumTint, in: Circle())
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).font(.headline)
                    Text(detail).font(.subheadline).foregroundStyle(Color.softInk)
                }
            }
            .padding(.vertical, 4)
        }
    }
}

// MARK: - Add a recipe

/// The ways in: each one ends on the review screen so you can fix anything before saving.
struct AddRecipeView: View {
    let finish: () -> Void

    var body: some View {
        List {
            Section {
                option("Paste a link", "Recipe websites and blogs. Most are read directly.", "link") { LinkImportView(finish: finish) }
                option("Scan a recipe", "Photos of a cookbook page, recipe card or screenshot.", "doc.text.viewfinder") { ScanImportView(finish: finish) }
                option("Paste text", "From an email, a text, a note or a video's caption.", "doc.on.clipboard") { PasteTextView(finish: finish) }
                option("Type it in", "A recipe you know by heart.", "keyboard") {
                    RecipeEditorView(mode: .review(RecipeData(title: "", source: .typed), imageData: nil)) { _ in finish() }
                }
            } footer: {
                Text("Every recipe opens on a review screen first, so you can fix anything before it's saved.")
            }
            Section {
                option("Generate a recipe", "Pick a cuisine and what to use up, and Apple Intelligence writes one.", "sparkles") {
                    GenerateRecipeView(finish: finish)
                }
            }
        }
        .listRowBackground(Color.card)
        .cozyScreen()
        .navigationTitle("Add a recipe")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func option<Destination: View>(_ title: String, _ detail: String, _ symbol: String, @ViewBuilder destination: @escaping () -> Destination) -> some View {
        NavigationLink(destination: destination) {
            HStack(spacing: 14) {
                Image(systemName: symbol)
                    .foregroundStyle(Color.plumText)
                    .frame(width: 40, height: 40)
                    .background(Color.sand, in: Circle())
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).font(.headline)
                    Text(detail).font(.subheadline).foregroundStyle(Color.softInk)
                }
            }
            .padding(.vertical, 4)
        }
    }
}

/// Paste a link; JSON-LD recipe cards are read directly, other pages go to sorting.
struct LinkImportView: View {
    let finish: () -> Void
    @State private var link = ""
    @State private var isLoading = false
    @State private var errorMessage: String?
    @State private var review: (RecipeData, Data?)?
    @State private var sorting: (text: String, title: String)?

    var body: some View {
        Form {
            Section {
                TextField("https://", text: $link)
                    .keyboardType(.URL)
                    .textContentType(.URL)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .onSubmit(load)
                if let pasted = UIPasteboard.general.hasURLs ? "Paste from clipboard" : nil {
                    Button(pasted, systemImage: "doc.on.clipboard") {
                        link = UIPasteboard.general.url?.absoluteString ?? UIPasteboard.general.string ?? ""
                    }
                }
            } footer: {
                Text("Works with most recipe sites. For Instagram, TikTok or YouTube, you'll sort the caption's lines into ingredients and steps.")
            }
            if let errorMessage {
                Section { Text(errorMessage).foregroundStyle(Color.mustardText) }
            }
            Section {
                Button(action: load) {
                    if isLoading { ProgressView().frame(maxWidth: .infinity) } else { Text("Get the recipe").frame(maxWidth: .infinity) }
                }
                .buttonStyle(.cozyPrimary)
                .listRowBackground(Color.clear)
                .disabled(link.isEmpty || isLoading)
            }
        }
        .listRowBackground(Color.card)
        .cozyScreen()
        .navigationTitle("Paste a link")
        .navigationBarTitleDisplayMode(.inline)
        .navigationDestination(isPresented: Binding(get: { review != nil }, set: { if !$0 { review = nil } })) {
            if let review {
                RecipeEditorView(mode: .review(review.0, imageData: review.1)) { _ in finish() }
            }
        }
        .navigationDestination(isPresented: Binding(get: { sorting != nil }, set: { if !$0 { sorting = nil } })) {
            if let sorting {
                SortLinesView(text: sorting.text, suggestedTitle: sorting.title, source: .web, finish: finish)
            }
        }
    }

    private func load() {
        guard !link.isEmpty else { return }
        isLoading = true
        errorMessage = nil
        Task {
            defer { isLoading = false }
            do {
                let result = try await RecipeImporter.importLink(link)
                review = (result.recipe, result.imageData)
            } catch ImportError.needsSorting(let text, let title) {
                sorting = (text, title)
            } catch {
                errorMessage = error.localizedDescription
            }
        }
    }
}

/// Paste any recipe text, then sort the lines.
struct PasteTextView: View {
    let finish: () -> Void
    @State private var text = ""
    @State private var isSorting = false

    var body: some View {
        Form {
            Section {
                TextField("Paste the whole recipe here. Anything after \"Method\" or \"Directions\" goes to the steps.", text: $text, axis: .vertical)
                    .lineLimit(10...40)
            }
            Section {
                Button("Sort the lines") { isSorting = true }
                    .buttonStyle(.cozyPrimary)
                    .listRowBackground(Color.clear)
                    .disabled(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
        }
        .listRowBackground(Color.card)
        .cozyScreen()
        .navigationTitle("Paste text")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Button("Paste", systemImage: "doc.on.clipboard") { text = UIPasteboard.general.string ?? text }
            }
        }
        .navigationDestination(isPresented: $isSorting) {
            SortLinesView(text: text, suggestedTitle: "", source: .text, finish: finish)
        }
    }
}

/// Photograph a cookbook page or recipe card; the text is read on this iPhone.
struct ScanImportView: View {
    let finish: () -> Void
    @State private var selection: [PhotosPickerItem] = []
    @State private var isReading = false
    @State private var text: String?
    @State private var firstPhoto: Data?
    @State private var errorMessage: String?

    var body: some View {
        Form {
            Section {
                PhotosPicker(selection: $selection, maxSelectionCount: 4, matching: .images) {
                    Label(selection.isEmpty ? "Choose photos" : "\(selection.count) photo\(selection.count == 1 ? "" : "s") chosen", systemImage: "photo.on.rectangle")
                }
            } footer: {
                Text("Choose the ingredients first, then the steps. Printed pages work best; handwriting often needs fixing.")
            }
            if let errorMessage {
                Section { Text(errorMessage).foregroundStyle(Color.mustardText) }
            }
            Section {
                Button(action: read) {
                    if isReading { ProgressView().frame(maxWidth: .infinity) } else { Text("Read the text").frame(maxWidth: .infinity) }
                }
                .buttonStyle(.cozyPrimary)
                .listRowBackground(Color.clear)
                .disabled(selection.isEmpty || isReading)
            }
        }
        .listRowBackground(Color.card)
        .cozyScreen()
        .navigationTitle("Scan a recipe")
        .navigationBarTitleDisplayMode(.inline)
        .navigationDestination(isPresented: Binding(get: { text != nil }, set: { if !$0 { text = nil } })) {
            if let text {
                SortLinesView(text: text, suggestedTitle: "", source: .photo, imageData: nil, finish: finish)
            }
        }
    }

    private func read() {
        isReading = true
        errorMessage = nil
        Task {
            defer { isReading = false }
            do {
                var pages: [String] = []
                for item in selection {
                    guard let data = try await item.loadTransferable(type: Data.self) else { continue }
                    pages.append(try await RecipeImporter.readText(in: data))
                }
                guard !pages.isEmpty else { throw ImportError.noText }
                text = pages.joined(separator: "\n")
            } catch {
                errorMessage = error.localizedDescription
            }
        }
    }
}

/// Each line is pre-marked Ingredient, Step or Skip; one tap changes any of them.
struct SortLinesView: View {
    let source: SourceType
    var imageData: Data?
    let finish: () -> Void
    private let rawText: String

    @State private var lines: [RecipeText.SortedLine]
    @State private var title: String
    @State private var review: RecipeData?
    @State private var isReadingWithAI = false
    @State private var errorMessage: String?

    init(text: String, suggestedTitle: String, source: SourceType, imageData: Data? = nil, finish: @escaping () -> Void) {
        rawText = text
        self.source = source
        self.imageData = imageData
        self.finish = finish
        let sorted = RecipeText.sortLines(text)
        _lines = State(initialValue: sorted)
        _title = State(initialValue: suggestedTitle.isEmpty ? RecipeText.guessTitle(sorted) : suggestedTitle)
    }

    var body: some View {
        List {
            Section("Name") {
                TextField("What's it called?", text: $title).font(.recipeName)
            }
            Section {
                ForEach($lines) { $line in
                    VStack(alignment: .leading, spacing: 8) {
                        Text(line.text)
                            .foregroundStyle(line.kind == .skip ? Color.softInk : Color.ink)
                            .strikethrough(line.kind == .skip, color: .softInk)
                        Picker("Kind", selection: $line.kind) {
                            ForEach(RecipeText.LineKind.allCases) { Text($0.title).tag($0) }
                        }
                        .pickerStyle(.segmented)
                    }
                    .padding(.vertical, 4)
                }
            } header: {
                Text("Sort the lines")
            } footer: {
                Text("\(lines.filter { $0.kind == .ingredient }.count) ingredients · \(lines.filter { $0.kind == .step }.count) steps")
            }
            if RecipeImporter.aiAvailable {
                Section {
                    Button(action: readWithAI) {
                        if isReadingWithAI { ProgressView() } else { Label("Or let Apple Intelligence read the whole thing", systemImage: "sparkles") }
                    }
                    .disabled(isReadingWithAI)
                    if let errorMessage { Text(errorMessage).foregroundStyle(Color.mustardText) }
                }
            }
        }
        .listRowBackground(Color.card)
        .cozyScreen()
        .navigationTitle("Sort the lines")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .confirmationAction) {
                Button("Review") { review = RecipeText.recipe(from: lines, title: title, source: source, rawText: rawText) }
            }
        }
        .navigationDestination(isPresented: Binding(get: { review != nil }, set: { if !$0 { review = nil } })) {
            if let review {
                RecipeEditorView(mode: .review(review, imageData: imageData)) { _ in finish() }
            }
        }
    }

    private func readWithAI() {
        isReadingWithAI = true
        errorMessage = nil
        Task {
            defer { isReadingWithAI = false }
            do {
                var recipe = try await RecipeImporter.readWithAI(rawText)
                recipe.source = source
                review = recipe
            } catch {
                errorMessage = error.localizedDescription
            }
        }
    }
}

// MARK: - Generate

/// "Random recipe": Apple Intelligence writes an original recipe from what you pick.
struct GenerateRecipeView: View {
    var finish: (() -> Void)?

    @Environment(\.dismiss) private var dismiss
    @Environment(AppState.self) private var appState
    @State private var cuisine = ""
    @State private var diet = ""
    @State private var maxMinutes: Int?
    @State private var useUp = ""
    @State private var isGenerating = false
    @State private var errorMessage: String?
    @State private var review: RecipeData?

    private static let cuisines = ["Italian", "Mexican", "Indian", "Japanese", "Thai", "Korean", "Middle Eastern", "French", "American"]
    private static let times: [(String, Int?)] = [("Any time", nil), ("20 min", 20), ("30 min", 30), ("1 hour", 60)]

    var body: some View {
        Form {
            if !RecipeImporter.aiAvailable {
                Section {
                    Text("Generating recipes uses Apple Intelligence, which isn't available on this device or is still getting ready. You can still add recipes from links, photos and text.")
                        .foregroundStyle(Color.softInk)
                }
            }
            Section("Cuisine") {
                FlowLayout(spacing: 8) {
                    Chip(title: "Any", isOn: cuisine.isEmpty) { cuisine = "" }
                    ForEach(Self.cuisines, id: \.self) { name in
                        Chip(title: name, isOn: cuisine == name) { cuisine = cuisine == name ? "" : name }
                    }
                }
                .padding(.vertical, 4)
            }
            Section("Dietary needs") {
                Picker("Make it", selection: $diet) {
                    Text("No preference").tag("")
                    ForEach(Diet.allCases) { Text($0.label).tag($0.label.lowercased()) }
                }
            }
            Section("Time") {
                Picker("Ready in", selection: $maxMinutes) {
                    ForEach(Self.times, id: \.0) { Text($0.0).tag($0.1) }
                }
                .pickerStyle(.segmented)
            }
            Section("Ingredients to use up") {
                TextField("Half a cabbage, leftover rice", text: $useUp)
            }
            if let errorMessage {
                Section { Text(errorMessage).foregroundStyle(Color.mustardText) }
            }
            Section {
                VStack(spacing: 10) {
                    Button(action: generate) {
                        if isGenerating { ProgressView().tint(.white) } else { Label("Write me a recipe", systemImage: "sparkles") }
                    }
                    .buttonStyle(.cozyPrimary)
                    Button("Surprise me") {
                        cuisine = ""
                        useUp = ""
                        maxMinutes = nil
                        generate()
                    }
                    .buttonStyle(.cozyOutline)
                }
                .disabled(isGenerating || !RecipeImporter.aiAvailable)
                .listRowBackground(Color.clear)
            }
        }
        .listRowBackground(Color.card)
        .cozyScreen()
        .navigationTitle("Random recipe")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if finish == nil {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            }
        }
        .onAppear {
            // Start from your own dietary needs.
            if diet.isEmpty, let first = Diet.allCases.first(where: appState.profile.dietary.contains) {
                diet = first.label.lowercased()
            }
        }
        .navigationDestination(isPresented: Binding(get: { review != nil }, set: { if !$0 { review = nil } })) {
            if let review {
                RecipeEditorView(mode: .review(review, imageData: nil)) { _ in
                    if let finish { finish() } else { dismiss() }
                }
            }
        }
    }

    private func generate() {
        isGenerating = true
        errorMessage = nil
        Task {
            defer { isGenerating = false }
            do {
                review = try await RecipeImporter.generate(cuisine: cuisine, diet: diet, maxMinutes: maxMinutes, useUp: useUp)
            } catch {
                errorMessage = "Couldn't write one just now. \(error.localizedDescription)"
            }
        }
    }
}
