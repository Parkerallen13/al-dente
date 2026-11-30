// The real al Dente CookBook: the XIAO ePaper board running Cookbook_bluetooth.ino.
// The browser talks to it over Web Bluetooth (Chrome or Edge on a computer or Android;
// Safari doesn't support it). The commands match the sketch's proto.h:
//   HELLO -> HELLO <name> <1 if a code is needed> <recipe count> <free bytes>
//   AUTH <code>, LIST (F <file>\t<check> ... END), PUT <file> <size> <check> + text, DEL <file>
// One connection is kept for the whole visit, so moving between screens doesn't drop it.

const SVC = "7a1c0001-5b3e-4d6f-9a21-c00cb00c0001";
const RXU = "7a1c0002-5b3e-4d6f-9a21-c00cb00c0001"; // the browser writes here
const TXU = "7a1c0003-5b3e-4d6f-9a21-c00cb00c0001"; // the CookBook answers here

export const MAX_CHARS = 60000; // the CookBook reads up to about this many characters
export const CHARS_PER_LINE = 36; // portrait screen, text size 2
export const LINES_PER_PAGE = 31;

const CODES_KEY = "al-dente-cookbook-codes"; // device name -> its 4-digit code
const FILES_KEY = "al-dente-cookbook-files"; // recipe id -> its file name on the CookBook

// status: "off" (not connected), "connecting", "code" (waiting for the 4-digit code), "ready".
export const ble = { status: "off", name: "", files: new Map(), error: "" };

const link = { dev: null, rx: null, connected: false, inbox: [], partial: "", wake: null, timer: 0, chain: Promise.resolve() };
const listeners = new Set();
const changed = () => listeners.forEach((fn) => fn(ble));

// Calls fn whenever the connection or the list of files on the CookBook changes. Returns a function that stops it.
export function onBleChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Why Bluetooth can't be used here, or "" when it can.
export function bleUnsupported() {
  if (!window.isSecureContext) return "Bluetooth only works on pages opened from https:// or from localhost.";
  if (!navigator.bluetooth) return "This browser can't use Bluetooth. Use Chrome or Edge on a computer or an Android phone. iPhones and iPads don't allow it yet.";
  return "";
}

const readJson = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key) || "{}") ?? {};
  } catch {
    return {};
  }
};
const writeJson = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked; the code just has to be typed again next time.
  }
};

// ---------------------------------------------------------------------------
// Low-level link

function onNotify(ev) {
  const dv = ev.target.value;
  link.partial += new TextDecoder().decode(new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength));
  let i;
  while ((i = link.partial.indexOf("\n")) >= 0) {
    link.inbox.push(link.partial.slice(0, i).replace(/\r$/, ""));
    link.partial = link.partial.slice(i + 1);
  }
  link.wake?.();
}

function nextLine(ms) {
  return new Promise((resolve, reject) => {
    const done = (fn) => (v) => {
      clearTimeout(link.timer);
      link.wake = null;
      fn(v);
    };
    const ok = done(resolve);
    const bad = done(reject);
    link.wake = () => {
      if (link.inbox.length) ok(link.inbox.shift());
      else if (!link.connected) bad(new Error("The CookBook disconnected."));
    };
    link.timer = setTimeout(() => bad(new Error("The CookBook didn't answer. Try again.")), ms);
    link.wake();
  });
}

// Writes in pieces that fit one Bluetooth packet, each confirmed before the next, so
// the CookBook's buffer never overflows.
async function writeAll(bytes) {
  const CHUNK = 180;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    if (!link.connected) throw new Error("The CookBook disconnected.");
    const part = bytes.subarray(i, Math.min(bytes.length, i + CHUNK));
    if (link.rx.writeValueWithResponse) await link.rx.writeValueWithResponse(part);
    else await link.rx.writeValue(part);
  }
}

