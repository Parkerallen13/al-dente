// Reading a recipe from a web page without AI, for pages that don't publish
// schema.org JSON-LD (lib/extract.js reads that first). Three readers, most exact first:
//
//   1. schema.org microdata: itemprop="recipeIngredient" and friends, used by older sites.
//   2. Recipe cards: WordPress plugins such as WP Recipe Maker, Tasty Recipes and
//      Mediavine Create wrap the ingredients and instructions in elements whose class
//      says so ("wprm-recipe-ingredients-container", "tasty-recipes-instructions").
//   3. The page's layout: an "Ingredients" heading followed by a list, then a
//      "Directions" or "Method" heading followed by steps. Small blogs, Substack
//      posts and hand-written pages usually look like this.
//
// When none of them finds both ingredients and steps, pageLines() gives the page's
// text, trimmed to where the recipe seems to start, so the app can ask the cook to
// sort the lines instead.
import * as cheerio from "cheerio";

const ING_HEAD = /^(?:the\s+)?(?:ingredients?|ingredient list|what you(?:'|’)?ll need|you(?:'|’)?ll need|you will need|what you need|shopping list)\b\s*:?$/i;
const STEP_HEAD = /^(?:the\s+)?(?:instructions?|directions?|method|steps?|preparation|prep(?:aration)? steps|how to make(?: it)?|how to make (?:the|this) .{1,40}|procedure|to make)\b\s*:?$/i;
// Sections after the recipe. "Notes" ends the steps; the rest end the recipe area.
const STOP_HEAD = /^(?:recipe\s+)?(?:notes?|cook'?s notes?|tips?(?: and tricks| & tricks)?|nutrition(?: facts| information| info)?|equipment|storage|storing|faqs?|frequently asked questions|variations?|substitutions?|comments?|reviews?|leave a (?:comment|reply|review)|reader interactions|related(?: posts| recipes)?|more recipes|you (?:may|might) also like|did you make this|video|watch how to make)\b/i;
const PAGE_END = /^(?:comments?|reviews?|leave a (?:comment|reply|review)|reader interactions|related(?: posts| recipes)?|more recipes|you (?:may|might) also like|\d+ comments?|share this|subscribe)\b/i;
const STEP_LABEL = /^step\s*\d{1,2}\s*[.:)-]?\s*$/i;
const GROUP_NAME = /^for (?:the|a|serving)\b/i;
const QTY = /^(?:[\d½¼¾⅓⅔⅛⅜⅝⅞]|(?:a|an|one|two|three|four|five|six|half|a few|a pinch|pinch|handful|dash)\b)/i;
const NUMBERING = /^(?:step\s*\d{1,2}\s*[.):-]?|\d{1,2}\s*[.)])\s*/i;
const CHECKBOX = /[▢☐□✓✔◻️⬜]/g;
// The blogger signing off: the recipe is over.
const SIGNOFF = /^(?:i hope|hope you|enjoy\b|let me know|posted by|happy (?:cooking|baking)|bon app[eé]tit|thanks for|thank you for|if you (?:make|try)|pin (?:it|this)|print (?:recipe|this)|xo\b|love,|cheers\b|filed under|tags?:|categories:)/i;

const SKIP = [
  "script", "style", "noscript", "svg", "iframe", "template", "nav", "form", "button", "select", "textarea", "figure", "picture", "video",
  // Sidebars, except the ones some sites put the ingredients in (King Arthur).
  'aside:not([class*="ingredient"]):not([class*="instruction"]):not([class*="recipe"])',
  "body > header", "body > footer", "[role=banner]", "[role=navigation]", "[role=contentinfo]", "header:has(nav)",
  // Text only for screen readers repeats what's on screen ("15 minutes minutes").
  "[hidden]", ".screen-reader-text", ".sr-only", ".visually-hidden", "#comments", ".comments-area", ".comment-list", ".sharedaddy", ".jp-relatedposts",
].join(", ");
// Buttons and toggles that recipe cards label with plain text.
const CONTROL = /^(?:(?:de)?select all|us customary|metric|\d(?:\/\d)?x|cook mode|prevent your screen from going dark|jump to (?:recipe|video)|print(?: recipe)?|pin(?: recipe)?|save(?: recipe)?|rate(?: this recipe)?|on|off|(?:view |add to )?(?:my )?shopping list|ingredient substitutions?|(?:view |see )?nutrition(?:al)?(?: info| information| facts)?)$/i;
const INLINE = new Set(["a", "abbr", "b", "bdi", "bdo", "cite", "code", "data", "del", "dfn", "em", "font", "i", "img", "input", "ins", "kbd", "label", "mark", "q", "s", "samp", "small", "span", "strong", "sub", "sup", "time", "u", "var", "wbr", "br"]);

