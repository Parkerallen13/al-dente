// Midfi recipe screens: the recipe page (the Figma's "Recipe Template"), the
// "How do you want to add it?" chooser, the Review form used for new, imported and
// edited recipes, and the "Nice work!" screen after cook mode.
import { app, state, api, esc, plural, toast, navigate, onLeave, savePreview, confirmDialog, promptDialog, downscaleImage, dietaryFlags, loadStatus, isLayout } from "../core.js";
import { splitIngredient, scaleAmount, amountsFor, stepHtml, starInput, wireStars, collectionSheet } from "../recipe.js";
import { importFile } from "../fileimport.js";
import {
  loadSocial, getRecipe, isSaved, toggleSave, isMine, timesCooked, toMinutes, minutesOf, fmtMinutes, levelOf, servingsOf, person, you,
  avatar, photo, icon, topbar, socialChange, splash, sheet,
} from "./ui.js";

// ---------------------------------------------------------------------------
// Helpers

const SOURCES = {
  photo: ["camera", "Imported from photo"], image: ["camera", "Imported from photo"], document: ["pdf", "Imported from PDF"], pdf: ["pdf", "Imported from PDF"],
  text: ["text", "Pasted in"], voice: ["mic", "From a voice memo"], video: ["video", "From a video"], social: ["video", "From a post"],
  generated: ["sparkle", "Written with AI"], community: ["users", "From the community"], manual: ["pencil", "Written in"], typed: ["pencil", "Typed in"],
};
function sourcePill(r) {
  const type = r.source?.type;
  if (type === "website" || type === "link") {
    const label = `From ${r.source.name || "a website"}`;
    return r.source.url ? `<a class="mf-pill mf-pill-source" href="${esc(r.source.url)}" target="_blank" rel="noopener">${icon("link", 14)}${esc(label)}</a>` : `<span class="mf-pill mf-pill-source">${icon("link", 14)}${esc(label)}</span>`;
  }
  const [ic, label] = SOURCES[type] ?? SOURCES.manual;
  return `<span class="mf-pill mf-pill-source">${icon(ic, 14)}${esc(label)}</span>`;
}

// "Simmer 15 min" → 15. Ranges use the first number; hours count as 60.
export function stepMinutes(step) {
  const m = step.match(/(\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*\d+(?:\.\d+)?)?\s*(hours?|hrs?|minutes?|mins?)\b/i);
  if (!m) return 0;
  return Math.round(Number(m[1]) * (/^h/i.test(m[2]) ? 60 : 1));
}

// Prep, cook, servings and level, always in that order. A recipe that only knows its
// total time shows that instead of two empty boxes.
const timeText = (t) => fmtMinutes(toMinutes(t)) || t || "";
function statsHtml(r, base, factor) {
  const prep = timeText(r.prepTime);
  const cook = timeText(r.cookTime);
  const times = prep || cook ? [["Prep", prep || "—"], ["Cook", cook || "—"]] : r.totalTime || r.minutes ? [["Total", timeText(r.totalTime) || fmtMinutes(r.minutes)]] : [["Time", "—"]];
  return [...times, ["Serves", base ? Math.round(base * factor) : "—", "serves-stat"], ["Level", levelOf(r)]]
    .map(([label, value, id]) => `<div><span>${label}</span><b ${id ? `id="${id}"` : ""}>${esc(String(value))}</b></div>`)
    .join("");
}

const FACTORS = [0.5, 1, 1.5, 2, 3, 4];
const fmtFactor = (f) => ({ 0.5: "½", 1.5: "1½" })[f] ?? String(f);

// ---------------------------------------------------------------------------
// The recipe page

