// Midfi people screens: your account, notifications, your friends and adding
// friends, plus the first-run welcome. Friends and notifications are samples;
// accepting, adding and "mark all read" are remembered in data/social.json.
import { app, state, api, esc, plural, toast, navigate, saveProfile, loadStatus, loadAccount, isLayout } from "../core.js";
import {
  loadSocial, person, you, avatar, avatarStack, icon, topbar, photo, socialChange, friendIds, requestIds, friendStatus, nameList, mine, findEvent, chips,
} from "./ui.js";
import { PEOPLE, SHARED_TABLE, NEARBY, sampleNotifications } from "./samples.js";
import { ble } from "../ble.js";

const peopleCount = (n) => (n === 1 ? "1 person" : `${n} people`);
// Your @handle: on the live site, the username you're logged in with; on your own
// computer, made from your name.
const handle = () => `@${state.username ?? `${(state.profile.name || "you").toLowerCase().replace(/[^a-z0-9]+/g, "")}cooks`}`;

// ---------------------------------------------------------------------------
// Account

export async function renderAccount() {
  await loadSocial();
  const p = state.profile;
  const friends = friendIds();
  const requests = requestIds();
  const since = p.since ? new Date(p.since).getFullYear() : new Date().getFullYear();
  const diets = [...(p.dietary ?? []), p.dietaryOther].filter(Boolean);
  const row = (href, ic, tile, title, sub = "", attrs = "") => `<a class="mf-list-row" href="${href}" data-link ${attrs}>
      <span class="mf-tile ${tile}">${icon(ic, 20)}</span><span class="mf-grow"><span class="mf-h4">${esc(title)}</span>${sub ? `<span class="mf-small">${esc(sub)}</span>` : ""}</span>${icon("chev")}</a>`;
  app.innerHTML = `
    <section class="mf-screen mf-focus mf-account">
      ${topbar("Account", { back: "/", action: `<a class="mf-link" href="/profile/edit" data-link data-edit>Edit</a>` })}
      <div class="mf-account-head">
        <a class="mf-account-photo" href="/profile/edit" data-link data-edit aria-label="Change photo">${avatar(you(), 92)}<span class="mf-cam">${icon("camera", 16)}</span></a>
        <h1 class="mf-title">${esc(p.name || "Your kitchen")}</h1>
        <p class="mf-small">${state.publicView && !state.username ? "Not logged in" : `${esc(handle())} · cooking since ${since}`}</p>
      </div>
      <div class="mf-stats3">
        <div><b>${mine().length}</b><span>recipes</span></div>
        <div><b>${friends.length}</b><span>friends</span></div>
        <div><b>${(state.social.hosted ?? []).length}</b><span>dinners hosted</span></div>
      </div>
      <div class="mf-card-box mf-friends-card">
        <div class="mf-section-head"><h2 class="mf-h2">Friends</h2>${requests.length ? `<a class="mf-status is-mustard" href="/friends/add" data-link><i class="mf-red-dot"></i>${plural(requests.length, "request")}</a>` : ""}</div>
        <div class="mf-going">${avatarStack(friends, 4, 32)}<span><b>${esc(nameList(friends, 3).replace(/ and \d+ others?$/, ""))}</b>${friends.length > 3 ? `<span class="mf-small">and ${friends.length - 3} more</span>` : ""}</span></div>
        <div class="mf-two">
          <a class="mf-btn mf-btn-plum" href="/friends/add" data-link>${icon("userplus")} Add friends</a>
          <a class="mf-btn mf-btn-outline" href="/friends" data-link>See all</a>
        </div>
      </div>
      <p class="mf-label">Account</p>
      <div class="mf-card-box mf-list-box">
        ${row("/profile/edit", "pencil", "tile-sand", "Edit profile", "", "data-edit")}
        ${row("/notifications", "bell", "tile-sand", "Notifications")}
        ${row("/settings", "gear", "tile-pink", "Settings", "Appearance, privacy and notifications")}
        ${row("/profile/edit", "leaf", "tile-green", "Dietary needs & allergies", diets.length ? diets.join(", ") : "Flags recipes that may not fit", "data-edit")}
      </div>
      <p class="mf-label">Kitchen</p>
      <div class="mf-card-box mf-list-box">
        ${row("/cookbook", "book", "tile-sand", "Kitchen CookBook", ble.status === "ready" ? `Connected to ${ble.name}` : "Not connected")}
        ${isLayout("cozy") ? `${row("/me", "users", "tile-pink", "Profile & posts", "Your posts, communities and cooking history")}
        ${row(state.editor ? "/community/find" : "/", "message", "tile-green", "Groups", `${plural(p.joined?.length ?? 0, "joined")} · search, join or start one`)}` : ""}
      </div>
      ${state.editor ? `<button class="mf-btn mf-btn-outline mf-logout" type="button" id="sign-out">Log out</button>` : `<a class="mf-btn mf-btn-primary mf-logout" href="/start" data-link>Sign up or log in</a>`}
    </section>`;
  // Logging out ends the session on the live site, and goes back to the opening page.
  document.getElementById("sign-out")?.addEventListener("click", async () => {
    if (state.publicView) {
      await api("/api/session", { method: "DELETE" });
      await loadAccount();
    }
    try {
      localStorage.removeItem("al-dente-started");
    } catch {}
    toast("Logged out. Don't be a stranger.");
    navigate("/start");
  });
}

