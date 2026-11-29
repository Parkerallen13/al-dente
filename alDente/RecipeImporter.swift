import Foundation
import FoundationModels
import Vision

// Turns a link, a photo or a prompt into a recipe. Links are read without AI: most recipe
// sites include schema.org/Recipe JSON-LD. Pages without it come back as their text, for
// the cook to sort into ingredients and steps. Photos are read on the device with Vision.
// Generating a recipe and the cook-mode assistant use the on-device language model, so
// nothing leaves the phone and there's no API key.

enum ImportError: LocalizedError {
    case badLink
    case unreachable
    case blocked
    /// The page has no recipe card; here's its text to sort by hand.
    case needsSorting(text: String, title: String)
    case noText
    case aiUnavailable

    var errorDescription: String? {
        switch self {
        case .badLink: "That doesn't look like a valid web link."
        case .unreachable: "Couldn't reach that page. Check the link, or paste the recipe text instead."
        case .blocked: "That site doesn't let apps read it. Copy the page yourself and paste it here."
        case .needsSorting: "This page has no recipe card, so mark which lines are ingredients and which are steps."
        case .noText: "Couldn't find any text there. Try a clearer photo, or paste the recipe instead."
        case .aiUnavailable: "Apple Intelligence isn't available on this device, so this needs to be done by hand."
        }
    }
}

enum RecipeImporter {
    // MARK: Links

    static func importLink(_ raw: String) async throws -> (recipe: RecipeData, imageData: Data?) {
        guard let url = URL(string: raw.trimmingCharacters(in: .whitespacesAndNewlines)),
              let scheme = url.scheme?.lowercased(), ["http", "https"].contains(scheme), url.host != nil else {
            throw ImportError.badLink
        }
        var request = URLRequest(url: url, timeoutInterval: 20)
        request.setValue("Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1", forHTTPHeaderField: "User-Agent")
        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await URLSession.shared.data(for: request)
        } catch {
            throw ImportError.unreachable
        }
        if let http = response as? HTTPURLResponse, !(200..<300).contains(http.statusCode) {
            throw ImportError.blocked
        }
        let html = String(decoding: data, as: UTF8.self)
        let host = (response.url ?? url).host?.replacingOccurrences(of: "www.", with: "")
        let isSocial = ["instagram.com", "tiktok.com", "youtube.com", "youtu.be", "pinterest.com", "facebook.com"].contains { host?.hasSuffix($0) ?? false }

        if let json = findJSONLDRecipe(in: html), var recipe = normalize(json) {
            if !recipe.ingredientGroups.isEmpty, !recipe.stepGroups.isEmpty {
                recipe.source = isSocial ? .social : .web
                recipe.sourceURL = (response.url ?? url).absoluteString
                recipe.sourceName = host
                var image: Data?
                if let imageURL = recipe.imageURL.flatMap(URL.init(string:)) {
                    image = try? await URLSession.shared.data(from: imageURL).0
                }
                return (recipe, image)
            }
        }

        // No recipe card: hand back the page's text, or the post's caption, to sort.
        let text = isSocial ? (metaContent("og:description", in: html) ?? "") : pageText(html)
        guard !text.isEmpty else { throw ImportError.blocked }
        let title = metaContent("og:title", in: html) ?? firstMatch(#"<title[^>]*>(.*?)</title>"#, in: html) ?? ""
        throw ImportError.needsSorting(text: text, title: decodeEntities(title).components(separatedBy: " | ").first ?? "")
    }

