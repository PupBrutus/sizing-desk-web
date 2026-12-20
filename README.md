# Sizing Desk (browser version)

Body measurements in, clothing sizes and fit out.

**Use it here: <https://pupbrutus.github.io/sizing-desk-web/>**

Measure a person once, on the body, and Sizing Desk works out the rest: their size on US, UK, EU and
Japanese charts, the finished garment measurements to look for, and whether a specific garment will
fit the way they like. It runs entirely in your browser. There is no account, no server and no tracking.

## Your data stays with you

- Everything you enter is kept in your browser's own storage, on your device.
- The page is not able to send it anywhere: its Content-Security-Policy forbids every network request
  except loading the site's own files. You can check this in your browser's developer tools (Network tab).
- The only way data leaves is a file you export, or text you copy, yourself.
- Clearing your browser's site data deletes it. **Export a copy** (Import / export) if you want to keep it.

## What it does

| Screen | What you get |
|---|---|
| **Measurements** | 30 body measurements (11 are the core set), in cm or inches. Each has a short how-to; values you typed but did not save are kept if the page reloads. |
| **Sizes** | The person's size on 14 built-in charts (letter sizes, EU and UK numbers, US women's, Japanese sizes, collar x sleeve dress shirts, W x L trousers), with a confidence level and the reasoning. Also shoes, bra, hat, gloves, ring, belt, socks and suit jacket. |
| **Check a garment** | The finished measurements a shirt, T-shirt, sweater, jacket, coat, dress, trousers, jeans or skirt should have for a close, slim, regular, relaxed or oversized fit on this body. Type a product's measurement table to see the ease at each point and what a tailor could fix. |
| **What fits** | A record of what the person actually wears and how it fits. This beats any chart. |
| **Size charts** | Add a brand's own size guide as JSON and it is used from then on. |
| **Measuring guide** | A page per measurement with step-by-step instructions and a diagram. |
| **Copy for AI** | Copies one person's measurements, with instructions on how to use them, to paste into any AI chat alongside a product link. |
| **Import / export** | Save everything to a JSON file, or load one. |

## How the sizing works

A garment has to be bigger than the body inside it:

    garment measurement = body measurement + ease

Ease is the room needed to breathe, sit and reach, plus whatever the cut adds for its shape. Stretch
fabrics can be smaller than the body. Sizing Desk stores **body** measurements only and never asks you
to add room yourself. From them it:

- **matches the body to a size chart**, treating each independent choice separately (waist and leg
  length; collar and sleeve), filling the gaps that published charts leave between ranges, and
  preferring a size that is not too small anywhere;
- **compares a finished garment with the body** using ease tables for each garment type and fit;
- **says what cannot be altered** (jacket shoulders, trouser rise) and what a tailor can change.

How far to trust the answers:

- A brand's own chart is better than a generic one, and a garment's finished measurements are better
  than both.
- Some ease figures come from published pattern-company charts; others are derived starting points.
  The app says which.
- Charts marked "unverified" are typical retail tables, not standards.
- Measurements that were estimated from others (for example a shirt sleeve from shoulder width and
  arm length) are flagged, and lower the confidence shown.
- Numbers narrow the choice. They do not replace trying it on, which is why "What fits" exists.

## The measuring guide

The instructions are restated in our own words from these references, and the diagrams are original drawings:

- US Army ANSUR II Measurer's Handbook (2011)
- CDC NHANES Anthropometry Procedures Manuals (2021 and 2005)
- WHO, *Waist circumference and waist-hip ratio* (2011)
- EN 13402-1 body dimensions, as summarised by Wikipedia
- Brannock Device fitting instructions; Proper Cloth's body-measurement guide

Things to know:

- The international clothing standard ISO 8559-1 is a paid document and was **not** consulted.
- Six measurements have no official definition in those references (upper chest, trouser waist, high
  hip, outside leg, body rise, knee). Their pages say so and follow common tailoring practice.
- "Waist" means at least five different levels depending on who is measuring. Each page explains
  which definition the app uses and what else you may meet.
- The official procedures all assume a second person does the measuring. Back, shoulder and sleeve
  measurements are not reliable alone.
- The figures are schematic. They show where the tape goes, not anatomy.

Links to every reference are on the site under Measuring guide > "What this guide is based on".

## Importing and exporting

Import / export accepts pasted JSON, a chosen file or a dropped file, and shows what it would change
before anything is saved. It understands:

**A person with plain numbers** (set `"unit": "in"` for inches; common names such as `bust`, `waist`,
`inside_leg` are recognised):

```json
{ "name": "Sam", "unit": "in", "measurements": { "chest": 40, "waist": 34, "hip": 41, "inseam": 32 } }
```

**Bare measurements**, applied to the person you have open:

