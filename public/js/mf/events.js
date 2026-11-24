// Midfi dinners: the Events tab (Near You, Going, Hosting), an event's page, and
// the "Set the table" form for hosting one. Sample dinners come from samples.js;
// your RSVPs, offers to bring something, and the dinners you host are saved in
// data/social.json.
import { app, state, api, esc, plural, toast, navigate, promptDialog, confirmDialog, downscaleImage } from "../core.js";
import {
  loadSocial, events, findEvent, person, avatar, avatarStack, icon, header, topbar, photo, seatsBar, dow, dayNum, fmtTime, fmtLongDate, eventDate,
  socialChange, nameList, friendIds, sheet, allRecipes, isSaved, findRecipe, localISO, seg,
} from "./ui.js";

const todayISO = () => localISO(new Date());
const dishes = (n) => (n === 1 ? "1 dish" : `${n} dishes`);

function statusPill(e) {
  if (e.past) return `<span class="mf-status">${e.went ? "You went" : "Past"}</span>`;
  if (e.mine) return `<span class="mf-status is-green">Hosting</span>`;
  if (e.rsvp === "in") return `<span class="mf-status is-green">Going</span>`;
  if (e.rsvp === "maybe") return `<span class="mf-status">${e.full ? "Waitlist" : "Maybe"}</span>`;
  if (e.full) return `<span class="mf-status is-pink">Waitlist</span>`;
  if (e.left <= 4) return `<span class="mf-status is-mustard">${plural(e.left, "seat")} left</span>`;
  return "";
}

const rsvpLabel = (e) => (e.mine ? "Hosting" : e.rsvp === "in" ? "Going" : e.full ? "Waitlist" : "RSVP");

// ---------------------------------------------------------------------------
// The Events tab

export async function renderEvents() {
  await loadSocial();
  const tab = state.mfEventsTab ?? "near";
  const upcoming = events().filter((e) => e.date >= todayISO());
  const list = tab === "going" ? upcoming.filter((e) => e.rsvp === "in" || e.rsvp === "maybe") : tab === "hosting" ? upcoming.filter((e) => e.mine) : upcoming.filter((e) => !e.mine);
  const days = Array.from({ length: 6 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    return localISO(d);
  });
  let day = state.mfEventsDay && days.includes(state.mfEventsDay) && list.some((e) => e.date === state.mfEventsDay) ? state.mfEventsDay : list.find((e) => days.includes(e.date))?.date ?? days[0];

  app.innerHTML = `
    <section class="mf-screen">
      ${header({ title: "Events", sub: "Pull up a chair. Dinners hosted by your neighbors." })}
      ${seg("tab", [["near", "Near You"], ["going", "Going"], ["hosting", "Hosting"]], tab)}
      <div class="mf-days" role="group" aria-label="Pick a day">${days
        .map((d) => {
          const date = new Date(`${d}T12:00`);
          const has = list.some((e) => e.date === d);
          return `<button type="button" class="mf-day ${d === day ? "is-on" : ""}" data-day="${d}" aria-pressed="${d === day}">
            <span>${date.toLocaleDateString(undefined, { weekday: "short" }).toUpperCase()}</span><b>${date.getDate()}</b>${has ? `<i aria-label="has dinners"></i>` : "<i hidden></i>"}</button>`;
        })
        .join("")}</div>
      <div id="events-body"></div>
    </section>`;

  const body = document.getElementById("events-body");
  const draw = () => {
    const featured = list.find((e) => e.date === day);
    const rest = list.filter((e) => e !== featured);
    const week = rest.filter((e) => days.includes(e.date));
    const later = rest.filter((e) => !days.includes(e.date));
    body.innerHTML = `
      ${featured ? featuredCard(featured) : `<div class="mf-empty-card"><p>${tab === "hosting" ? "You're not hosting anything yet." : tab === "going" ? "Nothing on your calendar this day." : "No dinners this day."}</p>
        ${tab === "hosting" ? `<a class="mf-btn mf-btn-plum" href="/events/new" data-link data-edit>${icon("calplus", 18)} Host a dinner</a>` : ""}</div>`}
      ${week.length ? `<div class="mf-section-head"><h2 class="mf-h2">This Week</h2></div><div class="mf-event-list">${week.map(eventRow).join("")}</div>` : ""}
      ${later.length ? `<div class="mf-section-head"><h2 class="mf-h2">Coming Up</h2></div><div class="mf-event-list">${later.map(eventRow).join("")}</div>` : ""}
      ${tab === "hosting" && list.length ? `<a class="mf-dashed" href="/events/new" data-link data-edit>${icon("plus", 16)} Host another dinner</a>` : ""}`;
    wireFeatured(body, featured, renderEvents);
  };
  draw();

  app.querySelectorAll("[data-tab]").forEach((b) =>
    b.addEventListener("click", () => {
      state.mfEventsTab = b.dataset.tab;
      state.mfEventsDay = null;
      renderEvents();
    }),
  );
  app.querySelectorAll("[data-day]").forEach((b) =>
    b.addEventListener("click", () => {
      day = state.mfEventsDay = b.dataset.day;
      app.querySelectorAll("[data-day]").forEach((x) => {
        x.classList.toggle("is-on", x === b);
        x.setAttribute("aria-pressed", x === b);
      });
      draw();
    }),
  );
}

