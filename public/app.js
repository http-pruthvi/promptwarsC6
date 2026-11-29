/**
 * @fileoverview Main client-side application controller for Saans Saathi.
 * Handles DOM interaction, form state persistence, location selection,
 * asynchronous plan generation, interactive Q&A via Gemini API, and dynamic
 * SVG data visualizations (CPCB AQI gauge, diurnal forecast, exposure donut).
 */

import { UI, LANGS, fmt, detectLang } from './i18n.js';
import { barGeometry, buildAdviceRequest, shareText, formatNumber, gaugeGeometry, donutGeometry } from './lib.js';

/**
 * Shorthand document.getElementById lookup.
 * @param {string} id Element ID
 * @returns {HTMLElement|null}
 */
const $ = (id) => document.getElementById(id);

/** @constant {string} SVG namespace URI for procedural vector elements */
const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Resilient localStorage wrapper with try/catch fallbacks.
 * Prevents throwing when localStorage is disabled or restricted.
 */
const store = {
  /**
   * Retrieves an item from storage.
   * @param {string} key Storage key
   * @returns {string|null} Stored value or null
   */
  get(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  /**
   * Persists an item to storage.
   * @param {string} key Storage key
   * @param {string} value Value to store
   */
  set(key, value) {
    try { localStorage.setItem(key, value); } catch { /* storage may be blocked */ }
  },
};

/**
 * Application state container.
 * @typedef {Object} AppState
 * @property {'en'|'hi'|'mr'} lang Active UI language code
 * @property {{ lat: number, lon: number, name: string }|null} selected Resolved geocoded location
 * @property {Object|null} lastBody Cached advice request payload for re-translations
 * @property {Object|null} lastAdvice Cached advice response for Q&A context and sharing
 * @property {boolean} busy Loading indicator lock
 */

/** @type {AppState} */
const state = { lang: detectLang(store.get('ss.lang')), selected: null, lastBody: null, lastAdvice: null, busy: false };

/**
 * Formats a localized UI string by key with template substitutions.
 * @param {string} key Localization dictionary key
 * @param {Record<string, string|number>} [params] Template parameters
 * @returns {string} Formatted localized string
 */
const t = (key, params) => fmt(UI[state.lang][key] ?? UI.en[key] ?? key, params);

/**
 * Declarative DOM element builder.
 * @param {string} tag HTML tag name
 * @param {Object} [options] Element attributes and text
 * @param {string} [options.cls] CSS class list
 * @param {string} [options.text] Inner text content
 * @param {Record<string, string>} [options.attrs] Attribute key-value pairs
 * @param {Array<Node|string>} [children] Child elements or text nodes
 * @returns {HTMLElement} Created DOM element
 */
function el(tag, { cls, text, attrs } = {}, children = []) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  for (const [k, v] of Object.entries(attrs ?? {})) node.setAttribute(k, v);
  for (const c of children) node.append(c);
  return node;
}

/**
 * Declarative SVG element builder.
 * @param {string} name SVG tag name
 * @param {Record<string, string|number>} [attrs] SVG attributes
 * @param {Array<SVGElement>} [children] Child SVG elements
 * @returns {SVGElement} Created SVG element
 */
function ns(name, attrs = {}, children = []) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  for (const c of children) node.append(c);
  return node;
}

/**
 * Constructs a decorative inline SVG icon referencing the symbol sprite in index.html.
 * @param {string} name Sprite symbol ID suffix (without `i-` prefix)
 * @param {string} [cls='ic'] CSS class name
 * @returns {SVGElement} Decorative SVG icon
 */
function icon(name, cls = 'ic') {
  return ns('svg', { class: cls, 'aria-hidden': 'true', focusable: 'false' }, [ns('use', { href: `#i-${name}` })]);
}

/** @type {Record<string, string>} Mapping from action ID to icon sprite symbol name */
const ACTION_ICONS = {
  shift_exercise: 'clock', exercise_indoors: 'home', n95_mask: 'mask', switch_commute: 'bus', run_purifier: 'fan',
  purifier_care: 'fan', seal_gaps: 'window', smart_ventilation: 'wind', clean_cooking: 'flame', kitchen_vent: 'flame',
  warm_without_burning: 'flame', stop_waste_burning: 'factory', wet_clean: 'drop', protect_children: 'heart',
  protect_elderly: 'heart', protect_respiratory: 'heart', protect_pregnancy: 'heart', community_share: 'people', myth_plants: 'leaf',
};

