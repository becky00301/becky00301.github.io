// Screens and the flow between them:
// envelope -> letter -> everyone's candles <-> make a candle

import { t, moodText, applyTo, setLang, getLang, onLangChange } from './i18n.js';
import {
  PATTERNS, LINE_PATTERNS, COLORS, MOODS, DEFAULT_CANDLE,
  loadPatterns, cleanCandle, lambSVG, swatchStyle,
} from './candle.js';
import { createPreview, createParade } from './lamb3d.js';
import { createStore } from './store.js';
import { SAMPLES } from './samples.js';

const $ = id => document.getElementById(id);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Builder is side by side (same query as in style.css). */
const WIDE = matchMedia('(min-width: 880px), (min-width: 640px) and (max-height: 560px)');

// Timed steps of the opening. Skip resolves every pending step at once.
let skipping = false;
const pending = new Set();
function pause(ms) {
  if (skipping || reduceMotion) return Promise.resolve();
  return new Promise(resolve => {
    const step = { resolve, id: setTimeout(() => { pending.delete(step); resolve(); }, ms) };
    pending.add(step);
  });
}
/**
 * Wait until el has really finished its transform transition (slow phones can start
 * it late), with a timeout in case the event never comes. Skip ends it at once.
 */
function transitionEnd(el, timeout) {
  if (skipping || reduceMotion) return Promise.resolve();
  return new Promise(resolve => {
    const step = { resolve: done, id: setTimeout(done, timeout) };
    function done() {
      clearTimeout(step.id); pending.delete(step);
      el.removeEventListener('transitionend', onEnd);
      resolve();
    }
    function onEnd(e) { if (e.target === el && e.propertyName === 'transform') done(); }
    el.addEventListener('transitionend', onEnd);
    pending.add(step);
  });
}

function skipIntro() {
  if (skipping) return;
  skipping = true;
  document.body.classList.add('is-skipping');
  pending.forEach(step => { clearTimeout(step.id); step.resolve(); });
  pending.clear();
  openEnvelope();             // runs straight through to the open letter
}

// ---------- screens ----------

const screens = {
  envelope: $('screen-envelope'),
  letter: $('screen-letter'),
  viewer: $('screen-viewer'),
  builder: $('screen-builder'),
};
let current = 'envelope';

async function showScreen(name, backdrop = name, { cut = false } = {}) {
  const from = screens[current], to = screens[name];
  if (from !== to) {
    if (!cut) {
      from.classList.add('is-leaving');
      await pause(400);
    }
    from.classList.remove('is-leaving', 'is-entering', 'is-active');
    from.hidden = true;
    to.hidden = false;
    to.classList.add('is-active');
    to.classList.toggle('is-entering', !cut);
    window.scrollTo(0, 0);
    current = name;
  }
  document.body.dataset.screen = backdrop;
}

// ---------- candles ----------

const state = {
  store: null,
  candles: new Map(),          // id -> candle
  order: [],                   // ids, newest first
  index: 0,                    // which candle is in the middle of the viewer
  usingSamples: false,
};

function setCandles(list) {
  state.candles.clear();
  (list || []).forEach(({ id, ...data }) => {
    const c = cleanCandle(data);
    if (c.wish) state.candles.set(id, { id, ...c });
  });
  state.usingSamples = state.candles.size === 0;
  if (state.usingSamples) SAMPLES.forEach(({ id, ...data }) => state.candles.set(id, { id, ...cleanCandle(data) }));

  const keep = state.order[state.index];
  const atEnd = state.order.length > 0 && state.index >= state.order.length;
  state.order = [...state.candles.values()].sort((a, b) => b.at - a.at).map(c => c.id);
  state.index = atEnd ? state.order.length : Math.max(0, state.order.indexOf(keep));
  viewer.refresh();
}

const myCandle = () => state.store && state.candles.get(state.store.myId);

const storeReady = createStore().then(async store => {
  state.store = store;
  await store.start(list => setCandles(list));
  return store;
});

// ---------- 1. envelope ----------

