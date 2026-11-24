// Sample neighbors for the Midfi layout: made-up home cooks, their recipes and the
// dinners they host, matching the Midfi Figma file. They ship with the app, so
// nothing here is stored; data/social.json only remembers what you do with them.
// Recipe ids start with "n-" so they never collide with your own recipes.

export const PEOPLE = {
  maya: { name: "Maya R.", full: "Maya Rossi", color: "#733048", since: 2025, hosted: 6 },
  leo: { name: "Leo B.", full: "Leo Brandt", color: "#c2442a", since: 2024, hosted: 3 },
  priya: { name: "Priya S.", full: "Priya Shah", color: "#516e36", since: 2025, hosted: 4 },
  ken: { name: "Ken T.", full: "Ken Tanaka", color: "#4f6d8a", since: 2023, hosted: 2 },
  nina: { name: "Nina P.", full: "Nina Petrov", color: "#8a5f37", since: 2025, hosted: 1 },
  omar: { name: "Omar H.", full: "Omar Haddad", color: "#8a5a12", since: 2024, hosted: 0 },
  jun: { name: "Jun L.", full: "Jun Lee", color: "#4f6d8a", since: 2025, hosted: 0 },
  bea: { name: "Bea M.", full: "Bea Moreno", color: "#a0496b", since: 2026, hosted: 1 },
  sofia: { name: "Sofia R.", full: "Sofia Reyes", color: "#c2442a", since: 2025, hosted: 2, note: "3 mutual friends" },
  jordan: { name: "Jordan K.", full: "Jordan Kim", color: "#8a5f37", since: 2026, hosted: 0, note: "Met at Backyard BBQ" },
  ana: { name: "Ana N.", full: "Ana Novak", color: "#4f6d8a", since: 2025, hosted: 1, table: "Sunday Pasta Night" },
  theo: { name: "Theo P.", full: "Theo Park", color: "#516e36", since: 2024, hosted: 0, table: "Backyard BBQ" },
  rosa: { name: "Rosa M.", full: "Rosa Martinez", color: "#a0496b", since: 2023, hosted: 5, near: "North Boulder · 14 recipes · bakes a lot" },
  sam: { name: "Sam O.", full: "Sam Okafor", color: "#8a5a12", since: 2024, hosted: 9, near: "Goss-Grove · hosts monthly suppers" },
};

// Who starts out as a friend, who has asked, and who you might know. Your taps
// (data/social.json "friends") override these.
export const FRIENDS = ["maya", "leo", "priya", "ken", "nina", "omar", "jun", "bea"];
export const REQUESTS = ["sofia", "jordan"];
export const SHARED_TABLE = ["ana", "theo"];
export const NEARBY = ["rosa", "sam"];
export const REQUESTED_AT_START = ["theo"];

const g = (name, items) => ({ name, items });
const s = (...steps) => [{ name: "", steps }];
const r = (id, title, by, mins, extra) => ({
  id, title, authorId: by, author: PEOPLE[by].full, minutes: mins, sample: true,
  source: { type: extra.from ?? "typed" }, yield: extra.serves ? `${extra.serves} servings` : "4 servings",
  level: extra.level ?? (mins <= 30 ? "Easy" : mins <= 60 ? "Medium" : "Project"),
  ...extra,
});