// One dinner as a row: its date, title, time, distance, host and status.
export const eventRow = (e) => `<a class="mf-event-row" href="/events/${esc(e.id)}" data-link>
    <span class="mf-date-tile"><span>${esc(dow(e).toUpperCase())}</span><b>${dayNum(e)}</b></span>
    <span class="mf-event-row-text"><span class="mf-h3">${esc(e.title)}</span>
      <span class="mf-small">${esc(fmtTime(e))} · ${esc(e.where)} · ${e.mine ? "You're hosting" : `Hosted by ${esc(person(e.hostId).name.split(" ")[0])}`}</span></span>
    ${statusPill(e)}</a>`;

// Ideas for something to bring: a matching recipe in Al Dente, or the host's suggestions.
function bringIdeas(b) {
  const words = b.item.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3);
  const recipe = allRecipes().find((r) => words.some((w) => r.title.toLowerCase().includes(w)));
  const ideas = [recipe ? `<a class="mf-link" href="/recipe/${esc(recipe.id)}" data-link>${esc(recipe.title)}</a>` : "", ...(b.options ?? []).map(esc)].filter(Boolean);
  return ideas.length ? `<span class="mf-small mf-bring-ideas">Ideas: ${ideas.join(" · ")}</span>` : "";
}

function featuredCard(e) {
  return `<article class="mf-feature">
      <a class="mf-feature-photo" href="/events/${esc(e.id)}" data-link>${photo(e)}
        <span class="mf-feature-chip">${esc(dow(e).toUpperCase())} ${dayNum(e)} · ${esc(fmtTime(e))}</span></a>
      <button class="mf-round mf-feature-save ${e.saved ? "is-on" : ""}" type="button" data-save-event="${esc(e.id)}" aria-pressed="${e.saved}" aria-label="Save this dinner" data-edit>${icon("bookmark", 18)}</button>
      <div class="mf-feature-body">
        <a class="mf-feature-title" href="/events/${esc(e.id)}" data-link>${esc(e.title)}</a>
        <div class="mf-host-line">${avatar(person(e.hostId), 24)}<span>${e.mine ? "You're hosting" : `Hosted by ${esc(person(e.hostId).name)}`}</span><span class="mf-dotsep">·</span>${icon("pin")}<span>${esc(e.where)}</span></div>
        ${e.tags?.length ? `<div class="mf-tags">${e.tags.map((t) => `<span class="mf-pill">${esc(t)}</span>`).join("")}</div>` : ""}
        <div class="mf-feature-foot">
          ${avatarStack(e.going, 3, 30)}
          <span class="mf-seats-block"><b>${e.filled} of ${e.seats} seats</b>${seatsBar(e)}</span>
          ${e.mine || e.rsvp === "in" ? `<a class="mf-btn mf-btn-plum mf-btn-sm is-quiet" href="/events/${esc(e.id)}" data-link>${rsvpLabel(e)}</a>` : `<button class="mf-btn mf-btn-plum mf-btn-sm" type="button" data-rsvp="${esc(e.id)}" data-edit>${rsvpLabel(e)}</button>`}
        </div>
      </div>
    </article>`;
}

