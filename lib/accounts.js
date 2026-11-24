// Accounts for the live site: a username and password each, kept in data/accounts.json
// on the app's disk so they survive restarts and deploys. Passwords are stored only as
// salted scrypt hashes, never as typed. Everyone who logs in shares the one kitchen
// (see profile.js); an account is how you get in to change it.
//
// A session cookie is the username plus a signature over it and the password hash, so
// changing a password signs that account out everywhere.
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(crypto.scrypt);

// DATA_DIR points at the mounted disk in production (see fly.toml).
const DATA_DIR = path.resolve(process.env.DATA_DIR || "data");
const DB_FILE = path.join(DATA_DIR, "accounts.json");

// Starts with a letter or number, so names like "__proto__" can't be taken.
const USERNAME = /^[a-z0-9][a-z0-9._-]{2,29}$/;
export const MIN_PASSWORD = 8;
const MAX_PASSWORD = 200;

export class AccountError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

let cache = null;
let writeQueue = Promise.resolve();

async function load() {
  if (cache) return cache;
  try {
    cache = JSON.parse(await fs.readFile(DB_FILE, "utf8"));
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
    cache = { accounts: {} };
  }
  // The key that signs session cookies, made once and kept with the accounts.
  if (!cache.secret) {
    cache.secret = crypto.randomBytes(32).toString("base64url");
    await persist();
  }
  return cache;
}

function persist() {
  writeQueue = writeQueue.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmp = `${DB_FILE}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(cache, null, 2), { mode: 0o600 });
    await fs.rename(tmp, DB_FILE);
  });
  return writeQueue;
}

const normalize = (username) => String(username ?? "").trim().toLowerCase();
const find = (db, username) => (Object.hasOwn(db.accounts, username) ? db.accounts[username] : null);
const hash = async (password, salt) => (await scrypt(String(password).normalize("NFKC"), salt, 64)).toString("base64url");
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const sign = (db, username, account) => crypto.createHmac("sha256", db.secret).update(`${username}:${account.hash}`).digest("base64url");

// Returns the username as saved (lowercase).
export async function createAccount(rawUsername, password) {
  const username = normalize(rawUsername);
  if (!USERNAME.test(username)) {
    throw new AccountError("Usernames are 3 to 30 letters or numbers, and can also have dots, dashes and underscores.");
  }
  if (typeof password !== "string" || password.length < MIN_PASSWORD) {
    throw new AccountError(`Passwords need at least ${MIN_PASSWORD} characters.`);
  }
  if (password.length > MAX_PASSWORD) throw new AccountError("That password is too long.");
  const db = await load();
  if (find(db, username)) throw new AccountError("That username is taken. Try another.", 409);
  const salt = crypto.randomBytes(16).toString("base64url");
  const hashed = await hash(password, salt);
  // Checked again: someone may have taken the name while the hash was worked out.
  if (find(db, username)) throw new AccountError("That username is taken. Try another.", 409);
  db.accounts[username] = { salt, hash: hashed, createdAt: new Date().toISOString() };
  await persist();
  return username;
}

// The username when the password is right, otherwise null.
export async function checkPassword(rawUsername, password) {
  const username = normalize(rawUsername);
  const db = await load();
  const account = find(db, username);
  // Hashed even for an unknown name, so the time taken doesn't say which names exist.
  const attempt = await hash(String(password ?? "").slice(0, MAX_PASSWORD), account?.salt ?? "no such account");
  return account && same(attempt, account.hash) ? username : null;
}

export async function sessionToken(username) {
  const db = await load();
  return `${username}.${sign(db, username, find(db, username))}`;
}

// Who a session cookie belongs to, or null.
export async function sessionUser(token) {
  const at = token.lastIndexOf(".");
  if (at < 1) return null;
  const username = token.slice(0, at);
  const db = await load();
  const account = find(db, username);
  return account && same(token.slice(at + 1), sign(db, username, account)) ? username : null;
}
