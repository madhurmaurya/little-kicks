'use strict';
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const TYPES = [
    { id: 'lightkick', label: 'Light Kick', icon: '🦶', color: '#1FA8A0' },
    { id: 'strongkick', label: 'Strong Kick', icon: '💥', color: '#FF5C7A' },
    { id: 'jab', label: 'Jab', icon: '👊', color: '#FF9F43' },
    { id: 'roll', label: 'Roll', icon: '🌀', color: '#8B7CF6' },
    { id: 'flutter', label: 'Flutter', icon: '🦋', color: '#FFC83D' },
    { id: 'hiccup', label: 'Hiccup', icon: '🫧', color: '#4FC3F7' },
  ];
  const TYPE = Object.fromEntries(TYPES.map(t => [t.id, t]));
  // v1 data stored type 'kick' plus a separate strength field
  const migrateType = (type, strength) => TYPE[type] ? type : (strength === 'strong' ? 'strongkick' : 'lightkick');
  // [from week, emoji, size comparison]
  const SIZES = [
    [4, '🌱', 'poppy seed'], [5, '🌱', 'sesame seed'], [6, '🫘', 'lentil'], [7, '🫐', 'blueberry'],
    [8, '🍇', 'raspberry'], [9, '🍒', 'cherry'], [10, '🍓', 'strawberry'], [11, '🍋', 'lime'],
    [12, '🍑', 'plum'], [13, '🍋', 'lemon'], [14, '🍑', 'peach'], [15, '🍎', 'apple'],
    [16, '🥑', 'avocado'], [17, '🍐', 'pear'], [18, '🫑', 'bell pepper'], [19, '🥭', 'mango'],
    [20, '🍌', 'banana'], [21, '🥕', 'carrot'], [22, '🥭', 'papaya'], [23, '🍊', 'grapefruit'],
    [24, '🌽', 'ear of corn'], [25, '🥦', 'cauliflower'], [26, '🥬', 'lettuce'], [27, '🥬', 'cabbage'],
    [28, '🍆', 'eggplant'], [29, '🎃', 'butternut squash'], [30, '🥒', 'cucumber'], [31, '🥥', 'coconut'],
    [32, '🎃', 'squash'], [33, '🍍', 'pineapple'], [34, '🍈', 'cantaloupe'], [35, '🍈', 'honeydew melon'],
    [36, '🥬', 'romaine lettuce'], [37, '🥬', 'swiss chard'], [38, '🥬', 'leek'], [39, '🍉', 'mini watermelon'],
    [40, '🍉', 'watermelon'],
  ];
  const DAY = 86400000;
  const KEY = 'littlekicks.v1';
  const VIEWS = ['home', 'stats', 'cal', 'settings'];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const darkMq = matchMedia('(prefers-color-scheme: dark)');

  /* ---------- helpers ---------- */
  const pad = n => String(n).padStart(2, '0');
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const parseDay = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (k, n) => { const d = parseDay(k); d.setDate(d.getDate() + n); return dayKey(d); };
  const todayKey = () => dayKey(Date.now());
  const fmtTime = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const fmtDate = (t, o = { weekday: 'short', month: 'short', day: 'numeric' }) => new Date(t).toLocaleDateString([], o);
  const hourLabel = h => new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: 'numeric' });
  const hourShort = h => (h % 12 || 12) + (h < 12 ? 'a' : 'p');
  const toLocalInput = t => { const d = new Date(t); return `${dayKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const clampGoal = g => Math.min(50, Math.max(1, Math.round(Number(g)) || 10));
  const ordinal = n => n + (['th', 'st', 'nd', 'rd'][n] || 'th');
  const fmtDur = ms => {
    const m = Math.round(ms / 60000);
    if (m < 1) return '<1 min';
    return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}m`;
  };
  const fmtClock = ms => {
    const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
    return (h ? `${h}:${pad(m)}` : m) + ':' + pad(s % 60);
  };
  const dayLabel = k => {
    if (k === todayKey()) return 'Today';
    if (k === addDays(todayKey(), -1)) return 'Yesterday';
    return fmtDate(parseDay(k), { weekday: 'long', month: 'short', day: 'numeric' });
  };

  /* ---------- state ---------- */
  const defaults = () => ({
    kicks: [], sessions: [],
    settings: { lmp: '', goal: 10, theme: 'auto', vibrate: true, sound: true },
    ui: { type: 'lightkick' },
  });

  function sanitize(raw) {
    if (!raw || typeof raw !== 'object') throw new Error('Invalid data');
    const d = defaults();
    const id = v => String(v || uid()).slice(0, 40);
    d.kicks = (Array.isArray(raw.kicks) ? raw.kicks : [])
      .filter(k => k && Number.isFinite(k.t))
      .map(k => {
        const o = { id: id(k.id), t: k.t, type: migrateType(k.type, k.strength), note: typeof k.note === 'string' ? k.note.slice(0, 500) : '' };
        if (k.sessionId) o.sessionId = id(k.sessionId);
        return o;
      })
      .sort((a, b) => a.t - b.t);
    d.sessions = (Array.isArray(raw.sessions) ? raw.sessions : [])
      .filter(s => s && Number.isFinite(s.start))
      .map(s => ({ id: id(s.id), start: s.start, end: Number.isFinite(s.end) ? s.end : null, goal: clampGoal(s.goal), count: Number.isFinite(s.count) ? s.count : 0 }));
    const st = raw.settings || {};
    d.settings = {
      lmp: /^\d{4}-\d{2}-\d{2}$/.test(st.lmp) ? st.lmp : '',
      goal: clampGoal(st.goal),
      theme: ['auto', 'light', 'dark'].includes(st.theme) ? st.theme : 'auto',
      vibrate: st.vibrate !== false,
      sound: st.sound !== false,
    };
    if (raw.ui) d.ui.type = migrateType(raw.ui.type, raw.ui.strength);
    return d;
  }

  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY));
      if (raw) return sanitize(raw);
    } catch (e) { /* fall through to defaults */ }
    return defaults();
  }
  const save = () => localStorage.setItem(KEY, JSON.stringify(state));

  let state = load();
  let view = 'home';
  let selDay = todayKey();
  const cal = { y: new Date().getFullYear(), m: new Date().getMonth() };
  let lastAddedId = null;
  let lastTap = 0;

  const kicksOn = k => state.kicks.filter(x => dayKey(x.t) === k);
  function groupByDay() {
    const m = new Map();
    for (const k of state.kicks) {
      const key = dayKey(k.t);
      if (!m.has(key)) m.set(key, []);
      m.get(key).push(k);
    }
    return m;
  }
  const activeSession = () => state.sessions.find(s => !s.end);
  const sessionCount = s => state.kicks.filter(k => k.sessionId === s.id).length;

  function pregnancyAt(date) {
    if (!state.settings.lmp) return null;
    const lmp = parseDay(state.settings.lmp);
    const d = new Date(date); d.setHours(0, 0, 0, 0);
    const days = Math.round((d - lmp) / DAY);
    if (days < 0) return null;
    const due = new Date(lmp); due.setDate(due.getDate() + 280);
    return { days, week: Math.floor(days / 7), day: days % 7, due };
  }
  const babySize = w => SIZES.reduce((r, s) => (w >= s[0] ? s : r), null);

  /* ---------- UI primitives ---------- */
  const chipsHTML = () => TYPES.map(t =>
    `<button type="button" class="chip" data-v="${t.id}" style="--c:${t.color}"><span>${t.icon}</span>${t.label}</button>`).join('');
  const setChips = (el, v) => $$('[data-v]', el).forEach(b => b.classList.toggle('on', b.dataset.v === v));
  const typeBtn = t => `<button type="button" class="tbtn" data-v="${t.id}" style="--c:${t.color}" aria-label="Log ${t.label}"><span class="ti">${t.icon}</span><span class="tl">${t.label}</span></button>`;
  const typePadHTML = () =>
    `<div class="type-big">${TYPES.slice(0, 2).map(typeBtn).join('')}</div><div class="type-small">${TYPES.slice(2).map(typeBtn).join('')}</div>`;

  function syncSeg(seg) {
    const on = $('button.on', seg), ind = $('.seg-ind', seg);
    if (!on || !ind || !on.offsetWidth) return;
    ind.style.width = on.offsetWidth + 'px';
    ind.style.transform = `translateX(${on.offsetLeft - 4}px)`;
  }
  function setSeg(seg, v) {
    $$('button', seg).forEach(b => b.classList.toggle('on', b.dataset.v === v));
    syncSeg(seg);
  }
  const syncSegs = () => $$('.seg').forEach(syncSeg);

  let toastTimer, toastActions = [];
  function toast(msg, actions = []) {
    const t = $('#toast');
    toastActions = actions;
    t.classList.toggle('has-actions', actions.length > 0);
    t.innerHTML = `<span>${esc(msg)}</span>` + actions.map((a, i) => `<button type="button" data-i="${i}">${esc(a.label)}</button>`).join('');
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, actions.length ? 4500 : 2600);
  }
  const hideToast = () => $('#toast').classList.remove('show');

  function kickListHTML(kicks, emptyMsg) {
    if (!kicks.length) return `<li class="empty">${emptyMsg}</li>`;
    return kicks.map((k, i) => {
      const t = TYPE[k.type];
      return `<li class="kick-item${k.id === lastAddedId ? ' new' : ''}" data-id="${esc(k.id)}" style="--i:${i}">
        <span class="k-ico" style="--c:${t.color}">${t.icon}</span>
        <div class="k-main">
          <div class="k-title">${t.label}</div>
          ${k.note ? `<div class="k-note">${esc(k.note)}</div>` : ''}
        </div>
        <time>${fmtTime(k.t)}</time>
      </li>`;
    }).join('');
  }

  /* ---------- sounds (synthesized, no audio files) ---------- */
  let actx = null;
  function audio() {
    if (!actx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      actx = new AC();
    }
    if (actx.state === 'suspended') actx.resume();
    return actx;
  }
  function tone(ctx, { f, f2 = f, t = 0, d = 0.15, type = 'sine', v = 0.2 }) {
    const o = ctx.createOscillator(), g = ctx.createGain(), s = ctx.currentTime + t;
    o.type = type;
    o.frequency.setValueAtTime(f, s);
    o.frequency.exponentialRampToValueAtTime(f2, s + d);
    g.gain.setValueAtTime(0.0001, s);
    g.gain.exponentialRampToValueAtTime(v, s + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, s + d);
    o.connect(g).connect(ctx.destination);
    o.start(s);
    o.stop(s + d + 0.02);
  }
  const SOUNDS = {
    lightkick: [{ f: 520, f2: 880, d: 0.14 }],
    strongkick: [{ f: 170, f2: 90, d: 0.2, type: 'triangle', v: 0.35 }, { f: 660, f2: 990, t: 0.05, d: 0.16 }],
    jab: [{ f: 900, f2: 600, d: 0.07, type: 'triangle' }, { f: 1200, f2: 800, t: 0.06, d: 0.07, type: 'triangle' }],
    roll: [{ f: 400, f2: 720, d: 0.25 }, { f: 720, f2: 480, t: 0.2, d: 0.22 }],
    flutter: [0, 1, 2, 3].map(i => ({ f: 1000 + i * 120, f2: 1100 + i * 120, t: i * 0.05, d: 0.06, v: 0.12 })),
    hiccup: [0, 1, 2].map(i => ({ f: 700, f2: 1000, t: i * 0.14, d: 0.08, v: 0.18 })),
    chime: [523, 659, 784, 1047].map((f, i) => ({ f, t: i * 0.12, d: 0.4, v: 0.16 })),
  };
  function playSound(name) {
    if (!state.settings.sound) return;
    const ctx = audio();
    if (ctx) (SOUNDS[name] || SOUNDS.lightkick).forEach(n => tone(ctx, n));
  }

  /* ---------- effects ---------- */
  function kickFx() {
    const btn = $('#kickBtn'), wrap = $('#kickWrap');
    btn.classList.remove('boop', ...TYPES.map(t => 'r-' + t.id)); void btn.offsetWidth; btn.classList.add('boop', 'r-' + state.ui.type);
    playSound(state.ui.type);
    if (state.settings.vibrate && navigator.vibrate) navigator.vibrate(state.ui.type === 'strongkick' ? [35, 40, 35] : 25);
    if (reduceMotion.matches) return;
    const ripple = document.createElement('span');
    ripple.className = 'ripple';
    wrap.appendChild(ripple);
    setTimeout(() => ripple.remove(), 1000);
    const icons = [TYPE[state.ui.type].icon, '💛', '👣', '✨', '💚', '👣', '🩵'];
    const n = state.ui.type === 'strongkick' ? 9 : 6;
    for (let i = 0; i < n; i++) {
      const p = document.createElement('span');
      p.className = 'particle';
      p.textContent = icons[i % icons.length];
      p.style.setProperty('--x', (Math.random() * 260 - 130) + 'px');
      p.style.setProperty('--y', -(110 + Math.random() * 130) + 'px');
      p.style.setProperty('--r', (Math.random() * 90 - 45) + 'deg');
      p.style.setProperty('--s', (0.8 + Math.random() * 0.7).toFixed(2));
      p.style.animationDelay = i * 35 + 'ms';
      wrap.appendChild(p);
      setTimeout(() => p.remove(), 1700);
    }
  }

  function confetti() {
    if (reduceMotion.matches) return;
    const c = $('#confetti'), ctx = c.getContext('2d');
    const dpr = window.devicePixelRatio || 1, W = innerWidth, H = innerHeight;
    c.width = W * dpr; c.height = H * dpr; ctx.scale(dpr, dpr);
    const colors = ['#FFC83D', '#1FA8A0', '#FF7A85', '#8B7CF6', '#4FC3F7'];
    const parts = Array.from({ length: 150 }, () => ({
      x: W / 2, y: H * 0.42, vx: (Math.random() - 0.5) * 14, vy: -4 - Math.random() * 13,
      s: 5 + Math.random() * 6, c: colors[(Math.random() * colors.length) | 0],
      r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, shape: (Math.random() * 3) | 0,
    }));
    const start = performance.now(), life = 2800;
    c.classList.add('on');
    (function frame(now) {
      const t = now - start;
      ctx.clearRect(0, 0, W, H);
      ctx.globalAlpha = Math.max(0, 1 - t / life);
      for (const p of parts) {
        p.vy += 0.32; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
        if (p.shape === 0) ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
        else if (p.shape === 1) { ctx.beginPath(); ctx.arc(0, 0, p.s / 2, 0, 7); ctx.fill(); }
        else {
          const s = p.s * 1.3;
          ctx.beginPath(); ctx.moveTo(0, s * 0.35);
          ctx.bezierCurveTo(-s * 0.7, -s * 0.15, -s * 0.25, -s * 0.7, 0, -s * 0.25);
          ctx.bezierCurveTo(s * 0.25, -s * 0.7, s * 0.7, -s * 0.15, 0, s * 0.35);
          ctx.fill();
        }
        ctx.restore();
      }
      if (t < life) requestAnimationFrame(frame);
      else { ctx.clearRect(0, 0, W, H); c.classList.remove('on'); }
    })(start);
  }

  /* ---------- actions ---------- */
  function logKick(type) {
    const now = Date.now();
    if (now - lastTap < 250) return;
    lastTap = now;
    if (type) state.ui.type = type;
    const s = activeSession();
    const k = { id: uid(), t: now, type: state.ui.type, note: '' };
    if (s) k.sessionId = s.id;
    state.kicks.push(k);
    lastAddedId = k.id;
    save();
    kickFx();
    renderHome(false);
    if (s && sessionCount(s) >= s.goal) { finishSession(); return; }
    const t = TYPE[k.type];
    toast(`${t.icon} ${t.label} · ${fmtTime(k.t)}`, [
      { label: 'Note', fn: () => openEditor(k.id) },
      { label: 'Undo', fn: () => { state.kicks = state.kicks.filter(x => x.id !== k.id); save(); renderHome(false); } },
    ]);
  }

  function startSession() {
    if (activeSession()) return;
    state.sessions.push({ id: uid(), start: Date.now(), end: null, goal: state.settings.goal, count: 0 });
    save();
    renderHome(false);
    toast(`⏱️ Session started — tap baby for each movement`);
  }

  function finishSession() {
    const s = activeSession();
    if (!s) return;
    s.end = Date.now();
    s.count = sessionCount(s);
    if (!s.count) {
      state.sessions = state.sessions.filter(x => x !== s);
      save(); renderHome(false);
      toast('Session cancelled');
      return;
    }
    save();
    renderHome(false);
    if (s.count >= s.goal) {
      confetti();
      setTimeout(() => playSound('chime'), 250);
      if (state.settings.vibrate && navigator.vibrate) navigator.vibrate([60, 60, 60, 60, 120]);
      toast(`🎉 ${s.count} movements in ${fmtDur(s.end - s.start)}!`);
    } else {
      toast(`Session saved: ${s.count}/${s.goal} in ${fmtDur(s.end - s.start)}`);
    }
  }

  /* ---------- editor sheet ---------- */
  let editing = null, fType = 'lightkick';
  function openEditor(id, forDay) {
    const k = id ? state.kicks.find(x => x.id === id) : null;
    if (id && !k) return;
    editing = k ? k.id : null;
    $('#sheetTitle').textContent = k ? 'Edit movement' : 'Add movement';
    let t = k ? k.t : Date.now();
    if (!k && forDay && forDay !== todayKey()) { const d = parseDay(forDay); d.setHours(12, 0, 0, 0); t = d.getTime(); }
    $('#fTime').value = toLocalInput(t);
    $('#fTime').max = toLocalInput(Date.now());
    fType = k ? k.type : state.ui.type;
    setChips($('#fType'), fType);
    $('#fNote').value = k ? k.note : '';
    $('#fDelete').hidden = !k;
    $('#sheet').classList.add('open');
    $('#sheet').setAttribute('aria-hidden', 'false');
  }
  function closeSheet() {
    $('#sheet').classList.remove('open');
    $('#sheet').setAttribute('aria-hidden', 'true');
    editing = null;
  }

  /* ---------- theme ---------- */
  function applyTheme() {
    const t = state.settings.theme === 'auto' ? (darkMq.matches ? 'dark' : 'light') : state.settings.theme;
    document.documentElement.dataset.theme = t;
    $('meta[name="theme-color"]').content = t === 'dark' ? '#0E1D21' : '#FFF8E7';
    $('#themeBtn').textContent = t === 'dark' ? '☀️' : '🌙';
  }

  /* ---------- render: home ---------- */
  function renderWeek() {
    const el = $('#weekCard');
    const p = pregnancyAt(Date.now());
    if (!p) {
      el.innerHTML = `<div class="week-empty"><span class="big-emoji">🤰</span>
        <div><b>Track your pregnancy week</b><p>Add the first day of your last period (LMP).</p></div>
        <button class="btn small" type="button" data-go="settings">Set LMP</button></div>`;
      return;
    }
    const size = babySize(p.week);
    const tri = p.week < 14 ? 1 : p.week < 28 ? 2 : 3;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const left = Math.round((p.due - today) / DAY);
    el.innerHTML = `
      <div class="week-row">
        ${size ? `<div class="fruit" title="${size[2]}">${size[1]}</div>` : ''}
        <div class="week-info">
          <div class="week-top">
            <div class="week-num">Week <b>${p.week}</b> + ${p.day}d</div>
            <span class="muted">${ordinal(tri)} trimester</span>
          </div>
          <div class="progress"><span style="--p:${Math.min(100, (p.days / 280) * 100).toFixed(1)}%"></span></div>
          <div class="week-foot">
            <span>${size ? `Size of a <b>${size[2]}</b>` : 'Growing every day ✨'}</span>
            <span class="muted">${left > 0 ? `${left} days to go` : left === 0 ? 'Due today! 🎀' : `${-left} days past due`}</span>
          </div>
        </div>
      </div>`;
  }

  function renderSession() {
    const el = $('#sessionCard');
    const s = activeSession();
    if (!s) {
      if (el.dataset.mode !== 'idle') {
        el.dataset.mode = 'idle';
        el.classList.remove('active');
        el.innerHTML = `<div class="sess-idle"><div><h2 id="sessTitle"></h2><p class="muted" id="sessDesc"></p></div>
          <button class="btn small" type="button" data-act="start">▶ Start</button></div>`;
      }
      const goal = state.settings.goal;
      const last = state.sessions.filter(x => x.end).at(-1);
      $('#sessTitle').textContent = `⏱️ Count to ${goal}`;
      $('#sessDesc').textContent = `Time how long it takes to feel ${goal} movements.` +
        (last ? ` Last: ${last.count}/${last.goal} in ${fmtDur(last.end - last.start)}.` : '');
      return;
    }
    if (el.dataset.mode !== 'active') {
      el.dataset.mode = 'active';
      el.classList.add('active');
      el.innerHTML = `<div class="sess-active">
          <div class="ring-wrap">
            <svg class="ring" viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" class="ring-bg"/>
              <circle id="ringFg" cx="60" cy="60" r="52" class="ring-fg" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/></svg>
            <div class="ring-txt"><b id="sessN">0</b><span id="sessGoal"></span></div>
          </div>
          <div class="sess-info"><div class="muted">Counting movements…</div>
            <div class="timer" id="sessTimer">0:00</div>
            <button class="btn ghost small" type="button" data-act="stop">Finish</button></div>
        </div>
        <p class="warn" id="sessWarn" hidden></p>`;
      void el.offsetWidth;
    }
    const n = sessionCount(s);
    $('#sessN').textContent = n;
    $('#sessGoal').textContent = `of ${s.goal}`;
    $('#ringFg').setAttribute('stroke-dashoffset', (100 * (1 - Math.min(1, n / s.goal))).toFixed(2));
    tickTimer();
  }

  function tickTimer() {
    const s = activeSession(), el = $('#sessTimer');
    if (!s || !el) return;
    const ms = Date.now() - s.start;
    el.textContent = fmtClock(ms);
    const w = $('#sessWarn');
    const over = ms > 2 * 3600e3 && sessionCount(s) < s.goal;
    w.hidden = !over;
    if (over) w.textContent = `⚠️ It's been over 2 hours. If you've felt fewer than ${s.goal} movements, please contact your midwife or doctor now.`;
  }

  let shownCount = null;
  function renderHome(stagger) {
    renderWeek();
    const list = kicksOn(todayKey());
    const c = $('#todayCount');
    if (shownCount !== null && shownCount !== list.length) { c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); }
    c.textContent = shownCount = list.length;
    setChips($('#typeChips'), state.ui.type);
    $('#kickBtn').setAttribute('aria-label', `Log another ${TYPE[state.ui.type].label}`);
    const ul = $('#todayList');
    ul.classList.toggle('stagger', !!stagger);
    ul.innerHTML = kickListHTML(list.slice().reverse(), 'No movements yet today — tap baby when you feel one 💛');
    renderSession();
  }

  /* ---------- render: stats ---------- */
  function smoothPath(pts, maxY) {
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, Math.min(maxY, p1[1] + (p2[1] - p0[1]) / 6)];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, Math.min(maxY, p2[1] - (p3[1] - p1[1]) / 6)];
      d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
    }
    return d;
  }
  const niceMax = v => [2, 4, 6, 8, 10, 12, 16, 20, 30, 40, 50, 60, 80, 100].find(s => s >= v) || Math.ceil(v / 50) * 50;

  function hourChartSVG(key, byDay) {
    const W = 340, H = 150, pl = 24, pr = 6, pt = 10, pb = 22, cw = (W - pl - pr) / 24, ch = H - pt - pb;
    const byType = Object.fromEntries(TYPES.map(t => [t.id, Array(24).fill(0)]));
    const totals = Array(24).fill(0), avg = Array(24).fill(0);
    for (const k of byDay.get(key) || []) { const h = new Date(k.t).getHours(); byType[k.type][h]++; totals[h]++; }
    let nd = 0;
    for (let i = 1; i <= 7; i++) {
      const ks = byDay.get(addDays(key, -i));
      if (ks && ks.length) { nd++; ks.forEach(k => avg[new Date(k.t).getHours()]++); }
    }
    if (nd) for (let h = 0; h < 24; h++) avg[h] /= nd;
    const max = niceMax(Math.max(2, ...totals, ...avg));
    const y = v => pt + ch - (v / max) * ch;
    let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Movements by hour">`;
    s += `<rect class="night" x="${pl}" y="${pt}" width="${cw * 6}" height="${ch}" rx="6"/><rect class="night" x="${pl + cw * 21}" y="${pt}" width="${cw * 3}" height="${ch}" rx="6"/>`;
    for (const g of [0, max / 2, max]) {
      s += `<line x1="${pl}" x2="${W - pr}" y1="${y(g)}" y2="${y(g)}" class="grid"/><text x="${pl - 6}" y="${y(g) + 3.5}" text-anchor="end" class="axis">${Number.isInteger(g) ? g : g.toFixed(1)}</text>`;
    }
    for (let h = 0; h < 24; h++) {
      if (!totals[h]) continue;
      const x = pl + h * cw + 1.5, w = cw - 3;
      let base = pt + ch;
      s += `<g class="bar" style="--d:${h * 25}ms">`;
      for (const t of TYPES) {
        const bh = (byType[t.id][h] / max) * ch;
        if (!bh) continue;
        base -= bh;
        s += `<rect x="${x}" y="${base}" width="${w}" height="${bh}" rx="3" fill="${t.color}"/>`;
      }
      s += `<title>${hourLabel(h)}: ${totals[h]}</title></g>`;
    }
    if (nd) s += `<path d="${smoothPath(avg.map((v, h) => [pl + h * cw + cw / 2, y(v)]), pt + ch)}" class="avg-line" pathLength="1"/>`;
    for (const h of [0, 6, 12, 18]) s += `<text x="${pl + h * cw}" y="${H - 5}" class="axis">${hourShort(h)}</text>`;
    s += `<text x="${W - pr}" y="${H - 5}" text-anchor="end" class="axis">12a</text>`;
    return s + '</svg>';
  }

  function timelineSVG(kicks) {
    const W = 340, H = 56, pl = 10, pr = 10, cy = 22, w = W - pl - pr;
    let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Movement timeline">`;
    s += `<rect class="tl-track" x="${pl}" y="${cy - 4}" width="${w}" height="8" rx="4"/>`;
    for (const h of [0, 6, 12, 18, 24]) s += `<text x="${pl + (h / 24) * w}" y="${H - 4}" text-anchor="middle" class="axis">${hourShort(h % 24)}</text>`;
    kicks.forEach((k, i) => {
      const d = new Date(k.t), t = TYPE[k.type];
      const x = pl + ((d.getHours() * 60 + d.getMinutes()) / 1440) * w;
      s += `<circle cx="${x.toFixed(1)}" cy="${cy}" r="${k.type === 'strongkick' ? 8 : 5}" fill="${t.color}" fill-opacity=".85" class="dot" style="--d:${i * 25}ms"><title>${t.label} · ${fmtTime(k.t)}</title></circle>`;
    });
    return s + '</svg>';
  }

  function dailySVG(key, byDay) {
    const W = 340, H = 120, pl = 4, pr = 4, pt = 16, pb = 20, n = 14, cw = (W - pl - pr) / n, ch = H - pt - pb;
    const today = todayKey();
    const plus7 = addDays(key, 7);
    const end = plus7 > today ? today : plus7;
    const days = [];
    for (let i = n - 1; i >= 0; i--) { const k = addDays(end, -i); days.push([k, (byDay.get(k) || []).length]); }
    const max = Math.max(1, ...days.map(d => d[1]));
    let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Daily totals">`;
    s += `<line x1="${pl}" x2="${W - pr}" y1="${pt + ch}" y2="${pt + ch}" class="grid"/>`;
    days.forEach(([k, v], i) => {
      const x = pl + i * cw + 3, w = cw - 6, h = v ? Math.max(4, (v / max) * ch) : 0, sel = k === key;
      s += `<g class="d-col" data-day="${k}"><rect x="${pl + i * cw}" y="0" width="${cw}" height="${H}" fill="transparent"/>`;
      if (v) s += `<g class="bar" style="--d:${i * 30}ms"><rect x="${x}" y="${pt + ch - h}" width="${w}" height="${h}" rx="5" class="d-bar${sel ? ' sel' : ''}"/></g><text x="${x + w / 2}" y="${pt + ch - h - 4}" text-anchor="middle" class="val">${v}</text>`;
      s += `<text x="${x + w / 2}" y="${H - 5}" text-anchor="middle" class="axis${sel ? ' axis-sel' : ''}">${parseDay(k).getDate()}</text></g>`;
    });
    return s + '</svg>';
  }

  function insight() {
    const since = Date.now() - 7 * DAY, hours = Array(24).fill(0);
    let n = 0;
    for (const k of state.kicks) if (k.t >= since) { hours[new Date(k.t).getHours()]++; n++; }
    if (n < 5) return ['✨', "Log a few more movements to discover baby's daily rhythm."];
    let best = -1, bh = 0;
    for (let h = 0; h < 24; h++) { const v = hours[h] + hours[(h + 1) % 24]; if (v > best) { best = v; bh = h; } }
    const vibe = bh < 5 || bh >= 21 ? 'night owl 🦉' : bh < 12 ? 'early bird 🐣' : bh < 17 ? 'afternoon dancer 💃' : 'evening wiggler 🌇';
    return ['💡', `This week baby was most active between ${hourLabel(bh)} and ${hourLabel((bh + 2) % 24)} — a little ${vibe}`];
  }

  function renderStats() {
    const byDay = groupByDay();
    const ks = byDay.get(selDay) || [];
    const p = pregnancyAt(parseDay(selDay));
    $('#statsTitle').textContent = dayLabel(selDay);
    $('#statsSub').textContent = [fmtDate(parseDay(selDay), { month: 'long', day: 'numeric', year: 'numeric' }), p ? `Week ${p.week} + ${p.day}d` : ''].filter(Boolean).join(' · ');
    $('#statsNext').disabled = selDay >= todayKey();

    const strong = ks.filter(k => k.type === 'strongkick').length;
    const light = ks.filter(k => k.type === 'lightkick').length;
    $('#tiles').innerHTML = [[ks.length, 'Total'], [light, '🦶 Light kicks'], [strong, '💥 Strong kicks']]
      .map(([v, l], i) => `<div class="tile" style="--d:${i * 70}ms"><b>${v}</b><span>${l}</span></div>`).join('');

    const [ico, txt] = insight();
    $('#insight').innerHTML = `<span class="big-emoji">${ico}</span><span>${esc(txt)}</span>`;
    $('#hourChart').innerHTML = hourChartSVG(selDay, byDay);
    $('#timeline').innerHTML = ks.length ? timelineSVG(ks) : '<p class="empty">No movements logged on this day.</p>';
    const legend = TYPES.map(t => `<span><i style="background:${t.color};border-radius:50%"></i>${t.label}</span>`).join('');
    $('#hourLegend').innerHTML = legend + '<span><i style="background:var(--text);opacity:.55;height:3px;border-radius:2px"></i>7-day average</span>';
    $('#typeLegend').innerHTML = legend + '<span>· big dot = strong kick</span>';
    $('#dailyChart').innerHTML = dailySVG(selDay, byDay);

    const total = ks.length || 1;
    $('#typeBreak').innerHTML = TYPES.map((t, i) => {
      const n = ks.filter(k => k.type === t.id).length;
      return `<div class="tb-row"><span>${t.icon}</span><span>${t.label}</span><div class="tb-bar"><span style="--w:${(n / total) * 100}%;--c:${t.color};--d:${i * 70}ms"></span></div><b>${n}</b></div>`;
    }).join('');

    const done = state.sessions.filter(s => s.end).slice(-8).reverse();
    $('#sessList').innerHTML = done.length ? done.map((s, i) => {
      const ok = s.count >= s.goal;
      return `<li style="--d:${i * 50}ms"><span class="s-badge${ok ? ' ok' : ''}">${ok ? '✓' : '…'}</span>
        <div><b>${s.count}/${s.goal}</b> movements<div class="muted">${fmtDate(s.start)} · ${fmtTime(s.start)}</div></div>
        <span class="s-dur">${fmtDur(s.end - s.start)}</span></li>`;
    }).join('') : '<li class="empty">No sessions yet. Start one from the Count tab ⏱️</li>';
  }

  /* ---------- render: calendar ---------- */
  function renderCalendar(dir, animate) {
    const { y, m } = cal;
    const first = new Date(y, m, 1), startDow = first.getDay(), daysIn = new Date(y, m + 1, 0).getDate();
    const byDay = groupByDay(), today = todayKey(), now = new Date();
    $('#calTitle').textContent = first.toLocaleDateString([], { month: 'long', year: 'numeric' });
    $('#calNext').disabled = y > now.getFullYear() || (y === now.getFullYear() && m >= now.getMonth());
    let max = 1;
    for (let d = 1; d <= daysIn; d++) max = Math.max(max, (byDay.get(dayKey(new Date(y, m, d))) || []).length);
    const cells = Array(startDow).fill('<span class="cal-cell pad"></span>');
    const rowWeek = [];
    for (let d = 1; d <= daysIn; d++) {
      const date = new Date(y, m, d), k = dayKey(date), n = (byDay.get(k) || []).length, p = pregnancyAt(date);
      const i = n ? 0.2 + 0.8 * (n / max) : 0;
      const cls = ['cal-cell', k === today && 'today', k === selDay && 'sel', i > 0.55 && 'hot'].filter(Boolean).join(' ');
      const newWeek = p && p.day === 0;
      const row = Math.floor((startDow + d - 1) / 7);
      if (newWeek) rowWeek[row] = { w: p.week, start: true };
      else if (p && !rowWeek[row]) rowWeek[row] = { w: p.week };
      cells.push(`<button type="button" class="${cls}" data-day="${k}" style="--i:${i.toFixed(2)};--d:${(startDow + d) * 12}ms" ${k > today ? 'disabled' : ''} aria-label="${fmtDate(date, { month: 'long', day: 'numeric' })}: ${n} movements${newWeek ? `, start of week ${p.week}` : ''}">
        <span class="dn">${d}${newWeek ? '<i class="wk"></i>' : ''}</span><span class="cnt">${n || ''}</span></button>`);
    }
    let html = '';
    for (let r = 0; r * 7 < cells.length; r++) {
      const wk = rowWeek[r];
      html += `<span class="cal-wk${wk && wk.start ? ' start' : ''}">${wk ? `<b>W${wk.w}</b>` : ''}</span>` + cells.slice(r * 7, r * 7 + 7).join('');
    }
    const grid = $('#calGrid');
    grid.innerHTML = html;
    grid.classList.remove('slide-l', 'slide-r', 'anim');
    void grid.offsetWidth;
    if (dir) grid.classList.add(dir > 0 ? 'slide-l' : 'slide-r');
    if (animate || dir) grid.classList.add('anim');
    renderDayDetail();
  }

  function renderDayDetail() {
    const el = $('#dayDetail');
    const ks = kicksOn(selDay), p = pregnancyAt(parseDay(selDay));
    const strong = ks.filter(k => k.type === 'strongkick').length;
    const light = ks.filter(k => k.type === 'lightkick').length;
    el.innerHTML = `<div class="card-head"><div><h2>${dayLabel(selDay)}</h2>
        <div class="muted">${p ? `Week ${p.week} + ${p.day}d · ` : ''}${ks.length ? `${light} light · ${strong} strong kicks` : 'No movements logged'}</div></div>
        <div class="day-total"><b>${ks.length}</b><span>moves</span></div></div>
      ${ks.length ? timelineSVG(ks) : ''}
      <div class="row-btns"><button class="btn ghost small" type="button" data-act="chart">📈 View patterns</button>
        <button class="btn ghost small" type="button" data-act="add">+ Add movement</button></div>
      <ul class="kick-list stagger">${kickListHTML(ks.slice().reverse(), 'Nothing here yet 🌙')}</ul>`;
    el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  }

  /* ---------- render: settings ---------- */
  function renderSettings() {
    const st = state.settings, p = pregnancyAt(Date.now());
    $('#lmpInput').value = st.lmp;
    $('#lmpInput').max = todayKey();
    $('#goalInput').value = st.goal;
    $('#vibrateToggle').checked = st.vibrate;
    $('#soundToggle').checked = st.sound;
    setSeg($('#themeSeg'), st.theme);
    $('#lmpInfo').textContent = p
      ? `Week ${p.week} + ${p.day}d · Due ${fmtDate(p.due, { month: 'long', day: 'numeric', year: 'numeric' })}`
      : 'Used to calculate your pregnancy week & due date';
  }

  /* ---------- navigation ---------- */
  function renderView(stagger) {
    if (view === 'home') renderHome(stagger);
    else if (view === 'stats') renderStats();
    else if (view === 'cal') renderCalendar(0, stagger);
    else renderSettings();
    syncSegs();
  }

  function showView(name) {
    const from = VIEWS.indexOf(view), to = VIEWS.indexOf(name);
    if (to < 0) return;
    $('#views').style.setProperty('--dir', to >= from ? 1 : -1);
    view = name;
    if (name === 'cal') { const d = parseDay(selDay); cal.y = d.getFullYear(); cal.m = d.getMonth(); }
    $$('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + name));
    $$('.tabbar button').forEach(b => b.classList.toggle('on', b.dataset.view === name));
    $('.tabbar').style.setProperty('--tab', to);
    renderView(true);
    window.scrollTo({ top: 0, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
  }

  /* ---------- data import/export ---------- */
  function exportData() {
    const data = { app: 'little-kicks', version: 1, exportedAt: new Date().toISOString(), ...state };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `little-kicks-${todayKey()}.json` });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast('Backup downloaded 💾');
  }

  function importData(file) {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { toast('That file is too large'); return; }
    const r = new FileReader();
    r.onload = () => {
      try {
        const data = sanitize(JSON.parse(r.result));
        if (!confirm(`Replace current data with ${data.kicks.length} movements from this backup?`)) return;
        state = data; save(); applyTheme(); renderView(true);
        toast('Backup restored 💛');
      } catch (e) { toast("Couldn't read that backup file"); }
    };
    r.readAsText(file);
  }

  function sampleData() {
    const d = defaults();
    const now = Date.now();
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const lmp = new Date(today); lmp.setDate(lmp.getDate() - (27 * 7 + 4));
    d.settings = { ...state.settings, lmp: state.settings.lmp || dayKey(lmp) };
    d.ui.type = state.ui.type;
    const weights = [['lightkick', 34], ['strongkick', 20], ['jab', 14], ['roll', 16], ['flutter', 10], ['hiccup', 6]];
    const pickType = () => { let r = Math.random() * 100; for (const [t, w] of weights) if ((r -= w) < 0) return t; return 'lightkick'; };
    // relative activity per hour: quiet at night, bumps after meals, peak in the evening
    const profile = [3, 2, 1, 1, 1, 1, 1, 2, 4, 5, 3, 2, 3, 5, 4, 3, 3, 4, 5, 6, 8, 9, 8, 5];
    const weightSum = profile.reduce((a, b) => a + b, 0);
    const notes = ['After breakfast', 'Lying on my left side', 'After a cold drink', 'During a meeting', 'Music on the belly 🎶', 'Relaxing in bed', 'Partner felt it too! 💛', 'After dinner'];
    for (let i = 34; i >= 0; i--) {
      const day = new Date(today); day.setDate(day.getDate() - i);
      const n = Math.round((10 + (34 - i) * 0.35) * (0.75 + Math.random() * 0.5));
      for (let j = 0; j < n; j++) {
        let r = Math.random() * weightSum, h = 0;
        while ((r -= profile[h]) > 0) h++;
        const t = new Date(day); t.setHours(h, Math.floor(Math.random() * 60), Math.floor(Math.random() * 60), 0);
        if (t.getTime() > now) continue;
        d.kicks.push({ id: uid(), t: t.getTime(), type: pickType(), note: Math.random() < 0.06 ? notes[Math.floor(Math.random() * notes.length)] : '' });
      }
    }
    for (let i = 30; i >= 1; i -= 2) {
      const start = new Date(today); start.setDate(start.getDate() - i); start.setHours(20, 30, 0, 0);
      const dur = (12 + Math.random() * 33) * 60000, id = uid();
      for (let j = 1; j <= 10; j++) d.kicks.push({ id: uid(), t: start.getTime() + (dur * j) / 10, type: pickType(), note: '', sessionId: id });
      d.sessions.push({ id, start: start.getTime(), end: start.getTime() + dur, goal: 10, count: 10 });
    }
    d.kicks.sort((a, b) => a.t - b.t);
    return d;
  }

  /* ---------- events ---------- */
  function bind() {
    $('#kickBtn').addEventListener('click', () => logKick());

    $('#typeChips').addEventListener('click', e => {
      const b = e.target.closest('.tbtn'); if (!b) return;
      const r = b.getBoundingClientRect(), rip = document.createElement('span');
      rip.className = 'tap-ripple';
      rip.style.left = (e.clientX ? e.clientX - r.left : r.width / 2) + 'px';
      rip.style.top = (e.clientY ? e.clientY - r.top : r.height / 2) + 'px';
      b.appendChild(rip);
      setTimeout(() => rip.remove(), 650);
      b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit');
      logKick(b.dataset.v);
    });
    $('#sessionCard').addEventListener('click', e => {
      const a = e.target.closest('[data-act]'); if (!a) return;
      if (a.dataset.act === 'start') startSession(); else finishSession();
    });
    $('#todayList').addEventListener('click', e => { const li = e.target.closest('[data-id]'); if (li) openEditor(li.dataset.id); });
    $('#addKick').addEventListener('click', () => openEditor(null));

    $('.tabbar').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b && b.dataset.view !== view) showView(b.dataset.view); });
    document.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) showView(g.dataset.go); });

    $('#statsPrev').addEventListener('click', () => { selDay = addDays(selDay, -1); renderStats(); });
    $('#statsNext').addEventListener('click', () => { if (selDay < todayKey()) { selDay = addDays(selDay, 1); renderStats(); } });
    $('#dailyChart').addEventListener('click', e => { const g = e.target.closest('[data-day]'); if (g) { selDay = g.dataset.day; renderStats(); } });

    $('#calPrev').addEventListener('click', () => { cal.m--; if (cal.m < 0) { cal.m = 11; cal.y--; } renderCalendar(-1); });
    $('#calNext').addEventListener('click', () => { cal.m++; if (cal.m > 11) { cal.m = 0; cal.y++; } renderCalendar(1); });
    $('#calGrid').addEventListener('click', e => {
      const b = e.target.closest('[data-day]'); if (!b || b.disabled) return;
      selDay = b.dataset.day;
      $$('.cal-cell.sel').forEach(c => c.classList.remove('sel'));
      b.classList.add('sel');
      renderDayDetail();
    });
    $('#dayDetail').addEventListener('click', e => {
      const li = e.target.closest('[data-id]'); if (li) { openEditor(li.dataset.id); return; }
      const a = e.target.closest('[data-act]'); if (!a) return;
      if (a.dataset.act === 'chart') showView('stats'); else openEditor(null, selDay);
    });

    $('#fType').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) { fType = b.dataset.v; setChips($('#fType'), fType); } });
    $$('#sheet [data-close]').forEach(b => b.addEventListener('click', closeSheet));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
    $('#kickForm').addEventListener('submit', e => {
      e.preventDefault();
      const t = new Date($('#fTime').value).getTime();
      if (!Number.isFinite(t)) return;
      if (t > Date.now() + 60000) { toast('That time is in the future 🙂'); return; }
      const note = $('#fNote').value.trim().slice(0, 500);
      if (editing) {
        const k = state.kicks.find(x => x.id === editing);
        if (k) Object.assign(k, { t, type: fType, note });
      } else {
        const k = { id: uid(), t, type: fType, note };
        state.kicks.push(k);
        lastAddedId = k.id;
      }
      state.kicks.sort((a, b) => a.t - b.t);
      save(); closeSheet(); renderView(false);
      toast('Saved 💛');
    });
    $('#fDelete').addEventListener('click', () => {
      const i = state.kicks.findIndex(x => x.id === editing);
      if (i < 0) return;
      const [k] = state.kicks.splice(i, 1);
      save(); closeSheet(); renderView(false);
      toast('Movement deleted', [{ label: 'Undo', fn: () => { state.kicks.push(k); state.kicks.sort((a, b) => a.t - b.t); save(); renderView(false); } }]);
    });

    $('#toast').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const a = toastActions[+b.dataset.i];
      hideToast();
      if (a) a.fn();
    });

    $('#themeBtn').addEventListener('click', () => {
      state.settings.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      save(); applyTheme();
      if (view === 'settings') renderSettings();
    });
    darkMq.addEventListener('change', applyTheme);

    $('#lmpInput').addEventListener('change', e => {
      const v = e.target.value;
      if (v && v > todayKey()) { toast('LMP cannot be in the future'); renderSettings(); return; }
      state.settings.lmp = /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
      save(); renderSettings();
      if (state.settings.lmp) toast('Pregnancy week updated 🤰');
    });
    $('#goalInput').addEventListener('change', e => { state.settings.goal = clampGoal(e.target.value); save(); renderSettings(); });
    $('#themeSeg').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      state.settings.theme = b.dataset.v; save(); applyTheme(); setSeg($('#themeSeg'), b.dataset.v);
    });
    $('#vibrateToggle').addEventListener('change', e => {
      state.settings.vibrate = e.target.checked; save();
      if (e.target.checked && navigator.vibrate) navigator.vibrate(30);
    });
    $('#soundToggle').addEventListener('change', e => {
      state.settings.sound = e.target.checked; save();
      if (e.target.checked) playSound('lightkick');
    });
    $('#exportBtn').addEventListener('click', exportData);
    $('#importBtn').addEventListener('click', () => $('#importFile').click());
    $('#importFile').addEventListener('change', e => { importData(e.target.files[0]); e.target.value = ''; });
    $('#clearBtn').addEventListener('click', () => {
      if (!confirm('Erase all movements, sessions and settings? This cannot be undone.')) return;
      state = defaults(); save(); applyTheme(); renderView(true);
      toast('All data erased');
    });
    $('#sampleBtn').addEventListener('click', () => {
      if (!confirm('Replace your current data with sample data for exploring the app?')) return;
      state = sampleData(); save(); renderView(true);
      toast(`✨ Loaded ${state.kicks.length} sample movements`);
    });

    let installEvt = null;
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; $('#installBtn').hidden = false; });
    $('#installBtn').addEventListener('click', async () => {
      if (!installEvt) return;
      installEvt.prompt();
      await installEvt.userChoice;
      installEvt = null;
      $('#installBtn').hidden = true;
    });
    window.addEventListener('appinstalled', () => { $('#installCard').hidden = true; toast('Little Kicks installed 🎀'); });

    document.addEventListener('visibilitychange', () => { if (!document.hidden) renderView(false); });
    window.addEventListener('resize', syncSegs);
    setInterval(() => { if (view === 'home') tickTimer(); }, 1000);
  }

  /* ---------- init ---------- */
  $('#typeChips').innerHTML = typePadHTML();
  $('#fType').innerHTML = chipsHTML();
  applyTheme();
  bind();
  showView('home');
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const os = isIOS ? 'ios' : /Android/i.test(navigator.userAgent) ? 'android' : '';
  $$('.install-os').forEach(el => el.classList.toggle('hl', el.dataset.os === os));
  if (isIOS) $('.install-os[data-os="ios"]').after($('.install-os[data-os="android"]'));
  if (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone) $('#installCard').hidden = true;

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
