import Foundation
import SwiftData

// The samples from the web app: made-up home cooks, their recipes, the groups you can join,
// the posts in the feed, the dinners they host and a few messages. Nothing here is a real
// person. Neighbor recipes ship with the app; the rest is seeded into SwiftData once.
enum SampleData {
    // MARK: Neighbor recipes (samples.js)

    private static func g(_ name: String, _ items: [String]) -> IngredientGroup { IngredientGroup(name: name, items: items) }

    private static func r(
        _ id: String, _ title: String, by: String, minutes: Int, prep: String, cook: String, serves: Int = 4,
        tags: [String], level: String? = nil, from: SourceType = .typed, description: String, note: String? = nil,
        ingredients: [IngredientGroup], steps: [String]
    ) -> RecipeData {
        RecipeData(
            title: title, summary: description, author: People.person(by).full, yield: "\(serves) servings",
            totalTime: RecipeText.formatDuration(minutes * 60), prepTime: prep, cookTime: cook,
            level: level ?? (minutes <= 30 ? "Easy" : minutes <= 60 ? "Medium" : "Project"),
            ingredientGroups: ingredients, stepGroups: [StepGroup(name: "", steps: steps)],
            tips: note.map { [$0] } ?? [], tags: tags, source: from, sampleID: id
        )
    }

