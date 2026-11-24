import express from "express";
import crypto from "node:crypto";
import path from "node:path";
import {
  ExtractError,
  aiAvailable,
  extractFromFiles,
  extractFromText,
  extractFromUrl,
  extractFromVoice,
  generateRecipe,
} from "./lib/extract.js";
import { askAssistant } from "./lib/assistant.js";
import * as store from "./lib/storage.js";
import * as feed from "./lib/community.js";
import * as profiles from "./lib/profile.js";
import * as social from "./lib/social.js";
import * as accounts from "./lib/accounts.js";
// The Midfi layout's sample neighbors' recipes, so cook mode's assistant can answer about them too.
import { sampleRecipe } from "./public/js/mf/samples.js";

try {
  process.loadEnvFile();
} catch {
  // No .env file — fine, links to recipe sites still work without a key.
}

const PORT = Number(process.env.PORT) || 3000;
const app = express();

// Accounts. With ACCOUNTS=on (the live site sets it in fly.toml), anyone can look
// around without logging in, but changing anything, and the AI features that cost
// money, need an account: sign up with a username and password, then log in with them
// (see lib/accounts.js). Logging in sets a cookie for 180 days. Without ACCOUNTS
// (running on your own computer) there's no logging in and everyone can change things.
const ACCOUNTS = /^(on|true|1|yes)$/i.test(process.env.ACCOUNTS ?? "");
const COOKIE = "al_dente_session";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 180; // seconds

function readCookie(req, name) {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("="));
  }
  return "";
}

function setSessionCookie(req, res, value, maxAge) {
  // Fly.io ends HTTPS at its proxy and passes the original scheme along.
  const secure = req.secure || req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
  res.set("Set-Cookie", `${COOKIE}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure}`);
}

async function logIn(req, res, username) {
  setSessionCookie(req, res, await accounts.sessionToken(username), COOKIE_MAX_AGE);
  res.json({ editor: true, username });
}

// Whose profile and social side a request uses: the logged-in account's, or with no
// accounts, this computer's one (null). People who aren't logged in get a guest's.
const owner = (req) => (ACCOUNTS ? req.user : null);
const guest = (req) => ACCOUNTS && !req.user;
const myProfile = (req) => (guest(req) ? profiles.guestProfile() : profiles.getProfile(owner(req)));

// Visitors who haven't logged in don't see the private notes on recipes.
const publicRecipe = ({ myNotes: _myNotes, ...recipe }) => recipe;
const forViewer = (req, recipe) => (recipe && !req.editor ? publicRecipe(recipe) : recipe);

// "You" and "liked" depend on who's looking. Usernames and who liked what stay on the server.
const isYours = (req, author) => (ACCOUNTS ? Boolean(req.user) && author?.username === req.user : Boolean(author?.you));
const byline = (req, { username: _username, ...author }) => ({ ...author, you: isYours(req, { ...author, username: _username }) });
function postForViewer(req, post) {
  if (!post) return post;
  const { likedBy = [], ...rest } = post;
  return {
    ...rest,
    author: byline(req, post.author),
    comments: (post.comments ?? []).map((c) => ({ ...c, author: byline(req, c.author) })),
    liked: ACCOUNTS ? Boolean(req.user) && likedBy.includes(req.user) : Boolean(post.liked),
    recipe: post.recipe && !req.editor ? publicRecipe(post.recipe) : post.recipe,
  };
}

// A few wrong passwords in a row from one address make it wait 15 minutes, and one
// address can make only a few accounts an hour.
const failures = new Map();
const FAILURE_LIMIT = 8;
const LOCKOUT_MS = 15 * 60 * 1000;
const signups = new Map();
const SIGNUP_LIMIT = 5;
const SIGNUP_WINDOW_MS = 60 * 60 * 1000;
const clientAddress = (req) => req.headers["fly-client-ip"] || req.socket.remoteAddress || "unknown";

// Photos arrive base64-encoded inside JSON, so allow generous bodies.
app.use(express.json({ limit: "40mb" }));
app.use(express.static(path.resolve("public")));

app.use("/api", async (req, res, next) => {
  req.user = ACCOUNTS ? await accounts.sessionUser(readCookie(req, COOKIE)) : null;
  req.editor = !ACCOUNTS || Boolean(req.user);
  if (req.editor || req.method === "GET" || req.method === "HEAD" || req.path === "/session" || req.path === "/account") return next();
  res.status(401).json({ error: "Log in to make changes.", signIn: true });
});

app.get("/api/status", (req, res) => {
  res.json({ ai: aiAvailable(), editor: req.editor, publicView: ACCOUNTS, username: req.user });
});

