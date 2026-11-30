// Al Dente web app. Screens follow the wireframe in wireframe/ and render into #app;
// the tab bar in index.html stays put and hides on focused screens. Each tab's
// screens live in public/js/.
import { app, state, api, navigate, setRouter, leave, applyTheme, loadStatus, visitorLooks, toast, esc, isLayout, confirmDialog } from "./js/core.js";
import { renderLibrary, renderImport, renderShare } from "./js/library.js";
import { blankRecipe, renderForm, renderSaved, renderRecipe, renderDone } from "./js/recipe.js";
import { renderCook } from "./js/cook.js";
import { renderCookbook, renderDevice, renderSend, renderPreview, renderSent, renderBook } from "./js/cookbook.js";
import { renderFeed, renderPost, renderNewPost, renderFindCommunities, renderCommunityRecipe, renderPerson, renderCreateCommunity } from "./js/community.js";
import { renderGuided, renderVideo } from "./js/scan.js";
import { renderFileImport } from "./js/fileimport.js";
import { wireLayoutMenu } from "./js/layout-menu.js";
import { renderStart, renderSignUp, started } from "./js/start.js";
import { renderWelcome, renderSetupProfile, renderSetupDietary, renderSetupCookbook, renderProfile, renderEditProfile, renderSettings, renderSignIn } from "./js/profile.js";
// The Midfi layout (the cleaned-up mid-fidelity Figma design) has its own tabs and screens.
import { icon } from "./js/mf/icons.js";
import { openAddSheet, getRecipe } from "./js/mf/ui.js";
import { renderDiscover, renderSavedTab, renderShelfPage, renderKitchen } from "./js/mf/shelves.js";
import { renderRecipePage, renderAddRecipe, renderReview, renderCooked } from "./js/mf/recipe.js";
import { renderEvents, renderEvent, renderHost } from "./js/mf/events.js";
import { renderAccount, renderNotifications, renderFriends, renderAddFriends, renderWelcomeMf } from "./js/mf/people.js";
import { renderCommunityHome } from "./js/mf/home.js";
import { renderMessages, renderThread } from "./js/mf/messages.js";
import { renderSendSetup, renderSendCheck, renderSending } from "./js/mf/send.js";

const recipe = (id) => api(`/api/recipes/${id}`);

// [path pattern, render(match)]. The first match wins.
const ROUTES = [
  [/^\/welcome$/, renderWelcome],
  [/^\/setup\/profile$/, renderSetupProfile],
  [/^\/setup\/dietary$/, renderSetupDietary],
  [/^\/setup\/cookbook$/, renderSetupCookbook],
  [/^\/(add)?$/, (m) => renderLibrary({ sheet: Boolean(m[1]) })],
  [/^\/add\/(link|photo|text|voice|generate)$/, (m) => renderImport(m[1])],
  [/^\/add\/guided\/(photo|text|voice)$/, (m) => renderGuided(m[1])],
  [/^\/add\/video$/, () => renderVideo()],
  [/^\/add\/sort$/, () => renderVideo({ fromPage: true })],
  [/^\/add\/file$/, renderFileImport],
  [/^\/add\/file\/sort$/, () => renderVideo({ fromFile: true })],
  [/^\/add\/manual$/, () => renderForm(blankRecipe(), "new")],
  [/^\/share$/, renderShare],
  [/^\/preview$/, () => (state.preview ? renderForm(state.preview, "review") : navigate("/add", { replace: true }))],
  [/^\/saved\/([\w-]+)$/, async (m) => renderSaved(await recipe(m[1]))],
  [/^\/recipe\/([\w-]+)$/, async (m) => renderRecipe(await recipe(m[1]))],
  [/^\/recipe\/([\w-]+)\/edit$/, async (m) => renderForm(await recipe(m[1]), "edit")],
  [/^\/recipe\/([\w-]+)\/cook$/, async (m) => renderCook(await recipe(m[1]))],
  [/^\/recipe\/([\w-]+)\/done$/, async (m) => renderDone(await recipe(m[1]))],
  [/^\/cookbook$/, renderCookbook],
  [/^\/cookbook\/device$/, renderDevice],
  [/^\/cookbook\/send$/, renderSend],
  [/^\/cookbook\/preview$/, renderPreview],
  [/^\/cookbook\/sent$/, renderSent],
  [/^\/cookbook\/book$/, renderBook],
  [/^\/community$/, renderFeed],
  [/^\/community\/new$/, renderNewPost],
  [/^\/community\/find$/, renderFindCommunities],
  [/^\/community\/create$/, renderCreateCommunity],
  [/^\/community\/post\/([\w-]+)$/, (m) => renderPost(m[1])],
  [/^\/community\/post\/([\w-]+)\/recipe$/, (m) => renderCommunityRecipe(m[1])],
  [/^\/community\/person\/([^/]+)$/, (m) => renderPerson(decodeURIComponent(m[1]))],
  [/^\/profile$/, renderProfile],
  [/^\/profile\/edit$/, renderEditProfile],
  [/^\/settings$/, renderSettings],
  [/^\/signin$/, renderSignIn],
  [/^\/start$/, renderStart],
  [/^\/signup$/, renderSignUp],
];