export const RECIPES = [
  r("n-spaghetti-pomodoro", "Spaghetti Pomodoro", "maya", 25, {
    prepTime: "5 min", cookTime: "20 min", serves: 4, saves: 128, tags: ["Italian", "Dinner"], from: "photo",
    description: "A bright weeknight tomato sauce that tastes like it simmered all afternoon.",
    note: "Use the best canned tomatoes you can find. They do all the work here.",
    ingredientGroups: [g("For the pasta", ["400 g spaghetti", "1 tbsp kosher salt, for the pasta water"]),
      g("For the sauce", ["3 tbsp olive oil", "4 cloves garlic, thinly sliced", "28 oz can whole San Marzano tomatoes", "½ tsp red pepper flakes", "1 handful fresh basil leaves", "grated parmesan, to serve"])],
    stepGroups: s("Bring a large pot of water to a boil and salt it generously.",
      "Warm the olive oil in a wide pan over medium heat. Add the garlic and pepper flakes and cook until fragrant, about 1 min.",
      "Crush the tomatoes by hand into the pan. Simmer, stirring now and then, until thick and glossy, about 15 min.",
      "Cook the spaghetti until just shy of al dente, about 9 min. Save a cup of pasta water, then drain.",
      "Toss the pasta in the sauce with a splash of pasta water. Tear in the basil and finish with parmesan."),
  }),
  r("n-grandmas-meatballs", "Grandma's Meatballs", "maya", 30, {
    prepTime: "10 min", cookTime: "20 min", serves: 4, saves: 96, tags: ["Italian", "Family recipe"], from: "photo",
    description: "Soft, garlicky meatballs from a handwritten card. Double the batch and freeze half.",
    note: "A splash of milk in the breadcrumbs is what keeps them tender.",
    ingredientGroups: [g("", ["1 lb ground beef", "½ cup breadcrumbs", "1 egg", "3 tbsp milk", "2 cloves garlic, minced", "1 handful parmesan, grated"])],
    stepGroups: s("Gently mix the beef, breadcrumbs, egg, milk, garlic and parmesan in a bowl.", "Roll into 1½-inch balls and set them on a lined baking sheet.", "Bake at 400°F until browned and cooked through, about 20 min."),
  }),
  r("n-street-tacos", "Street Tacos", "priya", 20, {
    prepTime: "10 min", cookTime: "10 min", serves: 4, saves: 112, tags: ["Mexican", "Dinner"],
    description: "Charred chicken thighs, warm corn tortillas and a quick onion-cilantro topping.",
    ingredientGroups: [g("", ["1 lb boneless chicken thighs", "2 tsp chili powder", "1 tsp cumin", "1 lime, juiced", "12 small corn tortillas", "½ white onion, finely diced", "1 handful cilantro, chopped"])],
    stepGroups: s("Toss the chicken with the chili powder, cumin, lime juice and a big pinch of salt.", "Sear in a hot skillet until charred and cooked through, about 8 min. Rest, then chop.", "Warm the tortillas in the same pan and pile on chicken, onion and cilantro."),
  }),
  r("n-miso-ramen", "Miso Ramen", "ken", 40, {
    prepTime: "10 min", cookTime: "30 min", serves: 2, saves: 104, tags: ["Japanese", "Dinner"],
    description: "A rich, nutty miso broth that comes together faster than takeout.",
    ingredientGroups: [g("", ["4 cups chicken stock", "3 tbsp white miso", "1 tbsp tahini", "2 cloves garlic, grated", "2 portions ramen noodles", "2 soft-boiled eggs", "2 scallions, sliced"])],
    stepGroups: s("Warm the stock with the garlic until steaming.", "Whisk the miso and tahini with a ladle of stock, then stir it back into the pot. Keep it below a boil for 10 min.", "Cook the noodles for 3 min, drain, and divide between bowls.", "Pour over the broth and top with halved eggs and scallions."),
  }),
  r("n-lemon-orzo", "Lemon Orzo", "maya", 15, {
    prepTime: "5 min", cookTime: "10 min", serves: 4, saves: 88, tags: ["Italian", "Side"],
    description: "Buttery, lemony orzo with peas. A side that wants to be dinner.",
    ingredientGroups: [g("", ["1½ cups orzo", "2 tbsp butter", "1 lemon, zested and juiced", "1 cup frozen peas", "½ cup parmesan, grated"])],
    stepGroups: s("Cook the orzo in salted water until tender, about 8 min. Add the peas for the last minute.", "Drain, then stir in the butter, lemon zest, juice and parmesan."),
  }),
  r("n-harvest-salad", "Harvest Salad", "priya", 10, {
    prepTime: "10 min", cookTime: "0 min", serves: 4, saves: 74, tags: ["Salad", "Lunch"],
    description: "Crisp apples, toasted pecans and sharp cheddar with a maple vinaigrette.",
    ingredientGroups: [g("", ["6 cups mixed greens", "1 apple, thinly sliced", "½ cup toasted pecans", "2 oz sharp cheddar, crumbled", "3 tbsp olive oil", "1 tbsp maple syrup", "1 tbsp cider vinegar"])],
    stepGroups: s("Whisk the oil, maple syrup and vinegar with a pinch of salt.", "Toss the greens, apple, pecans and cheddar with the dressing just before serving."),
  }),
  r("n-garlic-butter-shrimp", "Garlic Butter Shrimp", "leo", 18, {
    prepTime: "8 min", cookTime: "10 min", serves: 2, saves: 140, tags: ["Seafood", "Dinner"],
    description: "Shrimp in a glossy garlic butter. Have bread ready for the pan.",
    ingredientGroups: [g("", ["1 lb shrimp, peeled", "3 tbsp butter", "5 cloves garlic, minced", "½ tsp red pepper flakes", "1 lemon, juiced", "2 tbsp parsley, chopped"])],
    stepGroups: s("Melt the butter in a skillet over medium heat and cook the garlic and pepper flakes for 1 min.", "Add the shrimp and cook until pink, about 2 min per side.", "Squeeze over the lemon and scatter the parsley."),
  }),
  r("n-mango-lassi", "Mango Lassi", "priya", 5, {
    prepTime: "5 min", cookTime: "0 min", serves: 2, saves: 66, tags: ["Indian", "Drink"],
    description: "Cold, creamy and gone in a minute.",
    ingredientGroups: [g("", ["1 cup mango pulp", "1 cup plain yogurt", "½ cup cold milk", "1 tbsp honey", "1 pinch ground cardamom"])],
    stepGroups: s("Blend everything until smooth.", "Pour over ice and dust with a little more cardamom."),
  }),
  r("n-caprese-salad", "Caprese Salad", "maya", 10, {
    prepTime: "10 min", cookTime: "0 min", serves: 4, saves: 58, tags: ["Italian", "Side"],
    description: "Only worth making with ripe summer tomatoes, and then worth making every day.",
    ingredientGroups: [g("", ["3 ripe tomatoes, sliced", "8 oz fresh mozzarella, sliced", "1 handful basil leaves", "2 tbsp olive oil", "flaky salt, to finish"])],
    stepGroups: s("Layer the tomatoes, mozzarella and basil on a platter.", "Drizzle with the olive oil and finish with flaky salt and black pepper."),
  }),
  r("n-penne-vodka", "Penne alla Vodka", "maya", 25, {
    prepTime: "5 min", cookTime: "20 min", serves: 4, saves: 132, tags: ["Italian", "Dinner"],
    description: "Silky, blush-pink sauce with a little heat.",
    ingredientGroups: [g("", ["1 lb penne", "2 tbsp butter", "1 shallot, minced", "3 tbsp tomato paste", "¼ cup vodka", "¾ cup heavy cream", "½ cup parmesan, grated"])],
    stepGroups: s("Cook the penne in salted water, about 11 min. Save a cup of pasta water.", "Melt the butter and soften the shallot. Stir in the tomato paste and cook until brick red, about 3 min.", "Add the vodka and let it bubble off, then stir in the cream.", "Toss in the pasta, parmesan and enough pasta water to make it glossy."),
  }),
  r("n-thai-basil-chicken", "Thai Basil Chicken", "leo", 20, {
    prepTime: "8 min", cookTime: "12 min", serves: 2, saves: 118, tags: ["Thai", "Dinner"],
    description: "Pad krapow: spicy, salty, a little sweet, on rice with a crispy egg.",
    ingredientGroups: [g("", ["1 lb ground chicken", "4 cloves garlic, minced", "2 Thai chilies, sliced", "1 tbsp oyster sauce", "1 tbsp soy sauce", "1 tsp sugar", "1 big handful Thai basil"])],
    stepGroups: s("Stir-fry the garlic and chilies in a hot wok with a little oil for 30 seconds.", "Add the chicken and cook, breaking it up, until browned, about 6 min.", "Stir in the oyster sauce, soy sauce and sugar, then fold in the basil until wilted."),
  }),
  r("n-bibimbap", "Bibimbap", "ken", 30, {
    prepTime: "15 min", cookTime: "15 min", serves: 2, saves: 92, tags: ["Korean", "Dinner"],
    description: "A bowl of rice with whatever vegetables you have, a fried egg and plenty of gochujang.",
    ingredientGroups: [g("", ["2 cups cooked rice", "1 carrot, julienned", "2 cups spinach", "1 zucchini, julienned", "2 eggs", "2 tbsp gochujang", "1 tbsp sesame oil"])],
    stepGroups: s("Sauté each vegetable separately with a pinch of salt, about 2 min each.", "Fry the eggs sunny side up.", "Divide the rice into bowls, arrange the vegetables on top, add an egg, and finish with gochujang and sesame oil."),
  }),
  r("n-butter-chicken", "Butter Chicken", "priya", 45, {
    prepTime: "15 min", cookTime: "30 min", serves: 4, saves: 156, tags: ["Indian", "Dinner"],
    description: "Tender chicken in a creamy, gently spiced tomato sauce.",
    ingredientGroups: [g("", ["1½ lb chicken thighs, cubed", "½ cup plain yogurt", "2 tsp garam masala", "3 tbsp butter", "1 onion, finely chopped", "1 tbsp grated ginger", "14 oz can tomato puree", "½ cup heavy cream"])],
    stepGroups: s("Marinate the chicken in the yogurt and half the garam masala for at least 15 min.", "Sear the chicken in a hot pan until browned and set aside.", "Melt the butter and cook the onion and ginger until soft, about 8 min. Add the tomato puree and the rest of the garam masala and simmer 10 min.", "Stir in the cream and chicken and simmer until cooked through, about 10 min."),
  }),
  r("n-dal-tadka", "Dal Tadka", "priya", 40, {
    prepTime: "5 min", cookTime: "35 min", serves: 4, saves: 81, tags: ["Indian", "Dinner"],
    description: "Comforting yellow lentils finished with sizzling spiced ghee.",
    ingredientGroups: [g("", ["1 cup yellow lentils, rinsed", "4 cups water", "½ tsp turmeric", "2 tbsp ghee", "1 tsp cumin seeds", "3 cloves garlic, sliced", "1 dried red chili"])],
    stepGroups: s("Simmer the lentils with the water and turmeric until soft, about 30 min. Season with salt.", "Heat the ghee and fry the cumin, garlic and chili until golden, about 1 min.", "Pour the sizzling ghee over the dal and serve with rice."),
  }),
  r("n-pasta-e-fagioli", "Pasta e Fagioli", "maya", 45, {
    prepTime: "10 min", cookTime: "35 min", serves: 6, saves: 77, tags: ["Italian", "Soup"],
    description: "Pasta and bean soup, thick enough to stand a spoon in.",
    ingredientGroups: [g("", ["2 tbsp olive oil", "1 onion, diced", "2 carrots, diced", "2 cloves garlic, minced", "14 oz can cannellini beans", "14 oz can crushed tomatoes", "6 cups chicken stock", "1 cup ditalini"])],
    stepGroups: s("Soften the onion and carrots in the olive oil, about 8 min. Add the garlic for 1 min.", "Add the beans, tomatoes and stock and simmer 15 min.", "Stir in the ditalini and cook until tender, about 10 min."),
  }),
  r("n-apple-pie", "Apple Pie", "maya", 90, {
    prepTime: "30 min", cookTime: "60 min", serves: 8, saves: 101, tags: ["American", "Dessert"],
    description: "Flaky crust, barely sweet apples, and a crackly sugar top.",
    ingredientGroups: [g("", ["2 pie crusts", "6 apples, peeled and sliced", "½ cup sugar", "2 tbsp flour", "1 tsp cinnamon", "1 tbsp lemon juice", "1 egg, beaten"])],
    stepGroups: s("Toss the apples with the sugar, flour, cinnamon and lemon juice.", "Fill the bottom crust, cover with the top crust, crimp, and cut a few vents.", "Brush with egg and bake at 400°F until deep golden, about 60 min. Cool before slicing."),
  }),
  r("n-focaccia", "Focaccia", "leo", 120, {
    prepTime: "20 min", cookTime: "25 min", serves: 8, saves: 87, tags: ["Italian", "Bread"],
    description: "Dimpled, olive-oily, crisp underneath. Mostly waiting.",
    ingredientGroups: [g("", ["4 cups bread flour", "2 cups warm water", "2 tsp instant yeast", "2 tsp salt", "½ cup olive oil", "flaky salt, to finish"])],
    stepGroups: s("Mix the flour, water, yeast and salt into a shaggy dough. Cover and rise until doubled, about 90 min.", "Pour half the olive oil into a sheet pan, add the dough and stretch it to the corners.", "Dimple with oiled fingers, drizzle with the rest of the oil and sprinkle flaky salt.", "Bake at 450°F until golden, about 25 min."),
  }),
  r("n-beef-ragu", "Slow Beef Ragù", "ken", 180, {
    prepTime: "20 min", cookTime: "160 min", serves: 6, saves: 69, tags: ["Italian", "Dinner"],
    description: "A Sunday-afternoon braise that falls apart into the sauce.",
    ingredientGroups: [g("", ["2 lb beef chuck, in large pieces", "2 tbsp olive oil", "1 onion, diced", "2 carrots, diced", "1 cup red wine", "28 oz can crushed tomatoes", "1 lb pappardelle"])],
    stepGroups: s("Brown the beef well in the olive oil and set aside.", "Soften the onion and carrots, then pour in the wine and let it reduce by half.", "Add the tomatoes and beef, cover, and simmer gently until the beef shreds, about 150 min.", "Shred the beef into the sauce and toss with cooked pappardelle."),
  }),
  r("n-shakshuka", "Shakshuka", "leo", 30, {
    prepTime: "10 min", cookTime: "20 min", serves: 3, saves: 84, tags: ["Middle Eastern", "Brunch"],
    description: "Eggs poached in a smoky pepper and tomato sauce.",
    ingredientGroups: [g("", ["2 tbsp olive oil", "1 onion, sliced", "1 red pepper, sliced", "2 tsp smoked paprika", "28 oz can crushed tomatoes", "6 eggs", "1 handful feta, crumbled"])],
    stepGroups: s("Soften the onion and pepper in the olive oil, about 8 min. Stir in the paprika.", "Add the tomatoes and simmer until thick, about 8 min.", "Make six wells, crack in the eggs, cover and cook until the whites set, about 5 min. Top with feta."),
  }),
  r("n-chana-masala", "Chana Masala", "priya", 35, {
    prepTime: "10 min", cookTime: "25 min", serves: 4, saves: 72, tags: ["Indian", "Dinner"],
    description: "Tangy, spiced chickpeas that taste better the next day.",
    ingredientGroups: [g("", ["2 tbsp oil", "1 onion, finely chopped", "1 tbsp grated ginger", "2 tsp garam masala", "14 oz can crushed tomatoes", "2 cans chickpeas, drained", "1 lemon, juiced"])],
    stepGroups: s("Cook the onion and ginger in the oil until golden, about 10 min.", "Stir in the garam masala, then the tomatoes and chickpeas. Simmer 15 min.", "Finish with the lemon juice and plenty of salt."),
  }),
  r("n-okonomiyaki", "Okonomiyaki", "ken", 30, {
    prepTime: "15 min", cookTime: "15 min", serves: 2, saves: 63, tags: ["Japanese", "Dinner"],
    description: "Savory cabbage pancakes with all the sauces.",
    ingredientGroups: [g("", ["1 cup flour", "⅔ cup water", "2 eggs", "4 cups cabbage, finely shredded", "2 scallions, sliced", "2 tbsp okonomiyaki sauce", "2 tbsp kewpie mayo"])],
    stepGroups: s("Whisk the flour, water and eggs, then fold in the cabbage and scallions.", "Cook two thick pancakes in an oiled pan over medium heat, about 6 min per side.", "Top with the sauce and mayo."),
  }),
  r("n-miso-salmon", "Miso Glazed Salmon", "ken", 20, {
    prepTime: "5 min", cookTime: "15 min", serves: 4, saves: 97, tags: ["Japanese", "Dinner"],
    description: "Sweet-salty glaze that caramelizes under the broiler.",
    ingredientGroups: [g("", ["4 salmon fillets", "3 tbsp white miso", "1 tbsp honey", "1 tbsp rice vinegar", "1 tsp sesame oil"])],
    stepGroups: s("Whisk the miso, honey, vinegar and sesame oil.", "Spread over the salmon and broil until caramelized and just cooked, about 8 min."),
  }),
  r("n-sheet-pan-fajitas", "Sheet-Pan Fajitas", "priya", 25, {
    prepTime: "10 min", cookTime: "15 min", serves: 4, saves: 89, tags: ["Mexican", "Dinner"],
    description: "Everything on one pan, straight into warm tortillas.",
    ingredientGroups: [g("", ["1 lb chicken breast, sliced", "3 bell peppers, sliced", "1 onion, sliced", "2 tbsp olive oil", "2 tsp fajita seasoning", "8 flour tortillas"])],
    stepGroups: s("Toss the chicken, peppers and onion with the oil and seasoning on a sheet pan.", "Roast at 425°F until charred at the edges, about 15 min.", "Pile into warm tortillas."),
  }),
  r("n-tiramisu", "Tiramisu", "leo", 30, {
    prepTime: "30 min", cookTime: "0 min", serves: 8, saves: 121, tags: ["Italian", "Dessert"], level: "Medium",
    description: "Coffee-soaked ladyfingers and mascarpone cream. Best made the night before.",
    ingredientGroups: [g("", ["4 egg yolks", "½ cup sugar", "16 oz mascarpone", "1 cup heavy cream", "1½ cups strong coffee, cooled", "24 ladyfingers", "2 tbsp cocoa powder"])],
    stepGroups: s("Whisk the yolks and sugar until pale, then fold in the mascarpone.", "Whip the cream to soft peaks and fold it in.", "Dip the ladyfingers in coffee and layer with the cream, twice.", "Dust with cocoa and chill at least 4 hours."),
  }),
];