const envelope = $('envelope');
let envelopeOpening = null;
function openEnvelope() {
  envelopeOpening ??= runEnvelope();
  return envelopeOpening;
}
/** The letter's own font, loaded early: without it the sheet would measure a little too long. */
const letterFont = document.fonts?.load('16px "SUITE"', '양 A').catch(() => {}) ?? Promise.resolve();

async function runEnvelope() {
  await Promise.race([letterFont, pause(800)]);
  fitCard();
  envelope.classList.add('is-open');
  await pause(1300);
  envelope.classList.add('is-down');         // the envelope drops away, the letter stays
  await pause(1250);
  const from = card.getBoundingClientRect();
  await showScreen('letter', 'letter', { cut: true });   // same sheet, same place: no fade
  await letter.unfold(from);
}

/**
 * Give the card in the envelope the proportions of the real letter folded in half.
 * The letter's height depends on the screen, the language and the font, so measure it.
 */
const card = envelope.querySelector('.env-card');
function fitCard() {
  const screen = screens.letter, sheet = $('letter');
  if (!screen.hidden) return;
  screen.classList.add('is-measuring');
  const ratio = sheet.offsetWidth / (sheet.offsetHeight / 2);
  screen.classList.remove('is-measuring');
  if (!(ratio > 0)) return;
  const BODY = 322 / 253;                    // envelope width / height
  let w = .9068, h = w * BODY / ratio;       // as fractions of the envelope
  if (h > 1.12) { w *= 1.12 / h; h = 1.12; } // a tall sheet may stick out a little, not more
  const pct = v => `${(v * 100).toFixed(2)}%`;
  card.style.width = pct(w);
  card.style.left = pct((1 - w) / 2);
  card.style.top = pct(Math.min(-.0514, .96 - h));
  card.style.aspectRatio = ratio.toFixed(4);
}
envelope.addEventListener('click', openEnvelope);
document.querySelectorAll('[data-skip]').forEach(btn => btn.addEventListener('click', skipIntro));

// ---------- 2. letter ----------