export async function renderRecipePage(recipe, { preview = null } = {}) {
  await loadSocial();
  const r = recipe;
  const own = isMine(r);
  const base = servingsOf(r);
  let factor = state.factors[r.id] ?? 1;
  const flags = dietaryFlags(r);
  const author = r.sample ? person(r.authorId) : r.author ? { full: r.author, name: r.author, color: "#6f6359" } : you();
  const saves = r.sample ? r.saves + (isSaved(r.id) ? 1 : 0) : 0;
  const cooked = timesCooked(r);
  const noteBy = r.sample ? `Note from ${person(r.authorId).name.split(" ")[0]}` : "Cook's note";

  app.innerHTML = `
    <section class="mf-screen mf-detail">
      <div class="mf-hero">${photo(r, "mf-hero-photo")}
        <div class="mf-hero-bar">
          ${preview ? `<button class="mf-round" type="button" id="keep-editing" aria-label="Keep editing">${icon("back")}</button>` : `<a class="mf-round mf-back" href="/" data-link data-back aria-label="Back">${icon("back")}</a>`}
          <span class="mf-grow"></span>
          ${preview ? "" : `${own ? `<a class="mf-round" href="/recipe/${esc(r.id)}/edit" data-link data-edit aria-label="Edit recipe">${icon("pencil", 20)}</a>` : ""}
            <button class="mf-round" type="button" id="share" aria-label="Share">${icon("share")}</button>
            <button class="mf-round ${isSaved(r.id) ? "is-on" : ""}" type="button" id="save-top" aria-pressed="${isSaved(r.id)}" aria-label="Save">${icon("bookmark", 20)}</button>`}
        </div>
      </div>
      <div class="mf-body">
        <div class="mf-tags">${sourcePill(r)}${[...(r.tags ?? []), r.category].filter(Boolean).slice(0, 3).map((t) => `<span class="mf-pill">${esc(t)}</span>`).join("")}</div>
        <h1 class="mf-recipe-title">${esc(r.title || "Untitled recipe")}</h1>
        <div class="mf-byline">${avatar(author, 28)}<b>${esc(author.name)}</b>${saves ? `<span>· ${saves} saves</span>` : ""}${cooked ? `<span>· made ${plural(cooked, "time")}</span>` : ""}</div>
        ${r.description ? `<p class="mf-desc">${esc(r.description)}</p>` : ""}
        <div class="mf-stats4">${statsHtml(r, base, factor)}</div>
        ${isLayout("cozy") && own && !preview ? `<button class="mf-list-row cozy-category" type="button" id="category" data-edit>
          <span class="mf-tile tile-sand">${icon("list", 20)}</span><span class="mf-grow"><span class="mf-h4">Collection</span><span class="mf-small" id="category-name">${esc(r.category || "None yet: tap to sort it")}</span></span>${icon("chev")}</button>` : ""}
        ${flags.length ? `<p class="mf-callout">${icon("alert")}<span>May not fit your needs: ${esc(flags.map((f) => f.flag).join(", "))}. This is a guess from the ingredient names.</span></p>` : ""}

        <section class="mf-section">
          <div class="mf-section-head"><h2 class="mf-h2">Ingredients</h2>
            <div class="mf-stepper" role="group" aria-label="Servings">
              <button type="button" id="less" aria-label="Fewer servings">${icon("minus")}</button>
              <span id="servings"></span>
              <button type="button" id="more" class="is-accent" aria-label="More servings">${icon("plus", 16)}</button>
            </div></div>
          <div id="ingredients"></div>
        </section>

        <section class="mf-section">
          <div class="mf-section-head"><h2 class="mf-h2">Steps</h2>${preview ? "" : `<a class="mf-btn mf-btn-plum mf-btn-sm" href="/recipe/${esc(r.id)}/cook" data-link>${icon("play")} Cook mode</a>`}</div>
          <div id="steps"></div>
        </section>

        ${r.note ? `<aside class="mf-note"><p class="mf-eyebrow">${esc(noteBy)}</p><p>${esc(r.note)}</p></aside>` : ""}
        ${preview ? "" : `<a class="mf-party" href="/events/new?recipe=${encodeURIComponent(r.id)}" data-link data-edit>
          <span><span class="mf-party-title">Make it a dinner party</span><span class="mf-party-sub">Host this recipe and invite friends to cook or bring sides.</span></span>
          <span class="mf-party-go">Host</span></a>`}
      </div>
      <div class="mf-sticky">
        ${preview
          ? `<button class="mf-btn mf-btn-outline" type="button" id="keep-editing-2">${icon("pencil", 18)} Keep editing</button><button class="mf-btn mf-btn-primary" type="button" id="preview-save">Save recipe</button>`
          : own
            ? `<a class="mf-btn mf-btn-outline" href="/cookbook/send?recipe=${esc(r.id)}" data-link data-edit>${icon("book", 18)} Send to Cookbook</a><a class="mf-btn mf-btn-primary" href="/recipe/${esc(r.id)}/cook" data-link>${icon("play")} Start cooking</a>`
            : `<button class="mf-btn mf-btn-outline ${isSaved(r.id) ? "is-on" : ""}" type="button" id="save-bottom" data-edit>${icon("bookmark", 18)} <span>${isSaved(r.id) ? "Saved" : "Save"}</span></button><a class="mf-btn mf-btn-primary" href="/recipe/${esc(r.id)}/cook" data-link>${icon("play")} Start cooking</a>`}
      </div>
    </section>`;

  const timers = new Map();
  onLeave(() => timers.forEach((t) => clearInterval(t)));

  const draw = () => {
    state.factors[r.id] = factor;
    document.getElementById("servings").textContent = base ? plural(Math.round(base * factor * 10) / 10, "serving") : `${fmtFactor(factor)}× recipe`;
    document.getElementById("serves-stat").textContent = base ? Math.round(base * factor) : "—";
    document.getElementById("ingredients").innerHTML = r.ingredientGroups
      .filter((g) => g.items.length)
      .map((g) => `${g.name ? `<p class="mf-group">${esc(g.name)}</p>` : ""}<ul class="mf-ings">${g.items
        .map((line) => {
          const { amount, name } = splitIngredient(line);
          return `<li><label class="mf-ing"><input type="checkbox"><span class="mf-check" aria-hidden="true">${icon("check", 14)}</span><span class="mf-amt">${esc(amount ? scaleAmount(amount, factor) : "")}</span><span class="mf-ing-name">${esc(name)}</span></label></li>`;
        })
        .join("")}</ul>`)
      .join("") || `<p class="mf-empty">No ingredients listed.</p>`;
    const items = amountsFor(r);
    const measured = new Set();
    let n = 0;
    document.getElementById("steps").innerHTML = r.stepGroups
      .filter((g) => g.steps.length)
      .map((g) => `${g.name ? `<p class="mf-group">${esc(g.name)}</p>` : ""}<ol class="mf-steps">${g.steps
        .map((step) => {
          n++;
          const mins = stepMinutes(step);
          return `<li><span class="mf-num">${n}</span><div><p>${stepHtml(step, items, factor, esc, measured)}</p>
            ${mins ? `<button type="button" class="mf-timer" data-mins="${mins}" data-step="${n}">${icon("clock", 13)}<span>${fmtMinutes(mins)}</span></button>` : ""}</div></li>`;
        })
        .join("")}</ol>`)
      .join("") || `<p class="mf-empty">No steps yet.</p>`;
  };
  draw();

  document.getElementById("less").addEventListener("click", () => {
    if (base) factor = Math.max(1, Math.round(base * factor) - 1) / base;
    else factor = FACTORS[Math.max(0, FACTORS.indexOf(factor) - 1)] ?? 1;
    draw();
  });
  document.getElementById("more").addEventListener("click", () => {
    if (base) factor = Math.min(base * 8, Math.round(base * factor) + 1) / base;
    else factor = FACTORS[Math.min(FACTORS.length - 1, FACTORS.indexOf(factor) + 1)] ?? 1;
    draw();
  });

  // Timers on steps: tap to start a countdown, tap again to stop it.
  document.getElementById("steps").addEventListener("click", (e) => {
    const b = e.target.closest(".mf-timer");
    if (!b) return;
    const label = b.querySelector("span");
    if (timers.has(b)) {
      clearInterval(timers.get(b));
      timers.delete(b);
      b.classList.remove("is-running", "is-done");
      label.textContent = fmtMinutes(Number(b.dataset.mins));
      return;
    }
    const end = Date.now() + Number(b.dataset.mins) * 60000;
    b.classList.add("is-running");
    const tick = () => {
      const left = Math.max(0, Math.round((end - Date.now()) / 1000));
      label.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
      if (left) return;
      clearInterval(timers.get(b));
      timers.delete(b);
      b.classList.replace("is-running", "is-done");
      label.textContent = "Done";
      navigator.vibrate?.([200, 100, 200]);
      toast(`Timer done: step ${b.dataset.step}`, 6000);
    };
    tick();
    timers.set(b, setInterval(tick, 1000));
  });

  if (preview) {
    document.getElementById("keep-editing").addEventListener("click", preview.back);
    document.getElementById("keep-editing-2").addEventListener("click", preview.back);
    document.getElementById("preview-save").addEventListener("click", preview.save);
    return;
  }

  const saveButtons = [document.getElementById("save-top"), document.getElementById("save-bottom")].filter(Boolean);
  saveButtons.forEach((b) =>
    b.addEventListener("click", async () => {
      const on = await toggleSave(r.id);
      saveButtons.forEach((x) => {
        x.classList.toggle("is-on", on);
        x.setAttribute("aria-pressed", on);
        const text = x.querySelector("span");
        if (text) text.textContent = on ? "Saved" : "Save";
      });
    }),
  );
  // Ingredients stay a tap away while you read the steps. Wide screens keep them in a
  // column that stays put (midfi.css); on phones a button appears once they've scrolled
  // out of view and opens them in a sheet.
  const ingSection = document.getElementById("ingredients")?.closest(".mf-section");
  if (ingSection) {
    const pin = document.createElement("button");
    pin.type = "button";
    pin.className = "mf-ing-pin";
    pin.hidden = true;
    pin.innerHTML = `${icon("list", 18)} Ingredients`;
    app.querySelector(".mf-detail").append(pin);
    const watch = new IntersectionObserver(([entry]) => {
      pin.hidden = entry.isIntersecting || entry.boundingClientRect.top > 0;
    });
    watch.observe(ingSection);
    onLeave(() => watch.disconnect());
    pin.addEventListener("click", () => sheet("Ingredients", `<div class="mf-ing-sheet">${document.getElementById("ingredients").innerHTML}</div>`));
  }

  // Cozy sorts your recipes into collections by hand, from here or the Library.
  document.getElementById("category")?.addEventListener("click", () =>
    collectionSheet(r, (updated) => {
      r.category = updated.category;
      document.getElementById("category-name").textContent = r.category || "None yet: tap to sort it";
    }),
  );
  document.getElementById("share").addEventListener("click", async () => {
    const url = location.href;
    try {
      if (navigator.share) await navigator.share({ title: r.title, url });
      else {
        await navigator.clipboard.writeText(url);
        toast("Link copied");
      }
    } catch {
      // Closing the share sheet isn't an error.
    }
  });
}