export const sampleRecipe = (id) => RECIPES.find((x) => x.id === id) ?? null;

// A date as YYYY-MM-DD in local time (toISOString would shift it to UTC).
export const localISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// Days from today to the next given weekday (0 = Sunday), counting today.
const nextDay = (dow, weeks = 0) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + ((dow - d.getDay() + 7) % 7) + weeks * 7);
  return localISO(d);
};

export function sampleEvents() {
  return [
    {
      id: "e-backyard-bbq", group: "northside-potluck", sample: true, invited: true, plusOnes: true, title: "Backyard BBQ", hostId: "maya", date: nextDay(6), time: "19:00", distance: "0.6 mi", area: "Whittier",
      location: "Maya's backyard", seats: 10, going: ["leo", "priya", "jordan", "theo", "sam", "ken", "ana"], style: "potluck",
      tags: ["Potluck", "Bring a side", "Outdoors"], theme: "Backyard BBQ",
      about: "Ribs on the smoker from noon. Bring a side or a drink and a chair if you have one.",
      menu: [{ title: "Smoked ribs", course: "Main", by: "maya" }, { recipeId: "n-harvest-salad", title: "Harvest Salad", course: "Side", by: "priya" }, { recipeId: "n-street-tacos", title: "Street Tacos", course: "Main", by: "priya" }],
      bring: [{ item: "Corn on the cob", options: ["Grilled with chili-lime butter", "Elote salad if grilling is a pain"], by: null }, { item: "Chips & salsa", options: ["Charred tomato salsa", "Store-bought is great too"], by: "sam" }, { item: "Lemonade", options: ["Mint lemonade", "Sparkling lemonade with berries"], by: null }, { item: "Ice", by: "maya" }],
      goodToKnow: "There's a dog. Street parking only. Bring a sweater; it cools off fast after sunset.",
    },
    {
      id: "e-sunday-pasta", group: "weeknight", sample: true, invited: true, plusOnes: true, title: "Sunday Pasta Night", hostId: "maya", date: nextDay(0), time: "18:30", distance: "1.2 mi", area: "Whittier",
      location: "Maya's place", seats: 10, going: ["leo", "priya", "ken", "jordan", "ana", "nina"], style: "potluck",
      tags: ["Italian night", "Potluck"], theme: "Italian night", when: "Dinner around 7, dessert after",
      about: "Bring your appetite! I'm making my grandma's meatballs and a big pot of pomodoro. If the weather holds, we'll eat outside under the string lights.",
      menu: [{ recipeId: "n-spaghetti-pomodoro", title: "Spaghetti Pomodoro", course: "Main", by: "maya" }, { recipeId: "n-grandmas-meatballs", title: "Grandma's Meatballs", course: "Main", by: "maya" }, { recipeId: "n-tiramisu", title: "Tiramisu", course: "Dessert", by: "leo" }],
      bring: [{ item: "Caesar salad", by: "priya" }, { item: "Garlic bread", by: null }, { item: "Tiramisu", by: "leo" }, { item: "Wine", by: null }],
      goodToKnow: "Street parking on Pine. Dress cozy, we'll be outside. Let Maya know about any allergies.",
    },
    {
      id: "e-taco-tuesday", group: "tamales", sample: true, title: "Taco Tuesday", hostId: "priya", date: nextDay(2), time: "19:00", distance: "0.3 mi", area: "The Hill",
      location: "Priya's kitchen", seats: 8, going: ["maya", "leo", "ken", "nina", "omar", "bea", "jun"], style: "cooking",
      tags: ["Taco night", "Host is cooking"], theme: "Taco night",
      about: "I'll do chicken tinga and charred corn. Just bring yourself, and maybe a lime or two.",
      menu: [{ recipeId: "n-street-tacos", title: "Street Tacos", course: "Main", by: "priya" }, { recipeId: "n-mango-lassi", title: "Mango Lassi", course: "Drink", by: "priya" }],
      bring: [{ item: "Limes", by: null }, { item: "Beer", by: "omar" }],
      goodToKnow: "Small apartment, so we'll be cozy. Third floor, no elevator.",
    },
    {
      id: "e-dumpling-night", group: "weeknight", sample: true, invited: true, title: "Dumpling Night", hostId: "ken", date: nextDay(4), time: "18:00", distance: "0.9 mi", area: "Newlands",
      location: "Ken's place", seats: 6, going: ["jun", "nina"], style: "together",
      tags: ["Cook together"], theme: "Custom",
      about: "We'll fold a few hundred dumplings together and eat most of them. No experience needed.",
      menu: [{ recipeId: "n-miso-ramen", title: "Miso Ramen", course: "Main", by: "ken" }],
      bring: [{ item: "Chili crisp", by: null }, { item: "Napa cabbage", by: "jun" }],
      goodToKnow: "Wear something you don't mind getting flour on.",
    },
    {
      id: "e-soup-swap", group: "soup-circle", sample: true, title: "Soup Swap Brunch", hostId: "leo", date: nextDay(6, 1), time: "11:00", distance: "1.5 mi", area: "Mapleton Hill",
      location: "Leo's porch", seats: 12, going: ["maya", "bea", "omar", "rosa"], style: "potluck",
      tags: ["Brunch", "Potluck"], theme: "Brunch",
      about: "Make a big pot of soup, bring it in quart jars, and go home with a week of other people's soup.",
      menu: [{ recipeId: "n-shakshuka", title: "Shakshuka", course: "Main", by: "leo" }, { recipeId: "n-focaccia", title: "Focaccia", course: "Side", by: "leo" }],
      bring: [{ item: "Quart jars", by: null }, { item: "Coffee", by: "maya" }],
      goodToKnow: "Label your jars with what's in them.",
    },
    // Dinners your groups already had (shown in Community → Groups).
    {
      id: "p-pie-night", group: "baking", sample: true, past: true, went: true, title: "Pie Night", hostId: "leo", date: nextDay(4, -1), time: "19:00", distance: "1.1 mi", area: "Mapleton Hill",
      location: "Leo's kitchen", seats: 8, going: ["maya", "priya", "nina"], style: "potluck", tags: ["Potluck", "Dessert"], theme: "Pie Night",
      about: "Everyone brought a pie. Nobody brought dinner. No regrets.", menu: [], bring: [],
    },
    {
      id: "p-ramen-swap", group: "weeknight", sample: true, past: true, title: "Ramen Swap", hostId: "ken", date: nextDay(1, -2), time: "18:30", distance: "0.9 mi", area: "Newlands",
      location: "Ken's place", seats: 10, going: ["leo", "jun", "ana"], style: "together", tags: ["Cook together"], theme: "Ramen night",
      about: "Six broths, one very full fridge.", menu: [], bring: [],
    },
    {
      id: "p-tamalada", group: "tamales", sample: true, past: true, went: true, title: "The Big Tamalada", hostId: "priya", date: nextDay(6, -3), time: "11:00", distance: "0.3 mi", area: "The Hill",
      location: "Priya's kitchen", seats: 12, going: ["maya", "rosa", "sofia", "theo"], style: "together", tags: ["Cook together", "All day"], theme: "Tamalada",
      about: "We made 412 tamales. We counted.", menu: [], bring: [],
    },
  ];
}

