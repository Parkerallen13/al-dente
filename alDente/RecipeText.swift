import Foundation
import SwiftUI

// Text rules ported from the web app: ingredient scaling (recipe.js), amounts shown in the
// step where an ingredient is first used, timers found in steps (cook.js), dietary flags
// (core.js) and sorting pasted or scanned lines into ingredients and steps (scan.js).
// None of it needs AI.

private extension NSRegularExpression {
    convenience init(_ pattern: String, caseInsensitive: Bool = false) {
        // The patterns below are fixed strings, so a failure here is a programming error.
        // swiftlint:disable:next force_try
        try! self.init(pattern: pattern, options: caseInsensitive ? [.caseInsensitive] : [])
    }

    func firstMatch(in text: String) -> NSTextCheckingResult? {
        firstMatch(in: text, range: NSRange(location: 0, length: (text as NSString).length))
    }

    func matches(_ text: String) -> Bool { firstMatch(in: text) != nil }

    func allMatches(in text: String) -> [NSTextCheckingResult] {
        matches(in: text, range: NSRange(location: 0, length: (text as NSString).length))
    }
}

private extension String {
    func substring(_ range: NSRange) -> String {
        guard range.location != NSNotFound else { return "" }
        return (self as NSString).substring(with: range)
    }

    var nsLength: Int { (self as NSString).length }

    var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
}

enum RecipeText {
    // MARK: Numbers

    private static let fractions: [Character: Double] = [
        "½": 0.5, "⅓": 1 / 3, "⅔": 2 / 3, "¼": 0.25, "¾": 0.75, "⅛": 0.125, "⅜": 0.375, "⅝": 0.625, "⅞": 0.875,
    ]
    private static let num = #"(?:\d+\s*[½⅓⅔¼¾⅛⅜⅝⅞]|\d+\s+\d+/\d+|\d+/\d+|\d+(?:\.\d+)?|[½⅓⅔¼¾⅛⅜⅝⅞])"#
    private static let qtyRE = NSRegularExpression("^(\(num))(\\s*(?:-|–|to)\\s*(\(num)))?")

    static func toNumber(_ text: String) -> Double {
        var spaced = ""
        for character in text.trimmed {
            if fractions[character] != nil { spaced += " " }
            spaced.append(character)
        }
        return spaced.split(whereSeparator: \.isWhitespace).reduce(0) { sum, part in
            if part.count == 1, let first = part.first, let value = fractions[first] { return sum + value }
            if part.contains("/") {
                let pieces = part.split(separator: "/").compactMap { Double($0) }
                return pieces.count == 2 && pieces[1] != 0 ? sum + pieces[0] / pieces[1] : sum
            }
            return sum + (Double(part) ?? 0)
        }
    }

    /// 1.5 → "1½", 0.333 → "⅓", 2.7 → "2.7".
    static func formatNumber(_ n: Double) -> String {
        let whole = floor(n)
        let frac = n - whole
        let nice: [(Double, String)] = [(0, ""), (0.125, "⅛"), (0.25, "¼"), (1.0 / 3, "⅓"), (0.5, "½"), (2.0 / 3, "⅔"), (0.75, "¾"), (1, "")]
        let best = nice.min { abs($0.0 - frac) < abs($1.0 - frac) } ?? (0, "")
        if abs(best.0 - frac) > 0.04 {
            let rounded = (n * 10).rounded() / 10
            return rounded == floor(rounded) ? String(Int(rounded)) : String(rounded)
        }
        let w = best.0 == 1 ? whole + 1 : whole
        let text = (w == 0 ? "" : String(Int(w))) + best.1
        return text.isEmpty ? "0" : text
    }

