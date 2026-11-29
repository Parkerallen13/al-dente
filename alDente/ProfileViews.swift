import PhotosUI
import SwiftData
import SwiftUI

// MARK: - Opening and setup

/// The opening page: a cheeky slogan, then setting up your kitchen. There's no account;
/// everything stays on this iPhone.
struct StartView: View {
    @State private var isSettingUp = false

    var body: some View {
        NavigationStack {
            VStack(spacing: 28) {
                Spacer()
                Text("al Dente")
                    .font(.system(size: 64, design: .serif).italic().weight(.semibold))
                    .foregroundStyle(Color.plumText)
                Text("Cook it, share it,\nnever lose the recipe again.")
                    .font(.system(.title2, design: .serif))
                    .multilineTextAlignment(.center)
                Text("Turn a recipe from anywhere into a clean card, keep it in your own cookbook, and cook with your neighbors.")
                    .multilineTextAlignment(.center)
                    .foregroundStyle(Color.softInk)
                Spacer()
                Button("Set up my kitchen") { isSettingUp = true }
                    .buttonStyle(.cozyPrimary)
                Text("No account needed. Everything stays on this iPhone.")
                    .font(.footnote)
                    .foregroundStyle(Color.softInk)
            }
            .padding(28)
            .cozyScreen()
            .navigationDestination(isPresented: $isSettingUp) { SetupView() }
        }
    }
}

/// First-run setup: your name, photo, neighborhood and dietary needs.
struct SetupView: View {
    @Environment(AppState.self) private var appState
    @State private var name = ""
    @State private var area = ""
    @State private var dietary = Set<Diet>()
    @State private var other = ""
    @State private var photoItem: PhotosPickerItem?
    @State private var photo: Data?

    var body: some View {
        Form {
            Section {
                HStack {
                    Spacer()
                    PhotosPicker(selection: $photoItem, matching: .images) {
                        Avatar(name: name.isEmpty ? "?" : name, color: .mustard, imageData: photo, size: 96)
                            .overlay(alignment: .bottomTrailing) {
                                Image(systemName: "camera.fill")
                                    .padding(6)
                                    .background(Color.card, in: Circle())
                                    .foregroundStyle(Color.plumText)
                            }
                    }
                    .accessibilityLabel("Choose a profile photo")
                    Spacer()
                }
                .listRowBackground(Color.clear)
            }
            Section {
                TextField("Your name", text: $name).textContentType(.givenName)
                TextField("Neighborhood, like Whittier (optional)", text: $area)
            } footer: {
                Text("Al Dente never asks for your address.")
            }
            DietarySection(dietary: $dietary, other: $other)
        }
        .listRowBackground(Color.card)
        .cozyScreen()
        .navigationTitle("Set up your kitchen")
        .navigationBarTitleDisplayMode(.inline)
        .safeAreaInset(edge: .bottom) {
            Button("Start cooking") {
                appState.profile.name = name.trimmingCharacters(in: .whitespaces)
                appState.profile.area = area.trimmingCharacters(in: .whitespaces)
                appState.profile.dietary = dietary
                appState.profile.dietaryOther = other
                appState.profile.photo = photo
                appState.profile.hasStarted = true
            }
            .buttonStyle(.cozyPrimary)
            .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
            .padding()
            .background(Color.page)
        }
        .onChange(of: photoItem) {
            Task { photo = try? await photoItem?.loadTransferable(type: Data.self) }
        }
    }
}

struct DietarySection: View {
    @Binding var dietary: Set<Diet>
    @Binding var other: String

    var body: some View {
        Section {
            ForEach(Diet.allCases) { diet in
                Toggle(diet.label, isOn: Binding(
                    get: { dietary.contains(diet) },
                    set: { if $0 { dietary.insert(diet) } else { dietary.remove(diet) } }
                ))
                .tint(Color.plum)
            }
            TextField("Anything else to avoid? (cilantro, mushrooms)", text: $other)
        } header: {
            Text("Dietary needs")
        } footer: {
            Text("Recipes that may not fit are marked. The check is based on ingredient names, so it can miss things.")
        }
    }
}

