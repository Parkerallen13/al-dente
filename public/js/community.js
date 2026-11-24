// Community: the feed, a post with comments, writing a post, and finding communities.
import {
  app, state, api, refreshLibrary, loadCommunities, communityNames, saveProfile, navigate, esc, toast, plural, ago,
  openSheet, confirmDialog, thumbHtml, avatar, stars, dietaryFlags, dietaryBanner, isLayout, downscaleImage,
} from "./core.js";
import { timePills, recipeBodyHtml, wireRecipeBody } from "./recipe.js";

const joined = () => state.profile.joined;

// People have no accounts, so a name is their address. Yours goes to the Profile tab.
const authorHref = (author) => (author.you ? "/profile" : `/community/person/${encodeURIComponent(author.name)}`);

export async function renderFeed() {
  const [{ communities, posts }] = await Promise.all([api("/api/community"), refreshLibrary()]);
  state.communities = communities;
  const names = communityNames();
  const chosen = new URLSearchParams(location.search).get("c");
  if (chosen) state.community = chosen;
  if (state.community !== "all" && !joined().includes(state.community)) state.community = "all";
  const mine = communities.filter((c) => joined().includes(c.id));

  app.innerHTML = `
    <section class="screen community">
      <header class="topbar">
        <h1 class="page-title grow">Community</h1>
        <a class="btn btn-sm btn-primary wide-only" href="/community/new" data-link data-edit>+ New post</a>
      </header>
      <div class="chips chips-top narrow" role="group" aria-label="Communities">
        ${[{ id: "all", name: "All" }, ...mine].map((c) => `<button class="chip ${c.id === state.community ? "is-active" : ""}" type="button" data-community="${esc(c.id)}" aria-pressed="${c.id === state.community}">${esc(c.name)}</button>`).join("")}
        <a class="chip chip-dashed" href="/community/find" data-link data-edit>+ Find communities</a>
      </div>
      <div class="pad pad-fab narrow">
        <p class="small muted feed-note">${state.editor ? "Posts are kept on this computer for now. The ones marked Sample are examples." : "The posts marked Sample are examples."}</p>
        <div class="posts" id="posts"></div>
      </div>
      <a class="fab narrow-only" href="/community/new" data-link aria-label="New post" data-edit>+</a>
    </section>`;

  const draw = () => {
    const shown = posts.filter((p) => (state.community === "all" ? joined().includes(p.community) || p.author.you : p.community === state.community));
    document.getElementById("posts").innerHTML =
      shown.map((p) => postHtml(p, names)).join("") ||
      (mine.length
        ? `<div class="center-stack"><p class="muted">No posts here yet.<span data-edit> Be the first.</span></p><a class="btn btn-primary" href="/community/new" data-link data-edit>+ New post</a></div>`
        : `<div class="center-stack"><p class="muted">${state.editor ? "Join a community to see what people are cooking." : "No posts yet."}</p><a class="btn btn-primary" href="/community/find" data-link data-edit>Find communities</a></div>`);
  };
  draw();

  app.querySelectorAll("[data-community]").forEach((chip) =>
    chip.addEventListener("click", () => {
      state.community = chip.dataset.community;
      app.querySelectorAll("[data-community]").forEach((c) => {
        c.classList.toggle("is-active", c === chip);
        c.setAttribute("aria-pressed", c === chip);
      });
      draw();
    }),
  );
  document.getElementById("posts").addEventListener("click", (e) => postActions(e, posts, names));
}

