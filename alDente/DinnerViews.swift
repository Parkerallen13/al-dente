import SwiftData
import SwiftUI

// MARK: - Rows

/// A dinner party in a list: the date badge, the name, and who's hosting.
struct DinnerRow: View {
    let dinner: DinnerParty

    var body: some View {
        HStack(spacing: 14) {
            VStack(spacing: 0) {
                Text(dinner.date.formatted(.dateTime.weekday(.abbreviated)).uppercased())
                    .font(.caption2.weight(.semibold))
                Text(dinner.date.formatted(.dateTime.day()))
                    .font(.title2.weight(.semibold))
            }
            .foregroundStyle(dinner.isMine ? .white : Color.plumText)
            .frame(width: 56, height: 60)
            .background(dinner.isMine ? Color.plum : Color.plumTint, in: RoundedRectangle(cornerRadius: 14))
            VStack(alignment: .leading, spacing: 3) {
                Text(dinner.title).font(.headline)
                Text("\(dinner.date.formatted(date: .omitted, time: .shortened)) · \(dinner.area)")
                    .font(.subheadline)
                    .foregroundStyle(Color.softInk)
                Text(dinner.isMine ? "You're hosting" : "Hosted by \(People.person(dinner.hostID).name)")
                    .font(.caption)
                    .foregroundStyle(Color.softInk)
            }
            Spacer(minLength: 0)
            if dinner.rsvp == .going {
                Pill(text: "Going", tint: .herbTint, foreground: .herb)
            } else if !dinner.isPast && dinner.seatsLeft <= 2 {
                Pill(text: dinner.seatsLeft == 0 ? "Full" : "\(dinner.seatsLeft) left", tint: .mustardTint, foreground: .mustardText)
            }
        }
        .cozyCard(padding: 12, radius: 18)
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Dinner page

struct DinnerDetailView: View {
    @Bindable var dinner: DinnerParty
    @Environment(AppState.self) private var appState
    @Environment(\.modelContext) private var modelContext
    @Environment(\.dismiss) private var dismiss
    @State private var isEditing = false
    @State private var confirmsCancel = false
    @State private var rsvpChanged = false

    private var host: Person { People.person(dinner.hostID) }

    private var guests: [Person] {
        let ids = dinner.isMine ? dinner.invitedGuests : dinner.going
        // Friends first.
        return (ids.filter(appState.isFriend) + ids.filter { !appState.isFriend($0) }).map { People.person($0) }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                header
                infoCard
                if !dinner.about.isEmpty {
                    section("From the host") { Text(dinner.about) }
                }
                if !guests.isEmpty || dinner.rsvp == .going { whosGoing }
                if !dinner.menu.isEmpty { menu }
                if !dinner.bring.isEmpty { bring }
                if !dinner.goodToKnow.isEmpty {
                    section("Good to know") {
                        Text(dinner.goodToKnow)
                            .padding(14)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(Color.mustardTint, in: RoundedRectangle(cornerRadius: 16))
                    }
                }
            }
            .padding()
        }
        .cozyScreen()
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                ShareLink(item: "\(dinner.title), \(dinner.date.formatted(date: .complete, time: .shortened)) in \(dinner.area). Join me on al Dente!") {
                    Label("Share", systemImage: "square.and.arrow.up")
                }
                if dinner.isMine {
                    Menu("More", systemImage: "ellipsis") {
                        Button("Edit", systemImage: "pencil") { isEditing = true }
                        Button("Cancel dinner", systemImage: "trash", role: .destructive) { confirmsCancel = true }
                    }
                }
            }
        }
        .safeAreaInset(edge: .bottom) {
            if !dinner.isMine && !dinner.isPast { rsvpBar }
        }
        .sheet(isPresented: $isEditing) { NavigationStack { HostDinnerView(editing: dinner) } }
        .confirmationDialog("Cancel \(dinner.title)?", isPresented: $confirmsCancel, titleVisibility: .visible) {
            Button("Cancel dinner", role: .destructive) {
                modelContext.delete(dinner)
                dismiss()
            }
        }
        .sensoryFeedback(.success, trigger: rsvpChanged)
    }

    // MARK: Pieces

    private var header: some View {
        VStack(spacing: 14) {
            RecipePlate(title: dinner.title, size: 170, tint: .plumTintDeep)
            FlowLayout(spacing: 8) {
                ForEach(Array(dinner.tags.prefix(3).enumerated()), id: \.offset) { index, tag in
                    Pill(text: tag, tint: index == 0 ? .plumTint : .sand, foreground: index == 0 ? .plumText : .ink)
                }
            }
            Text(dinner.title)
                .font(.system(.largeTitle, design: .serif, weight: .bold))
                .multilineTextAlignment(.center)
            HStack(spacing: 12) {
                if dinner.isMine {
                    Avatar(name: appState.displayName, color: .mustard, imageData: appState.profile.photo, size: 44)
                    Text("You're hosting").font(.headline)
                } else {
                    Avatar(name: host.full, color: host.color, size: 44)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Hosted by \(host.name)").font(.headline)
                        Text("Hosted \(host.hosted) dinner\(host.hosted == 1 ? "" : "s") · Neighbor since \(String(host.since))")
                            .font(.subheadline)
                            .foregroundStyle(Color.softInk)
                    }
                }
                Spacer()
            }
        }
        .frame(maxWidth: .infinity)
    }

    private var infoCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            infoRow("calendar") {
                Text(dinner.date.formatted(.dateTime.weekday(.wide).month(.abbreviated).day().hour().minute()))
                    .font(.headline)
            }
            Divider().overlay(Color.divider)
            infoRow("mappin") {
                VStack(alignment: .leading, spacing: 4) {
                    Text("\(dinner.location) · \(dinner.area)").font(.headline)
                    if !dinner.isMine && dinner.rsvp != .going {
                        Label("Exact address shared after you RSVP", systemImage: "lock")
                            .font(.subheadline)
                            .foregroundStyle(Color.softInk)
                    }
                }
            }
            Divider().overlay(Color.divider)
            infoRow("person.2") {
                VStack(alignment: .leading, spacing: 6) {
                    Text("\(dinner.seatsFilled) of \(dinner.seats) seats filled\(dinner.plusOnes ? " · +1s welcome" : "")")
                        .font(.headline)
                    HStack(spacing: 10) {
                        ProgressView(value: Double(min(dinner.seatsFilled, dinner.seats)), total: Double(max(dinner.seats, 1)))
                            .tint(Color.mustard)
                            .frame(maxWidth: 160)
                        Text(dinner.seatsLeft == 0 ? "Full" : "\(dinner.seatsLeft) seat\(dinner.seatsLeft == 1 ? "" : "s") left")
                            .font(.subheadline)
                            .foregroundStyle(Color.mustardText)
                    }
                    if dinner.plusOnes && dinner.rsvp == .going {
                        Toggle("Bringing a +1", isOn: $dinner.bringingPlusOne)
                            .font(.subheadline)
                            .tint(Color.plum)
                            .disabled(!dinner.bringingPlusOne && dinner.seatsLeft == 0)
                    }
                }
            }
        }
        .cozyCard(padding: 16)
    }

    private func infoRow<Content: View>(_ symbol: String, @ViewBuilder content: () -> Content) -> some View {
        HStack(alignment: .top, spacing: 14) {
            Image(systemName: symbol)
                .foregroundStyle(Color.plumText)
                .frame(width: 44, height: 44)
                .background(Color.plumTint, in: Circle())
            content()
            Spacer(minLength: 0)
        }
    }

    private func section<Content: View>(_ title: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title).font(.sectionTitle)
            content()
        }
    }

    private var whosGoing: some View {
        let friends = guests.filter { appState.isFriend($0.id) }
        return section(dinner.isMine ? "Who's invited" : "Who's going") {
            HStack(spacing: 12) {
                AvatarStack(people: guests)
                VStack(alignment: .leading, spacing: 2) {
                    Text("\(guests.count + (dinner.rsvp == .going ? 1 : 0)) guest\(guests.count == 0 ? "" : "s")\(dinner.rsvp == .going ? ", including you" : "")")
                        .font(.headline)
                    Text(friends.isEmpty ? "No friends yet" : "Friends: \(friends.prefix(3).map(\.firstName).formatted(.list(type: .and)))\(friends.count > 3 ? " and more" : "")")
                        .font(.subheadline)
                        .foregroundStyle(Color.softInk)
                }
            }
        }
    }

    private var menu: some View {
        section("On the menu") {
            let withRecipes = dinner.menu.compactMap { dish in dish.recipeID.flatMap { SampleData.neighborRecipe($0) }.map { (dish, $0) } }
            if !withRecipes.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 12) {
                        ForEach(withRecipes, id: \.1) { dish, recipe in
                            NavigationLink { SharedRecipeView(data: recipe) } label: {
                                RecipeCard(title: recipe.title, meta: "\(dish.course) · \(personName(dish.by))").frame(width: 168)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            }
            ForEach(dinner.menu.filter { $0.recipeID == nil }, id: \.self) { dish in
                HStack {
                    Text(dish.title).font(.headline)
                    Spacer()
                    Text("\(dish.course) · \(personName(dish.by))").font(.subheadline).foregroundStyle(Color.softInk)
                }
                .padding(.vertical, 4)
            }
        }
    }

    private var bring: some View {
        section("Bring something") {
            Text(dinner.openBringCount == 0 ? "All covered" : "\(dinner.openBringCount) up for grabs")
                .font(.subheadline)
                .foregroundStyle(Color.softInk)
            ForEach(dinner.bring.indices, id: \.self) { index in
                let item = dinner.bring[index]
                VStack(alignment: .leading, spacing: 6) {
                    HStack {
                        Text(item.item).font(.headline)
                        Spacer()
                        if item.by == "me" {
                            Button("You're bringing it") { dinner.bring[index].by = nil }
                                .font(.subheadline)
                                .foregroundStyle(Color.herb)
                                .accessibilityHint("Double-tap to give it back")
                        } else if let by = item.by {
                            Text("\(personName(by))'s bringing it").font(.subheadline).foregroundStyle(Color.softInk)
                        } else if !dinner.isPast {
                            Button("I'll bring it") { dinner.bring[index].by = "me" }
                                .buttonStyle(.cozyOutlineCompact)
                        }
                    }
                    if item.by == nil, !item.options.isEmpty {
                        Text("Ideas: \(item.options.joined(separator: " · "))")
                            .font(.subheadline)
                            .foregroundStyle(Color.softInk)
                    }
                }
                .cozyCard(padding: 14, radius: 18)
            }
        }
    }

    private var rsvpBar: some View {
        HStack(spacing: 12) {
            if dinner.rsvp == .going {
                Button("Can't make it") { setRSVP(.none) }
                    .buttonStyle(.cozyOutline)
                Label("You're going", systemImage: "checkmark")
                    .font(.system(.headline, design: .serif))
                    .foregroundStyle(Color.herb)
                    .frame(maxWidth: .infinity)
            } else {
                Button(dinner.rsvp == .maybe ? "Maybe ✓" : "Maybe") { setRSVP(dinner.rsvp == .maybe ? .none : .maybe) }
                    .buttonStyle(.cozyOutline)
                Button(dinner.seatsLeft == 0 ? "Full" : "RSVP · I'm in", systemImage: "checkmark") { setRSVP(.going) }
                    .buttonStyle(.cozyPrimary)
                    .disabled(dinner.seatsLeft == 0)
            }
        }
        .padding(.horizontal)
        .padding(.vertical, 10)
        .background(Color.card.ignoresSafeArea())
    }

    private func setRSVP(_ value: RSVP) {
        dinner.rsvp = value
        if value != .going {
            dinner.bringingPlusOne = false
        }
        rsvpChanged.toggle()
    }

    private func personName(_ id: String) -> String {
        id == "me" ? "You" : People.person(id).firstName
    }
}

