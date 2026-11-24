// The burger menu in the header: Light, Dark or Match device (and the layouts, if
// there's ever more than one).
// Both choices are saved (visitors keep theirs in this browser). A new layout also
// redraws the screen, because Midfi's screens and Classic's differ at the same address.
import { state, saveProfile, navigate, esc, toast, LAYOUTS } from "./core.js";

const THEMES = [["system", "Match device"], ["light", "Light"], ["dark", "Dark"]];

export function wireLayoutMenu() {
  const menu = document.getElementById("layout-menu");
  let opener = null;

  const draw = () => {
    const current = document.documentElement.dataset.layout;
    const theme = state.profile?.theme || "system";
    menu.innerHTML = `<p class="label">Appearance</p>
      <div class="seg" role="group" aria-label="Appearance">
        ${THEMES.map(([id, name]) => `<button type="button" data-theme-pick="${id}" class="${id === theme ? "is-active" : ""}" aria-pressed="${id === theme}">${name}</button>`).join("")}
      </div>
      ${LAYOUTS.length > 1 ? `<p class="label">Layout</p>
      ${LAYOUTS.map((l) => `<button class="layout-pick ${l.id === current ? "is-active" : ""}" type="button" data-layout-pick="${l.id}" aria-pressed="${l.id === current}">
        <span class="layout-sample layout-sample-${l.id}" aria-hidden="true">Aa</span>
        <span class="row-text grow"><span class="row-title">${esc(l.name)}</span><span class="small muted">${esc(l.about)}</span></span>
      </button>`).join("")}` : ""}`;
  };

  // The menu opens from the button: below one near the top of the screen, above one
  // near the bottom, lined up with its left edge and kept inside the window.
  const place = () => {
    const r = opener.getBoundingClientRect();
    const gap = 8;
    const below = r.top < innerHeight / 2;
    menu.style.top = below ? `${r.bottom + gap}px` : "auto";
    menu.style.bottom = below ? "auto" : `${innerHeight - r.top + gap}px`;
    menu.style.left = `${Math.max(12, Math.min(r.left, innerWidth - menu.offsetWidth - 12))}px`;
  };

  const setOpen = (button) => {
    opener?.setAttribute("aria-expanded", "false");
    opener?.classList.remove("is-open");
    opener = button;
    menu.hidden = !button;
    if (!button) return;
    draw();
    place();
    button.setAttribute("aria-expanded", "true");
    button.classList.add("is-open");
  };

  document.addEventListener("click", async (e) => {
    if (e.target.closest("[data-theme-toggle]")) {
      const dark = document.documentElement.dataset.theme === "dark" || (!document.documentElement.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
      await saveProfile({ theme: dark ? "light" : "dark" });
      toast(dark ? "Light mode" : "Dark mode");
      return;
    }
    const button = e.target.closest("[data-layout-menu]");
    if (button) return setOpen(button === opener ? null : button);
    // Light or dark changes only colors, so the menu stays open to show it.
    const theme = e.target.closest("[data-theme-pick]")?.dataset.themePick;
    if (theme && menu.contains(e.target)) {
      await saveProfile({ theme });
      draw();
      return;
    }
    const id = e.target.closest("[data-layout-pick]")?.dataset.layoutPick;
    if (id && menu.contains(e.target)) {
      setOpen(null);
      if (id === document.documentElement.dataset.layout) return;
      await saveProfile({ layout: id });
      navigate(location.pathname + location.search, { replace: true });
      toast(`Layout: ${LAYOUTS.find((l) => l.id === id).name}`);
      return;
    }
    if (opener && !menu.contains(e.target)) setOpen(null);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !opener) return;
    const button = opener;
    setOpen(null);
    button.focus();
  });
  addEventListener("resize", () => opener && place());
  // A new screen replaces Midfi's header, and with it the button the menu hangs from.
  addEventListener("popstate", () => setOpen(null));
}
