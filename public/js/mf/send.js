// Midfi "Send to Cookbook": the Figma's eight-step flow, trimmed to four screens.
// Set it up (chapter and print settings), check every page as it will print on the
// e-ink Cookbook, send it, and see where it landed. Sending adds the recipe to the
// cookbook simulator's list in your profile, as the Classic layout's flow does.
import { app, state, esc, plural, toast, navigate, saveProfile, onLeave, promptDialog } from "../core.js";
import { splitIngredient } from "../recipe.js";
import { loadSocial, getRecipe, icon, topbar, person, you, fmtMinutes, minutesOf, servingsOf } from "./ui.js";
import { stepMinutes } from "./recipe.js";
import { ble, sendRecipe, connectCookbook, onBleChange } from "../ble.js";

// Either the real CookBook is connected over Bluetooth, or the simulator is paired.
const live = () => ble.status === "ready";
const ready = () => live() || state.profile.cookbook?.connected;

const steps = (r) => r.stepGroups.flatMap((g) => g.steps);
const ingredients = (r) => r.ingredientGroups.flatMap((g) => g.items);
const pageCount = (r, o) => 1 + (o.oneStep ? steps(r).length : 0);

// Choices last while you move between the three screens. A recipe goes to its own
// shelf's chapter by default, or to Dinners.
function options(recipeId, r) {
  if (state.mfSend?.recipeId !== recipeId) {
    state.mfSend = { recipeId, chapter: r?.category || "Dinners", photo: true, large: false, oneStep: true };
  }
  return state.mfSend;
}

// ---------------------------------------------------------------------------
// 1. Set it up

export async function renderSendSetup(recipeId) {
  await loadSocial();
  const r = await getRecipe(recipeId);
  const o = options(recipeId, r);
  const chapters = [...new Set([r.category, "Dinners", ...(state.categories ?? []).map((c) => c.name ?? c)].filter(Boolean))].slice(0, 6);
  const cookbook = state.profile.cookbook ?? {};
  const draw = () => {
    app.innerHTML = `
      <section class="mf-screen mf-focus mf-send">
        ${topbar("", { back: `/recipe/${r.id}` })}
        <h1 class="mf-title">Send to your Cookbook</h1>
        <p class="mf-sub">${esc(r.title)} · ${plural(pageCount(r, o), "page")}</p>
        <div class="mf-card-box mf-device-row">
          <span class="mf-tile tile-ink">${icon("book", 20)}</span>
          <span class="mf-grow"><b>${live() ? esc(ble.name) : "Kitchen Cookbook"}</b><span class="mf-small">${live() ? `<i class="mf-green-dot"></i> Connected over Bluetooth` : ble.status === "code" ? "Type its code on the Cookbook tab" : cookbook.connected ? `<i class="mf-green-dot"></i> Simulator paired` : "Not connected"}</span></span>
          ${live() || cookbook.connected ? `<a class="mf-see" href="/cookbook" data-link>Change</a>` : `<span class="row"><button type="button" class="mf-btn mf-btn-ink mf-btn-sm" id="connect">Connect</button><button type="button" class="mf-btn mf-btn-outline mf-btn-sm" id="pair">Simulator</button></span>`}
        </div>
        <p class="mf-label">Add to chapter</p>
        <div class="mf-chips">${[...new Set([...chapters, o.chapter])].map((c) => `<button type="button" class="mf-chip mf-chip-ink ${o.chapter === c ? "is-on" : ""}" data-chapter="${esc(c)}">${esc(c)}</button>`).join("")}
          <button type="button" class="mf-chip mf-chip-add" id="new-chapter">+ New</button></div>
        <div class="mf-card-box mf-toggles">
          ${[["photo", "Include photo", "Printed in grayscale"], ["large", "Large print", "Easier to read from the stove"], ["oneStep", "One step per page", "Turn pages as you cook"]]
            .map(([k, t, s]) => `<label class="mf-toggle-row"><span><b>${t}</b><span class="mf-small">${s}</span></span><input type="checkbox" class="mf-switch mf-switch-ink" data-opt="${k}" ${o[k] ? "checked" : ""}></label>`).join("")}
        </div>
        <div class="mf-sticky"><a class="mf-btn mf-btn-ink mf-btn-block ${ready() ? "" : "is-disabled"}" href="/cookbook/check?recipe=${esc(r.id)}" data-link id="go">${icon("eye")} Preview ${plural(pageCount(r, o), "page")}</a></div>
      </section>`;
    app.querySelectorAll("[data-chapter]").forEach((b) =>
      b.addEventListener("click", () => {
        o.chapter = b.dataset.chapter;
        draw();
      }),
    );
    app.querySelectorAll("[data-opt]").forEach((i) =>
      i.addEventListener("change", () => {
        o[i.dataset.opt] = i.checked;
        draw();
      }),
    );
    document.getElementById("new-chapter").addEventListener("click", async () => {
      const name = await promptDialog("New chapter", "e.g. Family recipes");
      if (!name) return;
      o.chapter = name.slice(0, 30);
      draw();
    });
    document.getElementById("pair")?.addEventListener("click", async () => {
      await saveProfile({ cookbook: { ...cookbook, connected: true, items: cookbook.items ?? [] } });
      toast("Cookbook paired");
      renderSendSetup(recipeId);
    });
    document.getElementById("connect")?.addEventListener("click", connectCookbook);
    document.getElementById("go").addEventListener("click", (e) => {
      if (!ready()) {
        e.preventDefault();
        e.stopImmediatePropagation();
        toast("Connect your Cookbook first");
      }
    });
  };
  draw();
  onLeave(onBleChange(() => {
    if (ble.status === "code") return navigate("/cookbook");
    draw();
  }));
}

