# System Architecture & Code Design: Saans Saathi (साँस साथी)

This document provides a comprehensive technical overview of the software architecture, design patterns, security controls, and quality engineering standards employed in Saans Saathi.

---

## 1. Architectural Philosophy

Saans Saathi is engineered according to three core design tenets:

1. **Zero Runtime Dependencies**: The entire server and client are constructed using native Node.js (v20.12+) and standard Web APIs (`fetch`, `AbortController`, `node:test`, `crypto`, `zlib`). This eliminates dependency vulnerabilities, minimizes maintenance overhead, and guarantees instantaneous cold starts.
2. **Deterministic Truth & Zero-Hallucination AI**: All air quality metrics (CPCB AQI, 24-hour forecast, ventilation-weighted exposure, CO₂ emissions, cigarette equivalents) are calculated strictly by transparent, deterministic domain code. Generative AI (Google Gemini) is utilized solely for narrative synthesis and conversational explanation, constrained by algorithmic post-generation verification.
3. **Graceful Degradation & Resilience**: The system operates with full functionality even when external network APIs (Open-Meteo) or GenAI services (Gemini API) are unreachable or rate-limited. Offline manual sensor entry and deterministic rule-based advice ensure uninterrupted utility.

---

## 2. High-Level System Architecture

```
[ Browser Client ]
  │
  ├── 1. Plain Semantic HTML5 + SVG Sprite
  ├── 2. Responsive CSS3 (Strict Palette, WCAG 2.2 AA, Forced Colors)
  └── 3. Native Vanilla ES Modules (public/app.js, public/lib.js, public/i18n.js)
        │
        │ HTTP REST JSON (Strict CSP, CORS, Rate-Limited)
        ▼
[ Node.js Application Layer (src/app.js) ]
  │
  ├── Security & Transport: Headers, Body Parser (16 KB Cap), Rate Limiters (IP & AI)
  ├── Validation Layer: Schema assertion, prompt-injection sanitization (src/validate.js)
  │
  ├── Upstream atmospheric Gateway:
  │     ├── Open-Meteo CAMS Atmospheric Model (src/airquality.js)
  │     ├── Open-Meteo Geocoding Engine (src/geo.js)
  │     └── In-Memory LRU/TTL Cache (src/cache.js)
  │
  ├── Deterministic Domain Engine:
  │     ├── India CPCB AQI Breakpoints (src/aqi.js)
  │     ├── Ventilation-Weighted 24h Exposure Model (src/advisor.js)
  │     ├── Carbon Avoidance & Commute Model (src/advisor.js)
  │     └── Cleanest Outdoor Window Detection (src/aqi.js)
  │
  └── GenAI Safeguard Layer (src/assistant.js):
        ├── Fact Compilation (JSON Data Boundary)
        ├── Gemini API Call (generateContent, System Prompt Fence)
        ├── Post-Generation Numeric Grounding Verification (numbersAreGrounded)
        └── Offline Rule-Based Fallback
```

---

## 3. Layer Separation of Concerns

### 3.1 Transport & Infrastructure Layer (`server.js`, `src/app.js`, `src/http.js`)
- **Factory Pattern**: `createApp({ env, fetchImpl, now, publicDir })` allows all external dependencies to be injected. The test suite runs 100% offline without opening network sockets or modifying environment variables.
- **Strict Content Security Policy (CSP)**: Completely bans `'unsafe-inline'` and external CDN scripts. Only local, hashed/self resources are executable.
- **Defensive Request Pipeline**:
  - Pre-flight Content-Type validation (`application/json`).
  - Strict 16 KB payload cap to prevent Denial-of-Service (DoS) buffer exhaustion.
  - Safe error boundary: Unhandled exceptions are logged as structured JSON and masked as generic `500 INTERNAL` responses, preventing stack trace or path disclosure.
- **In-Memory Fixed-Window Rate Limiting (`src/ratelimit.js`)**: Independent rate-limiting buckets for standard API endpoints (40 req/min) and AI generation endpoints (10 req/min), returning standard `429 Too Many Requests` with `Retry-After` headers.

