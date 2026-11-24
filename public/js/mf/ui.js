// Shared pieces for the Midfi layout (the cleaned-up mid-fidelity Figma design):
// the social state, recipe and event lookups, and the components every Midfi screen
// uses (header, avatars, recipe cards on wooden shelves, the + sheet, the splash).
import { app, state, api, esc, refreshLibrary, toast } from "../core.js";
import { icon } from "./icons.js";
import { PEOPLE, RECIPES, FRIENDS, REQUESTS, REQUESTED_AT_START, SAMPLE_MESSAGES, sampleRecipe, sampleEvents, localISO } from "./samples.js";

export { icon, PEOPLE, localISO };

// ---------------------------------------------------------------------------
// Data

export async function loadSocial({ fresh = false } = {}) {
  const jobs = [];
  if (fresh || !state.social) jobs.push(api("/api/social").then((s) => (state.social = s)));
  if (fresh || !state.mfLoaded) jobs.push(refreshLibrary().then(() => (state.mfLoaded = true)));
  await Promise.all(jobs);
  return state.social;
}

// One change, e.g. { save: { id, on: true } }. The screen redraws from state.social.
export async function socialChange(change) {
  state.social = await api("/api/social", { method: "PATCH", body: change });
  return state.social;
}

export const mine = () => state.recipes ?? [];
export const allRecipes = () => [...mine(), ...RECIPES];
export const isMine = (r) => !r.sample;

export async function getRecipe(id) {
  return sampleRecipe(id) ?? api(`/api/recipes/${id}`);
}
export const findRecipe = (id) => sampleRecipe(id) ?? mine().find((r) => r.id === id) ?? null;

export const isSaved = (id) => Boolean(state.social?.saved?.[id]);
export async function toggleSave(id) {
  const on = !isSaved(id);
  await socialChange({ save: { id, on } });
  toast(on ? "Saved" : "Removed from Saved");
  return on;
}

// How many times you've made a recipe: your own keep their history on the recipe,
// sample recipes in data/social.json.
export const timesCooked = (r) => (r.sample ? state.social?.cooked?.[r.id]?.length ?? 0 : r.cooked?.length ?? 0);

