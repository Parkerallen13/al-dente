// The Midfi layout's social side: saved recipes, RSVPs, friends and hosted dinners.
// The neighbors, their recipes and their dinners are samples that ship with the app
// (public/js/mf/samples.js), so this file only remembers what you did: what you
// saved, cooked, RSVP'd to or offered to bring, who you friended, when you last read
// your notifications, the dinners you host, and the messages you've sent friends.
// On your own computer it lives in data/social.json. On the live site each account has
// its own, in data/social-accounts.json, and people who aren't logged in see a fresh
// one. Written with the same temp-file-and-rename approach as storage.js.
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { accountFile } from "./accountdata.js";

const DATA_DIR = path.resolve(process.env.DATA_DIR || "data");
const DB_FILE = path.join(DATA_DIR, "social.json");

// A new file starts with a few sample recipes already saved, so Saved isn't empty.
const SEED_SAVED = ["n-mango-lassi", "n-harvest-salad", "n-caprese-salad", "n-penne-vodka", "n-thai-basil-chicken", "n-bibimbap", "n-garlic-butter-shrimp", "n-butter-chicken", "n-dal-tadka", "n-pasta-e-fagioli", "n-apple-pie", "n-focaccia", "n-beef-ragu"];

const fresh = () => ({
  saved: Object.fromEntries(SEED_SAVED.map((id, i) => [id, new Date(Date.now() - (i + 1) * 36e5 * 20).toISOString()])),
  cooked: {},
  rsvps: {},
  claims: {},
  savedEvents: {},
  friends: {},
  readAt: null,
  hosted: [],
  // Direct messages you've sent, by friend, and when you last read each thread.
  messages: {},
  readMessages: {},
});

const accountSocial = accountFile("social-accounts.json");

let cache = null;
let writeQueue = Promise.resolve();

// An account's record, or with no username, this computer's.
async function load(username = null) {
  if (username) {
    const db = await accountSocial.record(username, fresh);
    for (const [key, value] of Object.entries(fresh())) if (!(key in db)) db[key] = value;
    return db;
  }
  if (cache) return cache;
  try {
    cache = { ...fresh(), ...JSON.parse(await fs.readFile(DB_FILE, "utf8")) };
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
    cache = fresh();
  }
  return cache;
}

function persist(username = null) {
  if (username) return accountSocial.save();
  writeQueue = writeQueue.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmp = `${DB_FILE}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(cache, null, 2));
    await fs.rename(tmp, DB_FILE);
  });
  return writeQueue;
}

export const getSocial = (username) => load(username);
export const guestSocial = fresh;

const ID = /^[\w-]{1,80}$/;
const text = (v, max) => String(v ?? "").trim().slice(0, max);
const bad = (message) => Object.assign(new Error(message), { status: 400 });
const now = () => new Date().toISOString();

// One change per request, named by its key: { save: { id, on } }, { rsvp: { id, value } }...
export async function updateSocial(username, change) {
  const db = await load(username);
  const [op, v = {}] = Object.entries(change ?? {})[0] ?? [];
  if (op !== "readAll" && !ID.test(v.id ?? "")) throw bad("Unknown item.");
  switch (op) {
    case "save":
      if (v.on) db.saved[v.id] = now();
      else delete db.saved[v.id];
      break;
    case "saveEvent":
      if (v.on) db.savedEvents[v.id] = true;
      else delete db.savedEvents[v.id];
      break;
    case "cook":
      db.cooked[v.id] = [...(db.cooked[v.id] ?? []), now()].slice(-100);
      break;
    case "rsvp":
      if (v.value === "in" || v.value === "maybe") db.rsvps[v.id] = v.value;
      else delete db.rsvps[v.id];
      break;
    case "claim": {
      const item = text(v.item, 80);
      const mine = new Set(db.claims[v.id] ?? []);
      if (v.on) mine.add(item);
      else mine.delete(item);
      db.claims[v.id] = [...mine].slice(0, 20);
      break;
    }
    case "friend":
      if (["friend", "requested", "declined"].includes(v.value)) db.friends[v.id] = v.value;
      else delete db.friends[v.id];
      break;
    case "readAll":
      db.readAt = now();
      break;
    case "plusOne":
      db.plusOnes = { ...(db.plusOnes ?? {}), [v.id]: Boolean(v.on) };
      break;
    case "readThread":
      db.readMessages = { ...(db.readMessages ?? {}), [v.id]: now() };
      break;
    case "message": {
      const body = text(v.text, 1000);
      const photo = typeof v.photo === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(v.photo) && v.photo.length < 1_500_000 ? v.photo : null;
      if (!body && !photo) throw bad("Write a message first.");
      db.messages = db.messages ?? {};
      db.messages[v.id] = [...(db.messages[v.id] ?? []), { from: "you", text: body, photo, at: now() }].slice(-200);
      break;
    }
    default:
      throw bad("Unknown change.");
  }
  await persist(username);
  return db;
}

// A cover photo arrives already downscaled in the browser; anything big is dropped
// rather than stored, so the file stays small.
const MAX_COVER = 250_000;

function cleanEvent(e) {
  const list = (v) => (Array.isArray(v) ? v : []);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(e.date) ? e.date : null;
  if (!text(e.title, 80) || !date) throw bad("An event needs a name and a date.");
  const cover = typeof e.cover === "string" && /^data:image\/jpeg;base64,/.test(e.cover) && e.cover.length < MAX_COVER ? e.cover : null;
  return {
    title: text(e.title, 80),
    date,
    time: /^\d{2}:\d{2}$/.test(e.time) ? e.time : "18:30",
    location: text(e.location, 120),
    theme: text(e.theme, 40),
    style: ["potluck", "cooking", "together"].includes(e.style) ? e.style : "potluck",
    seats: Math.min(40, Math.max(2, Number(e.seats) || 8)),
    openSeats: Boolean(e.openSeats),
    plusOnes: Boolean(e.plusOnes),
    guests: list(e.guests).filter((id) => ID.test(id)).slice(0, 40),
    menu: list(e.menu).slice(0, 12).map((m) => ({ recipeId: ID.test(m?.recipeId ?? "") ? m.recipeId : null, title: text(m?.title, 80), course: text(m?.course, 20) || "Main" })).filter((m) => m.title),
    bring: list(e.bring).slice(0, 20).map((b) => ({ item: text(b?.item, 60), by: ID.test(b?.by ?? "") ? b.by : null })).filter((b) => b.item),
    note: text(e.note, 500),
    cover,
  };
}

export async function hostEvent(username, e, id = null) {
  const db = await load(username);
  const clean = cleanEvent(e);
  if (id) {
    const event = db.hosted.find((h) => h.id === id);
    if (!event) return null;
    Object.assign(event, clean, { updatedAt: now() });
    await persist(username);
    return event;
  }
  const event = { id: `h-${crypto.randomUUID().slice(0, 8)}`, ...clean, createdAt: now() };
  db.hosted.push(event);
  await persist(username);
  return event;
}

export async function cancelEvent(username, id) {
  const db = await load(username);
  const before = db.hosted.length;
  db.hosted = db.hosted.filter((h) => h.id !== id);
  if (db.hosted.length === before) return false;
  await persist(username);
  return true;
}
