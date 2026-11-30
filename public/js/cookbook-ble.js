// The Cookbook tab's panel for the real CookBook over Bluetooth: connect, type the
// 4-digit code once, then send, update or remove recipes and see what's on it.
import { state, esc, plural, toast, thumbHtml, alsoOnLeave } from "./core.js";
import { ble, onBleChange, bleUnsupported, connectCookbook, unlockCookbook, disconnectCookbook, refreshCookbook, sendRecipe, removeRecipe, deleteFile, recipeStatus, otherFiles, prettyFile, recipeText, pageCount } from "./ble.js";

const CHIPS = {
  on: ["On CookBook", "ble-chip-ok"],
  changed: ["Changed since sent", "ble-chip-warn"],
  off: ["Not on CookBook", ""],
};

let query = "";
let message = ["", ""]; // [text, "good" | "bad" | ""]

function panelHtml(compact) {
  const unsupported = bleUnsupported();
  const head = (chip, kind) => `<div class="row"><span class="device-thumb" aria-hidden="true"></span>
      <span class="row-text grow"><span class="row-title">Your CookBook</span><span class="row-sub">Bluetooth${ble.name ? ` · ${esc(ble.name)}` : ""}</span></span>
      <span class="ble-chip ${kind}">${chip}</span></div>`;
  const note = (ble.error || message[0]) ? `<p class="ble-msg ${ble.error ? "bad" : message[1]}" role="status">${esc(ble.error || message[0])}</p>` : "";

  if (unsupported) return `${head("Unavailable", "ble-chip-warn")}<p class="ble-msg bad">${esc(unsupported)}</p>`;

  if (ble.status === "off" || ble.status === "connecting") {
    return `${head(ble.status === "connecting" ? "Connecting…" : "Not connected", "ble-chip-warn")}
      <p class="small muted">Turn on your CookBook and choose <b>Bluetooth</b> at the bottom of its list. It shows its name and a 4-digit code.</p>
      <button class="btn btn-primary self-start" type="button" id="ble-connect" ${ble.status === "connecting" ? "disabled" : ""}>Connect to CookBook</button>${note}`;
  }

  if (ble.status === "code") {
    return `${head("Enter the code", "ble-chip-warn")}
      <form class="stack-sm" id="ble-code">
        <label class="field"><span class="label">Type the 4-digit code shown on the CookBook's screen</span>
          <span class="row"><input class="input ble-code" name="code" inputmode="numeric" maxlength="4" autocomplete="off" pattern="\\d{4}" required><button class="btn btn-primary" type="submit">Unlock</button>
          <button class="btn" type="button" id="ble-disconnect">Cancel</button></span></label>
      </form>${note}`;
  }

  // Ready. The compact panel (on the Send screen) stops at the connection.
  if (compact) {
    return `${head("Connected", "ble-chip-ok")}<div class="row"><a class="u small grow" href="/cookbook" data-link>See everything on it</a><button class="btn btn-sm" type="button" id="ble-disconnect">Disconnect</button></div>${note}`;
  }
  const recipes = [...state.recipes].sort((a, b) => a.title.localeCompare(b.title));
  const shown = recipes.filter((r) => r.title.toLowerCase().includes(query));
  const others = otherFiles(state.recipes);
  const toSend = recipes.filter((r) => recipeStatus(r) !== "on");
  const onCount = recipes.length - toSend.length + others.length;
  return `${head("Connected", "ble-chip-ok")}
    <div class="row row-wrap">
      <span class="small strong grow">${plural(onCount, "recipe")} on it</span>
      <button class="btn btn-sm" type="button" id="ble-refresh">Refresh</button>
      ${toSend.length ? `<button class="btn btn-sm btn-primary" type="button" id="ble-send-all">Send ${toSend.length === recipes.length ? "all" : `${toSend.length} new or changed`}</button>` : ""}
      <button class="btn btn-sm" type="button" id="ble-disconnect">Disconnect</button>
    </div>${note}
    ${recipes.length > 8 ? `<input class="input search" type="search" id="ble-search" placeholder="Search your recipes" aria-label="Search your recipes" value="${esc(query)}">` : ""}
    ${recipes.length || others.length ? `<div class="list ble-list">
      ${shown.map((r) => {
        const status = recipeStatus(r);
        const [label, kind] = CHIPS[status];
        const pages = pageCount(recipeText(r));
        return `<div class="list-row">${thumbHtml(r, "sm")}
          <span class="row-text grow"><span class="row-title">${esc(r.title)}</span><span class="row-sub"><span class="ble-chip ${kind}">${label}</span> · ${plural(pages, "page")}</span></span>
          <span class="row ble-acts">
            ${status !== "on" ? `<button class="btn btn-sm btn-primary" type="button" data-send="${esc(r.id)}">${status === "changed" ? "Update" : "Send"}</button>` : ""}
            ${status !== "off" ? `<button class="btn btn-sm" type="button" data-remove="${esc(r.id)}">Remove</button>` : ""}
          </span></div>`;
      }).join("")}
      ${others.map((f) => `<div class="list-row"><span class="row-text grow"><span class="row-title">${esc(prettyFile(f))}</span><span class="row-sub"><span class="ble-chip">Only on CookBook</span></span></span>
          <button class="btn btn-sm" type="button" data-remove-file="${esc(f)}">Remove</button></div>`).join("")}
    </div>` : `<p class="muted">Your library is empty. Add a recipe, then send it here.</p>`}`;
}