// ---------------------------------------------------------------------------
// The page as a flat list of headings, list items and lines of text.

const clean = (s) => s.replace(CHECKBOX, "").replace(/[\s ]+/g, " ").trim();

function textOf(node) {
  let out = "";
  const walk = (n) => {
    if (n.type === "text") out += n.data;
    else if (n.type === "tag") {
      if (n.name === "br") out += "\n";
      else if (INLINE.has(n.name)) n.children?.forEach(walk);
      else {
        out += "\n";
        n.children?.forEach(walk);
        out += "\n";
      }
    }
  };
  walk(node);
  return out;
}

function linearize($, root) {
  const blocks = [];
  const push = (kind, text, extra = {}) => {
    const t = clean(text);
    if (t && /[a-z0-9½¼¾]/i.test(t)) blocks.push({ kind, text: t, ...extra });
  };
  const lines = (text, kind, extra) => text.split("\n").forEach((line) => push(kind, line, extra));

  const visit = (el) => {
    let run = "";
    const flush = () => {
      lines(run, "para");
      run = "";
    };
    for (const node of el.children ?? []) {
      if (node.type === "text") {
        run += node.data;
        continue;
      }
      if (node.type !== "tag") continue;
      const tag = node.name;
      if (tag === "br") run += "\n";
      else if (INLINE.has(tag)) run += textOf(node);
      else {
        flush();
        if (/^h[1-6]$/.test(tag)) push("heading", textOf(node).replace(/\n/g, " "), { level: Number(tag[1]) });
        else if (tag === "li") {
          const item = $(node).clone();
          item.find("ul, ol").remove();
          push("item", textOf(item[0]).replace(/\n/g, " "), { ordered: node.parent?.name === "ol" });
          $(node).children("ul, ol").each((_, list) => visit(list));
        } else if (tag === "p" || tag === "dt" || tag === "dd" || tag === "pre" || tag === "blockquote") {
          // A short line that's all bold reads as a heading ("For the sauce:").
          const text = textOf(node);
          const bold = $(node).children("strong, b").text().trim();
          if (bold && clean(bold) === clean(text) && clean(text).length <= 50) push("label", text.replace(/\n/g, " "));
          else lines(text, "para");
        } else if (tag === "tr") push("para", $(node).children("td, th").toArray().map((c) => textOf(c)).join(" "));
        else visit(node);
      }
    }
    flush();
  };
  visit(root);
  // Lines that say "Ingredients", "Directions", "Notes" act as headings whatever their tag.
  for (const b of blocks) {
    if (b.kind !== "heading" && b.text.length <= 50 && (ING_HEAD.test(b.text) || STEP_HEAD.test(b.text) || STOP_HEAD.test(b.text))) b.kind = "label";
  }
  return blocks;
}

const isHead = (b) => b.kind === "heading" || b.kind === "label";

// ---------------------------------------------------------------------------
// Turning a run of blocks into groups of ingredients or steps.

function finish(groups, kind) {
  // A section with a real list ignores its loose paragraphs (intros, tips, serving notes).
  const listed = groups.some((g) => g.entries.some((e) => e.fromList));
  return groups
    .map((g) => {
      const entries = g.entries.filter((e) => e.fromList || !listed).map((e) => (kind === "step" ? e.text.replace(NUMBERING, "") : e.text)).filter(Boolean);
      return { name: g.name, [kind === "step" ? "steps" : "items"]: entries };
    })
    .filter((g) => (g.steps ?? g.items).length);
}