    static let neighborRecipes: [RecipeData] = [
        r("n-spaghetti-pomodoro", "Spaghetti Pomodoro", by: "maya", minutes: 25, prep: "5 min", cook: "20 min", tags: ["Italian", "Dinner"], from: .photo,
          description: "A bright weeknight tomato sauce that tastes like it simmered all afternoon.",
          note: "Use the best canned tomatoes you can find. They do all the work here.",
          ingredients: [g("For the pasta", ["400 g spaghetti", "1 tbsp kosher salt, for the pasta water"]),
                        g("For the sauce", ["3 tbsp olive oil", "4 cloves garlic, thinly sliced", "28 oz can whole San Marzano tomatoes", "½ tsp red pepper flakes", "1 handful fresh basil leaves", "grated parmesan, to serve"])],
          steps: ["Bring a large pot of water to a boil and salt it generously.",
                  "Warm the olive oil in a wide pan over medium heat. Add the garlic and pepper flakes and cook until fragrant, about 1 min.",
                  "Crush the tomatoes by hand into the pan. Simmer, stirring now and then, until thick and glossy, about 15 min.",
                  "Cook the spaghetti until just shy of al dente, about 9 min. Save a cup of pasta water, then drain.",
                  "Toss the pasta in the sauce with a splash of pasta water. Tear in the basil and finish with parmesan."]),
        r("n-grandmas-meatballs", "Grandma's Meatballs", by: "maya", minutes: 30, prep: "10 min", cook: "20 min", tags: ["Italian", "Family recipe"], from: .photo,
          description: "Soft, garlicky meatballs from a handwritten card. Double the batch and freeze half.",
          note: "A splash of milk in the breadcrumbs is what keeps them tender.",
          ingredients: [g("", ["1 lb ground beef", "½ cup breadcrumbs", "1 egg", "3 tbsp milk", "2 cloves garlic, minced", "1 handful parmesan, grated"])],
          steps: ["Gently mix the beef, breadcrumbs, egg, milk, garlic and parmesan in a bowl.", "Roll into 1½-inch balls and set them on a lined baking sheet.", "Bake at 400°F until browned and cooked through, about 20 min."]),
        r("n-street-tacos", "Street Tacos", by: "priya", minutes: 20, prep: "10 min", cook: "10 min", tags: ["Mexican", "Dinner"],
          description: "Charred chicken thighs, warm corn tortillas and a quick onion-cilantro topping.",
          ingredients: [g("", ["1 lb boneless chicken thighs", "2 tsp chili powder", "1 tsp cumin", "1 lime, juiced", "12 small corn tortillas", "½ white onion, finely diced", "1 handful cilantro, chopped"])],
          steps: ["Toss the chicken with the chili powder, cumin, lime juice and a big pinch of salt.", "Sear in a hot skillet until charred and cooked through, about 8 min. Rest, then chop.", "Warm the tortillas in the same pan and pile on chicken, onion and cilantro."]),
        r("n-miso-ramen", "Miso Ramen", by: "ken", minutes: 40, prep: "10 min", cook: "30 min", serves: 2, tags: ["Japanese", "Dinner"],
          description: "A rich, nutty miso broth that comes together faster than takeout.",
          ingredients: [g("", ["4 cups chicken stock", "3 tbsp white miso", "1 tbsp tahini", "2 cloves garlic, grated", "2 portions ramen noodles", "2 soft-boiled eggs", "2 scallions, sliced"])],
          steps: ["Warm the stock with the garlic until steaming.", "Whisk the miso and tahini with a ladle of stock, then stir it back into the pot. Keep it below a boil for 10 min.", "Cook the noodles for 3 min, drain, and divide between bowls.", "Pour over the broth and top with halved eggs and scallions."]),
        r("n-lemon-orzo", "Lemon Orzo", by: "maya", minutes: 15, prep: "5 min", cook: "10 min", tags: ["Italian", "Side"],
          description: "Buttery, lemony orzo with peas. A side that wants to be dinner.",
          ingredients: [g("", ["1½ cups orzo", "2 tbsp butter", "1 lemon, zested and juiced", "1 cup frozen peas", "½ cup parmesan, grated"])],
          steps: ["Cook the orzo in salted water until tender, about 8 min. Add the peas for the last minute.", "Drain, then stir in the butter, lemon zest, juice and parmesan."]),
        r("n-harvest-salad", "Harvest Salad", by: "priya", minutes: 10, prep: "10 min", cook: "0 min", tags: ["Salad", "Lunch"],
          description: "Crisp apples, toasted pecans and sharp cheddar with a maple vinaigrette.",
          ingredients: [g("", ["6 cups mixed greens", "1 apple, thinly sliced", "½ cup toasted pecans", "2 oz sharp cheddar, crumbled", "3 tbsp olive oil", "1 tbsp maple syrup", "1 tbsp cider vinegar"])],
          steps: ["Whisk the oil, maple syrup and vinegar with a pinch of salt.", "Toss the greens, apple, pecans and cheddar with the dressing just before serving."]),
        r("n-garlic-butter-shrimp", "Garlic Butter Shrimp", by: "leo", minutes: 18, prep: "8 min", cook: "10 min", serves: 2, tags: ["Seafood", "Dinner"],
          description: "Shrimp in a glossy garlic butter. Have bread ready for the pan.",
          ingredients: [g("", ["1 lb shrimp, peeled", "3 tbsp butter", "5 cloves garlic, minced", "½ tsp red pepper flakes", "1 lemon, juiced", "2 tbsp parsley, chopped"])],
          steps: ["Melt the butter in a skillet over medium heat and cook the garlic and pepper flakes for 1 min.", "Add the shrimp and cook until pink, about 2 min per side.", "Squeeze over the lemon and scatter the parsley."]),
        r("n-mango-lassi", "Mango Lassi", by: "priya", minutes: 5, prep: "5 min", cook: "0 min", serves: 2, tags: ["Indian", "Drink"],
          description: "Cold, creamy and gone in a minute.",
          ingredients: [g("", ["1 cup mango pulp", "1 cup plain yogurt", "½ cup cold milk", "1 tbsp honey", "1 pinch ground cardamom"])],
          steps: ["Blend everything until smooth.", "Pour over ice and dust with a little more cardamom."]),
        r("n-caprese-salad", "Caprese Salad", by: "maya", minutes: 10, prep: "10 min", cook: "0 min", tags: ["Italian", "Side"],
          description: "Only worth making with ripe summer tomatoes, and then worth making every day.",
          ingredients: [g("", ["3 ripe tomatoes, sliced", "8 oz fresh mozzarella, sliced", "1 handful basil leaves", "2 tbsp olive oil", "flaky salt, to finish"])],
          steps: ["Layer the tomatoes, mozzarella and basil on a platter.", "Drizzle with the olive oil and finish with flaky salt and black pepper."]),
        r("n-penne-vodka", "Penne alla Vodka", by: "maya", minutes: 25, prep: "5 min", cook: "20 min", tags: ["Italian", "Dinner"],
          description: "Silky, blush-pink sauce with a little heat.",
          ingredients: [g("", ["1 lb penne", "2 tbsp butter", "1 shallot, minced", "3 tbsp tomato paste", "¼ cup vodka", "¾ cup heavy cream", "½ cup parmesan, grated"])],
          steps: ["Cook the penne in salted water, about 11 min. Save a cup of pasta water.", "Melt the butter and soften the shallot. Stir in the tomato paste and cook until brick red, about 3 min.", "Add the vodka and let it bubble off, then stir in the cream.", "Toss in the pasta, parmesan and enough pasta water to make it glossy."]),
        r("n-thai-basil-chicken", "Thai Basil Chicken", by: "leo", minutes: 20, prep: "8 min", cook: "12 min", serves: 2, tags: ["Thai", "Dinner"],
          description: "Pad krapow: spicy, salty, a little sweet, on rice with a crispy egg.",
          ingredients: [g("", ["1 lb ground chicken", "4 cloves garlic, minced", "2 Thai chilies, sliced", "1 tbsp oyster sauce", "1 tbsp soy sauce", "1 tsp sugar", "1 big handful Thai basil"])],
          steps: ["Stir-fry the garlic and chilies in a hot wok with a little oil for 30 seconds.", "Add the chicken and cook, breaking it up, until browned, about 6 min.", "Stir in the oyster sauce, soy sauce and sugar, then fold in the basil until wilted."]),
        r("n-bibimbap", "Bibimbap", by: "ken", minutes: 30, prep: "15 min", cook: "15 min", serves: 2, tags: ["Korean", "Dinner"],
          description: "A bowl of rice with whatever vegetables you have, a fried egg and plenty of gochujang.",
          ingredients: [g("", ["2 cups cooked rice", "1 carrot, julienned", "2 cups spinach", "1 zucchini, julienned", "2 eggs", "2 tbsp gochujang", "1 tbsp sesame oil"])],
          steps: ["Sauté each vegetable separately with a pinch of salt, about 2 min each.", "Fry the eggs sunny side up.", "Divide the rice into bowls, arrange the vegetables on top, add an egg, and finish with gochujang and sesame oil."]),
        r("n-butter-chicken", "Butter Chicken", by: "priya", minutes: 45, prep: "15 min", cook: "30 min", tags: ["Indian", "Dinner"],
          description: "Tender chicken in a creamy, gently spiced tomato sauce.",
          ingredients: [g("", ["1½ lb chicken thighs, cubed", "½ cup plain yogurt", "2 tsp garam masala", "3 tbsp butter", "1 onion, finely chopped", "1 tbsp grated ginger", "14 oz can tomato puree", "½ cup heavy cream"])],
          steps: ["Marinate the chicken in the yogurt and half the garam masala for at least 15 min.", "Sear the chicken in a hot pan until browned and set aside.", "Melt the butter and cook the onion and ginger until soft, about 8 min. Add the tomato puree and the rest of the garam masala and simmer 10 min.", "Stir in the cream and chicken and simmer until cooked through, about 10 min."]),
        r("n-dal-tadka", "Dal Tadka", by: "priya", minutes: 40, prep: "5 min", cook: "35 min", tags: ["Indian", "Dinner"],
          description: "Comforting yellow lentils finished with sizzling spiced ghee.",
          ingredients: [g("", ["1 cup yellow lentils, rinsed", "4 cups water", "½ tsp turmeric", "2 tbsp ghee", "1 tsp cumin seeds", "3 cloves garlic, sliced", "1 dried red chili"])],
          steps: ["Simmer the lentils with the water and turmeric until soft, about 30 min. Season with salt.", "Heat the ghee and fry the cumin, garlic and chili until golden, about 1 min.", "Pour the sizzling ghee over the dal and serve with rice."]),
        r("n-pasta-e-fagioli", "Pasta e Fagioli", by: "maya", minutes: 45, prep: "10 min", cook: "35 min", serves: 6, tags: ["Italian", "Soup"],
          description: "Pasta and bean soup, thick enough to stand a spoon in.",
          ingredients: [g("", ["2 tbsp olive oil", "1 onion, diced", "2 carrots, diced", "2 cloves garlic, minced", "14 oz can cannellini beans", "14 oz can crushed tomatoes", "6 cups chicken stock", "1 cup ditalini"])],
          steps: ["Soften the onion and carrots in the olive oil, about 8 min. Add the garlic for 1 min.", "Add the beans, tomatoes and stock and simmer 15 min.", "Stir in the ditalini and cook until tender, about 10 min."]),
        r("n-apple-pie", "Apple Pie", by: "maya", minutes: 90, prep: "30 min", cook: "60 min", serves: 8, tags: ["American", "Dessert"],
          description: "Flaky crust, barely sweet apples, and a crackly sugar top.",
          ingredients: [g("", ["2 pie crusts", "6 apples, peeled and sliced", "½ cup sugar", "2 tbsp flour", "1 tsp cinnamon", "1 tbsp lemon juice", "1 egg, beaten"])],
          steps: ["Toss the apples with the sugar, flour, cinnamon and lemon juice.", "Fill the bottom crust, cover with the top crust, crimp, and cut a few vents.", "Brush with egg and bake at 400°F until deep golden, about 60 min. Cool before slicing."]),
        r("n-focaccia", "Focaccia", by: "leo", minutes: 120, prep: "20 min", cook: "25 min", serves: 8, tags: ["Italian", "Bread"],
          description: "Dimpled, olive-oily, crisp underneath. Mostly waiting.",
          ingredients: [g("", ["4 cups bread flour", "2 cups warm water", "2 tsp instant yeast", "2 tsp salt", "½ cup olive oil", "flaky salt, to finish"])],
          steps: ["Mix the flour, water, yeast and salt into a shaggy dough. Cover and rise until doubled, about 90 min.", "Pour half the olive oil into a sheet pan, add the dough and stretch it to the corners.", "Dimple with oiled fingers, drizzle with the rest of the oil and sprinkle flaky salt.", "Bake at 450°F until golden, about 25 min."]),
        r("n-beef-ragu", "Slow Beef Ragù", by: "ken", minutes: 180, prep: "20 min", cook: "160 min", serves: 6, tags: ["Italian", "Dinner"],
          description: "A Sunday-afternoon braise that falls apart into the sauce.",
          ingredients: [g("", ["2 lb beef chuck, in large pieces", "2 tbsp olive oil", "1 onion, diced", "2 carrots, diced", "1 cup red wine", "28 oz can crushed tomatoes", "1 lb pappardelle"])],
          steps: ["Brown the beef well in the olive oil and set aside.", "Soften the onion and carrots, then pour in the wine and let it reduce by half.", "Add the tomatoes and beef, cover, and simmer gently until the beef shreds, about 150 min.", "Shred the beef into the sauce and toss with cooked pappardelle."]),
        r("n-shakshuka", "Shakshuka", by: "leo", minutes: 30, prep: "10 min", cook: "20 min", serves: 3, tags: ["Middle Eastern", "Brunch"],
          description: "Eggs poached in a smoky pepper and tomato sauce.",
          ingredients: [g("", ["2 tbsp olive oil", "1 onion, sliced", "1 red pepper, sliced", "2 tsp smoked paprika", "28 oz can crushed tomatoes", "6 eggs", "1 handful feta, crumbled"])],
          steps: ["Soften the onion and pepper in the olive oil, about 8 min. Stir in the paprika.", "Add the tomatoes and simmer until thick, about 8 min.", "Make six wells, crack in the eggs, cover and cook until the whites set, about 5 min. Top with feta."]),
        r("n-chana-masala", "Chana Masala", by: "priya", minutes: 35, prep: "10 min", cook: "25 min", tags: ["Indian", "Dinner"],
          description: "Tangy, spiced chickpeas that taste better the next day.",
          ingredients: [g("", ["2 tbsp oil", "1 onion, finely chopped", "1 tbsp grated ginger", "2 tsp garam masala", "14 oz can crushed tomatoes", "2 cans chickpeas, drained", "1 lemon, juiced"])],
          steps: ["Cook the onion and ginger in the oil until golden, about 10 min.", "Stir in the garam masala, then the tomatoes and chickpeas. Simmer 15 min.", "Finish with the lemon juice and plenty of salt."]),
        r("n-okonomiyaki", "Okonomiyaki", by: "ken", minutes: 30, prep: "15 min", cook: "15 min", serves: 2, tags: ["Japanese", "Dinner"],
          description: "Savory cabbage pancakes with all the sauces.",
          ingredients: [g("", ["1 cup flour", "⅔ cup water", "2 eggs", "4 cups cabbage, finely shredded", "2 scallions, sliced", "2 tbsp okonomiyaki sauce", "2 tbsp kewpie mayo"])],
          steps: ["Whisk the flour, water and eggs, then fold in the cabbage and scallions.", "Cook two thick pancakes in an oiled pan over medium heat, about 6 min per side.", "Top with the sauce and mayo."]),
        r("n-miso-salmon", "Miso Glazed Salmon", by: "ken", minutes: 20, prep: "5 min", cook: "15 min", tags: ["Japanese", "Dinner"],
          description: "Sweet-salty glaze that caramelizes under the broiler.",
          ingredients: [g("", ["4 salmon fillets", "3 tbsp white miso", "1 tbsp honey", "1 tbsp rice vinegar", "1 tsp sesame oil"])],
          steps: ["Whisk the miso, honey, vinegar and sesame oil.", "Spread over the salmon and broil until caramelized and just cooked, about 8 min."]),
        r("n-sheet-pan-fajitas", "Sheet-Pan Fajitas", by: "priya", minutes: 25, prep: "10 min", cook: "15 min", tags: ["Mexican", "Dinner"],
          description: "Everything on one pan, straight into warm tortillas.",
          ingredients: [g("", ["1 lb chicken breast, sliced", "3 bell peppers, sliced", "1 onion, sliced", "2 tbsp olive oil", "2 tsp fajita seasoning", "8 flour tortillas"])],
          steps: ["Toss the chicken, peppers and onion with the oil and seasoning on a sheet pan.", "Roast at 425°F until charred at the edges, about 15 min.", "Pile into warm tortillas."]),
        r("n-tiramisu", "Tiramisu", by: "leo", minutes: 30, prep: "30 min", cook: "0 min", serves: 8, tags: ["Italian", "Dessert"], level: "Medium",
          description: "Coffee-soaked ladyfingers and mascarpone cream. Best made the night before.",
          ingredients: [g("", ["4 egg yolks", "½ cup sugar", "16 oz mascarpone", "1 cup heavy cream", "1½ cups strong coffee, cooled", "24 ladyfingers", "2 tbsp cocoa powder"])],
          steps: ["Whisk the yolks and sugar until pale, then fold in the mascarpone.", "Whip the cream to soft peaks and fold it in.", "Dip the ladyfingers in coffee and layer with the cream, twice.", "Dust with cocoa and chill at least 4 hours."]),
    ]