    private static let singularUnit = NSRegularExpression(#"^(\s*)(cup|tablespoon|teaspoon|pound|ounce|clove|can|stick|slice|sprig|pinch|dash|bunch|jar|package|head|stalk|quart|pint|liter|litre|gram)\b(?!s)"#, caseInsensitive: true)

    private static func pluralUnit(_ rest: String, amount: Double) -> String {
        guard amount > 1, let m = singularUnit.firstMatch(in: rest) else { return rest }
        let unit = rest.substring(m.range(at: 2))
        let ending = unit.lowercased().hasSuffix("ch") || unit.lowercased().hasSuffix("sh") ? "es" : "s"
        return rest.substring(m.range(at: 1)) + unit + ending + (rest as NSString).substring(from: m.range.upperBound)
    }

    /// An ingredient line split into its scaled quantity and the rest: ("1½", " cups rice").
    static func scaleIngredient(_ item: String, factor: Double) -> (qty: String, rest: String) {
        guard let m = qtyRE.firstMatch(in: item) else { return ("", item) }
        let rest = (item as NSString).substring(from: m.range.upperBound)
        if factor == 1 { return (item.substring(m.range), rest) }
        let low = toNumber(item.substring(m.range(at: 1)))
        var qty = formatNumber(low * factor)
        var top = low
        if m.range(at: 3).location != NSNotFound {
            top = toNumber(item.substring(m.range(at: 3)))
            qty += "–" + formatNumber(top * factor)
        }
        return (qty, pluralUnit(rest, amount: top * factor))
    }

    /// "2 cups" at 1.5× → "3 cups".
    static func scaleAmount(_ text: String, factor: Double) -> String {
        guard factor != 1, let m = qtyRE.firstMatch(in: text) else { return text }
        let low = toNumber(text.substring(m.range(at: 1)))
        var qty = formatNumber(low * factor)
        var top = low
        if m.range(at: 3).location != NSNotFound {
            top = toNumber(text.substring(m.range(at: 3)))
            qty += "–" + formatNumber(top * factor)
        }
        return qty + pluralUnit((text as NSString).substring(from: m.range.upperBound), amount: top * factor)
    }

    private static let yieldRE = NSRegularExpression(#"(\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*(\d+(?:\.\d+)?))?"#)

    /// "4 servings" → "8 servings". Yields without a number show the multiplier.
    static func scaleYield(_ text: String, factor: Double) -> String {
        guard let m = yieldRE.firstMatch(in: text) else {
            return factor == 1 && !text.isEmpty ? text : "\(formatNumber(factor))× \(text.isEmpty ? "recipe" : text)"
        }
        var scaled = formatNumber((Double(text.substring(m.range(at: 1))) ?? 0) * factor)
        if m.range(at: 2).location != NSNotFound {
            scaled += "–" + formatNumber((Double(text.substring(m.range(at: 2))) ?? 0) * factor)
        }
        return (text as NSString).replacingCharacters(in: m.range, with: scaled)
    }

    /// The first number in a yield ("4 servings" → 4), for the servings stepper.
    static func servings(in yield: String) -> Int? {
        guard let m = yieldRE.firstMatch(in: yield) else { return nil }
        return Int(Double(yield.substring(m.range(at: 1))) ?? 0)
    }

    // MARK: Amounts in steps

    private static let units = #"cups?|tablespoons?|tbsps?|tbs|teaspoons?|tsps?|ounces?|oz|fl oz|pounds?|lbs?|grams?|g|kilograms?|kg|milliliters?|millilitres?|ml|liters?|litres?|l|pinch(?:es)?|dash(?:es)?|cloves?|cans?|jars?|packages?|sticks?|slices?|sprigs?|bunch(?:es)?|handfuls?|heads?|stalks?|quarts?|pints?"#
    private static let sizes = "large|medium|small|heaping|level|scant"
    private static let amountRE = NSRegularExpression(#"^\#(num)(?:\s*(?:-|–|to)\s*\#(num))?\s*(?:\([^)]*\)\s*)?(?:(?:\#(sizes))\s+)?(?:(?:\#(units))\.?\s+)?(?:of\s+)?"#, caseInsensitive: true)
    /// A quantity right before an ingredient's name in a step: "Rinse 1 cup basmati rice".
    private static let statedRE = NSRegularExpression(#"(\#(num)(?:\s*(?:-|–|to)\s*\#(num))?)(\s*(?:(?:\#(units))\.?)?\s+(?:(?:\#(sizes))\s+)?(?:of\s+)?(?:the\s+)?)$"#, caseInsensitive: true)
    private static let ofSuffix = NSRegularExpression(#"\s+of$"#, caseInsensitive: true)

    /// Words that describe an ingredient rather than name it.
    private static let notNames: Set<String> = Set("very ripe fresh chopped large small medium whole ground dried sliced minced cooked grated softened melted toasted shredded diced peeled kosher sea extra virgin light dark unsalted salted boneless skinless day old about each plus more taste finely roughly thinly freshly cold warm hot room temperature cut pieces divided optional packed red green yellow white black".split(separator: " ").map(String.init))
    /// Names too generic to match on their own ("simmer the sauce" isn't the soy sauce).
    private static let generic: Set<String> = Set("sauce powder juice paste stock broth leaf seed flake mix extract zest water".split(separator: " ").map(String.init))
    /// Words that count pieces rather than name the food: "garlic cloves" is matched on "garlic".
    private static let pieces: Set<String> = Set("clove leaf leave sprig stalk head bunch piece fillet slice link strip".split(separator: " ").map(String.init))

    private static let nonLetters = NSRegularExpression("[^a-zà-ɏ-]")
    private static let pluralEnd = NSRegularExpression("(?:es|s)$")
    private static let wordRE = NSRegularExpression("[A-Za-zÀ-ɏ'-]+")

    private static func stem(_ word: String) -> String {
        let lower = word.lowercased()
        let letters = nonLetters.stringByReplacingMatches(in: lower, range: NSRange(location: 0, length: lower.nsLength), withTemplate: "")
        return pluralEnd.stringByReplacingMatches(in: letters, range: NSRange(location: 0, length: letters.nsLength), withTemplate: "")
    }

    /// "2 cloves garlic, minced" → ("2 cloves", "garlic, minced"). No leading quantity → ("", line).
    static func splitIngredient(_ line: String) -> (amount: String, name: String) {
        guard let m = amountRE.firstMatch(in: line), !line.substring(m.range).trimmed.isEmpty else {
            return ("", line.trimmed)
        }
        return (removeOf(line.substring(m.range).trimmed), (line as NSString).substring(from: m.range.upperBound).trimmed)
    }

    private static func removeOf(_ text: String) -> String {
        ofSuffix.stringByReplacingMatches(in: text, range: NSRange(location: 0, length: text.nsLength), withTemplate: "")
    }

    /// An ingredient with an amount, and the words a step might call it by.
    struct AmountItem {
        let amount: String
        let words: [String]
        let head: String
        var keys: [String] = []
    }

    static func amounts(for ingredients: [String]) -> [AmountItem] {
        var items: [AmountItem] = ingredients.compactMap { line in
            guard let m = amountRE.firstMatch(in: line), !line.substring(m.range).trimmed.isEmpty else { return nil }
            let rest = (line as NSString).substring(from: m.range.upperBound)
            let name = rest.split(whereSeparator: { $0 == "," || $0 == "(" }).first.map(String.init)?.trimmed ?? ""
            let words = name.split(whereSeparator: \.isWhitespace).map { stem(String($0)) }.filter { $0.count > 2 && !notNames.contains($0) }
            guard var head = words.last else { return nil }
            // The main noun: "rice vinegar" is vinegar, "salmon fillets" is salmon.
            if pieces.contains(head), words.count > 1 { head = words[words.count - 2] }
            return AmountItem(amount: removeOf(line.substring(m.range).trimmed), words: words, head: head)
        }
        var counts: [String: Int] = [:]
        for item in items { counts[item.head, default: 0] += 1 }
        // On its own, only the main noun is trusted, and only if no other ingredient shares it.
        for index in items.indices {
            let head = items[index].head
            items[index].keys = counts[head] == 1 && !generic.contains(head) ? [head] : []
        }
        return items
    }

    /// Bold times and temperatures so they're easy to spot from across the kitchen.
    private static let highlightRE = NSRegularExpression(#"\d+(?:\.\d+)?\s*°\s*[FC]?|\b\d+(?:\.\d+)?(?:\s*(?:-|–|to)\s*\d+(?:\.\d+)?)?\s*(?:hours?|hrs?|minutes?|mins?|seconds?|secs?)\b"#, caseInsensitive: true)
    private static let spaceOnly = NSRegularExpression(#"^\s+$"#)

    private static func highlighted(_ text: String) -> AttributedString {
        var result = AttributedString()
        var position = 0
        for m in highlightRE.allMatches(in: text) {
            result += AttributedString(text.substring(NSRange(location: position, length: m.range.location - position)))
            var bold = AttributedString(text.substring(m.range))
            bold.inlinePresentationIntent = .stronglyEmphasized
            result += bold
            position = m.range.upperBound
        }
        result += AttributedString((text as NSString).substring(from: position))
        return result
    }

    /// One step with amounts added where each ingredient is first used ("Boil the rigatoni (8 oz)"),
    /// scaled with the servings. Pass the same `measured` set for every step of a recipe, in
    /// order, so each ingredient's amount shows only once.
    static func step(_ step: String, items: [AmountItem], factor: Double = 1, measured: inout Set<Int>) -> AttributedString {
        struct Token { let start: Int; let end: Int; let stem: String }
        struct Mark { let at: Int; let cut: Int; let text: String; let space: Bool }
        let tokens = wordRE.allMatches(in: step).map { Token(start: $0.range.location, end: $0.range.upperBound, stem: stem(step.substring($0.range))) }
        var used = Set<Int>()
        var marks: [Mark] = []

        for (index, item) in items.enumerated() where !measured.contains(index) {
            // The full name first ("basmati rice"), then its main noun ("rice").
            var first = -1
            let k = item.words.count
            if k > 1, tokens.count >= k {
                for i in 0...(tokens.count - k) where first < 0 {
                    if item.words.indices.allSatisfy({ tokens[i + $0].stem == item.words[$0] && !used.contains(i + $0) }) { first = i }
                }
            }
            if first < 0 {
                first = tokens.indices.first { !used.contains($0) && item.keys.contains(tokens[$0].stem) } ?? -1
            }
            guard first >= 0 else { continue }
            let joined = { (a: Int, b: Int) in
                spaceOnly.matches(step.substring(NSRange(location: tokens[a].end, length: tokens[b].start - tokens[a].end)))
            }
            let describes = { (i: Int) in !used.contains(i) && (notNames.contains(tokens[i].stem) || item.words.contains(tokens[i].stem)) }
            // Take in describing words just before the name ("3 tbsp white miso").
            while first > 0, describes(first - 1), joined(first - 1, first) { first -= 1 }
            var last = first
            while last + 1 < tokens.count, !used.contains(last + 1), item.words.contains(tokens[last + 1].stem), joined(last, last + 1) { last += 1 }
            for i in first...last { used.insert(i) }
            measured.insert(index)

            let before = (step as NSString).substring(to: tokens[first].start)
            if let stated = statedRE.firstMatch(in: before) {
                let amount = before.substring(stated.range(at: 1))
                marks.append(Mark(at: tokens[first].start - stated.range.length, cut: stated.range(at: 1).length, text: scaleAmount(amount, factor: factor), space: false))
            } else {
                marks.append(Mark(at: tokens[last].end, cut: 0, text: "(\(scaleAmount(item.amount, factor: factor)))", space: true))
            }
        }

        var result = AttributedString()
        var position = 0
        for mark in marks.sorted(by: { $0.at < $1.at }) where mark.at >= position {
            result += highlighted(step.substring(NSRange(location: position, length: mark.at - position)))
            if mark.space { result += AttributedString(" ") }
            var amount = AttributedString(mark.text)
            amount.inlinePresentationIntent = .stronglyEmphasized
            amount.foregroundColor = .plumText
            result += amount
            position = mark.at + mark.cut
        }
        result += highlighted((step as NSString).substring(from: position))
        return result
    }

    /// Every step of a recipe with amounts, in order.
    static func steps(_ steps: [String], ingredients: [String], factor: Double = 1) -> [AttributedString] {
        let items = amounts(for: ingredients)
        var measured = Set<Int>()
        return steps.map { step($0, items: items, factor: factor, measured: &measured) }
    }

    // MARK: Timers

    private static let durationRE = NSRegularExpression(#"\b(\d+(?:\.\d+)?|an?|one)\s*(?:(?:-|–|to)\s*\d+(?:\.\d+)?\s*)?(hours?|hrs?|minutes?|mins?|seconds?|secs?)\b(?:\s*(?:and\s*)?(\d+)\s*(?:minutes?|mins?)\b)?"#, caseInsensitive: true)

    /// Seconds for the first time a step mentions ("1 hour 15 minutes", "8–10 min"), or 0.
    static func duration(in text: String) -> Int {
        guard let m = durationRE.firstMatch(in: text) else { return 0 }
        let count = Double(text.substring(m.range(at: 1))) ?? 1
        let unit = text.substring(m.range(at: 2)).lowercased().first
        let extraMinutes = Double(text.substring(m.range(at: 3))) ?? 0
        switch unit {
        case "h": return Int((count * 3600 + extraMinutes * 60).rounded())
        case "m": return Int((count * 60).rounded())
        default: return Int(count.rounded())
        }
    }

    /// 4500 → "1 hr 15 min".
    static func formatDuration(_ seconds: Int) -> String {
        let h = seconds / 3600, m = (seconds % 3600) / 60, s = seconds % 60
        return [h > 0 ? "\(h) hr" : nil, m > 0 ? "\(m) min" : nil, s > 0 ? "\(s) sec" : nil].compactMap(\.self).joined(separator: " ")
    }

    /// 125 → "02:05".
    static func clock(_ seconds: Int) -> String {
        let h = seconds / 3600, m = (seconds % 3600) / 60, s = seconds % 60
        return h > 0 ? String(format: "%d:%02d:%02d", h, m, s) : String(format: "%02d:%02d", m, s)
    }

    // MARK: Dietary flags

    private static let meat = #"chicken|beef|pork|bacon|ham|sausages?|lamb|turkey|duck|veal|prosciutto|pancetta|chorizo|salami|pepperoni|steaks?|anchov(?:y|ies)|fish|salmon|tuna|shrimp|prawns?|crab|lobster|clams?|mussels?|oysters?|scallops?|cod|tilapia|halibut|sardines?|gelatin|lard|bone broth"#
    private static let dairy = #"milk|butter|buttermilk|cheese|cream|yogh?urt|ricotta|parmesan|mozzarella|cheddar|ghee|feta|mascarpone|brie|whey|half-and-half|crème fraîche|creme fraiche|paneer|queso|oaxaca|monterey jack|gruy[eè]re|pecorino"#
    private static let eggs = #"eggs?|egg yolks?|egg whites?|mayonnaise|mayo"#
    private static let gluten = #"flour|wheat|bread|breadcrumbs|panko|pasta|spaghetti|linguine|fettuccine|penne|rigatoni|macaroni|noodles|couscous|barley|rye|semolina|farro|bulgur|soy sauce|beer|tortillas?|crackers|gnocchi|seitan|orzo"#
    private static let nuts = #"almonds?|walnuts?|pecans?|cashews?|pistachios?|hazelnuts?|peanuts?|macadamias?|pine nuts|nut butter|praline|marzipan|nutella"#
    // Phrases that contain a flagged word but are fine for that diet.
    private static let notMeat = #"(?:vegetable|mushroom) (?:broth|stock)|(?:vegan|plant-based|meatless) \w+"#
    private static let notDairy = #"(?:coconut|almond|oat|soy|rice|cashew) (?:milk|cream|yogh?urt|cheese)|(?:peanut|nut|almond|cocoa|apple|shea) butter|butternut|butter (?:beans?|lettuce)|cream of tartar|(?:vegan|dairy-free|plant-based) \w+"#
    private static let notEggs = #"eggplants?"#
    private static let notGluten = #"(?:rice|almond|coconut|corn|chickpea|oat|cassava|tapioca|buckwheat|potato) flour|cornflour|(?:rice|glass) noodles|(?:gluten-free|corn) \w+|tamari"#
    private static let notNuts = #"nutmeg|water chestnuts?|butternut|coconut|nut-free \w+"#

    private static func rule(for diet: Diet) -> (flag: String, avoid: String, fine: String) {
        switch diet {
        case .vegetarian: ("Not vegetarian", meat, notMeat)
        case .vegan: ("Not vegan", "\(meat)|\(dairy)|\(eggs)|honey", "\(notMeat)|\(notDairy)|\(notEggs)")
        case .glutenFree: ("Has gluten", gluten, notGluten)
        case .dairyFree: ("Has dairy", dairy, notDairy)
        case .nutFree: ("Has nuts", nuts, notNuts)
        }
    }

    private static func findWords(_ text: String, pattern: String) -> [String] {
        let re = NSRegularExpression(#"\b(?:\#(pattern))\b"#, caseInsensitive: true)
        var seen: [String] = []
        for m in re.allMatches(in: text) {
            let word = text.substring(m.range)
            if !seen.contains(word) { seen.append(word) }
        }
        return seen
    }

    struct DietFlag: Hashable {
        let flag: String
        let words: [String]

        var description: String {
            words.isEmpty ? flag : "\(flag) (\(words.prefix(3).joined(separator: ", ")))"
        }
    }

    /// Each of your dietary needs this recipe may not fit. Based on ingredient names only.
    static func dietaryFlags(ingredients: [String], dietary: Set<Diet>, other: String) -> [DietFlag] {
        let text = ingredients.joined(separator: "\n").lowercased()
        var flags: [DietFlag] = []
        for diet in Diet.allCases where dietary.contains(diet) {
            let rule = rule(for: diet)
            let fine = NSRegularExpression(rule.fine, caseInsensitive: true)
            let cleaned = fine.stringByReplacingMatches(in: text, range: NSRange(location: 0, length: text.nsLength), withTemplate: " ")
            let words = findWords(cleaned, pattern: rule.avoid)
            if !words.isEmpty { flags.append(DietFlag(flag: rule.flag, words: words)) }
        }
        for term in other.split(separator: ",").map({ String($0).trimmed.lowercased() }) where !term.isEmpty {
            if !findWords(text, pattern: NSRegularExpression.escapedPattern(for: term)).isEmpty {
                flags.append(DietFlag(flag: "Has \(term)", words: []))
            }
        }
        return flags
    }

    // MARK: Sorting lines

    enum LineKind: String, CaseIterable, Identifiable {
        case ingredient, step, skip

        var id: Self { self }

        var title: String {
            switch self {
            case .ingredient: "Ingredient"
            case .step: "Step"
            case .skip: "Skip"
            }
        }
    }

    struct SortedLine: Identifiable, Hashable {
        let id = UUID()
        var text: String
        var kind: LineKind
    }

    private static let emoji = NSRegularExpression(#"[\p{Extended_Pictographic}\x{FE0F}\x{200D}]"#)
    private static let bullet = NSRegularExpression(#"^[\s•·▪●◦*–—«»°-]+|^[□▢☐○]\s*"#)
    private static let ingredientsHeading = NSRegularExpression(#"^(ingredients?|you('ll| will)? need|what you('ll)? need|shopping list)\b[\s:!.-]*$"#, caseInsensitive: true)
    private static let stepsHeading = NSRegularExpression(#"^(instructions?|directions?|method|steps?|how to( make)?( it)?|preparation)\b[\s:!.-]*$"#, caseInsensitive: true)
    private static let notesHeading = NSRegularExpression(#"^(?:recipe )?(?:notes?|tips?|nutrition(?: facts| information| info)?|equipment|storage|video)\b[\s:]*$"#, caseInsensitive: true)
    private static let noise = NSRegularExpression(#"^(?:us customary|metric|\d(?:/\d)?x|(?:de)?select all|cook mode|prevent your screen from going dark|jump to (?:recipe|video)|print(?: recipe)?|pin(?: recipe)?|rate (?:this )?recipe|(?:view )?shopping list|ingredient substitutions?)$|^[#@]|link in (my )?bio|follow (me|for|along)|save (this|it|for later)|\bcomment\b|tag (a|someone|your)|share (this|with)|https?://|\bdm\b|full recipe|recipe (below|in)|\b(like|likes|views)\b.*\d|^\d[\d.,]*[km]?\s+(likes|views|comments)"#, caseInsensitive: true)
    private static let numbered = NSRegularExpression(#"^(?:step\s*)?\d{1,2}\s*[.):]\s+"#, caseInsensitive: true)
    private static let cookingVerb = NSRegularExpression(#"^(preheat|heat|add|mix|stir|whisk|combine|pour|place|put|bake|cook|boil|simmer|fry|saut[eé]|roast|grill|blend|fold|spread|let|remove|transfer|sprinkle|drizzle|season|serve|top|chop|slice|dice|mince|cut|toss|marinate|melt|beat|knead|roll|cover|chill|refrigerate|freeze|garnish|squeeze|drain|rinse|soak|bring|reduce|layer|assemble|wrap|flip|press|scoop|repeat|finish|start|then|next|once|while|after|in a|in the|toast|rub|scramble|whip|brush|grate|peel|crack)\b"#, caseInsensitive: true)
    private static let amountStart = NSRegularExpression(#"^(?:[\d½¼¾⅓⅔⅛]|(?:a|an|one|two|three|four|five|six|half|a few)\s+(?:cups?|tbsp|tablespoons?|tsp|teaspoons?|pounds?|lbs?|ounces?|oz|grams?|g|cloves?|cans?|pinch(?:es)?|handfuls?|bunch(?:es)?|slices?|large|medium|small|of)\b)"#, caseInsensitive: true)
    private static let servingsRE = NSRegularExpression(#"(?:^|[·|•,]\s*)(?:(?:serves|servings|makes|yields?)\s*:?\s*(\d+(?:\s*(?:-|to)\s*\d+)?)|(\d+(?:\s*(?:-|to)\s*\d+)?)\s+servings\b)"#, caseInsensitive: true)
    private static let timeRE = NSRegularExpression(#"(?:^|[·|•,]\s*)(?:(?:total|prep|cook|active)(?:\s+time)?\s*:|(?:total|prep|cook|active)\s+time\b|ready in|takes|time\s*:)\s*(?:about|around|just|only|under)?\s*(\d+\s*(?:min|minutes|mins|hrs?|hours?))\b"#, caseInsensitive: true)
    private static let hasText = NSRegularExpression(#"[a-z0-9½¼¾]"#, caseInsensitive: true)
    private static let whitespace = NSRegularExpression(#"\s+"#)

    private static func replace(_ re: NSRegularExpression, in text: String, with template: String) -> String {
        re.stringByReplacingMatches(in: text, range: NSRange(location: 0, length: text.nsLength), withTemplate: template)
    }

    /// Every line with a first guess at its kind. Headings like "Ingredients:" set the kind
    /// for the lines after them; amounts, numbers, and cooking verbs decide the rest.
    static func sortLines(_ text: String) -> [SortedLine] {
        var section: LineKind?
        return text.components(separatedBy: .newlines).compactMap { raw in
            var line = replace(emoji, in: raw, with: " ")
            line = replace(bullet, in: line, with: "")
            line = replace(whitespace, in: line, with: " ").trimmed
            guard hasText.matches(line) else { return nil }
            let kind: LineKind
            if ingredientsHeading.matches(line) {
                section = .ingredient
                kind = .skip
            } else if stepsHeading.matches(line) {
                section = .step
                kind = .skip
            } else if notesHeading.matches(line) {
                section = nil
                kind = .skip
            } else if noise.matches(line) || servingsRE.matches(line) || timeRE.matches(line) {
                kind = .skip
            } else if numbered.matches(line) || cookingVerb.matches(line) {
                kind = .step
            } else if amountStart.matches(line) {
                kind = section == .step ? .step : .ingredient
            } else if let section {
                kind = section
            } else {
                kind = line.count > 60 ? .step : .skip
            }
            // Numbered steps lose their numbers; the app numbers them itself.
            if kind == .step { line = replace(numbered, in: line, with: "") }
            return SortedLine(text: line, kind: kind)
        }
    }

    /// "Serves 4" or "4 servings" in the text, as a yield.
    /// They count at the start of a line or after a separator, so a step like
    /// "Cook for 10 minutes" isn't mistaken for the total time.
    static func guessYield(_ text: String) -> String? {
        for line in text.components(separatedBy: .newlines) {
            guard let m = servingsRE.firstMatch(in: line) else { continue }
            let value = m.range(at: 1).location != NSNotFound ? line.substring(m.range(at: 1)) : line.substring(m.range(at: 2))
            return "\(value) servings"
        }
        return nil
    }

    /// "Ready in 20 minutes" in the text, as a total time.
    static func guessTime(_ text: String) -> String? {
        for line in text.components(separatedBy: .newlines) {
            if let m = timeRE.firstMatch(in: line) { return line.substring(m.range(at: 1)) }
        }
        return nil
    }

    /// A recipe from sorted lines. A short first skipped line is taken as the name.
    static func recipe(from lines: [SortedLine], title: String, source: SourceType, rawText: String) -> RecipeData {
        let ingredients = lines.filter { $0.kind == .ingredient }.map(\.text)
        let steps = lines.filter { $0.kind == .step }.map(\.text)
        var data = RecipeData(title: title.trimmed.isEmpty ? "Untitled recipe" : title.trimmed, source: source)
        if !ingredients.isEmpty { data.ingredientGroups = [IngredientGroup(name: "", items: ingredients)] }
        if !steps.isEmpty { data.stepGroups = [StepGroup(name: "", steps: steps)] }
        if let yield = guessYield(rawText) { data.yield = yield }
        if let time = guessTime(rawText) { data.totalTime = time }
        return data
    }

    /// A short line that isn't an ingredient or step, to suggest as the recipe's name.
    static func guessTitle(_ lines: [SortedLine]) -> String {
        lines.first { $0.kind == .skip && $0.text.count <= 60 && !ingredientsHeading.matches($0.text) && !stepsHeading.matches($0.text) && !noise.matches($0.text) }?.text ?? ""
    }
}