// "1 hr 30 min", "PT45M" or "25 min" → minutes. Recipes without times return 0.
export function toMinutes(text) {
  if (!text) return 0;
  const t = String(text);
  const iso = t.match(/^P(?:T)?(?:(\d+)H)?(?:(\d+)M)?/i);
  if (iso && (iso[1] || iso[2])) return Number(iso[1] || 0) * 60 + Number(iso[2] || 0);
  const h = t.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/i);
  const m = t.match(/(\d+)\s*(?:m|min|mins|minute|minutes)\b/i);
  if (h || m) return Math.round(Number(h?.[1] || 0) * 60 + Number(m?.[1] || 0));
  const n = t.match(/^\s*(\d+)\s*$/);
  return n ? Number(n[1]) : 0;
}
export const minutesOf = (r) => r.minutes || toMinutes(r.totalTime) || toMinutes(r.prepTime) + toMinutes(r.cookTime);
export function fmtMinutes(m) {
  if (!m) return "";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} hr ${rest}` : `${h} hr`;
}
export const levelOf = (r) => r.level || (minutesOf(r) <= 30 ? "Easy" : minutesOf(r) <= 60 ? "Medium" : "Project");
export const servingsOf = (r) => Number(String(r.yield ?? "").match(/\d+/)?.[0]) || 0;

// ---------------------------------------------------------------------------
// People

export const initials = (name = "") =>
  name.trim().split(/\s+/).map((w) => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase() || "?";

export function you() {
  const p = state.profile ?? {};
  return { you: true, name: p.name || "You", full: p.name || "You", color: "#e3aa4a", photo: p.photo };
}
export const person = (id) => (id === "you" ? you() : PEOPLE[id] ?? { name: "Neighbor", full: "Neighbor", color: "#6f6359" });

export function avatar(p, size = 32, extra = "") {
  const inner = p.photo ? `<img src="${esc(p.photo)}" alt="">` : esc(initials(p.full ?? p.name));
  return `<span class="mf-av ${p.you ? "is-you" : ""} ${extra}" style="--av:${p.color};--s:${size}px" aria-hidden="true">${inner}</span>`;
}

// A row of overlapping avatars with a "+3" chip when there are more.
export function avatarStack(ids, max = 4, size = 30) {
  const shown = ids.slice(0, max);
  const more = ids.length - shown.length;
  return `<span class="mf-stack">${shown.map((id) => avatar(person(id), size)).join("")}${more > 0 ? `<span class="mf-av mf-av-more" style="--s:${size}px">+${more}</span>` : ""}</span>`;
}

// Friends start from the samples; your accepts, adds and declines override them.
export function friendStatus(id) {
  const tap = state.social?.friends?.[id];
  if (tap) return tap;
  if (FRIENDS.includes(id)) return "friend";
  if (REQUESTS.includes(id)) return "request";
  if (REQUESTED_AT_START.includes(id)) return "requested";
  return "none";
}
export const friendIds = () => Object.keys(PEOPLE).filter((id) => friendStatus(id) === "friend");
export const requestIds = () => REQUESTS.filter((id) => friendStatus(id) === "request");

export const nameList = (ids, max = 3) => {
  const names = ids.slice(0, max).map((id) => person(id).name.split(" ")[0]);
  const more = ids.length - names.length;
  if (more > 0) return `${names.join(", ")} and ${more} other${more === 1 ? "" : "s"}`;
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0] ?? "";
};

// ---------------------------------------------------------------------------
// Events: the sample dinners plus the ones you host, with your RSVP applied.

const STYLE_TAGS = { potluck: "Potluck", cooking: "Host is cooking", together: "Cook together" };

export function events() {
  const s = state.social ?? {};
  const hosted = (s.hosted ?? []).map((h) => ({
    ...h, hostId: "you", going: h.guests ?? [], distance: "Your place", mine: true,
    tags: [h.theme, STYLE_TAGS[h.style]].filter(Boolean), about: h.note,
    bring: h.bring ?? [], menu: (h.menu ?? []).map((m) => ({ ...m, by: "you" })),
  }));
  return [...hosted, ...sampleEvents()]
    .map((e) => {
      const rsvp = e.mine ? "host" : s.rsvps?.[e.id] ?? null;
      const claims = s.claims?.[e.id] ?? [];
      const going = rsvp === "in" ? [...e.going, "you"] : e.going;
      // If the host allows +1s and you're bringing one, they take a seat too.
      const plusOne = Boolean(e.plusOnes && rsvp === "in" && s.plusOnes?.[e.id]);
      const filled = Math.min(e.seats, going.length + 1 + (plusOne ? 1 : 0));
      // Where it is, by neighborhood only: nobody's address or distance. Your own dinners
      // show the neighborhood from Settings → Location.
      const where = e.mine ? state.profile?.area || "Your place" : e.area || "Nearby";
      return {
        ...e, where, rsvp, going, filled, plusOne, left: e.seats - filled, full: filled >= e.seats && rsvp !== "in",
        bring: e.bring.map((b) => (claims.includes(b.item) ? { ...b, by: "you" } : b)),
        saved: Boolean(s.savedEvents?.[e.id]),
      };
    })
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}
export const findEvent = (id) => events().find((e) => e.id === id) ?? null;

export const eventDate = (e) => new Date(`${e.date}T${e.time || "18:30"}`);
export const fmtTime = (e) => eventDate(e).toLocaleTimeString(undefined, { hour: "numeric", minute: eventDate(e).getMinutes() ? "2-digit" : undefined });
export const dow = (e, style = "short") => eventDate(e).toLocaleDateString(undefined, { weekday: style });
export const dayNum = (e) => eventDate(e).getDate();
export const fmtLongDate = (e) => eventDate(e).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });

export const seatsBar = (e, cls = "") => `<span class="mf-bar ${cls}" aria-hidden="true"><span style="width:${Math.round((e.filled / e.seats) * 100)}%"></span></span>`;

// ---------------------------------------------------------------------------
// Direct messages: each friend's thread, their sample messages and yours in time order.

export function thread(id) {
  const theirs = (SAMPLE_MESSAGES[id] ?? []).map((m) => ({ from: id, text: m.text, at: new Date(Date.now() - m.minutes * 60000).toISOString() }));
  return [...theirs, ...(state.social?.messages?.[id] ?? [])].sort((a, b) => a.at.localeCompare(b.at));
}
export function threads() {
  const ids = [...new Set([...Object.keys(SAMPLE_MESSAGES), ...Object.keys(state.social?.messages ?? {})])].filter((id) => PEOPLE[id]);
  return ids
    .map((id) => {
      const list = thread(id);
      const last = list[list.length - 1];
      return { id, last, unread: last && last.from !== "you" && (!state.social?.readMessages?.[id] || state.social.readMessages[id] < last.at) };
    })
    .filter((t) => t.last)
    .sort((a, b) => b.last.at.localeCompare(a.last.at));
}

// ---------------------------------------------------------------------------
// Components

// The header on the main tabs: the logo (Discover) or a page title, then the layout
// menu, the bell and your avatar, which open notifications and your account.
export function header({ title = "", sub = "", logo = false } = {}) {
  const unread = !state.social?.readAt;
  // Cozy: a slim bar with the logo and the buttons that stays at the top as you scroll,
  // then the page title under it.
  if (document.documentElement.dataset.layout === "cozy" && title) {
    const unreadDms = threads().some((t) => t.unread);
    return `<div class="mf-head-row cozy-topbar"><a class="mf-logo cozy-head-logo" href="/" data-link aria-label="al Dente, home"></a>
        <div class="mf-head-actions">
          <button class="mf-round cozy-theme" type="button" data-theme-toggle aria-label="Switch between light and dark">${icon("sun", 22)}${icon("moon", 22)}</button>
          <a class="mf-round" href="/messages" data-link data-edit aria-label="Messages${unreadDms ? ", unread" : ""}">${icon("message", 20)}${unreadDms ? `<span class="mf-dot"></span>` : ""}</a>
          <a class="mf-round" href="/notifications" data-link aria-label="Notifications${unread ? ", unread" : ""}">${icon("bell")}${unread ? `<span class="mf-dot"></span>` : ""}</a>
          <a class="mf-me" href="/profile" data-link aria-label="Your account">${avatar(you(), 44)}</a>
        </div>
      </div>
      <header class="mf-head cozy-head"><h1 class="mf-title">${esc(title)}</h1>${sub ? `<p class="mf-sub">${esc(sub)}</p>` : ""}</header>`;
  }
  return `<header class="mf-head">
      <div class="mf-head-row">
        ${logo ? `<h1 class="mf-logo" aria-label="al Dente"></h1>` : `<h1 class="mf-title">${esc(title)}</h1>`}
        <div class="mf-head-actions">
          <button class="mf-round mf-burger" type="button" data-layout-menu aria-label="Appearance" aria-expanded="false" aria-controls="layout-menu"><span class="burger-bars" aria-hidden="true"><span></span><span></span><span></span></span></button>
          <a class="mf-round" href="/notifications" data-link aria-label="Notifications${unread ? ", unread" : ""}">${icon("bell")}${unread ? `<span class="mf-dot"></span>` : ""}</a>
          <a class="mf-me" href="/profile" data-link aria-label="Your account">${avatar(you(), 44)}</a>
        </div>
      </div>
      ${sub ? `<p class="mf-sub">${esc(sub)}</p>` : ""}
    </header>`;
}

// A focused screen's top bar: round back button, centered title, optional action.
export function topbar(title = "", { back = "/", action = "" } = {}) {
  return `<header class="mf-top">
      <a class="mf-round mf-back" href="${esc(back)}" data-link data-back aria-label="Back">${icon("back")}</a>
      <span class="mf-top-title">${esc(title)}</span>
      <span class="mf-top-action">${action}</span>
    </header>`;
}

// The photo, or the design's placeholder: a beige box with a picture icon.
export function photo(r, cls = "") {
  return `<span class="mf-photo ${cls}">${r?.image || r?.cover ? `<img src="${esc(r.image || r.cover)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}${icon("photo")}</span>`;
}

