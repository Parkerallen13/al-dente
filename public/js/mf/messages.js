// Direct messages with friends: the inbox, and one conversation. The friends are
// samples, so their side is a few messages from samples.js; what you send is saved in
// data/social.json (see lib/social.js). Only the editor sees messages.
import { app, state, esc, toast, navigate, downscaleImage } from "../core.js";
import { loadSocial, socialChange, person, avatar, icon, topbar, friendIds, sheet, thread, threads } from "./ui.js";

const when = (iso) => {
  const mins = Math.round((Date.now() - new Date(iso)) / 60000);
  return mins < 1 ? "now" : mins < 60 ? `${mins}m` : mins < 1440 ? `${Math.round(mins / 60)}h` : `${Math.round(mins / 1440)}d`;
};

export async function renderMessages() {
  await loadSocial();
  const list = threads();
  app.innerHTML = `
    <section class="mf-screen mf-focus dm-inbox">
      ${topbar("Messages", { back: "/", action: `<button class="mf-link" type="button" id="new-dm">New</button>` })}
      ${list.length ? `<div class="mf-card-box mf-list-box">${list
        .map(({ id, last, unread }) => {
          const p = person(id);
          return `<a class="mf-list-row dm-row ${unread ? "is-unread" : ""}" href="/messages/${esc(id)}" data-link>${avatar(p, 44)}
            <span class="mf-grow"><span class="mf-h4">${esc(p.full ?? p.name)}</span><span class="mf-small dm-preview">${last.from === "you" ? "You: " : ""}${last.text ? esc(last.text) : "Photo"}</span></span>
            <span class="mf-small">${when(last.at)}</span></a>`;
        })
        .join("")}</div>` : `<p class="mf-empty">No messages yet. Say hi to a friend.</p>`}
    </section>`;
  // A new message: pick a friend.
  document.getElementById("new-dm").addEventListener("click", () => {
    const friends = friendIds();
    const overlay = sheet("New message", friends.length
      ? `<div class="mf-card-box mf-list-box">${friends.map((id) => `<a class="mf-list-row" href="/messages/${esc(id)}" data-link>${avatar(person(id), 36)}<span class="mf-grow mf-h4">${esc(person(id).full ?? person(id).name)}</span>${icon("chev")}</a>`).join("")}</div>`
      : `<p class="mf-empty">Add friends from your profile first.</p>`);
    overlay.addEventListener("click", (e) => e.target.closest("a[data-link]") && overlay.remove());
  });
}

export async function renderThread(id) {
  await loadSocial();
  const p = person(id);
  if (!p || p.name === "Neighbor") return navigate("/messages", { replace: true });
  const draw = () => {
    const list = thread(id);
    document.getElementById("dm-list").innerHTML =
      list.map((m) => `<div class="dm-msg ${m.from === "you" ? "is-you" : ""}">
          ${m.photo ? `<img class="dm-photo" src="${esc(m.photo)}" alt="${m.from === "you" ? "Your photo" : `${esc(p.name)}'s photo`}">` : ""}
          ${m.text ? `<p>${esc(m.text)}</p>` : ""}<span class="dm-time">${when(m.at)}</span></div>`).join("") ||
      `<p class="mf-empty">Say hi to ${esc(p.name.split(" ")[0])}.</p>`;
    window.scrollTo(0, document.body.scrollHeight);
  };
  app.innerHTML = `
    <section class="mf-screen mf-focus dm-thread">
      ${topbar(p.full ?? p.name, { back: "/messages" })}
      <div class="dm-list" id="dm-list"></div>
      <form class="dm-composer" id="dm-form">
        <label class="mf-round dm-attach" aria-label="Add a photo">${icon("camera", 20)}<input type="file" accept="image/*" id="dm-file" hidden></label>
        <input class="mf-input" name="text" placeholder="Message ${esc(p.name.split(" ")[0])}" aria-label="Message" maxlength="1000" autocomplete="off">
        <button class="mf-btn mf-btn-primary mf-btn-sm" type="submit">Send</button>
        <span class="dm-preview-photo" id="dm-preview" hidden><img alt="Your photo"><button class="mf-link" type="button" id="dm-remove">Remove</button></span>
      </form>
    </section>`;
  draw();
  socialChange({ readThread: { id } }).catch(() => {});

  let photo = null;
  const preview = document.getElementById("dm-preview");
  document.getElementById("dm-file").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      photo = await downscaleImage(file, 1000, 0.8);
      preview.querySelector("img").src = photo;
      preview.hidden = false;
    } catch (err) {
      toast(err.message);
    }
  });
  document.getElementById("dm-remove").addEventListener("click", () => {
    photo = null;
    preview.hidden = true;
  });
  const form = document.getElementById("dm-form");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = form.elements.text.value.trim();
    if (!text && !photo) return;
    try {
      await socialChange({ message: { id, text, photo } });
      form.elements.text.value = "";
      photo = null;
      preview.hidden = true;
      draw();
    } catch (err) {
      toast(err.message);
    }
  });
}