export function postHtml(post, names) {
  return `<article class="post ${post.kind ? `post-${esc(post.kind)}` : ""}">
    ${postHead(post, names)}
    ${post.photo ? `<a class="post-photo" href="/community/post/${post.id}" data-link><img src="${esc(post.photo)}" alt="${esc(post.recipe?.title ? `${post.author.name}'s ${post.recipe.title}` : `What ${post.author.name} cooked`)}"></a>`
      : post.recipe?.image ? `<a href="/community/post/${post.id}" data-link>${thumbHtml(post.recipe, "card")}</a>` : ""}
    ${postBody(post)}
    ${post.recipe ? recipeMini(post) : ""}
    <div class="row">
      ${likeButton(post)}
      <a class="btn btn-sm" href="/community/post/${post.id}" data-link>${post.kind === "question" ? "Replies" : "Comments"}${post.comments.length ? ` · ${post.comments.length}` : ""}</a>
    </div>
  </article>`;
}

function postHead(post, names, extra = "") {
  return `<div class="row">
    <a class="author" href="${authorHref(post.author)}" data-link>${avatar(post.author)}
      <span class="row-text"><span class="row-title">${esc(post.author.name)}</span><span class="row-sub">${esc(names[post.community] ?? "")} · ${ago(post.createdAt)}</span></span></a>
    ${post.sample ? `<span class="pill">Sample</span>` : ""}${extra}
  </div>`;
}

function postBody(post) {
  const kind =
    post.kind === "made" ? `<div class="row"><span class="pill">Made it</span>${stars(post.rating)}</div>`
    : "";
  return `${kind}${post.caption ? `<p class="caption ${post.kind === "question" ? "h3" : ""}">${esc(post.caption)}</p>` : ""}`;
}

function likeButton(post) {
  if (!state.editor) return `<span class="like-count small" aria-label="${plural(post.likes, "like")}">♡ ${post.likes}</span>`;
  return `<button class="btn btn-sm ${post.liked ? "is-on" : ""}" type="button" data-like="${post.id}" aria-pressed="${post.liked}" aria-label="${post.liked ? "Unlike" : "Like"}, ${post.likes} likes">${post.liked ? "♥" : "♡"} ${post.likes}</button>`;
}

function recipeMini(post) {
  const r = post.recipe;
  const meta = [r.totalTime, r.yield].filter(Boolean).map(esc).join(" · ");
  const flags = dietaryFlags(r);
  return `<div class="mini-card"><a class="mini-link" href="/community/post/${post.id}/recipe" data-link>${thumbHtml(r, "sm")}
    <span class="row-text grow"><span class="row-title">${esc(r.title)}</span>${meta ? `<span class="row-sub">${meta}</span>` : ""}
      ${flags.map((f) => `<span class="tag-check">${esc(f.flag)}</span>`).join("")}</span></a>
    ${saveButton(post)}</div>`;
}

// Your own recipe opens from your library. Anyone else's can be saved as a copy, once.
function saveButton(post, { big = false } = {}) {
  const own = post.author.you ? state.recipes.find((r) => r.id === post.recipeId) : null;
  const copy = state.recipes.find((r) => r.source?.postId === post.id);
  const size = big ? "" : "btn-sm";
  if (own || copy) return `<a class="btn ${size}" href="/recipe/${(own || copy).id}" data-link>${own || !state.editor ? "Open" : "Saved ✓"}</a>`;
  if (!state.editor) return "";
  return `<button class="btn ${size} ${big ? "btn-primary" : ""}" type="button" data-save="${post.id}">${big ? "Save to Library" : "Save"}</button>`;
}

export async function postActions(e, posts, names) {
  const button = e.target.closest("[data-like], [data-save]");
  if (!button) return;
  const post = posts.find((p) => p.id === (button.dataset.like ?? button.dataset.save));
  button.disabled = true;
  try {
    if (button.dataset.like) {
      Object.assign(post, await api(`/api/community/posts/${post.id}/like`, { method: "POST", body: { liked: !post.liked } }));
      button.outerHTML = likeButton(post);
    } else {
      const saved = await api("/api/recipes", {
        method: "POST",
        body: { ...post.recipe, source: { type: "community", url: null, name: `${post.author.name} in ${names[post.community]}`, postId: post.id } },
      });
      state.recipes.unshift(saved);
      button.outerHTML = saveButton(post, { big: button.classList.contains("btn-primary") });
      toast("Saved to your library");
    }
  } catch (err) {
    toast(err.message);
    button.disabled = false;
  }
}