// Midfi's screens come first; anything they don't cover (settings, sign-in, setup,
// importing from a link or a scan, the cookbook simulator) uses the shared screens above.
// Cozy also reaches Classic's library, profile and community from its tabs and menus.
const query = (key) => new URLSearchParams(location.search).get(key);
const MF_ROUTES = [
  [/^\/welcome$/, renderWelcomeMf],
  // Cozy's home is Community, which takes in Discover's search and the dinners.
  [/^\/(community)?$/, (m) => (isLayout("cozy") ? renderCommunityHome() : m[1] ? renderFeed() : renderDiscover())],
  [/^\/events$/, renderEvents],
  [/^\/events\/new$/, () => renderHost()],
  [/^\/events\/([\w-]+)\/edit$/, (m) => renderHost(m[1])],
  [/^\/events\/([\w-]+)$/, (m) => renderEvent(m[1])],
  [/^\/saved$/, renderSavedTab],
  [/^\/saved\/([\w-]+)$/, (m) => navigate(`/recipe/${m[1]}`, { replace: true })],
  [/^\/shelf\/([^/]+)$/, (m) => renderShelfPage(decodeURIComponent(m[1]))],
  [/^\/kitchen$/, renderKitchen],
  [/^\/library$/, () => renderLibrary({ sheet: false })],
  [/^\/me$/, renderProfile],
  [/^\/notifications$/, renderNotifications],
  [/^\/messages$/, renderMessages],
  [/^\/messages\/([\w-]+)$/, (m) => renderThread(m[1])],
  [/^\/profile$/, renderAccount],
  [/^\/friends$/, renderFriends],
  [/^\/friends\/add$/, renderAddFriends],
  [/^\/add$/, renderAddRecipe],
  [/^\/add\/manual$/, () => renderReview(blankRecipe(), "new")],
  [/^\/preview$/, () => (state.preview ? renderReview(state.preview, "review") : navigate("/add", { replace: true }))],
  [/^\/recipe\/([\w-]+)$/, async (m) => renderRecipePage(await getRecipe(m[1]))],
  [/^\/recipe\/([\w-]+)\/edit$/, async (m) => renderReview(await getRecipe(m[1]), "edit")],
  [/^\/recipe\/([\w-]+)\/cook$/, async (m) => renderCook(await getRecipe(m[1]))],
  [/^\/recipe\/([\w-]+)\/done$/, async (m) => renderCooked(await getRecipe(m[1]))],
  [/^\/cookbook\/send$/, () => (query("recipe") ? renderSendSetup(query("recipe")) : renderSend())],
  [/^\/cookbook\/check$/, () => renderSendCheck(query("recipe"))],
  [/^\/cookbook\/sending$/, () => renderSending(query("recipe"))],
];
const midfi = () => document.documentElement.dataset.screens === "midfi";

// Screens that only make changes. Visitors to the public view are sent to sign in.
const EDIT_SCREENS = /^\/(welcome|setup\/|add(\/|$)|share|preview$|saved\/|recipe\/[\w-]+\/(edit|done)$|community\/(new|find|create)$|messages(\/|$)|profile\/edit$|cookbook\/(send|preview|sent|check|sending)$|events\/(new|[\w-]+\/edit)$)/;

