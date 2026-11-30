// Importing without AI. The guided flows ask for the ingredients, then the steps, then
// the name; the video flow gathers a post's caption, on-screen text and narration,
// then lets you sort the lines. Simple rules do the rest. Photos and video frames are
// read on your device by Tesseract, an open-source text recognizer that loads from a
// CDN the first time it's used.
import { app, state, loadStatus, navigate, onLeave, alsoOnLeave, leave, esc, toast, downscaleImage, savePreview, SpeechRecognition } from "./core.js";
import { wireRecorder } from "./library.js";

const TESSERACT = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";

const PROMPTS = {
  photo: {
    ingredients: ["Scan the ingredients", "Take a photo of the ingredient list, or choose one. Get in close so the words fill the picture."],
    steps: ["Now scan the steps", "Take a photo of the method. Scan more pages if it carries on."],
    details: ["What's it called?", "Type the name, or scan it from the page."],
  },
  text: {
    ingredients: ["Paste the ingredients", "Any list works. If you paste the whole recipe here, Al Dente moves everything after “Method” or “Directions” to the steps."],
    steps: ["Now paste the steps", "Numbered or not, either works."],
    details: ["What's it called?", "Give it a name you'll recognize."],
  },
  voice: {
    ingredients: ["Say the ingredients", "Tap the microphone, then say each one with a pause in between, like “two cups flour” … “one egg”."],
    steps: ["Now say the steps", "Pause after each step. Each pause starts a new one."],
    details: ["What's it called?", "Type the name, or say it."],
  },
};
const ORDER = ["ingredients", "steps", "details"];
const PLACEHOLDERS = {
  ingredients: "2 cups flour\n1 tsp baking soda\n2 eggs",
  steps: "1. Heat the oven to 350°F.\n2. Whisk the flour and baking soda.",
};