export async function renderPost(id) {
  const [post] = await Promise.all([api(`/api/community/posts/${id}`), refreshLibrary(), loadCommunities()]);
  const names = communityNames();
  const r = post.recipe;
  const items = r ? r.ingredientGroups.flatMap((g) => g.items) : [];
  const stepCount = r ? r.stepGroups.reduce((sum, g) => sum + g.steps.length, 0) : 0;
  const more = [items.length > 5 && `+ ${items.length - 5} more ingredients`, stepCount && plural(stepCount, "step")].filter(Boolean).join(" · ");
  const flags = r ? dietaryFlags(r) : [];

  app.innerHTML = `
    <section class="screen community">
      <header class="topbar"><a class="link" href="/community" data-link>‹ Community</a><div class="topbar-title">${esc(names[post.community] ?? "")}</div></header>
      <div class="pad narrow" id="post">
        ${postHead(post, names, post.author.you ? `<button class="u small danger" type="button" id="delete-post" data-edit>Delete</button>` : "")}
        ${post.photo ? `<div class="post-photo"><img src="${esc(post.photo)}" alt="${esc(r?.title ? `${post.author.name}'s ${r.title}` : `What ${post.author.name} cooked`)}"></div>` : r?.image ? thumbHtml(r, "card") : ""}
        ${postBody(post)}
        ${r ? `<div class="box-card">
          <a class="mini-link" href="/community/post/${post.id}/recipe" data-link>${thumbHtml(r, "md")}<span class="row-text grow"><span class="row-title">${esc(r.title)}</span><span class="row-sub">${[r.yield, r.totalTime].filter(Boolean).map(esc).join(" · ")}</span></span><span class="chev" aria-hidden="true">›</span></a>
          ${flags.length ? `<div class="banner"><b>Heads up:</b> ${esc(flags.map((f) => (f.words.length ? `${f.flag} (${f.words.slice(0, 3).join(", ")})` : f.flag)).join(" · "))}. Check the comments for swaps.</div>` : ""}
          <ul class="preview-list">${items.slice(0, 5).map((item) => `<li>${esc(item)}</li>`).join("")}</ul>
          ${more ? `<span class="small muted">${more}</span>` : ""}
          <a class="btn" href="/community/post/${post.id}/recipe" data-link>See the full recipe</a>
          ${saveButton(post, { big: true })}
        </div>` : ""}
        <div class="row">${likeButton(post)}<span class="small muted">${plural(post.comments.length, post.kind === "question" ? "reply" : "comment")}</span></div>
        <section class="section">
          <h2 class="h3">${post.kind === "question" ? "Replies" : "Comments"}</h2>
          ${post.comments.length ? `<ul class="comments">${post.comments.map((c) => `<li><a href="${authorHref(c.author)}" data-link aria-label="${esc(c.author.name)}'s profile">${avatar(c.author, "sm")}</a>
            <span class="row-text grow"><span class="small"><a class="strong" href="${authorHref(c.author)}" data-link>${esc(c.author.name)}</a>${c.author.name === post.author.name ? " · Author" : ""} · ${ago(c.createdAt)}</span>${c.text ? `<p class="caption">${esc(c.text)}</p>` : ""}${c.photo ? `<span class="post-photo comment-photo"><img src="${esc(c.photo)}" alt="${esc(c.author.name)}'s photo" loading="lazy"></span>` : ""}</span></li>`).join("")}</ul>`
          : `<p class="muted">Nothing yet.<span data-edit> Start the conversation.</span></p>`}
        </section>
      </div>
      <form class="composer" id="comment-form" data-edit>
        <label class="btn comment-photo-pick" aria-label="Add a photo"><span aria-hidden="true">📷</span><input type="file" accept="image/*" id="comment-photo-file" hidden></label>
        <input class="input grow" name="text" placeholder="${post.kind === "question" ? "Add a reply" : "Add a comment"}" aria-label="Add a comment" maxlength="1000" autocomplete="off">
        <button class="btn btn-primary" type="submit">Post</button>
        <span class="comment-photo-preview" id="comment-photo-preview" hidden><img alt="Your photo"><button class="u small" type="button" id="comment-photo-remove">Remove</button></span>
      </form>
    </section>`;

  document.getElementById("post").addEventListener("click", (e) => postActions(e, [post], names));
  document.getElementById("delete-post")?.addEventListener("click", async () => {
    if (!(await confirmDialog("Delete this post?", "Its comments go with it. Recipes saved from it stay in your library."))) return;
    await api(`/api/community/posts/${post.id}`, { method: "DELETE" });
    toast("Post deleted");
    navigate("/community");
  });

  // A comment can carry a photo, shrunk in the browser first.
  let photo = null;
  const preview = document.getElementById("comment-photo-preview");
  document.getElementById("comment-photo-file").addEventListener("change", async (e) => {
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
  document.getElementById("comment-photo-remove").addEventListener("click", () => {
    photo = null;
    preview.hidden = true;
  });

  const form = document.getElementById("comment-form");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = form.elements.text.value.trim();
    if (!text && !photo) return;
    form.querySelector('[type="submit"]').disabled = true;
    try {
      await api(`/api/community/posts/${post.id}/comments`, { method: "POST", body: { text, photo } });
      await renderPost(id);
      window.scrollTo(0, document.body.scrollHeight);
    } catch (err) {
      toast(err.message);
      form.querySelector('[type="submit"]').disabled = false;
    }
  });
}

