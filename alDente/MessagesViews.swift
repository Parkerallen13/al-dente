import PhotosUI
import SwiftData
import SwiftUI

// MARK: - Messages

/// Direct messages with friends, newest conversation first.
struct MessagesView: View {
    @Query(sort: \ChatMessage.sentAt, order: .reverse) private var messages: [ChatMessage]
    @Environment(AppState.self) private var appState

    var body: some View {
        // The latest message in each conversation.
        var seen = Set<String>()
        let threads = messages.filter { seen.insert($0.personID).inserted }
        let others = appState.profile.friends.filter { !seen.contains($0) }

        return List {
            Section {
                ForEach(threads) { last in
                    let person = People.person(last.personID)
                    NavigationLink { ThreadView(personID: last.personID) } label: {
                        HStack(spacing: 12) {
                            Avatar(name: person.full, color: person.color, size: 46)
                            VStack(alignment: .leading, spacing: 3) {
                                HStack {
                                    Text(person.full).font(.headline)
                                    Spacer()
                                    Text(shortAgo(last.sentAt)).font(.caption).foregroundStyle(Color.softInk)
                                }
                                Text((last.fromMe ? "You: " : "") + (last.text.isEmpty ? "Photo" : last.text))
                                    .font(.subheadline)
                                    .foregroundStyle(Color.softInk)
                                    .lineLimit(2)
                            }
                        }
                    }
                }
            }
            if !others.isEmpty {
                Section("Start a conversation") {
                    ForEach(others, id: \.self) { id in
                        let person = People.person(id)
                        NavigationLink { ThreadView(personID: id) } label: {
                            HStack(spacing: 12) {
                                Avatar(name: person.full, color: person.color, size: 36)
                                Text(person.full)
                            }
                        }
                    }
                }
            }
        }
        .listRowBackground(Color.card)
        .cozyScreen()
        .navigationTitle("Messages")
    }
}

struct ThreadView: View {
    let personID: String
    @Environment(\.modelContext) private var modelContext
    @Query private var messages: [ChatMessage]
    @State private var text = ""
    @State private var photoItem: PhotosPickerItem?

    init(personID: String) {
        self.personID = personID
        _messages = Query(filter: #Predicate<ChatMessage> { $0.personID == personID }, sort: \ChatMessage.sentAt)
    }

    private var person: Person { People.person(personID) }

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(spacing: 8) {
                    ForEach(messages) { message in
                        bubble(message).id(message.id)
                    }
                }
                .padding()
            }
            .onChange(of: messages.count) {
                if let last = messages.last { withAnimation { proxy.scrollTo(last.id, anchor: .bottom) } }
            }
            .onAppear {
                if let last = messages.last { proxy.scrollTo(last.id, anchor: .bottom) }
            }
        }
        .cozyScreen()
        .navigationTitle(person.full)
        .navigationBarTitleDisplayMode(.inline)
        .safeAreaInset(edge: .bottom) {
            HStack(spacing: 10) {
                PhotosPicker(selection: $photoItem, matching: .images) {
                    Image(systemName: "photo").foregroundStyle(Color.plumText)
                }
                .accessibilityLabel("Send a photo")
                TextField("Message \(person.firstName)", text: $text, axis: .vertical)
                    .lineLimit(1...4)
                    .padding(10)
                    .background(Color.card, in: RoundedRectangle(cornerRadius: 18))
                    .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(Color.fieldOutline))
                Button("Send", systemImage: "arrow.up.circle.fill") { send() }
                    .labelStyle(.iconOnly)
                    .font(.title)
                    .foregroundStyle(Color.plumText)
                    .disabled(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
            .padding()
            .background(Color.page)
        }
        .onChange(of: photoItem) {
            Task {
                if let data = try? await photoItem?.loadTransferable(type: Data.self) {
                    send(photo: data)
                }
                photoItem = nil
            }
        }
    }

    private func bubble(_ message: ChatMessage) -> some View {
        VStack(alignment: message.fromMe ? .trailing : .leading, spacing: 4) {
            if let data = message.photo, let image = UIImage(data: data) {
                Image(uiImage: image).resizable().scaledToFit().frame(maxWidth: 220)
                    .clipShape(RoundedRectangle(cornerRadius: 16))
            }
            if !message.text.isEmpty {
                Text(message.text)
                    .padding(.vertical, 10)
                    .padding(.horizontal, 14)
                    .foregroundStyle(message.fromMe ? .white : Color.ink)
                    .background(message.fromMe ? Color.plum : Color.card, in: RoundedRectangle(cornerRadius: 18))
            }
            Text(message.sentAt.formatted(date: .omitted, time: .shortened))
                .font(.caption2)
                .foregroundStyle(Color.softInk)
        }
        .frame(maxWidth: .infinity, alignment: message.fromMe ? .trailing : .leading)
    }

    private func send(photo: Data? = nil) {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty || photo != nil else { return }
        modelContext.insert(ChatMessage(personID: personID, text: photo == nil ? trimmed : "", photo: photo, fromMe: true))
        if photo == nil { text = "" }
    }
}

// MARK: - Notifications

/// The sample notifications, filtered by the topics you've left on in Settings.
struct NotificationsView: View {
    @Environment(AppState.self) private var appState
    @Query(sort: \Recipe.savedAt, order: .reverse) private var library: [Recipe]
    @Query private var dinners: [DinnerParty]

