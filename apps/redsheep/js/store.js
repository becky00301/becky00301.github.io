// Where candles are kept. One interface, three backends:
//   claude   - inside a Claude artifact (window.claude database)
//   firebase - the public site (anonymous sign-in + Firestore)
//   local    - no shared storage; only the samples and this visit's candle
//
// store.start(onChange) -> Promise<void>   onChange(list) gets every candle {id, ...}
// store.save(candle)    -> Promise<void>   writes this visitor's candle
// store.myId, store.mode, store.offline

import { FIREBASE } from './config.js';

const FIREBASE_SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const COLLECTION = 'candles';

function localStore(reason = '') {
  let onChange = () => {};
  const mine = new Map();
  return {
    mode: 'local',
    myId: 'me',
    offline: reason,
    async start(fn) { onChange = fn; onChange([]); },
    async save(candle) { mine.set('me', candle); onChange([{ id: 'me', ...candle }]); },
  };
}

async function claudeStore() {
  const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
  if (!db || !user) throw new Error('claude storage unavailable');
  const myId = await user.id();
  return {
    mode: 'claude',
    myId,
    offline: '',
    async start(onChange) {
      db.collection(COLLECTION).onSnapshot(
        snap => onChange(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
        () => onChange([]),
      );
    },
    save: candle => db.doc(`${COLLECTION}/${myId}`).set(candle),
  };
}

async function firebaseStore() {
  const [{ initializeApp }, auth, fs] = await Promise.all([
    import(`${FIREBASE_SDK}firebase-app.js`),
    import(`${FIREBASE_SDK}firebase-auth.js`),
    import(`${FIREBASE_SDK}firebase-firestore.js`),
  ]);
  const app = initializeApp(FIREBASE);
  const { user } = await auth.signInAnonymously(auth.getAuth(app));
  const db = fs.getFirestore(app);
  const store = {
    mode: 'firebase',
    myId: user.uid,
    offline: '',
    async start(onChange) {
      fs.onSnapshot(
        fs.collection(db, COLLECTION),
        snap => { store.offline = ''; onChange(snap.docs.map(d => ({ id: d.id, ...d.data() }))); },
        err => { store.offline = err.code || 'error'; onChange(null); },
      );
    },
    // only the fields the rules expect
    save: ({ name, wish, p, c, len, size, lw, px, pos, mood, at }) =>
      fs.setDoc(fs.doc(db, COLLECTION, user.uid), { name, wish, p, c, len, size, lw, px, pos, mood, at }),
  };
  return store;
}

export async function createStore() {
  // ?store=local runs without shared storage (used for testing, so nothing real is written)
  if (new URLSearchParams(location.search).get('store') === 'local') return localStore();
  try {
    if (window.claude?.use) return await claudeStore();
    if (FIREBASE?.apiKey) return await firebaseStore();
    return localStore();
  } catch (err) {
    console.warn('Shared storage unavailable:', err);
    return localStore('offline');
  }
}
