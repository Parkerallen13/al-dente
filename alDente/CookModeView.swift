import AudioToolbox
import SwiftUI

/// Cook mode: three large steps a page with the amounts they need, one-tap timers for any
/// time a step mentions, the ingredient list one tap away, the screen kept awake, and an
/// assistant you can ask questions.
struct CookModeView: View {
    let recipe: Recipe
    let factor: Double
    let onFinish: () -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var page = 0
    @State private var timers: [CookTimer] = []
    @State private var now = Date.now
    @State private var gathered = Set<Int>()
    @State private var showsIngredients = false
    @State private var showsAssistant = false
    @State private var timerFinished = 0

    private static let stepsPerPage = 3

    struct CookTimer: Identifiable {
        let id = UUID()
        let label: String
        let step: Int?
        let end: Date
        var alerted = false
    }

    private var steps: [String] { recipe.allSteps }
    private var pages: Int { max(1, Int((Double(steps.count) / Double(Self.stepsPerPage)).rounded(.up))) }
    private var texts: [AttributedString] { RecipeText.steps(steps, ingredients: recipe.allIngredients, factor: factor) }

    private var pageLabel: String {
        let start = page * Self.stepsPerPage
        let last = min(start + Self.stepsPerPage, steps.count)
        guard !steps.isEmpty else { return "" }
        return last - start == 1 ? "Step \(last) of \(steps.count)" : "Steps \(start + 1)–\(last) of \(steps.count)"
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                timerBar
                ScrollView {
                    VStack(spacing: 16) {
                        let start = page * Self.stepsPerPage
                        let all = texts
                        ForEach(start..<min(start + Self.stepsPerPage, steps.count), id: \.self) { index in
                            stepCard(index: index, text: all[index])
                        }
                    }
                    .padding()
                }
                .id(page)
                .transition(.opacity)
                footer
            }
            .cozyScreen()
            .navigationTitle(recipe.title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Exit", systemImage: "xmark") { dismiss() }
                }
                ToolbarItem(placement: .principal) {
                    VStack(spacing: 0) {
                        Text(recipe.title).font(.headline).lineLimit(1)
                        Text(pageLabel).font(.caption).foregroundStyle(Color.softInk)
                    }
                }
            }
            .sheet(isPresented: $showsIngredients) { ingredientSheet }
            .sheet(isPresented: $showsAssistant) { AssistantSheet(recipe: recipe) }
        }
        .sensoryFeedback(.warning, trigger: timerFinished)
        .onAppear { UIApplication.shared.isIdleTimerDisabled = true }
        .onDisappear { UIApplication.shared.isIdleTimerDisabled = false }
        .task {
            // Timers count down from an end time, so they stay right even if the app sleeps.
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(1))
                now = .now
                for index in timers.indices where !timers[index].alerted && timers[index].end <= now {
                    timers[index].alerted = true
                    timerFinished += 1
                    AudioServicesPlayAlertSound(SystemSoundID(1005))
                }
            }
        }
    }

    // MARK: Pieces

    private var timerBar: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                if !recipe.ingredientGroups.isEmpty {
                    Chip(title: "Ingredients", systemImage: "list.bullet", isOn: false) { showsIngredients = true }
                }
                ForEach(timers) { timer in
                    let left = max(0, Int(timer.end.timeIntervalSince(now).rounded(.up)))
                    Button {
                        // A finished timer goes away when tapped.
                        if left == 0 { timers.removeAll { $0.id == timer.id } }
                    } label: {
                        HStack(spacing: 6) {
                            Image(systemName: left == 0 ? "bell.fill" : "timer")
                            Text(timer.label)
                            Text(left == 0 ? "Done" : RecipeText.clock(left))
                                .bold()
                                .monospacedDigit()
                        }
                        .font(.subheadline)
                        .foregroundStyle(left == 0 ? Color.onHerb : Color.ink)
                        .padding(.vertical, 8)
                        .padding(.horizontal, 12)
                        .background(left == 0 ? Color.herb : Color.mustardTintDeep, in: Capsule())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(left == 0 ? "\(timer.label) timer done. Double-tap to dismiss." : "\(timer.label) timer, \(RecipeText.formatDuration(left)) left")
                }
                Chip(title: "+ 5 min timer", isOn: false) { addTimer("Timer", seconds: 300) }
            }
            .padding(.horizontal)
            .padding(.vertical, 10)
        }
        .background(Color.card)
    }

    private func stepCard(index: Int, text: AttributedString) -> some View {
        let seconds = RecipeText.duration(in: steps[index])
        let running = timers.contains { $0.step == index }
        return VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 10) {
                Text("\(index + 1)")
                    .font(.headline)
                    .foregroundStyle(.white)
                    .frame(width: 34, height: 34)
                    .background(Color.plum, in: Circle())
                CozyLabel("Step \(index + 1)")
            }
            Text(text)
                .font(.system(.title2, design: .serif))
                .frame(maxWidth: .infinity, alignment: .leading)
            if seconds > 0 {
                Button(running ? "Timer running" : "Start \(RecipeText.formatDuration(seconds)) timer", systemImage: "timer") {
                    addTimer("Step \(index + 1)", seconds: seconds, step: index)
                }
                .buttonStyle(.cozyOutlineCompact)
                .disabled(running)
            }
        }
        .cozyCard(padding: 18)
    }

    private var footer: some View {
        VStack(spacing: 10) {
            HStack(spacing: 12) {
                Button("Previous", systemImage: "chevron.left") { turn(-1) }
                    .buttonStyle(.cozyOutline)
                    .disabled(page == 0)
                Button(page == pages - 1 ? "Finish" : "Next steps") { turn(1) }
                    .buttonStyle(.cozyPrimary)
            }
            Button("Ask the assistant", systemImage: "sparkles") { showsAssistant = true }
                .font(.subheadline)
                .foregroundStyle(Color.plumText)
        }
        .padding()
        .background(Color.card.ignoresSafeArea())
    }

    private var ingredientSheet: some View {
        NavigationStack {
            List {
                if factor != 1 {
                    Text("Scaled to \(RecipeText.formatNumber(factor))× on the recipe page.")
                        .font(.footnote)
                        .foregroundStyle(Color.softInk)
                }
                ForEach(Array(recipe.ingredientGroups.enumerated()), id: \.offset) { groupIndex, group in
                    let start = recipe.ingredientGroups.prefix(groupIndex).map(\.items.count).reduce(0, +)
                    Section(group.name) {
                        ForEach(Array(group.items.enumerated()), id: \.offset) { offset, item in
                            let id = start + offset
                            let scaled = RecipeText.scaleIngredient(item, factor: factor)
                            Button {
                                if gathered.contains(id) { gathered.remove(id) } else { gathered.insert(id) }
                            } label: {
                                HStack(alignment: .firstTextBaseline) {
                                    Image(systemName: gathered.contains(id) ? "checkmark.circle.fill" : "circle")
                                        .foregroundStyle(gathered.contains(id) ? Color.herb : Color.softInk)
                                    Text("\(Text(scaled.qty).bold())\(scaled.rest)")
                                }
                            }
                            .foregroundStyle(Color.ink)
                        }
                    }
                }
            }
            .listRowBackground(Color.card)
            .cozyScreen()
            .navigationTitle("Ingredients")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Back to the steps") { showsIngredients = false } }
            }
        }
        .presentationDetents([.medium, .large])
    }

    private func addTimer(_ label: String, seconds: Int, step: Int? = nil) {
        timers.append(CookTimer(label: label, step: step, end: .now.addingTimeInterval(Double(seconds))))
        now = .now
    }

    private func turn(_ direction: Int) {
        if page + direction >= pages {
            onFinish()
            return
        }
        guard page + direction >= 0 else { return }
        withAnimation { page += direction }
    }
}

