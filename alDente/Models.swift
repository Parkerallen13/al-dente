import Foundation
import SwiftData
import SwiftUI

// MARK: - Recipe parts

/// A named run of ingredients ("For the sauce"). The name is empty for a single list.
struct IngredientGroup: Codable, Hashable {
    var name: String
    var items: [String]
}

/// A named run of steps. The name is empty for a single list.
struct StepGroup: Codable, Hashable {
    var name: String
    var steps: [String]
}

/// Where a recipe came from, shown in its source box.
enum SourceType: String, Codable, CaseIterable {
    case web, social, photo, text, voice, typed, generated, community

    var title: String {
        switch self {
        case .web: "Website"
        case .social: "Video or post"
        case .photo: "Scan"
        case .text: "Pasted text"
        case .voice: "Voice memo"
        case .typed: "Typed in"
        case .generated: "Generated on this iPhone"
        case .community: "From the community"
        }
    }
}

/// A recipe as plain values: what gets imported, copied into a post, or shipped as a sample.
/// `Recipe` is the saved, editable version in your library.
struct RecipeData: Codable, Hashable {
    var title: String
    var summary: String = ""
    var author: String = ""
    var yield: String = "4 servings"
    var totalTime: String = ""
    var prepTime: String = ""
    var cookTime: String = ""
    var level: String = ""
    var ingredientGroups: [IngredientGroup] = []
    var stepGroups: [StepGroup] = []
    var tips: [String] = []
    var tags: [String] = []
    var source: SourceType = .typed
    var sourceURL: String?
    var sourceName: String?
    var imageURL: String?
    /// Set on the sample neighbors' recipes ("n-miso-ramen") so saving one twice is caught.
    var sampleID: String?
}

// MARK: - Recipe

@Model
final class Recipe {
    var id: UUID
    var title: String
    var summary: String
    var author: String
    var yield: String
    var totalTime: String
    var prepTime: String
    var cookTime: String
    var level: String
    var ingredientGroups: [IngredientGroup]
    var stepGroups: [StepGroup]
    var tips: [String]
    var tags: [String]
    var sourceRawValue: String
    var sourceURL: String?
    var sourceName: String?
    var sampleID: String?
    @Attribute(.externalStorage) var imageData: Data?

    /// The collection you sorted it into. Collections are entirely yours; there are no preset ones.
    var collection: String?
    var isFavorite: Bool
    /// 0 when unrated, otherwise 1–5 stars.
    var rating: Int
    /// Private notes that never go into a post.
    var myNotes: String
    var cookedDates: [Date]
    var savedAt: Date

    init(_ data: RecipeData, imageData: Data? = nil) {
        id = UUID()
        title = data.title
        summary = data.summary
        author = data.author
        yield = data.yield
        totalTime = data.totalTime
        prepTime = data.prepTime
        cookTime = data.cookTime
        level = data.level
        ingredientGroups = data.ingredientGroups
        stepGroups = data.stepGroups
        tips = data.tips
        tags = data.tags
        sourceRawValue = data.source.rawValue
        sourceURL = data.sourceURL
        sourceName = data.sourceName
        sampleID = data.sampleID
        self.imageData = imageData
        collection = nil
        isFavorite = false
        rating = 0
        myNotes = ""
        cookedDates = []
        savedAt = .now
    }

    var source: SourceType {
        get { SourceType(rawValue: sourceRawValue) ?? .typed }
        set { sourceRawValue = newValue.rawValue }
    }

    /// The shareable copy, without your rating, notes or collection.
    var data: RecipeData {
        RecipeData(
            title: title, summary: summary, author: author, yield: yield,
            totalTime: totalTime, prepTime: prepTime, cookTime: cookTime, level: level,
            ingredientGroups: ingredientGroups, stepGroups: stepGroups, tips: tips, tags: tags,
            source: source, sourceURL: sourceURL, sourceName: sourceName, sampleID: sampleID
        )
    }

    var allIngredients: [String] { ingredientGroups.flatMap(\.items) }
    var allSteps: [String] { stepGroups.flatMap(\.steps) }

    /// "25 min", falling back to prep + cook when there's no total.
    var displayTime: String {
        if !totalTime.isEmpty { return totalTime }
        return [prepTime, cookTime].filter { !$0.isEmpty }.joined(separator: " + ")
    }

