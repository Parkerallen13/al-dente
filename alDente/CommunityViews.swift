import PhotosUI
import SwiftData
import SwiftUI

/// "21h", "3d": how long ago, as the feed shows it.
func shortAgo(_ date: Date, now: Date = .now) -> String {
    let minutes = Int(now.timeIntervalSince(date) / 60)
    if minutes < 1 { return "now" }
    if minutes < 60 { return "\(minutes)m" }
    if minutes < 1440 { return "\(minutes / 60)h" }
    if minutes < 10080 { return "\(minutes / 1440)d" }
    return date.formatted(.dateTime.month(.abbreviated).day())
}

// MARK: - Community home

/// Cozy's home: share what you cooked, one search across recipes, dinners and posts, then
/// Friends (the feed), Groups (your groups' feed and dinners) or Events (dinners coming up).
struct CommunityHomeView: View {
    @Environment(AppState.self) private var appState
    @Query(sort: \Post.createdAt, order: .reverse) private var posts: [Post]
    @Query(sort: \CookingGroup.name) private var groups: [CookingGroup]
    @Query(sort: \DinnerParty.date) private var dinners: [DinnerParty]
    @Query private var library: [Recipe]

    @State private var search = ""
    @State private var tab: FeedTab = .friends
    @State private var showsNewPost = false
    @State private var showsHost = false

    enum FeedTab: String, CaseIterable, Identifiable {
        case friends = "Friends", groups = "Groups", events = "Events"
        var id: Self { self }
    }