const enc = (s) => new TextEncoder().encode(s);
// One command at a time.
function serial(fn) {
  const run = link.chain.then(fn);
  link.chain = run.catch(() => {});
  return run;
}
async function ask(line, ms = 10000) {
  link.inbox.length = 0;
  await writeAll(enc(`${line}\n`));
  return nextLine(ms);
}

function explain(reply) {
  const word = reply.split(" ")[1];
  return (
    {
      size: "That recipe is too long for the CookBook.",
      hash: "The recipe got garbled on the way. Please try again.",
      store: "The CookBook couldn't save it (it may be full).",
      auth: "The code wasn't accepted. Connect again and retype it.",
      timeout: "The transfer stalled. Please try again.",
      args: "The CookBook didn't understand that.",
      notfound: "That recipe wasn't on the CookBook.",
    }[word] || `The CookBook said: ${reply}`
  );
}

function onDisconnected() {
  link.connected = false;
  link.wake?.();
  Object.assign(ble, { status: "off", name: "", files: new Map() });
  changed();
}

// ---------------------------------------------------------------------------
// Connecting

export async function connectCookbook() {
  ble.error = "";
  let dev;
  try {
    dev = await navigator.bluetooth.requestDevice({ filters: [{ services: [SVC] }] });
  } catch (e) {
    // Closing the chooser isn't an error worth showing.
    if (e?.name !== "NotFoundError") ble.error = `Couldn't search for the CookBook: ${e.message || e}`;
    changed();
    return;
  }
  ble.status = "connecting";
  changed();
  try {
    dev.addEventListener("gattserverdisconnected", onDisconnected);
    const server = await dev.gatt.connect();
    const svc = await server.getPrimaryService(SVC);
    link.rx = await svc.getCharacteristic(RXU);
    const tx = await svc.getCharacteristic(TXU);
    tx.addEventListener("characteristicvaluechanged", onNotify);
    await tx.startNotifications();
    Object.assign(link, { dev, connected: true, inbox: [], partial: "" });
    const hello = (await serial(() => ask("HELLO"))).split(" ");
    if (hello[0] !== "HELLO") throw new Error("That device isn't a CookBook.");
    ble.name = hello[1] || dev.name || "CookBook";
    if (hello[2] === "0") return await becomeReady();
    const code = readJson(CODES_KEY)[ble.name];
    if (code && (await unlockCookbook(code))) return;
    ble.status = "code";
    changed();
  } catch (e) {
    try {
      dev.gatt.disconnect();
    } catch {
      // Already gone.
    }
    link.connected = false;
    Object.assign(ble, { status: "off", name: "", error: `Couldn't connect: ${e.message || e}` });
    changed();
  }
}

// Sends the 4-digit code shown on the CookBook. True if it was right.
export async function unlockCookbook(code) {
  const reply = await serial(() => ask(`AUTH ${code}`));
  if (reply !== "OK AUTH") return false;
  writeJson(CODES_KEY, { ...readJson(CODES_KEY), [ble.name]: code });
  await becomeReady();
  return true;
}

async function becomeReady() {
  ble.status = "ready";
  ble.error = "";
  ble.files = await listCookbook();
  changed();
}

export function disconnectCookbook() {
  try {
    link.dev?.gatt.disconnect();
  } catch {
    // Already gone.
  }
  onDisconnected();
}

// ---------------------------------------------------------------------------
// Files on the CookBook

// Map of file name -> check number for every recipe on the CookBook.
export function listCookbook() {
  return serial(async () => {
    link.inbox.length = 0;
    await writeAll(enc("LIST\n"));
    const files = new Map();
    for (;;) {
      const line = await nextLine(10000);
      if (line === "END") break;
      if (line.startsWith("F ")) {
        const [file, check] = line.slice(2).split("\t");
        files.set(file, check);
      } else if (line.startsWith("ERR")) throw new Error(explain(line));
    }
    return files;
  });
}

export async function refreshCookbook() {
  ble.files = await listCookbook();
  changed();
}