// ---------------------------------------------------------------------------
// "How do you want to add it?"

async function filesToData(files, max = 2000) {
  return Promise.all(
    [...files].map(async (file) => {
      if (file.type === "application/pdf") {
        const data = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result.split(",")[1]);
          reader.readAsDataURL(file);
        });
        return { type: file.type, data };
      }
      return { type: "image/jpeg", data: (await downscaleImage(file, max)).split(",")[1] };
    }),
  );
}

export async function renderAddRecipe() {
  await loadStatus();
  app.innerHTML = `
    <section class="mf-screen mf-focus">
      ${topbar("New Recipe", { action: `<a class="mf-link" href="/" data-link>Cancel</a>` })}
      <h1 class="mf-title">How do you want to add it?</h1>
      <p class="mf-sub">Bring in a recipe from anywhere. You can edit everything before you share it.</p>
      <div class="mf-upload">
        <span class="mf-tile tile-solid">${icon("camera")}</span>
        <h2 class="mf-h2">Upload a photo</h2>
        <p class="mf-small">Snap a recipe card or a cookbook page. We'll pull out the ingredients and steps for you.</p>
        <div class="mf-upload-btns">
          <label class="mf-btn mf-btn-primary mf-btn-sm">${icon("camera", 18)} Take photo<input type="file" accept="image/*" capture="environment" id="take" hidden></label>
          <label class="mf-btn mf-btn-light mf-btn-sm">${icon("photo", 18)} From library<input type="file" accept="image/*" multiple id="library" hidden></label>
        </div>
      </div>
      <p class="mf-divider"><span>Or add it another way</span></p>
      <div class="mf-options">
        <a class="mf-option" href="/add/manual" data-link><span class="mf-tile tile-mustard">${icon("pencil")}</span>
          <span><span class="mf-h3">Write it in</span><span class="mf-small">Type the ingredients and steps yourself.</span></span>${icon("chev")}</a>
        <label class="mf-option"><span class="mf-tile tile-tomato">${icon("pdf")}</span>
          <span><span class="mf-h3">Import from a PDF</span><span class="mf-small">Pick a PDF from Files and we'll fill in the recipe.</span></span>${icon("chev")}
          <input type="file" accept="application/pdf" id="pdf" hidden></label>
        <a class="mf-option" href="/add/link" data-link><span class="mf-tile tile-plum">${icon("link")}</span>
          <span><span class="mf-h3">Paste a link</span><span class="mf-small">Grab a recipe from a blog or cooking site.</span></span>${icon("chev")}</a>
        ${isLayout("cozy") ? [
          ["/add/file", "pdf", "tile-sand", "Import a file", "PDF, Word, saved web page, text or photo. Read without AI."],
          ["/add/video", "video", "tile-tomato", "From a video or post", "Instagram, TikTok, YouTube: the caption, on-screen text, or what's said."],
          ["/add/guided/photo", "camera", "tile-sand", "Scan it step by step", "Scan the ingredients, then the steps. Works without AI."],
          ["/add/guided/voice", "mic", "tile-green", "Record a voice memo", "Say the ingredients, then the steps."],
          ["/add/guided/text", "text", "tile-mustard", "Paste text", "Paste the ingredients, then the steps."],
          ["/add/generate", "wand", "tile-plum", "Generate a recipe", "Pick a cuisine and diet, and AI dreams one up."],
        ].map(([href, ic, tile, title, sub]) => `<a class="mf-option" href="${href}" data-link><span class="mf-tile ${tile}">${icon(ic)}</span>
          <span><span class="mf-h3">${title}</span><span class="mf-small">${sub}</span></span>${icon("chev")}</a>`).join("") : ""}
      </div>
      <p class="mf-footnote">${icon("lock")} Recipes stay private until you share them.</p>
    </section>`;

  const read = async (files, kind) => {
    if (!files.length) return;
    // Without an AI key, photos go through the on-device scanner (ingredients, then steps).
    if (!state.ai) {
      // Read on this device instead, like any imported file.
      if (kind === "pdf") {
        const stop = splash("Reading your PDF");
        try {
          await importFile(files[0]);
        } catch (err) {
          toast(err.message, 5000);
        } finally {
          stop();
        }
        return;
      }
      toast("Scan the ingredients first, then the steps");
      return navigate("/add/guided/photo");
    }
    const stop = splash(kind === "pdf" ? "Reading your PDF" : "Reading your photo");
    try {
      const data = await filesToData(files);
      const recipe = await api("/api/extract", { method: "POST", body: { files: data } });
      if (kind === "photo") state.mfOriginal = `data:image/jpeg;base64,${data[0].data}`;
      savePreview(recipe);
      navigate("/preview");
    } catch (err) {
      toast(err.message, 5000);
    } finally {
      stop();
    }
  };
  document.getElementById("take").addEventListener("change", (e) => read(e.target.files, "photo"));
  document.getElementById("library").addEventListener("change", (e) => read(e.target.files, "photo"));
  document.getElementById("pdf").addEventListener("change", (e) => read(e.target.files, "pdf"));
}