export async function renderGuided(mode) {
  await loadStatus();
  const params = new URLSearchParams(location.search);
  const url = params.get("url");
  const draft = { ingredients: params.get("text") ?? "", steps: "", title: "", yield: "", totalTime: "" };
  let step = 0;

  const prompt = (part) => {
    const [heading, hint] = PROMPTS[mode][part];
    // Coming from a link that needed AI: the caption is the thing to paste.
    if (url && part === "ingredients") return ["Paste the caption or recipe", "That link needs AI to read, so paste its text here. Start with the ingredients."];
    return [heading, hint];
  };

  const captureHtml = (part) => {
    if (mode === "photo") {
      const label = part === "title" ? "Scan the name" : draft[part] ? "Scan another page" : "Take or choose a photo";
      return `<label class="btn self-start" id="scan-pick">${label}<input type="file" accept="image/*" id="scan-file" hidden></label>
        <p class="hint" id="scan-status" aria-live="polite"></p>`;
    }
    if (mode === "voice") {
      return `<div class="recorder">
        <button class="record" type="button" id="record" aria-pressed="false" aria-label="Start recording" ${SpeechRecognition ? "" : "disabled"}><span></span></button>
        <span class="h2" id="rec-clock">0:00</span>
        <span class="hint center" id="rec-hint">${SpeechRecognition ? "Tap to start. Each pause becomes a new line." : "This browser can't turn speech into text. Use Chrome, Edge or Safari, or type below."}</span>
      </div>`;
    }
    return `<button class="btn btn-sm self-start" type="button" id="paste">Paste from clipboard</button>`;
  };

  const draw = () => {
    // Moving between steps stops any dictation still running on the last one.
    if (mode === "voice") leave();
    const part = ORDER[step];
    const [heading, hint] = prompt(part);
    app.innerHTML = `
      <section class="screen">
        <header class="topbar">
          <a class="link" href="/add" data-link>Cancel</a>
          <div class="progress" aria-hidden="true">${ORDER.map((_, i) => `<span class="${i <= step ? "on" : ""}"></span>`).join("")}</div>
          <span class="small muted">${step + 1} of 3</span>
        </header>
        <form class="pad narrow grow" id="guided">
          <div class="stack-sm"><h1 class="h1">${heading}</h1><p class="muted">${esc(hint)}</p></div>
          ${part === "details" ? `
            <label class="field"><span class="label">Name</span><input class="input" name="title" value="${esc(draft.title)}" placeholder="Recipe name" required></label>
            ${mode === "photo" ? captureHtml("title") : ""}
            <div class="row">
              <label class="field grow"><span class="label">Servings</span><input class="input" name="yield" value="${esc(draft.yield)}" placeholder="4 servings"></label>
              <label class="field grow"><span class="label">Total time</span><input class="input" name="totalTime" value="${esc(draft.totalTime)}" placeholder="30 min"></label>
            </div>
            <p class="hint">${countsLine()}</p>`
          : `${captureHtml(part)}
            <label class="field"><span class="label">${part === "ingredients" ? "Ingredients" : "Steps"}</span>
              <textarea class="input" name="text" rows="10" placeholder="${PLACEHOLDERS[part]}">${esc(draft[part])}</textarea>
              <span class="hint">Fix anything that came out wrong. You can also type or paste here.</span></label>`}
          <span class="spacer"></span>
          <div class="row">
            ${step > 0 ? `<button class="btn" type="button" id="back">‹ Back</button>` : ""}
            <button class="btn btn-primary grow" type="submit">${part === "details" ? "Review recipe" : "Next ›"}</button>
          </div>
          ${state.ai ? `<a class="u small center" href="/add/${mode}${url ? `?url=${encodeURIComponent(url)}` : ""}" data-link>Or let AI read the whole thing at once</a>` : ""}
        </form>
      </section>`;
    wire(part);
  };

  // Keep whatever is on screen before moving between steps.
  const keep = (form) => {
    const f = Object.fromEntries(new FormData(form));
    if (ORDER[step] === "details") Object.assign(draft, { title: f.title.trim(), yield: f.yield.trim(), totalTime: f.totalTime.trim() });
    else draft[ORDER[step]] = f.text;
  };

  const wire = (part) => {
    const form = document.getElementById("guided");
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      keep(form);
      if (part === "ingredients") moveMethodToSteps(draft);
      if (part === "ingredients" && !draft.title) draft.title = guessTitle(draft);
      if (part !== "details") {
        step++;
        return draw();
      }
      finish();
    });
    document.getElementById("back")?.addEventListener("click", () => {
      keep(form);
      step--;
      draw();
    });
    document.getElementById("paste")?.addEventListener("click", async () => {
      try {
        const text = (await navigator.clipboard.readText()).trim();
        const box = form.elements.text;
        box.value = [box.value.trim(), text].filter(Boolean).join("\n");
      } catch {
        toast("Couldn't read the clipboard. Paste into the box instead.");
      }
    });
    if (mode === "voice" && SpeechRecognition && part !== "details") wireRecorder(form.elements.text, { perLine: true });
    document.getElementById("scan-file")?.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      e.target.value = "";
      if (!file) return;
      const status = document.getElementById("scan-status");
      const pick = document.getElementById("scan-pick");
      pick.classList.add("is-disabled");
      try {
        const text = await readPhoto(file, (msg) => { status.textContent = msg; });
        if (part === "details") {
          const firstLine = text.split("\n").map((l) => l.trim()).find((l) => l.length > 2) ?? "";
          form.elements.title.value = firstLine;
          status.textContent = firstLine ? "Got it. Fix the name if it's not quite right." : "Couldn't find any words. Try a closer photo, or type the name.";
        } else {
          // Ingredients are tidied as they arrive (bullets, misreads, blank lines); steps keep
          // their blank lines, which mark where one step ends.
          const scanned = part === "ingredients" ? text.split("\n").map((l) => fixScan(l.replace(BULLET, "").trim())).filter(Boolean).join("\n") : text.trim();
          const box = form.elements.text;
          box.value = [box.value.trim(), scanned].filter(Boolean).join(part === "ingredients" ? "\n" : "\n\n");
          status.textContent = text.trim() ? "Done. Check the text below, then scan another page or tap Next." : "Couldn't find any words. Try a closer, brighter photo.";
          pick.firstChild.textContent = "Scan another page";
        }
      } catch (err) {
        status.textContent = err.message;
      }
      pick.classList.remove("is-disabled");
    });
  };

  const countsLine = () => {
    const ingredients = parseIngredients(draft.ingredients).reduce((n, g) => n + g.items.length, 0);
    const steps = parseSteps(draft.steps, mode).length;
    return `Found ${ingredients} ingredient${ingredients === 1 ? "" : "s"} and ${steps} step${steps === 1 ? "" : "s"}. You can fix anything on the next screen.`;
  };

  const finish = () => {
    const steps = parseSteps(draft.steps, mode);
    const host = url ? new URL(url).hostname.replace(/^www\./, "") : null;
    const source =
      url ? { type: /instagram|tiktok|facebook|pinterest|youtube|youtu\.be|x\.com|twitter|threads|reddit/.test(host) ? "social" : "website", url, name: host }
      : mode === "voice" ? { type: "voice", url: null, name: null, transcript: [draft.ingredients, draft.steps].filter(Boolean).join("\n\n") }
      : { type: mode, url: null, name: null };
    savePreview({
      title: draft.title,
      description: "",
      author: "",
      source,
      image: null,
      yield: draft.yield,
      prepTime: "",
      cookTime: "",
      totalTime: draft.totalTime,
      ingredientGroups: parseIngredients(draft.ingredients),
      stepGroups: steps.length ? [{ name: "", steps }] : [],
      notes: [],
      tags: [],
      suggestedCategory: "",
      uncertain: [],
    });
    navigate("/preview");
  };

  onLeave(stopReader);
  draw();
}

// ---------------------------------------------------------------------------
// Reading text from photos and video frames, on this device.

// Tesseract runs in a web worker; one is started on first use and kept until you
// leave the screen. onProgress gets 0–1 while a picture is being read.
let reader = null;
let onProgress = () => {};

async function getReader() {
  if (!window.Tesseract) await loadScript(TESSERACT);
  reader ??= window.Tesseract.createWorker("eng", 1, {
    logger: (m) => { if (m.status === "recognizing text") onProgress(m.progress); },
  });
  return reader;
}

function stopReader() {
  reader?.then((w) => w.terminate()).catch(() => {});
  reader = null;
}

