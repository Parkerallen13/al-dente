# Al Dente element kit

Every piece of the Cozy design as its own file, for laying out and hand-picking in Figma or Adobe apps. Each element was captured from the real app, in light and dark mode. Open `index.html` to browse them all.

## What's here

| File | What it is | Best for |
| --- | --- | --- |
| `light/svg/*.svg`, `dark/svg/*.svg` | One vector file per element, with text kept as text | Figma (drag in: you get editable layers), Illustrator, Affinity |
| `light/pdf/*.pdf`, `dark/pdf/*.pdf` | One vector PDF per element, sized to the element | Illustrator (opens with live, editable text), InDesign (Place) |
| `all-elements-light.pdf`, `all-elements-dark.pdf` | Every element in one PDF, one per page | Illustrator: open it and pick which pages to bring in |
| `light/png/*.png`, `dark/png/*.png` | Every element at 2× | Anywhere: Photoshop, Keynote, mood boards, Figma as images |
| `COLORS.md` | The full color scheme, light and dark, and what each color is for | Refining the palette (edit it and send it back) |
| `colors.ase` | The palette as swatches | Illustrator, InDesign and Photoshop: Swatches → Open Swatch Library → Other Library |
| `colors.json` | The palette as design tokens | Figma, through a tokens plugin such as Tokens Studio |
| `colors-light.svg`, `colors-dark.svg` | The palette as swatch sheets | Figma or Illustrator: drag in and pick colors with the eyedropper |

File names start with the group they belong to: navigation, buttons, controls, type, posts, recipes, dinners, messages, profile, adding and opening.

## Fonts

The text uses **Lora** (Google Fonts). Install it on your computer first, so the SVG and PDF text shows in Lora and stays editable: [fonts.google.com/specimen/Lora](https://fonts.google.com/specimen/Lora). The logo is an image (`public/midfi/logo.png`).

## Tips

- **Figma:** drag a folder of SVGs onto the canvas to bring them all in at once. Each SVG arrives as a frame of real layers. Phone-size elements are drawn at actual size (the screens are 402 points wide).
- **Illustrator:** open an element's PDF for live text, or open `all-elements-light.pdf` and choose pages. Placed SVGs work too.
- **Light vs. dark:** the same element names exist in both folders.
- Shadows and the blurred top bar can come in simplified, depending on the app; the PNGs show exactly what the app draws.