// MARK: - Host

/// Host a dinner party: details, guests, menu, and who's bringing what.
struct HostDinnerView: View {
    var editing: DinnerParty?
    var onDone: (() -> Void)?

    @Environment(AppState.self) private var appState
    @Environment(\.modelContext) private var modelContext
    @Environment(\.dismiss) private var dismiss
    @Query(filter: #Predicate<CookingGroup> { $0.isJoined }, sort: \CookingGroup.name) private var groups: [CookingGroup]

    @State private var title = ""
    @State private var date = Calendar.current.date(byAdding: .day, value: 7, to: .now) ?? .now
    @State private var location = "My place"
    @State private var theme = ""
    @State private var style: ServingStyle = .potluck
    @State private var seats = 8
    @State private var plusOnes = true
    @State private var guests = Set<String>()
    @State private var menuText = ""
    @State private var bringText = ""
    @State private var note = ""
    @State private var groupKey = ""
    @State private var loaded = false

    var body: some View {
        Form {
            Section("Details") {
                TextField("Sunday Pasta Night", text: $title)
                DatePicker("When", selection: $date, in: Date.now..., displayedComponents: [.date, .hourAndMinute])
                TextField("Location", text: $location)
                TextField("Theme or occasion (optional)", text: $theme)
                Picker("How are you serving?", selection: $style) {
                    ForEach(ServingStyle.allCases) { Text($0.title).tag($0) }
                }
                Stepper("\(seats) seats", value: $seats, in: 2...40)
                Toggle("+1s welcome", isOn: $plusOnes)
            }
            Section {
                ForEach(appState.profile.friends, id: \.self) { id in
                    let person = People.person(id)
                    Button {
                        if guests.contains(id) { guests.remove(id) } else { guests.insert(id) }
                    } label: {
                        HStack {
                            Avatar(name: person.full, color: person.color, size: 30)
                            Text(person.full).foregroundStyle(Color.ink)
                            Spacer()
                            if guests.contains(id) { Image(systemName: "checkmark").foregroundStyle(Color.plumText) }
                        }
                    }
                    .accessibilityAddTraits(guests.contains(id) ? .isSelected : [])
                }
            } header: {
                Text("Guests · \(guests.count) invited")
            }
            Section {
                TextField("Lasagna\nCaesar salad", text: $menuText, axis: .vertical).lineLimit(2...8)
            } header: {
                Text("Menu")
            } footer: {
                Text("What you're making, one per line.")
            }
            Section {
                TextField("Garlic bread\nWine", text: $bringText, axis: .vertical).lineLimit(2...8)
            } header: {
                Text("Who's bringing what")
            } footer: {
                Text("Things guests can sign up to bring, one per line.")
            }
            Section("Note to guests") {
                TextField("Parking, dress code, allergies…", text: $note, axis: .vertical).lineLimit(2...5)
                if !groups.isEmpty {
                    Picker("Show in group", selection: $groupKey) {
                        Text("None").tag("")
                        ForEach(groups) { Text($0.name).tag($0.key) }
                    }
                }
            }
            Section {
                Text("Guests see your neighborhood\(appState.profile.area.isEmpty ? "" : " (\(appState.profile.area))"), never your address, until they RSVP.")
                    .font(.footnote)
                    .foregroundStyle(Color.softInk)
            }
        }
        .listRowBackground(Color.card)
        .cozyScreen()
        .navigationTitle(editing == nil ? "Host a dinner" : "Edit dinner")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if onDone == nil {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            }
            ToolbarItem(placement: .confirmationAction) {
                Button(editing == nil ? "Create" : "Save", action: save)
                    .disabled(title.trimmingCharacters(in: .whitespaces).isEmpty)
            }
        }
        .onAppear(perform: load)
    }