async function readPhoto(file, report) {
  report("Getting the text reader ready…");
  const worker = await getReader();
  const image = await downscaleImage(file, 2400);
  onProgress = (p) => report(`Reading the text… ${Math.round(p * 100)}%`);
  const { data } = await worker.recognize(image);
  return data.text;
}

// Reads the text shown on screen in a video: a frame about every second (at most 45),
// keeping lines Tesseract is confident about and dropping ones already seen, since a
// caption usually stays up for several frames.
async function readVideo(file, report, signal) {
  report("Getting the text reader ready…");
  const worker = await getReader();
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.src = URL.createObjectURL(file);
  try {
    await new Promise((resolve, reject) => {
      video.onloadeddata = resolve;
      video.onerror = () => reject(new Error("Couldn't open that video. Try an MP4 or MOV, like a screen recording."));
    });
    // Some recordings don't say how long they are until the browser seeks to the end.
    if (!Number.isFinite(video.duration)) {
      await new Promise((resolve) => {
        video.ondurationchange = () => Number.isFinite(video.duration) && resolve();
        video.currentTime = 1e9;
        setTimeout(resolve, 5000);
      });
      if (!Number.isFinite(video.duration)) throw new Error("Couldn't tell how long that video is. Try an MP4 or MOV, like a screen recording.");
    }
    const count = Math.min(45, Math.max(1, Math.floor(video.duration)));
    const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const kept = [];
    onProgress = () => {};
    for (let i = 0; i < count; i++) {
      if (signal?.aborted) break;
      report(`Reading the video… frame ${i + 1} of ${count}`);
      video.currentTime = Math.min(video.duration - 0.05, (i + 0.5) * (video.duration / count));
      await new Promise((resolve) => { video.onseeked = resolve; });
      canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
      const { data } = await worker.recognize(canvas.toDataURL("image/jpeg", 0.9));
      for (const line of data.lines) {
        const text = line.text.replace(/\s+/g, " ").trim();
        if (line.confidence < 60 || !/[a-z]{3}/i.test(text)) continue;
        // Text often appears a word at a time, so keep the fullest version of each line.
        const same = kept.findIndex((k) => similar(k, text));
        if (same < 0) kept.push(text);
        else if (text.length > kept[same].length) kept[same] = text;
      }
    }
    return kept.join("\n");
  } finally {
    URL.revokeObjectURL(video.src);
  }
}

// Two lines read from different frames count as the same if they're mostly alike.
function similar(a, b) {
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const [x, y] = [norm(a), norm(b)];
  if (!x || !y) return x === y;
  // One inside the other is the same line half-shown, unless it's much shorter ("salt" vs "salted butter").
  if ((x.includes(y) || y.includes(x)) && Math.min(x.length, y.length) >= Math.max(x.length, y.length) / 2) return true;
  const row = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= y.length; j++) {
      const next = Math.min(row[j] + 1, row[j - 1] + 1, prev + (x[i - 1] === y[j - 1] ? 0 : 1));
      prev = row[j];
      row[j] = next;
    }
  }
  return row[y.length] / Math.max(x.length, y.length) < 0.25;
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = () => reject(new Error("Couldn't load the text reader. Check your internet connection and try again."));
    document.head.append(script);
  });
}

// ---------------------------------------------------------------------------
// Turning text into ingredients and steps, with no AI. The guided prompts already
// say which text is which, so this only has to clean up and split.

const METHOD_HEADING = /^\s*(directions|method|instructions|preparation|steps)\s*:?\s*$/im;
// Bullets and checkboxes, including how scans often misread them ("«", "°", "»").
const BULLET = /^[\s•·▪●◦*–—«»°-]+|^[□▢☐○]\s*/u;
const NUMBERS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };

