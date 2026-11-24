// Midfi screens built from recipe shelves: Discover (home), Saved, a shelf's
// "See all" page, and My Kitchen. A shelf is a titled row of recipe cards standing
// on a wooden plank, as in the Figma file.
import { app, state, api, esc, plural, ago, toast, navigate, promptDialog, dietaryFlags } from "../core.js";
import {
  loadSocial, allRecipes, mine, isSaved, timesCooked, minutesOf, fmtMinutes, person, avatar, header, card, shelf, plank,
  savedBadge, authorBadge, events, seatsBar, dow, dayNum, fmtTime, icon, sectionHead, sheet, socialChange, photo, localISO,
} from "./ui.js";
import { RECIPES } from "./samples.js";

// ---------------------------------------------------------------------------
// Shelf definitions. Every "See all" link opens /shelf/<id>.

const savedList = () =>
  allRecipes()
    .filter((r) => isSaved(r.id))
    .sort((a, b) => state.social.saved[b.id].localeCompare(state.social.saved[a.id]));

const TIME_SHELVES = [
  ["hurry", "In a hurry", "Under 15 min", (m) => m <= 15],
  ["weeknight", "Weeknight wins", "15–30 min", (m) => m > 15 && m <= 30],
  ["wait", "Worth the wait", "30–60 min", (m) => m > 30 && m <= 60],
  ["weekend", "Weekend projects", "1 hr +", (m) => m > 60],
];

// "2d" → "2d ago"; "Yesterday" and dates read fine as they are.
export const agoText = (iso) => {
  const t = ago(iso || new Date().toISOString());
  return /^\d+[mhd]$/.test(t) ? `${t} ago` : t === "Just now" ? "just now" : t.replace(/^Yesterday$/, "yesterday");
};
const madeMeta = (r) => {
  const n = timesCooked(r);
  return n ? (n === 1 ? "Made once" : `Made ${n} times`) : `Added ${agoText(r.savedAt || r.createdAt)}`;
};
const privacyBadge = (r) => icon(r.shared ? "users" : "lock", 12);

function hostedRecipeIds() {
  const counts = new Map();
  for (const e of state.social.hosted ?? []) for (const m of e.menu ?? []) if (m.recipeId) counts.set(m.recipeId, (counts.get(m.recipeId) || 0) + 1);
  return counts;
}

export function shelfDef(id) {
  const byTime = (list) => [...list].sort((a, b) => minutesOf(a) - minutesOf(b));
  if (id === "trending") return { title: "Trending this week", label: "Trending this week", sub: "What your neighbors are saving", recipes: [...RECIPES].sort((a, b) => b.saves - a.saves).slice(0, 12) };
  if (id === "quick") return { title: "Quick weeknights", label: "Quick weeknights", sub: "20 minutes or less · shortest first", recipes: byTime(allRecipes().filter((r) => minutesOf(r) && minutesOf(r) <= 20)) };
  const t = TIME_SHELVES.find(([key]) => `saved-${key}` === id);
  if (t) {
    const list = byTime(savedList().filter((r) => t[3](minutesOf(r) || 999)));
    return { title: t[1], label: t[2], sub: `${t[2]} · ${plural(list.length, "saved recipe")} · shortest first`, recipes: list, badge: () => savedBadge, saved: true };
  }
  if (id.startsWith("saved-by-")) {
    const who = id.slice(9);
    const list = savedList().filter((r) => (r.authorId || "you") === who);
    const name = who === "you" ? "You" : person(who).name.split(" ")[0];
    return { title: who === "you" ? "Your own" : `From ${name}`, label: `From ${name}`, sub: plural(list.length, "saved recipe"), recipes: list, badge: () => savedBadge, saved: true };
  }
  if (id === "saved-recent") return { title: "Recently saved", label: "Recently saved", sub: "Newest first", recipes: savedList(), badge: () => savedBadge, saved: true };
  if (id === "kitchen-gotos") {
    return { title: "My go-tos", label: "My go-tos", sub: "Your recipes, most made first", recipes: mine().filter((r) => !r.draft).sort((a, b) => timesCooked(b) - timesCooked(a)), meta: madeMeta, metaIcon: "refresh", badge: privacyBadge };
  }
  if (id === "kitchen-tried") {
    return { title: "Tried & loved", label: "From friends", sub: "Neighbors' recipes you've made", recipes: RECIPES.filter((r) => timesCooked(r)), meta: madeMeta, metaIcon: "refresh", badge: authorBadge };
  }
  if (id === "kitchen-drafts") {
    return { title: "Still perfecting", label: "Drafts", sub: "Recipes you saved as drafts", recipes: mine().filter((r) => r.draft), meta: (r) => `Edited ${agoText(r.updatedAt || r.savedAt)}`, metaIcon: "pencil", badge: () => icon("pencil", 12), draft: true };
  }
  if (id === "kitchen-hosting") {
    const counts = hostedRecipeIds();
    return { title: "Hosting hits", label: "Hosting hits", sub: "On the menu at your dinners", recipes: allRecipes().filter((r) => counts.has(r.id)), meta: (r) => `Served ${plural(counts.get(r.id), "time")}`, metaIcon: "users", badge: () => icon("users", 12) };
  }
  if (id.startsWith("kitchen-cat-")) {
    const name = decodeURIComponent(id.slice(12));
    return { title: name, label: name, sub: "One of your shelves", recipes: mine().filter((r) => r.category === name && !r.draft), meta: madeMeta, metaIcon: "refresh", badge: privacyBadge };
  }
  return null;
}