/** @type {Record<string, string>} Mapping from day-plan time slot to icon sprite symbol name */
const SLOT_ICONS = { morning: 'sunrise', midday: 'sun', evening: 'moon' };

/**
 * Builds an icon chip container with unified brand teal styling.
 * @param {string} name Icon sprite symbol name
 * @returns {HTMLElement} Chip icon element
 */
function chipIcon(name) {
  return el('span', { cls: 'chip-ic' }, [icon(name)]);
}

/**
 * Dispatches an accessible message to screen readers via an aria-live region.
 * @param {string} message Message announced to assistive technologies
 */
function announce(message) {
  $('status').textContent = '';
  // A short delay makes screen readers re-announce identical messages.
  setTimeout(() => { $('status').textContent = message; }, 30);
}

/**
 * Displays a visible form validation or network error alert.
 * @param {string} message User-facing error message
 * @param {string} [focusId] Optional element ID to move keyboard focus to
 */
function showError(message, focusId) {
  const box = $('formError');
  box.textContent = message;
  box.hidden = false;
  if (focusId && $(focusId)) $(focusId).focus();
}

/**
 * Resets and hides any active form validation error messages.
 */
function clearError() {
  $('formError').hidden = true;
  $('formError').textContent = '';
  $('manualPm25').removeAttribute('aria-invalid');
}

/* ---------- i18n ---------- */

/**
 * Applies the current language translation strings across all data-i18n DOM nodes.
 */
function applyI18n() {
  document.documentElement.lang = state.lang;
  document.querySelectorAll('[data-i18n]').forEach((node) => { node.textContent = t(node.dataset.i18n); });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((node) => { node.setAttribute('placeholder', t(node.dataset.i18nPlaceholder)); });
  document.querySelectorAll('.seg-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === state.lang)));
  document.title = `Saans Saathi: ${t('tagline')}`;
  renderSelected();
}

/**
 * Switches the active application language and re-translates the current view.
 * @param {'en'|'hi'|'mr'} lang Selected language code
 */
async function setLang(lang) {
  if (!LANGS.includes(lang) || lang === state.lang) return;
  state.lang = lang;
  store.set('ss.lang', lang);
  applyI18n();
  if (state.lastBody && !state.busy) {
    state.lastBody = { ...state.lastBody, lang };
    await requestPlan({ silent: true });
  }
}

/* ---------- API ---------- */

/**
 * Structured client API error carrying an error code and optional invalid field.
 */
class ApiError extends Error {
  /**
   * @param {string} code Machine-readable error code
   * @param {string} message Human-readable localized error message
   * @param {string} [field] Specific invalid input field identifier
   */
  constructor(code, message, field) { super(message); this.code = code; this.field = field; }
}

/**
 * Asynchronous JSON API client with error mapping and timeout handling.
 * @param {string} path Endpoint URI
 * @param {Object} [options] Fetch configuration
 * @param {'GET'|'POST'} [options.method='GET'] HTTP method
 * @param {Object} [options.body] Request payload
 * @throws {ApiError} Throws normalized client API error
 * @returns {Promise<any>} Parsed response data
 */
async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('NETWORK', t('errGeneric'));
  }
  let data = null;
  try { data = await res.json(); } catch { /* non-JSON error */ }
  if (!res.ok) throw new ApiError(data?.error?.code ?? 'ERROR', data?.error?.message ?? t('errGeneric'), data?.error?.field);
  return data;
}

/**
 * Resolves user-friendly localized copy for an ApiError instance.
 * @param {ApiError} err Error thrown by API call
 * @returns {string} Localized message
 */
function messageFor(err) {
  switch (err.code) {
    case 'RATE_LIMITED': return t('errRate');
    case 'AQ_UNAVAILABLE':
    case 'AQ_NO_DATA': return t('errDataFail');
    case 'PLACE_NOT_FOUND': return t('errPlace');
    case 'INVALID_INPUT': return err.message;
    default: return t('errGeneric');
  }
}

/* ---------- location ---------- */

/**
 * Updates the visual selection tag showing the currently selected location.
 */
function renderSelected() {
  $('selectedPlace').textContent = state.selected ? `${t('selected')} ${state.selected.name}` : '';
}

/**
 * Updates selected place state and announces the choice to assistive tech.
 * @param {{ lat: number, lon: number, name: string }} place Resolved place entity
 */
function selectPlace(place) {
  state.selected = place;
  renderSelected();
  $('placeResults').hidden = true;
  announce(`${t('selected')} ${place.name}`);
}

