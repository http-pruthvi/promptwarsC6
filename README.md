# Saans Saathi (साँस साथी)

**A GenAI-powered assistant that helps families and communities navigate severe winter smog.**
Enter your city and a few facts about your household. Saans Saathi checks the live air, builds a
low-emission daily routine, indoor-air hacks and sustainable swaps, and shows the **measurable
impact of each choice** on your exposure and your carbon footprint, in English, Hindi and Marathi.

> Challenge 6: Urban Air Quality Assistant. Zero runtime dependencies, 89 tests, 100% core test coverage, WCAG 2.2 AA audited.

## Documentation & Standards

- **[Architecture & Design Patterns](docs/ARCHITECTURE.md)**: Layered design, dependency injection, and data flow.
- **[Contributing Guidelines](CONTRIBUTING.md)**: Coding conventions, pre-commit quality gates, and PR workflows.
- **[Security Policy](SECURITY.md)**: Content Security Policy, credential isolation, and prompt injection defense.
- **[Changelog](CHANGELOG.md)**: Version history adhering to Keep a Changelog standards.

## Design

A calm, editorial interface built from plain HTML, CSS and inline SVG (no images, no external fonts, so the strict CSP still holds):
a warm paper palette with one deep-teal accent and a small gold highlight, an animated vector city scene whose haze thickens with the live AQI,
a semicircle AQI gauge and an exposure-reduction donut. Colour is used for meaning: the six CPCB AQI colours appear only on the gauge,
forecast chart and category pill; everything else is teal and neutral. Light and dark themes, reduced motion, forced-colors and print are supported.

## What it does

| Need from the brief | How Saans Saathi delivers it |
| --- | --- |
| **Location-tailored** | Search any city or use GPS. Live PM2.5/PM10 and a 24-hour forecast come from Open-Meteo (CAMS). AQI uses India's CPCB breakpoints. |
| **Lifestyle-tailored** | Household profile: children, elders, asthma/heart conditions, pregnancy, commute mode and distance, cooking fuel, heating, how leaky the home is, purifier, outdoor exercise, nearby waste burning. |
| **Low-emission daily routines** | Morning / midday / evening plan, plus "cleanest window" for exercise and errands taken from the forecast. |
| **Indoor air quality hacks** | Purifier (or DIY box-fan) use, sealing gaps, ventilating at the cleanest hour, wet cleaning, kitchen ventilation, myth-busting. |
| **Sustainable alternatives** | Commute swaps with kg CO₂/week saved, cleaner cooking and heating, community actions (carpooling, no waste burning, sharing the plan). |
| **Explains direct impact** | Every action shows its effect: "−52% exposure", "−11.2 kg CO₂/week". A before/after meter shows the whole plan, and exposure is translated to a cigarette-equivalent. |
| **Families and communities** | One-tap share of the day's plan for family or society groups. |

## How the GenAI is used (and kept honest)

```
 form ─► /api/advice ─► Open-Meteo (AQ + forecast) ─► rule engine ─► facts JSON ─► Gemini ─► brief
                                                         │                           │
                                         every number is computed here     may only restate them;
                                         by transparent, tested code       numbers are verified after
```

* **Gemini** (Gemini API, `generateContent`) writes the personalised daily brief in the family's
  language from the computed plan, and answers follow-up questions ("Is it safe to open windows today?")
  grounded in today's reading.
* **The model never invents numbers.** All AQI, exposure and CO₂ figures come from deterministic code.
  After generation, every number in the brief is checked against the facts; if anything is unfamiliar the
  app discards the text and uses the rule-based brief (`src/assistant.js`, `numbersAreGrounded`).
* **Prompt-injection hardening.** User questions are sanitised, fenced in `<user_question>` tags and
  treated as data by the system prompt. Output is stripped of markup and rendered with `textContent`.
* **Graceful degradation.** No API key, quota exhausted, timeout or blocked response: the app still returns a
  complete, translated plan. The UI labels which source wrote each text.

## The impact model

Exposure is a ventilation-weighted 24-hour average of PM2.5 over time spent outdoors, commuting, exercising
and indoors (`src/advisor.js`, `MODEL`). Each recommendation is scored by re-running the model with only that
change applied; the whole-plan number applies them all.