```json
{ "chest": 101.5, "hip": 104 }
```

**A whole Sizing Desk file**, which is what Export writes. Lengths are in cm, weight in kg:

```json
{
  "format": "sizing-desk", "version": 1, "exported_at": "2026-12-19T10:00:00Z",
  "people": [{
    "name": "Sam", "notes": "", "cut": "any", "fit": "regular", "system": "US",
    "units": "cm", "trouser_break": "slight_break",
    "measurements": { "chest": { "value": 101.6, "measured_at": "2026-12-19T10:00:00Z", "note": "" } },
    "history": [{ "key": "chest", "value": 101.6, "measured_at": "2026-12-19T10:00:00Z", "note": "" }],
    "fit_notes": [{ "brand": "", "item": "", "garment": "", "size_label": "", "verdict": "good", "notes": "", "created_at": "" }]
  }],
  "charts": []
}
```

**One size chart, or a list of them:**

```json
{
  "id": "brand_tee", "title": "Brand T-shirts", "brand": "Brand",
  "system": "US", "cut": "mens", "garment": "tshirt",
  "basis": "body", "unit": "in",
  "axes": [{ "sizes": [
    { "label": "S", "chest": [35, 37] },
    { "label": "M", "chest": [38, 40] },
    { "label": "L", "chest": [41, 43] }
  ] }]
}
```

- `basis` is `"body"` when the chart lists the body measurements each size is made for (most size
  guides), or `"garment"` when it lists finished garment measurements such as pit-to-pit.
- A value is a single number or a `[min, max]` range. `unit` (`cm` or `in`) applies to the whole chart.
- Use separate axes for things chosen independently, such as waist and length for jeans.
- The full format, with every option, is on the site under Size charts > "Chart format".

A chart is plain data. Nothing in it is ever run as code.

## Measurement keys

`height`, `weight_kg`, `head`, `neck`, `shoulder_width`, `chest`, `upper_chest`, `underbust`,
`waist_natural`, `waist_trouser`, `high_hip`, `hip`, `back_length`, `torso_girth`, `arm_length`,
`cb_sleeve`, `bicep`, `forearm`, `wrist`, `hand`, `ring_finger`, `inseam`, `outseam`, `rise`, `thigh`,
`knee`, `calf`, `ankle`, `foot_length`, `foot_width`.

Note that `inseam` is the body's inside leg, crotch to floor, not a trouser inseam; and `arm_length`
(shoulder to wrist) is not a dress-shirt sleeve, which is `cb_sleeve` (centre back of the neck to wrist).

## Running your own copy

The site is plain HTML, CSS and JavaScript modules, with no build step and no dependencies.

1. Download or clone this repository.
2. Serve the folder with any static web server and open it. For example, with Python installed:
   `python -m http.server 8000`, then open <http://localhost:8000>.

Opening `index.html` straight from disk does not work, because browsers do not load JavaScript
modules from `file://` pages. Each address keeps its own storage, so data entered on your own copy
is separate from data entered on the public site.

## What is in this repository

| Path | Contents |
|---|---|
| `index.html`, `style.css` | The page |
| `data/tables.js` | The measurement dictionary, ease tables, length rules and built-in charts |
| `data/guide.js` | The measuring guide's text and its references |
| `js/measurements.js`, `ease.js`, `charts.js`, `engine.js`, `formulas.js` | The sizing engine |
| `js/pyround.js` | Rounding that matches the original Python exactly |
| `js/store.js`, `service.js`, `io.js` | Browser storage, the operations, JSON import and export |
| `js/app.js`, `api.js`, `data.js`, `guide.js`, `diagrams.js`, `ai.js`, `dom.js`, `state.js` | The screens, the measuring guide and its drawings, Copy for AI |

## Where this comes from

This is the browser edition of a self-hosted app written in Python. That project is developed in a
private repository, and this repository is **generated from it**: each update replaces everything
here in a single commit, so there is no history to browse and changes made here would be overwritten.

- The JavaScript engine is a port of the Python one, file for file. Before every publish, about 3,300
  answers recorded from the Python engine are replayed against the JavaScript and must match exactly.
  Those tests live with the source and are not copied here.
- A few comments in the code refer to Python files (`sizing/…`) or documents (`docs/…`) in that
  private repository. They are not available here.
- Found a wrong size, an unclear instruction or a bug? Open an issue on this repository.

## Limits

- Adult sizing only. The plausibility ranges and charts are for adults.
- Bra sizes from a tape measure are a starting point; shape matters as much as the numbers.
- Shoe sizes describe the shoe's last, not the foot, and brands differ by about half a size.
- Nothing here is medical advice. A "waist" measured for clothes is not the one a clinic uses.

## Licence

MIT. See [LICENSE](LICENSE).
