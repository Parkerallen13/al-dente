// Cookbook tab: the real al Dente CookBook (the e-ink board running
// Cookbook_bluetooth.ino) over Bluetooth, sending a recipe to it with a preview of its
// pages, and Book view, which reads any recipe as pages with no device needed.
import { app, state, refreshLibrary, navigate, esc, toast, plural, openSheet, thumbHtml, alsoOnLeave } from "./core.js";
import { scaleIngredient, sourceName, amountsFor, stepHtml } from "./recipe.js";
import { mountBlePanel } from "./cookbook-ble.js";
import { ble, onBleChange, sendRecipe, recipeStatus, recipeText, devicePages, fileFor, prettyFile } from "./ble.js";

const bookCallout = () => `<div class="callout">
  <span class="row-title">Read without the CookBook</span>
  <span class="row-sub">Book view shows any recipe as book pages right in the app.</span>
  <a class="btn btn-sm self-start" href="/cookbook/book" data-link>Open book view</a></div>`;

// ---------------------------------------------------------------------------
// The Cookbook tab

export async function renderCookbook() {
  await refreshLibrary();
  app.innerHTML = `
    <section class="screen">
      <header class="topbar"><h1 class="page-title grow">Cookbook</h1></header>
      <div class="pad narrow">
        <p class="muted">The al Dente CookBook is an e-ink screen for your kitchen. Connect it over Bluetooth, send recipes to it, and cook from it without touching your phone.</p>
        <div class="box-card ble-panel" id="ble-panel"></div>
        ${bookCallout()}
      </div>
    </section>`;
  mountBlePanel(document.getElementById("ble-panel"));
}

// ---------------------------------------------------------------------------
// Send one recipe: connect if needed, check its pages, then send it.

// One page as the CookBook draws it: a black title bar with the page number,
// 36-character lines, and the button hints along the bottom.
// Titles are shortened as the sketch's drawHeader() does: text size 3 is 18 px a character,
// next to the page number at 12 px a character, with ".." where it's cut.
function headTitle(title, right) {
  const max = Math.floor((480 - 2 * 24 - right.length * 12 - 12) / 18);
  return title.length <= max ? title : `${title.slice(0, max - 2)}..`;
}
const einkPage = (title, lines, page, pages) => `<div class="eink-page"><div class="eink-screen" role="img" aria-label="Page ${page + 1} of ${pages} on the CookBook">
    <div class="eink-page-head"><span>${esc(headTitle(title, `${page + 1}/${pages}`))}</span><span>${page + 1}/${pages}</span></div>
    <pre class="eink-page-body">${esc(lines.join("\n"))}</pre>
    <div class="eink-page-foot">1:Prev   2:Next   3:Back</div>
  </div></div>`;

const SEND_LABEL = { off: "Send to CookBook", changed: "Update on CookBook", on: "Already on your CookBook" };

export async function renderSend() {
  await refreshLibrary();
  const id = new URLSearchParams(location.search).get("recipe");
  const recipe = state.recipes.find((r) => r.id === id);
  if (!recipe) return navigate("/cookbook", { replace: true });
  const pages = devicePages(recipeText(recipe));
  let page = 0;
  let sending = false;

  app.innerHTML = `
    <section class="screen">
      <header class="topbar"><a class="link" href="/recipe/${esc(recipe.id)}" data-link data-back>‹ Back</a><div class="topbar-title">Send to CookBook</div></header>
      <div class="pad narrow">
        <div class="row">${thumbHtml(recipe, "sm")}<span class="row-text grow"><span class="row-title">${esc(recipe.title)}</span><span class="row-sub">${plural(pages.length, "page")} on the CookBook</span></span></div>
        <div class="box-card ble-panel" id="ble-panel"></div>
        <h2 class="h3">How it looks on the CookBook</h2>
        <div class="eink-wrap" id="eink-wrap"></div>
        <div class="row">
          <button class="btn grow" type="button" id="page-prev">‹ Previous page</button>
          <button class="btn grow" type="button" id="page-next">Next page ›</button>
        </div>
      </div>
      <div class="actionbar"><button class="btn btn-primary" type="button" id="send"></button></div>
    </section>`;

  const draw = () => {
    if (!document.getElementById("eink-wrap")) return;
    const title = prettyFile(fileFor(recipe));
    document.getElementById("eink-wrap").innerHTML = einkPage(title, pages[page], page, pages.length);
    document.getElementById("page-prev").disabled = page === 0;
    document.getElementById("page-next").disabled = page === pages.length - 1;
    const button = document.getElementById("send");
    const status = ble.status === "ready" ? recipeStatus(recipe) : "off";
    button.textContent = sending ? "Sending…" : ble.status === "ready" ? SEND_LABEL[status] : "Connect your CookBook to send";
    button.disabled = sending || ble.status !== "ready" || status === "on";
  };
  document.getElementById("page-prev").addEventListener("click", () => { page = Math.max(0, page - 1); draw(); });
  document.getElementById("page-next").addEventListener("click", () => { page = Math.min(pages.length - 1, page + 1); draw(); });
  document.getElementById("send").addEventListener("click", async () => {
    sending = true;
    draw();
    try {
      await sendRecipe(recipe);
      toast("Sent to your CookBook");
    } catch (err) {
      toast(`Not sent: ${err.message}`, 5000);
    }
    sending = false;
    draw();
  });
  draw();
  mountBlePanel(document.getElementById("ble-panel"), { compact: true });
  alsoOnLeave(onBleChange(draw));
}

// ---------------------------------------------------------------------------
// Book view: one page at a time on phones, a two-page spread on wider screens.