    private func lines(_ text: String) -> [String] {
        text.components(separatedBy: .newlines).map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
    }

    private func load() {
        guard !loaded else { return }
        loaded = true
        guard let editing else { return }
        title = editing.title
        date = editing.date
        location = editing.location
        theme = editing.theme
        style = editing.style
        seats = editing.seats
        plusOnes = editing.plusOnes
        guests = Set(editing.invitedGuests)
        menuText = editing.menu.map(\.title).joined(separator: "\n")
        bringText = editing.bring.map(\.item).joined(separator: "\n")
        note = editing.goodToKnow
        groupKey = editing.groupKey ?? ""
    }

    private func save() {
        let dinner = editing ?? DinnerParty(key: UUID().uuidString, title: "", hostID: "me", date: date, area: "", location: "", seats: seats, style: style)
        dinner.title = title.trimmingCharacters(in: .whitespaces)
        dinner.date = date
        dinner.location = location
        dinner.area = appState.profile.area.isEmpty ? "Your neighborhood" : appState.profile.area
        dinner.theme = theme
        dinner.style = style
        dinner.seats = seats
        dinner.plusOnes = plusOnes
        dinner.invitedGuests = Array(guests)
        dinner.tags = [style.title] + (theme.isEmpty ? [] : [theme])
        dinner.menu = lines(menuText).map { MenuDish(title: $0, course: "", by: "me") }
        // Keep who already signed up for items that are still on the list.
        let claimed = Dictionary(dinner.bring.map { ($0.item, $0.by) }, uniquingKeysWith: { first, _ in first })
        dinner.bring = lines(bringText).map { BringItem(item: $0, by: claimed[$0] ?? nil) }
        dinner.goodToKnow = note
        dinner.groupKey = groupKey.isEmpty ? nil : groupKey
        if editing == nil { modelContext.insert(dinner) }
        if let onDone { onDone() } else { dismiss() }
    }
}