// Discover's shelves are just labeled planks (bare), with no title or badges.
export function shelfFor(id, { count = true, limit = 8, empty, bare = false } = {}) {
  const d = bare ? { ...shelfDef(id), badge: () => "" } : shelfDef(id);
  if (!d.recipes.length && !empty) return "";
  return shelf({
    title: bare ? "" : d.title,
    count: count ? plural(d.recipes.length, "recipe") : "",
    seeAll: d.recipes.length > 3 || count ? `/shelf/${encodeURIComponent(id)}` : "",
    label: d.label,
    cards: d.recipes.slice(0, limit).map((r) => cardFor(r, d)),
    empty: empty ? `<p class="mf-empty">${esc(empty)}</p>` : "",
  });
}
const cardFor = (r, d) => card(r, { meta: d.meta?.(r), metaIcon: d.metaIcon, badge: d.badge?.(r) ?? (isSaved(r.id) ? savedBadge : ""), draft: d.draft });

// Rows of three cards, each on its own plank: the "See all" page and search results.
function shelfGrid(recipes, label, d = {}) {
  const rows = [];
  for (let i = 0; i < recipes.length; i += 3) rows.push(recipes.slice(i, i + 3));
  return rows.map((row, i) => `<div class="mf-shelf-row mf-grid-row"><div class="mf-shelf-cards">${row.map((r) => cardFor(r, d)).join("")}</div>${plank(i === 0 ? label : "")}</div>`).join("");
}
function shelfList(recipes, d = {}) {
  return `<div class="mf-list">${recipes.map((r) => `<a class="mf-row" href="/recipe/${esc(r.id)}" data-link>
      <span class="mf-row-photo">${photo(r)}</span>
      <span class="mf-row-text"><span class="mf-h4">${esc(r.title)}</span><span class="mf-small">${esc(d.meta?.(r) ?? [fmtMinutes(minutesOf(r)), r.sample ? person(r.authorId).name : ""].filter(Boolean).join(" · "))}</span></span>
      ${icon("chev")}</a>`).join("")}</div>`;
}

// ---------------------------------------------------------------------------
// Discover