function wireFeatured(root, e, redraw) {
  if (!e) return;
  root.querySelector("[data-rsvp]")?.addEventListener("click", async () => {
    await socialChange({ rsvp: { id: e.id, value: e.full ? "maybe" : "in" } });
    toast(e.full ? "You're on the waitlist" : `You're in for ${e.title}`);
    redraw();
  });
  root.querySelector("[data-save-event]")?.addEventListener("click", async (ev) => {
    await socialChange({ saveEvent: { id: e.id, on: !e.saved } });
    ev.currentTarget.classList.toggle("is-on", !e.saved);
    toast(e.saved ? "Removed from saved dinners" : "Dinner saved");
    e.saved = !e.saved;
  });
}

// ---------------------------------------------------------------------------
// An event's page

function icsFor(e) {
  const start = eventDate(e);
  const end = new Date(start.getTime() + 3 * 3600000);
  const stamp = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const clean = (t) => String(t ?? "").replace(/[\\,;]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Al Dente//EN", "BEGIN:VEVENT", `UID:${e.id}@al-dente`, `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`, `SUMMARY:${clean(e.title)}`, `LOCATION:${clean(e.location)}`, `DESCRIPTION:${clean(e.about)}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
}

export async function renderEvent(id, { draft = null } = {}) {
  await loadSocial();
  const e = draft ?? findEvent(id);
  if (!e) return navigate("/events", { replace: true });
  const host = person(e.hostId);
  const friends = new Set(friendIds());
  const friendsGoing = e.going.filter((g) => friends.has(g)).length;
  const open = e.bring.filter((b) => !b.by).length;
  const first = host.name.split(" ")[0];

  app.innerHTML = `
    <section class="mf-screen mf-detail mf-event">
      <div class="mf-hero mf-hero-plum">${photo(e, "mf-hero-photo")}
        <div class="mf-hero-bar">
          ${draft ? `<button class="mf-round" type="button" id="back-to-form" aria-label="Keep editing">${icon("back")}</button>` : `<a class="mf-round mf-back" href="/events" data-link data-back aria-label="Back">${icon("back")}</a>`}
          <span class="mf-grow"></span>
          ${draft ? "" : `<button class="mf-round" type="button" id="share" aria-label="Share">${icon("share")}</button>
            <button class="mf-round ${e.saved ? "is-on" : ""}" type="button" id="save" aria-pressed="${e.saved}" aria-label="Save this dinner" data-edit>${icon("bookmark", 20)}</button>`}
        </div>
      </div>
      <div class="mf-body">
        ${e.tags?.length ? `<div class="mf-tags">${e.tags.map((t, i) => `<span class="mf-pill ${i === 0 ? "is-plum" : ""}">${esc(t)}</span>`).join("")}</div>` : ""}
        <h1 class="mf-recipe-title">${esc(e.title)}</h1>
        <div class="mf-host">${avatar(host, 40)}<span><b>${e.mine ? "You're hosting" : `Hosted by ${esc(host.name)}`}</b>
          <span class="mf-small">${e.mine ? "Guests see this page" : `Hosted ${plural(host.hosted ?? 0, "dinner")} · Neighbor since ${host.since ?? 2025}`}</span></span></div>

        <div class="mf-info">
          <div class="mf-info-row"><span class="mf-tile tile-plum">${icon("calendar", 20)}</span>
            <span class="mf-grow"><b>${esc(fmtLongDate(e))} · ${esc(fmtTime(e))}</b>${e.when ? `<span class="mf-small">${esc(e.when)}</span>` : ""}</span>
            ${draft ? "" : `<button class="mf-see" type="button" id="calendar">Add to calendar</button>`}</div>
          <div class="mf-info-row"><span class="mf-tile tile-plum">${icon("pin", 18)}</span>
            <span class="mf-grow"><b>${esc(e.location || "Location to come")}${e.mine ? "" : ` · ${esc(e.where)}`}</b>
              <span class="mf-small">${e.mine ? "Guests get the address when they RSVP" : e.rsvp === "in" ? `You're on the list. ${esc(first)} will send the address.` : `${icon("lock", 12)} Exact address shared after you RSVP`}</span></span></div>
          <div class="mf-info-row"><span class="mf-tile tile-plum">${icon("users")}</span>
            <span class="mf-grow"><b>${e.filled} of ${e.seats} seats filled${e.plusOnes ? " · +1s welcome" : ""}</b><span class="mf-seats">${seatsBar(e)}<span class="mf-mustard-text">${e.left > 0 ? `${plural(e.left, "seat")} left` : "Full"}</span></span></span></div>
        </div>
        ${e.plusOnes && e.rsvp === "in" && !e.mine && !draft ? `<label class="mf-toggle-row mf-card-box mf-plus-one"><span><b>Bringing a +1</b><span class="mf-small">${esc(first)} said +1s are welcome. They'll take a seat.</span></span>
          <input type="checkbox" class="mf-switch mf-switch-plum" id="plus-one" ${e.plusOne ? "checked" : ""} data-edit></label>` : ""}
        <div class="mf-map" aria-hidden="true"><span class="mf-map-pin">${icon("pin", 14)}</span></div>

        ${e.about ? `<section class="mf-section"><h2 class="mf-h2">From the host</h2><p class="mf-prose">${esc(e.about)}</p></section>` : ""}

        ${e.going.length ? `<section class="mf-section"><h2 class="mf-h2">Who's going</h2>
          <div class="mf-card-box mf-going">${avatarStack(e.going, 4, 34)}<span><b>${esc(nameList(e.going, 2))}</b>
            ${friendsGoing ? `<span class="mf-small">${plural(friendsGoing, "friend")} you know</span>` : ""}</span></div></section>` : ""}

        ${e.menu?.length ? `<section class="mf-section"><div class="mf-section-head"><h2 class="mf-h2">On the menu</h2><span class="mf-muted">${dishes(e.menu.length)}</span></div>
          <div class="mf-card-box mf-menu">${e.menu.map((m) => {
            const r = m.recipeId ? findRecipe(m.recipeId) : null;
            const by = person(m.by ?? e.hostId);
            const sub = m.by && m.by !== e.hostId ? `${m.by === "you" ? "You're" : `${by.name.split(" ")[0]} is`} bringing it` : r ? `${e.mine ? "Your" : `${first}'s`} recipe · tap to view` : `${e.mine ? "You're" : `${first} is`} making it`;
            const inner = `${photo(r, "mf-menu-photo")}<span class="mf-grow"><span class="mf-course">${esc(m.course)}</span><span class="mf-h4">${esc(m.title)}</span><span class="mf-small">${esc(sub)}</span></span>`;
            return r && !draft ? `<a class="mf-menu-row" href="/recipe/${esc(r.id)}" data-link>${inner}${icon("chev")}</a>` : `<div class="mf-menu-row">${inner}</div>`;
          }).join("")}</div></section>` : ""}

        ${e.bring?.length ? `<section class="mf-section"><div class="mf-section-head"><h2 class="mf-h2">Bring something</h2><span class="mf-muted">${open ? `${open} up for grabs` : "All covered"}</span></div>
          <div class="mf-card-box mf-bring">${e.bring.map((b) => `<div class="mf-bring-row"><span class="mf-grow">${esc(b.item)}${bringIdeas(b)}</span>
            ${b.by === "you" ? `<button type="button" class="mf-claim is-mine" data-claim="${esc(b.item)}" data-on="0" ${draft || e.mine ? "disabled" : ""}>You're bringing it</button>`
              : b.by ? `<span class="mf-who">${avatar(person(b.by), 22)}${esc(person(b.by).name.split(" ")[0])}</span>`
              : e.mine || draft ? `<span class="mf-status is-mustard">Up for grabs</span>` : `<button type="button" class="mf-claim" data-claim="${esc(b.item)}" data-on="1" data-edit>I'll bring it</button>`}</div>`).join("")}</div></section>` : ""}

        ${e.goodToKnow ? `<aside class="mf-note"><p class="mf-eyebrow">Good to know</p><p>${esc(e.goodToKnow)}</p></aside>` : ""}
      </div>
      <div class="mf-sticky">${draft
        ? `<button class="mf-btn mf-btn-outline" type="button" id="back-to-form-2">${icon("pencil", 18)} Keep editing</button><button class="mf-btn mf-btn-plum" type="button" id="send-from-preview">Send invites</button>`
        : e.mine
          ? `<button class="mf-btn mf-btn-outline" type="button" id="cancel" data-edit>Cancel dinner</button><a class="mf-btn mf-btn-plum" href="/events/${esc(e.id)}/edit" data-link data-edit>${icon("pencil", 18)} Edit dinner</a>`
          : e.rsvp === "in"
            ? `<button class="mf-btn mf-btn-outline" type="button" data-set="" data-edit>Can't make it</button><span class="mf-btn mf-btn-plum is-quiet">${icon("check")} You're in</span>`
            : `<button class="mf-btn mf-btn-outline ${e.rsvp === "maybe" ? "is-on" : ""}" type="button" data-set="maybe" data-edit>${e.full ? "Join waitlist" : "Maybe"}</button>
               <button class="mf-btn mf-btn-plum" type="button" data-set="in" ${e.full ? "disabled" : ""} data-edit>${icon("check")} ${e.full ? "Full" : "RSVP · I'm in"}</button>`}
      </div>
    </section>`;

  if (draft) {
    for (const b of ["back-to-form", "back-to-form-2"]) document.getElementById(b).addEventListener("click", draft.back);
    document.getElementById("send-from-preview").addEventListener("click", draft.send);
    return;
  }
  app.querySelectorAll("[data-set]").forEach((b) =>
    b.addEventListener("click", async () => {
      const value = b.dataset.set || null;
      await socialChange({ rsvp: { id: e.id, value } });
      toast(value === "in" ? `You're in! ${first} will send the address.` : value === "maybe" ? (e.full ? "You're on the waitlist" : "Marked as maybe") : "RSVP removed");
      renderEvent(e.id);
    }),
  );
  app.querySelectorAll("[data-claim]").forEach((b) =>
    b.addEventListener("click", async () => {
      const on = b.dataset.on === "1";
      await socialChange({ claim: { id: e.id, item: b.dataset.claim, on } });
      toast(on ? `Thanks! You're bringing ${b.dataset.claim.toLowerCase()}.` : "Okay, it's up for grabs again");
      renderEvent(e.id);
    }),
  );
  document.getElementById("save")?.addEventListener("click", async (ev) => {
    await socialChange({ saveEvent: { id: e.id, on: !e.saved } });
    e.saved = !e.saved;
    ev.currentTarget.classList.toggle("is-on", e.saved);
    toast(e.saved ? "Dinner saved" : "Removed from saved dinners");
  });
  document.getElementById("plus-one")?.addEventListener("change", async (ev) => {
    await socialChange({ plusOne: { id: e.id, on: ev.target.checked } });
    toast(ev.target.checked ? "Your +1 is on the list" : "Just you, then");
    renderEvent(e.id);
  });
  document.getElementById("calendar").addEventListener("click", () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([icsFor(e)], { type: "text/calendar" }));
    a.download = `${e.title.replace(/[^\w]+/g, "-").toLowerCase()}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  document.getElementById("share").addEventListener("click", async () => {
    try {
      if (navigator.share) await navigator.share({ title: e.title, url: location.href });
      else {
        await navigator.clipboard.writeText(location.href);
        toast("Link copied");
      }
    } catch {
      // Closing the share sheet isn't an error.
    }
  });
  document.getElementById("cancel")?.addEventListener("click", async () => {
    if (!(await confirmDialog(`Cancel ${e.title}?`, "It's removed from Events. Guests would be told it's off.", "Cancel dinner"))) return;
    await api(`/api/social/events/${e.id}`, { method: "DELETE" });
    await loadSocial({ fresh: true });
    toast("Dinner cancelled");
    navigate("/events", { replace: true });
  });
}

// ---------------------------------------------------------------------------
// Hosting: "Set the table"

const COURSES = ["Main", "Side", "Dessert", "Drink"];

export async function renderHost(editId = null) {
  await loadSocial();
  const existing = editId ? (state.social.hosted ?? []).find((h) => h.id === editId) : null;
  if (editId && !existing) return navigate("/events", { replace: true });
  const params = new URLSearchParams(location.search);
  const start = params.get("recipe") ? findRecipe(params.get("recipe")) : null;
  const nextSunday = new Date();
  nextSunday.setDate(nextSunday.getDate() + ((7 - nextSunday.getDay()) % 7 || 7));
  const ev = existing
    ? structuredClone(existing)
    : {
        title: start ? `${start.title} Night` : "", date: localISO(nextSunday), time: "18:30", location: "My place · address shared after RSVP",
        theme: "", style: "potluck", seats: 8, openSeats: true, guests: [], cover: null, note: "",
        menu: start ? [{ recipeId: start.id, title: start.title, course: "Main" }] : [], bring: [{ item: "Salad", by: null }, { item: "Dessert", by: null }, { item: "Drinks", by: null }],
      };

  app.innerHTML = `
    <section class="mf-screen mf-focus mf-form mf-host-form">
      ${topbar(existing ? "Edit Dinner" : "Host an Event", { back: existing ? `/events/${existing.id}` : "/events" })}
      <h1 class="mf-title">Set the table</h1>
      <p class="mf-sub">Pick a date, a vibe and a menu. We'll send the invites.</p>
      <label class="mf-cover ${ev.cover ? "has-photo" : ""}" id="cover-box">${ev.cover ? `<img src="${ev.cover}" alt="">` : ""}
        <span class="mf-tile tile-plum-solid">${icon("camera")}</span>
        <span><span class="mf-cover-title">${ev.cover ? "Change cover photo" : "Add a cover photo"}</span><span class="mf-small">Your table, your backyard, the food</span></span>
        <input type="file" accept="image/*" id="cover" hidden></label>

      <h2 class="mf-h2">Details</h2>
      <label class="mf-field"><span class="mf-label">Event name</span><input class="mf-input" id="title" value="${esc(ev.title)}" placeholder="Sunday Pasta Night" required></label>
      <div class="mf-field-row mf-field-row-2">
        <label class="mf-field"><span class="mf-label">Date</span><input class="mf-input" type="date" id="date" value="${esc(ev.date)}" min="${localISO(new Date())}" required></label>
        <label class="mf-field"><span class="mf-label">Time</span><input class="mf-input" type="time" id="time" value="${esc(ev.time)}"></label>
      </div>
      <label class="mf-field"><span class="mf-label">Location</span><input class="mf-input" id="location" value="${esc(ev.location)}" placeholder="My place"></label>

      <label class="mf-field"><span class="mf-label">Theme / occasion (optional)</span>
        <input class="mf-input" id="theme" value="${esc(ev.theme ?? "")}" maxlength="40" placeholder="Birthday dinner, taco night, just because"></label>
      <p class="mf-label">How are you serving?</p>
      <div class="mf-seg mf-seg-plum">${[["potluck", "Potluck"], ["cooking", "I'm cooking"], ["together", "Cook together"]].map(([id, l]) => `<button type="button" data-style="${id}" class="${ev.style === id ? "is-on" : ""}">${l}</button>`).join("")}</div>

      <div class="mf-section-head"><h2 class="mf-h2">Guests</h2><span class="mf-muted" id="guest-count"></span></div>
      <div class="mf-card-box mf-guests"><span id="guest-stack"></span><button type="button" class="mf-btn mf-btn-pink mf-btn-sm" id="invite">${icon("userplus")} Invite</button><span class="mf-small mf-guest-names" id="guest-names"></span></div>
      <div class="mf-card-box mf-seat-row"><span><b>Seats at the table</b><span class="mf-small">Including you</span></span>
        <span class="mf-stepper mf-stepper-plum"><button type="button" id="seat-less" aria-label="Fewer seats">${icon("minus")}</button><b id="seats">${ev.seats}</b><button type="button" id="seat-more" class="is-accent" aria-label="More seats">${icon("plus", 16)}</button></span></div>
      <label class="mf-toggle-row mf-card-box"><span><b>Open extra seats to neighbors</b><span class="mf-small">Shows in Dinners Near You, within 2 mi.</span></span>
        <input type="checkbox" class="mf-switch mf-switch-plum" id="open" ${ev.openSeats ? "checked" : ""}></label>
      <label class="mf-toggle-row mf-card-box"><span><b>Guests can bring a +1</b><span class="mf-small">Guests see it on the invite, and their +1 takes a seat.</span></span>
        <input type="checkbox" class="mf-switch mf-switch-plum" id="plus-ones" ${ev.plusOnes ? "checked" : ""}></label>

      <div class="mf-section-head"><h2 class="mf-h2">Menu</h2><span class="mf-muted" id="menu-count"></span></div>
      <div class="mf-card-box mf-menu" id="menu"></div>
      <button class="mf-dashed" type="button" id="add-dish">${icon("plus", 16)} Add a dish from your Bookshelf</button>

      <div class="mf-section-head"><h2 class="mf-h2">Who's bringing what</h2><span class="mf-muted" id="bring-count"></span></div>
      <div class="mf-card-box mf-bring" id="bring"></div>
      <button class="mf-dashed" type="button" id="add-item">${icon("plus", 16)} Add item</button>

      <label class="mf-field"><span class="mf-label">Note to guests</span><textarea class="mf-input" id="note" rows="3" placeholder="Anything they should know? Parking, dress code, allergies…">${esc(ev.note)}</textarea></label>

      <div class="mf-sticky">
        <button class="mf-btn mf-btn-outline" type="button" id="preview">${icon("eye")} Preview</button>
        <button class="mf-btn mf-btn-plum" type="button" id="send">${existing ? "Save changes" : "Send invites"}</button>
      </div>
    </section>`;

  const form = app.querySelector(".mf-host-form");
  const $ = (id) => document.getElementById(id);
  const drawGuests = () => {
    $("guest-count").textContent = `${ev.guests.length} invited`;
    $("guest-stack").innerHTML = ev.guests.length ? avatarStack(ev.guests, 4, 32) : "";
    $("guest-names").textContent = ev.guests.length ? `${nameList(ev.guests)} ${ev.guests.length === 1 ? "is" : "are"} invited` : "Invite friends, or open seats to neighbors.";
  };
  const drawMenu = () => {
    $("menu-count").textContent = dishes(ev.menu.length);
    $("menu").innerHTML = ev.menu.length
      ? ev.menu.map((m, i) => `<div class="mf-menu-row">${photo(m.recipeId ? findRecipe(m.recipeId) : null, "mf-menu-photo")}
          <span class="mf-grow"><button type="button" class="mf-course mf-course-btn" data-course="${i}" title="Tap to change the course">${esc(m.course)}</button><span class="mf-h4">${esc(m.title)}</span>
            <span class="mf-small">${m.recipeId ? (findRecipe(m.recipeId)?.sample ? "From your Saved" : "From your Bookshelf") : "On the menu"}</span></span>
          <button type="button" class="mf-x" data-unmenu="${i}" aria-label="Remove ${esc(m.title)}">${icon("x")}</button></div>`).join("")
      : `<p class="mf-empty">No dishes yet. Add one from your recipes or saved ones.</p>`;
  };
  const drawBring = () => {
    const open = ev.bring.filter((b) => !b.by).length;
    $("bring-count").textContent = `${open} open`;
    $("bring").innerHTML = ev.bring.length
      ? ev.bring.map((b, i) => `<div class="mf-bring-row"><span class="mf-grow">${esc(b.item)}</span>
          ${b.by ? `<span class="mf-who">${avatar(person(b.by), 22)}${esc(person(b.by).name.split(" ")[0])}</span>` : `<span class="mf-status is-mustard">Up for grabs</span>`}
          <button type="button" class="mf-x" data-unbring="${i}" aria-label="Remove ${esc(b.item)}">${icon("x")}</button></div>`).join("")
      : `<p class="mf-empty">Add what guests could bring: sides, drinks, ice.</p>`;
  };
  drawGuests();
  drawMenu();
  drawBring();

  form.addEventListener("click", async (event) => {
    const b = event.target.closest("button");
    if (!b) return;
    if (b.dataset.style) {
      ev.style = b.dataset.style;
      form.querySelectorAll("[data-style]").forEach((x) => x.classList.toggle("is-on", x === b));
    }
    if (b.dataset.course) {
      const m = ev.menu[Number(b.dataset.course)];
      m.course = COURSES[(COURSES.indexOf(m.course) + 1) % COURSES.length];
      drawMenu();
    }
    if (b.dataset.unmenu) {
      ev.menu.splice(Number(b.dataset.unmenu), 1);
      drawMenu();
    }
    if (b.dataset.unbring) {
      ev.bring.splice(Number(b.dataset.unbring), 1);
      drawBring();
    }
  });
  // The theme or occasion is written in, and can be left empty.
  $("theme").addEventListener("input", (e) => (ev.theme = e.target.value.trim().slice(0, 40)));
  const setSeats = (n) => {
    ev.seats = Math.min(40, Math.max(2, n));
    $("seats").textContent = ev.seats;
  };
  $("seat-less").addEventListener("click", () => setSeats(ev.seats - 1));
  $("seat-more").addEventListener("click", () => setSeats(ev.seats + 1));
  $("invite").addEventListener("click", () => {
    const ids = friendIds();
    const overlay = sheet("Invite friends", `<div class="mf-pick-list">${ids.map((id) => `<label class="mf-pick">${avatar(person(id), 36)}<span class="mf-grow"><b>${esc(person(id).full)}</b></span>
        <input type="checkbox" class="mf-check-input" value="${id}" ${ev.guests.includes(id) ? "checked" : ""}><span class="mf-check">${icon("check", 14)}</span></label>`).join("")}</div>
      <button class="mf-btn mf-btn-plum mf-btn-block" type="button" id="done-invite">Done</button>`);
    overlay.querySelector("#done-invite").addEventListener("click", () => {
      ev.guests = [...overlay.querySelectorAll("input:checked")].map((i) => i.value);
      if (ev.seats < ev.guests.length + 1) setSeats(ev.guests.length + 1);
      overlay.remove();
      drawGuests();
    });
  });
  $("add-dish").addEventListener("click", () => {
    const options = allRecipes().filter((r) => !r.sample || isSaved(r.id));
    const overlay = sheet("Add a dish", `<div class="mf-pick-list">${options.length ? options.map((r) => `<button type="button" class="mf-pick" data-pick="${esc(r.id)}">${photo(r, "mf-menu-photo")}
        <span class="mf-grow"><b>${esc(r.title)}</b><span class="mf-small">${r.sample ? `Saved · from ${esc(person(r.authorId).name.split(" ")[0])}` : "Your recipe"}</span></span>${icon("plus", 18)}</button>`).join("") : `<p class="mf-empty">Add or save a recipe first.</p>`}</div>
      <button class="mf-btn mf-btn-outline mf-btn-block" type="button" id="type-dish">Type a dish instead</button>`, { sub: "From your recipes and the ones you've saved." });
    overlay.addEventListener("click", async (event) => {
      const pick = event.target.closest("[data-pick]");
      if (pick) {
        const r = findRecipe(pick.dataset.pick);
        ev.menu.push({ recipeId: r.id, title: r.title, course: ev.menu.length ? "Side" : "Main" });
        overlay.remove();
        drawMenu();
      }
      if (event.target.closest("#type-dish")) {
        overlay.remove();
        const title = await promptDialog("Add a dish", "e.g. Garlic bread");
        if (title) ev.menu.push({ recipeId: null, title: title.slice(0, 80), course: "Side" });
        drawMenu();
      }
    });
  });
  $("add-item").addEventListener("click", async () => {
    const item = await promptDialog("What could someone bring?", "e.g. Wine, ice, a salad");
    if (!item) return;
    ev.bring.push({ item: item.slice(0, 60), by: null });
    drawBring();
  });
  $("cover").addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      // Small on purpose: covers are stored in data/social.json.
      ev.cover = await downscaleImage(file, 900, 0.75);
      const box = $("cover-box");
      box.classList.add("has-photo");
      box.querySelector("img")?.remove();
      box.insertAdjacentHTML("afterbegin", `<img src="${ev.cover}" alt="">`);
      box.querySelector(".mf-cover-title").textContent = "Change cover photo";
    } catch (err) {
      toast(err.message);
    }
  });

  const collect = () => ({
    ...ev,
    title: $("title").value.trim(),
    date: $("date").value,
    time: $("time").value || "18:30",
    location: $("location").value.trim(),
    openSeats: $("open").checked,
    plusOnes: $("plus-ones").checked,
    note: $("note").value.trim(),
  });
  const send = async () => {
    const data = collect();
    if (!data.title) {
      $("title").focus();
      return toast("Give your dinner a name");
    }
    if (!data.date) {
      $("date").focus();
      return toast("Pick a date");
    }
    const saved = await api(existing ? `/api/social/events/${existing.id}` : "/api/social/events", { method: existing ? "PUT" : "POST", body: data });
    await loadSocial({ fresh: true });
    toast(existing ? "Dinner updated" : data.guests.length ? `Invites sent to ${plural(data.guests.length, "friend")}` : "Your dinner is on the calendar");
    navigate(`/events/${saved.id}`, { replace: true });
  };
  $("send").addEventListener("click", send);
  $("preview").addEventListener("click", () => {
    const data = collect();
    if (!data.date) return toast("Pick a date to preview");
    const scrollY = window.scrollY;
    form.remove();
    const back = () => {
      app.replaceChildren(form);
      window.scrollTo(0, scrollY);
    };
    const filled = Math.min(data.seats, data.guests.length + 1);
    renderEvent(null, {
      draft: {
        ...data, id: "preview", hostId: "you", mine: true, distance: "Your place", going: data.guests, filled, left: data.seats - filled,
        tags: [data.theme, { potluck: "Potluck", cooking: "Host is cooking", together: "Cook together" }[data.style]].filter(Boolean),
        about: data.note, menu: data.menu.map((m) => ({ ...m, by: "you" })), title: data.title || "Your dinner",
        back, send: () => {
          back();
          send();
        },
      },
    });
  });
}

export { findEvent };