// MARK: - Calendar

/// Every dinner party: this week, coming up, and the ones your groups already had.
struct DinnerCalendarView: View {
    @Query(sort: \DinnerParty.date) private var dinners: [DinnerParty]
    @State private var search = ""
    @State private var showsHost = false

    var body: some View {
        let q = search.trimmingCharacters(in: .whitespaces).lowercased()
        let matching = dinners.filter { q.isEmpty || "\($0.title) \(People.person($0.hostID).full) \($0.tags.joined(separator: " "))".lowercased().contains(q) }
        let weekEnd = Calendar.current.date(byAdding: .day, value: 7, to: .now) ?? .now
        let week = matching.filter { !$0.isPast && $0.date < weekEnd }
        let later = matching.filter { $0.date >= weekEnd }
        let past = matching.filter(\.isPast).reversed()

        return ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                if dinners.count > 10 { CozySearchField(prompt: "Search dinner parties", text: $search) }
                if !week.isEmpty {
                    SectionHeader("This week")
                    ForEach(week) { link($0) }
                }
                if !later.isEmpty {
                    SectionHeader("Coming up")
                    ForEach(later) { link($0) }
                }
                if !past.isEmpty {
                    SectionHeader("Past dinners")
                    ForEach(Array(past)) { link($0) }
                }
                if matching.isEmpty { EmptyNote("No dinner parties match.") }
                Button("Host a dinner party", systemImage: "plus") { showsHost = true }
                    .buttonStyle(.cozyOutline)
                    .padding(.top, 8)
            }
            .padding()
        }
        .cozyScreen()
        .navigationTitle("Dinner parties")
        .sheet(isPresented: $showsHost) { NavigationStack { HostDinnerView() } }
    }

    private func link(_ dinner: DinnerParty) -> some View {
        NavigationLink { DinnerDetailView(dinner: dinner) } label: { DinnerRow(dinner: dinner) }
            .buttonStyle(.plain)
    }
}