export async function renderDiscover() {
  await loadSocial();
  const next = events().find((e) => !e.mine && e.date >= localISO(new Date()));
  app.innerHTML = `
    <section class="mf-screen">
      ${header({ logo: true })}
      <h2 class="mf-display">What is cooking tonight?</h2>
      <div class="mf-search-row">
        <label class="mf-search">${icon("search")}<input type="search" id="q" placeholder="Search recipes or ingredients" value="${esc(state.mfSearch ?? "")}" aria-label="Search recipes or ingredients"></label>
        <button class="mf-filter ${state.mfFilter?.time || state.mfFilter?.diet ? "is-on" : ""}" type="button" id="filter" aria-label="Filters">${icon("filter")}</button>
      </div>
      <div id="discover-body"></div>
    </section>`;

  const body = document.getElementById("discover-body");
  const draw = () => {
    const q = (state.mfSearch ?? "").trim().toLowerCase();
    const f = state.mfFilter ?? {};
    if (q || f.time || f.diet) {
      const hits = allRecipes().filter((r) => {
        const text = [r.title, r.description, ...(r.tags ?? []), r.category, ...r.ingredientGroups.flatMap((g) => g.items)].join(" ").toLowerCase();
        return (!q || text.includes(q)) && (!f.time || (minutesOf(r) && minutesOf(r) <= f.time)) && (!f.diet || !dietaryFlags(r).length);
      });
      body.innerHTML = `${sectionHead(hits.length ? plural(hits.length, "recipe") : "Nothing yet", `<button class="mf-see" type="button" id="clear">Clear</button>`)}
        ${hits.length ? `<div class="mf-grid">${shelfGrid(hits, "Results")}</div>` : `<p class="mf-empty">No recipes match. Try another ingredient, or add your own with the + button.</p>`}`;
      document.getElementById("clear").addEventListener("click", () => {
        state.mfSearch = "";
        state.mfFilter = {};
        renderDiscover();
      });
      return;
    }
    body.innerHTML = `
      ${next ? `${sectionHead("Dinners Near You", `<a class="mf-see" href="/events" data-link>See all</a>`)}
        <a class="mf-event-strip" href="/events/${esc(next.id)}" data-link>
          <span class="mf-date-badge"><span>${esc(dow(next).toUpperCase())}</span><b>${dayNum(next)}</b></span>
          <span class="mf-event-strip-info"><span class="mf-event-strip-title">${esc(next.title)}</span>
            <span class="mf-event-strip-when">${esc(fmtTime(next))}  ·  ${esc(next.where)}</span>
            <span class="mf-seats">${seatsBar(next, "on-dark")}<span>${next.filled} of ${next.seats} seats</span></span></span>
          ${next.rsvp === "in" ? `<span class="mf-rsvp is-in">Going</span>` : `<button class="mf-rsvp" type="button" data-rsvp="${esc(next.id)}">${next.full ? "Waitlist" : "RSVP"}</button>`}
        </a>` : ""}
      ${sectionHead("Discover a Recipe", `<a class="mf-see" href="/shelf/trending" data-link>See all</a>`)}
      ${shelfFor("trending", { bare: true })}
      <div class="mf-shelf-gap"></div>
      ${shelfFor("quick", { bare: true })}`;
    body.querySelector("[data-rsvp]")?.addEventListener("click", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      await socialChange({ rsvp: { id: e.currentTarget.dataset.rsvp, value: next.full ? "maybe" : "in" } });
      toast(next.full ? "You're on the waitlist" : `You're in for ${next.title}`);
      draw();
    });
  };
  draw();

  const q = document.getElementById("q");
  q.addEventListener("input", () => {
    state.mfSearch = q.value;
    draw();
  });
  document.getElementById("filter").addEventListener("click", () => {
    const f = state.mfFilter ?? {};
    const overlay = sheet(
      "Filter recipes",
      `<p class="mf-label">Time</p>
       <div class="mf-chips">${[[0, "Any time"], [15, "Under 15 min"], [30, "Under 30 min"], [60, "Under an hour"]].map(([v, l]) => `<button type="button" class="mf-chip ${(f.time || 0) === v ? "is-on" : ""}" data-time="${v}">${l}</button>`).join("")}</div>
       <label class="mf-toggle-row"><span><b>Fits my dietary needs</b><span class="mf-small">${state.profile.dietary?.length || state.profile.dietaryOther ? "Hides recipes flagged for your needs" : "Set your needs in Account first"}</span></span>
         <input type="checkbox" class="mf-switch" id="diet" ${f.diet ? "checked" : ""}></label>
       <button class="mf-btn mf-btn-primary mf-btn-block" type="button" id="apply">Show recipes</button>`,
    );
    let time = f.time || 0;
    overlay.querySelectorAll("[data-time]").forEach((b) =>
      b.addEventListener("click", () => {
        time = Number(b.dataset.time);
        overlay.querySelectorAll("[data-time]").forEach((x) => x.classList.toggle("is-on", x === b));
      }),
    );
    overlay.querySelector("#apply").addEventListener("click", () => {
      state.mfFilter = { time, diet: overlay.querySelector("#diet").checked };
      overlay.remove();
      renderDiscover();
    });
  });
}

// ---------------------------------------------------------------------------
// Saved