    static func neighborRecipe(_ id: String) -> RecipeData? {
        neighborRecipes.first { $0.sampleID == id }
    }

    // MARK: Groups (community.js)

    private static func groups() -> [CookingGroup] {
        [
            CookingGroup(key: "weeknight", name: "Tuesday Night Pasta Club", about: "Six friends, one rule: dinner in 30 minutes or we order pizza.", members: 2140, isJoined: true),
            CookingGroup(key: "tamales", name: "The Tamalada Crew", about: "Every December we make about 400 tamales and argue about the masa.", members: 860, isJoined: true),
            CookingGroup(key: "baking", name: "Carbs & Confessions", about: "Bread wins, bread fails, and the occasional cake emergency.", members: 1730, isJoined: true),
            CookingGroup(key: "northside-potluck", name: "First Sunday Potluck", about: "Blankets, the big park table, and whatever you're proudest of this month.", area: "North Boulder", distance: 0.4, members: 38),
            CookingGroup(key: "campus-kitchen", name: "Rice Cooker Roommates", about: "Feeding ourselves on a student budget, one rice cooker at a time.", area: "The Hill", distance: 0.7, members: 203),
            CookingGroup(key: "sourdough-swap", name: "Starter Pack", about: "We trade starters, loaves and sourdough pep talks.", area: "Whittier", distance: 0.9, members: 54),
            CookingGroup(key: "market-cooks", name: "Saturday Market Haul", about: "Show us what you grabbed at the farmers market, then what you made of it.", area: "Downtown", distance: 1.1, members: 112),
            CookingGroup(key: "soup-circle", name: "The Soup Group Chat", about: "One big pot every Sunday, passed around the block. Bring your own bowl.", area: "Mapleton Hill", distance: 1.6, members: 27),
            CookingGroup(key: "supper-club", name: "Passport Supper Club", about: "A new country every month. Last time: Georgia (the country, not the state).", area: "Table Mesa", distance: 2.3, members: 46),
        ]
    }