// Renders the panel into `box` and keeps it up to date until the screen is left.
export function mountBlePanel(box, { compact = false } = {}) {
  const draw = () => {
    const focused = document.activeElement?.id;
    box.innerHTML = panelHtml(compact);
    if (focused === "ble-search") {
      const input = document.getElementById("ble-search");
      input?.focus();
      input?.setSelectionRange(input.value.length, input.value.length);
    }
    box.querySelector(".ble-code")?.focus();
  };
  const say = (text, kind = "") => {
    message = [text, kind];
    draw();
  };
  // Runs one CookBook action, disabling its button meanwhile and showing what went wrong.
  const run = async (button, label, fn) => {
    button.disabled = true;
    if (label) button.textContent = label;
    try {
      await fn();
    } catch (err) {
      say(err.message || String(err), "bad");
    }
    draw();
  };

  box.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const recipe = (id) => state.recipes.find((r) => r.id === id);
    if (b.id === "ble-connect") {
      message = ["", ""];
      connectCookbook();
    } else if (b.id === "ble-disconnect") disconnectCookbook();
    else if (b.id === "ble-refresh") run(b, "Loading…", async () => { await refreshCookbook(); say(""); });
    else if (b.id === "ble-send-all") {
      run(b, "Sending…", async () => {
        const todo = state.recipes.filter((r) => recipeStatus(r) !== "on");
        for (const [i, r] of todo.entries()) {
          b.textContent = `Sending ${i + 1} of ${todo.length}…`;
          await sendRecipe(r);
        }
        say(`Sent ${plural(todo.length, "recipe")}.`, "good");
      });
    } else if (b.dataset.send) {
      run(b, "Sending…", async () => {
        await sendRecipe(recipe(b.dataset.send));
        say("");
        toast("Sent to your CookBook");
      });
    } else if (b.dataset.remove || b.dataset.removeFile) {
      // Asks once more on the same button, as on the old CookBook page.
      if (b.dataset.armed !== "1") {
        b.dataset.armed = "1";
        b.textContent = "Really remove?";
        b.classList.add("btn-danger");
        setTimeout(() => {
          if (!b.isConnected) return;
          b.dataset.armed = "";
          b.textContent = "Remove";
          b.classList.remove("btn-danger");
        }, 4000);
        return;
      }
      run(b, "Removing…", async () => {
        if (b.dataset.removeFile) await deleteFile(b.dataset.removeFile);
        else await removeRecipe(recipe(b.dataset.remove));
        say("Removed from your CookBook.", "good");
      });
    }
  });
  box.addEventListener("submit", async (e) => {
    if (e.target.id !== "ble-code") return;
    e.preventDefault();
    const code = e.target.elements.code.value.trim();
    if (!/^\d{4}$/.test(code)) return say("The code is 4 digits.", "bad");
    try {
      if (!(await unlockCookbook(code))) say("That code isn't right. Check the CookBook's screen.", "bad");
      else say("");
    } catch (err) {
      say(err.message, "bad");
    }
  });
  box.addEventListener("input", (e) => {
    if (e.target.id !== "ble-search") return;
    query = e.target.value.trim().toLowerCase();
    draw();
  });

  draw();
  alsoOnLeave(onBleChange(draw));
}
