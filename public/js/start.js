// The opening page: sign up or log in.
//
// There's one kitchen per Al Dente. On your own computer you're its owner, so signing up
// just asks your name and sets the kitchen up. On the live site, signing up makes an
// account (a username and password, saved on the server) that logs you in to it.
import { app, state, api, navigate, toast, loadAccount, saveProfile, esc } from "./core.js";

// Matches lib/accounts.js.
const MIN_PASSWORD = 8;

const store = (key, value) => {
  try {
    if (value == null) localStorage.removeItem(`al-dente-${key}`);
    else localStorage.setItem(`al-dente-${key}`, value);
  } catch {
    // Storage is off; the choice lasts until the page is closed.
  }
};
const read = (key) => {
  try {
    return localStorage.getItem(`al-dente-${key}`);
  } catch {
    return null;
  }
};

// Whether this browser has been through the opening page yet.
export const started = () => read("started");

// A little cheek on the way in; one at random each visit.
const SLOGANS = [
  "Butter late than never.",
  "You had me at garlic.",
  "Let's get this bread.",
  "Whisk me away.",
  "Olive you very much.",
  "Lettuce turnip the beet.",
  "Life's too short for bland.",
  "Stir up a little trouble.",
];

// Into the kitchen: fresh status and your profile. On your own computer there's no
// password, so this is all logging in takes.
export async function enterKitchen() {
  store("started", "login");
  await loadAccount();
}

export function renderStart() {
  const slogan = SLOGANS[Math.floor(Math.random() * SLOGANS.length)];
  app.innerHTML = `
    <section class="screen start">
      <div class="start-card">
        <span class="start-logo" role="img" aria-label="al Dente"></span>
        <p class="start-kicker">Firm to the bite, soft on the soul</p>
        <h1 class="start-title">${slogan}</h1>
        <p class="start-lead">Your recipes, your people, and dinner parties worth putting real pants on for.</p>
        <div class="start-actions" id="choices">
          <a class="btn btn-primary" href="/signup" data-link>Sign up</a>
          <button class="btn" type="button" id="login">Log in</button>
        </div>
      </div>
    </section>`;

  document.getElementById("login").addEventListener("click", async () => {
    store("started", "login");
    // The live site asks for the password; on your own computer you're already in.
    if (state.publicView) return navigate("/signin?next=/");
    await enterKitchen();
    navigate("/", { replace: true });
  });
}

// Signing up: your name on your own computer, or a username and password on the live
// site. Then the usual setup (dietary needs and the cookbook) if this kitchen hasn't
// been set up yet.
export function renderSignUp() {
  const account = state.publicView;
  app.innerHTML = `
    <section class="screen start">
      <form class="start-card" id="signup">
        <span class="start-logo" role="img" aria-label="al Dente"></span>
        <h1 class="start-title">Pull up a chair</h1>
        <p class="start-lead">${account ? "Pick a username and password. You'll log in with them from any device." : "This kitchen lives on your computer, so there's no password. Just tell us your name."}</p>
        <div class="start-actions">
          ${account ? `<label class="field"><span class="label">Username</span>
            <input class="input" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" minlength="3" maxlength="30" required>
            <span class="small muted">3 to 30 letters or numbers; dots, dashes and underscores are fine too.</span></label>
          <label class="field"><span class="label">Password</span>
            <input class="input" name="password" type="password" autocomplete="new-password" minlength="${MIN_PASSWORD}" maxlength="200" required>
            <span class="small muted">At least ${MIN_PASSWORD} characters.</span></label>` : `<label class="field"><span class="label">Your name</span>
            <input class="input" name="name" autocomplete="name" maxlength="60" required placeholder="Your name" value="${esc(state.profile?.name ?? "")}"></label>`}
          <p class="small danger" id="signup-error" role="alert"></p>
          <button class="btn btn-primary" type="submit">${account ? "Create my account" : "Create my kitchen"}</button>
          ${account ? `<a class="btn btn-text" href="/signin" data-link>I already have an account</a>` : ""}
          <a class="btn btn-text" href="/start" data-link>Back</a>
        </div>
      </form>
    </section>`;
  const form = document.getElementById("signup");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const button = form.querySelector("button[type=submit]");
    button.disabled = true;
    try {
      if (account) {
        const { username } = await api("/api/account", { method: "POST", body: { username: form.elements.username.value, password: form.elements.password.value } });
        await enterKitchen();
        // A new account gets its own empty profile; the username fills in the name
        // until you pick one on the next screen.
        if (!state.profile.name) await saveProfile({ name: username });
        toast(`Welcome, ${username}`);
        // Straight to setting up your profile: name, photo, dietary needs, cookbook.
        return navigate(state.profile.onboarded ? "/" : "/setup/profile", { replace: true });
      } else {
        await enterKitchen();
        await saveProfile({ name: form.elements.name.value.trim() });
        toast("Kitchen's open");
      }
      navigate(state.profile.onboarded ? "/" : "/welcome", { replace: true });
    } catch (err) {
      document.getElementById("signup-error").textContent = err.message;
      button.disabled = false;
    }
  });
}