export async function renderNewPost() {
  await Promise.all([refreshLibrary(), loadCommunities()]);
  const params = new URLSearchParams(location.search);
  let picked = state.recipes.find((r) => r.id === params.get("recipe")) ?? null;
  const mine = state.communities.filter((c) => joined().includes(c.id));
  if (!mine.length) {
    toast("Join a community first, then you can post to it.");
    return navigate("/community/find", { replace: true });
  }
  const preselected = joined().includes(state.community) ? state.community : mine[0].id;

  app.innerHTML = `
    <form class="screen" id="post-form">
      <header class="topbar">
        <a class="link" href="/community" data-link>Cancel</a>
        <div class="topbar-title center">Share</div>
        <button class="link strong" type="submit">Post</button>
      </header>
      <div class="pad narrow">
        <div class="field"><span class="label">Post to</span><div class="row row-wrap">
          ${mine.map((c) => `<label class="chip"><input type="radio" name="community" value="${esc(c.id)}" ${c.id === preselected ? "checked" : ""}>${esc(c.name)}</label>`).join("")}
        </div></div>
        <div class="field"><span class="label">Recipe</span><div id="picked"></div></div>
        <div class="field"><span class="label">Photo of what you cooked</span>
          <label class="btn self-start" id="photo-pick">Add a photo<input type="file" accept="image/*" id="post-photo" hidden></label>
          <div class="post-photo" id="photo-preview" hidden><img alt="Your photo"><button class="u small" type="button" id="photo-remove">Remove</button></div></div>
        ${params.get("made") ? `<input type="hidden" name="made" value="1">` : ""}
        <label class="field"><span class="label">Caption</span>
          <textarea class="input" name="caption" rows="4" maxlength="2000" placeholder="What you cooked, a tip, a swap, a hot take: anything cooking-related"></textarea></label>
        <p class="hint">Posts are kept on this computer. Sharing with other people needs accounts, which Al Dente doesn't have yet. Your private notes on a recipe aren't shared.</p>
        <button class="btn btn-primary" type="submit">Post</button>
      </div>
    </form>`;

  const drawPicked = () => {
    document.getElementById("picked").innerHTML = picked
      ? `<div class="mini-card">${thumbHtml(picked, "sm")}<span class="row-text grow"><span class="row-title">${esc(picked.title)}</span><span class="row-sub">From your library</span></span>
          <button class="u small" type="button" data-change>Change</button></div>`
      : `<button class="btn self-start" type="button" data-change>+ Attach a recipe</button>`;
  };
  drawPicked();

  document.getElementById("picked").addEventListener("click", (e) => {
    if (!e.target.closest("[data-change]")) return;
    const sheet = openSheet("Choose a recipe", `<div class="list">
      ${state.recipes.map((r) => `<button class="list-row" type="button" data-pick="${r.id}">${thumbHtml(r, "sm")}
        <span class="row-text grow"><span class="row-title">${esc(r.title)}</span><span class="row-sub">${esc([r.category, r.totalTime].filter(Boolean).join(" · "))}</span></span></button>`).join("")
        || `<p class="muted">Your library is empty. <a class="u" href="/add" data-link>Add a recipe</a> first.</p>`}
      <button class="list-row" type="button" data-pick=""><span class="shape" aria-hidden="true">💬</span><span class="row-title grow">No recipe, just a post</span></button>
    </div>`);
    sheet.addEventListener("click", (event) => {
      const pick = event.target.closest("[data-pick]");
      if (!pick) return;
      picked = state.recipes.find((r) => r.id === pick.dataset.pick) ?? null;
      drawPicked();
      sheet.remove();
    });
  });

  // The photo is shrunk in the browser first, so posts stay quick to load.
  let photo = null;
  const preview = document.getElementById("photo-preview");
  document.getElementById("post-photo").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      photo = await downscaleImage(file, 1200, 0.82);
      preview.querySelector("img").src = photo;
      preview.hidden = false;
      document.getElementById("photo-pick").hidden = true;
    } catch (err) {
      toast(err.message);
    }
  });
  document.getElementById("photo-remove").addEventListener("click", () => {
    photo = null;
    preview.hidden = true;
    document.getElementById("photo-pick").hidden = false;
  });

  const form = document.getElementById("post-form");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = new FormData(form);
    const caption = f.get("caption").trim();
    if (!caption && !picked && !photo) return toast("Add a caption, a photo or a recipe.");
    const buttons = form.querySelectorAll('[type="submit"]');
    buttons.forEach((b) => { b.disabled = true; });
    try {
      await api("/api/community/posts", {
        method: "POST",
        body: { community: f.get("community"), caption, recipeId: picked?.id ?? null, made: f.has("made"), photo },
      });
      state.community = "all";
      toast("Shared. Chef's kiss.");
      navigate(isLayout("cozy") ? "/" : "/community");
    } catch (err) {
      toast(err.message);
      buttons.forEach((b) => { b.disabled = false; });
    }
  });
}