    private var joinedKeys: Set<String> { Set(groups.filter(\.isJoined).map(\.key)) }
    private var upcoming: [DinnerParty] { dinners.filter { !$0.isPast } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Button("What's cooking?", systemImage: "pencil") { showsNewPost = true }
                    .buttonStyle(.cozyPrimary)
                CozySearchField(prompt: "Search recipes, posts and dinners", text: $search)
                if search.trimmingCharacters(in: .whitespaces).isEmpty {
                    HStack(spacing: 8) {
                        ForEach(FeedTab.allCases) { option in
                            Chip(title: option.rawValue, isOn: tab == option) { tab = option }
                        }
                    }
                    switch tab {
                    case .friends: friendsFeed
                    case .groups: groupsFeed
                    case .events: eventsList
                    }
                } else {
                    searchResults
                }
            }
            .padding()
        }
        .cozyScreen()
        .navigationTitle("Community")
        .toolbar { CozyTopBar() }
        .sheet(isPresented: $showsNewPost) { NavigationStack { NewPostView() } }
        .sheet(isPresented: $showsHost) { NavigationStack { HostDinnerView() } }
    }

    // MARK: Feeds

    private var friendsFeed: some View {
        let feed = posts.filter { joinedKeys.contains($0.groupKey) || $0.isMine }
        return VStack(alignment: .leading, spacing: 8) {
            SectionHeader("Recipes & kitchen thoughts")
            if feed.isEmpty {
                EmptyNote("Quiet in here. Join a group and the feed fills right up.")
            }
            ForEach(feed) { post in
                PostRow(post: post, groupName: groupName(post.groupKey))
                Divider().overlay(Color.divider)
            }
        }
    }

    private var groupsFeed: some View {
        let past = dinners.filter { $0.isPast && $0.groupKey.map(joinedKeys.contains) == true }.sorted { $0.date > $1.date }
        let feed = posts.filter { joinedKeys.contains($0.groupKey) }
        return VStack(alignment: .leading, spacing: 12) {
            if !upcoming.isEmpty {
                CozyLabel("Dinner parties")
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(upcoming.prefix(10)) { dinner in
                            NavigationLink {
                                DinnerDetailView(dinner: dinner)
                            } label: {
                                Text("\(dinner.title) · \(dinner.shortDay)")
                                    .font(.system(.subheadline, design: .serif))
                                    .padding(.vertical, 8)
                                    .padding(.horizontal, 14)
                                    .background(Color.card, in: Capsule())
                                    .overlay(Capsule().strokeBorder(Color.hairline))
                            }
                            .buttonStyle(.plain)
                        }
                        NavigationLink("See all dinner parties") { DinnerCalendarView() }
                            .font(.system(.subheadline, design: .serif))
                            .foregroundStyle(Color.plumText)
                            .padding(.horizontal, 8)
                    }
                }
            }
            if !past.isEmpty {
                SectionHeader("Past dinners")
                ForEach(past.prefix(3)) { dinner in
                    NavigationLink { DinnerDetailView(dinner: dinner) } label: { DinnerRow(dinner: dinner) }
                        .buttonStyle(.plain)
                }
            }
            SectionHeader(title: "From your groups") {
                NavigationLink("Find groups") { FindGroupsView() }
            }
            if feed.isEmpty {
                EmptyNote("Quiet in here. Join a group and the feed fills right up.")
            }
            ForEach(feed) { post in
                PostRow(post: post, groupName: groupName(post.groupKey))
                Divider().overlay(Color.divider)
            }
        }
    }

    private var eventsList: some View {
        let list = upcoming.filter { $0.invited || $0.rsvp != .none || $0.isMine }
        return VStack(alignment: .leading, spacing: 12) {
            SectionHeader(title: "Coming up") {
                NavigationLink("Calendar") { DinnerCalendarView() }
            }
            if list.isEmpty {
                EmptyNote("No dinner parties on the books. Somebody's got to start it.")
            }
            ForEach(list) { dinner in
                NavigationLink { DinnerDetailView(dinner: dinner) } label: { DinnerRow(dinner: dinner) }
                    .buttonStyle(.plain)
            }
            Button {
                showsHost = true
            } label: {
                Label("Host a dinner party", systemImage: "plus")
                    .frame(maxWidth: .infinity)
                    .padding()
                    .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(Color.hairline, style: StrokeStyle(lineWidth: 1, dash: [5, 4])))
            }
            .buttonStyle(.plain)
        }
    }

    // MARK: Search

    @ViewBuilder
    private var searchResults: some View {
        let q = search.trimmingCharacters(in: .whitespaces).lowercased()
        let has = { (parts: [String]) in parts.joined(separator: " ").lowercased().contains(q) }
        let neighbor = SampleData.neighborRecipes.filter { has([$0.title, $0.summary, $0.author] + $0.tags + $0.ingredientGroups.flatMap(\.items)) }
        let mine = library.filter { $0.searchText.contains(q) }
        let foundDinners = upcoming.filter { has([$0.title, People.person($0.hostID).full] + $0.tags) }
        let foundPosts = posts.filter { has([$0.caption, $0.recipe?.title ?? "", $0.authorName, groupName($0.groupKey)]) }

        if mine.isEmpty && neighbor.isEmpty && foundDinners.isEmpty && foundPosts.isEmpty {
            EmptyNote("Nothing on the menu for “\(search)”. Try an ingredient, a dish or a name.")
        }
        if !mine.isEmpty || !neighbor.isEmpty {
            SectionHeader(title: "Recipes") { Text("\(mine.count + neighbor.count)") }
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 12) {
                    ForEach(mine.prefix(12)) { recipe in
                        NavigationLink { RecipeDetailView(recipe: recipe) } label: {
                            RecipeCard(title: recipe.title, meta: recipe.displayTime, imageData: recipe.imageData).frame(width: 168)
                        }
                        .buttonStyle(.plain)
                    }
                    ForEach(neighbor.prefix(12), id: \.self) { data in
                        NavigationLink { SharedRecipeView(data: data) } label: {
                            RecipeCard(title: data.title, meta: data.totalTime).frame(width: 168)
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
        if !foundDinners.isEmpty {
            SectionHeader("Dinner parties")
            ForEach(foundDinners) { dinner in
                NavigationLink { DinnerDetailView(dinner: dinner) } label: { DinnerRow(dinner: dinner) }
                    .buttonStyle(.plain)
            }
        }
        if !foundPosts.isEmpty {
            SectionHeader("Posts")
            ForEach(foundPosts) { post in
                PostRow(post: post, groupName: groupName(post.groupKey))
                Divider().overlay(Color.divider)
            }
        }
    }

    private func groupName(_ key: String) -> String {
        groups.first { $0.key == key }?.name ?? ""
    }
}

/// The top bar from the web app: light/dark, Messages, Notifications and your profile.
struct CozyTopBar: ToolbarContent {
    @Environment(AppState.self) private var appState
    @Environment(\.colorScheme) private var colorScheme

    var body: some ToolbarContent {
        ToolbarItem(placement: .topBarLeading) {
            Text("al Dente")
                .font(.system(.title2, design: .serif).italic().weight(.semibold))
                .foregroundStyle(Color.ink)
                .fixedSize()
                .accessibilityAddTraits(.isHeader)
        }
        // The wordmark sits on the page, not in a glass bubble.
        .sharedBackgroundVisibility(.hidden)
        ToolbarItemGroup(placement: .topBarTrailing) {
            Button(colorScheme == .dark ? "Light mode" : "Dark mode", systemImage: colorScheme == .dark ? "sun.max" : "moon") {
                appState.profile.appearance = colorScheme == .dark ? .light : .dark
            }
            NavigationLink { MessagesView() } label: {
                Label("Messages", systemImage: "bubble.left.and.bubble.right")
            }
            NavigationLink { NotificationsView() } label: {
                Label("Notifications", systemImage: "bell")
            }
        }
    }
}

// MARK: - Posts

struct PostRow: View {
    @Bindable var post: Post
    let groupName: String
    var showsDetailLink = true

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top, spacing: 12) {
                Avatar(name: post.authorName, color: .plum, size: 44)
                VStack(alignment: .leading, spacing: 2) {
                    Text(post.isMine ? "You" : post.authorName).font(.headline)
                    Text([groupName, shortAgo(post.createdAt)].filter { !$0.isEmpty }.joined(separator: " · "))
                        .font(.subheadline)
                        .foregroundStyle(Color.softInk)
                }
                Spacer()
                if post.isSample { CozyLabel("Sample") }
            }
            if post.kind == .made {
                HStack(spacing: 6) {
                    Text("Made it").font(.subheadline.weight(.semibold)).foregroundStyle(Color.herb)
                    if post.rating > 0 {
                        HStack(spacing: 1) {
                            ForEach(0..<post.rating, id: \.self) { _ in Image(systemName: "star.fill") }
                        }
                        .font(.caption)
                        .foregroundStyle(Color.mustard)
                        .accessibilityLabel("\(post.rating) stars")
                    }
                }
            }
            if !post.caption.isEmpty {
                Text(post.caption).font(.body)
            }
            if let photo = post.photo, let image = UIImage(data: photo) {
                Image(uiImage: image)
                    .resizable()
                    .scaledToFill()
                    .frame(maxHeight: 260)
                    .clipShape(RoundedRectangle(cornerRadius: 18))
                    .accessibilityLabel("Photo")
            }
            if let recipe = post.recipe {
                AttachedRecipe(data: recipe)
            }
            HStack(spacing: 24) {
                Button {
                    post.toggleLike()
                } label: {
                    Label("\(post.likes)", systemImage: post.liked ? "heart.fill" : "heart")
                        .foregroundStyle(post.liked ? Color.plumText : Color.softInk)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(post.liked ? "Unlike, \(post.likes) likes" : "Like, \(post.likes) likes")
                .sensoryFeedback(.impact(weight: .light), trigger: post.liked)
                if showsDetailLink {
                    NavigationLink { PostDetailView(post: post, groupName: groupName) } label: {
                        Text("Comments · \(post.comments.count)")
                            .foregroundStyle(Color.softInk)
                    }
                    .buttonStyle(.plain)
                }
            }
            .font(.subheadline.weight(.semibold))
        }
        .padding(.vertical, 8)
    }
}