// ---------------------------------------------------------------------------
// Review: new, imported and edited recipes share one form.

const SKIP_WARN = /\b(to taste|to serve|for serving|as needed|optional|for the pasta water|garnish)\b/i;

function ingRow(line = "") {
  const { amount, name } = splitIngredient(line);
  const warn = !amount && name && !SKIP_WARN.test(name);
  return `<div class="mf-ing-edit ${warn ? "is-warn" : ""}">
      <input class="mf-input mf-amt-in" value="${esc(amount)}" placeholder="Amount" aria-label="Amount">
      <input class="mf-input mf-name-in" value="${esc(name)}" placeholder="Ingredient" aria-label="Ingredient">
      <button type="button" class="mf-x" data-remove aria-label="Remove ingredient">${icon("x")}</button>
      <p class="mf-warn">${icon("alert")} Add an amount so it scales with servings.</p>
    </div>`;
}
function stepRow(text = "") {
  const mins = stepMinutes(text);
  return `<li class="mf-step-edit"><span class="mf-num" aria-hidden="true"></span>
      <div class="mf-step-box"><textarea class="mf-input mf-step-in" rows="2" aria-label="Step" placeholder="What happens in this step?">${esc(text)}</textarea>
        <span class="mf-timer is-static" ${mins ? "" : "hidden"}>${icon("clock", 13)}<span>Timer · ${fmtMinutes(mins)}</span></span></div>
      <button type="button" class="mf-x" data-remove-step aria-label="Remove step">${icon("x")}</button></li>`;
}

