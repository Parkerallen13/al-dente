// Import a recipe from a file, read on this device with no AI: PDFs (PDF.js, with
// scanned pages read by Tesseract), Word files (Mammoth), saved web pages (their
// recipe card when they have one), plain text and Markdown, and photos (Tesseract).
// A web page's recipe card becomes a recipe right away; anything else goes to
// "Sort the lines" so you can mark the ingredients and steps.
import { app, toast, navigate, savePreview, onLeave } from "./core.js";

const PDFJS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
const PDF_WORKER = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
const MAMMOTH = "https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js";
const TESSERACT = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
export const FILE_TYPES = ".pdf,.docx,.html,.htm,.txt,.md,.markdown,.png,.jpg,.jpeg,.webp,.bmp,.gif,image/*";

const scripts = new Map();
function loadScript(src) {
  if (!scripts.has(src)) {
    scripts.set(src, new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      s.onerror = () => {
        scripts.delete(src);
        reject(new Error("A file reader didn't load. Check your internet connection and try again."));
      };
      document.head.append(s);
    }));
  }
  return scripts.get(src);
}

// ---------------------------------------------------------------------------
// PDFs: rebuild lines from the positioned pieces of text on each page.

function linesFromItems(items) {
  const lines = [];
  let cur = null;
  for (const it of items) {
    if (typeof it.str !== "string") continue;
    if (it.str === "") {
      if (it.hasEOL) cur = null;
      continue;
    }
    const x = it.transform[4];
    const y = it.transform[5];
    const h = Math.abs(it.height) || Math.abs(it.transform[3]) || 10;
    const part = { x, w: it.width || 0, s: it.str };
    if (cur && Math.abs(cur.y - y) <= h * 0.4) cur.parts.push(part);
    else {
      cur = { y, h, parts: [part] };
      lines.push(cur);
    }
    if (it.hasEOL) cur = null;
  }
  const out = [];
  let prev = null;
  for (const L of lines) {
    L.parts.sort((a, b) => a.x - b.x);
    let s = "";
    let endX = null;
    for (const p of L.parts) {
      if (endX !== null && p.x - endX > L.h * 0.2 && !s.endsWith(" ") && !p.s.startsWith(" ")) s += " ";
      s += p.s;
      endX = p.x + p.w;
    }
    s = s.replace(/\s+$/, "");
    if (!s.trim()) continue;
    if (prev && Math.abs(prev.y - L.y) > L.h * 1.9) out.push("");
    out.push(s);
    prev = L;
  }
  return out.join("\n");
}

async function readPdf(file, say) {
  await loadScript(PDFJS);
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER;
  const pdf = await window.pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = [];
  let weakest = 100;
  for (let p = 1; p <= pdf.numPages; p++) {
    say(`Reading page ${p} of ${pdf.numPages}…`);
    const page = await pdf.getPage(p);
    let text = linesFromItems((await page.getTextContent()).items);
    if (text.replace(/\s/g, "").length < 25) {
      // No real text: a scanned page, so read it as a picture.
      say(`Page ${p} is a scan, reading it as a picture…`);
      const vp = page.getViewport({ scale: 2.2 });
      const canvas = document.createElement("canvas");
      canvas.width = vp.width;
      canvas.height = vp.height;
      await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp }).promise;
      const r = await ocr(prepCanvas(canvas, 2400), say);
      text = r.text;
      weakest = Math.min(weakest, r.confidence);
    }
    pages.push(text);
  }
  return { text: pages.join("\n\n"), unsure: weakest < 75 };
}

// ---------------------------------------------------------------------------
// Photos and scanned pages: grayscale, stretch the contrast, then Tesseract.

function prepCanvas(src, maxSide) {
  const k = Math.min(1, maxSide / Math.max(src.width, src.height));
  const c = document.createElement("canvas");
  c.width = Math.round(src.width * k);
  c.height = Math.round(src.height * k);
  const g = c.getContext("2d", { willReadFrequently: true });
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(src, 0, 0, c.width, c.height);
  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) {
    const v = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) | 0;
    d[i] = v;
    hist[v]++;
  }
  // Stretch between the 1st and 99th percentile.
  const total = c.width * c.height;
  let lo = 0;
  let hi = 255;
  let acc = 0;
  for (let v = 0; v < 256; v++) if ((acc += hist[v]) >= total * 0.01) { lo = v; break; }
  acc = 0;
  for (let v = 255; v >= 0; v--) if ((acc += hist[v]) >= total * 0.01) { hi = v; break; }
  const span = Math.max(1, hi - lo);
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.max(0, Math.min(255, ((d[i] - lo) * 255 / span) | 0));
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  g.putImageData(img, 0, 0);
  return c;
}