    /// A plain-text copy for sharing.
    var plainText: String {
        var lines = [title]
        if !author.isEmpty { lines.append("By \(author)") }
        if !summary.isEmpty { lines += ["", summary] }
        lines += ["", [yield, displayTime].filter { !$0.isEmpty }.joined(separator: " · ")]
        for group in ingredientGroups {
            lines += ["", group.name.isEmpty ? "INGREDIENTS" : group.name.uppercased()]
            lines += group.items.map { "• \($0)" }
        }
        var number = 0
        for group in stepGroups {
            lines += ["", group.name.isEmpty ? "STEPS" : group.name.uppercased()]
            for step in group.steps {
                number += 1
                lines.append("\(number). \(step)")
            }
        }
        if !tips.isEmpty { lines += ["", "NOTES"] + tips.map { "• \($0)" } }
        return lines.joined(separator: "\n")
    }

    /// A searchable blob of everything about the recipe.
    var searchText: String {
        ([title, summary, author, collection ?? ""] + tags + allIngredients).joined(separator: " ").lowercased()
    }
}

/// A collection you made that might not have any recipes in it yet.
@Model
final class RecipeCollection {
    var name: String
    var createdAt: Date

    init(name: String) {
        self.name = name
        createdAt = .now
    }
}

// MARK: - Community

/// A group you can join, like "Tuesday Night Pasta Club".
@Model
final class CookingGroup {
    @Attribute(.unique) var key: String
    var name: String
    var about: String
    /// The neighborhood, for groups that meet locally. Never an address.
    var area: String?
    /// Only used to order nearby groups; distances are never shown.
    var distance: Double?
    var members: Int
    var isJoined: Bool
    var isMine: Bool
    var createdAt: Date

    init(key: String, name: String, about: String, area: String? = nil, distance: Double? = nil, members: Int, isJoined: Bool = false, isMine: Bool = false) {
        self.key = key
        self.name = name
        self.about = about
        self.area = area
        self.distance = distance
        self.members = members
        self.isJoined = isJoined
        self.isMine = isMine
        createdAt = .now
    }
}

struct PostComment: Codable, Hashable, Identifiable {
    var id = UUID()
    var authorName: String
    var isMine: Bool
    var text: String
    var photo: Data?
    var createdAt: Date
}

enum PostKind: String, Codable {
    /// Shared a recipe.
    case recipe
    /// "I made this", with a rating.
    case made
    /// A question or any kitchen thought.
    case text
}

@Model
final class Post {
    var id: UUID
    var createdAt: Date
    var authorName: String
    var isMine: Bool
    var isSample: Bool
    /// The `CookingGroup.key` it was posted to.
    var groupKey: String
    var kindRawValue: String
    var caption: String
    @Attribute(.externalStorage) var photo: Data?
    /// The post keeps its own copy, so later edits in your library don't change what people saw.
    var recipe: RecipeData?
    var rating: Int
    var likes: Int
    var liked: Bool
    var comments: [PostComment]

    init(authorName: String, isMine: Bool, groupKey: String, kind: PostKind, caption: String, recipe: RecipeData? = nil, photo: Data? = nil, rating: Int = 0, likes: Int = 0, isSample: Bool = false, createdAt: Date = .now, comments: [PostComment] = []) {
        id = UUID()
        self.createdAt = createdAt
        self.authorName = authorName
        self.isMine = isMine
        self.isSample = isSample
        self.groupKey = groupKey
        kindRawValue = kind.rawValue
        self.caption = caption
        self.photo = photo
        self.recipe = recipe
        self.rating = rating
        self.likes = likes
        liked = false
        self.comments = comments
    }

    var kind: PostKind { PostKind(rawValue: kindRawValue) ?? .text }

    func toggleLike() {
        liked.toggle()
        likes += liked ? 1 : -1
    }
}

// MARK: - Dinner parties

struct MenuDish: Codable, Hashable {
    /// A sample neighbor's recipe ("n-tiramisu"), when the dish has one.
    var recipeID: String?
    var title: String
    var course: String
    /// A `Person.id`, or "me".
    var by: String
}

struct BringItem: Codable, Hashable {
    var item: String
    /// Ideas the host offers ("Grilled with chili-lime butter").
    var options: [String] = []
    /// Who's bringing it: a `Person.id`, "me", or nil while it's up for grabs.
    var by: String?
}

enum ServingStyle: String, Codable, CaseIterable, Identifiable {
    case potluck, cooking, together

    var id: Self { self }