// Search the groups, near you first, and join or leave any of them.
export async function renderFindCommunities() {
  const { communities, posts } = await api("/api/community");
  state.communities = communities;
  let q = "";
  const row = (c) => {
    const count = posts.filter((p) => p.community === c.id).length;
    const isIn = joined().includes(c.id);
    // Local groups name their neighborhood; nobody's distance is shown.
    const where = c.area ?? "";
    return `<div class="list-row"><span class="shape shape-circle" aria-hidden="true">${esc(c.name[0])}</span>
      <span class="row-text grow"><span class="row-title">${esc(c.name)}</span>
        <span class="row-sub">${esc(c.about ?? "")}</span>
        <span class="row-sub">${[where, plural(c.members ?? 0, "member"), count ? plural(count, "post") : ""].filter(Boolean).map(esc).join(" · ")}</span></span>
      <button class="btn btn-sm ${isIn ? "is-on" : "btn-primary"}" type="button" data-join="${esc(c.id)}" aria-pressed="${isIn}">${isIn ? "Joined ✓" : "Join"}</button></div>`;
  };
  const draw = () => {
    const hits = communities.filter((c) => !q || `${c.name} ${c.about ?? ""}`.toLowerCase().includes(q));
    const sorted = [...hits].sort((a, b) => (a.distance ?? 99) - (b.distance ?? 99));
    document.getElementById("communities").innerHTML = sorted.length ? `<div class="list">${sorted.map(row).join("")}</div>` : `<p class="muted">No groups match “${esc(q)}”.</p>`;
  };
  // In Cozy you come here from Profile, so that's where back goes.
  const cozy = isLayout("cozy");
  app.innerHTML = `
    <section class="screen community">
      <header class="topbar"><a class="link" href="${cozy ? "/profile" : "/community"}" data-link>‹ ${cozy ? "Profile" : "Community"}</a><div class="topbar-title">Find groups</div></header>
      <div class="pad narrow">
        <p class="muted">Join a group to see its posts in your feed and to post there.</p>
        <input class="input search" id="find-q" type="search" placeholder="Search groups" aria-label="Search groups">
        <a class="btn self-start" href="/community/create" data-link data-edit>+ Create a group</a>
        <div class="stack" id="communities"></div>
      </div>
    </section>`;
  draw();
  document.getElementById("find-q").addEventListener("input", (e) => {
    q = e.target.value.trim().toLowerCase();
    draw();
  });
  document.getElementById("communities").addEventListener("click", async (e) => {
    const button = e.target.closest("[data-join]");
    if (!button) return;
    const id = button.dataset.join;
    const next = joined().includes(id) ? joined().filter((c) => c !== id) : [...joined(), id];
    await saveProfile({ joined: next });
    draw();
  });
}