/// A recipe inside a post: tap to read it, or save it to your library.
struct AttachedRecipe: View {
    let data: RecipeData
    @Environment(\.modelContext) private var modelContext
    @Query private var library: [Recipe]

    private var saved: Recipe? {
        library.first { $0.title == data.title && $0.author == data.author }
    }

    var body: some View {
        HStack(spacing: 14) {
            NavigationLink { SharedRecipeView(data: data) } label: {
                HStack(spacing: 14) {
                    RecipePlate(title: data.title, size: 60)
                        .padding(6)
                        .background(Color.sand, in: RoundedRectangle(cornerRadius: 14))
                    VStack(alignment: .leading, spacing: 4) {
                        Text(data.title).font(.recipeName).multilineTextAlignment(.leading)
                        Text([data.totalTime, data.yield].filter { !$0.isEmpty }.joined(separator: " · "))
                            .font(.subheadline)
                            .foregroundStyle(Color.softInk)
                    }
                    Spacer(minLength: 0)
                }
            }
            .buttonStyle(.plain)
            Button(saved == nil ? "Save" : "Saved") {
                if saved == nil { modelContext.insert(Recipe(data)) }
            }
            .buttonStyle(.cozyOutlineCompact)
            .disabled(saved != nil)
        }
        .cozyCard(padding: 12)
    }
}