// Screens without the tab bar: setup, adding, reviewing, editing, cooking, and posting.
const FOCUS_SCREENS = /^\/(welcome|setup\/|add\/|share|preview$|saved\/|recipe\/[\w-]+\/(edit|cook|done)$|community\/(new|create)$|profile\/edit$|signin$|start$|signup$)/;
const TABS = [["cookbook", /^\/cookbook/], ["community", /^\/community/], ["profile", /^\/(profile|settings)/], ["recipes", /./]];
// In Midfi only the four tabs show the tab bar; everything else is a focused screen.
// Cozy adds Classic's community, library, cookbook and profile pages to those.
const MF_TABBED = /^\/(events|saved|kitchen|shelf\/[^/]+)?$/;
const COZY_TABBED = /^\/(events|saved|kitchen|shelf\/[^/]+|community|library|cookbook|profile|me)?$/;
const MF_TABS = [["events", /^\/events/], ["saved", /^\/(saved|shelf\/saved)/], ["kitchen", /^\/(kitchen|shelf\/kitchen)/], ["community", /^\/community/], ["library", /^\/library/], ["cookbook", /^\/cookbook/], ["profile", /^\/(profile|me|friends|notifications|settings)/], ["discover", /./]];
// Cozy's five tabs gather Midfi's and Classic's: Community holds Discover and Events;
// Recipes is the Library, sorted into your own collections.
const COZY_TAB = { discover: "community", events: "community", library: "recipes" };

// Screens animate into each other, unless the device asks for reduced motion.
const animates = () => document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches;
let enteringTimer;

async function render() {
  leave();
  const path = location.pathname;
  if (!state.editor && EDIT_SCREENS.test(path)) {
    return navigate(`/signin?next=${encodeURIComponent(path + location.search)}`, { replace: true });
  }
  // A new account goes straight to setting up its profile; this computer's kitchen starts at the welcome screen.
  if (state.editor && !state.profile.onboarded && !/^\/(welcome|setup\/|share|signin|start|signup)/.test(path)) return navigate(state.username ? "/setup/profile" : "/welcome", { replace: true });
  if (!animates()) return draw(path);
  // "entering" lets cards and posts animate in once per screen, not on every redraw.
  app.classList.add("entering");
  clearTimeout(enteringTimer);
  enteringTimer = setTimeout(() => app.classList.remove("entering"), 1000);
  document.startViewTransition(() => draw(path));
}