/// Ask questions while you cook: "Can I use butter instead of oil?"
private struct AssistantSheet: View {
    @State private var assistant: CookingAssistant
    @State private var question = ""
    @Environment(\.dismiss) private var dismiss

    init(recipe: Recipe) {
        _assistant = State(initialValue: CookingAssistant(recipe: recipe))
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    if !assistant.isAvailable {
                        EmptyNote("The assistant uses Apple Intelligence, which isn't available on this device or is still getting ready.")
                    } else if assistant.exchanges.isEmpty {
                        EmptyNote("Ask about substitutions, timing or how to tell when it's done. Answers come from Apple Intelligence on this iPhone.")
                    }
                    ForEach(assistant.exchanges) { exchange in
                        Text(exchange.question)
                            .padding(12)
                            .foregroundStyle(.white)
                            .background(Color.plum, in: RoundedRectangle(cornerRadius: 16))
                            .frame(maxWidth: .infinity, alignment: .trailing)
                        if exchange.answer.isEmpty {
                            ProgressView().tint(Color.plumText)
                        } else {
                            Text(exchange.answer)
                                .padding(12)
                                .background(Color.card, in: RoundedRectangle(cornerRadius: 16))
                                .frame(maxWidth: .infinity, alignment: .leading)
                        }
                    }
                }
                .padding()
            }
            .safeAreaInset(edge: .bottom) {
                HStack {
                    TextField("Ask a question", text: $question)
                        .padding(12)
                        .background(Color.card, in: Capsule())
                        .overlay(Capsule().strokeBorder(Color.fieldOutline))
                        .submitLabel(.send)
                        .onSubmit(send)
                    Button("Send", systemImage: "arrow.up.circle.fill", action: send)
                        .labelStyle(.iconOnly)
                        .font(.title)
                        .foregroundStyle(Color.plumText)
                        .disabled(question.isEmpty || assistant.isThinking || !assistant.isAvailable)
                }
                .padding()
                .background(Color.page)
            }
            .cozyScreen()
            .navigationTitle("Assistant")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } }
            }
        }
        .presentationDetents([.medium, .large])
    }

    private func send() {
        let text = question.trimmingCharacters(in: .whitespaces)
        guard !text.isEmpty else { return }
        question = ""
        Task { await assistant.ask(text) }
    }
}
