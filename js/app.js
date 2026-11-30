/* =========================================================
   元素宇宙 Elementa — 应用逻辑
   纯前端：登录 / 周期表 / 搜索筛选 / 元素详情
   ========================================================= */
(function () {
  'use strict';

  const DATA = window.ELEMENT_DATA;
  if (!DATA || !Array.isArray(DATA.elements)) {
    document.body.innerHTML = '<p style="padding:40px;color:#fff">数据加载失败，请检查 js/data.js。</p>';
    return;
  }

  const ELEMENTS = DATA.elements;
  const META = DATA.meta;
  const BY_Z = new Map(ELEMENTS.map((el) => [el.z, el]));
  const BY_SYMBOL = new Map(ELEMENTS.map((el) => [el.symbol, el]));
  const TOTAL = ELEMENTS.length;

  const CATEGORY_COLORS = {
    alkali: '#ff7a7a',
    alkaline: '#ffb45e',
    transition: '#ffd45e',
    post: '#5eead4',
    metalloid: '#60a5fa',
    nonmetal: '#b197fc',
    halogen: '#f472b6',
    noble: '#67d8ff',
    lanthanide: '#a3e635',
    actinide: '#fb923c',
    unknown: '#94a3b8',
  };

  const CATEGORY_LABELS = Object.fromEntries(META.categories.map((c) => [c.key, c.label]));
  const CATEGORY_COUNTS = Object.fromEntries(META.categories.map((c) => [c.key, c.count]));

  const STATE_COLORS = {
    gas: '#67d8ff',
    liquid: '#fbbf24',
    solid: '#a3e635',
    expected: '#94a3b8',
  };

  const STORAGE = {
    users: 'elementa_local_users_v1',
    session: 'elementa_session_v1',
    sessionSession: 'elementa_session_tab_v1',
    favorites: 'elementa_favorites_v1_',
    colorMode: 'elementa_color_mode_v1',
  };

  const DEMO = { username: 'demo', password: 'Chem2026', name: 'Demo 探索者' };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const state = {
    query: '',
    category: null,
    favoritesOnly: false,
    colorMode: localStorage.getItem(STORAGE.colorMode) || 'category',
    currentZ: null,
    user: null,
    favorites: new Set(),
    lastFocused: null,
    appReady: false,
    authMode: 'login',
    toastTimer: null,
  };

  const ui = {
    authView: $('#authView'),
    appView: $('#appView'),
    miniTable: $('#miniTable'),
    loginForm: $('#loginForm'),
    registerForm: $('#registerForm'),
    authTitle: $('#authTitle'),
    authSubtitle: $('#authSubtitle'),
    loginError: $('#loginError'),
    registerError: $('#registerError'),
    switchLabel: $('#switchLabel'),
    switchMode: $('#switchMode'),
    loginUser: $('#loginUser'),
    loginPass: $('#loginPass'),
    regName: $('#regName'),
    regUser: $('#regUser'),
    regPass: $('#regPass'),
    regPass2: $('#regPass2'),
    rememberMe: $('#rememberMe'),
    userName: $('#userName'),
    userAvatar: $('#userAvatar'),
    table: $('#periodicTable'),
    search: $('#searchInput'),
    searchClear: $('#searchClear'),
    resultCount: $('#resultCount'),
    activeFilter: $('#activeFilter'),
    clearFilters: $('#clearFilters'),
    categoryChips: $('#categoryChips'),
    colorModes: $('#colorModes'),
    favoritesButton: $('#favoritesButton'),
    legend: $('#legend'),
    legendHint: $('#legendHint'),
    modal: $('#detailModal'),
    detailHero: $('#detailHero'),
    detailZ: $('#detailZ'),
    detailSymbol: $('#detailSymbol'),
    detailTitle: $('#detailTitle'),
    detailEn: $('#detailEn'),
    detailPhase: $('#detailPhase'),
    detailMass: $('#detailMass'),
    detailCategory: $('#detailCategory'),
    detailWatermark: $('#detailWatermark'),
    detailSummary: $('#detailSummary'),
    detailFact: $('#detailFact'),
    quickFacts: $('#quickFacts'),
    miniStats: $('#miniStats'),
    overviewStrip: $('#overviewStrip'),
    atomStage: $('#atomStage'),
    shellFormula: $('#shellFormula'),
    configText: $('#configText'),
    physicalGrid: $('#physicalGrid'),
    physicalBullets: $('#physicalBullets'),
    oxidationChips: $('#oxidationChips'),
    oxidationNote: $('#oxidationNote'),
    chemicalBullets: $('#chemicalBullets'),
    chemistryMeta: $('#chemistryMeta'),
    compoundGrid: $('#compoundGrid'),
    compoundCount: $('#compoundCount'),
    compoundIntro: $('#compoundIntro'),
    useList: $('#useList'),
    safetyText: $('#safetyText'),
    safetyMeta: $('#safetyMeta'),
    favoriteButton: $('#favoriteButton'),
    closeModal: $('#closeModal'),
    detailScroll: $('#detailScroll'),
    prevElement: $('#prevElement'),
    nextElement: $('#nextElement'),
    detailIndex: $('#detailIndex'),
    toast: $('#toast'),
  };

  /* =========================================================
     小工具
     ========================================================= */

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtNumber(value, digits = 1) {
    if (value === null || value === undefined || value === '' || Number.isNaN(Number(value))) return '—';
    const n = Number(value);
    if (Math.abs(n) >= 1000) return n.toLocaleString('zh-CN', { maximumFractionDigits: 0 });
    if (Math.abs(n) >= 100) return n.toFixed(digits).replace(/\.0$/, '');
    return n.toFixed(digits).replace(/0+$/, '').replace(/\.$/, '');
  }

  function fmtDensity(el) {
    if (el.density === null || el.density === undefined) return '—';
    if (el.densityUnit === 'g/L') return `${Number(el.density).toPrecision(3)} g/L`;
    return `${fmtNumber(el.density, 2)} g/cm³`;
  }

  function categoryColor(el) {
    return CATEGORY_COLORS[el.category] || CATEGORY_COLORS.unknown;
  }

  function stateKey(el) {
    if (el.phaseShort === '气') return 'gas';
    if (el.phaseShort === '液') return 'liquid';
    if (el.phaseShort === '固') return 'solid';
    return 'expected';
  }

  function stateColor(el) {
    return STATE_COLORS[stateKey(el)];
  }

  function hexToRgb(hex) {
    const h = hex.replace('#', '');
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
    };
  }

  function mixColor(a, b, t) {
    const ca = hexToRgb(a);
    const cb = hexToRgb(b);
    const r = Math.round(ca.r + (cb.r - ca.r) * t);
    const g = Math.round(ca.g + (cb.g - ca.g) * t);
    const b2 = Math.round(ca.b + (cb.b - ca.b) * t);
    return `rgb(${r}, ${g}, ${b2})`;
  }

  const ENEG_STOPS = [
    [0.7, '#1e3a8a'],
    [1.2, '#2563eb'],
    [1.8, '#22d3ee'],
    [2.4, '#fbbf24'],
    [3.2, '#fb7185'],
    [3.98, '#f0abfc'],
  ];

  function enegColor(value) {
    if (value === null || value === undefined) return '#475569';
    const v = Math.max(0.7, Math.min(3.98, Number(value)));
    for (let i = 0; i < ENEG_STOPS.length - 1; i += 1) {
      const [x1, c1] = ENEG_STOPS[i];
      const [x2, c2] = ENEG_STOPS[i + 1];
      if (v >= x1 && v <= x2) return mixColor(c1, c2, (v - x1) / (x2 - x1));
    }
    return ENEG_STOPS[ENEG_STOPS.length - 1][1];
  }

  function safeParse(value, fallback) {
    try {
      return JSON.parse(value);
    } catch (error) {
      return fallback;
    }
  }

  function readUsers() {
    return safeParse(localStorage.getItem(STORAGE.users) || '{}', {}) || {};
  }

  function saveUsers(users) {
    localStorage.setItem(STORAGE.users, JSON.stringify(users));
  }

  function getStoredSession() {
    const raw = localStorage.getItem(STORAGE.session) || sessionStorage.getItem(STORAGE.sessionSession);
    if (!raw) return null;
    const session = safeParse(raw, null);
    if (!session || !session.username || !session.loginAt) return null;
    const maxAge = 1000 * 60 * 60 * 24 * 30;
    if (Date.now() - session.loginAt > maxAge) {
      localStorage.removeItem(STORAGE.session);
      sessionStorage.removeItem(STORAGE.sessionSession);
      return null;
    }
    return session;
  }

  function storeSession(session, remember) {
    const raw = JSON.stringify(session);
    localStorage.removeItem(STORAGE.session);
    sessionStorage.removeItem(STORAGE.sessionSession);
    if (remember) localStorage.setItem(STORAGE.session, raw);
    else sessionStorage.setItem(STORAGE.sessionSession, raw);
  }

  function clearSession() {
    localStorage.removeItem(STORAGE.session);
    sessionStorage.removeItem(STORAGE.sessionSession);
  }

  function simpleHash(text) {
    let h1 = 0xdeadbeef;
    let h2 = 0x41c6ce57;
    for (let i = 0; i < text.length; i += 1) {
      const ch = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(16, '0');
  }

  async function hashPassword(password, salt) {
    const text = `${salt}:${password}`;
    if (window.crypto && window.crypto.subtle) {
      const bytes = new TextEncoder().encode(text);
      const digest = await window.crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    return simpleHash(text);
  }

  function randomSalt() {
    if (window.crypto && window.crypto.getRandomValues) {
      return Array.from(window.crypto.getRandomValues(new Uint8Array(12)))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  function toast(message) {
    ui.toast.textContent = message;
    ui.toast.classList.add('show');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 2600);
  }

  function favoriteKey(username) {
    return `${STORAGE.favorites}${username || 'guest'}`;
  }

  function loadFavorites(username) {
    const raw = safeParse(localStorage.getItem(favoriteKey(username)) || '[]', []);
    state.favorites = new Set(
      (Array.isArray(raw) ? raw : []).map(Number).filter((z) => BY_Z.has(z)),
    );
  }

  function saveFavorites() {
    if (!state.user) return;
    localStorage.setItem(favoriteKey(state.user.username), JSON.stringify(Array.from(state.favorites)));
  }

  function isRadioactive(el) {
    return el.z >= 84 || el.z === 43 || el.z === 61;
  }

  /* =========================================================
     登录 / 本地账号
     ========================================================= */

  function initMiniTable() {
    const cells = Array.from({ length: 18 * 9 }, () => null);
    ELEMENTS.forEach((el) => {
      let row;
      let col;
      if (el.fRow) {
        row = el.fRow - 2; // 9 -> 7, 10 -> 8
        col = el.fCol - 1;
      } else {
        row = el.period - 1;
        col = el.group - 1;
      }
      if (row >= 0 && row < 9 && col >= 0 && col < 18) {
        cells[row * 18 + col] = el;
      }
    });
    ui.miniTable.innerHTML = cells
      .map((el) => {
        if (!el) return '<span class="mini-cell is-gap"></span>';
        return `<span class="mini-cell" style="--cat:${categoryColor(el)}" title="${escapeHtml(el.name)} ${escapeHtml(el.symbol)}"></span>`;
      })
      .join('');
  }

  function setAuthMode(mode) {
    state.authMode = mode;
    const register = mode === 'register';
    ui.loginForm.hidden = register;
    ui.registerForm.hidden = !register;
    ui.authTitle.textContent = register ? '创建本地账号' : '欢迎回来';
    ui.authSubtitle.textContent = register ? '创建一个仅保存在本机的学习档案' : '登录后进入你的元素实验室';
    ui.switchLabel.textContent = register ? '已经有账号？' : '还没有账号？';
    ui.switchMode.textContent = register ? '返回登录' : '创建本地账号';
    ui.loginError.textContent = '';
    ui.registerError.textContent = '';
    const first = register ? ui.regName : ui.loginUser;
    setTimeout(() => first && first.focus(), 60);
  }

  function setFormBusy(form, busy, label) {
    const button = form.querySelector('button[type="submit"]');
    if (!button) return;
    if (busy) {
      button.dataset.label = button.innerHTML;
      button.disabled = true;
      button.innerHTML = `<span>${escapeHtml(label || '正在处理…')}</span>`;
    } else {
      button.disabled = false;
      if (button.dataset.label) button.innerHTML = button.dataset.label;
    }
  }

  function loginAs(username, password, name, remember) {
    state.user = { username, name: name || username };
    loadFavorites(username);
    storeSession({ username, name: state.user.name, loginAt: Date.now() }, Boolean(remember));
    showApp();
  }

  async function handleLogin(event) {
    event.preventDefault();
    ui.loginError.textContent = '';
    const username = ui.loginUser.value.trim();
    const password = ui.loginPass.value;
    if (!username) {
      ui.loginError.textContent = '请输入用户名。';
      ui.loginUser.focus();
      return;
    }
    if (!password) {
      ui.loginError.textContent = '请输入密码。';
      ui.loginPass.focus();
      return;
    }

    setFormBusy(ui.loginForm, true, '正在验证…');
    try {
      if (username === DEMO.username) {
        if (password !== DEMO.password) {
          ui.loginError.textContent = '演示账号密码不正确，请使用 Chem2026。';
          return;
        }
        loginAs(DEMO.username, DEMO.password, DEMO.name, ui.rememberMe.checked);
        toast('已进入元素实验室 · 欢迎回来');
        return;
      }

      const users = readUsers();
      const record = users[username.toLowerCase()];
      if (!record || !record.hash) {
        ui.loginError.textContent = '未找到这个本地账号，可先创建一个。';
        return;
      }
      const hash = await hashPassword(password, record.salt);
      if (hash !== record.hash) {
        ui.loginError.textContent = '密码不正确，请重试。';
        return;
      }
      loginAs(record.username, password, record.name, ui.rememberMe.checked);
      toast(`欢迎回来，${record.name}`);
    } finally {
      setFormBusy(ui.loginForm, false);
    }
  }

  async function handleRegister(event) {
    event.preventDefault();
    ui.registerError.textContent = '';
    const name = ui.regName.value.trim();
    const username = ui.regUser.value.trim();
    const password = ui.regPass.value;
    const password2 = ui.regPass2.value;

    if (name.length < 1) {
      ui.registerError.textContent = '请填写一个昵称。';
      return;
    }
    if (!/^[\p{L}\p{N}_-]{2,20}$/u.test(username)) {
      ui.registerError.textContent = '用户名需为 2–20 位中文、字母、数字、下划线或短横线。';
      return;
    }
    if (username.toLowerCase() === DEMO.username) {
      ui.registerError.textContent = '“demo”是系统演示账号，请换一个用户名。';
      return;
    }
    if (password.length < 6) {
      ui.registerError.textContent = '密码至少需要 6 位。';
      return;
    }
    if (password !== password2) {
      ui.registerError.textContent = '两次输入的密码不一致。';
      return;
    }

    const users = readUsers();
    if (users[username.toLowerCase()]) {
      ui.registerError.textContent = '这个用户名已被本机账号占用。';
      return;
    }

    setFormBusy(ui.registerForm, true, '正在创建…');
    try {
      const salt = randomSalt();
      const hash = await hashPassword(password, salt);
      users[username.toLowerCase()] = {
        username,
        name: name.slice(0, 18),
        salt,
        hash,
        createdAt: new Date().toISOString(),
      };
      saveUsers(users);
      loginAs(username, password, users[username.toLowerCase()].name, ui.rememberMe.checked);
      toast('本地账号已创建，欢迎加入元素宇宙');
    } finally {
      setFormBusy(ui.registerForm, false);
    }
  }

  function showAuth() {
    ui.authView.hidden = false;
    ui.appView.hidden = true;
    document.body.classList.remove('app-mode');
    setAuthMode('login');
    setTimeout(() => ui.loginUser.focus(), 80);
  }

  function showApp() {
    ui.authView.hidden = true;
    ui.appView.hidden = false;
    document.body.classList.add('app-mode');
    ui.userName.textContent = state.user ? state.user.name : '探索者';
    ui.userAvatar.textContent = (state.user ? state.user.name : '探索者').trim().charAt(0).toUpperCase() || 'E';
    if (!state.appReady) {
      initApp();
      state.appReady = true;
    } else {
      applyFilters();
      renderLegend();
      updateFavoritesUI();
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (location.hash.startsWith('#element/')) {
      const key = decodeURIComponent(location.hash.slice('#element/'.length));
      const target = BY_SYMBOL.get(key) || BY_Z.get(Number(key));
      if (target) setTimeout(() => openElement(target.z, false), 120);
    }
  }

  function logout() {
    clearSession();
    state.user = null;
    state.favorites = new Set();
    closeModal({ restoreHash: false, restoreFocus: false });
    showAuth();
    toast('已安全退出');
  }

  /* =========================================================
     周期表渲染
     ========================================================= */

  function buildTable() {
    const frag = document.createDocumentFragment();

    for (let group = 1; group <= 18; group += 1) {
      const label = document.createElement('span');
      label.className = 'group-label';
      label.style.gridRow = '1';
      label.style.gridColumn = String(group);
      label.textContent = String(group);
      frag.appendChild(label);
    }

    // 主表第 3 族留出镧系/锕系入口
    [
      { period: 6, row: 7, n: '57–71', label: '镧系' },
      { period: 7, row: 8, n: '89–103', label: '锕系' },
    ].forEach((item) => {
      const slot = document.createElement('button');
      slot.type = 'button';
      slot.className = 'series-slot';
      slot.style.gridRow = String(item.row);
      slot.style.gridColumn = '3';
      slot.innerHTML = `<strong>${item.n}</strong><span>${item.label}</span>`;
      slot.title = `查看${item.label}元素`;
      slot.addEventListener('click', () => {
        state.category = item.label === '镧系' ? 'lanthanide' : 'actinide';
        state.query = '';
        ui.search.value = '';
        syncCategoryChips();
        applyFilters();
        toast(`已筛选${item.label}元素`);
      });
      frag.appendChild(slot);
    });

    [
      { row: 10, n: '57–71', label: '镧系元素', sub: '4f 区' },
      { row: 11, n: '89–103', label: '锕系元素', sub: '5f 区' },
    ].forEach((item) => {
      const label = document.createElement('div');
      label.className = 'f-series-label';
      label.style.gridRow = String(item.row);
      label.innerHTML = `<strong>${item.n}</strong><span>${item.label}</span><span>${item.sub}</span>`;
      frag.appendChild(label);
    });

    ELEMENTS.forEach((el) => {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'el-tile';
      tile.dataset.z = String(el.z);
      tile.style.setProperty('--cat', categoryColor(el));
      tile.style.gridRow = String((el.fRow || el.period) + 1);
      tile.style.gridColumn = String(el.fRow ? el.fCol : el.group);
      tile.setAttribute('aria-label', `${el.z} 号元素 ${el.name}，${el.symbol}，${el.categoryLabel}，点击查看详情`);
      tile.title = `${el.name} ${el.symbol} · ${el.en}`;
      tile.innerHTML = `
        <span class="el-z">${el.z}</span>
        <span class="el-mass">${escapeHtml(el.massDisplay)}</span>
        <span class="el-symbol">${escapeHtml(el.symbol)}</span>
        <span class="el-name">${escapeHtml(el.name)}</span>
        <span class="el-state" aria-hidden="true"></span>
      `;
      tile.addEventListener('click', () => openElement(el.z));
      frag.appendChild(tile);
    });

    ui.table.replaceChildren(frag);
    updateTileColors();
    updateFavoritesUI();
  }

  function tileFor(z) {
    return ui.table.querySelector(`.el-tile[data-z="${z}"]`);
  }

  function updateTileColors() {
    ELEMENTS.forEach((el) => {
      const tile = tileFor(el.z);
      if (!tile) return;
      let color = categoryColor(el);
      if (state.colorMode === 'state') color = stateColor(el);
      if (state.colorMode === 'eneg') color = enegColor(el.eneg);
      tile.style.setProperty('--cat', color);
      if (state.colorMode === 'eneg' && el.eneg === null) tile.classList.add('no-data');
      else tile.classList.remove('no-data');
    });
  }

  function syncCategoryChips() {
    $$('.chip', ui.categoryChips).forEach((chip) => {
      const key = chip.dataset.category || '';
      chip.classList.toggle('active', key === (state.category || ''));
      chip.setAttribute('aria-pressed', key === (state.category || '') ? 'true' : 'false');
    });
  }

  function buildCategoryChips() {
    const all = document.createElement('button');
    all.type = 'button';
    all.className = 'chip';
    all.dataset.category = '';
    all.style.setProperty('--chip-color', 'var(--accent)');
    all.innerHTML = `<span class="chip-dot"></span><span>全部</span><span class="chip-count">118</span>`;
    all.addEventListener('click', () => {
      state.category = null;
      syncCategoryChips();
      applyFilters();
    });
    ui.categoryChips.appendChild(all);

    META.categories.forEach((cat) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.dataset.category = cat.key;
      chip.style.setProperty('--chip-color', CATEGORY_COLORS[cat.key]);
      chip.innerHTML = `<span class="chip-dot"></span><span>${escapeHtml(cat.label)}</span><span class="chip-count">${cat.count}</span>`;
      chip.addEventListener('click', () => {
        state.category = state.category === cat.key ? null : cat.key;
        syncCategoryChips();
        applyFilters();
      });
      ui.categoryChips.appendChild(chip);
    });
    syncCategoryChips();
  }

  function matches(el) {
    if (state.category && el.category !== state.category) return false;
    if (state.favoritesOnly && !state.favorites.has(el.z)) return false;
    const q = state.query.trim().toLowerCase();
    if (!q) return true;
    if (/^\d+$/.test(q)) return String(el.z) === q;
    return (
      el.name.includes(q) ||
      el.en.toLowerCase().includes(q) ||
      el.symbol.toLowerCase() === q ||
      el.symbol.toLowerCase().includes(q) ||
      el.categoryLabel.includes(q) ||
      String(el.z) === q
    );
  }

  function applyFilters() {
    let visible = 0;
    ELEMENTS.forEach((el) => {
      const tile = tileFor(el.z);
      if (!tile) return;
      const ok = matches(el);
      tile.classList.toggle('is-dim', !ok);
      tile.setAttribute('aria-hidden', ok ? 'false' : 'true');
      tile.tabIndex = ok ? 0 : -1;
      if (ok) visible += 1;
    });

    const filters = [];
    if (state.query.trim()) filters.push(`搜索“${state.query.trim()}”`);
    if (state.category) filters.push(CATEGORY_LABELS[state.category] || state.category);
    if (state.favoritesOnly) filters.push('我的收藏');
    ui.activeFilter.textContent = filters.length ? `· ${filters.join(' · ')}` : '';
    ui.resultCount.textContent = filters.length
      ? `找到 ${visible} 种元素`
      : `显示全部 ${TOTAL} 种元素`;
    ui.clearFilters.hidden = filters.length === 0;
    ui.searchClear.hidden = !state.query;
    ui.favoritesButton.classList.toggle('active', state.favoritesOnly);
    ui.favoritesButton.querySelector('.fav-star').textContent = state.favoritesOnly ? '★' : '☆';
  }

  function clearFilters() {
    state.query = '';
    state.category = null;
    state.favoritesOnly = false;
    ui.search.value = '';
    syncCategoryChips();
    applyFilters();
    renderLegend();
    ui.search.focus();
  }

  function updateFavoritesUI() {
    ELEMENTS.forEach((el) => {
      const tile = tileFor(el.z);
      if (tile) tile.classList.toggle('is-fav', state.favorites.has(el.z));
    });
    const active = state.currentZ !== null && state.favorites.has(state.currentZ);
    ui.favoriteButton.classList.toggle('active', active);
    ui.favoriteButton.querySelector('span:first-child').textContent = active ? '★' : '☆';
    ui.favoriteButton.querySelector('span:last-child').textContent = active ? '已收藏' : '收藏';
    ui.favoritesButton.querySelector('.fav-star').textContent = state.favoritesOnly ? '★' : '☆';
  }

  function toggleFavorite(z) {
    if (!state.user) {
      toast('请先登录后再收藏元素');
      return;
    }
    if (state.favorites.has(z)) state.favorites.delete(z);
    else state.favorites.add(z);
    saveFavorites();
    updateFavoritesUI();
    applyFilters();
    toast(state.favorites.has(z) ? `已收藏 ${BY_Z.get(z).name}` : `已取消收藏 ${BY_Z.get(z).name}`);
  }

  function toggleFavoritesFilter() {
    if (!state.favorites.size) {
      toast('还没有收藏元素，打开任意元素后点击“收藏”即可加入。');
      return;
    }
    state.favoritesOnly = !state.favoritesOnly;
    applyFilters();
    toast(state.favoritesOnly ? `正在查看 ${state.favorites.size} 个收藏元素` : '已显示全部元素');
  }

  /* =========================================================
     图例 / 着色模式
     ========================================================= */

  function renderLegend() {
    if (state.colorMode === 'state') {
      ui.legendHint.textContent = '按标准状态着色';
      const counts = {
        gas: ELEMENTS.filter((el) => stateKey(el) === 'gas').length,
        liquid: ELEMENTS.filter((el) => stateKey(el) === 'liquid').length,
        solid: ELEMENTS.filter((el) => stateKey(el) === 'solid').length,
        expected: ELEMENTS.filter((el) => stateKey(el) === 'expected').length,
      };
      const labels = { gas: '气态', liquid: '液态', solid: '固态', expected: '预期/未知' };
      ui.legend.innerHTML = Object.keys(labels)
        .filter((key) => counts[key])
        .map(
          (key) => `
          <span class="legend-item">
            <i class="legend-swatch" style="--cat:${STATE_COLORS[key]}"></i>
            <span>${labels[key]}</span><small>${counts[key]}</small>
          </span>`,
        )
        .join('');
      return;
    }

    if (state.colorMode === 'eneg') {
      ui.legendHint.textContent = 'Pauling 电负性 / 灰色表示暂无数据';
      const withData = ELEMENTS.filter((el) => el.eneg !== null);
      const min = Math.min(...withData.map((el) => el.eneg));
      const max = Math.max(...withData.map((el) => el.eneg));
      ui.legend.innerHTML = `
        <div class="legend-scale">
          <span>${fmtNumber(min, 2)}</span>
          <span class="bar"></span>
          <span>${fmtNumber(max, 2)}</span>
          <span>电负性（Pauling）</span>
        </div>`;
      return;
    }

    ui.legendHint.textContent = '点击分类可筛选';
    ui.legend.innerHTML = META.categories
      .map(
        (cat) => `
        <button type="button" class="legend-item" data-cat="${cat.key}" aria-label="筛选${cat.label}">
          <i class="legend-swatch" style="--cat:${CATEGORY_COLORS[cat.key]}"></i>
          <span>${escapeHtml(cat.label)}</span><small>${cat.count}</small>
        </button>`,
      )
      .join('');
    $$('.legend-item[data-cat]', ui.legend).forEach((item) => {
      item.addEventListener('click', () => {
        state.category = state.category === item.dataset.cat ? null : item.dataset.cat;
        syncCategoryChips();
        applyFilters();
      });
    });
  }

  function setColorMode(mode) {
    if (!['category', 'state', 'eneg'].includes(mode)) return;
    state.colorMode = mode;
    localStorage.setItem(STORAGE.colorMode, mode);
    $$('button[data-mode]', ui.colorModes).forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === mode);
      btn.setAttribute('aria-pressed', btn.dataset.mode === mode ? 'true' : 'false');
    });
    updateTileColors();
    renderLegend();
  }

  /* =========================================================
     详情弹窗
     ========================================================= */

  function tabButton(name) {
    return ui.modal.querySelector(`.detail-tabs button[data-tab="${name}"]`);
  }

  function setTab(name) {
    $$('.detail-tabs button', ui.modal).forEach((button) => {
      const active = button.dataset.tab === name;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    $$('.tab-panel', ui.modal).forEach((panel) => {
      const active = panel.dataset.panel === name;
      panel.hidden = !active;
      panel.classList.toggle('active', active);
    });
    ui.detailScroll.scrollTop = 0;
  }

  function statCard(label, value, unit, sub) {
    return `
      <div class="data-card">
        <span>${escapeHtml(label)}</span>
        <strong>${escapeHtml(value)}${unit ? `<small>${escapeHtml(unit)}</small>` : ''}</strong>
        ${sub ? `<em>${escapeHtml(sub)}</em>` : ''}
      </div>`;
  }

  function renderAtom(el) {
    const shells = el.shells || [];
    const center = 130;
    const maxR = 115;
    const minR = 28;
    const step = shells.length > 1 ? (maxR - minR) / (shells.length - 1) : 0;
    const shellLetters = ['K', 'L', 'M', 'N', 'O', 'P', 'Q'];
    let rings = '';

    shells.forEach((count, index) => {
      const radius = minR + step * index;
      const direction = index % 2 ? 'reverse' : 'normal';
      const duration = 26 + index * 7;
      const dots = Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
        const x = center + Math.cos(angle) * radius;
        const y = center + Math.sin(angle) * radius;
        return `<circle class="atom-electron" cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="2.15"></circle>`;
      }).join('');
      rings += `
        <g class="atom-shell" style="animation-duration:${duration}s;animation-direction:${direction}">
          <circle class="atom-ring" cx="${center}" cy="${center}" r="${radius}"></circle>
          ${dots}
        </g>
        <text x="${center}" y="${center - radius - 4}" text-anchor="middle" fill="#5b6c86" font-family="monospace" font-size="6.5">${shellLetters[index] || index + 1} ${count}</text>`;
    });

    return `
      <svg class="atom-svg" viewBox="0 0 260 260" role="img" aria-label="${escapeHtml(el.name)}的电子层示意图，共 ${shells.length} 个电子层">
        ${rings}
        <circle class="atom-core-ring" cx="${center}" cy="${center}" r="15"></circle>
        <text class="atom-core-text" x="${center}" y="${center}">${escapeHtml(el.symbol)}</text>
      </svg>`;
  }

  function fillQuickFacts(el) {
    const groupText = el.fRow ? (el.category === 'lanthanide' ? '镧系' : '锕系') : `第 ${el.group} 族`;
    const facts = [
      `第 ${el.period} 周期`,
      groupText,
      `${el.block} 区`,
      el.discovered === 'Ancient' ? '古代已知' : `发现于 ${el.discovered}`,
    ];
    ui.quickFacts.innerHTML = facts
      .map((fact) => `<span class="quick-pill">${escapeHtml(fact)}</span>`)
      .join('');
  }

  function fillOverview(el) {
    ui.detailSummary.textContent = el.summary;
    ui.detailFact.textContent = el.fact || '关于这种元素的知识仍在不断积累。';

    const stats = [
      ['相对原子质量', el.massDisplay, ''],
      ['熔点', fmtNumber(el.mp), '°C'],
      ['沸点', fmtNumber(el.bp), '°C'],
      ['密度', el.density === null ? '—' : fmtDensity(el), ''],
      ['电负性', fmtNumber(el.eneg, 2), 'Pauling'],
      ['原子半径', el.radius ?? '—', 'pm'],
    ];
    ui.miniStats.innerHTML = stats
      .map(
        ([label, value, unit]) => `
        <div class="mini-stat">
          <span>${label}</span>
          <strong>${escapeHtml(value)}${unit ? `<small>${escapeHtml(unit)}</small>` : ''}</strong>
        </div>`,
      )
      .join('');

    const strip = [
      ['标准状态', el.phase],
      ['常见氧化态', el.oxidations.length ? el.oxidations.slice(0, 4).join(' / ') : '—'],
      ['电子层', el.shells.join(' · ')],
      ['分类', el.categoryLabel],
      ['发现', el.discovered === 'Ancient' ? '古代已知' : el.discovered],
    ];
    ui.overviewStrip.innerHTML = strip
      .map(([label, value]) => `<div class="strip-cell"><span>${label}</span><strong title="${escapeHtml(value)}">${escapeHtml(value)}</strong></div>`)
      .join('');

    ui.shellFormula.textContent = el.shells.map((n, i) => `${['K', 'L', 'M', 'N', 'O', 'P', 'Q'][i] || i + 1}${n}`).join(' · ');
    ui.configText.textContent = el.config || '电子排布数据暂无';
    ui.atomStage.innerHTML = renderAtom(el);
  }

  function fillPhysical(el) {
    const cards = [
      ['标准状态', el.phase, ''],
      ['熔点', fmtNumber(el.mp), '°C'],
      ['沸点', fmtNumber(el.bp), '°C'],
      ['密度', el.density === null ? '—' : fmtDensity(el), ''],
      ['电负性', fmtNumber(el.eneg, 2), 'Pauling'],
      ['原子半径', el.radius ?? '—', 'pm'],
      ['第一电离能', el.ionization !== null ? fmtNumber(el.ionization, 2) : '—', 'eV'],
      ['电子亲和能', el.electronAffinity !== null ? fmtNumber(el.electronAffinity, 2) : '—', 'eV'],
    ];
    ui.physicalGrid.innerHTML = cards
      .map(([label, value, unit], index) => statCard(label, value, unit, index === 0 ? '25 °C，1 atm' : ''))
      .join('');
    ui.physicalBullets.innerHTML = el.physical.map((text) => `<li>${escapeHtml(text)}</li>`).join('');
  }

  function fillChemical(el) {
    ui.oxidationChips.innerHTML = el.oxidations.length
      ? el.oxidations.map((ox) => `<span class="ox-chip">${escapeHtml(ox)}</span>`).join('')
      : '<span class="ox-chip">暂无可靠数据</span>';
    ui.oxidationNote.textContent = el.oxidations.length
      ? `氧化态表示元素在化合物中相对得失电子的状态；同一元素可有多种氧化态，反应条件会改变其稳定性。`
      : '该元素在常见条件下没有稳定氧化态数据，通常以单质或极短寿命物种存在。';

    ui.chemicalBullets.innerHTML = el.chemical.map((text) => `<li>${escapeHtml(text)}</li>`).join('');

    const rows = [
      ['电子排布', el.config || '—'],
      ['价层/区块', `${el.block} 区 · 第 ${el.period} 周期`],
      ['电负性', el.eneg !== null ? `${fmtNumber(el.eneg, 2)}（Pauling）` : '—'],
      ['第一电离能', el.ionization !== null ? `${fmtNumber(el.ionization, 2)} eV` : '—'],
      ['电子亲和能', el.electronAffinity !== null ? `${fmtNumber(el.electronAffinity, 2)} eV` : '—'],
      ['原子半径', el.radius !== null ? `${el.radius} pm` : '—'],
    ];
    ui.chemistryMeta.innerHTML = rows
      .map(([label, value]) => `<div class="chem-meta-row"><span>${label}</span><strong>${escapeHtml(value)}</strong></div>`)
      .join('');
  }

  function fillCompounds(el) {
    ui.compoundCount.textContent = String(el.compounds.length);
    ui.compoundIntro.textContent = `${el.name}的 ${el.compounds.length} 张化合物卡片，从常见化合物到功能材料。`;
    ui.compoundGrid.innerHTML = el.compounds
      .map(
        (compound, index) => `
        <article class="compound-card">
          <div class="compound-top">
            <span class="compound-formula">${escapeHtml(compound.formula)}</span>
            <span class="compound-type ${compound.predicted ? 'predicted' : ''}">${escapeHtml(compound.type)}</span>
          </div>
          <span class="compound-name">${escapeHtml(compound.name)}</span>
          <p class="compound-desc">${escapeHtml(compound.desc)}</p>
          <span class="compound-index">${String(index + 1).padStart(2, '0')}</span>
        </article>`,
      )
      .join('');
  }

  function fillUses(el) {
    ui.useList.innerHTML = el.uses.length
      ? el.uses
          .map(
            (use, index) => `
            <div class="use-item">
              <span class="use-number">${String(index + 1).padStart(2, '0')}</span>
              <span>${escapeHtml(use)}</span>
            </div>`,
          )
          .join('')
      : '<div class="use-item"><span class="use-number">—</span><span>该元素主要用于基础研究。</span></div>';

    ui.safetyText.textContent = el.safety || '按一般化学品规范操作。';
    const tags = [];
    if (isRadioactive(el)) tags.push('放射性');
    if (['Cd', 'Hg', 'Tl', 'Pb', 'As', 'Be'].includes(el.symbol)) tags.push('重金属毒性');
    if (el.category === 'halogen') tags.push('腐蚀性');
    if (el.category === 'noble') tags.push('窒息风险');
    if ([3, 11, 19, 37, 55, 87].includes(el.z)) tags.push('遇水反应');
    if ([1, 6, 15].includes(el.z)) tags.push('可燃');
    if (el.compounds.some((c) => c.predicted)) tags.push('含理论预测');
    if (!tags.length) tags.push('常规防护');
    ui.safetyMeta.innerHTML = tags.map((tag) => `<span class="safety-tag">${escapeHtml(tag)}</span>`).join('');
  }

  function updateFavoriteButton(el) {
    const active = state.favorites.has(el.z);
    ui.favoriteButton.classList.toggle('active', active);
    ui.favoriteButton.querySelector('span:first-child').textContent = active ? '★' : '☆';
    ui.favoriteButton.querySelector('span:last-child').textContent = active ? '已收藏' : '收藏';
  }

  function openElement(z, pushHash = true) {
    const el = BY_Z.get(Number(z));
    if (!el) return;
    state.currentZ = el.z;
    state.lastFocused = document.activeElement;

    const color = categoryColor(el);
    ui.modal.style.setProperty('--cat', color);
    ui.detailHero.style.setProperty('--cat', color);
    ui.detailZ.textContent = String(el.z);
    ui.detailSymbol.textContent = el.symbol;
    ui.detailTitle.textContent = el.name;
    ui.detailEn.textContent = el.en;
    ui.detailPhase.textContent = el.phase;
    ui.detailMass.textContent = el.massDisplay;
    ui.detailCategory.textContent = el.categoryLabel;
    ui.detailWatermark.textContent = el.symbol;

    fillQuickFacts(el);
    fillOverview(el);
    fillPhysical(el);
    fillChemical(el);
    fillCompounds(el);
    fillUses(el);
    updateFavoriteButton(el);

    ui.detailIndex.textContent = `${el.z} / ${TOTAL}`;
    ui.modal.hidden = false;
    document.body.classList.add('modal-open');
    setTab('overview');
    ui.detailScroll.scrollTop = 0;
    if (pushHash) {
      history.replaceState(null, '', `#element/${encodeURIComponent(el.symbol)}`);
    }
    document.title = `${el.name} ${el.symbol} · 元素宇宙`;
    setTimeout(() => ui.closeModal.focus({ preventScroll: true }), 40);
  }

  function closeModal(options = {}) {
    const { restoreHash = true, restoreFocus = true } = options;
    if (ui.modal.hidden) return;
    ui.modal.hidden = true;
    document.body.classList.remove('modal-open');
    state.currentZ = null;
    document.title = '元素宇宙 Elementa · 交互式元素周期表';
    if (restoreHash && location.hash.startsWith('#element/')) {
      history.replaceState(null, '', '#table');
    }
    if (restoreFocus && state.lastFocused && document.contains(state.lastFocused)) {
      state.lastFocused.focus({ preventScroll: true });
    }
  }

  function navigateElement(offset) {
    if (state.currentZ === null) return;
    const nextZ = ((state.currentZ - 1 + offset + TOTAL) % TOTAL) + 1;
    openElement(nextZ);
  }

  /* =========================================================
     初始化与事件
     ========================================================= */

  function initApp() {
    buildCategoryChips();
    buildTable();
    renderLegend();
    setColorMode(state.colorMode);
    applyFilters();
    updateFavoritesUI();
  }

  function bindAuth() {
    ui.loginForm.addEventListener('submit', handleLogin);
    ui.registerForm.addEventListener('submit', handleRegister);

    ui.switchMode.addEventListener('click', () => setAuthMode(state.authMode === 'login' ? 'register' : 'login'));

    $('#fillDemo').addEventListener('click', () => {
      ui.loginUser.value = DEMO.username;
      ui.loginPass.value = DEMO.password;
      ui.loginError.textContent = '';
      ui.loginPass.focus();
    });

    $('#demoButton').addEventListener('click', () => {
      ui.loginUser.value = DEMO.username;
      ui.loginPass.value = DEMO.password;
      ui.rememberMe.checked = true;
      loginAs(DEMO.username, DEMO.password, DEMO.name, true);
      toast('已进入元素实验室 · 欢迎回来');
    });

    $$('[data-toggle-password]').forEach((button) => {
      button.addEventListener('click', () => {
        const input = document.getElementById(button.dataset.togglePassword);
        if (!input) return;
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        button.setAttribute('aria-label', show ? '隐藏密码' : '显示密码');
      });
    });

    ui.loginUser.addEventListener('input', () => { ui.loginError.textContent = ''; });
    ui.loginPass.addEventListener('input', () => { ui.loginError.textContent = ''; });
    [ui.regName, ui.regUser, ui.regPass, ui.regPass2].forEach((input) => {
      input.addEventListener('input', () => { ui.registerError.textContent = ''; });
    });
  }

  function bindApp() {
    ui.search.addEventListener('input', () => {
      state.query = ui.search.value;
      applyFilters();
    });
    ui.search.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        ui.search.value = '';
        state.query = '';
        applyFilters();
        ui.search.blur();
      }
      if (event.key === 'Enter') {
        const first = ELEMENTS.find((el) => matches(el));
        if (first) openElement(first.z);
      }
    });
    ui.searchClear.addEventListener('click', () => {
      ui.search.value = '';
      state.query = '';
      applyFilters();
      ui.search.focus();
    });
    ui.clearFilters.addEventListener('click', clearFilters);
    ui.favoritesButton.addEventListener('click', toggleFavoritesFilter);

    $$('button[data-mode]', ui.colorModes).forEach((button) => {
      button.addEventListener('click', () => setColorMode(button.dataset.mode));
    });

    $('#randomButton').addEventListener('click', () => {
      const candidates = ELEMENTS.filter((el) => el.z !== state.currentZ);
      openElement(candidates[Math.floor(Math.random() * candidates.length)].z);
    });

    $('#todayButton').addEventListener('click', () => {
      const now = new Date();
      const seed = Number(`${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`);
      openElement((seed % TOTAL) + 1);
    });

    $('#logoutButton').addEventListener('click', logout);

    $$('.detail-tabs button', ui.modal).forEach((button) => {
      button.addEventListener('click', () => setTab(button.dataset.tab));
    });
    ui.closeModal.addEventListener('click', () => closeModal());
    $$('[data-close-modal]', ui.modal).forEach((node) => node.addEventListener('click', () => closeModal()));
    ui.prevElement.addEventListener('click', () => navigateElement(-1));
    ui.nextElement.addEventListener('click', () => navigateElement(1));
    ui.favoriteButton.addEventListener('click', () => {
      if (state.currentZ !== null) toggleFavorite(state.currentZ);
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === '/' && !isTyping(event.target) && !ui.appView.hidden) {
        event.preventDefault();
        ui.search.focus();
        ui.search.select();
      }
      if (event.key === 'Escape' && !ui.modal.hidden) {
        event.preventDefault();
        closeModal();
        return;
      }
      if (!ui.modal.hidden && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        if (isTyping(event.target)) return;
        event.preventDefault();
        navigateElement(event.key === 'ArrowLeft' ? -1 : 1);
      }
      if (!ui.modal.hidden && event.key === 'Tab') {
        trapFocus(event);
      }
    });

    window.addEventListener('hashchange', () => {
      if (!state.appReady || ui.appView.hidden) return;
      if (location.hash.startsWith('#element/')) {
        const key = decodeURIComponent(location.hash.slice('#element/'.length));
        const target = BY_SYMBOL.get(key) || BY_Z.get(Number(key));
        if (target && target.z !== state.currentZ) openElement(target.z, false);
      } else if (!ui.modal.hidden && !location.hash.startsWith('#element/')) {
        closeModal({ restoreHash: false });
      }
    });
  }

  function isTyping(target) {
    return target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
  }

  function trapFocus(event) {
    const focusable = $$(
      'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ui.modal,
    ).filter((node) => node.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function boot() {
    initMiniTable();
    bindAuth();
    bindApp();

    const session = getStoredSession();
    if (session) {
      const users = readUsers();
      const record = users[String(session.username).toLowerCase()];
      state.user = { username: session.username, name: session.name || (record && record.name) || session.username };
      loadFavorites(session.username);
      showApp();
    } else {
      showAuth();
    }

    // 移除首屏隐藏标记，避免无 JS 时内容不可见
    document.documentElement.classList.remove('is-loading');
  }

  boot();
})();