export async function renderSavedTab() {
  await loadSocial();
  const sort = state.mfSavedSort ?? "time";
  const all = savedList();
  const quick = [...all].filter((r) => minutesOf(r) && minutesOf(r) <= 30).sort((a, b) => minutesOf(a) - minutesOf(b))[0];
  app.innerHTML = `
    <section class="mf-screen">
      ${header({ title: "Saved", sub: `${plural(all.length, "recipe")} you want to try.` })}
      <label class="mf-search">${icon("search")}<input type="search" id="q" placeholder="Search your saved recipes" aria-label="Search your saved recipes"></label>
      ${quick ? `<a class="mf-promo" href="/recipe/${esc(quick.id)}" data-link>
          <span class="mf-promo-photo">${photo(quick)}</span>
          <span class="mf-promo-text"><span class="mf-eyebrow">Got ${Math.ceil(minutesOf(quick) / 5) * 5} minutes?</span><span class="mf-promo-title">${esc(quick.title)}</span>
            <span class="mf-promo-sub">${esc(fmtMinutes(minutesOf(quick)))}${quick.sample ? ` · from ${esc(person(quick.authorId).name.split(" ")[0])}` : ""}</span></span>
          <span class="mf-promo-go" data-cook="${esc(quick.id)}">Cook it</span></a>` : ""}
      <div class="mf-sortrow"><span class="mf-muted">Sort by</span>
        ${[["time", `${icon("clock", 13)} Time`], ["friend", "Friend"], ["recent", "Recently saved"]].map(([id, l]) => `<button type="button" class="mf-chip ${sort === id ? "is-on" : ""}" data-sort="${id}">${l}</button>`).join("")}
      </div>
      <div id="saved-body"></div>
    </section>`;

  const body = document.getElementById("saved-body");
  const draw = (q = "") => {
    if (!all.length) {
      body.innerHTML = `<p class="mf-empty">Nothing saved yet. Tap the bookmark on any recipe to keep it here.</p>`;
      return;
    }
    if (q) {
      const hits = all.filter((r) => r.title.toLowerCase().includes(q));
      body.innerHTML = hits.length ? `<div class="mf-grid">${shelfGrid(hits, "Results", { badge: () => savedBadge })}</div>` : `<p class="mf-empty">No saved recipes match “${esc(q)}”.</p>`;
      return;
    }
    let ids = [];
    if (sort === "time") ids = TIME_SHELVES.map(([key]) => `saved-${key}`);
    if (sort === "friend") ids = [...new Set(all.map((r) => r.authorId || "you"))].map((who) => `saved-by-${who}`);
    if (sort === "recent") ids = ["saved-recent"];
    body.innerHTML = ids.map((id) => shelfFor(id)).join("");
  };
  draw();
  document.getElementById("q").addEventListener("input", (e) => draw(e.target.value.trim().toLowerCase()));
  app.querySelectorAll("[data-sort]").forEach((b) =>
    b.addEventListener("click", () => {
      state.mfSavedSort = b.dataset.sort;
      renderSavedTab();
    }),
  );
  app.querySelector("[data-cook]")?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    navigate(`/recipe/${e.currentTarget.dataset.cook}/cook`);
  });
}

// ---------------------------------------------------------------------------
// A shelf's "See all" page