### 3.2 Validation & Defense Layer (`src/validate.js`)
- **Type Coercion & Schema Assertion**: Pure functional assertions (`validateAdviceRequest`, `validateAskRequest`, `validateGeocodeQuery`).
- **Input Sanitization**: `cleanText` strips ASCII control codes, null bytes, HTML tags, backticks, and collapses whitespace before data reaches domain logic or LLM prompts.
- **Prompt Injection Defense**: User queries destined for Gemini are sanitized, fenced inside `<user_question>` XML data delimiters, and bound by system instructions treating enclosed tokens strictly as passive data.

### 3.3 Domain Logic & Impact Modeling (`src/aqi.js`, `src/advisor.js`)
- **Official Indian CPCB Standards**: Piecewise linear sub-index interpolation for PM2.5 and PM10 across all 6 national categories (Good, Satisfactory, Moderate, Poor, Very Poor, Severe).
- **Physical Exposure Model**:
  $$\text{Dose} = \sum (\text{Duration}_i \times \text{Concentration}_i \times \text{VentilationRate}_i)$$
  Simulates indoor infiltration factors ($0.4$ for tight homes, $0.8$ for leaky homes), HEPA filtration ($60\%$ reduction), N95 mask protection ($60\%$ reduction), cooking fuel emissions, and in-vehicle transit exposure.
- **Cleanest Window Algorithm**: Scans the 24-hour hourly forecast to isolate the lowest continuous 2-hour PM2.5 average during daytime hours (06:00 to 20:00).

### 3.4 GenAI Safeguard & Grounding Layer (`src/assistant.js`)
- **Zero-Hallucination Numeric Grounding**:
  `numbersAreGrounded(text, facts)` extracts all Arabic and Devanagari numerals from the AI output. If the model introduces any statistic, percentage, or AQI level not present in the pre-computed `facts` JSON, the text is discarded and replaced with the deterministic rule-based copy.
- **Graceful Fallback**: If `GEMINI_API_KEY` is omitted, quota is exhausted, or the upstream API times out, the assistant transparently serves localized, expert-vetted rules copy.

### 3.5 Client Presentation Layer (`public/app.js`, `public/lib.js`, `public/styles.css`)
- **Mathematical Decoupling**: Geometric calculations (`barGeometry`, `gaugeGeometry`, `donutGeometry`) reside in pure, DOM-free modules (`public/lib.js`), enabling unit test coverage in Node.js.
- **Design System**: Warm paper editorial palette (`#faf7f2`, `#12181a`) with a single deep teal brand accent (`#0f5c63`, `#5fc3cb`) and soft gold highlights. CPCB AQI colors are strictly quarantined to quantitative data elements.
- **Accessibility (WCAG 2.2 AA)**: Native HTML5 semantic landmarks, visible focus rings, ARIA live region announcements for dynamic updates, full keyboard tab flow, and high-contrast forced colors support.

---

## 4. Software Design Patterns

| Pattern | Implementation | Purpose |
| :--- | :--- | :--- |
| **Dependency Injection** | `createApp({ fetchImpl, now })`, `createAssistant({ fetchImpl })` | Guarantees deterministic, 100% offline automated testing. |
| **Factory Pattern** | `createRateLimiter`, `createAssistant`, `createApp` | Encapsulates instantiation and state management. |
| **Strategy / Rules Engine** | `buildAdvice` actions matrix | Evaluates profile conditions to recommend prioritized mitigations. |
| **LRU/TTL Caching** | `TtlCache` (`src/cache.js`) | Prevents upstream rate-limit exhaustion by caching atmospheric responses for 10 minutes. |
| **Defensive Exception Hierarchy** | `HttpError` (`src/errors.js`) | Normalizes machine-readable codes and HTTP status mapping without leaking internals. |

---

## 5. Verification & Quality Gates

The codebase enforces automated quality checks via standard npm scripts:

- **Syntax & Linting**: `npm run lint` (`node --check server.js src/*.js public/*.js test/*.test.js`).
- **Unit & Integration Suite**: `npm test` (88 tests verifying offline execution, CPCB math, security attack vectors, and language parity).
- **Test Coverage**: `npm run test:coverage` (99.89% line coverage, 92.90% branch coverage, 98.36% function coverage).
- **Combined Quality Check**: `npm run check` (runs lint and automated test suite in one unified pipeline).
- **Accessibility Gate**: Automated Playwright + axe-core matrix testing across 36 permutations (Light/Dark x en/hi/mr x 3 viewports x landing/results), achieving 0 WCAG 2.2 AA violations.