let worker = null;
async function ocr(source, say) {
  await loadScript(TESSERACT);
  if (!worker) {
    say("Getting the text reader ready (first time only, about 10 MB)…");
    worker = window.Tesseract.createWorker("eng", 1, {
      logger: (m) => { if (m.status === "recognizing text") say(`Reading the text… ${Math.round(m.progress * 100)}%`); },
    });
  }
  const { data } = await (await worker).recognize(source);
  return { text: data.text, confidence: data.confidence };
}
function stopOcr() {
  worker?.then((w) => w.terminate()).catch(() => {});
  worker = null;
}

async function readImage(file, say) {
  say("Opening the photo…");
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(`Couldn't open ${file.name}. Try converting it to JPG first.`);
  }
  const r = await ocr(prepCanvas(bitmap, 2400), say);
  return { text: r.text, unsure: r.confidence < 75 };
}

// ---------------------------------------------------------------------------
// Saved web pages: the recipe card (schema.org Recipe) if there is one, else the text.

const decodeHtml = (s) => new DOMParser().parseFromString(String(s ?? ""), "text/html").body.textContent || "";
function findRecipe(d) {
  if (!d) return null;
  if (Array.isArray(d)) {
    for (const x of d) {
      const r = findRecipe(x);
      if (r) return r;
    }
    return null;
  }
  if (typeof d === "object") {
    const t = d["@type"];
    if (t === "Recipe" || (Array.isArray(t) && t.includes("Recipe"))) return d;
    if (d["@graph"]) return findRecipe(d["@graph"]);
  }
  return null;
}
function duration(v) {
  const m = /^P(?:\d+D)?T?(?:(\d+)H)?(?:(\d+)M)?/.exec(String(v || ""));
  if (!m) return "";
  const hrs = +m[1] || 0;
  const min = +m[2] || 0;
  return [hrs ? `${hrs} hr` : "", min ? `${min} min` : ""].filter(Boolean).join(" ");
}
// Steps as groups: a HowToSection starts a new named group.
function stepGroups(x, groups = [{ name: "", steps: [] }]) {
  if (!x) return groups;
  if (typeof x === "string") {
    for (const t of x.split(/\n+/)) {
      const s = decodeHtml(t).trim();
      if (s) groups.at(-1).steps.push(s);
    }
  } else if (Array.isArray(x)) x.forEach((y) => stepGroups(y, groups));
  else if (x["@type"] === "HowToSection") {
    groups.push({ name: decodeHtml(x.name || ""), steps: [] });
    stepGroups(x.itemListElement, groups);
  } else if (x.itemListElement) stepGroups(x.itemListElement, groups);
  else if (x.text) stepGroups(x.text, groups);
  else if (x.name) stepGroups(x.name, groups);
  return groups;
}
function recipeFromCard(r, file) {
  const yld = Array.isArray(r.recipeYield) ? r.recipeYield[0] : r.recipeYield;
  const image = [].concat(r.image ?? []).map((i) => (typeof i === "string" ? i : i?.url)).find(Boolean) ?? null;
  const author = [].concat(r.author ?? []).map((a) => (typeof a === "string" ? a : a?.name)).find(Boolean) ?? "";
  return {
    title: decodeHtml(r.name || file.name.replace(/\.[^.]+$/, "")),
    description: decodeHtml(r.description || ""),
    author: decodeHtml(author),
    source: { type: "website", url: null, name: file.name },
    image: /^https?:/.test(image ?? "") ? image : null,
    yield: yld ? decodeHtml(yld) : "",
    prepTime: duration(r.prepTime),
    cookTime: duration(r.cookTime),
    totalTime: duration(r.totalTime),
    ingredientGroups: [{ name: "", items: [].concat(r.recipeIngredient || []).map((i) => decodeHtml(i).trim()).filter(Boolean) }],
    stepGroups: stepGroups(r.recipeInstructions).filter((g) => g.steps.length),
    notes: [],
    tags: [],
    suggestedCategory: "",
    uncertain: [],
  };
}
function htmlText(doc) {
  doc.querySelectorAll("script,style,noscript,nav,header,footer,aside,form,iframe,svg,button,select,canvas,video,audio").forEach((n) => n.remove());
  const root = doc.querySelector("article") || doc.querySelector("main") || doc.body;
  let buf = "";
  const gap = (n) => {
    buf = buf.replace(/[ \t]+$/, "");
    if (!buf) return;
    const have = (buf.match(/\n*$/) || [""])[0].length;
    if (have < n) buf += "\n".repeat(n - have);
  };
  const BLOCK = /^(div|section|article|ul|ol|tr|table|blockquote|pre|figure|dl|dd|dt)$/;
  (function walk(n) {
    if (n.nodeType === 3) {
      buf += n.nodeValue.replace(/\s+/g, " ");
      return;
    }
    if (n.nodeType !== 1) return;
    const tag = n.tagName.toLowerCase();
    if (tag === "br") {
      buf = `${buf.replace(/[ \t]+$/, "")}\n`;
      return;
    }
    const lined = /^(p|h[1-6])$/.test(tag) ? 2 : tag === "li" || BLOCK.test(tag) ? 1 : 0;
    if (lined) gap(lined);
    n.childNodes.forEach(walk);
    if (lined) gap(lined);
  })(root);
  return buf.replace(/[ \t]*\n[ \t]*/g, "\n").trim();
}
function readHtml(html, file) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const card = findRecipe(JSON.parse(script.textContent));
      if (card) return { recipe: recipeFromCard(card, file) };
    } catch {
      // Not valid JSON; try the next one.
    }
  }
  return { text: htmlText(doc), title: doc.querySelector("h1")?.textContent.trim() || doc.title || "" };
}