export async function renderReview(recipe, mode) {
  await loadSocial();
  const draft = structuredClone(recipe);
  draft.ingredientGroups = draft.ingredientGroups?.length ? draft.ingredientGroups : [{ name: "", items: [""] }];
  draft.stepGroups = draft.stepGroups?.length ? draft.stepGroups : [{ name: "", steps: [""] }];
  let tags = [...(draft.tags ?? [])];
  let category = draft.category ?? null;
  const unsure = mode === "review" ? draft.uncertain ?? [] : [];
  const ingCount = draft.ingredientGroups.reduce((n, g) => n + g.items.filter(Boolean).length, 0);
  const stepCount = draft.stepGroups.reduce((n, g) => n + g.steps.filter(Boolean).length, 0);
  const noAmount = draft.ingredientGroups.flatMap((g) => g.items).filter((l) => l && !splitIngredient(l).amount && !SKIP_WARN.test(l)).length;
  const looks = unsure.length + noAmount;
  const guessedServes = unsure.some((u) => /serv|yield/i.test(`${u.field} ${u.note}`));
  const cats = (state.categories ?? []).map((c) => c.name ?? c);
  const title = { review: "Review Recipe", new: "New Recipe", edit: "Edit Recipe" }[mode];

  app.innerHTML = `
    <section class="mf-screen mf-focus mf-form">
      ${topbar(title, { back: mode === "edit" ? `/recipe/${draft.id}` : "/add", action: `<button class="mf-link" type="button" id="save-draft">Save draft</button>` })}
      <h1 class="mf-title">${mode === "review" ? "Review your recipe" : mode === "new" ? "Write your recipe" : "Edit your recipe"}</h1>
      <p class="mf-sub">${mode === "review" ? "Here's what we read. Tap anything to edit it." : mode === "new" ? "Add what you know. You can change anything later." : "Change anything, then save."}</p>
      ${mode === "review" ? `<div class="mf-found"><span class="mf-tile tile-mustard-solid">${icon("sparkle")}</span><span>
          <b>Found ${plural(ingCount, "ingredient")} and ${plural(stepCount, "step")}</b>
          ${looks ? `<span>${plural(looks, "thing")} need${looks === 1 ? "s" : ""} a quick look. ${looks === 1 ? "It's" : "They're"} highlighted below.</span>` : `<span>Everything read cleanly. Give it a once-over.</span>`}
          ${unsure.map((u) => `<span class="mf-found-item">${esc(u.field)}: ${esc(u.note)}</span>`).join("")}</span></div>` : ""}

      <div class="mf-photo-row">
        <label class="mf-add-photo ${draft.image ? "has-photo" : ""}" id="photo-box">
          ${draft.image ? `<img src="${esc(draft.image)}" alt="">` : ""}
          <span class="mf-tile tile-solid">${icon("camera")}</span>
          <span class="mf-add-photo-title">${draft.image ? "Change photo" : "Add a photo of the dish"}</span>
          <span class="mf-small">Shows on your recipe card</span>
          <input type="file" accept="image/*" id="dish" hidden></label>
        ${mode === "review" && state.mfOriginal ? `<figure class="mf-original"><img src="${state.mfOriginal}" alt="The photo you imported"><figcaption>Original</figcaption></figure>` : ""}
      </div>

      <label class="mf-field"><span class="mf-label">Title</span><input class="mf-input" id="title" value="${esc(draft.title)}" placeholder="What's it called?" required></label>
      <label class="mf-field"><span class="mf-label">Description</span><input class="mf-input" id="description" value="${esc(draft.description)}" placeholder="Add a sentence about this dish (optional)"></label>
      <div class="mf-field-row">
        <label class="mf-field"><span class="mf-label">Prep</span><input class="mf-input" id="prep" value="${esc(draft.prepTime)}" placeholder="10 min"></label>
        <label class="mf-field"><span class="mf-label">Cook</span><input class="mf-input" id="cook" value="${esc(draft.cookTime)}" placeholder="20 min"></label>
        <label class="mf-field ${guessedServes ? "is-warn" : ""}"><span class="mf-label">Serves</span><input class="mf-input" id="serves" value="${esc(servingsOf(draft) || draft.yield || "")}" placeholder="4" inputmode="numeric">
          ${guessedServes ? `<span class="mf-warn-inline">${icon("alert")} Guessed</span>` : ""}</label>
      </div>
      <div class="mf-field"><span class="mf-label">Tags</span><div class="mf-chips" id="tags"></div></div>
      ${cats.length ? `<div class="mf-field"><span class="mf-label">${isLayout("cozy") ? "Collection" : "Shelf in My Kitchen"}</span><div class="mf-chips" id="shelves">
        ${cats.map((c) => `<button type="button" class="mf-chip ${category === c ? "is-on" : ""}" data-cat="${esc(c)}">${esc(c)}</button>`).join("")}</div></div>` : ""}

      <section class="mf-section">
        <div class="mf-section-head"><h2 class="mf-h2">Ingredients</h2><span class="mf-muted" id="ing-count"></span></div>
        <div id="igroups">${draft.ingredientGroups.map((g) => `<div class="mf-igroup" data-igroup>
          ${draft.ingredientGroups.length > 1 || g.name ? `<input class="mf-input mf-group-name" value="${esc(g.name)}" placeholder="Group, e.g. For the sauce" aria-label="Group name">` : ""}
          <div class="mf-ing-rows">${(g.items.length ? g.items : [""]).map(ingRow).join("")}</div></div>`).join("")}</div>
        <button class="mf-dashed" type="button" id="add-ing">${icon("plus", 16)} Add ingredient</button>
      </section>

      <section class="mf-section">
        <div class="mf-section-head"><h2 class="mf-h2">Steps</h2><span class="mf-muted" id="step-count"></span></div>
        <div id="sgroups">${draft.stepGroups.map((g) => `<div class="mf-sgroup" data-sgroup>
          ${draft.stepGroups.length > 1 || g.name ? `<input class="mf-input mf-group-name" value="${esc(g.name)}" placeholder="Group, e.g. For the sauce" aria-label="Group name">` : ""}
          <ol class="mf-step-edits">${(g.steps.length ? g.steps : [""]).map(stepRow).join("")}</ol></div>`).join("")}</div>
        <button class="mf-dashed" type="button" id="add-step">${icon("plus", 16)} Add step</button>
      </section>

      <label class="mf-field"><span class="mf-label">Cook's note</span><textarea class="mf-input" id="note" rows="2" placeholder="Add a tip, a swap or the story behind it">${esc(draft.note)}</textarea></label>
      <label class="mf-toggle-row mf-card-box"><span><b>Share with the community</b><span class="mf-small">Off: only you can see it in My Kitchen.</span></span>
        <input type="checkbox" class="mf-switch" id="shared" ${draft.shared ? "checked" : ""}></label>
      ${mode === "edit" ? `<button class="mf-link mf-danger mf-center" type="button" id="delete">Delete recipe</button>` : ""}

      <div class="mf-sticky">
        <button class="mf-btn mf-btn-outline" type="button" id="preview">${icon("eye")} Preview</button>
        <button class="mf-btn mf-btn-primary" type="button" id="save">Save recipe</button>
      </div>
    </section>`;

  const $ = (id) => document.getElementById(id);
  // The form owns its listeners, so they go away with it and never stack up on #app.
  const form = app.querySelector(".mf-form");
  const counts = () => {
    $("ing-count").textContent = `${form.querySelectorAll(".mf-name-in").length} ${mode === "review" ? "found" : ""}`.trim();
    $("step-count").textContent = `${form.querySelectorAll(".mf-step-in").length} ${mode === "review" ? "found" : ""}`.trim();
  };
  const drawTags = () => {
    $("tags").innerHTML = `${tags.map((t, i) => `<span class="mf-chip mf-chip-tag">${esc(t)}<button type="button" data-untag="${i}" aria-label="Remove ${esc(t)}">${icon("x", 12)}</button></span>`).join("")}
      <button type="button" class="mf-chip mf-chip-add" id="add-tag">${icon("plus", 12)} Tag</button>`;
  };
  drawTags();
  counts();

  // Long steps grow their box as you type.
  const grow = (t) => {
    t.style.height = "auto";
    t.style.height = `${t.scrollHeight}px`;
  };
  form.querySelectorAll("textarea").forEach(grow);

  form.addEventListener("input", (e) => {
    const t = e.target;
    if (t.matches("textarea")) grow(t);
    if (t.matches(".mf-amt-in, .mf-name-in")) {
      const row = t.closest(".mf-ing-edit");
      const amount = row.querySelector(".mf-amt-in").value.trim();
      const name = row.querySelector(".mf-name-in").value.trim();
      row.classList.toggle("is-warn", !amount && Boolean(name) && !SKIP_WARN.test(name));
    }
    if (t.matches(".mf-step-in")) {
      const mins = stepMinutes(t.value);
      const pill = t.parentElement.querySelector(".mf-timer");
      pill.hidden = !mins;
      pill.querySelector("span").textContent = `Timer · ${fmtMinutes(mins)}`;
    }
    if (t.id === "serves") t.closest(".mf-field").classList.remove("is-warn");
  });
  form.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.matches("[data-remove]")) {
      const rows = b.closest(".mf-ing-rows");
      b.closest(".mf-ing-edit").remove();
      if (!rows.children.length) rows.insertAdjacentHTML("beforeend", ingRow());
      counts();
    }
    if (b.matches("[data-remove-step]")) {
      const list = b.closest(".mf-step-edits");
      b.closest(".mf-step-edit").remove();
      if (!list.children.length) list.insertAdjacentHTML("beforeend", stepRow());
      counts();
    }
    if (b.matches("[data-untag]")) {
      tags.splice(Number(b.dataset.untag), 1);
      drawTags();
    }
    if (b.id === "add-tag") {
      const t = await promptDialog("Add a tag", "e.g. Dinner, Italian, Family recipe");
      if (t && !tags.includes(t)) tags.push(t.slice(0, 30));
      drawTags();
    }
    if (b.matches("[data-cat]")) {
      category = category === b.dataset.cat ? null : b.dataset.cat;
      form.querySelectorAll("[data-cat]").forEach((x) => x.classList.toggle("is-on", x.dataset.cat === category));
    }
  });
  $("add-ing").addEventListener("click", () => {
    const rows = [...form.querySelectorAll(".mf-ing-rows")].at(-1);
    rows.insertAdjacentHTML("beforeend", ingRow());
    rows.lastElementChild.querySelector(".mf-amt-in").focus();
    counts();
  });
  $("add-step").addEventListener("click", () => {
    const list = [...form.querySelectorAll(".mf-step-edits")].at(-1);
    list.insertAdjacentHTML("beforeend", stepRow());
    list.lastElementChild.querySelector("textarea").focus();
    counts();
  });
  $("dish").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      // Kept small (900px, 80% quality) because photos are stored inside recipes.json.
      draft.image = await downscaleImage(file, 900, 0.8);
      const box = $("photo-box");
      box.classList.add("has-photo");
      box.querySelector("img")?.remove();
      box.insertAdjacentHTML("afterbegin", `<img src="${draft.image}" alt="">`);
      box.querySelector(".mf-add-photo-title").textContent = "Change photo";
    } catch (err) {
      toast(err.message);
    }
  });

  const collect = () => {
    const prep = $("prep").value.trim();
    const cook = $("cook").value.trim();
    const total = toMinutes(prep) + toMinutes(cook);
    const serves = $("serves").value.trim();
    const { uncertain: _u, ...rest } = draft;
    return {
      ...rest,
      title: $("title").value.trim(),
      description: $("description").value.trim(),
      prepTime: prep,
      cookTime: cook,
      totalTime: total ? fmtMinutes(total) : draft.totalTime ?? "",
      yield: /^\d+$/.test(serves) ? `${serves} servings` : serves,
      tags,
      category,
      note: $("note").value.trim(),
      shared: $("shared").checked,
      ingredientGroups: [...form.querySelectorAll("[data-igroup]")]
        .map((g) => ({
          name: g.querySelector(".mf-group-name")?.value.trim() ?? "",
          items: [...g.querySelectorAll(".mf-ing-edit")].map((row) => `${row.querySelector(".mf-amt-in").value.trim()} ${row.querySelector(".mf-name-in").value.trim()}`.trim()).filter(Boolean),
        }))
        .filter((g) => g.items.length),
      stepGroups: [...form.querySelectorAll("[data-sgroup]")]
        .map((g) => ({ name: g.querySelector(".mf-group-name")?.value.trim() ?? "", steps: [...g.querySelectorAll(".mf-step-in")].map((t) => t.value.trim()).filter(Boolean) }))
        .filter((g) => g.steps.length),
    };
  };

  const save = async (asDraft = false) => {
    const data = collect();
    if (!data.title) {
      $("title").focus();
      return toast("Give it a title first");
    }
    data.draft = asDraft;
    data.ingredientGroups = data.ingredientGroups.length ? data.ingredientGroups : [{ name: "", items: [] }];
    data.stepGroups = data.stepGroups.length ? data.stepGroups : [{ name: "", steps: [] }];
    const saved = mode === "edit" ? await api(`/api/recipes/${draft.id}`, { method: "PATCH", body: data }) : await api("/api/recipes", { method: "POST", body: data });
    savePreview(null);
    state.mfOriginal = null;
    state.mfLoaded = false;
    toast(asDraft ? "Saved as a draft in My Kitchen" : mode === "edit" ? "Changes saved" : "Recipe saved");
    navigate(asDraft ? "/kitchen" : `/recipe/${saved.id}`, { replace: true });
  };

  $("save").addEventListener("click", () => save(false));
  $("save-draft").addEventListener("click", () => save(true));
  $("preview").addEventListener("click", () => {
    const data = collect();
    const scrollY = window.scrollY;
    // The preview takes the screen; the form waits, listeners and all, until you come back.
    form.remove();
    const back = () => {
      app.replaceChildren(form);
      window.scrollTo(0, scrollY);
    };
    renderRecipePage({ ...data, id: draft.id || "preview", title: data.title || "Untitled recipe" }, {
      preview: {
        back,
        save: () => {
          back();
          save(false);
        },
      },
    });
  });
  $("delete")?.addEventListener("click", async () => {
    if (!(await confirmDialog(`Delete “${draft.title}”?`, "This removes it from My Kitchen. It can't be undone."))) return;
    await api(`/api/recipes/${draft.id}`, { method: "DELETE" });
    state.mfLoaded = false;
    toast("Recipe deleted");
    navigate("/kitchen", { replace: true });
  });
}