// Starting a group: a name and what it's about. Where it meets is up to each event. You join it right away.
export function renderCreateCommunity() {
  app.innerHTML = `
    <form class="screen" id="create-community">
      <header class="topbar"><a class="link" href="/community/find" data-link>Cancel</a><div class="topbar-title center">New group</div><span class="spacer"></span></header>
      <div class="pad narrow">
        <p class="muted">Gather people around something you love to cook. You can post in it as soon as it's made.</p>
        <label class="field"><span class="label">Name</span><input class="input" name="name" maxlength="60" required placeholder="Northside Noodle Club"></label>
        <label class="field"><span class="label">What's it about?</span><textarea class="input" name="about" rows="3" maxlength="200" placeholder="Hand-pulled noodles, dumplings, and anyone who wants to learn"></textarea></label>
        <button class="btn btn-primary" type="submit">Create group</button>
      </div>
    </form>`;
  const form = document.getElementById("create-community");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = new FormData(form);
    try {
      const c = await api("/api/community/communities", { method: "POST", body: { name: f.get("name"), about: f.get("about"), local: true } });
      state.profile = await api("/api/profile");
      toast(`${c.name} is open for business`);
      navigate("/community/find");
    } catch (err) {
      toast(err.message);
    }
  });
}

// A recipe from a post, with the same servings stepper and tappable steps as your
// own recipes. Saving puts a copy in your library.
export async function renderCommunityRecipe(id) {
  const [post] = await Promise.all([api(`/api/community/posts/${id}`), refreshLibrary(), loadCommunities()]);
  const r = post.recipe;
  if (!r) return navigate(`/community/post/${id}`, { replace: true });
  const names = communityNames();

  app.innerHTML = `
    <article class="screen community">
      <header class="topbar"><a class="link" href="/community/post/${post.id}" data-link>‹ Post</a><span class="topbar-title"></span></header>
      <div class="pad detail">
        ${thumbHtml(r, "hero")}
        <div class="stack-sm">
          <span class="eyebrow">${esc(names[post.community] ?? "Community")}</span>
          <h1 class="h1">${esc(r.title)}</h1>
          <a class="byline" href="${authorHref(post.author)}" data-link>${avatar(post.author, "sm")}<span class="small">Shared by <b>${esc(post.author.name)}</b> · ${ago(post.createdAt)}</span></a>
          <div class="row row-wrap">${timePills(r)}${post.sample ? `<span class="pill">Sample</span>` : ""}</div>
          ${r.description ? `<p class="lead">${esc(r.description)}</p>` : ""}
        </div>
        ${dietaryBanner(r)}
        ${recipeBodyHtml({ afterSteps: r.notes?.length ? `<div class="notes"><h3 class="h3">Notes</h3><ul>${r.notes.map((note) => `<li>${esc(note)}</li>`).join("")}</ul></div>` : "" })}
      </div>
      <div class="actionbar">
        <a class="btn" href="/community/post/${post.id}" data-link>${post.comments.length ? `Comments · ${post.comments.length}` : "View post"}</a>
        ${saveButton(post, { big: true })}
      </div>
    </article>`;

  wireRecipeBody(r, { emptySteps: `<p class="muted">No steps.</p>` });
  app.querySelector(".actionbar").addEventListener("click", (e) => postActions(e, [post], names));
}

