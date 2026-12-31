// Korean and English copy, and the helpers that put it on the page.

const STRINGS = {
  ko: {
    tap: '눌러서 열기',
    skip: '건너뛰기',
    open: '봉투 열기',
    see: '양초 보러 가기',
    back: '뒤로',
    prev: '이전 양초',
    next: '다음',
    nextCandle: '다음 양초',
    make: '나도 양초 만들기',
    remake: '내 양초 다시 꾸미기',
    light: '양초 키기',
    len: '양초 크기',
    col: '패턴 색상',
    pat: '양초 패턴',
    size: '패턴 크기',
    pos: '패턴 위치',
    lw: '선 굵기',
    mood: '양 성격',
    nick: '닉네임',
    wish: '2027 기원글',
    ph: '입력하기',
    step1: '1 / 2 · 양초 꾸미기',
    step2: '2 / 2 · 기원글 쓰기',
    previewLabel: '내 양초 미리보기. 옆으로 끌어서 돌려볼 수 있어요.',
    paradeLabel: '모두의 양초. 옆으로 끌어서 돌려볼 수 있어요.',
    wishTitle: '2027 기원글',
    by: name => `${name}의 2027 기원글`,
    count: (i, n) => `양 ${i}마리 / ${n}마리`,
    endTitle: '2027년으로!',
    endText: '모든 양을 다 만났어요.\n새해 복 많이 받으세요.',
    endCount: n => `양 ${n}마리를 모두 봤어요`,
    empty: '아직 켜진 양초가 없어요. 첫 번째 양초를 켜 보세요.',
    offline: '지금은 다른 사람들의 양초를 불러오지 못했어요.',
    saveFail: '양초를 켜지 못했어요. 잠시 후 다시 시도해 주세요.',
    moods: {
      arc: ['무난한', '한 번에 폴짝 넘어가요'],
      bouncy: ['깡총깡총', '몇 번 콩콩 뛰다가 넘어가요'],
      float: ['둥실둥실', '구름처럼 천천히 떠올라요'],
      sharp: ['씩씩한', '힘껏 박차고 착지해요'],
      flip: ['재주꾼', '공중제비를 돌아요'],
      glide: ['우아한', '미끄러지듯 날아가요'],
      squash: ['말랑말랑', '몸을 쭉 늘렸다 줄였다 해요'],
      zigzag: ['신난', '통통 두 번 튀어요'],
      twist: ['빙글빙글', '몸을 비틀며 돌아요'],
      walk: ['느긋한', '뛰지 않고 걸어가요'],
    },
    letter: '정미년.\n작은 촛불, 밤하늘의 별의 기운을 담은\n양의 해입니다.\n\n누군가에게 이 촛불이\n캄캄한 밤 한줄기 빛이,\n나의 열정의 도화선이,\n포근한 벽난로의 따스함이 되어주기를\n기도합니다.\n\n이 글을 본 여러분들 모두\n평안한 2027년 되시길 바랍니다.',
  },
  en: {
    tap: 'Tap to open',
    skip: 'Skip',
    open: 'Open the envelope',
    see: 'See the candles',
    back: 'Back',
    prev: 'Previous candle',
    next: 'Next',
    nextCandle: 'Next candle',
    make: 'Make my candle',
    remake: 'Redo my candle',
    light: 'Light the candle',
    len: 'Candle size',
    col: 'Pattern color',
    pat: 'Candle pattern',
    size: 'Pattern size',
    pos: 'Pattern position',
    lw: 'Line weight',
    mood: 'Sheep personality',
    nick: 'Nickname',
    wish: 'My wish for 2027',
    ph: 'Type here',
    step1: '1 / 2 · Decorate your candle',
    step2: '2 / 2 · Write your wish',
    previewLabel: 'Preview of your candle. Drag sideways to turn it.',
    paradeLabel: 'Everyone’s candles. Drag sideways to turn them.',
    wishTitle: 'A wish for 2027',
    by: name => `${name}’s wish for 2027`,
    count: (i, n) => `Sheep ${i} of ${n}`,
    endTitle: 'Into 2027!',
    endText: 'You’ve met every sheep.\nHappy New Year.',
    endCount: n => `You’ve seen all ${n} sheep`,
    empty: 'No candles yet. Light the first one.',
    offline: 'Couldn’t load everyone’s candles right now.',
    saveFail: 'Your candle didn’t light. Please try again.',
    moods: {
      arc: ['Easygoing', 'One easy hop'],
      bouncy: ['Bouncy', 'A few little hops, then over'],
      float: ['Dreamy', 'Floats up like a cloud'],
      sharp: ['Brave', 'Pushes off hard and lands'],
      flip: ['Acrobat', 'Does a somersault'],
      glide: ['Graceful', 'Glides through the air'],
      squash: ['Squishy', 'Stretches and squashes'],
      zigzag: ['Excited', 'Bounces twice'],
      twist: ['Twirly', 'Twists and spins'],
      walk: ['Laid-back', 'Strolls instead of jumping'],
    },
    letter: 'In Korea, every year is watched over by one of twelve animals, each carrying the energy of an element.\n\n2027 is the year of the Red Sheep — carrying the spirit of a small candle and the stars in the night sky.\n\nI pray that, for someone, this candle becomes a ray of light in the darkest night, the spark that lights their passion, the cozy warmth of a fireplace.\n\nTo all of you reading this, I wish you a peaceful 2027.',
  },
};

const KEY = 'rs-lang';
const listeners = new Set();

function initialLang() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved in STRINGS) return saved;
  } catch { /* storage can be blocked */ }
  return /^ko/i.test(navigator.language) ? 'ko' : 'en';
}

let lang = initialLang();

export const getLang = () => lang;

/** Look up a string; functions are called with the extra arguments. */
export function t(key, ...args) {
  const value = STRINGS[lang][key];
  return typeof value === 'function' ? value(...args) : value;
}

export const moodText = key => STRINGS[lang].moods[key];

/** Fill every [data-i18n], [data-i18n-placeholder] and [data-i18n-label] under root. */
export function applyTo(root = document) {
  root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = t(el.dataset.i18nPlaceholder); });
  root.querySelectorAll('[data-i18n-label]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nLabel)); });
}

export function setLang(next) {
  if (!(next in STRINGS) || next === lang) return;
  lang = next;
  try { localStorage.setItem(KEY, next); } catch { /* ignore */ }
  document.documentElement.lang = next;
  applyTo();
  listeners.forEach(fn => fn(next));
}

export const onLangChange = fn => listeners.add(fn);

document.documentElement.lang = lang;