// A recipe card's own container: every heading inside it names a group.
function groupsIn(blocks, kind) {
  const groups = [{ name: "", entries: [] }];
  for (const b of blocks) {
    if (ING_HEAD.test(b.text) || STEP_HEAD.test(b.text) || STEP_LABEL.test(b.text)) continue;
    if (CONTROL.test(b.text)) continue;
    const started = groups.some((g) => g.entries.length);
    if (isHead(b)) {
      if (STOP_HEAD.test(b.text)) {
        if (started) break;
        continue;
      }
      groups.push({ name: b.text.replace(/:$/, ""), entries: [] });
    } else groups.at(-1).entries.push({ text: b.text, fromList: b.kind === "item" });
  }
  return finish(groups, kind);
}

// After an "Ingredients" or "Directions" heading, up to where the section ends.
function collect(blocks, start, kind) {
  const head = blocks[start];
  const level = head.kind === "heading" ? head.level : 7;
  const groups = [{ name: "", entries: [] }];
  let prose = 0;
  let numbered = false;
  let i = start + 1;
  for (; i < blocks.length; i++) {
    const b = blocks[i];
    const t = b.text;
    if (CONTROL.test(t)) continue;
    const started = groups.some((g) => g.entries.length);
    if (b.kind !== "item" && SIGNOFF.test(t)) break;
    if (kind === "ingredient" && STEP_HEAD.test(t) && t.length <= 50) break;
    if (isHead(b) && STOP_HEAD.test(t)) {
      if (started) break;
      continue;
    }
    if (ING_HEAD.test(t)) {
      if (kind === "step") break;
      continue;
    }
    if (STEP_LABEL.test(t)) continue;
    if (isHead(b)) {
      // A smaller heading, or one like "For the sauce:", is a part of the recipe;
      // anything else at the same level or above ends the section.
      const part = GROUP_NAME.test(t) || (/:$/.test(t) && t.length <= 40) || (b.kind === "heading" ? b.level > level : level < 7);
      if (!part || t.length > 60) break;
      groups.push({ name: t.replace(/:$/, ""), entries: [] });
      continue;
    }
    if (kind === "ingredient" && b.kind === "para" && (t.length > 110 || (/[.!?]$/.test(t) && t.length > 60 && !QTY.test(t)))) {
      // Prose: a sentence or two about the ingredients is fine; a run of it means the list is over.
      if (++prose >= 3 && groups.some((g) => g.entries.length)) break;
      continue;
    }
    prose = 0;
    // Numbered steps written as paragraphs: the first unnumbered one after them is the blog again.
    if (kind === "step" && b.kind === "para") {
      if (NUMBERING.test(t)) numbered = true;
      else if (numbered) break;
    }
    groups.at(-1).entries.push({ text: t, fromList: b.kind === "item" });
  }
  return { groups: finish(groups, kind), end: i };
}

function byLayout(blocks) {
  let best = null;
  blocks.forEach((b, start) => {
    if (!(isHead(b) && ING_HEAD.test(b.text))) return;
    const ing = collect(blocks, start, "ingredient");
    const items = ing.groups.flatMap((g) => g.items);
    if (items.length < 2) return;
    const stepStart = blocks.findIndex((s, j) => j >= ing.end && isHead(s) && STEP_HEAD.test(s.text));
    const nextIng = blocks.findIndex((s, j) => j > start && isHead(s) && ING_HEAD.test(s.text));
    const steps = stepStart >= 0 && (nextIng < 0 || stepStart < nextIng) ? collect(blocks, stepStart, "step").groups : [];
    const count = steps.flatMap((g) => g.steps).length;
    const score = items.filter((t) => QTY.test(t)).length * 2 + items.length + Math.min(count, 20) * 1.5;
    if (count && (!best || score > best.score)) best = { score, ingredientGroups: ing.groups, stepGroups: steps };
  });
  return best;
}

// ---------------------------------------------------------------------------
// Readers

