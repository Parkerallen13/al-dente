# Al Dente: iterations

Every design iteration of Al Dente, in order: what it looked like, what it could do, and why it changed. Screenshots for each one are in the folder named beside it (open `index.html` here to see them all). The table at the end follows each feature from its first version to now.

## The list

1. **Wireframe** · before Oct 28 · `01-wireframe`
   A clickable grayscale wireframe of every planned screen: sign-up and setup (profile, dietary needs, pairing a kitchen cookbook), the library, adding a recipe (paste a link, photo of a handwritten card, type it, share from Instagram), a review step when the importer is unsure, the recipe page, cook mode with an assistant, and sending recipes to an e-ink cookbook.

2. **First app** · Oct 28 · commit `a27d712` · `02-first-app`
   The first working version. Import a recipe from a link, a photo or pasted text, and get a clean card to cook from. A simple library, editing, and cook mode. Warm colors and top navigation.

3. **Color redesign** · Nov 2 · commit `0c35514` · `03-color-redesign`
   Rebuilt on the wireframe's structure with every wireframe feature: setup screens, Recipes / Cookbook / Community / Profile tabs (a sidebar on wide screens), collections, community groups and posts, the e-ink cookbook simulator and book view. Warm cream and tomato.

4. **Seven lo-fi layouts** · Nov 4 · commit `07953bd` · `10-bistro` (the others are in git history)
   The same app in seven personalities, picked from a burger menu: Classic, Editorial, Bold, Journal, Zine, Mid-Century and Bistro. New features: ingredient amounts shown inside each step, an AI recipe generator, and the first deploy to Fly.io.

5. **One look: Bistro with a magazine Community** · Nov 9 · no screenshots
   Bistro (a French café menu: Baskerville, script titles, framed cards, a chalkboard cook mode) became the only look, with Journal's lifestyle-magazine layout for Community. A new color scheme, a public view-only site with a sign-in for the editor, refined type, and realistic sample community members instead of joke ones. The layout menu was removed.

