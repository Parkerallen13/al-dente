# Cozy color scheme

Every color the app uses, in light and dark mode, and what it's for. Edit the hex values (or add notes) and send the file back; I'll apply them and recheck contrast.

Contrast rules the palette meets now. Light mode (WCAG AA): text at least 4.5:1 against what's behind it (3:1 for large headings), and field outlines and icons at least 3:1. Dark mode, on a near-black page (WCAG AAA): text at least 7:1, and dividers, field outlines and icons at least 3:1. Plum fills sit close to the dark page, so in dark mode filled buttons, chosen chips and the + button get a cream ring (cream at 65%), at least 3:1 against both the page and the plum.


## Paper

| Color | Light | Dark | Used for |
| --- | --- | --- | --- |
| Page background | `#f8efdd` | `#100c09` | Behind everything |
| Card | `#fffaef` | `#1a1410` | Cards, fields, the tab bar, sheets |
| Sand | `#f0e3cc` | `#272019` | Quiet fills: tiles, date badges, chips at rest |
| Photo placeholder | `#ebddc4` | `#342b23` | The round plate when a recipe has no photo |
| Photo placeholder icon | `#877a6d` | `#b9a994` | The little picture on an empty plate |

## Ink

| Color | Light | Dark | Used for |
| --- | --- | --- | --- |
| Ink | `#2a211e` | `#fff7ea` | Body text, headings, outlined buttons |
| Soft ink | `#5f544a` | `#e6d9c4` | Secondary text: times, bylines, captions, labels |
| Card hairline | `#4e4441` | `#bfb7ad` | Outlines on cards and boxes (ink at 78% / cream at 72%) |
| Field outline | `#5f544a` | `#c9b9a2` | Outlines on search and text fields |
| Divider | `#eadfc9` | `#76695c` | Thin lines between posts and list rows |
| Divider, stronger | `#ddcfb7` | `#918272` | Separators that need a little more weight |

## Plum

| Color | Light | Dark | Used for |
| --- | --- | --- | --- |
| Plum | `#733048` | `#7a3150` | The accent: filled buttons, chosen chips, the + button, page titles (light) |
| Plum, as text | `#733048` | `#f9d592` | Links and small accents (dark mode uses mustard for these) |
| Plum tint | `#f4e6eb` | `#46263a` | Behind the current tab, soft red tiles and pills |
| Plum tint, deeper | `#eedce2` | `#52293f` | The plate on a dinner party with no photo |
| On plum | `#ffffff` | `#ffffff` | Text and icons on plum buttons |

## Mustard

| Color | Light | Dark | Used for |
| --- | --- | --- | --- |
| Mustard | `#e3aa4a` | `#e3aa4a` | Highlights: seat bars, waitlist and RSVP buttons, the profile dot |
| Mustard, as text | `#8a5a12` | `#f9d592` | Seats-left pills and dark-mode accents |
| Mustard tint | `#fbf1dd` | `#352a15` | Pills and callouts |
| Mustard tint, deeper | `#f7e6c4` | `#45361a` | Notes and warning fills |
| Mustard on plum | `#e8b55c` | `#ffe7b3` | Date line on a plum dinner card |

## Herb

| Color | Light | Dark | Used for |
| --- | --- | --- | --- |
| Herb green | `#516e36` | `#b4d494` | Done and checked: ticked ingredients, finished timers |
| On herb green | `#ffffff` | `#100c09` | The tick on a green check |
| Herb tint | `#e7eedf` | `#1f2a1b` | Green status pills and tiles |

## Type

| Role | Font | Notes |
| --- | --- | --- |
| Everything | Lora (Google Fonts) | 400 for text, 600 to 700 for headings and buttons |
| Recipe names | Lora italic | The only italic in the app |
| Labels | Lora 600, capitals, spaced 0.06em | Such as DINNER PARTIES and WHO'S GOING |
| Logo | The al Dente wordmark image | `public/midfi/logo.png` |