export async function putFile(file, rawText) {
  const text = cleanForDevice(rawText);
  if (!text.trim()) throw new Error("This recipe has no text.");
  const check = fnv(text);
  const head = enc(`PUT ${file} ${text.length} ${check}\n`);
  const body = enc(text);
  const all = new Uint8Array(head.length + body.length);
  all.set(head);
  all.set(body, head.length);
  await serial(async () => {
    link.inbox.length = 0;
    await writeAll(all);
    const reply = await nextLine(20000);
    if (reply !== `OK PUT ${file}`) throw new Error(explain(reply));
  });
  ble.files.set(file, check);
  changed();
}

export async function deleteFile(file) {
  await serial(async () => {
    const reply = await ask(`DEL ${file}`);
    if (reply !== `OK DEL ${file}`) throw new Error(explain(reply));
  });
  ble.files.delete(file);
  const names = readJson(FILES_KEY);
  for (const [id, f] of Object.entries(names)) if (f === file) delete names[id];
  writeJson(FILES_KEY, names);
  changed();
}

// ---------------------------------------------------------------------------
// Recipes as CookBook text

// What the CookBook can show: plain ASCII, no tabs, at most MAX_CHARS characters.
export function cleanForDevice(t) {
  return String(t || "").slice(0, MAX_CHARS * 2).replace(/\r\n?/g, "\n").replace(/\t/g, "  ").replace(/[^\n\x20-\x7E]/g, "").slice(0, MAX_CHARS);
}

// 32-bit FNV-1a as 8 hex digits: the same check number the CookBook works out.
export function fnv(s) {
  let x = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    x ^= s.charCodeAt(i) & 255;
    x = Math.imul(x, 0x01000193) >>> 0;
  }
  return x.toString(16).padStart(8, "0");
}

// Turns fractions, curly quotes, accents and bullets into what the CookBook's plain font can show.
export function toDeviceText(input) {
  let s = String(input || "").replace(/\r\n?/g, "\n").replace(/ /g, " ");
  s = s.replace(/(\d)\s*([½¼¾⅓⅔⅛⅜⅝⅞])/g, "$1 $2"); // "1½" -> "1 1/2"
  const map = {
    "½": "1/2", "¼": "1/4", "¾": "3/4", "⅓": "1/3", "⅔": "2/3", "⅛": "1/8", "⅜": "3/8", "⅝": "5/8", "⅞": "7/8",
    "°": " deg", "‘": "'", "’": "'", "“": '"', "”": '"', "–": "-", "—": "-", "−": "-", "…": "...", "×": "x", "⁄": "/",
  };
  s = s.replace(/^[ \t]*[-•●▪◦‣⁃■□❖➤]\s*/gm, "- ");
  s = s.replace(/[½¼¾⅓⅔⅛⅜⅝⅞°‘’“”–—−…×⁄]/g, (c) => map[c]);
  s = s.normalize("NFKD").replace(/[̀-ͯ]/g, ""); // jalapeño -> jalapeno
  s = s.replace(/\t/g, "  ").replace(/[^\n\x20-\x7E]/g, "");
  s = s
    .split("\n")
    .map((l) => {
      const lead = l.match(/^ */)[0];
      return lead + l.slice(lead.length).replace(/ {2,}/g, " ").replace(/ +$/, "");
    })
    .join("\n");
  return s.replace(/\n{3,}/g, "\n\n").replace(/^\n+/, "").replace(/\s+$/, "");
}

