import Foundation
import Observation
import SwiftUI

// MARK: - People

/// A made-up home cook from the samples. They ship with the app; nothing about them is stored.
struct Person: Identifiable, Hashable {
    let id: String
    let name: String
    let full: String
    let colorHex: String
    let since: Int
    let hosted: Int
    var note: String?

    var color: Color { Color(hexString: colorHex) }
    var firstName: String { String(full.split(separator: " ").first ?? "") }
}

enum People {
    static let all: [String: Person] = Dictionary(uniqueKeysWithValues: list.map { ($0.id, $0) })

    private static let list: [Person] = [
        Person(id: "maya", name: "Maya R.", full: "Maya Rossi", colorHex: "#733048", since: 2025, hosted: 6),
        Person(id: "leo", name: "Leo B.", full: "Leo Brandt", colorHex: "#c2442a", since: 2024, hosted: 3),
        Person(id: "priya", name: "Priya S.", full: "Priya Shah", colorHex: "#516e36", since: 2025, hosted: 4),
        Person(id: "ken", name: "Ken T.", full: "Ken Tanaka", colorHex: "#4f6d8a", since: 2023, hosted: 2),
        Person(id: "nina", name: "Nina P.", full: "Nina Petrov", colorHex: "#8a5f37", since: 2025, hosted: 1),
        Person(id: "omar", name: "Omar H.", full: "Omar Haddad", colorHex: "#8a5a12", since: 2024, hosted: 0),
        Person(id: "jun", name: "Jun L.", full: "Jun Lee", colorHex: "#4f6d8a", since: 2025, hosted: 0),
        Person(id: "bea", name: "Bea M.", full: "Bea Moreno", colorHex: "#a0496b", since: 2026, hosted: 1),
        Person(id: "sofia", name: "Sofia R.", full: "Sofia Reyes", colorHex: "#c2442a", since: 2025, hosted: 2, note: "3 mutual friends"),
        Person(id: "jordan", name: "Jordan K.", full: "Jordan Kim", colorHex: "#8a5f37", since: 2026, hosted: 0, note: "Met at Backyard BBQ"),
        Person(id: "ana", name: "Ana N.", full: "Ana Novak", colorHex: "#4f6d8a", since: 2025, hosted: 1, note: "At your table: Sunday Pasta Night"),
        Person(id: "theo", name: "Theo P.", full: "Theo Park", colorHex: "#516e36", since: 2024, hosted: 0, note: "At your table: Backyard BBQ"),
        Person(id: "rosa", name: "Rosa M.", full: "Rosa Martinez", colorHex: "#a0496b", since: 2023, hosted: 5, note: "North Boulder · 14 recipes · bakes a lot"),
        Person(id: "sam", name: "Sam O.", full: "Sam Okafor", colorHex: "#8a5a12", since: 2024, hosted: 9, note: "Goss-Grove · hosts monthly suppers"),
    ]

    /// Who starts out as a friend, who has asked, and who you might know.
    static let startingFriends = ["maya", "leo", "priya", "ken", "nina", "omar", "jun", "bea"]
    static let startingRequests = ["sofia", "jordan"]
    static let suggested = ["ana", "theo", "rosa", "sam"]

    /// A sample person, or a stand-in for an id that isn't one (such as a post author's name).
    static func person(_ id: String) -> Person {
        all[id] ?? Person(id: id, name: id, full: id, colorHex: "#877a6d", since: 2026, hosted: 0)
    }
}

// MARK: - Dietary needs

enum Diet: String, Codable, CaseIterable, Identifiable {
    case vegetarian, vegan, glutenFree, dairyFree, nutFree

    var id: Self { self }

    var label: String {
        switch self {
        case .vegetarian: "Vegetarian"
        case .vegan: "Vegan"
        case .glutenFree: "Gluten-free"
        case .dairyFree: "Dairy-free"
        case .nutFree: "Nut allergy"
        }
    }
}

enum Appearance: String, Codable, CaseIterable, Identifiable {
    case system, light, dark

    var id: Self { self }

    var title: String {
        switch self {
        case .system: "Match device"
        case .light: "Light"
        case .dark: "Dark"
        }
    }

    var colorScheme: ColorScheme? {
        switch self {
        case .system: nil
        case .light: .light
        case .dark: .dark
        }
    }
}

/// What other people can see of what you do.
enum PrivacySetting: String, Codable, CaseIterable, Identifiable {
    case showSaves, showViews, showCooked, showArea