    // MARK: Posts (community.js)

    private static func posts(now: Date) -> [Post] {
        let ago = { (hours: Double) in now.addingTimeInterval(-hours * 3600) }
        let c = { (name: String, text: String, hours: Double) in PostComment(authorName: name, isMine: false, text: text, createdAt: ago(hours)) }
        let shared = { (title: String, author: String, description: String, yield: String, time: String, items: [String], steps: [String], tips: [String], tags: [String]) in
            RecipeData(title: title, summary: description, author: author, yield: yield, totalTime: time,
                       ingredientGroups: [IngredientGroup(name: "", items: items)], stepGroups: [StepGroup(name: "", steps: steps)],
                       tips: tips, tags: tags, source: .community)
        }
        return [
            Post(authorName: "Elena Marsh", isMine: false, groupKey: "weeknight", kind: .recipe,
                 caption: "This has been on repeat at our house. The two minutes under the broiler at the end are what give the glaze its color, so keep an eye on it.",
                 recipe: shared("Miso Butter Salmon", "Elena Marsh", "Sweet, salty, glazed salmon in 25 minutes.", "4 servings", "25 min",
                                ["4 salmon fillets (about 6 oz each)", "3 tbsp white miso", "2 tbsp butter, softened", "1 tbsp honey", "1 tbsp rice vinegar", "1 tsp grated fresh ginger", "2 scallions, thinly sliced"],
                                ["Heat the oven to 425°F and line a sheet pan with foil.",
                                 "Mash 3 tbsp white miso, 2 tbsp butter, 1 tbsp honey, 1 tbsp rice vinegar, and 1 tsp ginger into a smooth paste.",
                                 "Pat 4 salmon fillets dry, set them skin side down on the pan, and spread the miso butter over the tops.",
                                 "Bake for 10 minutes, then switch to broil for 2 minutes, until the glaze is browned in spots.",
                                 "Top with 2 sliced scallions and serve over rice."],
                                ["Pat the salmon completely dry so the glaze sticks and the fish roasts instead of steaming."], ["salmon", "weeknight"]),
                 likes: 64, isSample: true, createdAt: ago(2),
                 comments: [c("Priya Shah", "Made this last night. My kids don't usually eat fish, and they asked for seconds.", 1.5),
                            c("Elena Marsh", "So glad to hear it. White miso works best here; red miso gets too salty under the broiler.", 1.2),
                            c("Tom Brennan", "Worked well with arctic char too. I cut the bake to 8 minutes since the fillets were thinner.", 0.7),
                            c("Aiko Tanaka", "A few drops of toasted sesame oil in the paste is nice if you have it.", 0.2)]),
            Post(authorName: "Daniel Okafor", isMine: false, groupKey: "weeknight", kind: .text,
                 caption: "What do you cook on nights when you have 20 minutes and not much energy? I'm looking for a few dependable meals to keep in rotation.",
                 likes: 23, isSample: true, createdAt: ago(5),
                 comments: [c("Marcus Webb", "Fried rice. Day-old rice, frozen peas, two eggs, and soy sauce. About ten minutes start to finish.", 4.5),
                            c("Hannah Cole", "Quesadillas with whatever beans and cheese are in the fridge, plus a bagged salad.", 4),
                            c("Elena Marsh", "Eggs on toast with some sautéed greens. Not fancy, but it's a real meal.", 3)]),
            Post(authorName: "Rosa Delgado", isMine: false, groupKey: "tamales", kind: .made,
                 caption: "Made these with my mom this weekend. We used vegetable shortening instead of lard to keep them vegetarian, and the masa still came out light and tender.",
                 recipe: shared("Rajas con Queso Tamales", "Rosa Delgado", "Roasted poblano strips and melting cheese in soft masa.", "24 tamales", "3 hr",
                                ["30 dried corn husks", "1 cup vegetable shortening", "4 cups masa harina", "2 tsp baking powder", "1½ tsp salt", "3 cups warm vegetable broth", "4 poblano peppers, roasted, peeled, and cut into strips", "8 oz Oaxaca or Monterey Jack cheese, cut into sticks"],
                                ["Soak 30 corn husks in hot water for 30 minutes, until soft.",
                                 "Beat 1 cup shortening until light and fluffy, about 3 minutes.",
                                 "Mix in 4 cups masa harina, 2 tsp baking powder, and 1½ tsp salt, then beat in 3 cups broth a little at a time until the dough is soft, like thick hummus.",
                                 "Spread 2 tbsp of masa on each husk, add a few poblano strips and a stick of cheese, then fold and stand them upright in a steamer.",
                                 "Steam, covered, for 1 hour 15 minutes, until the masa pulls away cleanly from the husk."],
                                [], ["tamales", "vegetarian"]),
                 rating: 5, likes: 41, isSample: true, createdAt: ago(26),
                 comments: [c("Lucia Herrera", "These look beautiful. Did you add anything to the rajas?", 20),
                            c("Rosa Delgado", "A spoonful of salsa verde in each one. It keeps the filling from drying out.", 18)]),
            Post(authorName: "Marcus Webb", isMine: false, groupKey: "weeknight", kind: .recipe,
                 caption: "One pan and no boiling. The gnocchi go in straight from the package and crisp up in the oven. It's been in our weekly rotation for months.",
                 recipe: shared("Sheet-Pan Gnocchi with Sausage and Peppers", "Marcus Webb", "Crisp gnocchi, sausage, and peppers roasted on a single pan.", "4 servings", "30 min",
                                ["1 lb shelf-stable potato gnocchi", "1 lb Italian sausage links, cut into 1-inch pieces", "2 bell peppers, cut into strips", "1 red onion, cut into wedges", "2 tbsp olive oil", "1 tsp dried oregano", "½ tsp salt", "¼ cup grated parmesan"],
                                ["Heat the oven to 450°F.",
                                 "Toss 1 lb gnocchi (straight from the package), the sausage, peppers, and onion with 2 tbsp olive oil, 1 tsp oregano, and ½ tsp salt on a sheet pan.",
                                 "Spread everything out in a single layer so it browns instead of steaming. Use two pans if it's crowded.",
                                 "Roast for 20 minutes, stirring halfway, until the gnocchi are crisp and the sausage is cooked through.",
                                 "Sprinkle with ¼ cup parmesan and serve."],
                                ["Shelf-stable gnocchi crisp up better in the oven than fresh or frozen."], ["sheet pan", "weeknight"]),
                 likes: 88, isSample: true, createdAt: ago(48),
                 comments: [c("Nadia Rahman", "Tried it with chicken sausage and it was great. Making it again this week.", 40)]),
            Post(authorName: "Lucia Herrera", isMine: false, groupKey: "tamales", kind: .recipe,
                 caption: "We're having a tamalada this Saturday. Here's the red chile pork filling I make every year; this batch is enough for about four dozen.",
                 recipe: shared("Red Chile Pork Filling", "Lucia Herrera", "Slow-simmered pork in a smooth guajillo and ancho chile sauce.", "Enough for 48 tamales", "2 hr 30 min",
                                ["3 lb pork shoulder, cut into 3 pieces", "1 onion, halved", "4 garlic cloves", "2 tsp salt", "8 dried guajillo chiles, stemmed and seeded", "2 dried ancho chiles, stemmed and seeded", "1 tsp ground cumin", "1 tsp dried Mexican oregano"],
                                ["Cover 3 lb pork, the onion, 2 of the garlic cloves, and 2 tsp salt with water in a large pot. Simmer, partly covered, for 2 hours, until the pork is tender.",
                                 "Toast the chiles in a dry pan for about 30 seconds per side, then soak them in hot water for 20 minutes.",
                                 "Blend the chiles with 1 cup of the pork broth, the other 2 garlic cloves, 1 tsp cumin, and 1 tsp oregano until smooth. Strain the sauce.",
                                 "Shred the pork, then simmer it in the chile sauce for 15 minutes, until thick.",
                                 "Save the leftover broth for the masa."],
                                ["The leftover broth gives the masa much more flavor than water."], ["tamales", "pork"]),
                 likes: 37, isSample: true, createdAt: ago(72),
                 comments: [c("Rosa Delgado", "Count us in. We'll bring a batch of the rajas tamales.", 60)]),
            Post(authorName: "Margaret Doyle", isMine: false, groupKey: "baking", kind: .recipe,
                 caption: "My go-to banana bread. Letting it finish cooling on a rack instead of in the pan keeps the bottom from going soggy.",
                 recipe: shared("Banana Bread", "Margaret Doyle", "Moist in the middle, with a golden crust.", "1 loaf", "1 hr 10 min",
                                ["½ cup butter, melted", "3 very ripe bananas", "⅔ cup brown sugar", "2 eggs", "1 tsp vanilla", "1¾ cups flour", "1 tsp baking soda", "½ tsp salt"],
                                ["Heat the oven to 350°F and grease a loaf pan well, corners included.",
                                 "Mash 3 bananas, then whisk in ½ cup melted butter, ⅔ cup brown sugar, 2 eggs, and 1 tsp vanilla.",
                                 "Fold in 1¾ cups flour, 1 tsp baking soda, and ½ tsp salt until just combined. A few lumps are fine; overmixing makes it tough.",
                                 "Pour into the pan and bake for 55 minutes, until a skewer comes out clean.",
                                 "Cool in the pan for 10 minutes, then turn it out onto a rack so the bottom doesn't steam."],
                                ["Use bananas with plenty of brown spots; they're sweeter and more fragrant."], ["baking", "banana bread"]),
                 likes: 52, isSample: true, createdAt: ago(96),
                 comments: [c("Ben Adler", "I swapped half the flour for whole wheat and it still came out tender.", 90),
                            c("Margaret Doyle", "Good to know. I'll try that next time.", 88)]),
        ]
    }

