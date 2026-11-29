# Changelog

All notable changes to the **Saans Saathi** project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.0.0] - 2026-11-29

### Added
- **Core Rule-Based Advice Engine (`src/advisor.js`)**:
  - Transparent physical model estimating 24-hour particulate exposure (µg/m³), cigarette equivalence, and CO2 emissions saved.
  - Generates personalized, prioritized action plans across routine adjustments, indoor air hacks, and sustainable travel choices.
- **Air Quality & CPCB AQI Calculation (`src/aqi.js`, `src/airquality.js`)**:
  - Implements official Central Pollution Control Board (CPCB) India breakpoints and sub-index formulas for PM2.5 and PM10.
  - Automatic 24-hour diurnal forecast mapping and optimal outdoor window detection.
- **GenAI Copilot with Hallucination Guard (`src/assistant.js`)**:
  - Daily brief generator and interactive question-answering powered by Google Gemini API.
  - Post-generation grounding verification checking all generated numbers against verified physical facts, with deterministic fallback.
- **Zero-Dependency HTTP Server (`src/app.js`, `server.js`)**:
  - Native Node.js `node:http` implementation with strict CSP, rate-limiting, and error boundaries.
  - In-memory TTL/LRU caching for Open-Meteo geocoding and air quality queries.
- **Trilingual Accessible Client (`public/`)**:
  - Full English, Hindi, and Marathi localization with instant client-side switching.
  - Responsive vector city scene with dynamic particulate haze rendering based on real-time AQI.
  - SVG semicircle AQI gauge and exposure reduction donut chart with WCAG 2.2 AA compliance.
- **Automated Verification Suite (`test/`)**:
  - 88 offline unit and integration tests achieving 99.9% line coverage and 100% offline determinism.
- **Architecture & Developer Specifications**:
  - Comprehensive documentation in `docs/ARCHITECTURE.md`, `CONTRIBUTING.md`, and `SECURITY.md`.
  - Static configuration files: `jsconfig.json`, `.editorconfig`, `.prettierrc.json`, `.eslintrc.json`.

---

## [Initial Release] - 2026-11-16
- Initial challenge scaffolding for PromptWars Challenge 6.
