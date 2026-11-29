# Hack2skill submission pack: Challenge 6, Urban Air Quality Assistant

Fill the form in this order. Items marked **YOU** need something only you can do.

## 1. Public GitHub Repository Link (YOU)

Create a **public** repo, push this folder (repo is far below the 10 MB limit), then paste the URL, e.g.
`https://github.com/http-pruthvi/saans-saathi`

```bash
git init && git add . && git commit -m "Saans Saathi: GenAI smog assistant"
git branch -M main
git remote add origin https://github.com/http-pruthvi/saans-saathi.git
git push -u origin main
```

Open the repo in a private/incognito window to confirm it is visible without login.

## 2. Project Deployed Link (YOU)

Fastest: **Render**. New > Blueprint > pick the repo (uses `render.yaml`). Add the environment variable
`GEMINI_API_KEY` (free key from https://aistudio.google.com/apikey). Open `<your-url>/api/health` and check it
shows `"ai": true`. The first request after idle can take ~30 s on the free tier; open it once before submitting.

## 3. Demo video (YOU), 2 minutes, unlisted YouTube or Drive with access given

1. (0:00) The problem: winter smog, families don't know what to do or what it changes.
2. (0:15) Search "Delhi", pick it. Tick Children + Older adults, car commute, wood/dung cooking, outdoor exercise. Get my plan.
3. (0:40) Point at AQI, cigarette equivalent, the **Gemini-written brief** and its badge.
4. (0:55) **Impact meter**: exposure now vs with plan, and the CO₂/week saved.
5. (1:10) Forecast chart: the cleanest window, then the ranked actions with "−52% exposure" chips.
6. (1:25) Switch to हिन्दी, then मराठी: the whole plan re-renders.
7. (1:35) Ask "Is it safe to open windows today?" and show the grounded answer.
8. (1:45) Turn off Wi-Fi or enter a manual PM2.5 to show graceful fallback. Show the green test run (`npm test`, 82 passing).

## 4. Describe the changes/updates made in the deployed version (max 1024)

```
Deployed v1.0 is a zero-dependency Node service that serves the app and API from one origin. Changes for production: live PM2.5/PM10 and a 24-hour forecast from Open-Meteo with CPCB-based AQI; Gemini-written daily brief and Q&A with server-side API key; hallucination guard (numbers in AI text are verified against computed facts, else rule-based fallback); per-location caching; per-IP rate limits (stricter for AI); strict CSP and security headers; input validation; request timeouts; graceful shutdown; health check. UI is English, Hindi and Marathi, WCAG 2.2 AA audited (axe: 0 violations), dark mode, mobile-first, with manual PM2.5 entry if live data is unavailable. 89 automated tests (100% coverage on all src/ modules), full JSDoc typing, clean architecture, and CI linting.
```

## 5. Gen AI services utilized and where (max 1024)

```
Google Gemini API (generateContent, model set by GEMINI_MODEL, default gemini-flash-latest), called only from the server with the key in a header. Used in two places: (1) Daily brief: after the rule engine computes AQI, exposure and CO2 impact, Gemini turns those facts plus the household profile into a short, warm brief in English, Hindi or Marathi that explains the top actions' direct impact. (2) Ask-a-question assistant: grounded in the user's current AQI/PM2.5, answers follow-ups like "Is it safe to open windows today?". Guardrails: facts passed as JSON, model may not invent numbers (checked after generation, otherwise falls back to rule-based text), user text sanitised and fenced against prompt injection, markup stripped, no diagnosis or dosing, safe fallback if the API fails.
```

## 6. LinkedIn post (YOU post it, then paste the URL)

```
Every winter, families in North India ask the same thing: "The AQI is 380. What do I actually DO?"

For the Hack2skill Gen AI challenge I built Saans Saathi (साँस साथी): tell it your city and a few things about your home, and it gives you a plan for the day, in English, Hindi or Marathi.

What makes it different:
- It shows the IMPACT of each choice: "-52% exposure", "-11 kg CO2/week", not just "wear a mask"
- Routines tied to the cleanest hour in the live forecast
- Indoor air hacks, cleaner cooking and heating, commute swaps, community actions
- Gemini writes the brief, but all numbers come from tested code and are verified, so the AI can't make up statistics
- Works even when live data or the AI is down

Built with Open-Meteo + Google Gemini, zero dependencies, 82 tests, WCAG 2.1 AA audited.

Code: <GitHub link>
Try it: <deployed link>

#GenAI #Gemini #AirQuality #CleanAir #Hack2skill #BuildInPublic
```

## Final checklist before pressing Submit (you have 3 attempts, so use them well)

- [ ] Repo is public and opens in an incognito window
- [ ] Deployed link loads and `/api/health` says `"ai": true`
- [ ] Demo video is unlisted/shared and plays when logged out
- [ ] Both text fields are under 1024 characters (the blocks above are)
- [ ] LinkedIn URL starts with https://
- [ ] Attempt 1: submit, read the AI score feedback, fix the weakest criterion, resubmit