// Sample notifications. "mine" stands in for one of your own recipes, when you have one.
export function sampleNotifications(mine = []) {
  const [a, b, c] = [mine[0], mine[1] ?? mine[0], mine[2] ?? mine[0]];
  return [
    { id: "n0", topic: "friendRequests", kind: "event", who: "sofia", minutes: 30, text: (t) => `${t.b("Sofia")} sent you a friend request`, link: ["See requests", "/friends/add"] },
    { id: "n1", topic: "invitations", kind: "event", who: "maya", minutes: 2, text: (t) => `${t.b("Maya")} invited you to ${t.b("Sunday Pasta Night")}`, sub: "rsvp", eventId: "e-sunday-pasta" },
    { id: "n2", topic: "invitations", kind: "event", who: "priya", minutes: 60, text: (t) => `${t.b("Priya")} is bringing ${t.b("Caesar salad")} to ${t.b("Sunday Pasta Night")}`, eventId: "e-sunday-pasta" },
    a && { id: "n3", topic: "saves", kind: "recipe", who: "ken", minutes: 180, text: (t) => `${t.b("Ken")} saved your ${t.b(a.title)}`, recipe: a },
    b && { id: "n4", topic: "cooked", kind: "recipe", icon: "refresh", minutes: 300, text: (t) => `${t.b("3 people")} cooked your ${t.b(b.title)} this week`, recipe: b },
    { id: "n5", topic: "reminders", kind: "event", icon: "calendar", minutes: 1440, text: (t) => `${t.b("Backyard BBQ")} is Saturday at 7 PM. Only 2 seats left.`, link: ["View event", "/events/e-backyard-bbq"] },
    c && { id: "n6", topic: "comments", kind: "recipe", who: "leo", minutes: 2880, text: (t) => `${t.b("Leo")} left a note on your ${t.b(c.title)}`, quote: "Added extra lemon. So good." },
    { id: "n7", topic: "reminders", kind: "recipe", icon: "bookmark", minutes: 4320, text: (t) => `You saved ${t.b("Miso Ramen")} 2 weeks ago. Make it tonight?`, link: ["Cook it", "/recipe/n-miso-ramen"] },
    { id: "n8", topic: "friends", kind: "recipe", who: "maya", minutes: 5760, text: (t) => `${t.b("Maya")} shared a new recipe ${t.b("Pasta e Fagioli")}`, recipe: sampleRecipe("n-pasta-e-fagioli") },
  ].filter(Boolean);
}

// A few messages from friends, so Messages has something in it. Minutes ago, oldest first.
export const SAMPLE_MESSAGES = {
  maya: [{ minutes: 190, text: "Are you coming Sunday? I'm making Grandma's meatballs." }, { minutes: 185, text: "Bring that crusty bread if you can!" }],
  priya: [{ minutes: 1500, text: "That miso salmon you posted looked unreal. Can I steal the recipe?" }],
  leo: [{ minutes: 2900, text: "The extra lemon trick worked. Thank you, chef." }],
  ken: [{ minutes: 5800, text: "Dumpling night is on Thursday. You in for folding duty?" }],
};