    // MARK: Dinner parties (samples.js)

    /// A sample dinner dated by weekday (0 = Sunday), `weeks` from the next one.
    private static func dinner(_ key: String, weekday: Int, weeks: Int = 0, hour: Int, minute: Int = 0, build: () -> DinnerParty) -> DinnerParty {
        let party = build()
        party.isSample = true
        party.sampleWeekday = weekday
        party.sampleWeeks = weeks
        party.sampleHour = hour
        party.sampleMinute = minute
        party.refreshSampleDate()
        return party
    }

    private static func dinners() -> [DinnerParty] {
        [
            dinner("e-backyard-bbq", weekday: 6, hour: 19) {
                DinnerParty(key: "e-backyard-bbq", title: "Backyard BBQ", hostID: "maya", date: .now, area: "Whittier", location: "Maya's backyard", seats: 10,
                            going: ["leo", "priya", "jordan", "theo", "sam", "ken", "ana"], style: .potluck, tags: ["Potluck", "Bring a side", "Outdoors"], theme: "Backyard BBQ",
                            about: "Ribs on the smoker from noon. Bring a side or a drink and a chair if you have one.",
                            menu: [MenuDish(title: "Smoked ribs", course: "Main", by: "maya"), MenuDish(recipeID: "n-harvest-salad", title: "Harvest Salad", course: "Side", by: "priya"), MenuDish(recipeID: "n-street-tacos", title: "Street Tacos", course: "Main", by: "priya")],
                            bring: [BringItem(item: "Corn on the cob", options: ["Grilled with chili-lime butter", "Elote salad if grilling is a pain"]), BringItem(item: "Chips & salsa", options: ["Charred tomato salsa", "Store-bought is great too"], by: "sam"), BringItem(item: "Lemonade", options: ["Mint lemonade", "Sparkling lemonade with berries"]), BringItem(item: "Ice", by: "maya")],
                            goodToKnow: "There's a dog. Street parking only. Bring a sweater; it cools off fast after sunset.", plusOnes: true, invited: true, groupKey: "northside-potluck")
            },
            dinner("e-sunday-pasta", weekday: 0, hour: 18, minute: 30) {
                DinnerParty(key: "e-sunday-pasta", title: "Sunday Pasta Night", hostID: "maya", date: .now, area: "Whittier", location: "Maya's place", seats: 10,
                            going: ["leo", "priya", "ken", "jordan", "ana", "nina"], style: .potluck, tags: ["Italian night", "Potluck"], theme: "Italian night",
                            about: "Bring your appetite! I'm making my grandma's meatballs and a big pot of pomodoro. If the weather holds, we'll eat outside under the string lights.",
                            menu: [MenuDish(recipeID: "n-spaghetti-pomodoro", title: "Spaghetti Pomodoro", course: "Main", by: "maya"), MenuDish(recipeID: "n-grandmas-meatballs", title: "Grandma's Meatballs", course: "Main", by: "maya"), MenuDish(recipeID: "n-tiramisu", title: "Tiramisu", course: "Dessert", by: "leo")],
                            bring: [BringItem(item: "Caesar salad", by: "priya"), BringItem(item: "Garlic bread"), BringItem(item: "Tiramisu", by: "leo"), BringItem(item: "Wine")],
                            goodToKnow: "Street parking on Pine. Dress cozy, we'll be outside. Let Maya know about any allergies.", plusOnes: true, invited: true, groupKey: "weeknight")
            },
            dinner("e-taco-tuesday", weekday: 2, hour: 19) {
                DinnerParty(key: "e-taco-tuesday", title: "Taco Tuesday", hostID: "priya", date: .now, area: "The Hill", location: "Priya's kitchen", seats: 8,
                            going: ["maya", "leo", "ken", "nina", "omar", "bea", "jun"], style: .cooking, tags: ["Taco night", "Host is cooking"], theme: "Taco night",
                            about: "I'll do chicken tinga and charred corn. Just bring yourself, and maybe a lime or two.",
                            menu: [MenuDish(recipeID: "n-street-tacos", title: "Street Tacos", course: "Main", by: "priya"), MenuDish(recipeID: "n-mango-lassi", title: "Mango Lassi", course: "Drink", by: "priya")],
                            bring: [BringItem(item: "Limes"), BringItem(item: "Beer", by: "omar")],
                            goodToKnow: "Small apartment, so we'll be cozy. Third floor, no elevator.", groupKey: "tamales")
            },
            dinner("e-dumpling-night", weekday: 4, hour: 18) {
                DinnerParty(key: "e-dumpling-night", title: "Dumpling Night", hostID: "ken", date: .now, area: "Newlands", location: "Ken's place", seats: 6,
                            going: ["jun", "nina"], style: .together, tags: ["Cook together"], theme: "Custom",
                            about: "We'll fold a few hundred dumplings together and eat most of them. No experience needed.",
                            menu: [MenuDish(recipeID: "n-miso-ramen", title: "Miso Ramen", course: "Main", by: "ken")],
                            bring: [BringItem(item: "Chili crisp"), BringItem(item: "Napa cabbage", by: "jun")],
                            goodToKnow: "Wear something you don't mind getting flour on.", invited: true, groupKey: "weeknight")
            },
            dinner("e-soup-swap", weekday: 6, weeks: 1, hour: 11) {
                DinnerParty(key: "e-soup-swap", title: "Soup Swap Brunch", hostID: "leo", date: .now, area: "Mapleton Hill", location: "Leo's porch", seats: 12,
                            going: ["maya", "bea", "omar", "rosa"], style: .potluck, tags: ["Brunch", "Potluck"], theme: "Brunch",
                            about: "Make a big pot of soup, bring it in quart jars, and go home with a week of other people's soup.",
                            menu: [MenuDish(recipeID: "n-shakshuka", title: "Shakshuka", course: "Main", by: "leo"), MenuDish(recipeID: "n-focaccia", title: "Focaccia", course: "Side", by: "leo")],
                            bring: [BringItem(item: "Quart jars"), BringItem(item: "Coffee", by: "maya")],
                            goodToKnow: "Label your jars with what's in them.", groupKey: "soup-circle")
            },
            // Dinners your groups already had (shown in Community → Groups).
            dinner("p-pie-night", weekday: 4, weeks: -1, hour: 19) {
                DinnerParty(key: "p-pie-night", title: "Pie Night", hostID: "leo", date: .now, area: "Mapleton Hill", location: "Leo's kitchen", seats: 8,
                            going: ["maya", "priya", "nina"], style: .potluck, tags: ["Potluck", "Dessert"], theme: "Pie Night",
                            about: "Everyone brought a pie. Nobody brought dinner. No regrets.", groupKey: "baking")
            },
            dinner("p-ramen-swap", weekday: 1, weeks: -2, hour: 18, minute: 30) {
                DinnerParty(key: "p-ramen-swap", title: "Ramen Swap", hostID: "ken", date: .now, area: "Newlands", location: "Ken's place", seats: 10,
                            going: ["leo", "jun", "ana"], style: .together, tags: ["Cook together"], theme: "Ramen night",
                            about: "Six broths, one very full fridge.", groupKey: "weeknight")
            },
            dinner("p-tamalada", weekday: 6, weeks: -3, hour: 11) {
                DinnerParty(key: "p-tamalada", title: "The Big Tamalada", hostID: "priya", date: .now, area: "The Hill", location: "Priya's kitchen", seats: 12,
                            going: ["maya", "rosa", "sofia", "theo"], style: .together, tags: ["Cook together", "All day"], theme: "Tamalada",
                            about: "We made 412 tamales. We counted.", groupKey: "tamales")
            },
        ]
    }