// ---------------------------------------------------------------------------
// The printed pages

function overviewPage(r, o, page) {
  const author = r.sample ? person(r.authorId).name : r.author || you().name;
  const meta = [author, servingsOf(r) ? `Serves ${servingsOf(r)}` : "", fmtMinutes(minutesOf(r))].filter(Boolean).join(" · ");
  return `<div class="mf-paper ${o.large ? "is-large" : ""}">
      <div class="mf-paper-head"><span>${esc(o.chapter)}</span><span>${page}</span></div>
      <h2 class="mf-paper-title">${esc(r.title)}</h2>
      <p class="mf-paper-meta">${esc(meta)}</p>
      ${o.photo ? `<div class="mf-paper-photo">${r.image ? `<img src="${esc(r.image)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}${icon("photo")}</div>` : ""}
      <div class="mf-paper-cols">
        <div><p class="mf-paper-label">Ingredients</p><ul>${ingredients(r).map((line) => {
          const { amount, name } = splitIngredient(line);
          return `<li><i></i><b>${esc(amount)}</b> ${esc(name.split(",")[0])}</li>`;
        }).join("")}</ul></div>
        <div><p class="mf-paper-label">Method</p><ol>${steps(r).map((s) => `<li>${esc(s.split(/(?<=\.)\s/)[0])}</li>`).join("")}</ol></div>
      </div>
      <div class="mf-paper-foot"><span>‹ ${page - 1}</span><span class="mf-paper-key">Press › to start cooking</span><span>${page + 1} ›</span></div>
    </div>`;
}

function stepPage(r, o, i) {
  const all = steps(r);
  const mins = stepMinutes(all[i]);
  return `<div class="mf-paper ${o.large ? "is-large" : ""}">
      <div class="mf-paper-head"><span>${esc(r.title)}</span><span>Step ${i + 1} of ${all.length}</span></div>
      <div class="mf-paper-progress">${all.map((_, j) => `<i class="${j <= i ? "is-on" : ""}"></i>`).join("")}</div>
      <p class="mf-paper-num">${i + 1}</p>
      <p class="mf-paper-step">${esc(all[i])}</p>
      ${mins ? `<div class="mf-paper-timer">${icon("clock", 22)}<b>${mins >= 60 ? `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, "0")}:00` : `${mins}:00`}</b><span>Press the home button to start</span></div>` : ""}
      <div class="mf-paper-foot"><span>${i ? `‹ Step ${i}` : "‹ Overview"}</span><span></span><span>${i + 1 < all.length ? `Step ${i + 2} ›` : "Done ›"}</span></div>
    </div>`;
}

// ---------------------------------------------------------------------------
// 2. Check every page

export async function renderSendCheck(recipeId) {
  await loadSocial();
  const r = await getRecipe(recipeId);
  const o = options(recipeId, r);
  if (!ready()) return navigate(`/cookbook/send?recipe=${recipeId}`, { replace: true });
  const total = pageCount(r, o);
  const first = 10 + 4 * (state.profile.cookbook.items?.length ?? 0);
  let page = 0;
  const seen = new Set([0]);
  const draw = () => {
    const last = page === total - 1;
    app.innerHTML = `
      <section class="mf-screen mf-focus mf-send mf-send-check">
        <header class="mf-top">
          <a class="mf-round mf-back" href="/cookbook/send?recipe=${esc(r.id)}" data-link aria-label="Back">${icon("back")}</a>
          <span class="mf-top-title">Preview</span>
          <span class="mf-top-action">${last ? "" : `<button class="mf-link" type="button" id="skip">Skip ›</button>`}</span>
        </header>
        <h1 class="mf-title">${last && total > 1 ? "Last page" : "Check every page"}</h1>
        <p class="mf-sub">${last && total > 1 ? "Looks right? Send it to your Cookbook." : "This is exactly how it'll print."}</p>
        <div class="mf-paper-wrap">${page === 0 ? overviewPage(r, o, first) : stepPage(r, o, page - 1)}</div>
        <div class="mf-page-dots">${Array.from({ length: total }, (_, i) => `<i class="${i === page ? "is-on" : ""}"></i>`).join("")}</div>
        <p class="mf-page-label">Page ${page + 1} of ${total} · ${page === 0 ? "Overview" : `Step ${page}`}</p>
        ${r.sample ? "" : `<a class="mf-see mf-center" href="/recipe/${esc(r.id)}/edit" data-link>${icon("pencil", 14)} Edit this page</a>`}
        ${last && seen.size === total ? `<p class="mf-seen">${icon("check", 14)} You've seen all ${plural(total, "page")}</p>` : ""}
        <div class="mf-sticky">
          <button class="mf-btn mf-btn-outline mf-btn-square" type="button" id="prev" ${page ? "" : "disabled"} aria-label="Previous page">${icon("back")}</button>
          ${last ? `<a class="mf-btn mf-btn-ink" href="/cookbook/sending?recipe=${esc(r.id)}" data-link>${icon("send", 18)} Send to Cookbook</a>` : `<button class="mf-btn mf-btn-ink" type="button" id="next">Next page ${icon("chev", 18)}</button>`}
        </div>
      </section>`;
    const go = (n) => {
      page = Math.max(0, Math.min(total - 1, n));
      seen.add(page);
      draw();
    };
    document.getElementById("prev").addEventListener("click", () => go(page - 1));
    document.getElementById("next")?.addEventListener("click", () => go(page + 1));
    document.getElementById("skip")?.addEventListener("click", () => go(total - 1));
  };
  draw();
}

// ---------------------------------------------------------------------------
// 3 and 4. Sending, then where it landed

const deviceArt = (done) => `<div class="mf-device ${done ? "is-done" : ""}" aria-hidden="true"><div class="mf-device-screen"><i class="w60"></i><i class="w40"></i><span></span><i></i><i></i><i class="w80"></i></div>
    <span class="mf-device-brand">al Dente</span>${done ? `<span class="mf-device-check">${icon("check", 16)}</span>` : `<span class="mf-device-wifi"></span>`}</div>`;

export async function renderSending(recipeId) {
  await loadSocial();
  const r = await getRecipe(recipeId);
  const o = options(recipeId, r);
  const cookbook = state.profile.cookbook ?? {};
  if (!ready()) return navigate(`/cookbook/send?recipe=${recipeId}`, { replace: true });
  const viaBle = live();
  const total = pageCount(r, o);
  const items = (cookbook.items ?? []).filter((i) => i.recipeId !== r.id);
  const page = 10 + 4 * items.length;
  const stages = [`Formatted for e-ink|${plural(total, "page")}`, `Added to ${o.chapter}|Page ${page}`, viaBle ? `Sending over Bluetooth|${ble.name}` : "Sending over Wi-Fi|", "Refreshing the page|"];
  app.innerHTML = `
    <section class="mf-screen mf-focus mf-send mf-sending">
      <header class="mf-top"><a class="mf-round" href="/recipe/${esc(r.id)}" data-link aria-label="Close">${icon("x", 18)}</a><span class="mf-top-title">Cookbook</span><span class="mf-top-action"></span></header>
      <div id="send-body">
        ${deviceArt(false)}
        <h1 class="mf-title">Sending to your Cookbook…</h1>
        <p class="mf-sub">${viaBle ? "Keep it within a few meters." : "Keep it nearby and on Wi-Fi."}</p>
        <div class="mf-card-box mf-stages">${stages.map((s, i) => `<div class="mf-stage" data-stage="${i}"><span class="mf-stage-dot"></span><span class="mf-grow">${esc(s.split("|")[0])}</span><span class="mf-small">${esc(s.split("|")[1])}</span></div>`).join("")}</div>
        <div class="mf-progress"><span>About 3 seconds</span><span id="pct">0%</span></div>
        <span class="mf-bar mf-bar-ink"><span id="bar" style="width:0"></span></span>
        <a class="mf-link mf-center" href="/" data-link>Keep browsing</a>
      </div>
    </section>`;
  // Saved right away, so leaving early still sends it; the stages are for show. Over
  // Bluetooth the recipe really goes now, and the last screen waits for it.
  saveProfile({ cookbook: { ...cookbook, items: [...items, { recipeId: r.id, sentAt: new Date().toISOString() }] } });
  const sent = viaBle ? sendRecipe(r).then(() => null, (err) => err) : Promise.resolve(null);
  let stage = 0;
  const timer = setInterval(() => {
    const el = app.querySelector(`[data-stage="${stage}"]`);
    if (!el) return;
    el.classList.add("is-done");
    app.querySelector(`[data-stage="${stage + 1}"]`)?.classList.add("is-active");
    stage++;
    const pct = Math.round((stage / stages.length) * 100);
    document.getElementById("pct").textContent = `${pct}%`;
    document.getElementById("bar").style.width = `${pct}%`;
    if (stage < stages.length) return;
    clearInterval(timer);
    setTimeout(async () => {
      const err = await sent;
      const body = document.getElementById("send-body");
      if (!body) return;
      if (err) {
        body.innerHTML = `
        ${deviceArt(false)}
        <h1 class="mf-title mf-center">Didn't reach your Cookbook</h1>
        <p class="mf-sub mf-center">${esc(err.message || String(err))}</p>
        <div class="mf-sticky mf-sticky-stack">
          <a class="mf-btn mf-btn-ink mf-btn-block" href="/cookbook/send?recipe=${esc(r.id)}" data-link>Try again</a>
          <a class="mf-link mf-center" href="/cookbook" data-link>Check the connection</a>
        </div>`;
        return;
      }
      if (viaBle) {
        body.innerHTML = `
        ${deviceArt(true)}
        <h1 class="mf-title mf-center">It's on your Cookbook</h1>
        <p class="mf-sub mf-center">${esc(r.title)} is in ${esc(ble.name)}'s recipe list.</p>
        <div class="mf-card-box mf-landed">
          <div class="mf-landed-row"><span class="mf-tile tile-sand">${icon("book", 20)}</span><span><b>Open it on the Cookbook</b><span class="mf-small">Press any button, then pick it from the list</span></span></div>
          <div class="mf-landed-row"><span class="mf-tile tile-sand">${icon("refresh", 20)}</span><span><b>Changed it later?</b><span class="mf-small">The Cookbook tab shows it as changed, with an Update button</span></span></div>
        </div>
        <div class="mf-sticky mf-sticky-stack">
          <a class="mf-btn mf-btn-ink mf-btn-block" href="/recipe/${esc(r.id)}" data-link>Done</a>
          <a class="mf-link mf-center" href="/cookbook" data-link>See everything on it</a>
        </div>`;
        return;
      }
      body.innerHTML = `
        ${deviceArt(true)}
        <h1 class="mf-title mf-center">It's in your Cookbook</h1>
        <p class="mf-sub mf-center">${esc(r.title)} is on page ${page}, in your ${esc(o.chapter)} chapter.</p>
        <div class="mf-card-box mf-landed">
          <div class="mf-landed-row"><span class="mf-tile tile-sand">${icon("book", 20)}</span><span><b>Open it on the Cookbook</b><span class="mf-small">Press Recent, or turn to page ${page}</span></span></div>
          <div class="mf-landed-row"><span class="mf-tile tile-sand">${icon("refresh", 20)}</span><span><b>Stays in sync</b><span class="mf-small">Edit it in the app and the page updates</span></span></div>
        </div>
        <div class="mf-sticky mf-sticky-stack">
          <a class="mf-btn mf-btn-ink mf-btn-block" href="/recipe/${esc(r.id)}" data-link>Done</a>
          <a class="mf-link mf-center" href="/kitchen" data-link>Send another recipe</a>
        </div>`;
    }, 400);
  }, 750);
  app.querySelector('[data-stage="0"]').classList.add("is-active");
  onLeave(() => clearInterval(timer));
}