    var id: Self { self }

    var title: String {
        switch self {
        case .showSaves: "Show when I save someone's recipe"
        case .showViews: "Show when I look at someone's recipes or profile"
        case .showCooked: "Show what I've cooked"
        case .showArea: "Show my neighborhood"
        }
    }

    var detail: String {
        switch self {
        case .showSaves: "They'll see you saved it."
        case .showViews: "Off means you can browse quietly."
        case .showCooked: "Friends see the recipes you've made."
        case .showArea: "On your profile and the dinners you host. Never your address."
        }
    }
}

/// Notification topics you can switch off.
enum NotificationTopic: String, Codable, CaseIterable, Identifiable {
    case friendRequests, invitations, comments, saves, cooked, friends, reminders

    var id: Self { self }

    var title: String {
        switch self {
        case .friendRequests: "Friend requests"
        case .invitations: "Dinner invitations and RSVPs"
        case .comments: "Comments and replies"
        case .saves: "When someone saves your recipe"
        case .cooked: "When someone cooks your recipe"
        case .friends: "New recipes from friends"
        case .reminders: "Reminders"
        }
    }

    var detail: String {
        switch self {
        case .friendRequests: "Someone wants to be friends."
        case .invitations: "Invites, and who's bringing what."
        case .comments: "On your posts and recipes."
        case .reminders: "Dinners coming up, and recipes you saved."
        default: ""
        }
    }
}

/// A recipe sent to the kitchen cookbook device.
struct CookbookItem: Codable, Hashable {
    var recipeID: UUID
    var sentAt: Date
}

// MARK: - Profile

/// Your profile and the social side: friends, the cookbook device, settings. Saved as JSON
/// in UserDefaults, the way the web app keeps profile.json and social.json.
struct ProfileData: Codable {
    var hasStarted = false
    var name = ""
    var photo: Data?
    var dietary: Set<Diet> = []
    /// Anything else to avoid, comma separated ("cilantro, mushrooms").
    var dietaryOther = ""
    var area = ""
    var appearance: Appearance = .system
    var privacy: Set<PrivacySetting> = Set(PrivacySetting.allCases)
    var notify: Set<NotificationTopic> = Set(NotificationTopic.allCases)
    var friends: [String] = People.startingFriends
    var requests: [String] = People.startingRequests
    var sentRequests: [String] = ["theo"]
    var notificationsReadAt: Date?
    var cookbookPaired = false
    var cookbookItems: [CookbookItem] = []
}

@Observable
final class AppState {
    private static let key = "profile"

    var profile: ProfileData {
        didSet { save() }
    }

    init() {
        if let data = UserDefaults.standard.data(forKey: Self.key),
           let saved = try? JSONDecoder().decode(ProfileData.self, from: data) {
            profile = saved
        } else {
            profile = ProfileData()
        }
    }

    private func save() {
        if let data = try? JSONEncoder().encode(profile) {
            UserDefaults.standard.set(data, forKey: Self.key)
        }
    }

    var displayName: String { profile.name.isEmpty ? "You" : profile.name }

    // MARK: Friends

    func isFriend(_ id: String) -> Bool { profile.friends.contains(id) }

    func accept(_ id: String) {
        profile.requests.removeAll { $0 == id }
        if !profile.friends.contains(id) { profile.friends.append(id) }
    }

    func decline(_ id: String) {
        profile.requests.removeAll { $0 == id }
    }

    func sendRequest(_ id: String) {
        if !profile.sentRequests.contains(id) { profile.sentRequests.append(id) }
    }

    func unfriend(_ id: String) {
        profile.friends.removeAll { $0 == id }
    }

    // MARK: Cookbook device

    func sendToCookbook(_ recipe: Recipe) {
        profile.cookbookItems.removeAll { $0.recipeID == recipe.id }
        profile.cookbookItems.insert(CookbookItem(recipeID: recipe.id, sentAt: .now), at: 0)
    }

    func removeFromCookbook(_ id: UUID) {
        profile.cookbookItems.removeAll { $0.recipeID == id }
    }

    func isOnCookbook(_ recipe: Recipe) -> Bool {
        profile.cookbookItems.contains { $0.recipeID == recipe.id }
    }

    /// Starts over: setup, friends and settings go back to the start.
    func reset() {
        profile = ProfileData()
    }
}
