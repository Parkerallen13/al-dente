# 🍝 Al Dente

Turn a recipe from anywhere into a clean, easy-to-follow card, then keep it in your own organized cookbook. Runs on your computer at `http://localhost:3000`. On a phone you get a bottom tab bar; on a wider screen the tabs move to a sidebar. The layout follows the wireframe in `wireframe/`.

**Sources it handles**

None of these need AI. Each guided flow asks for the ingredients, then the steps, then the name, so simple rules can sort the text without AI understanding it.

| Source | How to add it |
| --- | --- |
| Recipe websites and blogs | **+ Add recipe → Paste a link**. Most sites include structured recipe data that Al Dente reads directly |
| Instagram, TikTok, YouTube, Pinterest videos and posts | **From a video or post**. Collect the recipe from any of three places: paste the caption (or scan a screenshot of it), choose the saved video or a screen recording so Al Dente can read the text shown on screen, or tap the microphone and play the video out loud. Then **Sort the lines**: each line is pre-marked Ingredient, Step or Skip (hashtags, "link in bio" and the like are skipped), and one tap changes any of them. The name, servings and time are filled in from the caption when it has them. Pasting a social link without an API key takes you here too |
| Cookbook pages, recipe cards, screenshots | **Scan a recipe**: photograph the ingredients, then the steps. Text is read on your device with [Tesseract](https://tesseract.projectnaptha.com/), which downloads a few megabytes the first time. Printed pages work best; handwriting often needs fixing |
| Emails, texts, notes | **Paste text**: paste the ingredients, then the steps. Paste a whole recipe into the first box and anything after "Method" or "Directions" moves to the steps |
| A recipe you know by heart | **Record a voice memo**: say each ingredient, then each step, pausing between them (Chrome, Edge or Safari) |
| PDFs, Word files, saved web pages, .txt and .md files | **Import a file**: read on your device with [PDF.js](https://mozilla.github.io/pdf.js/), [Mammoth](https://github.com/mwilliamson/mammoth.js) and Tesseract (for photos and scanned PDF pages). A saved web page with a recipe card opens ready to review; anything else goes to **Sort the lines** |
| Your own recipe | **Type it manually** |
| No recipe yet | **Generate** (on the Recipes screen, needs AI): pick a cuisine, dietary needs, time and ingredients to use up, or tap **Surprise me**, and the AI writes an original recipe |

Every import opens on a review screen so you can fix anything and pick a collection before saving. With an API key set, each guided screen also offers **Or let AI read the whole thing at once**, and the AI lists anything it couldn't read clearly under **Please check**.

On Android, install Al Dente from Chrome's menu (**Install app**) and it appears in the Share sheet of other apps. Installing needs HTTPS or `localhost`.

**What you get**

- **First-run setup**: your name, photo and dietary needs. There's no account, and it all stays on this computer
- Steps that show the amount of each ingredient where it's first used ("Boil the rigatoni (8 oz)"), so you don't flip back to the list. On phones, **Steps** and **Ingredients** are two tabs; wider screens show both side by side
- Ingredients you can check off, with a servings stepper from ½× to 4× that scales the amounts in the steps too
- Numbered steps you tap to mark done, with the next step highlighted
- **Dietary flags**: recipes that may not fit your needs (dairy, nuts, gluten, meat, or anything you list) are marked on cards and recipe pages. The check is based on ingredient names, so it can miss things
- Ratings, **I made this**, private notes on each recipe, and a cooking history on your profile
- **Cook mode**: three large steps per page, one-tap timers for any time a step mentions, the screen kept awake, and an assistant you can type or speak questions to
- **The real CookBook over Bluetooth**: the Cookbook tab connects to the e-ink board running `Cookbook_bluetooth.ino` (Chrome or Edge on a computer or Android; not Safari or iPhone). Choose **Bluetooth** on the CookBook, tap **Connect to CookBook**, and type the 4-digit code it shows (once per browser). Each recipe shows whether it's on the CookBook, changed since it was sent, or not on it, with **Send**, **Update**, **Remove** and **Send all**. **Send to Cookbook** on a recipe page sends it for real while the CookBook is connected. The connection code is in `public/js/ble.js`, and it follows the sketch's `proto.h`
- **Cookbook**: a simulator of the Al Dente e-ink kitchen device. Pair it, send recipes, and use its four buttons (or the arrow keys, Enter and Esc). **Book view** reads any recipe as book pages
- **Community**: join communities, share a recipe from your library with a caption, like and comment on posts, and save recipes from posts into your library. The sample posts come from made-up home cooks and are marked Sample.
- Collections you can create, rename and delete, plus favorites and search
- Light, dark, or match-your-device appearance (**Profile → Settings**)
- **One look: Cozy.** Five tabs: **Community**, **Recipes**, the **+** button (New post, New event, New group), **Cookbook** and **Profile**, in Lora with plum as the accent, round corners and ink hairlines. A top bar stays put as you scroll: the logo, a sun/moon button for **light and dark**, Messages, Notifications and your profile. A footer under the main pages links to Settings. Earlier looks (Midfi, Classic, Bistro and seven lo-fi layouts) are kept as screenshots in `docs/versions`.
  - **Opening page**: a cheeky cooking slogan, then **Sign up** or **Log in**. On your own computer there's no password, so signing up just sets up your kitchen. On the live site, signing up makes an account with a username and password and takes you straight to setting up your own profile; you log in with them from any device. Log out from **Profile → Settings**.
  - **Community**: a "What's cooking?" button to share a dish (with a photo) or any kitchen thought, one search across recipes, posts and dinners, then **Friends** (the feed), **Groups** (the feed from your groups, past dinners, and a row of dinner parties to pick from) and **Events** (dinners you're invited to). Comments can have photos. Places are shown by neighborhood, never by address or distance.
  - **Dinner parties**: hosts can allow +1s (guests then see "+1s welcome" and can add one), the theme or occasion is optional and written in, and things to bring show ideas or a matching recipe.
  - **Groups**: search and join groups, or start your own; the samples have personalities ("Tuesday Night Pasta Club", "Carbs & Confessions").
  - **Messages**: direct messages with friends, photos too.
  - **Recipes**: your library, sorted into collections you make yourself (no preset ones), and **Random recipe** to have AI make one up. A recipe's page keeps the ingredients beside the steps on wide screens, and an Ingredients button handy on phones.
  - **Settings**: appearance, your neighborhood, privacy (whether others see what you save, view or cook, and your neighborhood) and which notifications you get.
  - Every page has a **back arrow**, and recipe and dinner pages keep theirs in the corner as you scroll.
- **Accessible contrast**: in light mode, text is at least 4.5:1 against its background (3:1 for large headings), and field outlines and icons at least 3:1 (WCAG AA). Dark mode uses a near-black page with brighter text: text at least 7:1 (WCAG AAA), dividers, outlines and icons at least 3:1, and a cream ring around plum buttons. Change palette colors with that in mind; the full palette is in `docs/elements/COLORS.md`.
- Editing and printing

## Getting the code

The web app lives on the **`web-app`** branch of this repo. `main` is the iOS app. The two have separate histories, so don't merge `web-app` into `main`.

The easiest way is a separate folder, which leaves any iOS checkout you already have untouched:

```bash
git clone -b web-app --single-branch https://github.com/Parkerallen13/al-dente.git al-dente-web
cd al-dente-web
```

If you'd rather use a copy of the repo you already have, commit or stash your work first, then run `git fetch origin` and `git switch web-app`. Switching back with `git switch main` brings the iOS project back.

To get later updates, run `git pull` in that folder.

The shared prototype is also live at **https://myaldenterecipes.com** (and still at https://al-dente.fly.dev). Anyone can look around without an account: the library, recipes, cook mode, book view and the community feed. To add or change anything, tap **Sign up** on the opening page and pick a username and password, then use **Log in** with them next time, on any device.

### Public view

With `ACCOUNTS=on` (the live site sets it in `fly.toml`), the server lets anyone read but only lets someone who's logged in make changes. That includes the AI features, since they cost money. Anyone can sign up. Each account has its own profile (name, photo, dietary needs, groups, cookbook, privacy and notification settings, in `profiles.json`) and its own friends, dinners, saves and messages (in `social-accounts.json`); posts and comments carry the account's name, and likes count per account. The recipe library is still shared: everyone who logs in can add, change and delete recipes and see the private notes on them. People who aren't logged in see a blank guest profile. Visitors don't see edit controls or private notes. Accounts are kept in `accounts.json` in the data folder (on the Fly disk in production), with passwords saved only as salted scrypt hashes. Logging in sets a cookie for 180 days. One address can make 5 accounts an hour, and 8 wrong passwords in a row make it wait 15 minutes. Without `ACCOUNTS`, as on your own computer, there's no logging in and you can change everything.

## Setup

You need [Node.js](https://nodejs.org) 20.12 or newer. In the project folder:

```bash
npm install
cp .env.example .env     # optional: paste an Anthropic API key into .env for the AI features
npm start
```

Then open **http://localhost:3000**. Your recipes and profile are saved in a `data` folder that git ignores, so pulling updates never touches them.

### The API key

Most recipe websites include structured recipe data, so Al Dente reads them directly. Those links work without a key and cost nothing.

Photos, PDFs, pasted text, voice memos, social posts and websites without that data are read by Claude (`claude-opus-5-5`). Claude also writes generated recipes and answers questions to the cook-mode assistant. For those, get an API key at [console.anthropic.com](https://console.anthropic.com/), put it in `.env` as `ANTHROPIC_API_KEY=...`, and restart.

## Where your recipes are stored

Everything is saved in `data/recipes.json` inside this folder. Back up that file to back up your cookbook. Git ignores it, so your recipes stay out of the repo.

Community posts are saved in `data/community.json`, also on this computer only. Al Dente has no accounts yet, so you're the only real poster. The feed starts with a few posts marked **Sample** so there's something to look at. Delete `data/community.json` to reset the feed to those samples.

Your profile (name, photo, dietary needs, theme, layout, joined communities, and the cookbook simulator) is saved in `data/profile.json`. Delete it to start setup over.

The Midfi layout's social side is saved in `data/social.json`: the recipes you've saved, sample recipes you've cooked, your RSVPs and "I'll bring it" offers, friend requests you've accepted or sent, when you last read notifications, and the dinners you host. Delete it to start the samples over.

## Project layout

```
server.js            Express server and REST API
lib/extract.js       Turns links, photos, text and voice memos into recipes (JSON-LD parsing, then Claude)
lib/assistant.js     Answers cook-mode questions about a recipe (Claude)
lib/storage.js       Reads and writes data/recipes.json
lib/community.js     Reads and writes data/community.json, and holds the sample posts
lib/profile.js       Reads and writes data/profile.json
public/app.js        Routes: which screen renders for each URL
public/js/           Screens, one file per area (library, scan for the no-AI imports, recipe, cook, cookbook, community, profile) plus core.js, layout-menu.js (the appearance menu) and start.js (the opening page and sign-up)
docs/versions/       Screenshots of every version, and ITERATIONS.md (the creative process)
docs/elements/       Every UI element as SVG, PDF and PNG, plus the color scheme (COLORS.md, colors.ase)
public/js/mf/        The tab screens Cozy is built on (home.js is Community), sample neighbors (samples.js) and icons from the Figma file
public/js/ble.js     Talks to the real CookBook over Web Bluetooth (the same commands as the sketch's proto.h) and lays recipes out for its screen
public/js/cookbook-ble.js  The Cookbook tab's Bluetooth panel
public/js/fileimport.js    Import a file: PDFs, Word, saved web pages, text and photos, read without AI
lib/social.js        Reads and writes data/social.json (Midfi's saves, RSVPs, friends and hosted dinners)
public/              Also the page, styles (styles.css: the palette and shared components; midfi.css: the screens Cozy is built on; cozy.css: the Cozy look), install manifest and icons (plain HTML, CSS and JS, no build step)
wireframe/           Clickable grayscale wireframe (index.html) and a gallery of every screen
docs/versions/       Screenshots of every version so far, with a gallery page (index.html) and Figma notes
```

Colors (light and dark), fonts and corner radii are tokens at the top of `public/styles.css`, shared by all four layouts, so a new visual style only changes those values.

`npm run dev` restarts the server automatically when you edit files.
