// A profile holds your name, photo, dietary needs, theme, layout, the communities
// you've joined, privacy and notification choices, and the state of the cookbook
// simulator. On your own computer there's one, in data/profile.json. On the live site
// each account has its own, in data/profiles.json, and people who aren't logged in get
// a blank guest profile. Writes use the same temp-file-and-rename approach as storage.js.
import fs from "node:fs/promises";
import path from "node:path";
import { listCommunities } from "./community.js";
import { accountFile } from "./accountdata.js";

// DATA_DIR points at the mounted disk in production (see fly.toml).
const DATA_DIR = path.resolve(process.env.DATA_DIR || "data");
const DB_FILE = path.join(DATA_DIR, "profile.json");

export const DIETS = ["vegetarian", "vegan", "gluten-free", "dairy-free", "nut-free"];
const THEMES = ["system", "light", "dark"];
// The app's one layout. Older files may name an earlier one (Midfi, Classic, Bistro...);
// those get Cozy.
export const LAYOUTS = ["cozy"];
const MAX_PHOTO = 400_000;

const DEFAULTS = {
  onboarded: false,
  name: "",
  photo: null,
  dietary: [],
  dietaryOther: "",
  since: null,
  theme: "system",
  layout: "cozy",
  joined: ["weeknight", "tamales"],
  cookbook: { connected: false, pairedAt: null, items: [] },
  // What other people can see of what you do, and what you're told about.
  area: "",
  privacy: { showSaves: true, showViews: false, showCooked: true, showArea: true },
  notify: { friendRequests: true, invitations: true, comments: true, saves: true, cooked: true, friends: true, reminders: true },
};

const accountProfiles = accountFile("profiles.json");

let cache = null;
let writeQueue = Promise.resolve();

async function load() {
  if (cache) return cache;
  try {
    cache = JSON.parse(await fs.readFile(DB_FILE, "utf8"));
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
    cache = {};
  }
  return cache;
}

function persist() {
  writeQueue = writeQueue.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmp = `${DB_FILE}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(cache, null, 2));
    await fs.rename(tmp, DB_FILE);
  });
  return writeQueue;
}

// The stored fields over the defaults.
function shape(db) {
  const layout = LAYOUTS.includes(db.layout) ? db.layout : DEFAULTS.layout;
  return {
    ...DEFAULTS, ...db, layout,
    cookbook: { ...DEFAULTS.cookbook, ...db.cookbook },
    privacy: { ...DEFAULTS.privacy, ...db.privacy },
    notify: { ...DEFAULTS.notify, ...db.notify },
  };
}

// An account's stored profile (a new account's starts empty, so it isn't set up yet),
// or with no username, this computer's one profile.
const stored = (username) => (username ? accountProfiles.record(username, () => ({})) : load());

export async function getProfile(username = null) {
  return shape(await stored(username));
}

// For people on the live site who aren't logged in: nobody's details.
export const guestProfile = () => shape({ onboarded: true });

// Only known fields are kept, and each is checked, so the file can't fill with junk.
export async function updateProfile(username, changes) {
  const db = await stored(username);
  const list = (v) => (Array.isArray(v) ? v : []);
  const clean = {};
  if ("name" in changes) clean.name = String(changes.name ?? "").trim().slice(0, 60);
  if ("photo" in changes) {
    const ok = typeof changes.photo === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(changes.photo) && changes.photo.length < MAX_PHOTO;
    clean.photo = ok ? changes.photo : null;
  }
  if ("dietary" in changes) clean.dietary = list(changes.dietary).filter((d) => DIETS.includes(d));
  if ("area" in changes) clean.area = String(changes.area ?? "").trim().slice(0, 60);
  if ("dietaryOther" in changes) clean.dietaryOther = String(changes.dietaryOther ?? "").trim().slice(0, 200);
  if ("theme" in changes) clean.theme = THEMES.includes(changes.theme) ? changes.theme : "system";
  if ("layout" in changes) clean.layout = LAYOUTS.includes(changes.layout) ? changes.layout : DEFAULTS.layout;
  if ("joined" in changes) {
    const known = await listCommunities();
    clean.joined = list(changes.joined).filter((id) => known.some((c) => c.id === id));
  }
  if ("onboarded" in changes) {
    clean.onboarded = Boolean(changes.onboarded);
    if (clean.onboarded && !db.since) clean.since = new Date().toISOString();
  }
  // Only the known switches, each true or false.
  for (const key of ["privacy", "notify"]) {
    if (!(key in changes)) continue;
    clean[key] = { ...DEFAULTS[key], ...db[key] };
    for (const k of Object.keys(DEFAULTS[key])) if (k in (changes[key] ?? {})) clean[key][k] = Boolean(changes[key][k]);
  }
  if ("cookbook" in changes) {
    const c = changes.cookbook ?? {};
    const connected = Boolean(c.connected);
    clean.cookbook = {
      connected,
      pairedAt: connected ? (db.cookbook?.pairedAt ?? new Date().toISOString()) : null,
      items: list(c.items)
        .filter((i) => typeof i?.recipeId === "string")
        .map((i) => ({ recipeId: i.recipeId, sentAt: typeof i.sentAt === "string" ? i.sentAt : new Date().toISOString() })),
    };
  }
  Object.assign(db, clean);
  await (username ? accountProfiles.save() : persist());
  return getProfile(username);
}