// ---------------------------------------------------------------------------
// After cook mode: log that you made it.

export async function renderCooked(recipe) {
  await loadSocial();
  const own = isMine(recipe);
  let rating = recipe.rating ?? null;
  const n = timesCooked(recipe);
  app.innerHTML = `
    <section class="mf-screen mf-focus mf-done">
      ${topbar("", { back: `/recipe/${recipe.id}`, action: `<a class="mf-link" href="/recipe/${esc(recipe.id)}" data-link>Skip</a>` })}
      <div class="mf-done-body">
        <span class="mf-big-check">${icon("check", 40)}</span>
        <h1 class="mf-title">Nice work!</h1>
        <p class="mf-sub">How did ${esc(recipe.title)} turn out?</p>
        ${own ? starInput(rating, "How it turned out") : ""}
        <button class="mf-btn mf-btn-primary mf-btn-block" type="button" id="log">Log that I made it</button>
        <p class="mf-small">${n ? `You've made this ${plural(n, "time")}.` : "First time making this one."}</p>
      </div>
    </section>`;
  if (own) wireStars(app.querySelector(".star-input"), (v) => (rating = v));
  document.getElementById("log").addEventListener("click", async (e) => {
    e.target.disabled = true;
    if (own) {
      await api(`/api/recipes/${recipe.id}`, { method: "PATCH", body: { rating, cooked: [...(recipe.cooked || []), new Date().toISOString()] } });
      state.mfLoaded = false;
    } else await socialChange({ cook: { id: recipe.id } });
    toast("Logged in My Kitchen");
    navigate(`/recipe/${recipe.id}`, { replace: true });
  });
}

export { getRecipe };