function bookPages(recipe) {
  const short = recipe.title.length > 28 ? `${recipe.title.slice(0, 27)}…` : recipe.title;
  const items = recipe.ingredientGroups.flatMap((g) => [...(g.name ? [`<li class="page-sub">${esc(g.name)}</li>`] : []), ...g.items.map((i) => `<li>${scaleIngredient(i, 1)}</li>`)]);
  const amounts = amountsFor(recipe);
  const measured = new Set();
  const steps = recipe.stepGroups.flatMap((g) => g.steps).map((s) => stepHtml(s, amounts, 1, esc, measured));
  const meta = [recipe.yield, recipe.totalTime, sourceName(recipe) && `From ${sourceName(recipe)}`].filter(Boolean).join(" · ");
  const pages = [`<div class="page-head"><span>Al Dente cookbook</span><span>${esc(recipe.category || "")}</span></div>
    <h2 class="h1">${esc(recipe.title)}</h2>${meta ? `<p class="small muted">${esc(meta)}</p>` : ""}
    <h3 class="page-sub">Ingredients</h3><ul class="page-list">${items.slice(0, 14).join("")}</ul>`];
  for (let i = 14; i < items.length; i += 20) {
    pages.push(`<div class="page-head"><span>${esc(short)}</span><span>Ingredients</span></div><ul class="page-list">${items.slice(i, i + 20).join("")}</ul>`);
  }
  for (let i = 0; i < steps.length; i += 6) {
    pages.push(`<div class="page-head"><span>${esc(short)}</span><span>Steps</span></div>
      <ol class="page-steps">${steps.slice(i, i + 6).map((s, j) => `<li><b>${i + j + 1}.</b> ${s}</li>`).join("")}</ol>`);
  }
  if (recipe.notes?.length) {
    pages.push(`<div class="page-head"><span>${esc(short)}</span><span>Notes</span></div><ul class="page-list">${recipe.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>`);
  }
  return pages;
}

export async function renderBook() {
  await refreshLibrary();
  const id = new URLSearchParams(location.search).get("recipe");
  let index = Math.max(0, state.recipes.findIndex((r) => r.id === id));
  if (!state.recipes.length) {
    app.innerHTML = `<section class="screen">
      <header class="topbar"><a class="link" href="/cookbook" data-link>‹ Cookbook</a><div class="topbar-title">Book view</div></header>
      <div class="center-stack"><div class="big-emoji" aria-hidden="true">📖</div><p class="muted">Add a recipe to read it here.</p><a class="btn btn-primary" href="/add" data-link>+ Add recipe</a></div></section>`;
    return;
  }
  const wide = matchMedia("(min-width: 768px)");
  let pages = bookPages(state.recipes[index]);
  let page = 0;

  app.innerHTML = `
    <section class="screen">
      <header class="topbar"><a class="link" href="/cookbook" data-link>‹ Cookbook</a><div class="topbar-title">Book view</div><button class="link" type="button" id="contents">Contents</button></header>
      <div class="pad detail">
        <p class="small muted">No device? Read your recipes here, one page at a time.</p>
        <div class="book" id="book"></div>
        <div class="row">
          <button class="btn grow" type="button" id="book-prev">‹ Previous page</button>
          <button class="btn btn-primary grow" type="button" id="book-next">Next page ›</button>
        </div>
      </div>
    </section>`;

  const perView = () => (wide.matches ? 2 : 1);
  const draw = () => {
    page -= page % perView();
    document.getElementById("book").innerHTML = pages
      .slice(page, page + perView())
      .map((html, i) => `<article class="page">${html}<div class="page-foot">${page + i + 1} of ${pages.length}</div></article>`)
      .join("");
    const last = page + perView() >= pages.length;
    document.getElementById("book-prev").disabled = page === 0 && index === 0;
    document.getElementById("book-next").textContent = last ? (index < state.recipes.length - 1 ? "Next recipe ›" : "The end") : "Next page ›";
    document.getElementById("book-next").disabled = last && index === state.recipes.length - 1;
    history.replaceState(null, "", `/cookbook/book?recipe=${state.recipes[index].id}`);
  };
  const open = (i, atEnd = false) => {
    index = i;
    pages = bookPages(state.recipes[index]);
    page = atEnd ? pages.length - 1 : 0;
    draw();
  };
  const turn = (dir) => {
    const next = page + dir * perView();
    if (next >= pages.length) {
      if (index < state.recipes.length - 1) open(index + 1);
    } else if (next < 0) {
      if (index > 0) open(index - 1, true);
    } else {
      page = next;
      draw();
    }
  };

  document.getElementById("book-prev").addEventListener("click", () => turn(-1));
  document.getElementById("book-next").addEventListener("click", () => turn(1));
  document.getElementById("contents").addEventListener("click", () => {
    const sheet = openSheet("Contents", `<div class="list">${state.recipes.map((r, i) => `<button class="list-row" type="button" data-open="${i}">${thumbHtml(r, "sm")}
      <span class="row-text grow"><span class="row-title">${esc(r.title)}</span><span class="row-sub">${esc(r.category || "")}</span></span>${i === index ? `<span class="small strong">Reading</span>` : ""}</button>`).join("")}</div>`);
    sheet.addEventListener("click", (e) => {
      const i = e.target.closest("[data-open]")?.dataset.open;
      if (i === undefined) return;
      sheet.remove();
      open(Number(i));
    });
  });
  const onKey = (e) => {
    if (document.querySelector(".overlay, dialog[open]") || e.target.closest?.("input, textarea")) return;
    if (e.key === "ArrowRight") turn(1);
    if (e.key === "ArrowLeft") turn(-1);
  };
  document.addEventListener("keydown", onKey);
  wide.addEventListener("change", draw);
  draw();
  onLeave(() => {
    document.removeEventListener("keydown", onKey);
    wide.removeEventListener("change", draw);
  });
}