// A recipe card that sits on a shelf. meta replaces the time line; badge sits top right.
export function card(r, { meta, metaIcon = "clock", badge = "", draft = false } = {}) {
  const m = meta ?? [fmtMinutes(minutesOf(r)), r.sample ? person(r.authorId).name.split(" ")[0] : ""].filter(Boolean).join(" · ");
  return `<a class="mf-card" href="/recipe/${esc(r.id)}" data-link>
      <span class="mf-card-photo">${photo(r)}${badge ? `<span class="mf-badge">${badge}</span>` : ""}${draft ? `<span class="mf-draft">Draft</span>` : ""}</span>
      <span class="mf-card-title">${esc(r.title)}</span>
      ${m ? `<span class="mf-card-meta">${icon(metaIcon, 11)}${esc(m)}</span>` : ""}
    </a>`;
}

export const savedBadge = `<span class="mf-badge-saved">${icon("bookmark", 12)}</span>`;
export const authorBadge = (r) => (r.sample ? avatar(person(r.authorId), 22, "mf-av-ring") : "");

// A titled shelf: cards in a row that scrolls sideways, standing on a wooden plank.
export function shelf({ title, count, seeAll, label, cards, empty = "" }) {
  return `<section class="mf-shelf">
      ${title ? `<div class="mf-section-head"><h2 class="mf-h2">${esc(title)}</h2>
        <span class="mf-section-side">${count ? `<span class="mf-muted">${esc(count)}</span>` : ""}${seeAll ? `<a class="mf-see" href="${esc(seeAll)}" data-link>See all</a>` : ""}</span></div>` : ""}
      ${cards.length ? `<div class="mf-shelf-row"><div class="mf-shelf-cards">${cards.join("")}</div>${plank(label)}</div>` : empty}
    </section>`;
}
export const plank = (label = "") => `<div class="mf-plank" aria-hidden="true"><span>${esc(label)}</span></div>`;

