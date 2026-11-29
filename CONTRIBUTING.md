# Contributing to Saans Saathi

Thank you for your interest in contributing to **Saans Saathi**! We welcome community contributions that help families and communities across India breathe cleaner and understand the direct health impact of air quality choices.

---

## 1. Guiding Principles & Architectural Constraints

When contributing to this repository, please respect our core architecture:

1. **Zero External Dependencies at Runtime**:
   - The production server and client must rely strictly on standard Node.js built-in modules (`node:http`, `node:crypto`, `node:fs`, `node:path`) and standard Web APIs (`fetch`, `DOM`, `SVG`).
   - Do NOT introduce external npm packages into `dependencies`.
2. **Strict Security & Privacy**:
   - The Content Security Policy (CSP) enforces `default-src 'self'` without `'unsafe-inline'` or `'unsafe-eval'`.
   - Never log, expose, or pass API keys (such as `GEMINI_API_KEY`) to the client or console.
   - User inputs must always be validated and sanitized server-side via `src/validate.js`.
3. **High Accessibility Standards (WCAG 2.2 AA)**:
   - All interactive elements must maintain a minimum 44×44px touch target.
   - 0 automated axe-core accessibility violations.
   - Support `prefers-reduced-motion`, `forced-colors`, and dark mode.
4. **100% Offline Testability**:
   - All tests in `test/` must run 100% offline without network calls or external sockets, utilizing mock injection.
   - Maintain ≥ 99.5% test line coverage across all logic and server modules.

---

## 2. Development Setup

### Prerequisites
- **Node.js**: v20.12.0 or later (LTS recommended)
- **Git**

### Installation
Clone the repository and run the pre-flight checks:

```bash
git clone https://github.com/http-pruthvi/promptwarsC6.git
cd saans-saathi

# Run the complete test suite and syntax linter
npm run check
```

---

## 3. Available Scripts

| Command | Description |
| :--- | :--- |
| `npm start` | Boots the production HTTP server on port 3000 (or `PORT`). |
| `npm run dev` | Starts server with Node.js built-in file watcher (`node --watch`). |
| `npm test` | Runs the test suite using Node's native test runner (`node --test`). |
| `npm run test:coverage` | Runs tests with native line and branch coverage analysis. |
| `npm run lint` | Verifies syntax and static validity across all JavaScript files. |
| `npm run check` | Unified pre-commit quality gate running both linting and testing. |

---

## 4. Coding Standards

- **Code Style**: 2 spaces indentation, single quotes for strings, semicolons required, camelCase variables/functions, UPPER_SNAKE_CASE constants.
- **Documentation**: All public functions and classes must be documented with comprehensive JSDoc annotations, specifying `@param`, `@returns`, and `@throws`.
- **Error Handling**: Use the typed `HttpError` class in `src/errors.js` for expected HTTP client errors. Never leak raw stack traces or internal server error objects in JSON responses.
- **Color Discipline**: As per project design rules, the 6 CPCB AQI colors are strictly reserved for data visualization (AQI gauge, forecast chart, and category pill). All other UI components use the monochrome teal and warm neutral palette.

---

## 5. Pull Request Guidelines

1. Create a feature branch: `git checkout -b feature/your-feature-name`.
2. Ensure `npm run check` passes with 0 failures before committing.
3. Commit with concise, conventional commit messages (`feat: ...`, `fix: ...`, `docs: ...`, `test: ...`).
4. Submit your Pull Request against the `main` branch with a clear description of the problem solved.
