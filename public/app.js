import { UI, LANGS, fmt, detectLang } from './i18n.js';
import { barGeometry, buildAdviceRequest, shareText, formatNumber } from './lib.js';

const $ = (id) => document.getElementById(id);
const SVG_NS = 'http://www.w3.org/2000/svg';

const store = {
  get(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(key, value); } catch { /* storage may be blocked */ }
  },
};

const state = { lang: detectLang(store.get('ss.lang')), selected: null, lastBody: null, lastAdvice: null, busy: false };

const t = (key, params) => fmt(UI[state.lang][key] ?? UI.en[key] ?? key, params);

function el(tag, { cls, text, attrs } = {}, children = []) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  for (const [k, v] of Object.entries(attrs ?? {})) node.setAttribute(k, v);
  for (const c of children) node.append(c);
  return node;
}

function announce(message) {
  $('status').textContent = '';
  // A short delay makes screen readers re-announce identical messages.
  setTimeout(() => { $('status').textContent = message; }, 30);
}

function showError(message, focusId) {
  const box = $('formError');
  box.textContent = message;
  box.hidden = false;
  if (focusId && $(focusId)) $(focusId).focus();
}

function clearError() {
  $('formError').hidden = true;
  $('formError').textContent = '';
  $('manualPm25').removeAttribute('aria-invalid');
}

/* ---------- i18n ---------- */

function applyI18n() {
  document.documentElement.lang = state.lang;
  document.querySelectorAll('[data-i18n]').forEach((node) => { node.textContent = t(node.dataset.i18n); });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((node) => { node.setAttribute('placeholder', t(node.dataset.i18nPlaceholder)); });
  document.querySelectorAll('.lang-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === state.lang)));
  document.title = `Saans Saathi: ${t('tagline')}`;
  renderSelected();
}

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

class ApiError extends Error {
  constructor(code, message, field) { super(message); this.code = code; this.field = field; }
}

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

function renderSelected() {
  $('selectedPlace').textContent = state.selected ? `${t('selected')} ${state.selected.name}` : '';
}

function selectPlace(place) {
  state.selected = place;
  renderSelected();
  $('placeResults').hidden = true;
  announce(`${t('selected')} ${place.name}`);
}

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

function saveForm() {
  const v = readForm();
  store.set('ss.form', JSON.stringify({ ...v, manualPm25: '' }));
}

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

function syncCommuteInputs() {
  const wfh = $('commuteMode').value === 'wfh';
  $('commuteKm').disabled = wfh;
  $('commuteDays').disabled = wfh;
}

/* ---------- rendering ---------- */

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
    const item = el('li', { cls: `action p${a.priority}` }, [tags, el('h4', { text: a.title }), el('p', { text: a.tip })]);
    const chips = [];
    if (a.impact.exposurePct) chips.push(el('span', { cls: 'chip', text: t('chipExposure', { n: a.impact.exposurePct }) }));
    if (a.impact.co2KgWeek) chips.push(el('span', { cls: 'chip co2', text: t('chipCo2', { n: formatNumber(a.impact.co2KgWeek) }) }));
    if (chips.length) item.append(el('div', { cls: 'chips' }, chips));
    list.append(item);
  });
}

function renderResults(advice) {
  state.lastAdvice = advice;
  const c = advice.current;

  $('aqiBadge').className = `aqi-badge lvl-${c.level}`;
  $('aqiNum').textContent = c.aqi;
  $('resPlace').textContent = advice.place;
  $('resCategory').textContent = c.categoryLabel;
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
  advice.dayPlan.forEach((s) => plan.append(el('li', {}, [el('span', { cls: 'slot', text: t(s.slot) }), el('span', { text: s.text })])));

  renderActions(advice);
  $('disclaimer').textContent = advice.disclaimer;
  $('results').hidden = false;
}

/* ---------- plan request ---------- */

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

function init() {
  restoreForm();
  applyI18n();
  syncCommuteInputs();

  document.querySelectorAll('.lang-btn').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));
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