// MARK: - Profile

struct ProfileView: View {
    @Environment(AppState.self) private var appState
    @Query(sort: \Recipe.savedAt, order: .reverse) private var library: [Recipe]
    @Query(filter: #Predicate<CookingGroup> { $0.isJoined }, sort: \CookingGroup.name) private var groups: [CookingGroup]
    @Query(filter: #Predicate<Post> { $0.isMine }, sort: \Post.createdAt, order: .reverse) private var myPosts: [Post]
    @State private var isEditing = false

    /// Every time you've cooked something, newest first.
    private var history: [(recipe: Recipe, date: Date)] {
        library.flatMap { recipe in recipe.cookedDates.map { (recipe, $0) } }.sorted { $0.date > $1.date }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                VStack(spacing: 10) {
                    Avatar(name: appState.displayName, color: .mustard, imageData: appState.profile.photo, size: 104)
                    Text(appState.displayName).font(.system(.title, design: .serif, weight: .bold))
                    if !appState.profile.area.isEmpty, appState.profile.privacy.contains(.showArea) {
                        Label(appState.profile.area, systemImage: "mappin").foregroundStyle(Color.softInk)
                    }
                    if !appState.profile.dietary.isEmpty {
                        FlowLayout(spacing: 6) {
                            ForEach(Diet.allCases.filter(appState.profile.dietary.contains)) { Pill(text: $0.label, tint: .herbTint, foreground: .herb) }
                        }
                    }
                    Button("Edit profile") { isEditing = true }
                        .buttonStyle(.cozyOutlineCompact)
                }
                .frame(maxWidth: .infinity)

                HStack(spacing: 10) {
                    stat("\(library.count)", "Recipes")
                    stat("\(history.count)", "Cooked")
                    stat("\(appState.profile.friends.count)", "Friends")
                }

                VStack(spacing: 0) {
                    link("Friends", "person.2", badge: appState.profile.requests.count) { FriendsView() }
                    Divider().overlay(Color.divider)
                    link("Groups", "person.3") { FindGroupsView() }
                    Divider().overlay(Color.divider)
                    link("Messages", "bubble.left.and.bubble.right") { MessagesView() }
                    Divider().overlay(Color.divider)
                    link("Notifications", "bell") { NotificationsView() }
                    Divider().overlay(Color.divider)
                    link("Settings", "gearshape") { SettingsView() }
                }
                .cozyCard(padding: 4)

                if !groups.isEmpty {
                    SectionHeader("Your groups")
                    ForEach(groups) { group in
                        HStack {
                            Text(group.name).font(.headline)
                            Spacer()
                            Text("\(group.members.formatted()) members").font(.caption).foregroundStyle(Color.softInk)
                        }
                        .padding(.vertical, 2)
                    }
                }

                SectionHeader("Cooking history")
                if history.isEmpty {
                    EmptyNote("Nothing yet. Tap I made this after you cook a recipe and it shows up here.")
                }
                ForEach(Array(history.prefix(10).enumerated()), id: \.offset) { _, entry in
                    NavigationLink { RecipeDetailView(recipe: entry.recipe) } label: {
                        HStack(spacing: 12) {
                            RecipePlate(title: entry.recipe.title, imageData: entry.recipe.imageData, size: 44)
                            VStack(alignment: .leading) {
                                Text(entry.recipe.title).font(.recipeName)
                                Text(entry.date.formatted(date: .abbreviated, time: .omitted)).font(.caption).foregroundStyle(Color.softInk)
                            }
                            Spacer()
                            if entry.recipe.rating > 0 {
                                Label("\(entry.recipe.rating)", systemImage: "star.fill").font(.caption).foregroundStyle(Color.mustardText)
                            }
                        }
                    }
                    .buttonStyle(.plain)
                }

                if !myPosts.isEmpty {
                    SectionHeader("Your posts")
                    ForEach(myPosts) { post in
                        PostRow(post: post, groupName: groups.first { $0.key == post.groupKey }?.name ?? "")
                        Divider().overlay(Color.divider)
                    }
                }
            }
            .padding()
        }
        .cozyScreen()
        .navigationTitle("Profile")
        .navigationBarTitleDisplayMode(.inline)
        .sheet(isPresented: $isEditing) { NavigationStack { EditProfileView() } }
    }