// An Al Dente recipe laid out for the CookBook's screen.
export function recipeText(r) {
  const out = [r.title || "Recipe", ""];
  const facts = [r.yield && `Serves: ${String(r.yield).replace(/^serves\s*:?\s*/i, "")}`, r.prepTime && `Prep: ${r.prepTime}`, r.cookTime && `Cook: ${r.cookTime}`, r.totalTime && `Total: ${r.totalTime}`].filter(Boolean);
  if (facts.length) out.push(...facts, "");
  const groups = (r.ingredientGroups ?? []).filter((g) => g.items?.length);
  if (groups.length) {
    out.push("INGREDIENTS");
    for (const g of groups) {
      if (g.name) out.push("", `${g.name}:`);
      for (const item of g.items) out.push(`- ${item}`);
    }
    out.push("");
  }
  const steps = (r.stepGroups ?? []).filter((g) => g.steps?.length);
  if (steps.length) {
    out.push("STEPS");
    let n = 0;
    for (const g of steps) {
      if (g.name) out.push("", `${g.name}:`);
      for (const step of g.steps) out.push(`${++n}. ${step}`, "");
    }
  }
  if (r.notes?.length) out.push("NOTES", ...r.notes.map((note) => `- ${note}`));
  return toDeviceText(out.join("\n"));
}

// The text split into the CookBook's pages: lines wrapped at 36 characters, 31 a page,
// exactly as the sketch's addWrapped() and loadRecipe() do it.
export function devicePages(text) {
  const lines = [];
  for (const para of text.split("\n")) {
    if (!para.length) {
      lines.push("");
      continue;
    }
    let line = "";
    for (let word of para.split(" ")) {
      if (!word) continue;
      while (word.length > CHARS_PER_LINE) {
        if (line) lines.push(line);
        line = "";
        lines.push(word.slice(0, CHARS_PER_LINE));
        word = word.slice(CHARS_PER_LINE);
      }
      if (!line) line = word;
      else if (line.length + 1 + word.length <= CHARS_PER_LINE) line += ` ${word}`;
      else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
  }
  if (!lines.length) lines.push("(empty file)");
  const pages = [];
  for (let i = 0; i < lines.length; i += LINES_PER_PAGE) pages.push(lines.slice(i, i + LINES_PER_PAGE));
  return pages;
}
export const pageCount = (text) => devicePages(text).length;

// The recipe's file name on the CookBook: made from its title the first time it's sent,
// then kept, so renaming the recipe updates the same file instead of adding another.
export function fileFor(recipe) {
  const names = readJson(FILES_KEY);
  if (names[recipe.id]) return names[recipe.id];
  const used = new Set([...Object.values(names), ...ble.files.keys()].map((f) => f.replace(/\.[^.]+$/, "").toLowerCase()));
  let base = String(recipe.title || "")
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/[ .]+/g, "_")
    .replace(/[^A-Za-z0-9_-]/g, "")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);
  if (!base) base = "recipe";
  let name = base;
  for (let n = 2; used.has(name.toLowerCase()); n++) name = base.slice(0, 32 - `_${n}`.length) + `_${n}`;
  return `${name}.txt`;
}
const rememberFile = (recipe, file) => writeJson(FILES_KEY, { ...readJson(FILES_KEY), [recipe.id]: file });

// "on" (the CookBook has this exact version), "changed" (an older version), "off" (not on it).
export function recipeStatus(recipe) {
  const file = readJson(FILES_KEY)[recipe.id];
  if (!file || !ble.files.has(file)) return "off";
  return ble.files.get(file) === fnv(cleanForDevice(recipeText(recipe))) ? "on" : "changed";
}

// The CookBook's files that aren't any of these recipes (sent from elsewhere, or the Welcome page).
export function otherFiles(recipes) {
  const names = readJson(FILES_KEY);
  const mine = new Set(recipes.map((r) => names[r.id]).filter(Boolean));
  return [...ble.files.keys()].filter((f) => !mine.has(f)).sort();
}

export async function sendRecipe(recipe) {
  const file = fileFor(recipe);
  await putFile(file, recipeText(recipe));
  rememberFile(recipe, file);
}

export async function removeRecipe(recipe) {
  const file = readJson(FILES_KEY)[recipe.id];
  if (file) await deleteFile(file);
}

export const prettyFile = (file) => file.replace(/\.[^.]+$/, "").replace(/_/g, " ");