    private struct Item: Identifiable {
        let id: String
        let topic: NotificationTopic
        let who: String?
        let symbol: String
        let minutes: Int
        let text: AttributedString
        var quote: String?
        var destination: Destination?
    }

    private enum Destination {
        case friends
        case dinner(String)
        case recipe(Recipe)
        case neighbor(RecipeData)
    }

    private func bold(_ parts: [(String, Bool)]) -> AttributedString {
        parts.reduce(into: AttributedString()) { result, part in
            var piece = AttributedString(part.0)
            if part.1 { piece.inlinePresentationIntent = .stronglyEmphasized }
            result += piece
        }
    }

    private var items: [Item] {
        let mine = Array(library.prefix(3))
        var list: [Item] = [
            Item(id: "n0", topic: .friendRequests, who: "sofia", symbol: "person.badge.plus", minutes: 30, text: bold([("Sofia", true), (" sent you a friend request", false)]), destination: .friends),
            Item(id: "n1", topic: .invitations, who: "maya", symbol: "envelope", minutes: 2, text: bold([("Maya", true), (" invited you to ", false), ("Sunday Pasta Night", true)]), destination: .dinner("e-sunday-pasta")),
            Item(id: "n2", topic: .invitations, who: "priya", symbol: "fork.knife", minutes: 60, text: bold([("Priya", true), (" is bringing ", false), ("Caesar salad", true), (" to ", false), ("Sunday Pasta Night", true)]), destination: .dinner("e-sunday-pasta")),
            Item(id: "n5", topic: .reminders, who: nil, symbol: "calendar", minutes: 1440, text: bold([("Backyard BBQ", true), (" is Saturday at 7 PM. Only 2 seats left.", false)]), destination: .dinner("e-backyard-bbq")),
        ]
        if let a = mine.first {
            list.append(Item(id: "n3", topic: .saves, who: "ken", symbol: "bookmark", minutes: 180, text: bold([("Ken", true), (" saved your ", false), (a.title, true)]), destination: .recipe(a)))
            let b = mine.count > 1 ? mine[1] : a
            list.append(Item(id: "n4", topic: .cooked, who: nil, symbol: "arrow.triangle.2.circlepath", minutes: 300, text: bold([("3 people", true), (" cooked your ", false), (b.title, true), (" this week", false)]), destination: .recipe(b)))
            let c = mine.count > 2 ? mine[2] : a
            list.append(Item(id: "n6", topic: .comments, who: "leo", symbol: "text.bubble", minutes: 2880, text: bold([("Leo", true), (" left a note on your ", false), (c.title, true)]), quote: "Added extra lemon. So good.", destination: .recipe(c)))
        }
        if let ramen = SampleData.neighborRecipe("n-miso-ramen") {
            list.append(Item(id: "n7", topic: .reminders, who: nil, symbol: "bookmark", minutes: 4320, text: bold([("You saved ", false), ("Miso Ramen", true), (" 2 weeks ago. Make it tonight?", false)]), destination: .neighbor(ramen)))
        }
        if let soup = SampleData.neighborRecipe("n-pasta-e-fagioli") {
            list.append(Item(id: "n8", topic: .friends, who: "maya", symbol: "book", minutes: 5760, text: bold([("Maya", true), (" shared a new recipe ", false), ("Pasta e Fagioli", true)]), destination: .neighbor(soup)))
        }
        return list.filter { appState.profile.notify.contains($0.topic) }.sorted { $0.minutes < $1.minutes }
    }

    var body: some View {
        List {
            if items.isEmpty {
                EmptyNote("You're all caught up. Turn topics back on in Settings.")
            }
            ForEach(items) { item in
                if let destination = item.destination {
                    NavigationLink { view(for: destination) } label: { row(item) }
                } else {
                    row(item)
                }
            }
        }
        .listRowBackground(Color.card)
        .cozyScreen()
        .navigationTitle("Notifications")
        .onAppear { appState.profile.notificationsReadAt = .now }
    }

    private func row(_ item: Item) -> some View {
        HStack(alignment: .top, spacing: 12) {
            if let who = item.who {
                let person = People.person(who)
                Avatar(name: person.full, color: person.color, size: 40)
            } else {
                Image(systemName: item.symbol)
                    .foregroundStyle(Color.plumText)
                    .frame(width: 40, height: 40)
                    .background(Color.plumTint, in: Circle())
            }
            VStack(alignment: .leading, spacing: 4) {
                Text(item.text)
                if let quote = item.quote {
                    Text("“\(quote)”").font(.subheadline).italic().foregroundStyle(Color.softInk)
                }
                Text(shortAgo(Date.now.addingTimeInterval(Double(-item.minutes * 60))))
                    .font(.caption)
                    .foregroundStyle(Color.softInk)
            }
        }
        .padding(.vertical, 4)
    }

    @ViewBuilder
    private func view(for destination: Destination) -> some View {
        switch destination {
        case .friends: FriendsView()
        case .dinner(let key):
            if let dinner = dinners.first(where: { $0.key == key }) { DinnerDetailView(dinner: dinner) } else { EmptyNote("That dinner is over.") }
        case .recipe(let recipe): RecipeDetailView(recipe: recipe)
        case .neighbor(let data): SharedRecipeView(data: data)
        }
    }
}
