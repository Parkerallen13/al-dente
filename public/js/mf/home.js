// Cozy's Community home, top to bottom: the button to share what you cooked or any kitchen thought;
// one search across recipes, dinners, and posts by friends or you (that's all Discover
// is here); then Friends, the feed of recipes and kitchen thoughts (where it opens), or
// Groups, the feed from your groups with a row of dinner parties by name above it. That
// row scrolls sideways and ends in "See all dinner parties", a simple list that's
// searchable when there are more than ten. Picking a dinner shows its details; picking
// it again goes back to the feed. Events lists the dinner parties coming up.
import { app, state, api, esc, plural, refreshLibrary, communityNames } from "../core.js";
import { loadSocial, events, person, icon, header, card, shelf, sheet, friendIds, allRecipes, findRecipe, avatarStack, nameList, localISO, dow, dayNum } from "./ui.js";
import { eventRow } from "./events.js";
import { postHtml, postActions } from "../community.js";

const MAX_CHIPS = 10;

export async function renderCommunityHome() {
  const [{ communities, posts }] = await Promise.all([api("/api/community"), refreshLibrary(), loadSocial()]);
  state.communities = communities;
  const names = communityNames();
  const today = localISO(new Date());
  const upcoming = () => events().filter((e) => e.date >= today);
  if (!upcoming().some((e) => e.id === state.cozyDinner)) state.cozyDinner = "";
  if (!["groups", "events"].includes(state.cozyWho)) state.cozyWho = "friends";

  app.innerHTML = `
    <section class="mf-screen cozy-home">
      ${header({ title: "Community" })}
      <a class="mf-btn mf-btn-primary cozy-share" href="/community/new" data-link data-edit>${icon("pencil", 18)} What's cooking?</a>
      <label class="mf-search">${icon("search")}<input type="search" id="q" placeholder="Search recipes, posts and dinners" value="${esc(state.cozySearch ?? "")}" aria-label="Search recipes, posts and dinners"></label>
      <div id="filters">
        <div class="mf-chips cozy-filters" id="who" role="group" aria-label="Show"></div>
        <div class="cozy-dinner-row" id="dinner-row"><p class="mf-label">Dinner parties</p>
          <div class="mf-chips mf-chips-scroll" id="dinner-chips" role="group" aria-label="Pick a dinner party"></div></div>
      </div>
      <div id="home-body"></div>
    </section>`;

  const body = document.getElementById("home-body");
  const postList = (list) => (list.length ? `<div class="posts community">${list.map((p) => postHtml(p, names)).join("")}</div>` : "");
  const head = (title, side = "") => `<div class="mf-section-head"><h2 class="mf-h2">${title}</h2>${side}</div>`;
  const chip = (attrs, label, on) => `<button type="button" class="mf-chip ${on ? "is-on" : ""}" ${attrs} aria-pressed="${on}">${label}</button>`;

  // Friends or Groups; in Groups, up to ten dinner parties (plus the chosen one if it's
  // further down the list) and "See all dinner parties".
  const drawChips = () => {
    const groups = state.cozyWho === "groups";
    document.getElementById("who").innerHTML = [["friends", "Friends"], ["groups", "Groups"], ["events", "Events"]].map(([id, label]) => chip(`data-who="${id}"`, label, state.cozyWho === id)).join("");
    const all = upcoming();
    const row = document.getElementById("dinner-row");
    row.hidden = !groups || !all.length;
    if (row.hidden) return;
    const shown = all.slice(0, MAX_CHIPS);
    const chosen = all.find((e) => e.id === state.cozyDinner);
    if (chosen && !shown.includes(chosen)) shown.unshift(chosen);
    document.getElementById("dinner-chips").innerHTML =
      shown.map((e) => chip(`data-dinner="${esc(e.id)}"`, `${esc(e.title)} · ${esc(dow(e))} ${dayNum(e)}`, e.id === state.cozyDinner)).join("") +
      `<button type="button" class="mf-chip cozy-chip-all" id="all-dinners">See all dinner parties${all.length > MAX_CHIPS ? ` (${all.length})` : ""}</button>`;
  };

  // See all: every dinner party in a simple list, with a search box past ten.
  const pickDinner = () => {
    const all = upcoming();
    const rows = (list) => list.map((e) => `<button type="button" class="mf-list-row cozy-pick" data-pick="${esc(e.id)}"><span class="mf-grow"><span class="mf-h4">${esc(e.title)}</span><span class="mf-small">${esc(dow(e))} ${dayNum(e)} · ${esc(e.where)} · ${e.mine ? "You're hosting" : `Hosted by ${esc(person(e.hostId).name)}`}</span></span>${icon("chev")}</button>`).join("");
    const overlay = sheet("Dinner parties", `${all.length > MAX_CHIPS ? `<input class="mf-input cozy-pick-search" type="search" placeholder="Search dinner parties" aria-label="Search dinner parties">` : ""}
      <div class="mf-card-box mf-list-box cozy-pick-list">${rows(all)}</div>
      <a class="mf-link mf-center" href="/events" data-link>Open the dinner calendar</a>`);
    overlay.querySelector(".cozy-pick-search")?.addEventListener("input", (ev) => {
      const t = ev.target.value.trim().toLowerCase();
      overlay.querySelector(".cozy-pick-list").innerHTML = rows(all.filter((e) => `${e.title} ${person(e.hostId).name}`.toLowerCase().includes(t))) || `<p class="mf-empty">No dinner parties match.</p>`;
    });
    overlay.addEventListener("click", (ev) => {
      if (ev.target.closest("a[data-link]")) return overlay.remove();
      const id = ev.target.closest("[data-pick]")?.dataset.pick;
      if (!id) return;
      overlay.remove();
      state.cozyDinner = id;
      drawChips();
      draw();
    });
  };

  const draw = () => {
    const q = (state.cozySearch ?? "").trim().toLowerCase();
    const friends = friendIds();

    // Searching looks through everything at once, grouped by kind.
    if (q) {
      const has = (...parts) => parts.flat().filter(Boolean).join(" ").toLowerCase().includes(q);
      const recipes = allRecipes().filter((r) => has(r.title, r.description, r.tags, r.category, r.ingredientGroups?.flatMap((g) => g.items)));
      const found = posts.filter((p) => has(p.caption, p.recipe?.title, p.author?.name, names[p.community]));
      const dinners = upcoming().filter((e) => has(e.title, e.tags, person(e.hostId).name));
      body.innerHTML =
        [
          recipes.length ? shelf({ title: "Recipes", count: plural(recipes.length, "recipe"), cards: recipes.slice(0, 12).map((r) => card(r)) }) : "",
          dinners.length ? `${head("Dinner parties")}<div class="mf-event-list">${dinners.map(eventRow).join("")}</div>` : "",
          found.length ? `${head("Posts")}${postList(found)}` : "",
        ].join("") || `<p class="mf-empty">Nothing on the menu for “${esc(state.cozySearch.trim())}”. Try an ingredient, a dish or a name.</p>`;
      return;
    }

    if (state.cozyWho === "groups") {
      // One dinner party: when and where, who's going (friends first), the menu, and what's still needed.
      const e = upcoming().find((x) => x.id === state.cozyDinner);
      if (e) {
        const guests = [...e.going.filter((id) => friends.includes(id)), ...e.going.filter((id) => !friends.includes(id))];
        const friendsGoing = guests.filter((id) => friends.includes(id));
        const dishes = (e.menu ?? []).map((m) => ({ ...m, recipe: m.recipeId ? findRecipe(m.recipeId) : null }));
        const needed = (e.bring ?? []).filter((b) => !b.by);
        body.innerHTML = `
          ${head(esc(e.title), `<a class="mf-see" href="/events/${esc(e.id)}" data-link>Details &amp; RSVP</a>`)}
          <div class="mf-event-list">${eventRow(e)}</div>
          ${e.about ? `<p class="mf-prose cozy-dinner-about">${esc(e.about)}</p>` : ""}
          <p class="mf-label cozy-dinner-label">Who's going</p>
          <div class="mf-going">${avatarStack(guests, 5, 34)}<span><b>${plural(e.going.length, "guest")}</b><span class="mf-small">${friendsGoing.length ? `Friends: ${esc(nameList(friendsGoing, 3))}` : "No friends yet"}</span></span></div>
          ${dishes.some((d) => d.recipe) ? shelf({ title: "On the menu", cards: dishes.filter((d) => d.recipe).map((d) => card(d.recipe, { meta: `${d.course} · ${person(d.by).name.split(" ")[0]}` })) }) : ""}
          ${dishes.some((d) => !d.recipe) ? `<ul class="cozy-dishes">${dishes.filter((d) => !d.recipe).map((d) => `<li><b>${esc(d.title)}</b><span class="mf-small">${esc(d.course ?? "")} · ${esc(person(d.by).name)}</span></li>`).join("")}</ul>` : ""}
          ${needed.length ? `<p class="mf-label cozy-dinner-label">Still needed</p><ul class="cozy-dishes">${needed.map((b) => `<li><b>${esc(b.item)}</b><a class="mf-link" href="/events/${esc(e.id)}" data-link data-edit>I'll bring it</a></li>`).join("")}</ul>` : ""}`;
        return;
      }
      // Groups, no dinner picked: dinners your groups already had, then their feed.
      const past = events().filter((e) => e.date < today && state.profile.joined.includes(e.group)).sort((a, b) => b.date.localeCompare(a.date));
      const feed = posts.filter((p) => state.profile.joined.includes(p.community));
      body.innerHTML = `${past.length ? `${head("Past dinners")}<div class="mf-event-list">${past.slice(0, 3).map(eventRow).join("")}</div>` : ""}
        ${head("From your groups", `<a class="mf-see" href="/community/find" data-link>Find groups</a>`)}
        ${postList(feed) || `<p class="mf-empty">Quiet in here. Join a group from your profile and the feed fills right up.</p>`}`;
      return;
    }

    // Events: the dinner parties coming up that you were invited to, are going to, or host.
    if (state.cozyWho === "events") {
      const list = upcoming().filter((e) => e.invited || e.rsvp || e.mine);
      body.innerHTML = `${head("Coming up", `<a class="mf-see" href="/events" data-link>Calendar</a>`)}
        ${list.length ? `<div class="mf-event-list">${list.map(eventRow).join("")}</div>` : `<p class="mf-empty">No dinner parties on the books. Somebody's got to start it.</p>`}
        <a class="mf-dashed" href="/events/new" data-link data-edit>${icon("plus", 16)} Host a dinner party</a>`;
      return;
    }

    // Friends: the feed of recipes, questions and tips.
    const feed = posts.filter((p) => state.profile.joined.includes(p.community) || p.author.you);
    body.innerHTML = `${head("Recipes &amp; kitchen thoughts")}
      ${postList(feed) || `<p class="mf-empty">Quiet in here. Join a group from your profile and the feed fills right up.</p>`}`;
  };
  drawChips();
  draw();

  body.addEventListener("click", (e) => postActions(e, posts, names));
  const q = document.getElementById("q");
  q.addEventListener("input", () => {
    state.cozySearch = q.value;
    draw();
  });
  // Friends or Groups; a dinner party, or the same one again to go back.
  document.getElementById("filters").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.id === "all-dinners") return pickDinner();
    if (b.dataset.who) {
      state.cozyWho = b.dataset.who;
      state.cozyDinner = "";
    } else {
      state.cozyDinner = b.dataset.dinner === state.cozyDinner ? "" : b.dataset.dinner;
    }
    drawChips();
    draw();
  });
}
