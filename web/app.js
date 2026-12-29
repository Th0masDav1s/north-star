/* North Star: the pages. Entries come from store.js, icons from icons.js. No outside code, no tracking. */
{
const $ = s => document.querySelector(s), main = $('#main'), dlg = $('#dlg');
/* everything a person typed goes through esc() before it reaches the page */
const esc = s => String(s ?? '').replace(/[&<>"'`]/g, c => '&#' + c.charCodeAt(0) + ';');
const sv = (p, c = '') => `<svg class="sv ${c}" viewBox="0 0 24 24" aria-hidden="true">${p || ''}</svg>`, u = n => sv(IC.ui[n]);
const pick = n => Object.prototype.hasOwnProperty.call(IC.pick, n) ? IC.pick[n] : IC.pick.star;
/* saved entries hold a colour's place in this list, so only add at the end */
const C = ['#a08cff', '#5fb0ff', '#ff8dba', '#4fd39a', '#35ccc6', '#ffc043', '#ff8a68', '#c3dc4e', '#d29cff', '#a9b1be'];
const CN = ['Violet', 'Blue', 'Pink', 'Green', 'Teal', 'Yellow', 'Orange', 'Lime', 'Lilac', 'Grey'];
const kc = i => `style="--k:${C[Number(i)] ?? C[9]}"`;
const MAX_GOALS = 8;

/* ---------- dates: a day is '2030-01-31', a month is '2030-01' ---------- */
const M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const dt = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const plus = (s, n) => { const d = dt(s); d.setDate(d.getDate() + n); return iso(d); };
const now = () => iso(new Date());
const monday = s => plus(s, -((dt(s).getDay() + 6) % 7));
const gap = (a, b) => Math.round((dt(b) - dt(a)) / 864e5) + 1;
const min = (a, b) => a < b ? a : b, max = (a, b) => a > b ? a : b;
const nice = s => dt(s).getDate() + ' ' + M[dt(s).getMonth()].slice(0, 3);
const wday = (s, weekday) => dt(s).toLocaleDateString('en-GB', { weekday });
const day3 = d => wday(d, 'short') + ' ' + nice(d);
const first = m => m + '-01', last = m => { const [y, n] = m.split('-').map(Number); return iso(new Date(y, n, 0)); };
const mplus = (m, n) => { const [y, k] = m.split('-').map(Number); return iso(new Date(y, k - 1 + n, 1)).slice(0, 7); };
const mname = m => M[+m.slice(5) - 1], yr = m => +m.slice(0, 4), months = y => M.map((_, i) => y + '-' + pad(i + 1));
const curM = () => now().slice(0, 7), before = m => mplus(m, -12);
const pct = p => p == null ? '' : Math.round(p * 100) + '%';
const D7 = [0, 1, 2, 3, 4, 5, 6];
const span = (a, b) => a === b ? nice(a) : a.slice(5, 7) === b.slice(5, 7) ? `${dt(a).getDate()} to ${nice(b)}` : `${nice(a)} to ${nice(b)}`;

/* ---------- entries ---------- */
const COLS = ['steps', 'habits', 'days', 'weeks', 'months', 'later', 'goals', 'setup'];
let S = {}, down = false, late = false, asked = false;
const ui = { view: 'today', day: now(), g: null, pm: curM(), y: yr(now()), edit: false, op: {}, pop: null, w: monday(now()) };
function load() { S = Object.fromEntries(COLS.map(c => [c, new Map()])); for (const [p, d] of Object.entries(store.docs)) { const i = p.indexOf('/'); S[p.slice(0, i)]?.set(p.slice(i + 1), d); } }
function saveAll(changes) {
  if (!store.ready) { toast('Still loading. Try again in a moment.'); return false; }
  try { store.put(changes); } catch (e) { console.error(e); toast('That wasn’t saved. The text may be too long, or this browser is out of space.'); return false; }
  load(); return true; }
const save = (c, id, v) => saveAll({ [c + '/' + id]: v });
const patch = (c, id, o) => save(c, id, { ...S[c].get(id), ...o });
const typing = () => main.contains(document.activeElement) && /TEXTAREA|SELECT|INPUT/.test(document.activeElement.tagName);
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');

/* ---------- goals ---------- */
const goals = () => [...S.goals].filter(([, v]) => !v.off).map(([id, v]) => ({ id, ...v })).sort((a, b) => (a.o ?? 0) - (b.o ?? 0) || (a.id < b.id ? -1 : 1)).slice(0, MAX_GOALS);
const G = id => { const v = id == null ? null : S.goals.get(id); return v && !v.off ? v : null; };
const k = g => kc(G(g)?.c ?? 9);

/* ---------- blocks: a challenge ('c') or a routine ('r'). Ticks are in days/{date}.h. off is the first day without it, so older ticks stay ---------- */
const SEC = [['c', 'Challenges'], ['r', 'Routine']];
const guess = n => [[/run|walk|step/i, 'run'], [/read|book|study/i, 'book'], [/water|drink/i, 'water'], [/sleep|bed/i, 'bed'], [/call|phone|screen/i, 'phone'], [/gym|train|lift|exercise|workout/i, 'gym'], [/bike|cycl/i, 'bike'], [/eat|cook|fruit|veg/i, 'apple'], [/meditat|breath/i, 'brain'], [/write|journal|draw/i, 'pencil'], [/music|guitar|piano|practi/i, 'music'], [/code|program/i, 'code'], [/clean|tidy/i, 'house']].find(r => r[0].test(n))?.[1] || 'star';
const every = () => [...S.habits].map(([key, h]) => ({ key, n: h.name, c: h.c ?? G(h.g)?.c ?? 9, i: h.i || guess(h.name), o: h.o ?? 0, off: h.off, per: h.per, s: h.s, from: h.from, g: h.g }))
  .sort((a, b) => (a.s < b.s ? -1 : a.s > b.s ? 1 : 0) || a.o - b.o || (a.key < b.key ? -1 : 1));
const shown = (b, d) => d >= b.from && !(b.off && d >= b.off);
const blocks = d => every().filter(b => shown(b, d));
const isOn = (b, d) => !!S.days.get(d)?.h?.[b.key];
const ticks = (b, a, z) => { let n = 0; for (const [d, v] of S.days) if (d >= a && d <= z && v.h?.[b.key]) n++; return n; };
/* what was done and what was wanted between two days, leaving out days before the block began or after it went */
const stat = (b, a, z) => { a = max(a, b.from); if (b.off) z = min(z, plus(b.off, -1)); if (a > z) return { n: 0, want: 0 }; const len = gap(a, z); return { n: ticks(b, a, z), want: b.per >= 7 ? len : Math.round(b.per * len / 7) }; };
/* a few times a week is no miss on the days between, so it only counts on a day it is ticked */
const due = d => blocks(d).filter(b => b.per >= 7 || isOn(b, d));
const inWeek = (b, d) => { const w = monday(d); return ticks(b, w, plus(w, 6)); };
const share = d => { const l = due(d); return l.length ? l.filter(b => isOn(b, d)).length / l.length : 0; };
const toggle = (key, d) => patch('days', d, { h: { ...S.days.get(d)?.h, [key]: !S.days.get(d)?.h?.[key] } });
function remove(key) { const old = S.habits.get(key); if (patch('habits', key, { off: now() })) { draw(); toast(`${old.name} removed. Your past ticks are kept.`, () => save('habits', key, old)); } }
function move(key, v) { const me = every().find(b => b.key === key), l = blocks(ui.day).filter(b => b.s === me.s), i = l.findIndex(b => b.key === key), j = i + v; if (i < 0 || j < 0 || j >= l.length) return;
  l.splice(j, 0, l.splice(i, 1)[0]); saveAll(Object.fromEntries(l.map((b, n) => ['habits/' + b.key, { ...S.habits.get(b.key), o: n }]))); }

/* ---------- counting ---------- */
const steps = () => [...S.steps].map(([id, s]) => ({ id, ...s })).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : a.id < b.id ? -1 : 1);
const inR = (s, a, b) => s.d >= a && s.d <= b;
/* things done out of things planned, for one goal. soFar: only what was due by today */
function score(g, a, b, soFar) { const t = now(), e = soFar ? min(b, t) : b; let done = 0, of = 0;
  for (const s of S.steps.values()) if (s.g === g && inR(s, a, b) && (s.done || !soFar || plus(monday(s.d), 6) < t)) { of++; if (s.done) done++; }
  for (const q of every()) if (q.g === g) { const x = stat(q, a, e); of += x.want; done += Math.min(x.n, x.want); }
  return { done, due: of, p: of ? done / of : null }; }
/* all challenges for one month. Today only counts once something is ticked */
function challenge(m) { const t = now(); let b = min(last(m), t); if (b === t && !Object.values(S.days.get(t)?.h || {}).some(Boolean)) b = plus(t, -1);
  let n = 0, of = 0; if (b >= first(m)) for (const q of every()) if (q.s === 'c') { const x = stat(q, first(m), b); n += Math.min(x.n, x.want); of += x.want; }
  return of ? n / of : null; }
/* the same block in the same month a year earlier, or null if there is nothing to compare with */
const lastYear = (b, m) => { const x = stat(b, first(before(m)), last(before(m))); return x.n ? x : null; };
const weeksOf = m => { const w = []; let a = monday(first(m)); while (a <= last(m)) { w.push([a, max(a, first(m)), min(plus(a, 6), last(m))]); a = plus(a, 7); } return w; };
const avg = (a, b, f) => { const v = [...S.days].filter(([d, x]) => d >= a && d <= b && Number(x[f]) > 0).map(x => Number(x[1][f])); return v.length ? (v.reduce((x, y) => x + y) / v.length).toFixed(1) : null; };
const mean = l => { l = l.filter(x => x != null); return l.length ? l.reduce((a, x) => a + x, 0) / l.length : null; };

/* ---------- pieces ---------- */
const row = (s, when) => `<div class="st ${s.done ? 'did' : ''}" ${k(s.g)}><button class="bx" role="checkbox" aria-checked="${!!s.done}" aria-label="Done: ${esc(s.t)}" data-a="step" data-id="${esc(s.id)}"><i>${u('check')}</i></button><button class="tx" data-a="edit" data-id="${esc(s.id)}"><span>${esc(s.t)}</span><small>${esc(G(s.g)?.n || 'No goal')}${s.on ? `, ${day3(s.d)}` : when ? `, week of ${nice(monday(s.d))}` : ''}</small></button></div>`;
const fold = (id, t, h) => `<details data-op="${id}" ${ui.op[id] ? 'open' : ''}><summary>${t}${u('right')}</summary><div class="in">${h}</div></details>`;
const add = (d, g) => `<button class="lk" data-a="new" data-d="${d}" ${g != null ? `data-g="${esc(g)}"` : ''}>${u('plus')}Add a step</button>`;
const box = (l, p, v) => `<label for="${p}">${l}</label><textarea id="${p}" data-s="${p}" maxlength="10000">${esc(v)}</textarea>`;
const arrows = (p, n, x, y) => `<div style="display:flex"><button class="ar" ${p || 'disabled'} aria-label="${x || 'Before'}">${u('left')}</button><button class="ar" ${n || 'disabled'} aria-label="${y || 'After'}">${u('right')}</button></div>`;
const nav = (t, a, p, n) => `<div class="hd"><h1>${t}</h1>${arrows(p, n)}</div>${a ? `<p class="sf">${a}</p>` : ''}`;
const demoBar = () => store.DEMO ? '<div class="demo"><span>This is a demo with made-up entries. What you change stays in this browser. North Star is free for personal use.</span><button data-a="mine">Start with my own goals</button></div>' : '';

/* ---------- today ---------- */
const title = d => d === now() ? 'Today' : d === plus(now(), -1) ? 'Yesterday' : d === plus(now(), 1) ? 'Tomorrow' : wday(d, 'long');
const strip = () => { const w = monday(ui.day); return `<div class="ws"><button class="ar" data-a="day" data-d="${plus(ui.day, -7)}" aria-label="Week before">${u('left')}</button>${D7.map(i => { const d = plus(w, i); return `<button class="wd" data-a="day" data-d="${d}" ${d === ui.day ? 'aria-current="date"' : ''} data-drop="${d}" aria-label="${wday(d, 'long')} ${nice(d)}">${'MTWTFSS'[i]}<i style="--p:${share(d) * 100}">${dt(d).getDate()}</i></button>`; }).join('')}<button class="ar" data-a="day" data-d="${plus(ui.day, 7)}" aria-label="Week after">${u('right')}</button></div>`; };
const stile = (s, cap) => `<div class="cell"><button class="tile tk ${ui.pop === s.id ? 'pop' : ''}" ${k(s.g)} ${ui.edit ? `data-a="edit" data-id="${esc(s.id)}"` : `role="checkbox" aria-checked="${!!s.done}" data-a="step" data-id="${esc(s.id)}"`}><em>${sv(pick(G(s.g)?.i))}${s.done ? sv(IC.ui.check, 'ck2') : ''}</em><span>${esc(s.t)}</span><small>${esc(cap || (G(s.g)?.n ?? ''))}</small></button><button class="mvb" data-a="when" data-id="${esc(s.id)}" aria-label="Move to another day: ${esc(s.t)}">${u('week')}</button></div>`;
const head = (t, x) => `<div class="sc"><h2>${t}</h2>${x}</div>`;
const tasks = d => { const on = steps().filter(s => s.on && (s.d === d || !ui.edit && s.d < d && d <= now() && s.d >= plus(d, -3) && (!s.done || s.doneAt === d)));
  return head('Tasks', `<button class="lk" data-a="new" data-d="${d}" data-on="1">${u('plus')}Add</button>`) + (on.length ? `<div class="tiles t2">${on.map(s => stile(s, s.d < d ? 'From ' + day3(s.d) : '')).join('')}</div>` : `<p class="sf">Nothing due ${d === now() ? 'today' : 'this day'}.</p>`); };
const anyDay = d => { const w = monday(d), q = steps().filter(s => !s.on && inR(s, w, plus(w, 6))); return q.length ? head(w === monday(now()) ? 'This week' : 'That week', '<p>Any day</p>') + `<div class="tiles t2">${q.map(s => stile(s)).join('')}</div>` : ''; };
function meter(b, d) {
  if (b.s === 'r') { const n = inWeek(b, d); return `<small>${n} of ${b.per}<em>${pct(Math.min(1, n / b.per))}</em></small><i class="sg">${Array.from({ length: b.per }, (_, i) => `<u ${i < n ? 'class="f"' : ''}></u>`).join('')}</i>`; }
  const m = d.slice(0, 7), x = stat(b, first(m), last(m)), y = lastYear(b, m)?.n || x.want || 1;
  return `<small>${x.n > y ? `${x.n}, beat ${y}` : `${x.n} of ${y}`}</small><i class="sg"><u style="--p:${Math.min(1, x.n / y) * 100}%"></u></i>`; }
const tile = (b, d) => `<div class="cell"><button class="tile mt ${ui.pop === b.key + d ? 'pop' : ''}" ${kc(b.c)} ${ui.edit ? `data-a="bedit" data-k="${esc(b.key)}" aria-label="Change ${esc(b.n)}"` : `role="checkbox" aria-checked="${isOn(b, d)}" data-a="t" data-k="${esc(b.key)}" data-d="${d}"`}>${sv(pick(b.i))}${!ui.edit && isOn(b, d) ? sv(IC.ui.check, 'ck') : ''}<span>${esc(b.n)}</span>${meter(b, d)}</button>${ui.edit ? `<button class="x" data-a="rm" data-k="${esc(b.key)}" aria-label="Remove ${esc(b.n)}">${u('x')}</button>` : ''}</div>`;
function board(d) { const l = blocks(d), m = d.slice(0, 7), cmp = l.some(b => b.s === 'c' && lastYear(b, m));
  const why = { c: cmp ? `This month vs ${M[+m.slice(5) - 1].slice(0, 3)} ${yr(m) - 1}` : 'This month', r: 'This week' };
  return SEC.map(([s, n]) => `${head(n, `<p>${why[s]}</p>`)}<div class="tiles">${l.filter(b => b.s === s).map(b => tile(b, d)).join('')}<button class="tile new mt" data-a="bnew" data-s="${s}">${u('plus')}<span>${s === 'c' ? 'Add challenge' : 'Add routine'}</span></button></div>`).join(''); }
const moods = ['Rough', 'Low', 'Okay', 'Good', 'Great'];
const face = n => { const y = [-9, -5, 0, 5, 9][n - 1]; return `<svg class="fa" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18"/><path d="M14 16v.01M26 16v.01" stroke-width="4.5"/><path d="M12.5 ${26 - y / 3}Q20 ${26 + y * .8} 27.5 ${26 - y / 3}" stroke-width="2.6"/></svg>`; };
const feelBox = v => `<h2>How was it?</h2><div class="fc">${moods.map((n, i) => `<button role="checkbox" aria-checked="${v.mood === i + 1}" data-a="mood" data-v="${i + 1}">${face(i + 1)}${n}</button>`).join('')}</div>
<div class="sl"><h2>Sleep</h2><div><button class="ar" data-a="sleep" data-v="-.5" aria-label="Half an hour less">${u('minus')}</button><b aria-live="polite">${v.sleep ? esc(v.sleep) + ' h' : '– h'}</b><button class="ar" data-a="sleep" data-v=".5" aria-label="Half an hour more">${u('plus')}</button></div></div>`;
function vToday() { const d = ui.day, v = S.days.get(d) || {};
  return `<div class="two"><section><div class="hd"><div><h1>${title(d)}</h1><p>${dt(d).getDate()} ${M[dt(d).getMonth()]}</p></div><div class="top"><button class="tb ${ui.edit ? 'go' : ''}" data-a="emode">${ui.edit ? 'Done' : 'Edit'}</button><button class="gearb" data-a="settings" aria-label="Settings">${u('gear')}</button></div></div>${ui.edit ? '<p class="sf" style="margin-top:8px">Tap a tile to change it, or the cross to remove it.</p>' : ''}${strip()}${tasks(d)}${d > now() ? '' : board(d)}${anyDay(d)}</section>
<section class="s2">${d > now() ? '' : feelBox(v)}${fold('note', 'Add a note', box('Anything to remember?', `days/${d}/note`, v.note))}</section></div>`; }

/* ---------- week ---------- */
const tot = (a, b) => { let on = 0, of = 0; const e = min(b, now()); for (let d = a; d <= e; d = plus(d, 1)) for (const q of due(d)) { of++; if (isOn(q, d)) on++; } return { on, of }; };
function vWeek() { const w = ui.w, e = plus(w, 6), t = now(), L = steps(), D = D7.map(i => plus(w, i)), wk = L.filter(s => inR(s, w, e)), old = w === monday(t) ? L.filter(s => s.d < w && !s.done) : [], c = tot(w, e);
  const l = every().filter(b => D.some(x => x <= t && shown(b, x)));
  const grid = w > t ? '' : `<div class="sum"><b>${c.on}</b>of ${c.of} blocks done</div><div class="sh ro"><span></span>${D.map((x, i) => `<button class="dh" data-a="go" data-d="${x}" ${x === t ? 'aria-current="date"' : ''} aria-label="Open ${wday(x, 'long')} ${nice(x)}">${'MTWTFSS'[i]}<b>${dt(x).getDate()}</b></button>`).join('')}
${l.map((b, i) => `${b.s !== l[i - 1]?.s ? `<h3 class="gh">${SEC.find(q => q[0] === b.s)[1]}</h3>` : ''}<div class="rn"><span>${esc(b.n)}</span>${b.s === 'r' ? `<small>${inWeek(b, w)}/${b.per}</small>` : ''}</div>` + D.map(x => shown(b, x) ? `<button class="ce" style="--fill:${C[b.c] ?? C[9]}" role="checkbox" aria-checked="${isOn(b, x)}" data-a="t" data-k="${esc(b.key)}" data-d="${x}" ${x > t ? 'disabled' : ''} aria-label="${esc(b.n)}, ${nice(x)}"></button>` : '<span></span>').join('')).join('')}
<h3 class="gh">How it was</h3><div class="rn">Mood</div>${D.map(x => { const m = S.days.get(x)?.mood; return `<span class="mc">${m ? face(m) : ''}</span>`; }).join('')}<div class="rn">Sleep</div>${D.map(x => `<span class="mc">${esc(S.days.get(x)?.sleep || '')}</span>`).join('')}</div>`;
  return nav(w === monday(t) ? 'This week' : w === plus(monday(t), 7) ? 'Next week' : 'Week', span(w, e), `data-a="wk" data-d="${plus(w, -7)}"`, `data-a="wk" data-d="${plus(w, 7)}"`) + `<div class="two">${grid ? `<section>${grid}</section>` : ''}
<section class="s2"><h2>To do</h2>${wk.map(s => row(s)).join('') || '<p class="sf" style="padding:12px 0">Nothing planned.</p>'}${add(w <= t && t <= e ? t : w)}
<label for="focus">My priority</label><textarea id="focus" style="min-height:52px" maxlength="10000" data-s="weeks/${w}/focus">${esc(S.weeks.get(w)?.focus)}</textarea>
${old.length ? fold('old', `Still open from earlier (${old.length})`, old.map(s => row(s, 1)).join('')) : ''}</section></div>`; }

/* ---------- month ---------- */
const bar = (n, t, p, c, y) => `<div class="br" ${kc(c)}><div>${esc(n)}<span>${t}</span></div><i><b style="width:${Math.min(1, p || 0) * 100}%"></b>${y != null ? `<u style="left:${Math.min(1, y) * 100}%"></u>` : ''}</i></div>`;
const PR = [['well', 'What went well?'], ['hard', 'What got in the way?'], ['next', 'What matters most next month?']];
const feel = (a, b) => { const m = avg(a, b, 'mood'), s = avg(a, b, 'sleep'); return m || s ? `<p class="key">${[m && `Mood ${moods[Math.round(m) - 1].toLowerCase()} on average`, s && `${s} hours of sleep a night`].filter(Boolean).join(', ')}.</p>` : ''; };
function pMonth() { const m = ui.pm, t = now(), a = first(m), b = last(m), e = min(b, t), o = challenge(m), ly = challenge(before(m)), N = S.months.get(m) || {}, L = steps(); let cmp = false;
  const bs = a > t ? '' : every().map(q => { const x = stat(q, a, e), y = lastYear(q, m); if (!x.n && !x.want) return ''; if (y) cmp = true; return bar(q.n, `${x.n} of ${x.want}`, x.want ? x.n / x.want : 1, q.c, y && y.want ? y.n / y.want : null); }).join('');
  const open = L.filter(s => !s.done && s.d <= b && plus(monday(s.d), 6) < t), gb = a > t ? '' : goals().map(g => { const s = score(g.id, a, b, true); return s.due ? bar(g.n, `${s.done} of ${s.due}`, s.p, g.c) : ''; }).join('');
  return nav(`${mname(m)}${yr(m) === yr(t) ? '' : ' ' + yr(m)}`, '', 'data-a="pm" data-v="-1"', 'data-a="pm" data-v="1"') + `<div class="two"><section><div class="hero"><b>${pct(o) || '–'}</b><p>${o == null ? `Nothing ticked in ${mname(m)} yet.` : `of your challenges${b < t ? '' : ' so far'}.`}${ly ? ` ${mname(m)} ${yr(m) - 1} was ${pct(ly)}.` : ''}</p></div>${bs}${cmp ? `<p class="key"><u></u>Where you were in ${mname(m)} ${yr(m) - 1}</p>` : ''}${feel(a, e)}</section>
<section class="s2"><h2 style="margin-bottom:4px">Weeks</h2>${weeksOf(m).map(([w, x, y]) => { const q = L.filter(s => inR(s, x, y)), c = tot(x, y); return `<button class="wr" data-a="ow" data-d="${w}"><b>${span(x, y)}</b><span>${q.length ? `${q.filter(s => s.done).length} of ${q.length} to-dos` : 'No to-dos'}</span><em>${c.of ? pct(c.on / c.of) : ''}</em>${u('right')}</button>`; }).join('')}
${gb ? `<h2 style="margin:36px 0 6px">Goals</h2>${gb}` : ''}
${fold('ci', `${mname(m)} check-in`, PR.map(([f, q]) => box(q, `months/${m}/${f}`, N[f])).join('') + (open.length ? `<h3 class="mh">Still open</h3>${open.map(s => row(s, 1)).join('')}` : ''))}</section></div>`; }

/* ---------- year and goals ---------- */
const pt = (r, a) => { a = (a - 90) * Math.PI / 180; return (180 + r * Math.cos(a)).toFixed(2) + ' ' + (180 + r * Math.sin(a)).toFixed(2); };
const sector = (r1, r2, a, b) => `M${pt(r2, a)}A${r2} ${r2} 0 0 1 ${pt(r2, b)}L${pt(r1, b)}A${r1} ${r1} 0 0 0 ${pt(r1, a)}Z`;
function wheel(l) { let h = '<svg viewBox="0 0 360 360" role="group" aria-label="Your year: rings are goals, slices are months">';
  months(ui.y).forEach((m, i) => { const [x, y] = pt(167, i * 30 + 15).split(' '); h += `<g class="c ${m === curM() ? 'cur' : ''}" tabindex="0" role="button" aria-label="${M[i]}" data-a="om" data-m="${m}"><circle cx="${x}" cy="${y}" r="17" fill="transparent"/><text x="${x}" y="${+y + 4.5}" text-anchor="middle">${M[i].slice(0, 3)}</text></g>`; });
  l.forEach((g, o) => { const R = 149 - o * 13.4, c = C[g.c] ?? C[9]; h += `<g class="c" tabindex="0" role="button" aria-label="${esc(g.n)}" data-a="goal" data-g="${esc(g.id)}">`;
    months(ui.y).forEach((m, i) => { const s = score(g.id, first(m), last(m)), a = i * 30 + 1, b = a + 28; h += `<path class="bg" d="${sector(R - 11, R, a, b)}"/>`;
      if (s.due) { h += `<path d="${sector(R - 11, R, a, b)}" fill="${c}" opacity=".32"/>`; if (s.done) h += `<path d="${sector(R - 11, R, a, a + (b - a) * s.p)}" fill="${c}"/>`; } }); h += '</g>'; });
  return h + '</svg>'; }
const tally = g => { const l = [...S.steps.values()].filter(s => s.g === g); return l.length ? `${l.filter(s => s.done).length} of ${l.length}` : ''; };
const ul = l => `<ul class="ul">${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
function goal(id) { const v = G(id), L = steps().filter(s => s.g === id), habits = every().filter(b => b.g === id && shown(b, now()));
  const by = [...new Set(L.map(s => s.d.slice(0, 7)))], mon = m => `<h3 class="mh">${mname(m)}${yr(m) === yr(now()) ? '' : ' ' + yr(m)}</h3>${L.filter(s => s.d.startsWith(m)).map(s => row(s)).join('')}`, past = by.filter(m => m < curM());
  return `<div class="one"><button class="lk" data-a="back">${u('left')}Year</button><div class="hd"><h1>${esc(v.n)}</h1><button class="tb" data-a="gedit" data-g="${esc(id)}">Edit</button></div><p class="big">${esc(v.done || v.line)}</p>
${habits.length ? `<p class="sf" style="margin-top:10px">Helped by ${habits.map(b => esc(b.n)).join(', ')}.</p>` : ''}
${v.mini?.length || v.know?.length ? fold('g', 'More about this goal', `${v.mini?.length ? `<h3 class="mh" style="margin-top:0">Mini goals</h3>${ul(v.mini)}` : ''}${v.know?.length ? `<h3 class="mh">How you’ll know</h3>${ul(v.know)}` : ''}`) : ''}
${past.length ? fold('gb', 'Earlier months', past.map(mon).join('')) : ''}${by.filter(m => m >= curM()).map(mon).join('') || `<p class="sf" style="padding:20px 0">No steps planned yet.</p>`}${add(now(), id)}</div>`; }
const chart = (v, l, c) => `<div class="ch" ${kc(c)}>${months(ui.y).map((m, i) => `<button data-a="om" data-m="${m}" aria-label="${M[i]}: ${v[i] == null ? 'nothing yet' : pct(v[i])}${l[i] == null ? '' : `, year before: ${pct(l[i])}`}"><i><b style="height:${(v[i] || 0) * 100}%"></b>${l[i] != null ? `<u style="bottom:${l[i] * 97}%"></u>` : ''}</i>${M[i][0]}</button>`).join('')}</div>`;
function pYear() { if (ui.g != null && G(ui.g)) return goal(ui.g); ui.g = null;
  const y = ui.y, l = goals(), v = months(y).map(challenge), p = months(y - 1).map(challenge), a = y + '-01-01', z = min(y + '-12-31', now());
  const bs = every().map(b => { const x = stat(b, a, z), q = stat(b, (y - 1) + '-01-01', (y - 1) + '-12-31'); return x.want || x.n ? bar(b.n, `${x.n} days${q.n ? `, ${q.n} in ${y - 1}` : ''}`, x.want ? x.n / x.want : 1, b.c) : ''; }).join('');
  const well = months(y).map((m, i) => [M[i], S.months.get(m)?.well]).filter(x => x[1]?.trim());
  return `<div class="hd"><h1>${y}</h1>${arrows('data-a="yr" data-v="-1"', y <= yr(now()) ? 'data-a="yr" data-v="1"' : '', 'Year before', 'Year after')}</div><div class="two"><section>${l.length ? `<div class="wh" style="margin-top:12px">${wheel(l)}</div><p class="sf" style="text-align:center;margin-top:8px">Tap a ring for a goal, or a month to open it.</p>` : '<div class="empty">Add a goal and it gets its own ring here, filling up as you go.</div>'}</section>
<section class="s2"><p class="um">Goals</p>${l.map(g => `<button class="gr" ${kc(g.c)} data-a="goal" data-g="${esc(g.id)}"><i></i><b>${esc(g.n)}</b><span>${tally(g.id)}</span><p>${esc(g.line)}</p></button>`).join('')}${l.length < MAX_GOALS ? `<button class="lk" data-a="gnew">${u('plus')}Add a goal</button>` : ''}
<p class="um">Later</p>${[...S.later].sort((a, b) => a[1].by - b[1].by).map(([id, v]) => `<button class="gr" ${kc(9)} data-a="ledit" data-id="${esc(id)}"><i></i><b>${esc(v.t)}</b><span>by ${esc(v.by)}</span>${v.note ? `<p>${esc(v.note)}</p>` : ''}</button>`).join('')}<button class="lk" data-a="lnew">${u('plus')}Add a long-term goal</button></section></div>
<div class="two s3"><section><h2>Challenges</h2><div class="hero sm"><b>${pct(mean(v)) || '–'}</b><p>${y === yr(now()) ? 'so far.' : `in ${y}.`}${mean(p) != null ? ` ${y - 1} was ${pct(mean(p))}.` : ''}</p></div>${chart(v, p, 4)}${mean(p) != null ? `<p class="key" style="margin-top:14px"><u></u>The line on each bar is ${y - 1}.</p>` : ''}${feel(a, y + '-12-31')}</section>
<section class="s2">${bs ? `<h2 style="margin-bottom:6px">Days done</h2>${bs}` : ''}</section></div>
${well.length ? `<h2 class="s3">What went well</h2>${well.map(([n, x]) => `<h3 class="mh">${n}</h3><p>${esc(x)}</p>`).join('')}` : ''}`; }

/* ---------- drawing and routing ---------- */
const V = { today: vToday, week: vWeek, month: pMonth, year: pYear };
$('#nav').innerHTML = Object.keys(V).map(n => `<a href="#${n}">${u(n)}${n[0].toUpperCase() + n.slice(1)}</a>`).join('');
function draw() { late = false;
  document.querySelectorAll('nav a').forEach(a => a.hash === '#' + ui.view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('#st').textContent = store.ready ? '' : 'Loading'; if (!store.ready) return;
  const f = document.activeElement, key = f?.dataset?.a && main.contains(f) ? Object.entries(f.dataset).map(([a, b]) => `[data-${a}="${CSS.escape(b)}"]`).join('') : null;
  main.innerHTML = demoBar() + V[ui.view](); ui.pop = null; if (key) main.querySelector(key)?.focus({ preventScroll: true });
  if (!asked && !dlg.open && !S.setup.get('main')?.done && !S.goals.size && !S.habits.size) { asked = true; open('welcome'); } }
const look = () => { const h = location.hash.slice(1); return Object.prototype.hasOwnProperty.call(V, h) ? h : 'today'; };
const route = () => { commit(); ui.g = null; ui.edit = false; $('#toast').hidden = true; ui.view = look(); draw(); scrollTo(0, 0); };
main.addEventListener('toggle', e => { const o = e.target.dataset?.op; if (o) ui.op[o] = e.target.open; }, true);
let tt; function toast(m, undo) { const t = $('#toast'); clearTimeout(tt); t.hidden = false; t.textContent = m; t.style.paddingRight = undo ? '' : '18px';
  if (undo) { const b = document.createElement('button'); b.textContent = 'Undo'; b.onclick = () => { t.hidden = true; undo(); draw(); }; t.append(b); } tt = setTimeout(() => t.hidden = true, 6000); }

/* text boxes save as you type */
let W = {}, wt; function commit() { clearTimeout(wt); const w = W; W = {}; for (const p in w) { const [c, id, f] = p.split('/'); if ((S[c].get(id)?.[f] || '') !== w[p] && !patch(c, id, { [f]: w[p] })) W[p] = w[p]; } }
main.addEventListener('input', e => { const p = e.target.dataset.s; if (p) { W[p] = e.target.value; clearTimeout(wt); wt = setTimeout(commit, 700); } });
main.addEventListener('focusout', () => { commit(); setTimeout(() => { if (late && !typing() && !down) draw(); }, 0); });
/* never redraw between a press and its click, or the tap is lost */
addEventListener('pointerdown', () => down = true, true); for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => setTimeout(() => { down = false; if (late && !typing()) draw(); }, 60), true);
addEventListener('pagehide', commit); document.addEventListener('visibilitychange', () => { if (document.hidden) commit(); else if (!typing() && !dlg.open) { roll(); draw(); } });
/* after midnight, an app that was left open moves on to the new day, so ticks never land on yesterday */
let seen = now();
function roll() { if (seen === now()) return false; seen = now(); ui.day = seen; ui.w = monday(seen); ui.pm = curM(); ui.y = yr(seen); ui.edit = false; return true; }
setInterval(() => { if (!document.hidden && !typing() && !dlg.open && !down && roll()) draw(); }, 20000);

/* ---------- dialogs ---------- */
let form = null;
const opt = (l, v) => l.map(([a, b]) => `<option value="${esc(a)}" ${String(a) === String(v) ? 'selected' : ''}>${esc(b)}</option>`).join('');
const goalOpt = v => opt([['', 'No goal'], ...goals().map(g => [g.id, g.n])], G(v) ? v : '');
const often = v => opt([[7, 'Every day'], ...[6, 5, 4, 3, 2].map(n => [n, n + ' times a week']), [1, 'Once a week']], v);
const acts = (t, del, extra = '') => `<div class="ac"><button class="tb go">${t}</button>${extra}${del ? `<button type="button" class="tb" data-a="del">${del}</button>` : ''}<button type="button" class="tb" data-a="close">Cancel</button></div>`;
const looks = v => `<span class="lb">Icon</span><div class="sw">${Object.keys(IC.pick).map(i => `<label><input type="radio" name="i" value="${i}" aria-label="${i}" ${i === v.i ? 'checked' : ''}><span>${sv(IC.pick[i])}</span></label>`).join('')}</div>
<span class="lb">Colour</span><div class="sw">${C.map((c, i) => `<label><input type="radio" name="c" value="${i}" aria-label="${CN[i]}" ${i === v.c ? 'checked' : ''}><span style="--k:${c}"></span></label>`).join('')}</div>`;
const line = (n, ph, extra = '') => `<input name="${n}" maxlength="60" aria-label="${ph}" placeholder="${ph}">${extra}`;
const F = {
  welcome: () => `<h2 id="dh">What are you aiming for?</h2><p class="sf" style="margin-top:8px">Fill in what you like. You can change all of it later.</p>
<span class="lb">Goals for this year</span><div class="list" id="w-g">${line('goal', 'e.g. Run a 10k')}${line('goal', 'e.g. Learn Spanish')}${line('goal', 'Another goal')}</div><button type="button" class="lk" data-a="more" data-n="goal">${u('plus')}Add another</button>
<span class="lb">Challenges, every day</span><div class="list" id="w-c">${line('ch', 'e.g. Read 10 pages')}${line('ch', 'e.g. No phone in bed')}${line('ch', 'Another challenge')}</div><button type="button" class="lk" data-a="more" data-n="ch">${u('plus')}Add another</button>
<span class="lb">Routines, some days</span><div class="list" id="w-r">${[0, 1].map(() => `<div class="rowp">${line('ro', 'e.g. Gym', `<select name="rp" aria-label="How often">${often(3)}</select>`)}</div>`).join('')}</div><button type="button" class="lk" data-a="more" data-n="ro">${u('plus')}Add another</button>
<div class="ac"><button class="tb go">Start</button><button type="button" class="tb" data-a="skip">Skip for now</button></div>`,
  settings: () => `<h2 id="dh">Settings</h2><div class="menu"><button type="button" data-a="export">Download my entries<small>One file with everything. It’s private, so keep it somewhere safe.</small></button><button type="button" data-a="import">Bring entries back<small>From a file you downloaded here. Entries with the same id are replaced.</small></button><button type="button" data-a="clear">Clear ticks and notes<small>Keeps your goals, blocks and tasks.</small></button>${store.DEMO ? '<button type="button" data-a="reset">Reset the demo</button>' : '<button type="button" data-a="signout">Sign out<small>Also removes the copy kept in this browser.</small></button>'}</div><input id="f-file" type="file" accept=".json,application/json" hidden><p id="msg" class="sf" role="status" style="margin-top:12px"></p><div class="ac"><button type="button" class="tb" data-a="close">Close</button></div>`,
  when: (id, v) => { const w = monday(ui.day), t = now(), c = (l, d, on) => `<button type="button" class="tb ${v.d === d && !!v.on === !!on ? 'go' : ''}" data-a="to" data-d="${d}" ${on ? 'data-on="1"' : ''}>${l}</button>`;
    return `<h2 id="dh">Move to another day</h2><p style="margin-top:8px">${esc(v.t)}</p><div class="dy">${D7.map(i => plus(w, i)).filter(d => d >= t).map(d => c(d === t ? 'Today' : d === plus(t, 1) ? 'Tomorrow' : day3(d), d, 1)).join('')}${plus(w, 6) >= t ? c('Any day this week', max(w, min(v.d, plus(w, 6))), 0) : ''}${c('Next week', plus(w, 7), 0)}</div><label for="f-d">Or pick a date</label><input id="f-d" type="date" required min="1900-01-01" max="2999-12-31" value="${esc(v.d)}">${acts('Move', '', `<button type="button" class="tb" data-a="edit" data-id="${esc(id)}">Edit</button>`)}`; },
  step: (id, v) => `<h2 id="dh">${id ? v.on ? 'Edit task' : 'Edit step' : v.on ? 'Add a task' : 'Add a step'}</h2><label for="f-t">What will you do?</label><textarea id="f-t" required maxlength="2000">${esc(v.t)}</textarea><div class="pr"><label for="f-g">Goal<select id="f-g" style="margin-top:6px">${goalOpt(v.g)}</select></label><label for="f-d">Date<input id="f-d" style="margin-top:6px" type="date" min="1900-01-01" max="2999-12-31" required value="${esc(v.d)}"></label></div><label class="cb"><input id="f-x" type="checkbox" ${v.on ? 'checked' : ''}>It has to be that exact day</label>${acts('Save', id && 'Delete')}`,
  goal: (id, v) => `<h2 id="dh">${id ? 'Edit goal' : 'Add a goal'}</h2><label for="f-t">Name</label><input id="f-t" required maxlength="60" placeholder="e.g. Run a 10k" value="${esc(v.n)}"><label for="f-l">In one line</label><input id="f-l" maxlength="300" value="${esc(v.line)}"><label for="f-o">Done looks like</label><textarea id="f-o" maxlength="5000">${esc(v.done)}</textarea>${looks(v)}${[['m', 'Mini goals', 'mini'], ['k', 'How you’ll know', 'know']].map(([i, l, f]) => `<label for="f-${i}">${l}, one per line</label><textarea id="f-${i}" maxlength="10000">${esc((v[f] || []).join('\n'))}</textarea>`).join('')}${acts(id ? 'Save' : 'Add goal', id && 'Remove')}`,
  later: (id, v) => { const y = yr(now()); return `<h2 id="dh">${id ? 'Edit long-term goal' : 'Add a long-term goal'}</h2><label for="f-t">What is the goal?</label><textarea id="f-t" required maxlength="2000">${esc(v.t)}</textarea><label for="f-y">By the end of</label><select id="f-y">${opt([...new Set([v.by, ...Array.from({ length: 10 }, (_, i) => y + 1 + i)])].sort().map(n => [n, n]), v.by)}</select><label for="f-n">Groundwork this year</label><textarea id="f-n" maxlength="5000">${esc(v.note)}</textarea>${acts('Save', id && 'Delete')}`; },
  block: (id, v) => { const gone = id ? [] : every().filter(b => b.off && b.off <= now());
    return `<h2 id="dh">${id ? 'Change this' : 'Add a challenge or routine'}</h2>${gone.length ? `<span class="lb">Bring one back</span><div class="sw">${gone.map(b => `<button type="button" class="tb" data-a="bring" data-k="${esc(b.key)}">${u('plus')}${esc(b.n)}</button>`).join('')}</div>` : ''}
<label for="f-t">Name</label><input id="f-t" required maxlength="60" placeholder="e.g. Read 10 pages" value="${esc(v.n)}">
<label for="f-s">Section</label><select id="f-s">${opt(SEC, v.s)}</select>
<div class="pr"><label for="f-p">How often<select id="f-p" style="margin-top:6px">${often(v.per)}</select></label><label for="f-g">Counts towards<select id="f-g" style="margin-top:6px">${goalOpt(v.g)}</select></label></div>${looks(v)}
${id ? `<div class="ac"><button type="button" class="tb" data-a="mv" data-v="-1">${u('left')}Move earlier</button><button type="button" class="tb" data-a="mv" data-v="1">Move later${u('right')}</button></div>` : ''}${acts(id ? 'Save' : 'Add', id && 'Remove')}`; } };
function open(kind, id, v) { form = { kind, id }; v ??= kind === 'block' ? every().find(b => b.key === id) : { step: S.steps, when: S.steps, goal: S.goals, later: S.later }[kind]?.get(id) ?? (F[kind].length ? null : {}); if (!v) return;
  dlg.innerHTML = `<form>${F[kind](id, v)}</form>`; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; if (!id && $('#f-t')) $('#f-t').focus(); }
const val = i => $('#f-' + i)?.value;
const nextO = l => Math.max(-1, ...l.map(x => x.o ?? 0)) + 1;
function begin(f) { const out = { 'setup/main': { done: true } }, get = n => f.getAll(n).map(x => x.trim()); let c = 0;
  const from = now(), og = nextO(goals()), oh = nextO(every());
  get('goal').filter(Boolean).slice(0, MAX_GOALS - goals().length).forEach((n, i) => out['goals/' + newId()] = { n, c: c++ % 9, i: guess(n), o: og + i });
  get('ch').filter(Boolean).forEach((name, i) => out['habits/' + newId()] = { name, per: 7, from, s: 'c', c: c++ % 9, i: guess(name), o: oh + i });
  const per = f.getAll('rp'); get('ro').forEach((name, i) => { if (name) out['habits/' + newId()] = { name, per: +per[i], from, s: 'r', c: c++ % 9, i: guess(name), o: oh + i }; });
  return saveAll(out); }
dlg.addEventListener('submit', e => { e.preventDefault(); const f = new FormData(e.target), q = form.kind, id = form.id || newId(); let ok;
  if (q === 'when') { moveTo(form.id, val('d'), true); return; }
  if (q === 'settings') return;
  if (q === 'welcome') { if (begin(f)) { dlg.close(); draw(); } return; }
  const t = val('t').trim(), g = val('g') || null, style = { ...(f.get('c') != null && { c: +f.get('c') }), ...(f.get('i') && { i: f.get('i') }) }; if (!t) return;
  if (q === 'step') ok = patch('steps', id, { t, g, d: val('d'), on: $('#f-x').checked });
  else if (q === 'goal') { const L = i => val(i).split('\n').map(x => x.trim()).filter(Boolean).slice(0, 100); ok = patch('goals', id, { ...style, n: t, line: val('l').trim(), done: val('o').trim(), mini: L('m'), know: L('k'), ...(!form.id && { o: nextO(goals()) }) }); }
  else if (q === 'later') ok = patch('later', id, { t, by: +val('y'), note: val('n') });
  else { if (!form.id) { if (style.i === 'star') style.i = guess(t); Object.assign(style, { from: now(), o: nextO(every()) }); } ok = patch('habits', id, { ...style, name: t, s: val('s'), per: +val('p'), g }); }
  if (ok) { dlg.close(); draw(); } });
dlg.addEventListener('click', e => { if (e.target === dlg && form.kind !== 'welcome') dlg.close(); });
const say = m => { const n = $('#msg'); if (n) n.textContent = m; };
dlg.addEventListener('change', async e => { if (e.target.id !== 'f-file' || !e.target.files[0]) return;
  try { const j = JSON.parse(await e.target.files[0].text()), d = j.northStar === 1 && j.entries; const l = Object.entries(d); if (!l.length || l.some(([p, x]) => x === null || !store.valid(p, x))) throw 0; if (saveAll(d)) { draw(); say(`${l.length} entries added.`); } }
  catch { say('That file isn’t a North Star download, so nothing was changed.'); } e.target.value = ''; });

/* ---------- moving a tile: drag its calendar button onto a day in the strip, or tap it and pick ---------- */
function moveTo(id, d, on) { const s = S.steps.get(id); if (patch('steps', id, { d, on })) { if (dlg.open) dlg.close(); draw(); toast(on ? `Moved to ${d === now() ? 'today' : day3(d)}.` : `Moved to the week of ${nice(monday(d))}.`, () => save('steps', id, s)); } }
let drag = null, dragged = false;
const over = e => document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-drop]');
main.addEventListener('pointerdown', e => { dragged = false; const b = e.target.closest('.mvb'); if (b && !e.button) drag = { b, x: e.clientX, y: e.clientY, id: b.dataset.id }; });
addEventListener('pointermove', e => { if (!drag) return; if (!drag.g) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) return;
    const c = drag.b.closest('.cell'), r = c.getBoundingClientRect(), g = c.cloneNode(true); g.className = 'cell ghost'; g.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;transform-origin:${drag.x - r.left}px ${drag.y - r.top}px`; document.body.append(g); drag.g = g; drag.c = c; c.classList.add('from'); document.body.classList.add('drag'); }
  drag.g.style.transform = `translate(${e.clientX - drag.x}px,${e.clientY - drag.y}px) scale(.55)`; const o = over(e); main.querySelectorAll('.hit').forEach(x => x !== o && x.classList.remove('hit')); o?.classList.add('hit'); });
