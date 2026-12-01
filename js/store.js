// =====================================================================
// STORE — where the game state lives. The UI only ever talks to a store.
//
// LocalStore (now): state in this browser's localStorage. Every action is
// applied to a copy and only saved if the engine accepts it.
//
// FirebaseStore (later, same interface): dispatch() runs the same
// Engine.apply inside a Firestore transaction, and subscribe() listens to
// the game document, so every player sees changes live. Nothing in the
// engine or UI has to change.
//
// Interface: get() -> state | null, dispatch(action) -> result,
//            subscribe(fn), newGame(seed), importJSON(text), exportJSON()
// =====================================================================
(function (G) {
  const E = G.HV.Engine;
  const SAVE_KEY = 'hexhaven.save.v1';

  const STAMP_KEY = 'hexhaven.savedAt';
  const DEVICE_KEY = 'hexhaven.device';
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

  // AI villagers act on the state before it is saved (their season turn, and answers to trade offers).
  const runAI = (s) => { try { return G.HV.AI ? G.HV.AI.run(s, Date.now()) : false; } catch (e) { console.error('AI villagers:', e); return false; } };

  function LocalStore() {
    let state = null;
    const subs = [];
    let savedAt = +(lsGet(STAMP_KEY) || 0);
    try { const raw = lsGet(SAVE_KEY); if (raw) state = E.migrate(JSON.parse(raw)); } catch (e) { state = null; }
    // stamp = when this save last changed (the cloud copy with the newer stamp wins)
    const save = (stamp) => {
      savedAt = stamp || Date.now();
      try { if (state) localStorage.setItem(SAVE_KEY, JSON.stringify(state)); else localStorage.removeItem(SAVE_KEY); } catch (e) { /* storage unavailable: game still runs this session */ }
      lsSet(STAMP_KEY, String(savedAt));
      if (!stamp) cloud.push();
    };
    const emit = (res) => subs.forEach((fn) => fn(state, res));

    // ---------- cloud save (claude.ai artifact storage, private to the signed-in player) ----------
    // The save is split into chunks (each stored document is capped at 256 KiB) plus a small
    // "meta" document that says how many chunks there are and when the save last changed.
    // Each device keeps playing on its local copy; the newest save wins. Later the FirebaseStore
    // replaces this with a real shared server.
    const CHUNK = 180000;
    let device = lsGet(DEVICE_KEY); if (!device) { device = Math.random().toString(36).slice(2, 10); lsSet(DEVICE_KEY, device); }
    const statusSubs = [];
    const cloud = {
      status: 'off', at: 0, ref: null, base: null, writing: false, again: false, timer: null,
      set(st) { this.status = st; statusSubs.forEach((fn) => fn(st, this.at)); },
      push() {
        if (!this.ref) return;
        clearTimeout(this.timer);
        this.set('pending');
        this.timer = setTimeout(() => this.write(), 1500);
      },
      async write() {
        if (this.writing) { this.again = true; return; }
        this.writing = true; this.again = false;
        const stamp = savedAt, json = state ? JSON.stringify(state) : '';
        const parts = []; for (let i = 0; i < json.length; i += CHUNK) parts.push(json.slice(i, i + CHUNK));
        this.set('saving');
        try {
          for (let i = 0; i < parts.length; i++) await this.base.collection('hexhaven').doc('part' + i).set({ s: parts[i], at: stamp });
          await this.ref.set({ at: stamp, parts: parts.length, device, bytes: json.length, empty: !state });
          this.at = stamp; this.set('saved');
        } catch (e) { this.set(e && e.code === 'quota_exceeded' ? 'full' : 'error'); }
        this.writing = false;
        if (this.again) this.write();
      },
      async pull(meta) {
        try {
          let json = '';
          for (let i = 0; i < meta.parts; i++) {
            const d = await this.base.collection('hexhaven').doc('part' + i).get();
            const b = d.exists ? d.data() : null;
            if (!b || b.at !== meta.at) return; // a newer save is mid-write; its meta will arrive next
            json += b.s;
          }
          state = meta.empty || !json ? null : E.migrate(JSON.parse(json));
          save(meta.at); this.at = meta.at; this.set('saved');
          emit({ messages: [], remote: true });
        } catch (e) { this.set('error'); }
      },
      async init() {
        const cl = G.claude;
        if (!cl || typeof cl.use !== 'function') return; // opened outside claude.ai: local only
        try {
          const db = await cl.use('db'), user = await cl.use('user');
          const uid = user ? await user.id() : null;
          if (!db || !uid) { this.set('off'); return; }
          this.base = db.doc('data/users/' + uid + '/game');
          this.ref = this.base.collection('hexhaven').doc('meta');
          this.set('connecting');
          let first = true;
          const slow = setTimeout(() => { if (this.status === 'connecting') this.set('offline'); }, 10000);
          this.ref.onSnapshot((snap) => {
            if (snap.metadata.fromCache && first) return; // wait for the store's real answer
            clearTimeout(slow);
            const meta = snap.exists ? snap.data() : null;
            if (first) {
              first = false;
              if (!meta || meta.at < savedAt) { if (state || meta) { this.set('pending'); this.write(); } else this.set('saved'); }
              else if (meta.at > savedAt) this.pull(meta);
              else { this.at = meta.at; this.set('saved'); }
              return;
            }
            if (meta && meta.at > savedAt && meta.device !== device) this.pull(meta);
          }, () => { clearTimeout(slow); this.set('error'); });
        } catch (e) { this.set('error'); }
      }
    };
    setTimeout(() => cloud.init(), 0);

    const api = {
      kind: 'local',
      cloudStatus: () => ({ status: cloud.status, at: cloud.at }),
      onCloud: (fn) => { statusSubs.push(fn); },
      syncNow: () => { if (cloud.ref) { clearTimeout(cloud.timer); cloud.write(); } },
      get: () => state,
      subscribe: (fn) => { subs.push(fn); },
      newGame(seed) { state = E.newWorld(seed, Date.now()); save(); emit({ messages: [] }); },
      dispatch(action) {
        if (!state) throw new Error('No game.');
        const next = JSON.parse(JSON.stringify(state));
        const res = E.apply(next, action, Date.now()); // throws on illegal actions; state untouched
        runAI(next);
        state = next; save(); emit(res);
        return res;
      },
      tick() {
        if (!state) return;
        const next = JSON.parse(JSON.stringify(state));
        const ended = E.tick(next, Date.now()), ai = runAI(next);
        if (ended || ai) { state = next; save(); emit({ messages: [], seasonEnded: ended }); }
      },
      exportJSON: () => JSON.stringify(state),
      importJSON(text) { const s = JSON.parse(text); if (!s || !s.tiles || !s.players) throw new Error('That is not a Hexhaven save.'); state = E.migrate(s); save(); emit({ messages: [] }); },
      wipe() { state = null; save(); emit({ messages: [] }); }
    };
    return api;
  }

  G.HV.LocalStore = LocalStore;
})(typeof window !== 'undefined' ? window : globalThis);