export function sectionHead(title, side = "") {
  return `<div class="mf-section-head"><h2 class="mf-h2">${esc(title)}</h2><span class="mf-section-side">${side}</span></div>`;
}

// The + button's sheet: add a recipe or host an event.
export function openAddSheet() {
  document.querySelector(".mf-add-overlay")?.remove();
  const overlay = document.createElement("div");
  overlay.className = "mf-add-overlay";
  overlay.innerHTML = `<button class="mf-scrim" type="button" aria-label="Close"></button>
    <div class="mf-sheet" role="dialog" aria-modal="true" aria-labelledby="add-title">
      <span class="mf-handle"></span>
      <h2 class="mf-h1" id="add-title">${document.documentElement.dataset.layout === "cozy" ? "What's new?" : "What are you adding?"}</h2>
      <p class="mf-sub">Share something you cooked, or gather people around the table.</p>
      <div class="mf-add-grid">
        ${document.documentElement.dataset.layout === "cozy" ? `<a class="mf-add-card" href="/community/new" data-link><span class="mf-tile tile-plum">${icon("message")}</span>
          <span class="mf-h3">New post</span><span class="mf-small">What you cooked, a photo, or any kitchen thought.</span>
          <span class="mf-add-go">Write a post ${icon("arrow")}</span></a>` : `<a class="mf-add-card" href="/add" data-link><span class="mf-tile tile-tomato">${icon("pot")}</span>
          <span class="mf-h3">Recipe</span><span class="mf-small">Share a dish with the community or save it to your bookshelf.</span>
          <span class="mf-add-go">Add recipe ${icon("arrow")}</span></a>`}
        <a class="mf-add-card is-plum" href="/events/new" data-link><span class="mf-tile tile-plum">${icon("calplus")}</span>
          <span class="mf-h3">${document.documentElement.dataset.layout === "cozy" ? "New event" : "Event"}</span><span class="mf-small">Host a dinner, set the menu and invite guests.</span>
          <span class="mf-add-go">Host event ${icon("arrow")}</span></a>
        ${document.documentElement.dataset.layout === "cozy" ? `<a class="mf-add-card" href="/community/create" data-link><span class="mf-tile tile-green">${icon("users")}</span>
          <span class="mf-h3">New group</span><span class="mf-small">Start a group around something you love to cook.</span>
          <span class="mf-add-go">Start one ${icon("arrow")}</span></a>` : ""}
      </div>
      <button class="mf-close" type="button" aria-label="Close">${icon("close")}</button>
    </div>`;
  document.body.append(overlay);
  const close = () => overlay.remove();
  overlay.querySelector(".mf-scrim").addEventListener("click", close);
  overlay.querySelector(".mf-close").addEventListener("click", close);
  overlay.addEventListener("click", (e) => e.target.closest("a[data-link]") && close());
  const onKey = (e) => {
    if (e.key !== "Escape") return;
    close();
    document.removeEventListener("keydown", onKey);
  };
  document.addEventListener("keydown", onKey);
  overlay.querySelector(".mf-add-card").focus();
}