    private func stat(_ value: String, _ label: String) -> some View {
        VStack(spacing: 2) {
            Text(value).font(.title2.bold())
            CozyLabel(label)
        }
        .frame(maxWidth: .infinity)
        .cozyCard(padding: 12, radius: 18)
        .accessibilityElement(children: .combine)
    }

    private func link<Destination: View>(_ title: String, _ symbol: String, badge: Int = 0, @ViewBuilder destination: @escaping () -> Destination) -> some View {
        NavigationLink(destination: destination) {
            HStack(spacing: 14) {
                Image(systemName: symbol).foregroundStyle(Color.plumText).frame(width: 28)
                Text(title)
                Spacer()
                if badge > 0 {
                    Text("\(badge)")
                        .font(.caption.bold())
                        .foregroundStyle(.white)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 2)
                        .background(Color.plum, in: Capsule())
                }
                Image(systemName: "chevron.right").foregroundStyle(Color.softInk).font(.footnote)
            }
            .padding(14)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

struct EditProfileView: View {
    @Environment(AppState.self) private var appState
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var dietary = Set<Diet>()
    @State private var other = ""
    @State private var photoItem: PhotosPickerItem?
    @State private var photo: Data?

    var body: some View {
        Form {
            Section {
                HStack {
                    Spacer()
                    PhotosPicker(selection: $photoItem, matching: .images) {
                        Avatar(name: name.isEmpty ? "?" : name, color: .mustard, imageData: photo, size: 88)
                    }
                    .accessibilityLabel("Change profile photo")
                    Spacer()
                }
                .listRowBackground(Color.clear)
                TextField("Your name", text: $name)
                if photo != nil {
                    Button("Remove photo", role: .destructive) { photo = nil; photoItem = nil }
                }
            }
            DietarySection(dietary: $dietary, other: $other)
        }
        .listRowBackground(Color.card)
        .cozyScreen()
        .navigationTitle("Edit profile")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) {
                Button("Save") {
                    appState.profile.name = name.trimmingCharacters(in: .whitespaces)
                    appState.profile.dietary = dietary
                    appState.profile.dietaryOther = other
                    appState.profile.photo = photo
                    dismiss()
                }
                .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
            }
        }
        .onAppear {
            name = appState.profile.name
            dietary = appState.profile.dietary
            other = appState.profile.dietaryOther
            photo = appState.profile.photo
        }
        .onChange(of: photoItem) {
            Task {
                if let data = try? await photoItem?.loadTransferable(type: Data.self) { photo = data }
            }
        }
    }
}

// MARK: - Settings

struct SettingsView: View {
    @Environment(AppState.self) private var appState
    @Environment(\.modelContext) private var modelContext
    @State private var confirmsReset = false