struct PostDetailView: View {
    @Bindable var post: Post
    let groupName: String
    @Environment(AppState.self) private var appState
    @Environment(\.modelContext) private var modelContext
    @Environment(\.dismiss) private var dismiss
    @State private var comment = ""
    @State private var photoItem: PhotosPickerItem?
    @State private var photo: Data?
    @State private var confirmsDelete = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                PostRow(post: post, groupName: groupName, showsDetailLink: false)
                Divider().overlay(Color.divider)
                Text("Comments").font(.sectionTitle)
                if post.comments.isEmpty {
                    EmptyNote("No comments yet. Say something nice.")
                }
                ForEach(post.comments) { comment in
                    HStack(alignment: .top, spacing: 10) {
                        Avatar(name: comment.authorName, color: .softInk, size: 32)
                        VStack(alignment: .leading, spacing: 4) {
                            HStack {
                                Text(comment.isMine ? "You" : comment.authorName).font(.subheadline.bold())
                                Text(shortAgo(comment.createdAt)).font(.caption).foregroundStyle(Color.softInk)
                            }
                            Text(comment.text)
                            if let data = comment.photo, let image = UIImage(data: data) {
                                Image(uiImage: image).resizable().scaledToFit().frame(maxHeight: 180)
                                    .clipShape(RoundedRectangle(cornerRadius: 12))
                            }
                        }
                    }
                    .padding(.vertical, 4)
                }
            }
            .padding()
        }
        .cozyScreen()
        .navigationTitle("Post")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if post.isMine {
                Button("Delete post", systemImage: "trash", role: .destructive) { confirmsDelete = true }
            }
        }
        .confirmationDialog("Delete this post?", isPresented: $confirmsDelete, titleVisibility: .visible) {
            Button("Delete", role: .destructive) {
                modelContext.delete(post)
                dismiss()
            }
        }
        .safeAreaInset(edge: .bottom) {
            HStack(spacing: 10) {
                PhotosPicker(selection: $photoItem, matching: .images) {
                    Image(systemName: photo == nil ? "photo" : "photo.fill")
                        .foregroundStyle(Color.plumText)
                        .accessibilityLabel(photo == nil ? "Add a photo" : "Photo added")
                }
                TextField("Add a comment", text: $comment, axis: .vertical)
                    .lineLimit(1...4)
                    .padding(10)
                    .background(Color.card, in: RoundedRectangle(cornerRadius: 18))
                    .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(Color.fieldOutline))
                Button("Send", systemImage: "arrow.up.circle.fill", action: send)
                    .labelStyle(.iconOnly)
                    .font(.title)
                    .foregroundStyle(Color.plumText)
                    .disabled(comment.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && photo == nil)
            }
            .padding()
            .background(Color.page)
        }
        .onChange(of: photoItem) {
            Task { photo = try? await photoItem?.loadTransferable(type: Data.self) }
        }
    }

    private func send() {
        let text = comment.trimmingCharacters(in: .whitespacesAndNewlines)
        post.comments.append(PostComment(authorName: appState.displayName, isMine: true, text: text, photo: photo, createdAt: .now))
        comment = ""
        photo = nil
        photoItem = nil
    }
}