/**
 * Geocodes the text input in the city search field and populates search results.
 */
async function searchPlace() {
  clearError();
  const q = $('place').value.trim();
  if (q.length < 2) { showError(t('errNeedLocation'), 'place'); return; }
  $('searchBtn').disabled = true;
  try {
    const { results } = await api(`/api/geocode?q=${encodeURIComponent(q)}`);
    const list = $('placeList');
    list.replaceChildren();
    if (results.length === 0) {
      showError(t('noPlaces'), 'place');
      $('placeResults').hidden = true;
      return;
    }
    results.forEach((r) => {
      const label = [r.name, r.admin1, r.country].filter(Boolean).join(', ');
      const btn = el('button', { cls: 'place-btn', text: label, attrs: { type: 'button' } });
      btn.addEventListener('click', () => selectPlace({ lat: r.latitude, lon: r.longitude, name: label }));
      list.append(el('li', {}, [btn]));
    });
    $('placeResults').hidden = false;
    list.querySelector('button')?.focus();
  } catch (err) {
    showError(messageFor(err), 'place');
  } finally {
    $('searchBtn').disabled = false;
  }
}

/**
 * Requests device GPS coordinates via HTML5 Geolocation API.
 */
function useMyLocation() {
  clearError();
  if (!navigator.geolocation) { showError(t('locDenied'), 'place'); return; }
  announce(t('locating'));
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const { latitude, longitude } = pos.coords;
      selectPlace({ lat: Number(latitude.toFixed(4)), lon: Number(longitude.toFixed(4)), name: `${latitude.toFixed(2)}, ${longitude.toFixed(2)}` });
    },
    () => showError(t('locDenied'), 'place'),
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
  );
}

/* ---------- form state ---------- */

/**
 * Serializes all input controls into a raw form data object.
 * @returns {Record<string, any>} Form snapshot
 */
function readForm() {
  return {
    selected: state.selected,
    placeQuery: $('place').value,
    manualPm25: $('manualPm25').value,
    sensitive: [...document.querySelectorAll('input[name="sensitive"]:checked')].map((i) => i.value),
    commuteMode: $('commuteMode').value,
    commuteKm: $('commuteKm').value,
    commuteDays: $('commuteDays').value,
    cooking: $('cooking').value,
    heating: $('heating').value,
    sealing: $('sealing').value,
    purifier: $('purifier').checked,
    outdoorExercise: $('outdoorExercise').checked,
    wasteBurning: $('wasteBurning').checked,
  };
}

/**
 * Saves current form values into localStorage for seamless recovery.
 */
function saveForm() {
  const v = readForm();
  store.set('ss.form', JSON.stringify({ ...v, manualPm25: '' }));
}

/**
 * Restores previously stored form values from localStorage.
 */
function restoreForm() {
  let v = null;
  try { v = JSON.parse(store.get('ss.form') ?? 'null'); } catch { v = null; }
  if (!v || typeof v !== 'object') return;
  if (v.selected && Number.isFinite(v.selected.lat) && Number.isFinite(v.selected.lon)) {
    state.selected = { lat: v.selected.lat, lon: v.selected.lon, name: String(v.selected.name ?? '').slice(0, 80) };
  }
  $('place').value = String(v.placeQuery ?? '').slice(0, 80);
  document.querySelectorAll('input[name="sensitive"]').forEach((i) => { i.checked = Array.isArray(v.sensitive) && v.sensitive.includes(i.value); });
  for (const id of ['commuteMode', 'cooking', 'heating', 'sealing']) {
    const select = $(id);
    if ([...select.options].some((o) => o.value === v[id])) select.value = v[id];
  }
  if (Number.isFinite(Number(v.commuteKm))) $('commuteKm').value = v.commuteKm;
  if (Number.isFinite(Number(v.commuteDays))) $('commuteDays').value = v.commuteDays;
  $('purifier').checked = Boolean(v.purifier);
  $('outdoorExercise').checked = Boolean(v.outdoorExercise);
  $('wasteBurning').checked = Boolean(v.wasteBurning);
}

/**
 * Enables or disables commute distance/frequency inputs when Work-From-Home is active.
 */
function syncCommuteInputs() {
  const wfh = $('commuteMode').value === 'wfh';
  $('commuteKm').disabled = wfh;
  $('commuteDays').disabled = wfh;
}

/* ---------- rendering ---------- */

/**
 * Renders the 24-hour diurnal forecast SVG bar chart and accessible data table.
 * @param {Object} advice Advice payload from API
 */