const drop = e => { const q = drag; drag = null; if (!q?.g) return; const o = e.type === 'pointerup' && over(e); q.g.remove(); q.c.classList.remove('from'); document.body.classList.remove('drag'); main.querySelectorAll('.hit').forEach(x => x.classList.remove('hit')); dragged = true; setTimeout(() => dragged = false, 80); if (o) moveTo(q.id, o.dataset.drop, true); };
addEventListener('pointerup', drop); addEventListener('pointercancel', drop);

/* ---------- taps. Returning 1 means: don't redraw ---------- */
const A = {
  day(d) { ui.day = d.d; }, t(d) { if (toggle(d.k, d.d)) ui.pop = d.k + d.d; }, emode() { ui.edit = !ui.edit; },
  rm(d) { remove(d.k); return 1; }, bedit(d) { open('block', d.k); return 1; }, bnew(d) { open('block', null, { n: '', c: every().length % 9, i: 'star', per: d.s === 'c' ? 7 : 3, s: d.s }); return 1; },
  bring(d) { if (patch('habits', d.k, { off: null })) dlg.close(); }, mv(d) { move(form.id, +d.v); },
  step(d) { const s = S.steps.get(d.id); if (!s.done) ui.pop = d.id; patch('steps', d.id, { done: !s.done, doneAt: s.done ? null : now() }); },
  when(d) { if (dragged) { dragged = false; return 1; } open('when', d.id); return 1; }, to(d) { moveTo(form.id, d.d, !!d.on); return 1; },
  mood(d) { patch('days', ui.day, { mood: S.days.get(ui.day)?.mood === +d.v ? null : +d.v }); },
  sleep(d) { const v = S.days.get(ui.day)?.sleep; patch('days', ui.day, { sleep: v ? Math.max(1, Math.min(14, v + +d.v)) : 7.5 }); },
  goal(d) { ui.g = d.g; ui.y0 = scrollY; draw(); scrollTo(0, 0); return 1; }, back() { ui.g = null; draw(); scrollTo(0, ui.y0 || 0); return 1; },
  yr(d) { ui.y += +d.v; }, pm(d) { ui.pm = mplus(ui.pm, +d.v); }, wk(d) { ui.w = d.d; }, om(d) { ui.pm = d.m; location.hash = 'month'; return 1; }, ow(d) { ui.w = d.d; location.hash = 'week'; return 1; }, go(d) { ui.day = d.d; location.hash = 'today'; return 1; },
  edit(d) { open('step', d.id); return 1; }, new(d) { open('step', null, { t: '', g: d.g ?? null, d: d.d, on: !!d.on }); return 1; },
  gnew() { open('goal', null, { n: '', c: S.goals.size % 9, i: 'star' }); return 1; }, gedit(d) { open('goal', d.g); return 1; },
  ledit(d) { open('later', d.id); return 1; }, lnew() { open('later', null, { t: '', by: yr(now()) + 1 }); return 1; },
  del() { dlg.close(); const id = form.id; if (form.kind === 'block') { remove(id); return 1; }
    if (form.kind === 'goal') { const old = S.goals.get(id); if (patch('goals', id, { off: true })) { draw(); toast('Goal removed. Its steps are kept.', () => save('goals', id, old)); } return 1; }
    const c = { step: 'steps', later: 'later' }[form.kind], old = S[c].get(id); if (save(c, id, null)) { draw(); toast('Deleted.', () => save(c, id, old)); } return 1; },
  close() { dlg.close(); return 1; }, settings() { open('settings'); return 1; },
  more(d) { const l = $({ goal: '#w-g', ch: '#w-c', ro: '#w-r' }[d.n]), n = l.lastElementChild.cloneNode(true), i = n.matches('input') ? n : n.querySelector('input'); if (d.n === 'goal' && l.children.length >= MAX_GOALS) return 1; i.value = ''; l.append(n); i.focus(); return 1; },
  skip() { if (save('setup', 'main', { done: true })) dlg.close(); },
  export() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ northStar: 1, entries: store.docs }, null, 1)], { type: 'application/json' })); a.download = `north-star-${now()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); say('Downloaded.'); return 1; },
  import() { $('#f-file').click(); return 1; },
  clear(d, b) { if (!d.sure) { b.dataset.sure = 1; b.firstChild.textContent = 'Tap again to clear'; return 1; }
    const out = {}; for (const id of S.days.keys()) out['days/' + id] = null; for (const [id, s] of S.steps) if (s.done) out['steps/' + id] = { ...s, done: false, doneAt: null };
    if (saveAll(out)) say('Cleared.'); },
  signout() { store.signOut().catch(() => say('Couldn’t sign out. Check your server is on, then try again.')); return 1; },
  reset() { store.forget(); location.reload(); return 1; },
  mine() { const out = {}; for (const p of Object.keys(store.docs)) out[p] = null; if (saveAll(out)) { asked = false; ui.g = null; ui.view = 'today'; } } };
document.addEventListener('click', e => { const n = e.target.closest('nav a'); if (n) { ui.day = now(); ui.w = monday(now()); ui.pm = curM(); ui.y = yr(now()); if (n.hash === location.hash || !location.hash && n.hash === '#today') route(); }
  const b = e.target.closest('[data-a]'); if (!b) return; commit(); if (A[b.dataset.a](b.dataset, b) !== 1) draw(); });
main.addEventListener('keydown', e => { const b = e.target.closest('svg [data-a]'); if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); b.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });
addEventListener('hashchange', route);

/* ---------- made-up entries for the demo ---------- */
function sample() { const out = { 'setup/main': { done: true } }, t = now(), w = monday(t), ids = ['goal-a', 'goal-b', 'goal-c'];
  [['Run a 10k', 1, 'run', 'From the sofa to 10 km without stopping'], ['Learn Spanish', 5, 'book', 'Hold a 15 minute conversation'], ['Cook at home', 3, 'apple', 'Ten dinners I can make without a recipe']].forEach(([n, c, i, line], o) => out['goals/' + ids[o]] = { n, c, i, line, o });
  const from = plus(t, -430), H = [['read', 'Read 10 pages', 7, 'c', 0, 'book', null, .8], ['water', 'Drink 2 litres', 7, 'c', 1, 'water', null, .7], ['screen', 'No phone in bed', 7, 'c', 2, 'phone', null, .55], ['run', 'Go for a run', 3, 'r', 6, 'run', 'goal-a', .4], ['spanish', 'Spanish practice', 5, 'r', 5, 'music', 'goal-b', .6], ['cook', 'Cook dinner', 4, 'r', 3, 'apple', 'goal-c', .5]];
  H.forEach(([id, name, per, s, c, i, g], o) => out['habits/' + id] = { name, per, s, c, i, g, o, from });
  let x = 7; const rnd = () => (x = x * 16807 % 2147483647) / 2147483647;
  for (let d = from; d <= t; d = plus(d, 1)) { const h = {}, up = d > plus(t, -365) ? .1 : 0; for (const q of H) if (rnd() < q[7] + up - (d === t ? .35 : 0)) h[q[0]] = true; out['days/' + d] = { h, mood: 2 + Math.floor(rnd() * 4), sleep: 6 + Math.floor(rnd() * 5) / 2 }; }
  [['Buy running shoes', 'goal-a', -20, 1], ['Run 5 km without stopping', 'goal-a', -3, 1], ['Sign up for a 10k', 'goal-a', 0, 0, 1], ['Book a language swap', 'goal-b', 0, 1, 1], ['Watch a film in Spanish', 'goal-b', 1, 0], ['Try a new curry', 'goal-c', 2, 0], ['Run 7 km', 'goal-a', 12, 0]].forEach(([n, g, o, done, on], i) => { const d = plus(on || o < 0 ? t : w, o); out['steps/s' + i] = { t: n, g, d, done: !!done, doneAt: done ? min(d, t) : null, on: !!on }; });
  out['weeks/' + w] = { focus: 'Three runs, even short ones' }; out['later/l1'] = { t: 'Run a half marathon', by: yr(t) + 2, note: 'Finish the 10k first' };
  return out; }

if (store.fresh) store.put(sample());
load(); ui.view = look();
store.onChange(() => { load(); typing() || down ? late = true : draw(); });
draw(); store.start();
}