function byMicrodata($) {
  const scope = $('[itemtype*="schema.org/Recipe" i]').first();
  if (!scope.length) return null;
  // Only properties that belong to the recipe, not to a nested author or review.
  const own = (prop) => scope.find(`[itemprop~="${prop}"]`).filter((_, el) => $(el).parent().closest("[itemscope]")[0] === scope[0] || $(el).closest("[itemscope]")[0] === scope[0]);
  const value = (el) => clean($(el).attr("content") ?? $(el).attr("datetime") ?? textOf(el));
  const items = [...own("recipeIngredient").toArray(), ...own("ingredients").toArray()].map((el) => value(el)).filter(Boolean);
  const steps = own("recipeInstructions").toArray().flatMap((el) => {
    const blocks = linearize($, el);
    return blocks.length ? blocks.filter((b) => !isHead(b)).map((b) => b.text.replace(NUMBERING, "")) : [value(el)];
  }).filter(Boolean);
  const first = (prop) => {
    const el = own(prop).first();
    return el.length ? value(el[0]) : "";
  };
  const image = own("image").first();
  const author = own("author").first();
  return {
    title: first("name"),
    author: author.length ? clean(author.find('[itemprop="name"]').first().text() || author.attr("content") || textOf(author[0])) : "",
    description: first("description"),
    yield: first("recipeYield"),
    prepTime: first("prepTime"),
    cookTime: first("cookTime"),
    totalTime: first("totalTime"),
    image: image.attr("src") ?? image.attr("content") ?? image.attr("href") ?? null,
    ingredientGroups: items.length ? [{ name: "", items }] : [],
    stepGroups: steps.length ? [{ name: "", steps }] : [],
  };
}

const ING_CLASS = /ingredient/i;
const STEP_CLASS = /instruction|direction|method|preparation|recipe[-_]steps/i;

// The element whose class or id names the part and that holds the most entries.
// Ties go to the outermost one, so its group headings come along. Whole-page
// wrappers don't count (WordPress puts words like "ingredient" on <body>), and
// neither does anything wrapping `avoid`, the other part of the card.
function cardPart($, pattern, kind, avoid = null) {
  let best = null;
  $("[class], [id]").each((_, el) => {
    if (["html", "body", "main", "article"].includes(el.name)) return;
    const name = `${$(el).attr("class") ?? ""} ${$(el).attr("id") ?? ""}`;
    if (!pattern.test(name)) return;
    if (avoid && (el === avoid || $(el).find(avoid).length)) return;
    // Lists usually; some sites (Food Network) put each entry in a paragraph.
    const count = $(el).find("li").length || $(el).find("p").length;
    if (count > 100) return;
    if (count >= (kind === "step" ? 1 : 2) && (!best || count > best.count)) best = { el, count };
  });
  return best?.el ?? null;
}

function cardParts($) {
  let steps = cardPart($, STEP_CLASS, "step");
  const ingredients = cardPart($, ING_CLASS, "ingredient", steps);
  if (steps && ingredients && $(steps).find(ingredients).length) steps = cardPart($, STEP_CLASS, "step", ingredients);
  return { ingredients, steps };
}

function byCard($) {
  const parts = cardParts($);
  const ingredientGroups = parts.ingredients ? groupsIn(linearize($, parts.ingredients), "ingredient") : [];
  const stepGroups = parts.steps ? groupsIn(linearize($, parts.steps), "step") : [];
  if (!ingredientGroups.length && !stepGroups.length) return null;
  const title = $('[class*="recipe-name"], [class*="recipe-title"], [class*="recipes-title"], [class*="recipe-card-title"], [class*="recipe-header"] h2').first().text();
  return { title: clean(title), ingredientGroups, stepGroups };
}

// "Servings: 4", "Yield 12 cookies", "Prep Time 15 mins" anywhere in the recipe area.
function details(blocks) {
  const out = {};
  for (const { text } of blocks) {
    const y = text.match(/^(?:servings?|serves|yields?|makes)\s*:?\s*(\d[^|•]{0,30})$/i);
    if (y && !out.yield) out.yield = /^\d+$/.test(y[1].trim()) ? `${y[1].trim()} servings` : y[1].trim();
    const t = text.match(/^(prep|cook|cooking|total|active|bake|baking)\s*time\s*:?\s*(\d[^|•]{0,25})$/i);
    if (t && /\b(?:min|mins|minutes?|hrs?|hours?|days?|secs?|seconds?)\b/i.test(t[2])) {
      const key = { prep: "prepTime", cook: "cookTime", cooking: "cookTime", bake: "cookTime", baking: "cookTime", total: "totalTime", active: "prepTime" }[t[1].toLowerCase()];
      out[key] ??= t[2].trim();
    }
  }
  return out;
}