    // MARK: Messages (samples.js)

    private static func messages(now: Date) -> [ChatMessage] {
        let ago = { (minutes: Double) in now.addingTimeInterval(-minutes * 60) }
        return [
            ChatMessage(personID: "maya", text: "Are you coming Sunday? I'm making Grandma's meatballs.", fromMe: false, sentAt: ago(190)),
            ChatMessage(personID: "maya", text: "Bring that crusty bread if you can!", fromMe: false, sentAt: ago(185)),
            ChatMessage(personID: "priya", text: "That miso salmon you posted looked unreal. Can I steal the recipe?", fromMe: false, sentAt: ago(1500)),
            ChatMessage(personID: "leo", text: "The extra lemon trick worked. Thank you, chef.", fromMe: false, sentAt: ago(2900)),
            ChatMessage(personID: "ken", text: "Dumpling night is on Thursday. You in for folding duty?", fromMe: false, sentAt: ago(5800)),
        ]
    }

    // MARK: Seeding

    /// Adds the samples the first time the app runs, and keeps sample dinners dated in the near future.
    static func seedIfNeeded(in context: ModelContext) {
        let groupCount = (try? context.fetchCount(FetchDescriptor<CookingGroup>())) ?? 0
        if groupCount == 0 {
            let now = Date.now
            groups().forEach(context.insert)
            posts(now: now).forEach(context.insert)
            dinners().forEach(context.insert)
            messages(now: now).forEach(context.insert)
        } else if let parties = try? context.fetch(FetchDescriptor<DinnerParty>(predicate: #Predicate { $0.isSample })) {
            parties.forEach { $0.refreshSampleDate() }
        }
        try? context.save()
    }

    /// Removes the samples and adds them fresh, keeping your own recipes.
    static func resetSamples(in context: ModelContext) {
        try? context.delete(model: CookingGroup.self)
        try? context.delete(model: Post.self)
        try? context.delete(model: DinnerParty.self)
        try? context.delete(model: ChatMessage.self)
        try? context.save()
        seedIfNeeded(in: context)
    }
}