/// Share a dish (with a photo), a recipe from your library, or any kitchen thought.
struct NewPostView: View {
    var attached: Recipe?
    var onDone: (() -> Void)?

    @Environment(AppState.self) private var appState
    @Environment(\.modelContext) private var modelContext
    @Environment(\.dismiss) private var dismiss
    @Query(filter: #Predicate<CookingGroup> { $0.isJoined }, sort: \CookingGroup.name) private var groups: [CookingGroup]
    @Query(sort: \Recipe.savedAt, order: .reverse) private var library: [Recipe]
    @State private var caption = ""
    @State private var groupKey = ""
    @State private var recipeID: UUID?
    @State private var photoItem: PhotosPickerItem?
    @State private var photo: Data?

    var body: some View {
        Form {
            Section {
                TextField("What's cooking? A dish you made, a question, a tip…", text: $caption, axis: .vertical)
                    .lineLimit(4...10)
                PhotosPicker(selection: $photoItem, matching: .images) {
                    Label(photo == nil ? "Add a photo" : "Change photo", systemImage: "photo")
                }
                if let photo, let image = UIImage(data: photo) {
                    Image(uiImage: image).resizable().scaledToFit().frame(maxHeight: 200)
                        .clipShape(RoundedRectangle(cornerRadius: 14))
                }
            }
            Section {
                Picker("Share with", selection: $groupKey) {
                    ForEach(groups) { Text($0.name).tag($0.key) }
                }
                Picker("Attach a recipe", selection: $recipeID) {
                    Text("None").tag(UUID?.none)
                    ForEach(library) { Text($0.title).tag(Optional($0.id)) }
                }
            } footer: {
                if groups.isEmpty {
                    Text("Join a group first, from Community → Groups → Find groups.")
                } else {
                    Text("Your private notes on a recipe stay out of the post.")
                }
            }
        }
        .listRowBackground(Color.card)
        .cozyScreen()
        .navigationTitle("New post")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if onDone == nil {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            }
            ToolbarItem(placement: .confirmationAction) {
                Button("Post", action: post)
                    .disabled(groupKey.isEmpty || (caption.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && recipeID == nil && photo == nil))
            }
        }
        .onAppear {
            if groupKey.isEmpty { groupKey = groups.first?.key ?? "" }
            if recipeID == nil { recipeID = attached?.id }
        }
        .onChange(of: photoItem) {
            Task { photo = try? await photoItem?.loadTransferable(type: Data.self) }
        }
    }

    private func post() {
        let recipe = library.first { $0.id == recipeID }
        modelContext.insert(Post(authorName: appState.displayName, isMine: true, groupKey: groupKey, kind: recipe == nil ? .text : .recipe,
                                 caption: caption.trimmingCharacters(in: .whitespacesAndNewlines), recipe: recipe?.data, photo: photo))
        if let onDone { onDone() } else { dismiss() }
    }
}

// MARK: - Groups

struct FindGroupsView: View {
    @Query(sort: \CookingGroup.name) private var groups: [CookingGroup]
    @State private var search = ""
    @State private var showsNewGroup = false