function renderChart(advice) {
  const host = $('chart');
  host.replaceChildren();
  const tbody = $('forecastTable').querySelector('tbody');
  tbody.replaceChildren();
  const fc = advice.forecast;
  if (!fc.length) { host.hidden = true; $('forecastTable').closest('details').hidden = true; return; }
  host.hidden = false;
  $('forecastTable').closest('details').hidden = false;

  const g = barGeometry(fc, advice.bestWindow);
  const values = fc.map((f) => f.pm25).filter(Number.isFinite);
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${g.width} ${g.height}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-labelledby', 'chartTitle chartDesc');
  const title = document.createElementNS(SVG_NS, 'title');
  title.id = 'chartTitle';
  title.textContent = t('forecastTitle');
  const desc = document.createElementNS(SVG_NS, 'desc');
  desc.id = 'chartDesc';
  desc.textContent = t('chartDesc', { min: formatNumber(Math.min(...values)), max: formatNumber(Math.max(...values)) });
  svg.append(title, desc);

  const add = (name, attrs, text) => {
    const n = document.createElementNS(SVG_NS, name);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    if (text !== undefined) n.textContent = text;
    svg.append(n);
    return n;
  };

  if (g.bestRect) add('rect', { class: 'best', ...g.bestRect, rx: 4 });
  g.yTicks.forEach((tk) => {
    add('line', { class: 'axis', x1: 34, x2: g.width - 6, y1: tk.y, y2: tk.y });
    add('text', { class: 'tick', x: 30, y: tk.y + 4, 'text-anchor': 'end' }, Math.round(tk.value));
  });
  g.bars.forEach((b) => add('rect', { class: `bar l${b.level}`, x: b.x, y: b.y, width: b.width, height: Math.max(b.height, 1), rx: 2 }));
  g.xTicks.forEach((tk) => add('text', { class: 'tick', x: tk.x, y: g.height - 6, 'text-anchor': 'middle' }, tk.label));
  host.append(svg);

  fc.forEach((f) => {
    const row = el('tr', {}, [
      el('th', { text: f.time.slice(11, 16), attrs: { scope: 'row' } }),
      el('td', { text: f.pm25 === null ? '–' : formatNumber(f.pm25) }),
      el('td', { text: f.level === null ? '–' : t('levels')[f.level] }),
    ]);
    tbody.append(row);
  });
}

/**
 * Renders prioritized actionable recommendation cards with quantified impact badges.
 * @param {Object} advice Advice payload containing actions array
 */
function renderActions(advice) {
  const list = $('actionList');
  list.replaceChildren();
  advice.actions.forEach((a) => {
    const tags = el('div', { cls: 'tags' }, [
      el('span', { cls: 'tag prio', text: t(`prio_${a.priority}`) }),
      el('span', { cls: 'tag', text: t(`cat_${a.category}`) }),
      el('span', { cls: 'tag', text: t(`effort_${a.effort}`) }),
      el('span', { cls: 'tag', text: t(`cost_${a.cost}`) }),
    ]);
    const body = el('div', { cls: 'a-body' }, [tags, el('h4', { text: a.title }), el('p', { text: a.tip })]);
    const chips = [];
    if (a.impact.exposurePct) chips.push(el('span', { cls: 'chip', text: t('chipExposure', { n: a.impact.exposurePct }) }));
    if (a.impact.co2KgWeek) chips.push(el('span', { cls: 'chip co2', text: t('chipCo2', { n: formatNumber(a.impact.co2KgWeek) }) }));
    if (chips.length) body.append(el('div', { cls: 'chips' }, chips));
    const ic = chipIcon(ACTION_ICONS[a.id] ?? 'check');
    list.append(el('li', { cls: `action p${a.priority}` }, [ic, body]));
  });
}

/**
 * Renders the 6-tier CPCB AQI semicircle gauge with needle and tier arcs.
 * @param {Object} c Current air quality object containing aqi, level, categoryLabel
 */