// ---------------------------------------------------------------------------

// Returns { recipe } (ready to review) or { text, title?, unsure? } (to sort).
export async function readRecipeFile(file, say) {
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  if (["txt", "md", "markdown"].includes(ext)) return { text: await file.text() };
  if (["html", "htm"].includes(ext)) return readHtml(await file.text(), file);
  if (ext === "docx") {
    await loadScript(MAMMOTH);
    say("Reading the Word file…");
    return { text: (await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value };
  }
  if (ext === "doc" || ext === "pages") throw new Error("Old .doc and Apple Pages files can't be read. Save it as .docx or PDF and try that.");
  if (ext === "heic" || ext === "heif") throw new Error("HEIC photos can't be read here. Share or export the photo as a JPG and try that.");
  if (ext === "pdf") return readPdf(file, say);
  if (file.type.startsWith("image/") || ["png", "jpg", "jpeg", "webp", "bmp", "gif"].includes(ext)) return readImage(file, say);
  throw new Error(`.${ext} files can't be imported. Try a PDF, a photo, a Word file, a saved web page, or a .txt file.`);
}

// Reads the file, then opens the review screen or "Sort the lines".
export async function importFile(file, say = () => {}) {
  const result = await readRecipeFile(file, say);
  if (result.recipe) {
    savePreview(result.recipe);
    return navigate("/preview");
  }
  const text = String(result.text ?? "").replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!text) throw new Error("No text was found in this file.");
  sessionStorage.setItem("al-dente-gathered", JSON.stringify({ text, title: result.title ?? "", url: "", fileName: file.name, unsure: Boolean(result.unsure) }));
  navigate("/add/file/sort");
}

export function renderFileImport() {
  app.innerHTML = `
    <section class="screen">
      <header class="topbar"><a class="link" href="/add" data-link>Cancel</a><div class="topbar-title">Import a file</div></header>
      <div class="pad narrow grow">
        <div class="stack-sm"><h1 class="h1">Import a file</h1>
          <p class="muted">Read on this device, no AI needed. A saved web page with a recipe card comes in ready to review; anything else, you sort into ingredients and steps.</p></div>
        <label class="dropzone" id="file-drop">
          <span class="strong">Drop a file here, or tap to choose</span>
          <span class="hint">PDF · photos (JPG, PNG) · Word (.docx) · saved web pages (.html) · .txt · .md</span>
          <input type="file" id="file-in" accept="${FILE_TYPES}" hidden>
        </label>
        <p class="small muted" id="file-status" role="status" aria-live="polite"></p>
        <p class="hint">Photos and scanned PDFs are read by Tesseract, which downloads a few megabytes the first time. Printed text works best; handwriting usually needs fixing.</p>
      </div>
    </section>`;
  const drop = document.getElementById("file-drop");
  const input = document.getElementById("file-in");
  const status = document.getElementById("file-status");
  let busy = false;
  const go = async (files) => {
    if (busy || !files?.length) return;
    if (files.length > 1) toast("One file at a time. Importing the first one.");
    busy = true;
    drop.classList.add("drag");
    try {
      await importFile(files[0], (msg) => { status.textContent = msg; });
    } catch (err) {
      status.textContent = err.message || String(err);
    }
    busy = false;
    drop.classList.remove("drag");
  };
  input.addEventListener("change", () => {
    go([...input.files]);
    input.value = "";
  });
  const over = (e) => {
    e.preventDefault();
    drop.classList.add("drag");
  };
  const out = (e) => {
    e.preventDefault();
    if (!busy) drop.classList.remove("drag");
  };
  const dropped = (e) => {
    e.preventDefault();
    go([...(e.dataTransfer?.files ?? [])]);
  };
  // The whole window takes a drop, so missing the box doesn't open the file in the tab.
  window.addEventListener("dragover", over);
  window.addEventListener("dragleave", out);
  window.addEventListener("drop", dropped);
  onLeave(() => {
    window.removeEventListener("dragover", over);
    window.removeEventListener("dragleave", out);
    window.removeEventListener("drop", dropped);
    stopOcr();
  });
}