6. **Midfi, from the Figma file** · Nov 16 · `11-midfi`
   A new structure from the "Midfi cleaned" Figma page: Discover (search, dinners nearby, shelves of neighbors' recipes), Events (RSVP, waitlist, bring a dish, host your own dinner), Saved, My Kitchen, notifications, friends and an account page. One recipe page with timers on steps, a step-by-step Send to Cookbook, and adding by photo, typing, PDF or link. Cream, Fraunces over DM Sans, tomato, plum and mustard.

7. **Classic, in the Midfi look** · Nov 16 · `12-classic`
   The earlier structure (Recipes, Cookbook, Community, Profile) kept as a second layout, restyled with Midfi's colors, type and cards. Switch between them in Settings.

8. **Bistro returns, and a burger menu** · Nov 16 · `13-bistro`
   Bistro came back as a third layout in the shared palette. A burger menu switches layout from any screen, and gained a Light / Dark / Match device switch.

9. **Accessible contrast** · Nov 16 · seen in `11`–`14`
   Every screen in every layout, light and dark, checked against WCAG AA and fixed: text at least 4.5:1, icons and field outlines at least 3:1. Muted text got darker, fields got visible outlines, and accent colors were tuned for each mode.

10. **Cozy, first pass** · Nov 16 · `14-cozy-first-pass`
    A fourth layout: Midfi's screens with Bistro's touches, made cozier. Plum instead of tomato, bold rounded Fraunces, script page titles, recipe cards framed like menu cards with round plates, Roman-numeral steps and a handwritten cook mode. (Its tab bar already shows the combined Recipes tab from the next pass.)

11. **Cozy, second pass** · Nov 16–17 · `15-cozy`
    One layout for everything Midfi and Classic could do, which then became the only one (Midfi, Classic and Bistro live on as screenshots in `11`–`13`). Looks: Lora instead of Baskerville and script (easier to read, italic only for recipe names), Bistro's sizes and spacing, plum in light and dark, a creamier light mode and a cocoa-and-cream dark mode, ink hairlines, round corners, recipe cards like Bistro's library cards, Roman-numeral steps; no wooden shelves (gone from the whole app), tildes, drop caps, stamps or chalkboard. A sticky top bar (logo, a sun/moon toggle, messages, notifications, profile) and a footer. Five tabs: **Community**, **Recipes**, **+**, **Cookbook**, **Profile**.
    Features: an opening page with a cheeky slogan, **Sign up** and **Log in**, and logging out. Community has a "What's cooking?" share button (posts and comments can carry photos; questions grew into "kitchen thoughts"), one search (all that's left of Discover), and Friends (the feed), Groups (the feed, past dinners, and dinner parties to pick) and Events (dinners you're invited to). Groups can be started by anyone and have fun, personal names. Dinner hosts can allow +1s; themes are optional and written in; things to bring show ideas. Direct messages with friends. Recipes is the Library alone, with collections you make (no presets) and a Random recipe button; ingredients stay beside the steps on wide screens. Settings gained neighborhood, privacy and notification choices. Every page has a back arrow. Places are shown by neighborhood, never by distance. Accessible contrast rechecked throughout.

12. **Accounts** · Nov 22 · `16-accounts` (the new screens only)
    The live site, now at myaldenterecipes.com, swapped its shared invite code for real accounts. **Sign up** asks for a username and password, logs you in, and takes you straight to setting up your own profile (name, photo, dietary needs, cookbook). Each account has its own profile (with its username as the @handle), groups, friends, dinners, saves and messages; posts and comments carry its name, and likes count per account. **Log in** takes the same two from any device, picking up profile setup if it wasn't finished; Settings shows who's logged in, with **Log out**, after which you see a blank guest view. Accounts are saved on the server's disk, so they survive restarts and redeploys, and passwords are stored only as salted hashes. The recipe library is still one shared kitchen. On your own computer there's still no logging in.

13. **Darker, higher-contrast dark mode** · Nov 24 · `17-dark-mode-contrast` (dark mode, before and after)
    Dark mode moved from a cocoa-brown page (`#231b15`) to a near-black cocoa (`#100c09`), with cards and fills stepped down to match and brighter cream text. Every text color is now at least 7:1 against what's behind it (WCAG AAA, up from AA), with secondary text at 11.5:1 or more. Dividers between posts and rows, which had almost disappeared (1.2:1), are now at least 3:1, along with field outlines and icons. Plum stayed deep, so white text on it reads at 8.8:1, and filled buttons, chosen chips and the + button gained a cream ring so they stand out from the dark page. Light mode is unchanged.

## How the features evolved

| Feature | First version | How it changed |
| --- | --- | --- |
| **Adding recipes** | Link, photo or pasted text (2) | Planned Instagram sharing and a review step for unsure imports (1, 3). An AI recipe generator (4). Imports that work without an AI key: step-by-step scanning, voice memos, pasted text, and videos or social posts (by 5). PDFs (6). Every method together in one + menu (11). |
| **Your recipes** | A simple library (2) | Collections and favorites (3). Shelves in My Kitchen and Saved for neighbors' recipes (6). One Recipes tab: the Library alone, with only collections you make (11). |
| **Recipe page and cooking** | A clean card and cook mode (2) | A cook-mode assistant and ingredients-or-steps tabs (3). Amounts inside each step (4). A chalkboard cook mode (5). Timers on steps (6). Roman-numeral steps and a handwritten cook mode (10), then a clean, high-contrast one (11). |
| **Community** | Groups and posts (3) | A lifestyle-magazine column and realistic members (5). Friends, neighbors and notifications (6). One section with a "What's cooking?" button, one search (Discover), and Friends, Groups and Events; questions became "kitchen thoughts"; photos in posts and comments; direct messages; groups anyone can start (11). |
| **Dinner parties** | Events: RSVP, waitlist, bring a dish, host your own (6) | Folded into Community: pick one by name in Groups, see past ones there, or your invitations in Events; +1s, written-in themes, ideas for what to bring; neighborhoods instead of distances (11). |
| **Kitchen cookbook (e-ink)** | Pairing, sending and a book view (3) | A step-by-step Send to Cookbook (6). |
| **Look and layouts** | Warm colors, top tabs (2) | The wireframe structure in cream and tomato (3). Seven lo-fi layouts (4). One look (5). The Midfi Figma design (6). Four layouts in one palette, a burger menu, light and dark (7, 8, 10). One look again: Cozy (11). A darker, near-black dark mode (13). |
| **Access** | Runs on your own computer (2) | Deployed online (4). A public view-only site with an editor sign-in (5). Accessible contrast everywhere (9). An opening page with sign up and log in, back arrows on every page, privacy and notification settings, and neighborhoods instead of distances (11). Real accounts with a username and password instead of an invite code, each with its own profile, and its own domain (12). Dark mode at AAA contrast (13). |