function renderGauge(c) {
  const host = $('gauge');
  host.replaceChildren();
  const g = gaugeGeometry(c.aqi);
  const svg = ns('svg', { viewBox: '0 0 240 190', role: 'img', 'aria-label': t('gaugeLabel', { aqi: c.aqi, cat: c.categoryLabel }) });
  g.segments.forEach((s) => svg.append(ns('path', { d: s.d, class: `gseg l${s.level}${s.level === c.level ? ' on' : ''}`, fill: 'none', 'stroke-width': 18 })));
  svg.append(
    ns('g', { class: 'needle', transform: `rotate(${g.needleAngle} ${g.cx} ${g.cy})` }, [
      ns('line', { x1: g.cx, y1: g.cy, x2: g.cx, y2: g.cy - 76 }),
      ns('circle', { cx: g.cx, cy: g.cy, r: 9 }),
    ]),
  );
  const txt = (attrs, text) => { const n = ns('text', { 'aria-hidden': 'true', ...attrs }); n.textContent = text; return n; };
  svg.append(txt({ class: 'g-num', x: g.cx, y: 168, 'text-anchor': 'middle' }, String(c.aqi)));
  svg.append(txt({ class: 'g-cap', x: g.cx, y: 184, 'text-anchor': 'middle' }, 'AQI'));
  svg.append(txt({ class: 'g-end', x: 20, y: 136, 'text-anchor': 'middle' }, '0'));
  svg.append(txt({ class: 'g-end', x: 220, y: 136, 'text-anchor': 'middle' }, '500'));
  host.append(svg);
}

/**
 * Renders the circular SVG exposure reduction percentage donut chart.
 * @param {number} pct Percentage reduction (0-100)
 */
function renderDonut(pct) {
  const host = $('donut');
  host.replaceChildren();
  const d = donutGeometry(pct);
  const svg = ns('svg', { viewBox: '0 0 100 100', role: 'img', 'aria-label': `${d.pct}% ${t('donutCap')}` });
  svg.append(ns('circle', { class: 'track', cx: 50, cy: 50, r: d.r }));
  svg.append(ns('circle', { class: 'val', cx: 50, cy: 50, r: d.r, 'stroke-dasharray': `${d.dash} ${d.gap}`, transform: 'rotate(-90 50 50)' }));
  const num = ns('text', { class: 'd-num', x: 50, y: 52, 'text-anchor': 'middle', 'aria-hidden': 'true' });
  num.textContent = `−${d.pct}%`;
  const cap = ns('text', { class: 'd-cap', x: 50, y: 66, 'text-anchor': 'middle', 'aria-hidden': 'true' });
  cap.textContent = t('donutCap');
  svg.append(num, cap);
  host.append(svg);
}

/**
 * Coordinates rendering of all results sections once an advice plan is returned.
 * @param {Object} advice Complete advice payload from /api/advice
 */
function renderResults(advice) {
  state.lastAdvice = advice;
  const c = advice.current;

  $('resHero').className = `card hero lvl-${c.level}`;
  document.body.dataset.level = String(c.level);
  renderGauge(c);
  $('resPlace').textContent = advice.place;
  $('resCategory').textContent = c.categoryLabel;
  $('resCategory').className = `cat-pill lvl-${c.level}`;
  const pmLine = t(c.pm25Estimated ? 'pmLineEst' : 'pmLine', { pm25: formatNumber(c.pm25) });
  $('resMeta').textContent = c.pm10 === null ? pmLine : `${pmLine} · ${t('pm10Line', { pm10: formatNumber(c.pm10) })}`;
  $('resCigs').textContent = t('cigs', { n: formatNumber(c.cigarettesPerDay) });

  $('briefText').textContent = advice.brief;
  $('briefBadge').textContent = advice.ai.source === 'gemini' ? t('aiBadge') : t('rulesBadge');

  const im = advice.impact;
  const top = Math.max(im.baselinePm25, 1);
  $('meterNow').max = top;
  $('meterNow').value = im.baselinePm25;
  $('meterPlan').max = top;
  $('meterPlan').value = im.withPlanPm25;
  $('meterNowVal').textContent = `${formatNumber(im.baselinePm25)} µg/m³`;
  $('meterPlanVal').textContent = `${formatNumber(im.withPlanPm25)} µg/m³`;
  renderDonut(im.reductionPct);
  $('impactSummary').textContent = im.co2KgPerWeek > 0
    ? t('impactSummary', { pct: im.reductionPct, co2: formatNumber(im.co2KgPerWeek) })
    : t('impactSummaryNoCo2', { pct: im.reductionPct });

  const w = advice.bestWindow;
  $('windowText').textContent = w
    ? t('windowText', { start: w.start, end: w.end, avg: formatNumber(w.avgPm25) })
    : advice.forecast.length ? t('noWindow') : '';
  renderChart(advice);
  $('forecastCard').hidden = advice.forecast.length === 0;

  const plan = $('dayPlan');
  plan.replaceChildren();
  advice.dayPlan.forEach((s) => {
    const name = SLOT_ICONS[s.slot] ?? 'sun';
    plan.append(el('li', {}, [el('span', { cls: 'slot' }, [chipIcon(name), el('span', { text: t(s.slot) })]), el('span', { text: s.text })]));
  });

  renderActions(advice);
  $('disclaimer').textContent = advice.disclaimer;
  $('results').hidden = false;
}