| Assumption | Value |
| --- | --- |
| Indoor/outdoor PM2.5 ratio: tight / average / leaky home | 0.4 / 0.6 / 0.8 |
| Purifier effect on indoor PM2.5 | ×0.4 (about 60% lower) |
| Well-fitted N95 outdoors | ×0.4 |
| Added indoor PM2.5 from biomass cooking / LPG / PNG / coal-wood heating | 35 / 6 / 4 / 25 µg/m³ |
| In-vehicle exposure: car / metro | ×0.6 / ×0.5 of outdoor |
| Exercise breathing rate vs. rest | ×2 |
| CO₂ per km: car / auto / two-wheeler / bus / metro | 0.17 / 0.08 / 0.04 / 0.03 / 0.03 kg |
| Cigarette equivalent | 22 µg/m³ PM2.5 over 24 h ≈ 1 cigarette (rule of thumb) |

These are **indicative planning factors**, not medical or regulatory measurements, and the UI says so.
Individual effects are computed separately and overlap when combined (the UI notes this).

## Run it

Requires Node 20.12+. There are **no npm dependencies** to install.

```bash
cp .env.example .env        # optionally add GEMINI_API_KEY
npm start                   # http://localhost:3000
npm run lint                # syntax & static verification across all files
npm test                    # 89 unit & integration tests, 100% offline
npm run check               # unified quality gate (runs lint + test in one command)
npm run test:coverage       # 100.00% line coverage of all src/ modules (99.97% overall)
```

Docker: `docker build -t saans-saathi . && docker run -p 3000:3000 -e GEMINI_API_KEY=... saans-saathi`.
Render: connect the repo (a `render.yaml` blueprint is included) and set `GEMINI_API_KEY`.

### Architecture & Design Patterns

For a full technical breakdown of the architecture, design patterns, type safety, and defensive engineering, see **[ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

### API

| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | Status and whether Gemini is configured |
| `GET /api/geocode?q=Pune` | Place search (Open-Meteo geocoding) |
| `POST /api/advice` | `{ lang, location | manual, profile }` → AQI, forecast, best window, ranked actions with impact, brief |
| `POST /api/ask` | `{ question, lang, context }` → grounded answer |

Errors are always `{ "error": { "code", "message", "field?" } }` with a proper status (400, 404, 413, 415, 429, 502).

## Quality

* **Code quality**: small single-purpose ES modules, comprehensive JSDoc type annotations across domain models and controllers, zero dependencies, factory patterns and dependency injection for full offline testability, unified quality pipeline (`npm run check`). Detailed in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
* **Security**: strict CSP (no inline script or style), `nosniff`, frame denial, no secrets in URLs or the client,
  server-side validation of every field with allow-lists and ranges, 16 KB body cap, per-IP rate limits (stricter for AI),
  request timeouts, path-traversal-proof static serving, errors never leak internals, output rendered via `textContent`, and the
  Gemini key is sent in a header and only from the server.
* **Efficiency**: zero-dependency server, 10-minute per-location cache for air data, one upstream air-quality call per plan (cached),
  small static assets and no build step. Total transfer size under 27 KB gzipped.
* **Testing**: 89 tests across the AQI maths, validation, rule engine, Gemini guardrails (with mocked API), the HTTP server
  (with mocked upstreams), caching, rate limiting and the UI helpers. 100.00% line coverage for all src/ modules. CI runs on Node 20 and 22.
* **Accessibility**: automated axe-core audit with 0 WCAG 2.1/2.2 AA violations in light and dark themes, English, Hindi and Marathi, desktop and
  phone widths. Skip link, labelled controls, fieldsets, visible focus, 44 px targets, `aria-live` status, focus moved to results,
  colour never the only signal (category text, numbers, data table behind every chart), `prefers-reduced-motion`,
  forced-colors and print styles, and `lang` updated per language.
* **Problem alignment**: see the table above; every point of the brief maps to a feature.

## Limitations (stated plainly)

* Air data is modelled (CAMS), not a ground-sensor reading, so it can differ from a nearby CPCB station. A manual PM2.5 entry is always available.
* AQI is computed from the hourly modelled values using CPCB breakpoints. It is indicative, not an official AQI.
* Impact numbers are estimates from stated assumptions. Nothing here is medical advice.
* Rate limiting and caching are in-memory and per instance.

## Project layout

```
server.js          entry point (graceful shutdown)
src/               app (HTTP), advisor (rule engine + impact model), assistant (Gemini), aqi, airquality, geo, validate, i18n
public/            accessible UI (HTML, CSS, ES modules); en / hi / mr
test/              node:test suites
docs/SUBMISSION.md answers for the submission form, demo script and LinkedIn post
```

## Data sources

[Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api) and
[Geocoding API](https://open-meteo.com/en/docs/geocoding-api) (CC BY 4.0, generated using Copernicus Atmosphere Monitoring Service data),
[Gemini API](https://ai.google.dev/), India CPCB National AQI breakpoints.

MIT licensed.