function cleanTitle(title) {
  const parts = clean(title ?? "").split(/\s+[|–—]\s+|\s+-\s+/);
  return parts.length > 1 && parts[0].length >= 3 ? parts.slice(0, -1).join(" - ") : parts[0] ?? "";
}

// ---------------------------------------------------------------------------
// Entry points

// A partial recipe from whichever readers find something, or null when there's no
// sign of a recipe at all. `layout` says the steps came from reading the page's layout,
// which is the least exact reader.
export function readPage(html) {
  const $ = cheerio.load(html);
  const micro = byMicrodata($);
  $(SKIP).remove();
  const card = byCard($);
  const blocks = linearize($, $("body")[0] ?? $.root()[0]);
  const found = [micro, card].filter(Boolean);
  const has = (key) => found.find((r) => r[key]?.length)?.[key];
  let ingredientGroups = has("ingredientGroups");
  let stepGroups = has("stepGroups");
  let layout = false;
  if (!ingredientGroups || !stepGroups) {
    const fromLayout = byLayout(blocks);
    if (fromLayout) {
      layout = !ingredientGroups && !stepGroups;
      ingredientGroups ??= fromLayout.ingredientGroups;
      stepGroups ??= fromLayout.stepGroups;
    }
  }
  if (!ingredientGroups && !stepGroups) return null;
  const meta = (sel) => $(sel).attr("content")?.trim() || "";
  const pick = (key) => found.map((r) => r[key]).find(Boolean) || "";
  return {
    title: pick("title") || cleanTitle($("h1").first().text()) || cleanTitle(meta('meta[property="og:title"]') || $("title").first().text()),
    description: pick("description") || meta('meta[property="og:description"]') || meta('meta[name="description"]'),
    author: pick("author") || meta('meta[name="author"]'),
    image: pick("image") || meta('meta[property="og:image"]') || null,
    ...details(blocks),
    ...Object.fromEntries(["yield", "prepTime", "cookTime", "totalTime"].map((k) => [k, pick(k)]).filter(([, v]) => v)),
    ingredientGroups: ingredientGroups ?? [],
    stepGroups: stepGroups ?? [],
    layout,
  };
}

// Recipe cards often show ingredient groups ("For the crust") that the page's JSON-LD
// flattens into one list. Returns the card's groups when they hold the same ingredients.
export function cardGroups(html, flatCount) {
  const $ = cheerio.load(html);
  $(SKIP).remove();
  const { ingredients } = cardParts($);
  const groups = ingredients ? groupsIn(linearize($, ingredients), "ingredient") : [];
  const count = groups.flatMap((g) => g.items).length;
  return groups.length > 1 && groups.some((g) => g.name) && Math.abs(count - flatCount) <= 1 ? groups : null;
}

// The page's text, from about where the recipe starts to where the comments begin,
// for sorting by hand.
export function pageLines(html) {
  const $ = cheerio.load(html);
  $(SKIP).remove();
  const root = $("article").first()[0] ?? $("main").first()[0] ?? $("body")[0] ?? $.root()[0];
  const blocks = linearize($, root);
  let start = blocks.findIndex((b) => isHead(b) && ING_HEAD.test(b.text));
  if (start < 0) start = blocks.findIndex((b) => isHead(b) && STEP_HEAD.test(b.text));
  const from = Math.max(0, start);
  let end = blocks.findIndex((b, i) => i > from && isHead(b) && PAGE_END.test(b.text));
  if (end < 0) end = blocks.length;
  return blocks.slice(from, end).slice(0, 200).map((b) => (isHead(b) && !/:$/.test(b.text) && (ING_HEAD.test(b.text) || STEP_HEAD.test(b.text)) ? `${b.text}:` : b.text.slice(0, 600)));
}

// A social post's caption from its link preview, without the likes and the handle.
// Instagram: '1,234 likes, 56 comments - cook on March 3, 2025: "Caption…". '
export function socialCaption(html) {
  const $ = cheerio.load(html);
  const text = $('meta[property="og:description"]').attr("content") || $('meta[name="description"]').attr("content") || "";
  return text
    .replace(/^[\d.,]+\s*[KkMm]?\s+likes?,\s*[\d.,]+\s*[KkMm]?\s+comments?\s*-\s*[^:]{1,80}:\s*/, "")
    .replace(/^["“]|["”]\.?\s*$/g, "")
    .trim();
}