    private static func firstMatch(_ pattern: String, in text: String) -> String? {
        guard let re = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive, .dotMatchesLineSeparators]),
              let m = re.firstMatch(in: text, range: NSRange(location: 0, length: (text as NSString).length)),
              m.numberOfRanges > 1 else { return nil }
        return (text as NSString).substring(with: m.range(at: 1))
    }

    private static func metaContent(_ property: String, in html: String) -> String? {
        let escaped = NSRegularExpression.escapedPattern(for: property)
        let value = firstMatch(#"<meta[^>]+(?:property|name)=["']\#(escaped)["'][^>]+content=["']([^"']*)["']"#, in: html)
            ?? firstMatch(#"<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']\#(escaped)["']"#, in: html)
        return value.map { decodeEntities($0) }
    }

    /// The first schema.org Recipe in the page's JSON-LD blocks, looking inside @graph and arrays.
    private static func findJSONLDRecipe(in html: String) -> [String: Any]? {
        guard let re = try? NSRegularExpression(pattern: #"<script[^>]*application/ld\+json[^>]*>(.*?)</script>"#, options: [.caseInsensitive, .dotMatchesLineSeparators]) else { return nil }
        for m in re.matches(in: html, range: NSRange(location: 0, length: (html as NSString).length)) {
            let body = (html as NSString).substring(with: m.range(at: 1))
            guard let data = body.data(using: .utf8), let json = try? JSONSerialization.jsonObject(with: data) else { continue }
            if let recipe = searchRecipe(json) { return recipe }
        }
        return nil
    }

    private static func searchRecipe(_ node: Any) -> [String: Any]? {
        if let array = node as? [Any] {
            return array.lazy.compactMap { searchRecipe($0) }.first
        }
        guard let object = node as? [String: Any] else { return nil }
        let type = object["@type"]
        let types = (type as? [String]) ?? [(type as? String) ?? ""]
        if types.contains(where: { $0.lowercased() == "recipe" }) { return object }
        if let graph = object["@graph"] { return searchRecipe(graph) }
        if let main = object["mainEntity"] { return searchRecipe(main) }
        return nil
    }

    private static func strings(_ value: Any?) -> [String] {
        if let string = value as? String { return [string] }
        if let array = value as? [Any] { return array.flatMap { strings($0) } }
        return []
    }

    private static func normalize(_ r: [String: Any]) -> RecipeData? {
        let title = clean(strings(r["name"]).first ?? "")
        var recipe = RecipeData(title: title.isEmpty ? "Untitled recipe" : title)
        recipe.summary = clean(strings(r["description"]).first ?? "")
        recipe.author = authorName(r["author"])
        recipe.yield = formatYield(r["recipeYield"])
        recipe.totalTime = formatDuration(r["totalTime"] as? String)
        recipe.prepTime = formatDuration(r["prepTime"] as? String)
        recipe.cookTime = formatDuration(r["cookTime"] as? String)
        let items = strings(r["recipeIngredient"] ?? r["ingredients"]).map { clean($0) }.filter { !$0.isEmpty }
        if !items.isEmpty { recipe.ingredientGroups = [IngredientGroup(name: "", items: items)] }
        recipe.stepGroups = stepGroups(r["recipeInstructions"])
        recipe.tags = Array((strings(r["recipeCuisine"]) + strings(r["recipeCategory"])).map { clean($0) }.filter { !$0.isEmpty }.prefix(4))
        recipe.imageURL = imageURL(r["image"])
        return recipe
    }

    private static func authorName(_ value: Any?) -> String {
        if let string = value as? String { return clean(string) }
        if let object = value as? [String: Any] { return clean(object["name"] as? String ?? "") }
        if let array = value as? [Any], let first = array.first { return authorName(first) }
        return ""
    }

    private static func imageURL(_ value: Any?) -> String? {
        if let string = value as? String { return string }
        if let object = value as? [String: Any] { return object["url"] as? String }
        if let array = value as? [Any], let first = array.first { return imageURL(first) }
        return nil
    }

    private static func formatYield(_ value: Any?) -> String {
        let text = strings(value).first ?? (value as? NSNumber).map { "\($0)" } ?? ""
        if text.isEmpty { return "4 servings" }
        return Int(text) != nil ? "\(text) servings" : clean(text)
    }

    /// "PT1H15M" → "1 hr 15 min".
    private static func formatDuration(_ iso: String?) -> String {
        guard let iso, let re = try? NSRegularExpression(pattern: #"P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?"#),
              let m = re.firstMatch(in: iso, range: NSRange(location: 0, length: (iso as NSString).length)) else { return "" }
        let part = { (i: Int) in m.range(at: i).location == NSNotFound ? 0 : Int((iso as NSString).substring(with: m.range(at: i))) ?? 0 }
        let minutes = part(1) * 1440 + part(2) * 60 + part(3)
        return minutes > 0 ? RecipeText.formatDuration(minutes * 60) : ""
    }

    private static func stepGroups(_ value: Any?) -> [StepGroup] {
        if let text = value as? String {
            let steps = text.components(separatedBy: .newlines).map { clean($0) }.filter { !$0.isEmpty }
            return steps.isEmpty ? [] : [StepGroup(name: "", steps: steps)]
        }
        guard let list = value as? [Any] else { return [] }
        var groups: [StepGroup] = []
        var loose: [String] = []
        for entry in list {
            if let text = entry as? String {
                loose.append(clean(text))
            } else if let object = entry as? [String: Any] {
                if (object["@type"] as? String) == "HowToSection" {
                    if !loose.isEmpty { groups.append(StepGroup(name: "", steps: loose)); loose = [] }
                    let steps = stepGroups(object["itemListElement"]).flatMap(\.steps)
                    if !steps.isEmpty { groups.append(StepGroup(name: clean(object["name"] as? String ?? ""), steps: steps)) }
                } else if let text = (object["text"] as? String) ?? (object["name"] as? String) {
                    loose.append(clean(text))
                }
            }
        }
        if !loose.isEmpty { groups.append(StepGroup(name: "", steps: loose)) }
        return groups.map { StepGroup(name: $0.name, steps: $0.steps.filter { !$0.isEmpty }) }.filter { !$0.steps.isEmpty }
    }

    /// Strips tags and entities and collapses whitespace.
    private static func clean(_ text: String) -> String {
        let noTags = text.replacingOccurrences(of: #"<[^>]+>"#, with: " ", options: .regularExpression)
        return decodeEntities(noTags).replacingOccurrences(of: #"\s+"#, with: " ", options: .regularExpression).trimmingCharacters(in: .whitespaces)
    }

    private static func decodeEntities(_ text: String) -> String {
        var result = text
        let named = ["&amp;": "&", "&quot;": "\"", "&#39;": "'", "&apos;": "'", "&lt;": "<", "&gt;": ">", "&nbsp;": " ", "&deg;": "°", "&frac12;": "½", "&frac14;": "¼", "&frac34;": "¾", "&#8217;": "’", "&#8211;": "–", "&ndash;": "–", "&rsquo;": "’"]
        for (entity, value) in named { result = result.replacingOccurrences(of: entity, with: value) }
        if let re = try? NSRegularExpression(pattern: #"&#(\d+);"#) {
            for m in re.matches(in: result, range: NSRange(location: 0, length: (result as NSString).length)).reversed() {
                let code = Int((result as NSString).substring(with: m.range(at: 1))) ?? 32
                let character = UnicodeScalar(code).map(String.init) ?? " "
                result = (result as NSString).replacingCharacters(in: m.range, with: character)
            }
        }
        return result
    }

    /// The page's readable lines, without scripts, styles, navigation or footers.
    private static func pageText(_ html: String) -> String {
        var body = html
        for tag in ["script", "style", "noscript", "nav", "header", "footer", "aside", "svg", "form"] {
            body = body.replacingOccurrences(of: "<\(tag)[^>]*>.*?</\(tag)>", with: " ", options: [.regularExpression, .caseInsensitive])
        }
        body = body.replacingOccurrences(of: #"<(?:br|/p|/li|/h\d|/div|/tr)[^>]*>"#, with: "\n", options: [.regularExpression, .caseInsensitive])
        return body.components(separatedBy: .newlines)
            .map { clean($0) }
            .filter { $0.count > 1 && $0.count < 400 }
            .joined(separator: "\n")
    }

    // MARK: Photos

    /// Reads the text in a photo of a cookbook page, recipe card or screenshot, line by line.
    static func readText(in imageData: Data) async throws -> String {
        var request = RecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.usesLanguageCorrection = true
        let observations = try await request.perform(on: imageData)
        let lines = observations.compactMap { $0.topCandidates(1).first?.string }
        guard !lines.isEmpty else { throw ImportError.noText }
        return lines.joined(separator: "\n")
    }

    // MARK: On-device AI

    static var aiAvailable: Bool { SystemLanguageModel.default.isAvailable }

    /// Writes an original recipe from what the cook picked, or a surprise.
    static func generate(cuisine: String, diet: String, maxMinutes: Int?, useUp: String) async throws -> RecipeData {
        guard aiAvailable else { throw ImportError.aiUnavailable }
        let session = LanguageModelSession(instructions: """
            You create original recipes for home cooks: specific, appealing dishes with clear steps, never generic ones. \
            Ingredients each start with an amount ("2 cloves garlic, minced"). Steps are short, one action each, \
            and mention times and temperatures.
            """)
        var wishes: [String] = []
        if !cuisine.isEmpty { wishes.append("Cuisine: \(cuisine).") }
        if !diet.isEmpty { wishes.append("It must be \(diet).") }
        if let maxMinutes { wishes.append("Ready in \(maxMinutes) minutes or less.") }
        if !useUp.isEmpty { wishes.append("Use up: \(useUp).") }
        if wishes.isEmpty { wishes.append("Surprise me with something seasonal and a little unexpected.") }
        let response = try await session.respond(to: "Write a recipe. " + wishes.joined(separator: " "), generating: GeneratedRecipe.self)
        let g = response.content
        return RecipeData(
            title: g.title, summary: g.summary, yield: "\(g.servings) servings",
            totalTime: RecipeText.formatDuration(g.totalMinutes * 60),
            level: g.totalMinutes <= 30 ? "Easy" : g.totalMinutes <= 60 ? "Medium" : "Project",
            ingredientGroups: [IngredientGroup(name: "", items: g.ingredients)],
            stepGroups: [StepGroup(name: "", steps: g.steps)],
            tags: cuisine.isEmpty ? [] : [cuisine], source: .generated
        )
    }

    /// Sorts messy text (a caption, a scan) into a recipe in one go.
    static func readWithAI(_ text: String) async throws -> RecipeData {
        guard aiAvailable else { throw ImportError.aiUnavailable }
        let session = LanguageModelSession(instructions: """
            You turn recipes from messy sources into clean recipe cards. Keep the cook's own wording and amounts. \
            Leave out hashtags, ads, life stories and anything that isn't the recipe.
            """)
        let response = try await session.respond(to: "Turn this into a recipe card:\n\n\(text.prefix(6000))", generating: GeneratedRecipe.self)
        let g = response.content
        return RecipeData(
            title: g.title, summary: g.summary, yield: "\(g.servings) servings",
            totalTime: g.totalMinutes > 0 ? RecipeText.formatDuration(g.totalMinutes * 60) : "",
            ingredientGroups: [IngredientGroup(name: "", items: g.ingredients)],
            stepGroups: [StepGroup(name: "", steps: g.steps)], source: .text
        )
    }
}

@Generable(description: "A recipe card")
struct GeneratedRecipe {
    @Guide(description: "The dish's name, in title case")
    var title: String
    @Guide(description: "One appealing sentence about the dish")
    var summary: String
    @Guide(description: "How many people it serves", .range(1...12))
    var servings: Int
    @Guide(description: "Total time in minutes, start to finish")
    var totalMinutes: Int
    @Guide(description: "Ingredients, each starting with its amount")
    var ingredients: [String]
    @Guide(description: "Numbered-order steps, without the numbers")
    var steps: [String]
}

/// The cook-mode assistant: answers questions about the recipe on the stove.
@Observable
final class CookingAssistant {
    struct Exchange: Identifiable {
        let id = UUID()
        let question: String
        var answer: String
    }

    var exchanges: [Exchange] = []
    var isThinking = false
    private let session: LanguageModelSession?

    init(recipe: Recipe) {
        if RecipeImporter.aiAvailable {
            session = LanguageModelSession(instructions: """
                You're a friendly, practical cooking assistant helping someone cook this recipe right now. \
                Answer in two or three short sentences: substitutions, timing, doneness, technique. \
                If something is unsafe, say so plainly.

                \(recipe.plainText)
                """)
        } else {
            session = nil
        }
    }

    var isAvailable: Bool { session != nil }

    func ask(_ question: String) async {
        guard let session, !question.isEmpty else { return }
        exchanges.append(Exchange(question: question, answer: ""))
        let index = exchanges.count - 1
        isThinking = true
        defer { isThinking = false }
        do {
            exchanges[index].answer = try await session.respond(to: question).content
        } catch {
            exchanges[index].answer = "Sorry, I couldn't answer that one. Try asking another way."
        }
    }
}