async function draw(path) {
  const mf = midfi();
  document.body.classList.toggle("is-focus", mf ? !(isLayout("cozy") ? COZY_TABBED : MF_TABBED).test(path) : FOCUS_SCREENS.test(path));
  let tab = (mf ? MF_TABS : TABS).find(([, re]) => re.test(path))[0];
  if (isLayout("cozy")) tab = COZY_TAB[tab] ?? tab;
  document.querySelectorAll(mf ? ".mf-nav [data-tab]" : ".nav [data-tab]").forEach((a) => {
    a.classList.toggle("is-active", a.dataset.tab === tab);
    if (a.dataset.tab === tab) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  document.querySelector(".mf-add-overlay")?.remove();
  window.scrollTo(0, 0);

  try {
    for (const [pattern, screen] of mf ? [...MF_ROUTES, ...ROUTES] : ROUTES) {
      const m = path.match(pattern);
      if (m) return await screen(m);
    }
    navigate("/", { replace: true });
  } catch (err) {
    document.body.classList.remove("is-focus");
    app.innerHTML = `<section class="screen"><div class="center-stack">
      <div class="big-emoji" aria-hidden="true">🥲</div><h1 class="h2">${esc(err.message)}</h1>
      <a class="btn" href="/" data-link>Back to library</a></div></section>`;
  }
}

setRouter(render);

// Every page has a back arrow, tabs included, in case you lose track of how you got
// there. Pages that already have one (or Cancel, or Exit) are left alone. It goes back
// through what you've visited (ui.js handles data-back); opened fresh, it goes home.
function addBack() {
  const path = location.pathname;
  if ((path === "/" && !state.navigated) || /^\/(welcome|setup\/|start|signup)/.test(path)) return;
  const screen = app.firstElementChild;
  if (!screen || screen.querySelector("[data-back], .auto-back")) return;
  const mfHead = screen.querySelector(".mf-head-row");
  const topbar = screen.querySelector(".topbar");
  const arrow = (cls) => `<a class="${cls} auto-back" href="/" data-link data-back aria-label="Back">${icon("back")}</a>`;
  if (mfHead) mfHead.insertAdjacentHTML("afterbegin", arrow("mf-round mf-back"));
  else if (topbar && !topbar.firstElementChild?.matches("a, button")) topbar.insertAdjacentHTML("afterbegin", arrow("topbar-back"));
}
// Screens sometimes redraw themselves (a chip, a tab), so check whenever the page changes.
new MutationObserver(addBack).observe(app, { childList: true });

// Midfi's tab bar: Discover, Events, the + button, Saved and My Kitchen. Built here
// so it can use the Figma icons; styles.css hides whichever bar isn't in use. Cozy
// shows its own five instead: Community, Recipes, the + button, Cookbook and Profile
// (midfi.css hides each layout's extra tabs).
document.querySelector(".mf-nav").innerHTML = `
  <a class="mf-nav-brand" href="/" data-link aria-label="al Dente home"><span class="mf-logo"></span></a>
  <a class="mf-tab mf-midfi-only" href="/" data-link data-tab="discover">${icon("search", 24)}<span>Discover</span></a>
  <a class="mf-tab mf-midfi-only" href="/events" data-link data-tab="events">${icon("calendar")}<span>Events</span></a>
  <a class="mf-tab mf-cozy-only" href="/" data-link data-tab="community">${icon("users", 24)}<span>Community</span></a>
  <a class="mf-tab mf-cozy-only" href="/library" data-link data-tab="recipes">${icon("chef")}<span>Recipes</span></a>
  <button class="mf-create" type="button" id="mf-add" aria-label="Add a recipe or host an event">${icon("plus")}<span class="mf-create-label">New</span></button>
  <a class="mf-tab mf-midfi-only" href="/saved" data-link data-tab="saved">${icon("bookmark")}<span>Saved</span></a>
  <a class="mf-tab mf-midfi-only" href="/kitchen" data-link data-tab="kitchen">${icon("chef")}<span>My Kitchen</span></a>
  <a class="mf-tab mf-cozy-only" href="/cookbook" data-link data-tab="cookbook">${icon("book", 24)}<span>Cookbook</span></a>
  <a class="mf-tab mf-cozy-only" href="/profile" data-link data-tab="profile">${icon("user", 24)}<span>Profile</span></a>`;
document.getElementById("mf-add").addEventListener("click", async () => {
  if (!state.editor) {
    const ok = await confirmDialog("Apron required", "You can look around all you like. Log in to add recipes.", "Log in");
    return ok && navigate(`/signin?next=${encodeURIComponent(location.pathname)}`);
  }
  openAddSheet();
});
wireLayoutMenu();

document.addEventListener("click", (e) => {
  const link = e.target.closest("a[data-link]");
  if (!link || e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  navigate(link.getAttribute("href"));
});
window.addEventListener("popstate", render);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !document.querySelector("dialog[open]")) document.querySelector(".overlay .scrim")?.click();
});
// A change a visitor can't make (or a sign-in that ran out) explains itself.
window.addEventListener("unhandledrejection", (e) => {
  if (e.reason?.status !== 401) return;
  e.preventDefault();
  toast("Log in to make changes");
});

try {
  [state.profile] = await Promise.all([api("/api/profile"), loadStatus()]);
} catch {
  // The server is unreachable; show the app with defaults rather than a blank page.
  state.profile = { onboarded: true, name: "", photo: null, dietary: [], dietaryOther: "", theme: "system", layout: "cozy", joined: [], cookbook: { connected: false, items: [] } };
}
// Visitors pick their own Light or Dark and layout, kept in their browser.
if (!state.editor) Object.assign(state.profile, visitorLooks());
applyTheme();
// The first visit opens on the choice to sign up or log in.
if (!started() && !/^\/(start|signin|signup)/.test(location.pathname)) history.replaceState(null, "", "/start");
render();