    var title: String {
        switch self {
        case .potluck: "Potluck"
        case .cooking: "I'm cooking"
        case .together: "Cook together"
        }
    }
}

enum RSVP: String, Codable {
    case none, going, maybe
}

@Model
final class DinnerParty {
    @Attribute(.unique) var key: String
    var title: String
    /// A `Person.id`, or "me" for dinners you host.
    var hostID: String
    var date: Date
    var area: String
    var location: String
    var seats: Int
    var going: [String]
    var styleRawValue: String
    var tags: [String]
    var theme: String
    var about: String
    var menu: [MenuDish]
    var bring: [BringItem]
    var goodToKnow: String
    var plusOnes: Bool
    var invited: Bool
    var groupKey: String?
    var rsvpRawValue: String
    var bringingPlusOne: Bool
    /// Friends you invited to a dinner you host.
    var invitedGuests: [String] = []
    var isSample: Bool
    /// Sample dinners are dated from the weekday, so they stay in the near future.
    var sampleWeekday: Int?
    var sampleWeeks: Int
    var sampleHour: Int
    var sampleMinute: Int

    init(key: String, title: String, hostID: String, date: Date, area: String, location: String, seats: Int, going: [String] = [], style: ServingStyle, tags: [String] = [], theme: String = "", about: String = "", menu: [MenuDish] = [], bring: [BringItem] = [], goodToKnow: String = "", plusOnes: Bool = false, invited: Bool = false, groupKey: String? = nil) {
        self.key = key
        self.title = title
        self.hostID = hostID
        self.date = date
        self.area = area
        self.location = location
        self.seats = seats
        self.going = going
        styleRawValue = style.rawValue
        self.tags = tags
        self.theme = theme
        self.about = about
        self.menu = menu
        self.bring = bring
        self.goodToKnow = goodToKnow
        self.plusOnes = plusOnes
        self.invited = invited
        self.groupKey = groupKey
        rsvpRawValue = RSVP.none.rawValue
        bringingPlusOne = false
        isSample = false
        sampleWeeks = 0
        sampleHour = 19
        sampleMinute = 0
    }

    var style: ServingStyle {
        get { ServingStyle(rawValue: styleRawValue) ?? .potluck }
        set { styleRawValue = newValue.rawValue }
    }

    var rsvp: RSVP {
        get { RSVP(rawValue: rsvpRawValue) ?? .none }
        set { rsvpRawValue = newValue.rawValue }
    }

    var isMine: Bool { hostID == "me" }
    var isPast: Bool { date < Calendar.current.startOfDay(for: .now) }

    /// Seats taken, counting you and your +1.
    var seatsFilled: Int {
        going.count + (rsvp == .going && !isMine ? 1 : 0) + (bringingPlusOne ? 1 : 0)
    }

    var seatsLeft: Int { max(0, seats - seatsFilled) }

    var openBringCount: Int { bring.filter { $0.by == nil }.count }

    /// "Sat 21", for chips.
    var shortDay: String {
        date.formatted(.dateTime.weekday(.abbreviated).day())
    }

    /// Re-dates a sample dinner to the next matching weekday (or that many weeks before/after).
    func refreshSampleDate(from now: Date = .now) {
        guard isSample, let sampleWeekday else { return }
        let calendar = Calendar.current
        let today = calendar.startOfDay(for: now)
        let weekday = calendar.component(.weekday, from: today) - 1
        let days = (sampleWeekday - weekday + 7) % 7 + sampleWeeks * 7
        guard let day = calendar.date(byAdding: .day, value: days, to: today) else { return }
        date = calendar.date(bySettingHour: sampleHour, minute: sampleMinute, second: 0, of: day) ?? day
    }
}

// MARK: - Messages

@Model
final class ChatMessage {
    var personID: String
    var text: String
    @Attribute(.externalStorage) var photo: Data?
    var fromMe: Bool
    var sentAt: Date

    init(personID: String, text: String, photo: Data? = nil, fromMe: Bool, sentAt: Date = .now) {
        self.personID = personID
        self.text = text
        self.photo = photo
        self.fromMe = fromMe
        self.sentAt = sentAt
    }
}

/// Every SwiftData model the app stores.
enum AppSchema {
    static let models: [any PersistentModel.Type] = [
        Recipe.self, RecipeCollection.self, CookingGroup.self, Post.self, DinnerParty.self, ChatMessage.self,
    ]
}
