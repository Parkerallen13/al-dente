// Community posts live in data/community.json. On your own computer you're the only
// real author; on the live site each post and comment names the account that made it,
// and likes are kept per account. A new file starts with sample posts
// (marked sample: true) so the feed has something in it. Writes use the same
// temp-file-and-rename approach as storage.js.
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

// DATA_DIR points at the mounted disk in production (see fly.toml).
const DATA_DIR = path.resolve(process.env.DATA_DIR || "data");
const DB_FILE = path.join(DATA_DIR, "community.json");

// The groups you can join. Local ones name their neighborhood (they're samples, like
// the neighbors); distance only orders them.
export const COMMUNITIES = [
  { id: "weeknight", name: "Tuesday Night Pasta Club", about: "Six friends, one rule: dinner in 30 minutes or we order pizza.", members: 2140 },
  { id: "tamales", name: "The Tamalada Crew", about: "Every December we make about 400 tamales and argue about the masa.", members: 860 },
  { id: "baking", name: "Carbs & Confessions", about: "Bread wins, bread fails, and the occasional cake emergency.", members: 1730 },
  { id: "northside-potluck", area: "North Boulder", name: "First Sunday Potluck", about: "Blankets, the big park table, and whatever you're proudest of this month.", distance: 0.4, members: 38 },
  { id: "campus-kitchen", area: "The Hill", name: "Rice Cooker Roommates", about: "Feeding ourselves on a student budget, one rice cooker at a time.", distance: 0.7, members: 203 },
  { id: "sourdough-swap", area: "Whittier", name: "Starter Pack", about: "We trade starters, loaves and sourdough pep talks.", distance: 0.9, members: 54 },
  { id: "market-cooks", area: "Downtown", name: "Saturday Market Haul", about: "Show us what you grabbed at the farmers market, then what you made of it.", distance: 1.1, members: 112 },
  { id: "soup-circle", area: "Mapleton Hill", name: "The Soup Group Chat", about: "One big pot every Sunday, passed around the block. Bring your own bowl.", distance: 1.6, members: 27 },
  { id: "supper-club", area: "Table Mesa", name: "Passport Supper Club", about: "A new country every month. Last time: Georgia (the country, not the state).", distance: 2.3, members: 46 },
];

// Bump this when the sample posts change. Older files get the new samples on load;
// posts you wrote are kept.
const SAMPLES_VERSION = 3;

let cache = null;
let writeQueue = Promise.resolve();

async function load() {
  if (cache) return cache;
  try {
    cache = JSON.parse(await fs.readFile(DB_FILE, "utf8"));
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
    cache = { samplesVersion: SAMPLES_VERSION, posts: samplePosts() };
    await persist();
  }
  if ((cache.samplesVersion ?? 1) < SAMPLES_VERSION) {
    cache.posts = [...cache.posts.filter((p) => !p.sample), ...samplePosts()];
    cache.samplesVersion = SAMPLES_VERSION;
    await persist();
  }
  return cache;
}

