// The Recipes tab: every recipe in one plain list, and the chosen one shown as a
// simple printed page, like a PDF. On wide screens the list stays on the left and the
// page fills the rest; on phones the list and the page are separate screens.
import { app, state, api, refreshLibrary, navigate, esc, toast, confirmDialog, dietaryFlags, alsoOnLeave } from "./core.js";
import { sourceName } from "./recipe.js";

const meta = (r) => [r.yield && `Serves ${String(r.yield).replace(/^serves\s*:?\s*/i, "")}`, r.totalTime || r.cookTime || r.prepTime].filter(Boolean).join(" · ");

function matches(r, q) {
  if (!q) return true;
  return [r.title, r.description, r.category, ...(r.tags || []), ...r.ingredientGroups.flatMap((g) => g.items)].join(" ").toLowerCase().includes(q);
}

function listHtml(recipes, selectedId) {
  const q = (state.search || "").trim().toLowerCase();
  const shown = recipes.filter((r) => matches(r, q));
  if (!shown.length) return `<p class="rx-empty">${recipes.length ? "No recipes match." : "No recipes yet."}</p>`;
  return shown
    .map((r) => `<a class="rx-item ${r.id === selectedId ? "is-on" : ""}" href="/recipe/${esc(r.id)}" data-link ${r.id === selectedId ? 'aria-current="page"' : ""}>
      <span class="rx-item-title">${esc(r.title)}</span>${meta(r) ? `<span class="rx-item-meta">${esc(meta(r))}</span>` : ""}</a>`)
    .join("");
}

// The recipe as a printed page.
function paperHtml(r) {
  const facts = [
    r.yield && ["Serves", String(r.yield).replace(/^serves\s*:?\s*/i, "")],
    r.prepTime && ["Prep", r.prepTime],
    r.cookTime && ["Cook", r.cookTime],
    r.totalTime && ["Total", r.totalTime],
  ].filter(Boolean);
  const from = sourceName(r);
  const flags = dietaryFlags(r);
  const ingredients = r.ingredientGroups.filter((g) => g.items.length);
  const steps = r.stepGroups.filter((g) => g.steps.length);
  let n = 0;
  return `<article class="rx-paper">
    <header class="rx-paper-head">
      <p class="rx-kicker">${esc(r.category || "al Dente")}</p>
      <h1 class="rx-title">${esc(r.title)}</h1>
      ${facts.length ? `<p class="rx-facts">${facts.map(([k, v]) => `<span><b>${k}</b> ${esc(v)}</span>`).join("")}</p>` : ""}
      ${r.description ? `<p class="rx-desc">${esc(r.description)}</p>` : ""}
      ${flags.length ? `<p class="rx-flag">May not fit your needs: ${esc(flags.map((f) => f.flag).join(", "))}</p>` : ""}
    </header>
    <div class="rx-cols">
      <section class="rx-ingredients">
        <h2 class="rx-h">Ingredients</h2>
        ${ingredients.length ? ingredients.map((g) => `${g.name ? `<h3 class="rx-sub">${esc(g.name)}</h3>` : ""}<ul>${g.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`).join("") : `<p class="rx-none">None listed.</p>`}
      </section>
      <section class="rx-method">
        <h2 class="rx-h">Method</h2>
        ${steps.length ? steps.map((g) => `${g.name ? `<h3 class="rx-sub">${esc(g.name)}</h3>` : ""}<ol start="${n + 1}">${g.steps.map((s) => (n++, `<li>${esc(s)}</li>`)).join("")}</ol>`).join("") : `<p class="rx-none">No steps yet.</p>`}
      </section>
    </div>
    ${r.notes?.length ? `<section class="rx-notes"><h2 class="rx-h">Notes</h2><ul>${r.notes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></section>` : ""}
    <footer class="rx-paper-foot"><span>${esc(from ? `From ${from}` : "al Dente")}</span><span>${esc(r.title)}</span></footer>
  </article>`;
}

function docHtml(r) {
  return `<div class="rx-tools">
      <a class="btn btn-sm rx-back" href="/library" data-link>‹ All recipes</a>
      <span class="grow"></span>
      <a class="btn btn-sm btn-primary" href="/recipe/${esc(r.id)}/cook" data-link>Start cooking</a>
      <a class="btn btn-sm" href="/cookbook/send?recipe=${esc(r.id)}" data-link data-edit>Send to CookBook</a>
      <a class="btn btn-sm" href="/recipe/${esc(r.id)}/edit" data-link data-edit>Edit</a>
      <button class="btn btn-sm" type="button" id="rx-print">Print</button>
      <button class="btn btn-sm btn-text danger" type="button" id="rx-delete" data-edit>Delete</button>
    </div>
    ${paperHtml(r)}`;
}

// `/library` (no recipe chosen) and `/recipe/:id` (your own recipe) both land here.
export async function renderRecipes(selectedId = null) {
  await refreshLibrary();
  const recipes = [...state.recipes].sort((a, b) => a.title.localeCompare(b.title));
  const recipe = selectedId ? recipes.find((r) => r.id === selectedId) : null;
  if (selectedId && !recipe) throw new Error("That recipe isn't in your library.");
  // On a wide screen with nothing chosen, open the first recipe so the page isn't empty.
  const wide = matchMedia("(min-width: 900px)").matches;
  const shown = recipe ?? (wide ? recipes[0] : null);

  app.innerHTML = `
    <section class="screen rx ${recipe ? "has-doc" : ""}">
      <header class="topbar rx-top">
        <h1 class="page-title grow">Recipes</h1>
        <a class="btn btn-sm btn-primary" href="/add" data-link data-edit>+ Add recipe</a>
      </header>
      <div class="rx-wrap">
        <aside class="rx-list" aria-label="All recipes">
          <input class="input search" id="rx-search" type="search" placeholder="Search ${recipes.length} recipe${recipes.length === 1 ? "" : "s"}" aria-label="Search recipes" value="${esc(state.search || "")}">
          <nav class="rx-items" id="rx-items">${listHtml(recipes, shown?.id)}</nav>
        </aside>
        <div class="rx-doc" id="rx-doc">${shown ? docHtml(shown) : `<div class="rx-blank"><p class="muted">${recipes.length ? "Choose a recipe to read it." : "Add your first recipe and it shows up here."}</p>${recipes.length ? "" : `<a class="btn btn-primary" href="/add" data-link data-edit>+ Add recipe</a>`}</div>`}</div>
      </div>
    </section>`;

  // Your recipe pages keep the tab bar, like the list they belong to.
  document.body.classList.remove("is-focus");
  document.getElementById("rx-search").addEventListener("input", (e) => {
    state.search = e.target.value;
    document.getElementById("rx-items").innerHTML = listHtml(recipes, shown?.id);
  });
  document.getElementById("rx-print")?.addEventListener("click", () => print());
  document.getElementById("rx-delete")?.addEventListener("click", async () => {
    if (!(await confirmDialog(`Delete “${shown.title}”?`, "This can't be undone."))) return;
    await api(`/api/recipes/${shown.id}`, { method: "DELETE" });
    toast("Recipe deleted");
    navigate("/library", { replace: true });
  });
  // Crossing the wide-screen breakpoint switches between one and two columns.
  const mq = matchMedia("(min-width: 900px)");
  const onResize = () => !recipe && renderRecipes();
  mq.addEventListener("change", onResize);
  alsoOnLeave(() => mq.removeEventListener("change", onResize));
}