    var body: some View {
        @Bindable var appState = appState
        Form {
            Section("Appearance") {
                Picker("Appearance", selection: $appState.profile.appearance) {
                    ForEach(Appearance.allCases) { Text($0.title).tag($0) }
                }
                .pickerStyle(.segmented)
            }
            Section {
                TextField("Whittier", text: $appState.profile.area)
                    .textContentType(.sublocality)
            } header: {
                Text("Location")
            } footer: {
                Text("Your neighborhood or part of town. Al Dente never asks for your address.")
            }
            Section {
                ForEach(PrivacySetting.allCases) { setting in
                    toggle(setting.title, setting.detail, isOn: Binding(
                        get: { appState.profile.privacy.contains(setting) },
                        set: { if $0 { appState.profile.privacy.insert(setting) } else { appState.profile.privacy.remove(setting) } }
                    ))
                }
            } header: {
                Text("Privacy")
            } footer: {
                Text("What other people can see of what you do.")
            }
            Section {
                ForEach(NotificationTopic.allCases) { topic in
                    toggle(topic.title, topic.detail, isOn: Binding(
                        get: { appState.profile.notify.contains(topic) },
                        set: { if $0 { appState.profile.notify.insert(topic) } else { appState.profile.notify.remove(topic) } }
                    ))
                }
            } header: {
                Text("Notifications")
            } footer: {
                Text("Switched-off topics stay out of your notifications.")
            }
            Section("Cookbook") {
                LabeledContent("Kitchen cookbook", value: appState.profile.cookbookPaired ? "Simulator paired" : "Not paired")
            }
            Section {
                Button("Reset the sample community") { SampleData.resetSamples(in: modelContext) }
                Button("Start over", role: .destructive) { confirmsReset = true }
            } header: {
                Text("Your data")
            } footer: {
                Text("Recipes, posts and this profile are saved on this iPhone. Nothing leaves it, except the recipe links you ask Al Dente to read.")
            }
        }
        .listRowBackground(Color.card)
        .cozyScreen()
        .navigationTitle("Settings")
        .confirmationDialog("Start over?", isPresented: $confirmsReset, titleVisibility: .visible) {
            Button("Start over", role: .destructive) {
                SampleData.resetSamples(in: modelContext)
                appState.reset()
            }
        } message: {
            Text("Your profile, friends and settings go back to the start, and the samples are reset. Your recipes are kept.")
        }
    }

    private func toggle(_ title: String, _ detail: String, isOn: Binding<Bool>) -> some View {
        Toggle(isOn: isOn) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                if !detail.isEmpty { Text(detail).font(.footnote).foregroundStyle(Color.softInk) }
            }
        }
        .tint(Color.plum)
    }
}

// MARK: - Friends

struct FriendsView: View {
    @Environment(AppState.self) private var appState

    var body: some View {
        List {
            if !appState.profile.requests.isEmpty {
                Section("Friend requests") {
                    ForEach(appState.profile.requests, id: \.self) { id in
                        personRow(id) {
                            HStack(spacing: 8) {
                                Button("Accept") { appState.accept(id) }.buttonStyle(.cozyOutlineCompact)
                                Button("Decline", systemImage: "xmark") { appState.decline(id) }
                                    .labelStyle(.iconOnly)
                                    .foregroundStyle(Color.softInk)
                            }
                            .buttonStyle(.borderless)
                        }
                    }
                }
            }
            Section("Friends · \(appState.profile.friends.count)") {
                ForEach(appState.profile.friends, id: \.self) { id in
                    personRow(id) {
                        NavigationLink { ThreadView(personID: id) } label: { EmptyView() }
                            .frame(width: 0)
                            .opacity(0)
                    }
                    .swipeActions {
                        Button("Remove", role: .destructive) { appState.unfriend(id) }
                    }
                }
            }
            let suggestions = People.suggested.filter { !appState.isFriend($0) }
            if !suggestions.isEmpty {
                Section("People you might know") {
                    ForEach(suggestions, id: \.self) { id in
                        personRow(id) {
                            if appState.profile.sentRequests.contains(id) {
                                Text("Requested").font(.subheadline).foregroundStyle(Color.softInk)
                            } else {
                                Button("Add") { appState.sendRequest(id) }
                                    .buttonStyle(.cozyOutlineCompact)
                            }
                        }
                    }
                }
            }
        }
        .listRowBackground(Color.card)
        .cozyScreen()
        .navigationTitle("Friends")
    }

    private func personRow<Trailing: View>(_ id: String, @ViewBuilder trailing: () -> Trailing) -> some View {
        let person = People.person(id)
        return HStack(spacing: 12) {
            Avatar(name: person.full, color: person.color, size: 40)
            VStack(alignment: .leading, spacing: 2) {
                Text(person.full).font(.headline)
                Text(person.note ?? "Neighbor since \(String(person.since))").font(.caption).foregroundStyle(Color.softInk)
            }
            Spacer()
            trailing()
        }
    }
}