/* ---------- plan request ---------- */

/**
 * Dispatches an asynchronous request to /api/advice using cached request body.
 * @param {Object} [options] Call options
 * @param {boolean} [options.silent=false] Whether to suppress aria-live announcements and focus shifts
 */
async function requestPlan({ silent = false } = {}) {
  state.busy = true;
  $('submitBtn').disabled = true;
  if (!silent) announce(t('loading'));
  try {
    const advice = await api('/api/advice', { method: 'POST', body: state.lastBody });
    renderResults(advice);
    if (advice.degraded) $('manualBox').open = true;
    announce(t('ready'));
    if (!silent) $('h-results').focus();
  } catch (err) {
    if (err.code === 'AQ_UNAVAILABLE' || err.code === 'AQ_NO_DATA') {
      $('manualBox').open = true;
      showError(messageFor(err), 'manualPm25');
    } else {
      showError(messageFor(err), err.field === 'manual.pm25' ? 'manualPm25' : undefined);
      if (err.field === 'manual.pm25') $('manualPm25').setAttribute('aria-invalid', 'true');
    }
  } finally {
    state.busy = false;
    $('submitBtn').disabled = false;
  }
}

/**
 * Primary form submission event listener.
 * Validates inputs, persists selections to storage, and initiates plan creation.
 * @param {Event} event Form submit event
 */
async function onSubmit(event) {
  event.preventDefault();
  clearError();
  saveForm();
  try {
    state.lastBody = buildAdviceRequest(readForm(), state.lang);
  } catch (err) {
    showError(t(err.key ?? 'errGeneric'), 'place');
    return;
  }
  await requestPlan();
}

/**
 * Q&A assistant form submission event listener.
 * Sends sanitized user question and current air quality context to /api/ask.
 * @param {Event} event Form submit event
 */
async function onAsk(event) {
  event.preventDefault();
  const question = $('question').value.trim();
  const out = $('answer');
  if (question.length < 3) { out.replaceChildren(el('p', { text: t('errNeedQuestion') })); return; }
  $('askBtn').disabled = true;
  out.replaceChildren(el('p', { text: t('thinking') }));
  const a = state.lastAdvice;
  const context = a ? { place: a.place, aqi: a.current.aqi, pm25: a.current.pm25, level: a.current.level } : undefined;
  try {
    const res = await api('/api/ask', { method: 'POST', body: { question, lang: state.lang, context } });
    out.replaceChildren(
      el('p', { text: res.answer }),
      el('p', { cls: 'badge', text: res.ai.source === 'gemini' ? t('aiAnswerBadge') : t('rulesAnswerBadge') }),
    );
  } catch (err) {
    out.replaceChildren(el('p', { text: messageFor(err) }));
  } finally {
    $('askBtn').disabled = false;
  }
}

/**
 * Web Share API dispatcher with clipboard fallback.
 */
async function onShare() {
  if (!state.lastAdvice) return;
  const text = shareText(state.lastAdvice, UI[state.lang]);
  try {
    if (navigator.share) {
      await navigator.share({ title: 'Saans Saathi', text });
      return;
    }
    await navigator.clipboard.writeText(text);
    announce(t('copied'));
  } catch {
    /* user cancelled or clipboard blocked */
  }
}

/* ---------- init ---------- */

/**
 * Application initialization lifecycle.
 * Restores persisted state, sets up language bindings, and registers DOM event listeners.
 */
function init() {
  restoreForm();
  applyI18n();
  syncCommuteInputs();

  document.querySelectorAll('.seg-btn').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));
  $('planForm').addEventListener('submit', onSubmit);
  $('planForm').addEventListener('change', saveForm);
  $('commuteMode').addEventListener('change', syncCommuteInputs);
  $('searchBtn').addEventListener('click', searchPlace);
  $('place').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); searchPlace(); } });
  $('place').addEventListener('input', () => { state.selected = null; renderSelected(); });
  $('geoBtn').addEventListener('click', useMyLocation);
  $('askForm').addEventListener('submit', onAsk);
  $('shareBtn').addEventListener('click', onShare);
}

init();