// Signing up: a new username and password, and you're logged in straight away.
app.post("/api/account", async (req, res, next) => {
  if (!ACCOUNTS) return res.json({ editor: true });
  try {
    const who = clientAddress(req);
    const recent = (signups.get(who) ?? []).filter((t) => Date.now() - t < SIGNUP_WINDOW_MS);
    if (recent.length >= SIGNUP_LIMIT) return res.status(429).json({ error: "That's a lot of new accounts. Try again in an hour." });
    const username = await accounts.createAccount(req.body?.username, req.body?.password);
    signups.set(who, [...recent, Date.now()]);
    await logIn(req, res, username);
  } catch (err) {
    if (err instanceof accounts.AccountError) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

app.post("/api/session", async (req, res) => {
  if (!ACCOUNTS) return res.json({ editor: true });
  const who = clientAddress(req);
  const record = failures.get(who);
  if (record && record.count >= FAILURE_LIMIT && Date.now() - record.last < LOCKOUT_MS) {
    return res.status(429).json({ error: "Too many tries. Wait 15 minutes, then try again." });
  }
  const username = await accounts.checkPassword(req.body?.username, req.body?.password);
  if (!username) {
    const fresh = !record || Date.now() - record.last >= LOCKOUT_MS;
    failures.set(who, { count: fresh ? 1 : record.count + 1, last: Date.now() });
    return res.status(401).json({ error: "That username and password don't match." });
  }
  failures.delete(who);
  await logIn(req, res, username);
});

app.delete("/api/session", (req, res) => {
  setSessionCookie(req, res, "", 0);
  res.json({ editor: !ACCOUNTS });
});

app.post("/api/extract", async (req, res, next) => {
  try {
    const { url, text, voice, files, note, generate } = req.body ?? {};
    let recipe;
    if (generate) recipe = await generateRecipe(generate);
    else if (url) recipe = await extractFromUrl(url);
    else if (files?.length) recipe = await extractFromFiles(files, note);
    else if (voice) recipe = await extractFromVoice(voice);
    else if (text) recipe = await extractFromText(text);
    else throw new ExtractError("Provide a link, some text, a voice memo, or a photo.", 400);
    res.json(recipe);
  } catch (err) {
    next(err);
  }
});

app.post("/api/assistant", async (req, res, next) => {
  try {
    const recipe = (await store.getRecipe(req.body?.recipeId)) ?? sampleRecipe(String(req.body?.recipeId ?? ""));
    if (!recipe) return res.status(404).json({ error: "Recipe not found." });
    const question = String(req.body?.question ?? "").trim().slice(0, 1000);
    if (!question) return res.status(400).json({ error: "Ask a question first." });
    const history = (Array.isArray(req.body?.history) ? req.body.history : [])
      .slice(-12)
      .filter((m) => (m?.role === "user" || m?.role === "assistant") && typeof m.text === "string" && m.text.trim())
      .map((m) => ({ role: m.role, content: m.text.slice(0, 2000) }));
    while (history[0]?.role === "assistant") history.shift();
    res.json({ answer: await askAssistant(recipe, history, question) });
  } catch (err) {
    next(err);
  }
});

app.get("/api/profile", async (req, res) => {
  res.json(await myProfile(req));
});

app.patch("/api/profile", async (req, res) => {
  res.json(await profiles.updateProfile(owner(req), req.body ?? {}));
});

app.get("/api/recipes", async (req, res) => {
  res.json((await store.listRecipes()).map((r) => forViewer(req, r)));
});

app.post("/api/recipes", async (req, res) => {
  if (!req.body?.title) return res.status(400).json({ error: "A recipe needs a title." });
  res.status(201).json(await store.saveRecipe(req.body));
});

app.get("/api/recipes/:id", async (req, res) => {
  const recipe = await store.getRecipe(req.params.id);
  if (!recipe) return res.status(404).json({ error: "Recipe not found." });
  res.json(forViewer(req, recipe));
});

app.patch("/api/recipes/:id", async (req, res) => {
  const recipe = await store.updateRecipe(req.params.id, req.body ?? {});
  if (!recipe) return res.status(404).json({ error: "Recipe not found." });
  res.json(recipe);
});

app.delete("/api/recipes/:id", async (req, res) => {
  const ok = await store.deleteRecipe(req.params.id);
  if (!ok) return res.status(404).json({ error: "Recipe not found." });
  res.status(204).end();
});

app.get("/api/categories", async (_req, res) => {
  res.json(await store.listCategories());
});

app.post("/api/categories", async (req, res) => {
  const name = req.body?.name?.trim();
  if (!name) return res.status(400).json({ error: "Category name is required." });
  res.status(201).json(await store.addCategory(name));
});

app.patch("/api/categories/:name", async (req, res) => {
  const to = req.body?.name?.trim();
  if (!to) return res.status(400).json({ error: "New name is required." });
  const result = await store.renameCategory(req.params.name, to);
  if (!result) return res.status(404).json({ error: "Category not found." });
  res.json(result);
});

app.delete("/api/categories/:name", async (req, res) => {
  res.json(await store.deleteCategory(req.params.name));
});

app.get("/api/community", async (req, res) => {
  const { posts, ...rest } = await feed.getFeed();
  res.json({ ...rest, posts: posts.map((p) => postForViewer(req, p)) });
});

app.get("/api/community/posts/:id", async (req, res) => {
  const post = await feed.getPost(req.params.id);
  if (!post) return res.status(404).json({ error: "Post not found." });
  res.json(postForViewer(req, post));
});

// Starting a group. You join it straight away.
app.post("/api/community/communities", async (req, res) => {
  const name = String(req.body?.name ?? "").trim().slice(0, 60);
  const about = String(req.body?.about ?? "").trim().slice(0, 200);
  if (!name) return res.status(400).json({ error: "Give your group a name." });
  const community = await feed.createCommunity({ name, about, local: Boolean(req.body?.local) });
  const profile = await profiles.getProfile(owner(req));
  await profiles.updateProfile(owner(req), { joined: [...(profile.joined ?? []), community.id] });
  res.status(201).json(community);
});

// One photo of what you cooked, already downscaled in the browser; anything else is ignored.
const photoFrom = (body) =>
  typeof body?.photo === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(body.photo) && body.photo.length < 1_500_000 ? body.photo : null;

// Posts and comments are signed with your profile name (or your username until you've
// set one), and on the live site, your account.
const authorOf = async (req) => ({ name: (await profiles.getProfile(owner(req))).name || req.user || "You", username: owner(req) });

app.post("/api/community/posts", async (req, res) => {
  const { community, recipeId, made } = req.body ?? {};
  const caption = String(req.body?.caption ?? "").trim().slice(0, 2000);
  const photo = photoFrom(req.body);
  if (!(await feed.listCommunities()).some((c) => c.id === community)) return res.status(400).json({ error: "Pick a group to post to." });
  const recipe = recipeId ? await store.getRecipe(recipeId) : null;
  if (recipeId && !recipe) return res.status(404).json({ error: "That recipe isn't in your library anymore." });
  if (!caption && !recipe && !photo) return res.status(400).json({ error: "Add a caption, a photo or a recipe." });
  const author = await authorOf(req);
  // A photo of a recipe means you made it, so it's marked that way without asking.
  const post = await feed.addPost({ community, caption, recipe, made: Boolean(made) || Boolean(photo && recipe), author, photo });
  res.status(201).json(postForViewer(req, post));
});

app.post("/api/community/posts/:id/like", async (req, res) => {
  const post = await feed.setLiked(req.params.id, Boolean(req.body?.liked), owner(req));
  if (!post) return res.status(404).json({ error: "Post not found." });
  res.json(postForViewer(req, post));
});

app.post("/api/community/posts/:id/comments", async (req, res) => {
  const text = String(req.body?.text ?? "").trim().slice(0, 1000);
  const photo = photoFrom(req.body);
  if (!text && !photo) return res.status(400).json({ error: "Write a comment or add a photo first." });
  const post = await feed.addComment(req.params.id, text, await authorOf(req), photo);
  if (!post) return res.status(404).json({ error: "Post not found." });
  res.status(201).json(postForViewer(req, post));
});

app.delete("/api/community/posts/:id", async (req, res) => {
  const ok = await feed.deletePost(req.params.id, (post) => isYours(req, post.author));
  if (!ok) return res.status(404).json({ error: "You can only delete your own posts." });
  res.status(204).end();
});

// The Midfi layout's saves, RSVPs, friends and hosted dinners (see lib/social.js).
// Each handler sends a 400 with the reason when a change doesn't make sense.
const respond = (fn) => async (req, res) => {
  try {
    const result = await fn(req);
    if (result === null) return res.status(404).json({ error: "That event isn't one of yours." });
    if (result === undefined) return res.status(204).end();
    res.json(result);
  } catch (err) {
    if (err.status !== 400) throw err;
    res.status(400).json({ error: err.message });
  }
};
app.get("/api/social", respond((req) => (guest(req) ? social.guestSocial() : social.getSocial(owner(req)))));
app.patch("/api/social", respond((req) => social.updateSocial(owner(req), req.body)));
app.post("/api/social/events", respond((req) => social.hostEvent(owner(req), req.body)));
app.put("/api/social/events/:id", respond((req) => social.hostEvent(owner(req), req.body, req.params.id)));
app.delete("/api/social/events/:id", respond(async (req) => ((await social.cancelEvent(owner(req), req.params.id)) ? undefined : null)));

// SPA fallback so deep links like /recipe/<id> load the app.
app.get(/^\/(?!api\/).*/, (_req, res) => {
  res.sendFile(path.resolve("public/index.html"));
});

app.use((err, _req, res, _next) => {
  if (err instanceof ExtractError) return res.status(err.status).json({ ...err.extra, error: err.message });
  if (err.type === "entity.too.large") {
    return res.status(413).json({ error: "Those files are too large. Try fewer or smaller photos." });
  }
  console.error(err);
  res.status(500).json({ error: "Something went wrong on our end." });
});

app.listen(PORT, () => {
  console.log(`\n  🍝 Al Dente is running at http://localhost:${PORT}\n`);
  if (!aiAvailable()) {
    console.log("  Note: no ANTHROPIC_API_KEY set. Every import works without AI; add a key");
    console.log("  in .env to have Claude read photos, posts and pasted text in one step.\n");
  }
});