// A bottom sheet for pickers inside Midfi screens. Returns the overlay.
export function sheet(title, body, { sub = "" } = {}) {
  const overlay = document.createElement("div");
  overlay.className = "mf-add-overlay";
  overlay.innerHTML = `<button class="mf-scrim" type="button" aria-label="Close"></button>
    <div class="mf-sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <span class="mf-handle"></span><h2 class="mf-h2">${esc(title)}</h2>${sub ? `<p class="mf-sub">${esc(sub)}</p>` : ""}${body}</div>`;
  app.append(overlay);
  overlay.querySelector(".mf-scrim").addEventListener("click", () => overlay.remove());
  return overlay;
}

// The design's splash phrases, shown while something loads.
const PHRASES = ["What's cookin'", "Wok you looking at?", "mmm, that looks good", "What's on the menu?", "Bon Appetit!"];
export function splash(note = "") {
  const el = document.createElement("div");
  el.className = "mf-splash";
  el.setAttribute("role", "status");
  el.innerHTML = `<p class="mf-splash-line">${PHRASES[0]}</p>${note ? `<p class="mf-splash-note">${esc(note)}</p>` : ""}`;
  document.body.append(el);
  let i = 0;
  const timer = setInterval(() => {
    const line = el.querySelector(".mf-splash-line");
    line.classList.remove("in");
    void line.offsetWidth;
    line.textContent = PHRASES[++i % PHRASES.length];
    line.classList.add("in");
  }, 1800);
  return () => {
    clearInterval(timer);
    el.remove();
  };
}

// Tabs that switch a list without leaving the screen.
export function seg(name, options, current) {
  return `<div class="mf-seg" role="tablist">${options.map(([id, label]) => `<button type="button" role="tab" data-${name}="${esc(id)}" class="${id === current ? "is-on" : ""}" aria-selected="${id === current}">${esc(label)}</button>`).join("")}</div>`;
}
export function chips(name, options, current) {
  return `<div class="mf-chips">${options.map(([id, label]) => `<button type="button" data-${name}="${esc(id)}" class="mf-chip ${id === current ? "is-on" : ""}" aria-pressed="${id === current}">${label}</button>`).join("")}</div>`;
}

// Back buttons return to the screen you came from when you got here inside the app
// (state.navigated, set by navigate() in core.js); opened fresh, they use their link.
document.addEventListener(
  "click",
  (e) => {
    const back = e.target.closest("a[data-back]");
    if (!back || e.metaKey || e.ctrlKey || !state.navigated) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    history.back();
  },
  true,
);