// Someone's page: the communities they're in, what they've shared, and their posts.
export async function renderPerson(name) {
  const [{ communities, posts }] = await Promise.all([api("/api/community"), refreshLibrary()]);
  state.communities = communities;
  const names = communityNames();
  const isThem = (author) => author.name === name && !author.you;
  const theirs = posts.filter((p) => isThem(p.author));
  const commentedOn = posts.filter((p) => p.comments.some((c) => isThem(c.author)));

  if (!theirs.length && !commentedOn.length) {
    app.innerHTML = `<section class="screen">
      <header class="topbar"><a class="link" href="/community" data-link>‹ Community</a></header>
      <div class="center-stack"><p class="muted">There's no one called ${esc(name)} in your communities.</p><a class="btn" href="/community" data-link>Back to Community</a></div></section>`;
    return;
  }
  const where = [...new Set([...theirs, ...commentedOn].map((p) => names[p.community]).filter(Boolean))];
  const recipes = theirs.filter((p) => p.recipe);
  const likes = theirs.reduce((sum, p) => sum + p.likes, 0);
  const sample = [...theirs, ...commentedOn].every((p) => p.sample);

  app.innerHTML = `
    <section class="screen community">
      <header class="topbar"><a class="link" href="/community" data-link>‹ Community</a><div class="topbar-title">${esc(name)}</div></header>
      <div class="pad narrow" id="person">
        <div class="row">
          ${avatar({ name, you: false }, "lg")}
          <span class="row-text grow"><span class="h2">${esc(name)}</span><span class="small muted">${esc(where.join(" · "))}</span></span>
          ${sample ? `<span class="pill">Sample</span>` : ""}
        </div>
        ${sample ? `<p class="small muted">A sample member, here to show what a community looks like.</p>` : ""}
        <div class="stats">
          <div class="stat"><b>${theirs.length}</b><span class="small muted">Posts</span></div>
          <div class="stat"><b>${recipes.length}</b><span class="small muted">Recipes</span></div>
          <div class="stat"><b>${likes}</b><span class="small muted">Likes</span></div>
        </div>
        ${recipes.length ? `<section class="section"><h2 class="h3">Recipes</h2><div class="thumbs">
          ${recipes.map((p) => `<a class="thumb-link" href="/community/post/${p.id}/recipe" data-link>${thumbHtml(p.recipe, "square")}<span class="small strong">${esc(p.recipe.title)}</span></a>`).join("")}
        </div></section>` : ""}
        <section class="section">
          <h2 class="h3">Posts</h2>
          ${theirs.length ? `<div class="posts">${theirs.map((p) => postHtml(p, names)).join("")}</div>` : `<p class="small muted">${esc(name)} hasn't posted yet, only commented.</p>`}
        </section>
      </div>
    </section>`;
  document.getElementById("person").addEventListener("click", (e) => postActions(e, posts, names));
}