    private var matches: [CookingGroup] {
        let q = search.trimmingCharacters(in: .whitespaces).lowercased()
        return groups.filter { q.isEmpty || "\($0.name) \($0.about) \($0.area ?? "")".lowercased().contains(q) }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                CozySearchField(prompt: "Search groups", text: $search)
                let joined = matches.filter(\.isJoined)
                let nearby = matches.filter { !$0.isJoined && $0.distance != nil }.sorted { ($0.distance ?? 0) < ($1.distance ?? 0) }
                let others = matches.filter { !$0.isJoined && $0.distance == nil }
                if !joined.isEmpty {
                    SectionHeader("Your groups")
                    ForEach(joined) { GroupRow(group: $0) }
                }
                if !nearby.isEmpty {
                    SectionHeader("Near you")
                    ForEach(nearby) { GroupRow(group: $0) }
                }
                if !others.isEmpty {
                    SectionHeader("More groups")
                    ForEach(others) { GroupRow(group: $0) }
                }
                if matches.isEmpty { EmptyNote("No groups match. Why not start one?") }
                Button("Start a group", systemImage: "plus") { showsNewGroup = true }
                    .buttonStyle(.cozyOutline)
                    .padding(.top, 8)
            }
            .padding()
        }
        .cozyScreen()
        .navigationTitle("Groups")
        .sheet(isPresented: $showsNewGroup) { NavigationStack { NewGroupView() } }
    }
}

struct GroupRow: View {
    @Bindable var group: CookingGroup

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: group.area == nil ? "person.3" : "mappin.and.ellipse")
                .foregroundStyle(Color.plumText)
                .frame(width: 44, height: 44)
                .background(Color.plumTint, in: Circle())
            VStack(alignment: .leading, spacing: 4) {
                Text(group.name).font(.headline)
                Text(group.about).font(.subheadline).foregroundStyle(Color.softInk)
                Text([group.area, "\(group.members.formatted()) member\(group.members == 1 ? "" : "s")"].compactMap(\.self).joined(separator: " · "))
                    .font(.caption)
                    .foregroundStyle(Color.softInk)
            }
            Spacer(minLength: 0)
            Button(group.isJoined ? "Joined" : "Join") {
                group.isJoined.toggle()
                group.members += group.isJoined ? 1 : -1
            }
            .buttonStyle(.cozyOutlineCompact)
            .accessibilityLabel(group.isJoined ? "Leave \(group.name)" : "Join \(group.name)")
        }
        .cozyCard(padding: 14)
    }
}

struct NewGroupView: View {
    var onDone: (() -> Void)?

    @Environment(\.modelContext) private var modelContext
    @Environment(\.dismiss) private var dismiss
    @Environment(AppState.self) private var appState
    @Query private var groups: [CookingGroup]
    @State private var name = ""
    @State private var about = ""
    @State private var isLocal = false

    var body: some View {
        Form {
            Section {
                TextField("Tuesday Night Pasta Club", text: $name)
                TextField("What's it about?", text: $about, axis: .vertical).lineLimit(2...5)
            }
            Section {
                Toggle("Meets locally", isOn: $isLocal)
            } footer: {
                Text(isLocal ? "It'll show your neighborhood\(appState.profile.area.isEmpty ? "" : ", \(appState.profile.area)"), never an address." : "Anyone can find and join it.")
            }
        }
        .listRowBackground(Color.card)
        .cozyScreen()
        .navigationTitle("New group")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if onDone == nil {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            }
            ToolbarItem(placement: .confirmationAction) {
                Button("Create", action: create).disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
            }
        }
    }

    private func create() {
        let trimmed = name.trimmingCharacters(in: .whitespaces)
        let base = trimmed.lowercased().replacingOccurrences(of: "[^a-z0-9]+", with: "-", options: .regularExpression)
        var key = base.isEmpty ? "group" : base
        var n = 2
        while groups.contains(where: { $0.key == key }) {
            key = "\(base)-\(n)"
            n += 1
        }
        modelContext.insert(CookingGroup(key: key, name: trimmed, about: about, area: isLocal && !appState.profile.area.isEmpty ? appState.profile.area : nil,
                                         distance: isLocal ? 0 : nil, members: 1, isJoined: true, isMine: true))
        if let onDone { onDone() } else { dismiss() }
    }
}
