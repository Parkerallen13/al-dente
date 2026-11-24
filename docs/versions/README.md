# Al Dente versions

Screenshots of every version of Al Dente (and, in `docs/elements`, every UI element of the current one), for documentation and for bringing into Figma. Open `index.html` in a browser to see them all on one page. `ITERATIONS.md` lists every iteration in order, with how each feature evolved, for showing the creative process.

| Folder | Version |
| --- | --- |
| `01-wireframe` | The first clickable grayscale wireframe, every screen (phone and tablet) |
| `02-first-app` | The original working app, commit `a27d712` |
| `03-color-redesign` | The app rebuilt on the wireframe layout in warm colors, commit `0c35514` |
| `10-bistro` | The Bistro lo-fi layout. The other lo-fi layouts (Classic, Editorial, Bold, Journal, Zine, Mid-Century) were removed from the app; their screenshots are in git history |
| `11-midfi` | Midfi, from the "Midfi cleaned" Figma page |
| `12-classic` | Classic, the earlier structure in the Midfi look |
| `13-bistro` | Bistro in the shared palette, with the burger menu |
| `14-cozy-first-pass` | Cozy, first pass: Midfi's screens with Bistro's touches |
| `15-cozy` | Cozy, the app's one look: everything Midfi and Classic could do, sleeker and cozier |
| `16-accounts` | Accounts: sign up and log in with a username and password, and each account's own profile (the new screens only) |
| `17-dark-mode-contrast` | A darker, higher-contrast dark mode: each main screen before and after, in dark mode |

Each app version has the same screens at two sizes, using the same sample recipes:

- `phone-*.png`: 390 × 844 points, saved at 2× resolution (780 × 1688 pixels)
- `desktop-*.png`: 1440 × 900

`versions.json` lists every screenshot with its label.

## Bringing them into Figma

- **Screenshots:** drag a version's folder, or any PNG files, onto a Figma canvas. Each becomes an image. Phone screenshots come in at 2×, so scale them to 50% (390 × 844) to match a phone frame.
- **Editable layers:** to get real layers you can restyle, import a page with an HTML-to-Figma plugin (such as html.to.design). Good pages to import are `wireframe/gallery.html`, which has every wireframe screen at phone and tablet size, and the running app at `http://localhost:3000`.