function persist() {
  writeQueue = writeQueue.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmp = `${DB_FILE}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(cache, null, 2));
    await fs.rename(tmp, DB_FILE);
  });
  return writeQueue;
}

export async function getFeed() {
  const db = await load();
  const posts = [...db.posts].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { communities: await listCommunities(), posts };
}

// The sample communities plus the ones you've started.
export async function listCommunities() {
  const db = await load();
  return [...COMMUNITIES, ...(db.communities ?? [])];
}

// Starting a community: a name, what it's about, and whether it meets locally.
export async function createCommunity({ name, about, local }) {
  const db = await load();
  const all = await listCommunities();
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "community";
  let id = base;
  for (let n = 2; all.some((c) => c.id === id); n++) id = `${base}-${n}`;
  const community = { id, name, about, members: 1, mine: true, createdAt: new Date().toISOString(), ...(local ? { distance: 0 } : {}) };
  db.communities = [...(db.communities ?? []), community];
  await persist();
  return community;
}

export async function getPost(id) {
  const db = await load();
  return db.posts.find((p) => p.id === id) ?? null;
}

// The post keeps its own copy of the recipe, so later edits or deletes in your
// library don't change what people already saw.
// author is { name, username }: the poster's profile name, and on the live site their
// account. Without accounts, posts and comments you make are marked you: true; with
// them, the server works out "you" for each viewer from the username (see server.js).
const byline = ({ name, username }) => (username ? { name, username } : { name, you: true });

export async function addPost({ community, caption, recipe, made, author, photo = null }) {
  const db = await load();
  let snapshot = null;
  if (recipe) {
    // Your private notes stay out of the post.
    const { id: _id, savedAt: _savedAt, updatedAt: _updatedAt, favorite: _favorite, category: _category, myNotes: _myNotes, ...rest } = recipe;
    snapshot = rest;
  }
  const post = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    author: byline(author),
    community,
    kind: made ? "made" : snapshot ? "recipe" : "text",
    caption,
    photo,
    recipeId: recipe?.id ?? null,
    recipe: snapshot,
    likes: 0,
    liked: false,
    comments: [],
  };
  db.posts.push(post);
  await persist();
  return post;
}

// With a username (on the live site), each account's like is kept in likedBy;
// without one, liked is this computer's.
export async function setLiked(id, liked, username = null) {
  const post = await getPost(id);
  if (!post) return null;
  const was = username ? (post.likedBy ?? []).includes(username) : post.liked;
  if (was !== liked) {
    post.likes += liked ? 1 : -1;
    if (username) post.likedBy = liked ? [...(post.likedBy ?? []), username] : post.likedBy.filter((u) => u !== username);
    else post.liked = liked;
    await persist();
  }
  return post;
}

export async function addComment(id, text, author, photo = null) {
  const post = await getPost(id);
  if (!post) return null;
  post.comments.push({ id: crypto.randomUUID(), author: byline(author), text, photo, createdAt: new Date().toISOString() });
  await persist();
  return post;
}

// Only your own posts can be deleted: isYours(post) says whether it is. Returns false
// if the post isn't yours or doesn't exist.
export async function deletePost(id, isYours = (post) => post.author.you) {
  const db = await load();
  const post = db.posts.find((p) => p.id === id);
  if (!post || !isYours(post)) return false;
  db.posts = db.posts.filter((p) => p !== post);
  await persist();
  return true;
}

// ---------------------------------------------------------------------------
// Sample posts, dated relative to when the file is first created. The cooks are
// made up; no real person's name or words are used.

function samplePosts() {
  const now = Date.now();
  const ago = (hours) => new Date(now - hours * 3600 * 1000).toISOString();
  const person = (name) => ({ name, you: false });
  const comment = (name, text, hours) => ({ id: crypto.randomUUID(), author: person(name), text, createdAt: ago(hours) });
  const recipe = (fields) => ({
    description: "",
    author: "",
    source: { type: "community", url: null, name: null },
    image: null,
    prepTime: "",
    cookTime: "",
    notes: [],
    tags: [],
    ...fields,
  });
  const post = (fields) => ({ id: crypto.randomUUID(), sample: true, recipeId: null, recipe: null, liked: false, comments: [], ...fields });

  return [
    post({
      createdAt: ago(2),
      author: person("Elena Marsh"),
      community: "weeknight",
      kind: "recipe",
      caption: "This has been on repeat at our house. The two minutes under the broiler at the end are what give the glaze its color, so keep an eye on it.",
      likes: 64,
      recipe: recipe({
        title: "Miso Butter Salmon",
        author: "Elena Marsh",
        description: "Sweet, salty, glazed salmon in 25 minutes.",
        yield: "4 servings",
        totalTime: "25 min",
        ingredientGroups: [{ name: "", items: [
          "4 salmon fillets (about 6 oz each)",
          "3 tbsp white miso",
          "2 tbsp butter, softened",
          "1 tbsp honey",
          "1 tbsp rice vinegar",
          "1 tsp grated fresh ginger",
          "2 scallions, thinly sliced",
        ] }],
        stepGroups: [{ name: "", steps: [
          "Heat the oven to 425°F and line a sheet pan with foil.",
          "Mash 3 tbsp white miso, 2 tbsp butter, 1 tbsp honey, 1 tbsp rice vinegar, and 1 tsp ginger into a smooth paste.",
          "Pat 4 salmon fillets dry, set them skin side down on the pan, and spread the miso butter over the tops.",
          "Bake for 10 minutes, then switch to broil for 2 minutes, until the glaze is browned in spots.",
          "Top with 2 sliced scallions and serve over rice.",
        ] }],
        notes: ["Pat the salmon completely dry so the glaze sticks and the fish roasts instead of steaming."],
        tags: ["salmon", "weeknight"],
      }),
      comments: [
        comment("Priya Shah", "Made this last night. My kids don't usually eat fish, and they asked for seconds.", 1.5),
        comment("Elena Marsh", "So glad to hear it. White miso works best here; red miso gets too salty under the broiler.", 1.2),
        comment("Tom Brennan", "Worked well with arctic char too. I cut the bake to 8 minutes since the fillets were thinner.", 0.7),
        comment("Aiko Tanaka", "A few drops of toasted sesame oil in the paste is nice if you have it.", 0.2),
      ],
    }),
    post({
      createdAt: ago(5),
      author: person("Daniel Okafor"),
      community: "weeknight",
      kind: "question",
      caption: "What do you cook on nights when you have 20 minutes and not much energy? I'm looking for a few dependable meals to keep in rotation.",
      likes: 23,
      comments: [
        comment("Marcus Webb", "Fried rice. Day-old rice, frozen peas, two eggs, and soy sauce. About ten minutes start to finish.", 4.5),
        comment("Hannah Cole", "Quesadillas with whatever beans and cheese are in the fridge, plus a bagged salad.", 4),
        comment("Elena Marsh", "Eggs on toast with some sautéed greens. Not fancy, but it's a real meal.", 3),
      ],
    }),
    post({
      createdAt: ago(26),
      author: person("Rosa Delgado"),
      community: "tamales",
      kind: "made",
      rating: 5,
      caption: "Made these with my mom this weekend. We used vegetable shortening instead of lard to keep them vegetarian, and the masa still came out light and tender.",
      likes: 41,
      recipe: recipe({
        title: "Rajas con Queso Tamales",
        author: "Rosa Delgado",
        description: "Roasted poblano strips and melting cheese in soft masa.",
        yield: "24 tamales",
        totalTime: "3 hr",
        ingredientGroups: [{ name: "", items: [
          "30 dried corn husks",
          "1 cup vegetable shortening",
          "4 cups masa harina",
          "2 tsp baking powder",
          "1½ tsp salt",
          "3 cups warm vegetable broth",
          "4 poblano peppers, roasted, peeled, and cut into strips",
          "8 oz Oaxaca or Monterey Jack cheese, cut into sticks",
        ] }],
        stepGroups: [{ name: "", steps: [
          "Soak 30 corn husks in hot water for 30 minutes, until soft.",
          "Beat 1 cup shortening until light and fluffy, about 3 minutes.",
          "Mix in 4 cups masa harina, 2 tsp baking powder, and 1½ tsp salt, then beat in 3 cups broth a little at a time until the dough is soft, like thick hummus.",
          "Spread 2 tbsp of masa on each husk, add a few poblano strips and a stick of cheese, then fold and stand them upright in a steamer.",
          "Steam, covered, for 1 hour 15 minutes, until the masa pulls away cleanly from the husk.",
        ] }],
        tags: ["tamales", "vegetarian"],
      }),
      comments: [
        comment("Lucia Herrera", "These look beautiful. Did you add anything to the rajas?", 20),
        comment("Rosa Delgado", "A spoonful of salsa verde in each one. It keeps the filling from drying out.", 18),
      ],
    }),
    post({
      createdAt: ago(48),
      author: person("Marcus Webb"),
      community: "weeknight",
      kind: "recipe",
      caption: "One pan and no boiling. The gnocchi go in straight from the package and crisp up in the oven. It's been in our weekly rotation for months.",
      likes: 88,
      recipe: recipe({
        title: "Sheet-Pan Gnocchi with Sausage and Peppers",
        author: "Marcus Webb",
        description: "Crisp gnocchi, sausage, and peppers roasted on a single pan.",
        yield: "4 servings",
        totalTime: "30 min",
        ingredientGroups: [{ name: "", items: [
          "1 lb shelf-stable potato gnocchi",
          "1 lb Italian sausage links, cut into 1-inch pieces",
          "2 bell peppers, cut into strips",
          "1 red onion, cut into wedges",
          "2 tbsp olive oil",
          "1 tsp dried oregano",
          "½ tsp salt",
          "¼ cup grated parmesan",
        ] }],
        stepGroups: [{ name: "", steps: [
          "Heat the oven to 450°F.",
          "Toss 1 lb gnocchi (straight from the package), the sausage, peppers, and onion with 2 tbsp olive oil, 1 tsp oregano, and ½ tsp salt on a sheet pan.",
          "Spread everything out in a single layer so it browns instead of steaming. Use two pans if it's crowded.",
          "Roast for 20 minutes, stirring halfway, until the gnocchi are crisp and the sausage is cooked through.",
          "Sprinkle with ¼ cup parmesan and serve.",
        ] }],
        notes: ["Shelf-stable gnocchi crisp up better in the oven than fresh or frozen."],
        tags: ["sheet pan", "weeknight"],
      }),
      comments: [
        comment("Nadia Rahman", "Tried it with chicken sausage and it was great. Making it again this week.", 40),
      ],
    }),
    post({
      createdAt: ago(72),
      author: person("Lucia Herrera"),
      community: "tamales",
      kind: "recipe",
      caption: "We're having a tamalada this Saturday. Here's the red chile pork filling I make every year; this batch is enough for about four dozen.",
      likes: 37,
      recipe: recipe({
        title: "Red Chile Pork Filling",
        author: "Lucia Herrera",
        description: "Slow-simmered pork in a smooth guajillo and ancho chile sauce.",
        yield: "Enough for 48 tamales",
        totalTime: "2 hr 30 min",
        ingredientGroups: [{ name: "", items: [
          "3 lb pork shoulder, cut into 3 pieces",
          "1 onion, halved",
          "4 garlic cloves",
          "2 tsp salt",
          "8 dried guajillo chiles, stemmed and seeded",
          "2 dried ancho chiles, stemmed and seeded",
          "1 tsp ground cumin",
          "1 tsp dried Mexican oregano",
        ] }],
        stepGroups: [{ name: "", steps: [
          "Cover 3 lb pork, the onion, 2 of the garlic cloves, and 2 tsp salt with water in a large pot. Simmer, partly covered, for 2 hours, until the pork is tender.",
          "Toast the chiles in a dry pan for about 30 seconds per side, then soak them in hot water for 20 minutes.",
          "Blend the chiles with 1 cup of the pork broth, the other 2 garlic cloves, 1 tsp cumin, and 1 tsp oregano until smooth. Strain the sauce.",
          "Shred the pork, then simmer it in the chile sauce for 15 minutes, until thick.",
          "Save the leftover broth for the masa.",
        ] }],
        notes: ["The leftover broth gives the masa much more flavor than water."],
        tags: ["tamales", "pork"],
      }),
      comments: [comment("Rosa Delgado", "Count us in. We'll bring a batch of the rajas tamales.", 60)],
    }),
    post({
      createdAt: ago(96),
      author: person("Margaret Doyle"),
      community: "baking",
      kind: "recipe",
      caption: "My go-to banana bread. Letting it finish cooling on a rack instead of in the pan keeps the bottom from going soggy.",
      likes: 52,
      recipe: recipe({
        title: "Banana Bread",
        author: "Margaret Doyle",
        description: "Moist in the middle, with a golden crust.",
        yield: "1 loaf",
        totalTime: "1 hr 10 min",
        ingredientGroups: [{ name: "", items: [
          "½ cup butter, melted",
          "3 very ripe bananas",
          "⅔ cup brown sugar",
          "2 eggs",
          "1 tsp vanilla",
          "1¾ cups flour",
          "1 tsp baking soda",
          "½ tsp salt",
        ] }],
        stepGroups: [{ name: "", steps: [
          "Heat the oven to 350°F and grease a loaf pan well, corners included.",
          "Mash 3 bananas, then whisk in ½ cup melted butter, ⅔ cup brown sugar, 2 eggs, and 1 tsp vanilla.",
          "Fold in 1¾ cups flour, 1 tsp baking soda, and ½ tsp salt until just combined. A few lumps are fine; overmixing makes it tough.",
          "Pour into the pan and bake for 55 minutes, until a skewer comes out clean.",
          "Cool in the pan for 10 minutes, then turn it out onto a rack so the bottom doesn't steam.",
        ] }],
        notes: ["Use bananas with plenty of brown spots; they're sweeter and more fragrant."],
        tags: ["baking", "banana bread"],
      }),
      comments: [
        comment("Ben Adler", "I swapped half the flour for whole wheat and it still came out tender.", 90),
        comment("Margaret Doyle", "Good to know. I'll try that next time.", 88),
      ],
    }),
  ];
}