export async function renderShelfPage(id) {
  await loadSocial();
  const d = shelfDef(id);
  if (!d) return navigate("/saved", { replace: true });
  const people = [...new Set(d.recipes.map((r) => r.authorId).filter(Boolean))];
  let who = "all";
  let view = state.mfShelfView ?? "grid";
  const back = id.startsWith("kitchen") ? "/kitchen" : id.startsWith("saved") ? "/saved" : "/";
  app.innerHTML = `
    <section class="mf-screen">
      <header class="mf-top">
        <a class="mf-round mf-back" href="${back}" data-link data-back aria-label="Back">${icon("back")}</a>
        <span class="mf-top-title"></span>
        <span class="mf-toggle2" role="group" aria-label="View">
          <button type="button" data-view="grid" aria-label="Grid" class="${view === "grid" ? "is-on" : ""}">${icon("grid", 18)}</button>
          <button type="button" data-view="list" aria-label="List" class="${view === "list" ? "is-on" : ""}">${icon("list", 18)}</button>
        </span>
      </header>
      <h1 class="mf-title">${esc(d.title)}</h1>
      <p class="mf-sub">${esc(d.sub)}</p>
      ${people.length > 1 ? `<div class="mf-chips mf-chips-scroll" id="people">
        <button type="button" class="mf-chip is-on" data-who="all">All</button>
        ${people.map((p) => `<button type="button" class="mf-chip mf-chip-av" data-who="${p}">${avatar(person(p), 20)}${esc(person(p).name.split(" ")[0])}</button>`).join("")}
      </div>` : ""}
      ${d.recipes.length > 1 ? `<button class="mf-decide" type="button" id="surprise"><span class="mf-tile tile-mustard">${icon("dice", 20)}</span>
        <span class="mf-decide-text"><b>Can't decide?</b><span>Let us pick one for tonight</span></span><span class="mf-decide-go">Surprise me ${icon("chev", 16)}</span></button>` : ""}
      <div id="shelf-body"></div>
    </section>`;
  const body = document.getElementById("shelf-body");
  const draw = () => {
    const list = d.recipes.filter((r) => who === "all" || r.authorId === who);
    body.innerHTML = list.length
      ? `${view === "grid" ? `<div class="mf-grid">${shelfGrid(list, d.label, d)}</div>` : shelfList(list, d)}
         <p class="mf-end">That's the whole shelf.</p>
         ${d.saved || id === "trending" || id === "quick" ? `<a class="mf-more" href="/" data-link>Find more recipes ${icon("arrow")}</a>` : ""}`
      : `<p class="mf-empty">This shelf is empty for now.</p>`;
  };
  draw();
  app.querySelectorAll("[data-who]").forEach((b) =>
    b.addEventListener("click", () => {
      who = b.dataset.who;
      app.querySelectorAll("[data-who]").forEach((x) => x.classList.toggle("is-on", x === b));
      draw();
    }),
  );
  app.querySelectorAll("[data-view]").forEach((b) =>
    b.addEventListener("click", () => {
      view = state.mfShelfView = b.dataset.view;
      app.querySelectorAll("[data-view]").forEach((x) => x.classList.toggle("is-on", x === b));
      draw();
    }),
  );
  document.getElementById("surprise")?.addEventListener("click", () => {
    const list = d.recipes.filter((r) => who === "all" || r.authorId === who);
    navigate(`/recipe/${list[Math.floor(Math.random() * list.length)].id}`);
  });
}

// ---------------------------------------------------------------------------
// My Kitchen

export async function renderKitchen() {
  await loadSocial();
  const show = state.mfKitchenShow ?? "all";
  const cooked = allRecipes().reduce((sum, r) => sum + timesCooked(r), 0);
  const cats = [...new Set(mine().filter((r) => r.category && !r.draft).map((r) => r.category))];
  const uploads = ["kitchen-gotos", ...cats.map((c) => `kitchen-cat-${encodeURIComponent(c)}`), "kitchen-drafts", "kitchen-hosting"];
  const ids = show === "mine" ? uploads : show === "others" ? ["kitchen-tried"] : ["kitchen-gotos", "kitchen-tried", ...uploads.slice(1)];
  const shelves = ids.map((id) => shelfFor(id)).join("");
  app.innerHTML = `
    <section class="mf-screen">
      ${header({ title: "My Kitchen", sub: "Everything you've uploaded or cooked." })}
      <div class="mf-stats3">
        <div><b>${mine().length}</b><span>recipes</span></div>
        <div><b>${cooked}</b><span>times cooked</span></div>
        <div><b>${(state.social.hosted ?? []).length}</b><span>dinners hosted</span></div>
      </div>
      <div class="mf-sortrow"><span class="mf-muted">Show</span>
        ${[["all", "All"], ["mine", "My uploads"], ["others", "Cooked from others"]].map(([id, l]) => `<button type="button" class="mf-chip ${show === id ? "is-on" : ""}" data-show="${id}">${l}</button>`).join("")}
      </div>
      ${shelves || `<p class="mf-empty">${show === "others" ? "Cook a neighbor's recipe and tap “Log that I made it” at the end to see it here." : "Your recipes live here. Tap + to add your first one."}</p>`}
      <button class="mf-dashed" type="button" id="new-shelf" data-edit>${icon("plus", 16)} Make a new shelf</button>
    </section>`;
  app.querySelectorAll("[data-show]").forEach((b) =>
    b.addEventListener("click", () => {
      state.mfKitchenShow = b.dataset.show;
      renderKitchen();
    }),
  );
  document.getElementById("new-shelf").addEventListener("click", async () => {
    const name = await promptDialog("New shelf", "e.g. Family recipes");
    if (!name) return;
    await api("/api/categories", { method: "POST", body: { name } });
    toast(`“${name}” added. Pick it when you save or edit a recipe.`);
  });
}