const letter = (() => {
  const el = $('letter');
  const LETTER_LAMB = cleanCandle({ p: 'flower', c: '#d9051c', size: .36 });
  let shown = false;

  function render() {
    $('letter-text').textContent = t('letter');
    $('letter-text').lang = getLang();
  }

  document.querySelectorAll('.lang-switch button').forEach(btn => {
    btn.addEventListener('click', () => setLang(btn.dataset.lang));
  });
  onLangChange(lang => {
    document.querySelectorAll('.lang-switch button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
    render();
  });

  $('btn-see').addEventListener('click', () => viewer.open());

  return {
    init() {
      render();
      try { $('letter-lamb').innerHTML = lambSVG(LETTER_LAMB); } catch { /* patterns missing */ }
      document.querySelectorAll('.lang-switch button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === getLang())));
    },
    /** from: where the folded letter was left lying by the envelope (a DOMRect). */
    async unfold(from) {
      if (shown) return;
      shown = true;
      const top = el.querySelector('.fold-half--top');
      if (!skipping && !reduceMotion) {
        const box = el.getBoundingClientRect();
        // the folded letter lies on the lower half of the open one
        const scale = from.width / box.width;
        el.style.transform = `translate(${from.left - box.left}px, ${from.top - box.top - box.height / 2 * scale}px) scale(${scale})`;
        await pause(250);

        // it comes forward to the middle of the window...
        const bar = screens.letter.querySelector('.topbar').getBoundingClientRect().bottom;
        const middle = (bar + innerHeight) / 2;
        const shift = Math.min(0, middle - (box.top + box.height * .75));
        el.style.transition = 'transform .8s cubic-bezier(.5, 0, .2, 1)';
        el.style.transform = `translate(0, ${shift}px)`;
        await transitionEnd(el, 1300);

        // ...and opens upwards while settling into place
        el.style.transition = 'transform 1.3s cubic-bezier(.45, 0, .2, 1)';
        el.style.transform = 'translate(0, 0)';
      }
      el.classList.remove('is-folded');
      await transitionEnd(top, 2200);
      el.style.transition = el.style.transform = '';
      el.classList.add('is-open');          // fully open: swap the blank fold for the sheet
      document.body.dataset.screen = 'letter-lit';
      await pause(450);
      el.classList.add('is-ready');         // only now do the words appear
      document.body.classList.add('letter-done');
      if (skipping) {
        await wait(50);                     // let the end state paint before transitions come back
        document.body.classList.remove('is-skipping');
        skipping = false;
      }
    },
  };
})();

// ---------- 3. everyone's candles ----------

const viewer = (() => {
  let parade = null, busy = false;

  function renderText() {
    const { order, index } = state;
    const c = state.candles.get(order[index]);
    $('wish-title').textContent = c ? (c.name ? t('by', c.name) : t('wishTitle')) : t('endTitle');
    $('wish-text').textContent = c ? c.wish : t('endText');
    $('count').textContent = order.length === 0 ? t('empty')
      : index < order.length ? t('count', index + 1, order.length) : t('endCount', order.length);
    $('btn-prev').disabled = index <= 0;
    $('btn-next').disabled = index >= order.length;
    $('btn-make').textContent = myCandle() ? t('remake') : t('make');
    const note = $('note');
    note.hidden = !state.store?.offline;
    note.textContent = state.store?.offline ? t('offline') : '';
  }

  async function move(dir) {
    if (busy || !parade) return;
    const target = state.index + dir;
    if (target < 0 || target > state.order.length) return;
    busy = true;
    $('wish-text').classList.add('is-hidden');
    await parade.go(dir);
    state.index = target;
    renderText();
    $('wish-text').classList.remove('is-hidden');
    busy = false;
  }

  $('btn-prev').addEventListener('click', () => move(-1));
  $('btn-next').addEventListener('click', () => move(1));
  $('btn-make').addEventListener('click', () => builder.open());
  $('viewer-back').addEventListener('click', () => showScreen('letter', 'letter-lit'));
  document.addEventListener('keydown', e => {
    if (current !== 'viewer' || e.target.closest('input, textarea')) return;
    if (e.key === 'ArrowLeft') move(-1);
    if (e.key === 'ArrowRight') move(1);
  });
  onLangChange(renderText);

  return {
    async open(focusId) {
      await showScreen('viewer');
      if (!parade) parade = await createParade($('parade'));
      await storeReady;
      if (focusId && state.order.includes(focusId)) state.index = state.order.indexOf(focusId);
      this.refresh();
    },
    refresh() {
      if (!busy && parade) parade.set(state.order.map(id => state.candles.get(id)), state.index);
      renderText();
    },
  };
})();

// ---------- 4. make a candle ----------

const builder = (() => {
  const screen = screens.builder;
  const draft = { ...DEFAULT_CANDLE };
  let preview = null, frame = 0;
  const ranges = ['len', 'size', 'px', 'pos', 'lw'].map(key => ({ key, el: $(`in-${key}`) }));

  // build the radio groups
  $('colors').innerHTML = COLORS.map(c =>
    `<label class="swatch"><input type="radio" name="color" value="${c}" aria-label="${c}"><span style="background:${c}"></span></label>`).join('');

  function buildPatterns() {
    $('patterns').innerHTML = PATTERNS.map(p =>
      `<label class="swatch"><input type="radio" name="pattern" value="${p}" aria-label="${p}"><span style='${swatchStyle(p)}'></span></label>`).join('');
  }
  function buildMoods() {
    $('moods').innerHTML = MOODS.map(m =>
      `<label class="chip"><input type="radio" name="mood" value="${m}"><span>${moodText(m)[0]}</span></label>`).join('');
  }

  /** Reflect the draft in every control, then redraw the preview on the next frame. */
  function sync() {
    ranges.forEach(({ key, el }) => {
      el.value = draft[key];
      el.style.setProperty('--p', `${draft[key] * 100}%`);
    });
    screen.querySelectorAll('input[name="color"]').forEach(i => { i.checked = i.value === draft.c; });
    screen.querySelectorAll('input[name="pattern"]').forEach(i => { i.checked = i.value === draft.p; });
    screen.querySelectorAll('input[name="mood"]').forEach(i => { i.checked = i.value === draft.mood; });
    if (document.activeElement !== $('in-hex')) $('in-hex').value = draft.c.slice(1).toUpperCase();
    $('field-lw').disabled = !LINE_PATTERNS.has(draft.p);
    $('mood-hint').textContent = moodText(draft.mood)[1];
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => preview?.update(draft));
  }

  ranges.forEach(({ key, el }) => el.addEventListener('input', () => { draft[key] = +el.value; sync(); }));
  $('colors').addEventListener('change', e => { draft.c = e.target.value; sync(); });
  $('patterns').addEventListener('change', e => { draft.p = e.target.value; sync(); });
  $('moods').addEventListener('change', e => { draft.mood = e.target.value; sync(); preview?.jump(draft.mood); });
  $('in-hex').addEventListener('input', e => {
    const hex = e.target.value.replace(/[^0-9a-f]/gi, '').slice(0, 6);
    if (hex.length === 6) { draft.c = `#${hex.toLowerCase()}`; sync(); }
  });
  $('in-hex').addEventListener('blur', sync);

  // typing on a phone: smaller preview while a text field has focus
  const isText = el => el?.matches?.('input:not([type="range"]):not([type="radio"]), textarea');
  screen.addEventListener('focusin', e => {
    if (!isText(e.target) || WIDE.matches) return;
    screen.classList.add('is-typing');
    setTimeout(() => e.target.scrollIntoView({ block: 'nearest' }), 300);
  });
  screen.addEventListener('focusout', () => {
    setTimeout(() => { if (!isText(document.activeElement)) screen.classList.remove('is-typing'); }, 100);
  });

  function setStep(n) {
    screen.classList.toggle('is-step2', n === 2);
    $('form-design').hidden = n === 2;
    $('form-wish').hidden = n !== 2;
    $('step-label').textContent = t(n === 2 ? 'step2' : 'step1');
    $('step-label').dataset.step = n;
    window.scrollTo(0, 0);
  }

  $('form-design').addEventListener('submit', e => { e.preventDefault(); setStep(2); });
  $('builder-back').addEventListener('click', () => {
    if (screen.classList.contains('is-step2')) setStep(1);
    else viewer.open();
  });

  const wishInput = $('in-wish'), lightBtn = $('btn-light');
  wishInput.addEventListener('input', () => { lightBtn.disabled = !wishInput.value.trim(); });

  $('form-wish').addEventListener('submit', async e => {
    e.preventDefault();
    const wish = wishInput.value.trim();
    if (!wish) return;
    lightBtn.disabled = true;
    $('save-error').hidden = true;
    const store = await storeReady;
    const candle = cleanCandle({ ...draft, name: $('in-name').value, wish, at: myCandle()?.at || Date.now() });
    try {
      await store.save(candle);
    } catch (err) {
      console.error(err);
      $('save-error').textContent = t('saveFail');
      $('save-error').hidden = false;
      lightBtn.disabled = false;
      return;
    }
    // show it right away; the live update from storage will confirm it
    if (state.usingSamples) setCandles([{ id: store.myId, ...candle }]);
    else setCandles([...state.candles.values()].filter(c => c.id !== store.myId).concat({ id: store.myId, ...candle }));
    viewer.open(store.myId);
  });

  onLangChange(() => {
    buildMoods();
    sync();
    $('step-label').textContent = t($('step-label').dataset.step === '2' ? 'step2' : 'step1');
  });

  return {
    init() { buildPatterns(); buildMoods(); },
    async open() {
      await storeReady;
      const mine = myCandle();
      Object.assign(draft, DEFAULT_CANDLE, mine ? cleanCandle(mine) : {});
      $('in-name').value = mine?.name || '';
      wishInput.value = mine?.wish || '';
      lightBtn.disabled = !wishInput.value.trim();
      setStep(1);
      await showScreen('builder');
      if (!preview) preview = await createPreview($('preview'));
      sync();
    },
  };
})();

// ---------- start ----------

async function start() {
  applyTo();
  try {
    await loadPatterns(new URL('../data/patterns.json', import.meta.url));
    builder.init();
  } catch (err) {
    console.error('Could not load patterns', err);
  }
  letter.init();
}

start();