// ---------------------------------------------------------------------------
// Notifications

const ago = (minutes) => (minutes < 60 ? `${minutes}m` : minutes < 1440 ? `${Math.round(minutes / 60)}h` : `${Math.round(minutes / 1440)}d`);

export async function renderNotifications() {
  await loadSocial();
  const unread = !state.social.readAt;
  const all = sampleNotifications(mine());
  const tab = state.mfNoteTab ?? "all";
  // Topics switched off in Settings → Notifications don't show up.
  const notify = state.profile.notify ?? {};
  const list = all.filter((n) => notify[n.topic] !== false && (tab === "all" || n.kind === tab));
  const t = { b: (s) => `<b>${esc(s)}</b>` };
  const sundayRsvp = findEvent("e-sunday-pasta")?.rsvp;
  const item = (n) => {
    const fresh = unread && n.minutes < 1440 && n.who;
    const lead = n.who ? avatar(person(n.who), 44) : `<span class="mf-tile ${n.icon === "calendar" ? "tile-pink" : n.icon === "bookmark" ? "tile-tomato" : "tile-mustard"} mf-tile-44">${icon(n.icon, 20)}</span>`;
    const thumb = n.recipe ? `<a class="mf-note-thumb" href="/recipe/${esc(n.recipe.id)}" data-link aria-label="${esc(n.recipe.title)}">${photo(n.recipe)}</a>` : "";
    return `<article class="mf-notif ${fresh ? "is-new" : ""}">${lead}
      <div class="mf-grow"><p>${n.text(t)}</p>
        <p class="mf-small">${ago(n.minutes)}${n.link ? ` · <a class="mf-see" href="${n.link[1]}" data-link>${esc(n.link[0])} ${icon("arrow", 14)}</a>` : ""}</p>
        ${n.quote ? `<p class="mf-quote">“${esc(n.quote)}”</p>` : ""}
        ${n.sub === "rsvp" ? (sundayRsvp ? `<p class="mf-small mf-plum-text">${sundayRsvp === "in" ? "You're in" : "Marked as maybe"} · <a class="mf-see" href="/events/${n.eventId}" data-link>View</a></p>`
          : `<div class="mf-two mf-two-sm" data-edit><button class="mf-btn mf-btn-plum mf-btn-sm" type="button" data-rsvp="in" data-event="${n.eventId}">I'm in</button><button class="mf-btn mf-btn-outline mf-btn-sm" type="button" data-rsvp="maybe" data-event="${n.eventId}">Maybe</button></div>`) : ""}
      </div>${fresh ? `<i class="mf-red-dot" aria-label="Unread"></i>` : ""}${thumb}</article>`;
  };
  const recent = list.filter((n) => n.minutes < 1440);
  const earlier = list.filter((n) => n.minutes >= 1440);
  app.innerHTML = `
    <section class="mf-screen mf-focus">
      <header class="mf-top">
        <a class="mf-round mf-back" href="/" data-link data-back aria-label="Back">${icon("back")}</a>
        <span class="mf-top-title"></span>
        <span class="mf-top-action">${unread ? `<button class="mf-link" type="button" id="read" data-edit>Mark all read</button>` : ""}<a class="mf-round" href="/settings" data-link aria-label="Settings">${icon("gear", 20)}</a></span>
      </header>
      <h1 class="mf-title">Notifications</h1>
      ${chips("note", [["all", "All"], ["event", `Events · ${all.filter((n) => n.kind === "event").length}`], ["recipe", `Recipes · ${all.filter((n) => n.kind === "recipe").length}`]], tab)}
      ${recent.length ? `<p class="mf-eyebrow mf-tomato-text">New</p><div class="mf-notifs">${recent.map(item).join("")}</div>` : ""}
      ${earlier.length ? `<p class="mf-eyebrow mf-tomato-text">Earlier this week</p><div class="mf-notifs">${earlier.map(item).join("")}</div>` : ""}
      <p class="mf-caught"><span>${icon("check", 16)}</span>You're all caught up</p>
    </section>`;
  app.querySelectorAll("[data-note]").forEach((b) =>
    b.addEventListener("click", () => {
      state.mfNoteTab = b.dataset.note;
      renderNotifications();
    }),
  );
  document.getElementById("read")?.addEventListener("click", async () => {
    await socialChange({ readAll: {} });
    renderNotifications();
  });
  app.querySelectorAll("[data-rsvp]").forEach((b) =>
    b.addEventListener("click", async () => {
      await socialChange({ rsvp: { id: b.dataset.event, value: b.dataset.rsvp } });
      toast(b.dataset.rsvp === "in" ? "You're in for Sunday Pasta Night" : "Marked as maybe");
      renderNotifications();
    }),
  );
}

// ---------------------------------------------------------------------------
// Friends

const personRow = (id, sub, action) => `<div class="mf-card-box mf-person"><span>${avatar(person(id), 48)}</span>
    <span class="mf-grow"><b>${esc(person(id).full)}</b><span class="mf-small">${sub}</span></span>${action}</div>`;

export async function renderFriends() {
  await loadSocial();
  const ids = friendIds();
  app.innerHTML = `
    <section class="mf-screen mf-focus">
      ${topbar("", { back: "/profile", action: `<a class="mf-link" href="/friends/add" data-link>Add</a>` })}
      <h1 class="mf-title">Your friends</h1>
      <p class="mf-sub">${peopleCount(ids.length)} you cook with.</p>
      <div class="mf-people">${ids.map((id) => personRow(id, `Neighbor since ${PEOPLE[id]?.since ?? 2025} · hosted ${plural(PEOPLE[id]?.hosted ?? 0, "dinner")}`, "")).join("")}</div>
    </section>`;
}

export async function renderAddFriends() {
  await loadSocial();
  const draw = (q = "") => {
    const match = (id) => !q || person(id).full.toLowerCase().includes(q);
    const requests = requestIds().filter(match);
    const shared = SHARED_TABLE.filter((id) => ["none", "requested"].includes(friendStatus(id)) && match(id));
    const near = NEARBY.filter((id) => ["none", "requested"].includes(friendStatus(id)) && match(id));
    const addBtn = (id) => (friendStatus(id) === "requested" ? `<button type="button" class="mf-btn mf-btn-sand mf-btn-sm" data-friend="${id}" data-value="">${icon("check", 14)} Requested</button>` : `<button type="button" class="mf-btn mf-btn-pink mf-btn-sm" data-friend="${id}" data-value="requested" data-edit>${icon("userplus")} Add</button>`);
    const friends = friendIds();
    document.getElementById("friends-body").innerHTML = `
      ${requests.length ? `<h2 class="mf-h2">Friend requests</h2><p class="mf-sub">${peopleCount(requests.length)} want to cook with you</p>
        <div class="mf-people">${requests.map((id) => personRow(id, esc(PEOPLE[id].note ?? ""), `<span class="mf-row-actions" data-edit><button type="button" class="mf-btn mf-btn-plum mf-btn-sm" data-friend="${id}" data-value="friend">Accept</button>
          <button type="button" class="mf-round mf-round-sm" data-friend="${id}" data-value="declined" aria-label="Decline">${icon("x")}</button></span>`)).join("")}</div>` : ""}
      ${shared.length ? `<h2 class="mf-h2">You've shared a table</h2><p class="mf-sub">People from dinners you've been to</p>
        <div class="mf-people">${shared.map((id) => personRow(id, `${icon("pot", 13)} ${esc(PEOPLE[id].table)}`, addBtn(id))).join("")}</div>` : ""}
      ${near.length ? `<h2 class="mf-h2">Cooks near you</h2><p class="mf-sub">Neighbors sharing recipes on al Dente</p>
        <div class="mf-people">${near.map((id) => personRow(id, `${icon("pin")} ${esc(PEOPLE[id].near)}`, addBtn(id))).join("")}</div>` : ""}
      ${!requests.length && !shared.length && !near.length ? `<p class="mf-empty">${q ? `No one called “${esc(q)}” yet. Send them an invite link.` : "You're friends with everyone nearby. Invite someone new."}</p>` : ""}
      <a class="mf-friends-foot" href="/friends" data-link>${avatarStack(friends, 4, 30)}<span class="mf-grow"><b>Your friends</b><span class="mf-small">${peopleCount(friends.length)}</span></span><span class="mf-see">See all →</span></a>`;
  };
  app.innerHTML = `
    <section class="mf-screen mf-focus">
      ${topbar("", { back: "/profile" })}
      <h1 class="mf-title">Add friends</h1>
      <p class="mf-sub">Cook for them. Eat with them. Swap recipes.</p>
      <label class="mf-search">${icon("search")}<input type="search" id="q" placeholder="Search by name or @username" aria-label="Search by name"></label>
      <div class="mf-invite-grid">
        <button type="button" class="mf-invite" id="copy-link"><span class="mf-tile tile-tomato">${icon("link", 22)}</span><b>Invite link</b><span class="mf-small">Text it to anyone</span></button>
        <button type="button" class="mf-invite" id="share-link"><span class="mf-tile tile-plum">${icon("share", 22)}</span><b>Share</b><span class="mf-small">Send it any way you like</span></button>
      </div>
      <div id="friends-body"></div>
    </section>`;
  draw();
  document.getElementById("q").addEventListener("input", (e) => draw(e.target.value.trim().toLowerCase()));
  const link = `${location.origin}/?invite=${encodeURIComponent(handle().slice(1))}`;
  document.getElementById("copy-link").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast("Invite link copied");
    } catch {
      toast(link, 6000);
    }
  });
  document.getElementById("share-link").addEventListener("click", async () => {
    try {
      if (navigator.share) await navigator.share({ title: "Cook with me on al Dente", url: link });
      else {
        await navigator.clipboard.writeText(link);
        toast("Invite link copied");
      }
    } catch {
      // Closing the share sheet isn't an error.
    }
  });
  app.querySelector(".mf-screen").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-friend]");
    if (!b) return;
    const value = b.dataset.value || null;
    await socialChange({ friend: { id: b.dataset.friend, value } });
    const name = person(b.dataset.friend).name.split(" ")[0];
    toast(value === "friend" ? `You and ${name} are friends` : value === "requested" ? `Request sent to ${name}` : value === "declined" ? "Request declined" : "Request cancelled");
    draw(document.getElementById("q").value.trim().toLowerCase());
  });
}

// ---------------------------------------------------------------------------
// First run

export async function renderWelcomeMf() {
  await loadStatus();
  app.innerHTML = `
    <section class="mf-screen mf-focus mf-welcome">
      <div class="mf-welcome-art" aria-hidden="true">
        <span class="mf-logo mf-logo-big"></span>
        <span class="mf-welcome-event"><span class="mf-small">Sat. @7 PM</span><span class="mf-welcome-event-title">Backyard BBQ</span><span class="mf-small">8/10 seats filled</span></span>
        <span class="mf-welcome-recipe"><span class="mf-welcome-noodles"></span><span class="mf-welcome-recipe-title">Spaghetti Recipe</span><span class="mf-small">By: al Dente</span></span>
      </div>
      <h1 class="mf-welcome-title">Cook it. Share it. <em>Host it.</em></h1>
      <p class="mf-welcome-sub">Get together and connect with your community through food.</p>
      <div class="mf-welcome-actions">
        <a class="mf-btn mf-btn-primary mf-btn-block" href="/setup/profile" data-link>Get Started</a>
        <button class="mf-btn mf-btn-outline mf-btn-block" type="button" id="have">I have an account</button>
      </div>
    </section>`;
  document.getElementById("have").addEventListener("click", async () => {
    if (state.publicView && !state.editor) return navigate("/signin");
    await saveProfile({ onboarded: true });
    navigate("/", { replace: true });
  });
}

