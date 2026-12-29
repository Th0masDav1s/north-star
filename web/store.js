/* Keeps your entries. Every change is saved in this browser first, then sent to your own server,
   so nothing is lost while the server can't be reached. In the demo there is no server at all. */
const store = (() => {
  const DEMO = document.documentElement.hasAttribute('data-demo'), KEY = DEMO ? 'northstar-demo.' : 'northstar.';
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(KEY + k)) ?? d; } catch { return d; } };
  const write = (k, v) => localStorage.setItem(KEY + k, JSON.stringify(v));
  let docs = read('docs', {}), rev = read('rev', 0), id = read('id', ''), ready = DEMO || read('ready', false);
  let live = DEMO, seq = Date.now(), busy = false, again = false, timer;
  const outbox = () => read('outbox', {});                    // path -> {n, data}; data null means delete
  for (const [p, o] of Object.entries(outbox())) o.data ? docs[p] = o.data : delete docs[p];
  const listeners = [], tell = () => listeners.forEach(f => f());
  const persist = () => { write('docs', docs); write('rev', rev); write('id', id); write('ready', ready); };

  /* what an entry may look like. server.py has the same rules */
  const text = v => typeof v === 'string' && [...v].length <= 20000, bool = v => typeof v === 'boolean';
  const num = (a, b) => v => typeof v === 'number' && v >= a && v <= b, whole = (a, b) => v => Number.isInteger(v) && v >= a && v <= b;
  const date = v => { if (typeof v !== 'string' || !/^[12]\d{3}-\d\d-\d\d$/.test(v)) return false; const d = new Date(v + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === v; };
  const month = v => typeof v === 'string' && date(v + '-01'), ident = v => typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v);
  const maybe = f => v => v === null || f(v), lines = v => Array.isArray(v) && v.length <= 100 && v.every(text);
  const plain = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const ticks = v => plain(v) && Object.keys(v).length <= 500 && Object.entries(v).every(([k, x]) => ident(k) && bool(x));
  const order = num(-1e6, 1e6), colour = whole(0, 9);
  const RULES = {
    steps: [ident, { t: text, d: date }, { g: maybe(ident), done: bool, doneAt: maybe(date), on: bool }],
    habits: [ident, { name: text, per: whole(1, 7), from: date, s: v => v === 'c' || v === 'r' }, { g: maybe(ident), c: colour, i: ident, o: order, off: maybe(date) }],
    days: [date, {}, { h: ticks, mood: maybe(whole(1, 5)), sleep: maybe(num(0, 24)), note: text }],
    weeks: [date, {}, { focus: text }],
    months: [month, {}, { well: text, hard: text, next: text }],
    goals: [ident, { n: text }, { c: colour, i: ident, o: order, off: bool, line: text, done: text, mini: lines, know: lines }],
    later: [ident, { t: text, by: whole(1000, 2999) }, { note: text }],
    setup: [v => v === 'main', {}, { done: bool }],
  };
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  function valid(path, d) {
    const i = path.indexOf('/'), kind = path.slice(0, i);
    if (i < 0 || !own(RULES, kind)) return false;
    const [name, must, may] = RULES[kind];
    if (!name(path.slice(i + 1))) return false;
    if (d === null) return true;
    return plain(d) && Object.keys(must).every(k => own(d, k)) && Object.entries(d).every(([k, v]) => own(must, k) ? must[k](v) : own(may, k) && may[k](v));
  }

  async function call(url, body) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 10000);
    try {
      const r = await fetch(url, { signal: stop.signal, cache: 'no-store', credentials: 'same-origin',
        ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-North-Star': '1' }, body: JSON.stringify(body) }) });
      if (r.status === 401) location.reload();
      if (!r.ok) throw Error('Server said ' + r.status);
      return await r.json();
    } finally { clearTimeout(t); }
  }
  async function cycle() {
    for (;;) {
      const box = outbox(), paths = []; let size = 0;
      for (const p of Object.keys(box)) { size += JSON.stringify(box[p]).length; if (paths.length && (size > 400000 || paths.length >= 200)) break; paths.push(p); }
      if (!paths.length) break;
      await call('/api/write', { docs: Object.fromEntries(paths.map(p => [p, box[p].data])) });
      const now = outbox();
      for (const p of paths) if (now[p]?.n === box[p].n) delete now[p];
      write('outbox', now);
    }
    const s = await call(`/api/state?since=${rev}&id=${encodeURIComponent(id)}`), box = outbox();
    if (s.reset) docs = Object.fromEntries(Object.entries(docs).filter(([p]) => p in s.docs || p in box));
    let changed = !ready;
    for (const [p, d] of Object.entries(s.docs)) if (!(p in box) && JSON.stringify(docs[p] ?? null) !== JSON.stringify(d)) { changed = true; d ? docs[p] = d : delete docs[p]; }
    changed ||= s.reset; rev = s.rev; id = s.id; ready = true; persist();
    return changed;
  }
  async function sync() {
    if (DEMO) return;
    if (busy) { again = true; return; }
    busy = true; clearTimeout(timer);
    let changed = false;
    try { changed = await cycle(); live = true; } catch { live = false; }
    busy = false; note(); if (changed) tell();
    timer = setTimeout(sync, again ? 50 : document.hidden ? 60000 : live ? 15000 : 3000); again = false;
  }
  function note() {
    const n = document.getElementById('sync'); if (!n) return;
    n.hidden = live;
    n.textContent = Object.keys(outbox()).length ? 'Saved on this device. Server not reached yet' : "Can't reach your server";
  }
  /* changes: {path: entry, or null to delete}. Throws, changing nothing, if one breaks the rules or the browser is full */
  function put(changes) {
    for (const [p, d] of Object.entries(changes)) if (!valid(p, d)) throw Error('Bad entry: ' + p);
    const next = { ...docs };
    for (const [p, d] of Object.entries(changes)) d ? next[p] = JSON.parse(JSON.stringify(d)) : delete next[p];
    if (DEMO) write('docs', next);
    else { const box = outbox(); for (const [p, d] of Object.entries(changes)) box[p] = { n: ++seq, data: d }; write('outbox', box); }
    docs = next;
    if (!DEMO) { try { persist(); } catch { /* the outbox already holds the change */ } if (busy) again = true; else { clearTimeout(timer); timer = setTimeout(sync, 50); } }
  }
  function forget() { for (const k of Object.keys(localStorage)) if (k.startsWith(KEY)) localStorage.removeItem(k); }
  async function signOut() {
    if (Object.keys(outbox()).length) throw Error('Not everything is on your server yet.');
    await call('/api/logout', {}); clearTimeout(timer); busy = true; forget(); location.reload();
  }
  addEventListener('online', sync); addEventListener('focus', sync);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  return { DEMO, put, valid, forget, signOut, start: sync, onChange: f => listeners.push(f),
    get docs() { return docs; }, get ready() { return ready; }, get fresh() { return DEMO && !localStorage.getItem(KEY + 'docs'); } };
})();