// "two and a half cups flour" → "2½ cups flour", so amounts scale like typed ones.
function spokenNumbers(line) {
  return line
    .replace(/^(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) and a half\b/i, (_, n) => `${NUMBERS[n.toLowerCase()]}½`)
    .replace(/^(?:a |one )?half(?: a| of a)?\b/i, "½")
    .replace(/^(?:a |one )?quarter(?: of a)?\b/i, "¼")
    .replace(/^three quarters?(?: of a)?\b/i, "¾")
    .replace(/^(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/i, (n) => String(NUMBERS[n.toLowerCase()]));
}

// Pasting the whole recipe into the ingredients box: whatever follows "Method" or
// "Directions" goes to the steps, if the steps are still empty.
function moveMethodToSteps(draft) {
  const m = draft.ingredients.match(METHOD_HEADING);
  if (!m || draft.steps.trim()) return;
  draft.steps = draft.ingredients.slice(m.index + m[0].length).trim();
  draft.ingredients = draft.ingredients.slice(0, m.index).trim();
  toast(`Moved everything after “${m[1]}” to the steps.`);
}

// A short first line with no amount, followed (after any "Ingredients" heading) by
// an ingredient with an amount, is probably the title.
function guessTitle(draft) {
  const lines = draft.ingredients.split("\n").map((l) => l.replace(BULLET, "").trim()).filter(Boolean);
  const next = lines.slice(1).find((l) => !/^(ingredients?|you('ll| will)? need)\s*:?$/i.test(l));
  if (next && lines[0].length <= 60 && !/\d/.test(lines[0]) && !/^ingredients?:?$/i.test(lines[0]) && /^[\d½¼¾⅓⅔]/.test(next)) {
    draft.ingredients = draft.ingredients.replace(/^\s*.*\S.*\n?/, "");
    return lines[0].replace(/:$/, "");
  }
  return "";
}

// Misreads that scans of recipes make often enough to fix automatically.
const fixScan = (line) =>
  line
    .replace(/\bthsp\b/gi, "tbsp")
    .replace(/(\d\s?)0z\b/g, "$1oz")
    .replace(/(\d\s?)I(bs?)\b/g, "$1l$2")
    .replace(/[\]|]/g, "l")
    .replace(/(\d)([a-z]{2,})/gi, "$1 $2");

export function parseIngredients(text) {
  const groups = [{ name: "", items: [] }];
  for (const raw of text.split(/\r?\n/)) {
    const line = fixScan(spokenNumbers(raw.replace(BULLET, "").replace(/\s+/g, " ").trim()));
    if (!line || /^(ingredients?|you('ll| will)? need)\s*:?$/i.test(line)) continue;
    // Sub-lists like "For the sauce:" become their own group.
    if ((/:$/.test(line) && line.length <= 40) || /^for the\b/i.test(line)) {
      groups.push({ name: line.replace(/:$/, ""), items: [] });
      continue;
    }
    const items = groups.at(-1).items;
    // A scan wraps long lines: "2 cups flour, sifted and" + "divided" is one ingredient.
    if (items.length && /([,(–-]|\b(and|or|of|to|for|with|plus))$/i.test(items.at(-1))) items[items.length - 1] += ` ${line}`;
    else items.push(line);
  }
  return groups.filter((g) => g.items.length);
}

export function parseSteps(text, mode = "text") {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim());
  // Dictated steps arrive one per pause, so each line is a step.
  if (mode === "voice") return lines.filter(Boolean).map((l) => `${l[0].toUpperCase()}${l.slice(1)}${/[.!?]$/.test(l) ? "" : "."}`);
  // Otherwise join wrapped lines back into paragraphs. A blank line, a number like
  // "2." or "Step 3", or a bullet starts a new step.
  const START = /^(?:step\s*)?\d{1,2}\s*[.):]\s*|^[•·▪●*–—-]\s+/i;
  const paragraphs = [];
  let current = "";
  for (const line of lines) {
    if (!line) {
      if (current) paragraphs.push(current);
      current = "";
    } else if (METHOD_HEADING.test(line)) {
      continue;
    } else if (START.test(line)) {
      if (current) paragraphs.push(current);
      current = line.replace(START, "");
    } else if (current.endsWith("-") && /^[a-z]/.test(line)) {
      current = current.slice(0, -1) + line;
    } else {
      current = current ? `${current} ${line}` : line;
    }
  }
  if (current) paragraphs.push(current);
  // One long paragraph with no numbers: one step per sentence.
  const steps = paragraphs.length === 1 ? paragraphs[0].split(/(?<=[.!?])\s+(?=[A-Z])/) : paragraphs;
  return steps.map((s) => s.trim()).filter(Boolean);
}

// ---------------------------------------------------------------------------
// From a video or social post. Gather the caption, the text shown in the video, and
// what's said, then sort every line into ingredient, step, or skip.

const EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu;
const INGREDIENTS_HEADING = /^(ingredients?|you('ll| will)? need|what you('ll)? need|shopping list)\b[\s:!.-]*$/i;
const STEPS_HEADING = /^(instructions?|directions?|method|steps?|how to( make)?( it)?|preparation)\b[\s:!.-]*$/i;
// Lines that are about the post, not the recipe.
const NOISE = /^(?:us customary|metric|\d(?:\/\d)?x|(?:de)?select all|cook mode|prevent your screen from going dark|jump to (?:recipe|video)|print(?: recipe)?|pin(?: recipe)?|rate (?:this )?recipe|(?:view )?shopping list|ingredient substitutions?)$|^[#@]|link in (my )?bio|follow (me|for|along)|save (this|it|for later)|\bcomment\b|tag (a|someone|your)|share (this|with)|https?:\/\/|\bdm\b|full recipe|recipe (below|in)|\b(like|likes|views)\b.*\d|^\d[\d.,]*[km]?\s+(likes|views|comments)/i;
const NUMBERED = /^(?:step\s*)?\d{1,2}\s*[.):]\s+/i;
const NOTES_HEADING = /^(?:recipe )?(?:notes?|tips?|nutrition(?: facts| information| info)?|equipment|storage|video)\b[\s:]*$/i;
const PAGE_END = /^(?:comments?|\d+ comments?|reviews?|leave a (?:comment|reply|review)|reader interactions|related(?: posts| recipes)?|more recipes|you (?:may|might) also like|did you make this)\b/i;

// A whole copied page: from the recipe card's "Ingredients" heading (the last one with
// steps after it, since blogs often have their own "Ingredients" section above the
// card) to where the comments start.
const plainLines = (text) => text.split(/\r?\n/).map((l) => l.replace(EMOJI, " ").replace(BULLET, "").replace(/\s+/g, " ").trim());
function pageStart(plain) {
  const heads = plain.flatMap((l, i) => (INGREDIENTS_HEADING.test(l) ? [i] : []));
  return heads.findLast((i) => plain.slice(i + 1).some((l) => STEPS_HEADING.test(l))) ?? heads[0] ?? 0;
}

export function trimPageText(text) {
  const lines = text.split(/\r?\n/);
  const plain = plainLines(text);
  const start = pageStart(plain);
  let end = plain.findIndex((l, i) => i > start && PAGE_END.test(l));
  if (end < 0) end = lines.length;
  return lines.slice(start, end).join("\n");
}

// A recipe card's name sits just above its servings, times and buttons: the nearest
// short line without numbers, a colon or a full stop.
function guessPageTitle(text) {
  const plain = plainLines(text);
  const start = pageStart(plain);
  for (let i = start - 1; i >= Math.max(0, start - 15); i--) {
    const l = plain[i];
    if (!l || l.length > 70 || /[\d:]|\.$/.test(l) || NOISE.test(l) || NOTES_HEADING.test(l) || INGREDIENTS_HEADING.test(l) || STEPS_HEADING.test(l) || !/[a-z]{3}/i.test(l)) continue;
    return l;
  }
  return "";
}

// In a copied recipe card, a short line with no amount at the top of the ingredients is
// a section name ("Crust"). When the list starts with one, later lines like it that come
// right before an amount ("Filling") are section names too. They get a colon, which
// makes them groups when the recipe is built.
function markSections(rows) {
  const sectionLike = (i) => rows[i]?.kind === "ingredient" && rows[i].line.length <= 30 && !/[\d,]/.test(rows[i].line) && AMOUNT.test(rows[i + 1]?.line ?? "") && rows[i + 1].kind === "ingredient";
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].kind !== "ingredient" || (i > 0 && rows[i - 1].kind === "ingredient")) continue;
    // The first line of a run of ingredients.
    if (!sectionLike(i)) continue;
    for (let j = i; j < rows.length && rows[j].kind === "ingredient"; j++) {
      if (sectionLike(j) && !/:$/.test(rows[j].line)) rows[j].line += ":";
    }
  }
  return rows;
}
const COOKING_VERB = /^(preheat|heat|add|mix|stir|whisk|combine|pour|place|put|bake|cook|boil|simmer|fry|saut[eé]|roast|grill|blend|fold|spread|let|remove|transfer|sprinkle|drizzle|season|serve|top|chop|slice|dice|mince|cut|toss|marinate|melt|beat|knead|roll|cover|chill|refrigerate|freeze|garnish|squeeze|drain|rinse|soak|bring|reduce|layer|assemble|wrap|flip|press|scoop|repeat|finish|start|then|next|once|while|after|in a|in the|toast|rub|scramble|whip|brush|grate|peel|crack)\b/i;
// On a web page, prose about the dish sits around the recipe; these verbs rarely start it.
const PAGE_VERB = /^(preheat|heat|add|mix|stir|whisk|combine|pour|bake|boil|simmer|fry|saut[eé]|roast|grill|blend|fold|spread|sprinkle|drizzle|season|chop|slice|dice|mince|toss|marinate|melt|beat|knead|chill|refrigerate|garnish|squeeze|drain|rinse|soak|bring|reduce|layer|rub|toast|scramble|whip|brush|grate|peel|crack)\b/i;
const AMOUNT = /^(?:[\d½¼¾⅓⅔⅛]|(?:a|an|one|two|three|four|five|six|half|a few)\s+(?:cups?|tbsp|tablespoons?|tsp|teaspoons?|pounds?|lbs?|ounces?|oz|grams?|g|cloves?|cans?|pinch(?:es)?|handfuls?|bunch(?:es)?|slices?|large|medium|small|of)\b)/i;

// Every line with a first guess at its kind. Headings like "Ingredients:" set the
// kind for the lines after them; amounts, numbers, and cooking verbs decide the rest.
// A web page's text (`page`) has paragraphs about the dish outside the recipe, so
// there only lines under a heading, numbered steps and amounts count.
export function sortLines(text, { page = false } = {}) {
  let section = null;
  const rows = text
    .split(/\r?\n/)
    .map((raw) => ({ raw, line: raw.replace(EMOJI, " ").replace(BULLET, "").replace(/\s+/g, " ").trim() }))
    .filter(({ line }) => /[a-z0-9½¼¾]/i.test(line))
    .map(({ raw, line }) => {
      const kind = (() => {
        if (INGREDIENTS_HEADING.test(line)) {
          section = "ingredient";
          return "skip";
        }
        if (STEPS_HEADING.test(line)) {
          section = "step";
          return "skip";
        }
        if (NOTES_HEADING.test(line)) {
          section = null;
          return "skip";
        }
        if (NOISE.test(line) || SERVINGS.test(line) || TIME.test(line)) return "skip";
        if (NUMBERED.test(line) || ((section || !page) && COOKING_VERB.test(line)) || (page && PAGE_VERB.test(line))) return "step";
        if (AMOUNT.test(line)) return section === "step" ? "step" : "ingredient";
        if (section) return section;
        return !page && line.length > 60 ? "step" : "skip";
      })();
      return { raw, line, kind };
    });
  return page ? markSections(rows) : rows;
}

// "Serves 4", "Makes 12 cookies", "Ready in 20 minutes": details for the last screen.
// They count at the start of a line or after a separator ("Serves 2 · Ready in 15 min"),
// so a step like "Cook for 10 minutes" isn't mistaken for the total time.
const SERVINGS = /(?:^|[·|•,]\s*)(?:(?:serves|servings|makes|yields?)\s*:?\s*(\d+(?:\s*(?:-|to)\s*\d+)?)|(\d+(?:\s*(?:-|to)\s*\d+)?)\s+servings\b)/i;
const TIME = /(?:^|[·|•,]\s*)(?:(?:total|prep|cook|active)(?:\s+time)?\s*:|(?:total|prep|cook|active)\s+time\b|ready in|takes|time\s*:)\s*(?:about|around|just|only|under)?\s*(\d+\s*(?:min|minutes|mins|hrs?|hours?))\b/i;

// The dish's name is usually the first line before the recipe starts, up to the hype
// after it. Emojis, dashes and exclamation marks tend to mark where the name ends.
function guessVideoTitle(lines) {
  const first = lines.findIndex((l) => l.kind !== "skip");
  for (const { raw, line } of first < 0 ? lines : lines.slice(0, first)) {
    if (NOISE.test(line) || INGREDIENTS_HEADING.test(line) || STEPS_HEADING.test(line) || SERVINGS.test(line) || TIME.test(line)) continue;
    const name = raw
      .split(/[\p{Extended_Pictographic}]+|\s[|–—-]\s|[!?.]+(?:\s|$)|:\s/u)
      .map((part) => part.replace(EMOJI, "").replace(/\s+/g, " ").trim())
      .find((part) => /[a-z]{3}/i.test(part));
    if (name && name.length <= 70) return name;
  }
  return "";
}

function guessDetails(lines) {
  const servings = lines.map((l) => l.line.match(SERVINGS)).find(Boolean);
  const times = lines.map((l) => l.line.match(TIME)).filter(Boolean);
  // The total time if the recipe gives one, not the prep time.
  const time = times.find((m) => /total|ready/i.test(m[0])) ?? times[0];
  return { yield: servings ? `${servings[1] ?? servings[2]} servings` : "", totalTime: time?.[1] ?? "" };
}

const KINDS = [["ingredient", "Ingredient"], ["step", "Step"], ["skip", "Skip"]];

// `fromPage`: a web page with no recipe card. The server sent back its text, so this
// starts on sorting, with the page's title and photo kept.
// `fromFile`: text read from an imported file (fileimport.js), also starting on sorting.
export async function renderVideo({ fromPage = false, fromFile = false } = {}) {
  await loadStatus();
  const params = new URLSearchParams(location.search);
  const draft = { url: params.get("url") ?? "", text: params.get("text") ?? "", lines: null, sortedFrom: null, title: "", image: null, yield: "", totalTime: "" };
  if (fromPage || fromFile || params.has("gathered")) {
    try {
      Object.assign(draft, JSON.parse(sessionStorage.getItem("al-dente-gathered")) ?? {});
    } catch {
      // Nothing stored; start from an empty box.
    }
  }
  let step = (fromPage || fromFile) && draft.text ? 1 : 0;

  const header = () => `<header class="topbar">
      <a class="link" href="/add" data-link>Cancel</a>
      <div class="progress" aria-hidden="true">${[0, 1, 2].map((i) => `<span class="${i <= step ? "on" : ""}"></span>`).join("")}</div>
      <span class="small muted">${step + 1} of 3</span>
    </header>`;
  const counts = () => {
    const n = (kind) => draft.lines.filter((l) => l.kind === kind).length;
    return `${n("ingredient")} ingredients · ${n("step")} steps · ${n("skip")} skipped`;
  };

  const draw = () => {
    // Moving between steps stops any reading or listening still going on the last one.
    leave();
    if (step === 0) drawGather();
    else if (step === 1) drawSort();
    else drawDetails();
  };

  const drawGather = () => {
    // A web page that blocks apps: the cook copies the page and pastes it.
    const pageSource = `<div class="source-option">
          <span class="row-title">Copy the whole page</span>
          <span class="row-sub">Open the page, select everything (⌘A or Ctrl+A on a computer; on a phone, press and hold the text, then tap Select All), copy it, then paste it here. Al Dente skips what comes before the ingredients and after the steps.</span>
          <div class="row row-wrap">
            ${draft.url ? `<a class="btn btn-sm" href="${esc(draft.url)}" target="_blank" rel="noopener">Open the page ↗</a>` : ""}
            <button class="btn btn-sm" type="button" id="paste">Paste</button>
          </div>
        </div>`;
    app.innerHTML = `<section class="screen">${header()}
      <form class="pad narrow grow" id="video-form">
        <div class="stack-sm"><h1 class="h1">${fromPage ? "Copy the recipe from the page" : "Gather the recipe"}</h1><p class="muted">${fromPage ? "Some sites don't let apps read them, but you can copy them yourself." : "Use any or all of these. Everything lands in the box at the bottom."}</p></div>
        <label class="field"><span class="label">Link to the ${fromPage ? "page" : "post"} (optional)</span><input class="input" name="url" type="url" value="${esc(draft.url)}" placeholder="${fromPage ? "https://" : "https://www.instagram.com/reel/…"}"></label>
        ${fromPage ? pageSource : `<div class="source-option">
          <span class="row-title">The caption</span>
          <span class="row-sub">Copy it from the post, or take a screenshot of it.</span>
          <div class="row row-wrap"><button class="btn btn-sm" type="button" id="paste">Paste the caption</button>
            <label class="btn btn-sm" id="shot-pick">Scan a screenshot<input type="file" accept="image/*" id="shot-file" hidden></label></div>
        </div>
        <div class="source-option">
          <span class="row-title">Text in the video</span>
          <span class="row-sub">Save the video, or screen-record it, then choose it here. Al Dente reads the words shown on screen.</span>
          <label class="btn btn-sm self-start" id="video-pick">Choose the video<input type="file" accept="video/*" id="video-file" hidden></label>
          <video class="video-preview" id="video-preview" controls playsinline hidden></video>
        </div>
        <div class="source-option">
          <span class="row-title">What they say</span>
          <span class="row-sub">Tap the microphone, then play the video out loud. If nothing comes through, play it on another device nearby.</span>
          <div class="recorder">
            <button class="record" type="button" id="record" aria-pressed="false" aria-label="Start listening" ${SpeechRecognition ? "" : "disabled"}><span></span></button>
            <span class="h2" id="rec-clock">0:00</span>
            <span class="hint center" id="rec-hint">${SpeechRecognition ? "Each pause becomes a new line." : "This browser can't turn speech into text. Use Chrome, Edge or Safari."}</span>
          </div>
        </div>`}
        <p class="hint" id="gather-status" aria-live="polite"></p>
        <label class="field"><span class="label">${fromPage ? "The page's text" : "Everything so far"}</span>
          <textarea class="input" name="text" rows="9" placeholder="${fromPage ? "Paste the page here." : "The caption, on-screen text and what's said show up here. Edit freely."}">${esc(draft.text)}</textarea></label>
        <span class="spacer"></span>
        <button class="btn btn-primary" type="submit">Next: sort the lines ›</button>
        ${state.ai && draft.url && !fromPage ? `<a class="u small center" href="/add/link?url=${encodeURIComponent(draft.url)}" data-link>Or let AI read the post</a>` : ""}
      </form>
    </section>`;

    const form = document.getElementById("video-form");
    const box = form.elements.text;
    const status = document.getElementById("gather-status");
    // The input event keeps the recorder's copy of the text in step, so speech adds to it.
    const add = (text, separator = "\n") => {
      if (!text.trim()) return;
      box.value = [box.value.trim(), text.trim()].filter(Boolean).join(separator);
      box.dispatchEvent(new Event("input"));
    };
    const busy = (on) => ["shot-pick", "video-pick"].forEach((id) => document.getElementById(id)?.classList.toggle("is-disabled", on));
    let abort = null;

    if (SpeechRecognition && !fromPage) wireRecorder(box, { perLine: true });
    alsoOnLeave(() => {
      abort?.abort();
      stopReader();
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      draft.url = form.elements.url.value.trim();
      draft.text = box.value;
      if (!sortLines(draft.text).length) return toast("Add the caption, some on-screen text, or what's said first.");
      step = 1;
      draw();
    });
    document.getElementById("paste").addEventListener("click", async () => {
      try {
        add(await navigator.clipboard.readText(), "\n\n");
      } catch {
        toast("Couldn't read the clipboard. Paste into the box instead.");
      }
    });
    document.getElementById("shot-file")?.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      e.target.value = "";
      if (!file) return;
      busy(true);
      try {
        const text = await readPhoto(file, (msg) => { status.textContent = msg; });
        add(text, "\n\n");
        status.textContent = text.trim() ? "Added the screenshot's text below." : "Couldn't find any words in that screenshot.";
      } catch (err) {
        status.textContent = err.message;
      }
      busy(false);
    });
    document.getElementById("video-file")?.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      e.target.value = "";
      if (!file) return;
      const preview = document.getElementById("video-preview");
      preview.src = URL.createObjectURL(file);
      preview.hidden = false;
      busy(true);
      abort = new AbortController();
      try {
        const text = await readVideo(file, (msg) => { status.textContent = msg; }, abort.signal);
        add(text, "\n\n");
        status.textContent = text.trim() ? "Added the text from the video below. You can play it here while the microphone listens." : "Didn't find any readable text in the video. Try the caption or what's said.";
      } catch (err) {
        if (!abort.signal.aborted) status.textContent = err.message;
      }
      busy(false);
    });
  };

  const drawSort = () => {
    if (draft.sortedFrom !== draft.text) {
      draft.lines = sortLines(fromPage ? trimPageText(draft.text) : draft.text, { page: fromPage });
      draft.sortedFrom = draft.text;
    }
    app.innerHTML = `<section class="screen">${header()}
      <div class="pad narrow grow">
        <div class="stack-sm"><h1 class="h1">Sort the lines</h1><p class="muted">${fromPage ? "This page has no recipe card, so here's its text with a first guess at each line. Tap to fix any line." : fromFile ? `Here's the text from ${esc(draft.fileName || "your file")}, with a first guess at each line. Tap to fix any line.` : "Al Dente made a first guess. Tap to fix any line."} Skipped lines are left out.</p></div>
        ${fromFile && draft.unsure ? `<p class="unsure">The text reader wasn't very sure about this one. Check the lines, and fix any words on the review screen.</p>` : ""}
        <p class="small strong" id="sort-count">${counts()}</p>
        <div class="sort-list" id="sort-list">
          ${draft.lines.map((l, i) => `<div class="sort-row is-${l.kind}" data-i="${i}">
            <p class="sort-text">${esc(l.line)}</p>
            <div class="seg seg-sm" role="group" aria-label="Sort this line">
              ${KINDS.map(([kind, label]) => `<button type="button" data-kind="${kind}" class="${l.kind === kind ? "is-active" : ""}" aria-pressed="${l.kind === kind}">${label}</button>`).join("")}
            </div></div>`).join("")}
        </div>
        <span class="spacer"></span>
        <div class="row">
          <button class="btn" type="button" id="back">‹ Back</button>
          <button class="btn btn-primary grow" type="button" id="next">Next ›</button>
        </div>
      </div>
    </section>`;
    document.getElementById("sort-list").addEventListener("click", (e) => {
      const button = e.target.closest("[data-kind]");
      if (!button) return;
      const row = button.closest(".sort-row");
      const line = draft.lines[Number(row.dataset.i)];
      line.kind = button.dataset.kind;
      row.className = `sort-row is-${line.kind}`;
      row.querySelectorAll("[data-kind]").forEach((b) => {
        b.classList.toggle("is-active", b === button);
        b.setAttribute("aria-pressed", b === button);
      });
      document.getElementById("sort-count").textContent = counts();
    });
    document.getElementById("back").addEventListener("click", () => { step = 0; draw(); });
    document.getElementById("next").addEventListener("click", () => {
      if (!draft.lines.some((l) => l.kind !== "skip")) return toast("Mark at least one line as an ingredient or a step.");
      if (!draft.title) draft.title = fromPage ? guessPageTitle(draft.text) : guessVideoTitle(draft.lines);
      const found = guessDetails(fromPage ? sortLines(draft.text, { page: true }) : draft.lines);
      draft.yield ||= found.yield;
      draft.totalTime ||= found.totalTime;
      step = 2;
      draw();
    });
  };

  const drawDetails = () => {
    app.innerHTML = `<section class="screen">${header()}
      <form class="pad narrow grow" id="details">
        <div class="stack-sm"><h1 class="h1">What's it called?</h1><p class="muted">Give it a name you'll recognize.</p></div>
        <label class="field"><span class="label">Name</span><input class="input" name="title" value="${esc(draft.title)}" placeholder="Recipe name" required></label>
        <div class="row">
          <label class="field grow"><span class="label">Servings</span><input class="input" name="yield" value="${esc(draft.yield)}" placeholder="4 servings"></label>
          <label class="field grow"><span class="label">Total time</span><input class="input" name="totalTime" value="${esc(draft.totalTime)}" placeholder="30 min"></label>
        </div>
        <p class="hint">${counts()}. You can fix anything on the next screen.</p>
        <span class="spacer"></span>
        <div class="row">
          <button class="btn" type="button" id="back">‹ Back</button>
          <button class="btn btn-primary grow" type="submit">Review recipe</button>
        </div>
      </form>
    </section>`;
    const form = document.getElementById("details");
    const keep = () => Object.assign(draft, { title: form.elements.title.value.trim(), yield: form.elements.yield.value.trim(), totalTime: form.elements.totalTime.value.trim() });
    document.getElementById("back").addEventListener("click", () => { keep(); step = 1; draw(); });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      keep();
      const pick = (kind) => draft.lines.filter((l) => l.kind === kind).map((l) => l.line);
      // A short step line ending in a colon ("For the sauce:") starts a new group of steps.
      const stepGroups = [{ name: "", steps: [] }];
      for (const line of pick("step").map((s) => s.replace(NUMBERED, "")).filter(Boolean)) {
        if (/:$/.test(line) && line.length <= 40) stepGroups.push({ name: line.slice(0, -1), steps: [] });
        else stepGroups.at(-1).steps.push(line[0].toUpperCase() + line.slice(1));
      }
      let host = null;
      try {
        host = draft.url ? new URL(draft.url).hostname.replace(/^www\./, "") : null;
      } catch {
        // Not a full link; keep the recipe without one.
      }
      savePreview({
        title: draft.title,
        description: "",
        author: "",
        source: fromFile ? { type: "text", url: null, name: draft.fileName || "File" } : { type: fromPage ? "website" : "social", url: host ? draft.url : null, name: host ?? "Video" },
        image: draft.image ?? null,
        yield: draft.yield,
        prepTime: "",
        cookTime: "",
        totalTime: draft.totalTime,
        ingredientGroups: parseIngredients(pick("ingredient").join("\n")),
        stepGroups: stepGroups.filter((g) => g.steps.length),
        notes: [],
        tags: [],
        suggestedCategory: "",
        uncertain: [],
      });
      navigate("/preview");
    });
  };

  draw();
}
