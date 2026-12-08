/* =========================================================
   ОТП Семья — Интерактивный клиентский движок прототипа
   ========================================================= */

(() => {
  const { CATEGORY_CATALOG, PHONEBOOK_CONTACTS, INCOMING_SBP_POOL, createInitialState } = window.OTP_DATA;

  const isCleanMode = new URLSearchParams(window.location.search).get('clean') === '1';
  if (isCleanMode) {
    document.body.classList.add('clean-mode');
  }

  let state = createInitialState();
  let activeModal = null; // null | { type: string, payload?: any }
  let pushTimeout = null;
  let toastTimer = null;
  let lastAddedParticipantId = null;

  // DOM References
  const phoneBezel = document.getElementById('phone-bezel') || document.querySelector('.phone-bezel');
  const appViewport = document.getElementById('app-viewport');
  const appHeader = document.getElementById('app-header');
  const screenScroll = document.getElementById('screen-scroll');
  const appTabbar = document.getElementById('app-tabbar');
  const modalHost = document.getElementById('modal-host');
  const pushBannerHost = document.getElementById('push-banner-host');
  const toastHost = document.getElementById('toast-host');
  const demoSidebar = document.getElementById('demo-sidebar');
  const mobileDemoFab = document.getElementById('mobile-demo-fab');
  const demoSheetBackdrop = document.getElementById('demo-sheet-backdrop');
  const demoSheet = document.getElementById('demo-sheet');
  const themeColorMeta = document.getElementById('theme-color-meta');

  // =========================================================
  // HELPERS
  // =========================================================

  function fmtMoney(num) {
    return Math.round(num).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₽';
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getTotalCategoriesCount() {
    return state.cashback.groups.reduce((sum, g) => sum + g.categories.length, 0);
  }

  function getReservedAmount() {
    return state.radar.bills.filter(b => b.reserved).reduce((sum, b) => sum + b.amount, 0);
  }

  function areAllBillsReserved() {
    return state.radar.bills.every(b => b.reserved);
  }

  function calcSmartRateMetrics() {
    const totalRate = state.child.baseRate + state.child.parentBonus; // 20 | 30 | 40
    const remaining = Math.max(0, state.child.goalTarget - state.child.goalSaved);
    const weekly = state.child.weeklyPlan;
    // Расчет за период накопления до цели (условная прозрачная модель для прототипа)
    const weeksRaw = remaining > 0 ? Math.ceil(remaining / weekly) : 0;
    const months = Math.max(1, weeksRaw / 4.33);
    const avgBalance = state.child.goalSaved + remaining * 0.5;
    const projectedIncome = Math.round(avgBalance * (totalRate / 100) * (months / 12));
    const bankPart = Math.round(projectedIncome * (state.child.baseRate / totalRate));
    const parentPart = Math.max(0, projectedIncome - bankPart);
    const weeksWithInterest = remaining > 0
      ? Math.max(1, Math.ceil(Math.max(0, remaining - projectedIncome) / weekly))
      : 0;
    return {
      totalRate,
      remaining,
      weeks: weeksWithInterest,
      projectedIncome,
      bankPart,
      parentPart
    };
  }

  function showToast(message, variant = 'default') {
    if (toastTimer) clearTimeout(toastTimer);
    toastHost.innerHTML = `
      <div class="toast ${variant === 'lime' ? 'toast-lime' : ''}">
        <span class="toast-badge"></span>
        <span>${escapeHtml(message)}</span>
      </div>
    `;
    toastTimer = setTimeout(() => {
      toastHost.innerHTML = '';
    }, 3000);
  }

  function showPushBanner(title, desc, onClick) {
    if (pushTimeout) clearTimeout(pushTimeout);
    pushBannerHost.innerHTML = `
      <div class="ios-push-banner" id="active-push-banner" role="alert">
        <div class="push-app-icon">🛡️</div>
        <div class="push-body">
          <div class="push-top">
            <span>ОТП Щит · Семейная защита</span>
            <span>Сейчас</span>
          </div>
          <div class="push-title">${escapeHtml(title)}</div>
          <div class="push-desc">${escapeHtml(desc)}</div>
        </div>
      </div>
    `;
    const el = document.getElementById('active-push-banner');
    if (el && onClick) {
      el.addEventListener('click', () => {
        pushBannerHost.innerHTML = '';
        onClick();
      });
    }
    pushTimeout = setTimeout(() => {
      pushBannerHost.innerHTML = '';
    }, 4200);
  }

  function updateThemeColor() {
    const isDarkTop =
      (state.role === 'guardian' && state.screen === 'S-08') ||
      (activeModal && (activeModal.type === 'shield-attack' || activeModal.type === 'mom-call'));

    if (themeColorMeta) {
      themeColorMeta.setAttribute('content', isDarkTop ? '#0D0E10' : '#FFFFFF');
    }
    phoneBezel.classList.toggle('dark-top', isDarkTop);
    appViewport.classList.toggle('theme-dark-header', isDarkTop);
  }

  // =========================================================
  // NAVIGATION & STATE ACTIONS
  // =========================================================

  function navigateTo(screenId, opts = {}) {
    if (screenId === 'S-05') {
      state.role = 'senior';
    } else if (state.role === 'senior' && screenId !== 'S-05') {
      state.role = 'guardian';
    }
    state.screen = screenId;
    if (!opts.keepModal) activeModal = null;
    render();
    screenScroll.scrollTop = 0;
  }

  function switchRole(role) {
    state.role = role;
    activeModal = null;
    if (role === 'guardian') {
      if (state.screen === 'S-05') state.screen = 'S-01';
    } else if (role === 'child') {
      state.screen = 'S-06';
    } else if (role === 'senior') {
      state.screen = 'S-05';
    }
    closeDemoSheet();
    render();
    screenScroll.scrollTop = 0;

    const labels = {
      guardian: 'Режим: Хранитель (Анна, 38 лет)',
      child: 'Режим: Сын (12 лет) — детский интерфейс',
      senior: 'Режим: Мама (68 лет) — упрощенный экран 65+'
    };
    showToast(labels[role]);
  }

  function toggleHorizon() {
    closeDemoSheet();
    if (state.horizon === '2026') {
      state.horizon = '2031';
      state.role = 'guardian';
      state.screen = 'S-08';
      activeModal = null;
      render();
      screenScroll.scrollTop = 0;
      showToast('Горизонт 2031: открыт AI-Казначей (Open API ЦБ РФ)', 'lime');
    } else {
      state.horizon = '2026';
      if (state.screen === 'S-08') {
        state.screen = 'S-01';
      }
      render();
      screenScroll.scrollTop = 0;
      showToast('Горизонт 2026–2027: базовый запуск «ОТП Семья»');
    }
  }

  function triggerMomAttack() {
    closeDemoSheet();
    state.role = 'guardian';
    state.shield.attackState = 'alert';
    activeModal = { type: 'shield-attack', step: 'alert' };
    render();
    showPushBanner(
      '⚠️ Операция мамы на паузе',
      'Перевод 50 000 ₽ · Олег К. (сторонний банк)',
      () => {
        activeModal = { type: 'shield-attack', step: 'alert' };
        render();
      }
    );
  }

  function resetDemo() {
    closeDemoSheet();
    state = createInitialState();
    activeModal = null;
    lastAddedParticipantId = null;
    pushBannerHost.innerHTML = '';
    render();
    screenScroll.scrollTop = 0;
    showToast('Демо сброшено в исходное состояние', 'lime');
  }

  function openDemoSheet() {
    if (isCleanMode) return;
    state.demoSheetOpen = true;
    demoSheetBackdrop.hidden = false;
    renderDemoControls();
  }

  function closeDemoSheet() {
    state.demoSheetOpen = false;
    demoSheetBackdrop.hidden = true;
  }

  // =========================================================
  // RENDER DEMO SWITCHER (Desktop Sidebar + Mobile Bottom Sheet)
  // =========================================================

  function buildDemoControlsHtml(isSheet) {
    const cleanUrl = (() => {
      const u = new URL(window.location.href);
      u.searchParams.set('clean', '1');
      return u.toString();
    })();

    const horizonIs2031 = state.horizon === '2031';
    const quickScreens = [
      { id: 'S-01', label: 'S-01 Хаб' },
      { id: 'S-02', label: 'S-02 Кэшбэк' },
      { id: 'S-03', label: 'S-03 Сборы' },
      { id: 'S-04', label: 'S-04 Щит' },
      { id: 'S-05', label: 'S-05 Мама 65+' },
      { id: 'S-06', label: 'S-06 Умная ставка' },
      { id: 'S-07', label: 'S-07 Радар' },
      { id: 'S-08', label: 'S-08 AI 2031' }
    ];

    return `
      ${isSheet ? '<div class="sheet-handle"></div>' : ''}
      <div class="demo-header">
        <div class="demo-brand">
          <div class="demo-logo-mark">
            <svg width="20" height="20" viewBox="0 0 512 512">
              <circle cx="256" cy="256" r="168" fill="none" stroke="#C1FF05" stroke-width="52"/>
              <circle cx="256" cy="256" r="64" fill="#C1FF05"/>
              <circle cx="368" cy="146" r="46" fill="#7B42F6"/>
            </svg>
          </div>
          <div>
            <h2 class="demo-title">Demo Switcher</h2>
            <p class="demo-subtitle">ОТП Семья · Прототип</p>
          </div>
        </div>
        ${isSheet
          ? '<button type="button" class="icon-btn" style="background:rgba(255,255,255,0.1);color:#fff" data-action="close-demo-sheet" aria-label="Закрыть">✕</button>'
          : `<span class="demo-pill">${horizonIs2031 ? '2031 · AI' : '2026–2027'}</span>`
        }
      </div>

      <div class="demo-section" style="margin-top:0;padding-top:12px">
        <div class="demo-section-label">Роль (View As)</div>
        <div class="demo-role-list">
          <button type="button" class="demo-role-btn ${state.role === 'guardian' ? 'active' : ''}" data-action="set-role" data-role="guardian">
            <span class="demo-role-main">
              <span class="demo-role-icon">👩‍💼</span>
              <span>
                <span class="demo-role-name">Хранитель (38 лет)</span>
                <span class="demo-role-desc">Анна · основной клиент</span>
              </span>
            </span>
            <span class="demo-role-check">${state.role === 'guardian' ? '✓' : ''}</span>
          </button>

          <button type="button" class="demo-role-btn ${state.role === 'child' ? 'active' : ''}" data-action="set-role" data-role="child">
            <span class="demo-role-main">
              <span class="demo-role-icon">🚲</span>
              <span>
                <span class="demo-role-name">Ребенок (сын, 12 лет)</span>
                <span class="demo-role-desc">Цель и «Умная ставка»</span>
              </span>
            </span>
            <span class="demo-role-check">${state.role === 'child' ? '✓' : ''}</span>
          </button>

          <button type="button" class="demo-role-btn ${state.role === 'senior' ? 'active' : ''}" data-action="set-role" data-role="senior">
            <span class="demo-role-main">
              <span class="demo-role-icon">🛡️</span>
              <span>
                <span class="demo-role-name">Мама (68 лет)</span>
                <span class="demo-role-desc">Упрощенный режим 65+</span>
              </span>
            </span>
            <span class="demo-role-check">${state.role === 'senior' ? '✓' : ''}</span>
          </button>
        </div>
      </div>

      <div class="demo-section">
        <div class="demo-section-label">Сценарии для живого демо</div>
        <div class="demo-triggers">
          <button type="button" class="demo-trigger-btn demo-trigger-attack" data-action="trigger-attack">
            <span>⚡ Симулировать атаку на маму</span>
            <span>50 000 ₽</span>
          </button>

          <button type="button" class="demo-trigger-btn demo-trigger-horizon ${horizonIs2031 ? 'is-2031' : ''}" data-action="toggle-horizon">
            <span>🚀 Горизонт: ${horizonIs2031 ? '2031 (AI + Open API)' : '2026–2027 → 2031'}</span>
            <span>${horizonIs2031 ? 'ВКЛ' : '→'}</span>
          </button>

          <button type="button" class="demo-trigger-btn demo-trigger-reset" data-action="reset-demo">
            <span>↺ Сбросить демо</span>
            <span style="opacity:0.65;font-size:12px">Исходные данные</span>
          </button>
        </div>
      </div>

      <div class="demo-section">
        <div class="demo-section-label">Быстрый переход по экранам</div>
        <div class="demo-quick-nav">
          ${quickScreens.map(s => `
            <button
              type="button"
              class="demo-nav-chip ${state.screen === s.id ? 'active' : ''}"
              data-action="quick-screen"
              data-screen="${s.id}"
            >${s.label}</button>
          `).join('')}
        </div>
      </div>

      <div class="demo-footer-note">
        <div>Продуктовый концепт «ОТП Семья» · все суммы, имена и статусы работают на локальных мок-данных.</div>
        <a class="demo-clean-link" href="${escapeHtml(cleanUrl)}">🧪 Открыть чистый UX-режим (?clean=1)</a>
      </div>
    `;
  }

  function renderDemoControls() {
    if (isCleanMode) return;
    demoSidebar.innerHTML = buildDemoControlsHtml(false);
    if (state.demoSheetOpen) {
      demoSheet.innerHTML = buildDemoControlsHtml(true);
    }
  }

  // =========================================================
  // RENDER HEADER & TABBAR
  // =========================================================

  function renderHeader() {
    if (state.role === 'senior') {
      appHeader.innerHTML = `
        <div class="header-left">
          <button type="button" class="otp-logo-trigger" id="otp-logo-btn" aria-label="ОТП Семья">
            <span class="otp-badge">
              <svg width="18" height="18" viewBox="0 0 512 512">
                <circle cx="256" cy="256" r="168" fill="none" stroke="#C1FF05" stroke-width="58"/>
                <circle cx="256" cy="256" r="64" fill="#C1FF05"/>
              </svg>
            </span>
            <h1 class="header-title" style="font-size:21px">ОТП · Мама</h1>
          </button>
        </div>
        <div class="header-right">
          <span class="pill pill-green" style="font-size:13px">🛡️ 65+</span>
        </div>
      `;
      bindLogoLongPress();
      return;
    }

    if (state.role === 'child') {
      appHeader.innerHTML = `
        <div class="header-left">
          <button type="button" class="otp-logo-trigger" id="otp-logo-btn" aria-label="ОТП Junior">
            <span class="otp-badge">
              <svg width="18" height="18" viewBox="0 0 512 512">
                <circle cx="256" cy="256" r="168" fill="none" stroke="#C1FF05" stroke-width="58"/>
                <circle cx="256" cy="256" r="64" fill="#C1FF05"/>
              </svg>
            </span>
            <h1 class="header-title">ОТП · Сын, 12 лет</h1>
          </button>
        </div>
        <div class="header-right">
          <span class="pill pill-purple">Умная ставка ${state.child.baseRate + state.child.parentBonus}%</span>
        </div>
      `;
      bindLogoLongPress();
      return;
    }

    if (state.screen === 'S-01') {
      appHeader.innerHTML = `
        <div class="header-left">
          <button type="button" class="otp-logo-trigger" id="otp-logo-btn" aria-label="ОТП Семья">
            <span class="otp-badge">
              <svg width="18" height="18" viewBox="0 0 512 512">
                <circle cx="256" cy="256" r="168" fill="none" stroke="#C1FF05" stroke-width="58"/>
                <circle cx="256" cy="256" r="64" fill="#C1FF05"/>
                <circle cx="368" cy="146" r="46" fill="#7B42F6"/>
              </svg>
            </span>
            <h1 class="header-title">Моя семья</h1>
          </button>
        </div>
        <div class="header-right">
          ${state.horizon === '2031' ? '<span class="pill pill-purple-solid">2031</span>' : ''}
          <button type="button" class="icon-btn" data-action="header-bell" aria-label="Уведомления">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
              <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
            </svg>
            ${state.shield.attackState === 'blocked' ? '' : '<span class="icon-btn-dot"></span>'}
          </button>
          <button type="button" class="icon-btn" data-action="header-profile" aria-label="Профиль">
            <span style="font-weight:700;font-size:14px">А</span>
          </button>
        </div>
      `;
      bindLogoLongPress();
      return;
    }

    const titles = {
      'S-02': 'Пул кэшбэка',
      'S-03': 'Честные сборы',
      'S-04': 'Семейный щит',
      'S-06': 'Сын, 12 лет',
      'S-07': 'Антистресс-радар',
      'S-08': 'Семейный Автопилот'
    };

    appHeader.innerHTML = `
      <div class="header-left">
        <button type="button" class="header-back-btn" data-action="go-home" aria-label="Назад в Моя семья">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="15 18 9 12 15 6"/>
          </svg>
          <span>Семья</span>
        </button>
        <h1 class="header-title" style="font-size:17px">${titles[state.screen] || 'Моя семья'}</h1>
      </div>
      <div class="header-right">
        ${state.screen === 'S-08'
          ? '<span class="pill pill-lime">2031 · Open API</span>'
          : state.screen === 'S-06'
            ? `<span class="pill pill-neutral tabular">${fmtMoney(state.child.balance)}</span>`
            : `<button type="button" class="icon-btn" data-action="screen-help" aria-label="Информация">i</button>`
        }
      </div>
    `;
  }

  function renderTabbar() {
    const showTabs = state.role === 'guardian' && state.screen === 'S-01';
    appTabbar.hidden = !showTabs;
    appViewport.classList.toggle('no-tabbar', !showTabs);

    if (!showTabs) {
      appTabbar.innerHTML = '';
      return;
    }

    const tabs = [
      { id: 'home', label: 'Главная', icon: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>' },
      { id: 'payments', label: 'Платежи', icon: '<path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>' },
      { id: 'family', label: 'Семья', icon: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>' },
      { id: 'history', label: 'История', icon: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 15"/>' },
      { id: 'more', label: 'Ещё', icon: '<circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/>' }
    ];

    appTabbar.innerHTML = tabs.map(t => `
      <button type="button" class="tab-btn ${t.id === 'family' ? 'active' : ''}" data-action="tab-click" data-tab="${t.id}">
        <span class="tab-icon-wrap">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            ${t.icon}
          </svg>
        </span>
        <span>${t.label}</span>
      </button>
    `).join('');
  }

  // =========================================================
  // SCREEN RENDERERS (S-01 .. S-08 + CHILD VIEW)
  // =========================================================

  function renderS01Hub() {
    const totalCats = getTotalCategoriesCount();
    const collPct = Math.min(100, Math.round((state.collection.collected / state.collection.target) * 100));
    const allReserved = areAllBillsReserved();
    const is2031 = state.horizon === '2031';
    const aiActionsLeft = ['sweep', 'subs', 'tax'].filter(k => !state.autopilot.actions[k]).length;

    const aiCardHtml = `
      <section class="card card-interactive ${is2031 ? 'card-ai-glow' : 'card-dark'}" data-action="open-screen" data-screen="S-08">
        <div class="card-header-row">
          <span class="card-eyebrow">
            <span>✨</span>
            <span>AI-Казначей · Open Banking</span>
          </span>
          <span class="pill ${is2031 ? 'pill-lime' : 'pill-purple-solid'}">
            ${is2031 ? '2031 · Open API активен' : 'Видение 2031'}
          </span>
        </div>
        <h2 class="card-title" style="color:#fff">ОТП Семейный Автопилот</h2>
        <p class="card-sub">
          ${aiActionsLeft > 0
            ? `Подключено 4 банка · ${aiActionsLeft} проактивных действия на выгоду до +55 110 ₽`
            : 'Все 3 рекомендации AI-Казначея выполнены · доход и вычеты запущены ✓'}
        </p>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-top:12px">
          <span style="font-size:12px;color:rgba(255,255,255,0.65)">ОТП · Сбер · ВТБ · Альфа</span>
          <span style="font-size:13px;font-weight:700;color:var(--lime)">Открыть →</span>
        </div>
      </section>
    `;

    return `
      <div class="screen-content">
        <!-- Горизонтальная лента участников семьи -->
        <section aria-label="Участники семьи">
          <div class="members-strip">
            ${state.members.map(m => {
              let subtitle = m.subtitle;
              if (m.id === 'son') subtitle = `Баланс ${fmtMoney(state.child.balance)}`;
              if (m.id === 'mom') {
                subtitle = state.shield.active
                  ? (state.shield.attackState === 'blocked' ? 'Атака отражена ✓' : 'Под защитой ✓')
                  : 'Защита на паузе';
              }
              return `
                <button type="button" class="member-item" data-action="open-screen" data-screen="${m.targetScreen}">
                  <span class="member-avatar-wrap">
                    <span class="member-avatar" style="background:${m.avatarBg};color:${m.avatarColor}">${escapeHtml(m.avatar)}</span>
                    ${m.badge ? `<span class="member-badge">${m.badge}</span>` : ''}
                  </span>
                  <span class="member-name">${escapeHtml(m.name)}</span>
                  <span class="member-sub tabular">${escapeHtml(subtitle)}</span>
                </button>
              `;
            }).join('')}

            <button type="button" class="member-item member-add" data-action="open-invite">
              <span class="member-avatar-wrap">
                <span class="member-avatar">+</span>
              </span>
              <span class="member-name">Добавить</span>
              <span class="member-sub">Близкого</span>
            </button>
          </div>
        </section>

        ${is2031 ? aiCardHtml : ''}

        <!-- Компактный виджет Safe-to-Spend (переход на S-07) -->
        <section class="card card-interactive" data-action="open-screen" data-screen="S-07">
          <div class="card-header-row">
            <span class="card-eyebrow">🧭 Антистресс-радар · Safe-to-Spend</span>
            <span class="pill ${allReserved ? 'pill-green' : 'pill-neutral'}">
              ${allReserved ? 'Зарезервировано ✓' : `До ЗП ${state.radar.daysToSalary} дн.`}
            </span>
          </div>
          <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap">
            <div>
              <div style="font-size:13px;color:var(--text-secondary)">Свободно до зарплаты</div>
              <div class="tabular" style="font-size:26px;font-weight:800;letter-spacing:-0.02em">${fmtMoney(state.radar.safeToSpend)}</div>
            </div>
            <div style="text-align:right">
              <div style="font-size:12px;color:var(--text-secondary)">Зарезервировано</div>
              <div class="tabular" style="font-size:15px;font-weight:700;color:var(--purple)">${fmtMoney(state.radar.totalBills)}</div>
            </div>
          </div>
          <div class="safe-mini-bar" aria-hidden="true">
            <div class="safe-mini-free"></div>
            <div class="safe-mini-reserved"></div>
          </div>
          <div style="display:flex;justify-content:space-between;margin-top:8px;font-size:12px;color:var(--text-secondary)">
            <span>Свои счета раздельно · приватность сохранена</span>
            <span style="font-weight:700;color:var(--text-main)">Детали →</span>
          </div>
        </section>

        <!-- Карточка Семейная выгода (переход на S-02) -->
        <section class="card card-interactive" data-action="open-screen" data-screen="S-02">
          <div class="card-header-row">
            <span class="card-eyebrow">💎 Семейная выгода</span>
            <span class="pill pill-lime">+${fmtMoney(state.cashback.monthlyEarned + state.cashback.mgmBonus)}</span>
          </div>
          <h2 class="card-title tabular">${totalCats} общих категорий · Возвращено +${fmtMoney(state.cashback.monthlyEarned)} за месяц</h2>
          <p class="card-sub">Категории всех взрослых действуют на вашей личной карте без общего счета</p>
          <div class="mini-cat-pills">
            <span class="mini-cat-pill">⛽ АЗС 5%</span>
            <span class="mini-cat-pill">🛒 Супермаркеты 5%</span>
            <span class="mini-cat-pill">💊 Аптеки 5%</span>
            <span class="mini-cat-pill" style="background:var(--purple-bg);color:var(--purple)">+${totalCats - 3} ещё</span>
          </div>
        </section>

        <!-- Карточка Активный сбор (переход на S-03) -->
        <section class="card card-interactive" data-action="open-screen" data-screen="S-03">
          <div class="card-header-row">
            <span class="card-eyebrow">🎯 Активный сбор</span>
            <span class="pill pill-green">${state.collection.receiptAttached ? 'Отчет в чате ✓' : 'Без 115-ФЗ'}</span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px">
            <h2 class="card-title">${escapeHtml(state.collection.title)}</h2>
            <span class="tabular" style="font-size:13.5px;font-weight:700;color:var(--purple)">${collPct}%</span>
          </div>
          <p class="card-sub tabular" style="margin-bottom:10px">
            ${fmtMoney(state.collection.collected)} / ${fmtMoney(state.collection.target)} · ${state.collection.paidCount} из ${state.collection.totalCount} чел.
          </p>
          <div class="progress-track">
            <div class="progress-fill ${collPct >= 100 ? 'lime' : ''}" style="width:${collPct}%"></div>
          </div>
        </section>

        ${!is2031 ? aiCardHtml : ''}

        <!-- Быстрая кнопка приглашения -->
        <button type="button" class="btn btn-lime" data-action="open-invite">
          <span>+ Пригласить близкого в семью</span>
        </button>

        <div class="disclaimer-footer">
          Продуктовый концепт · суммы и данные условны
        </div>
      </div>
    `;
  }

  function renderS02CashbackPool() {
    const totalCats = getTotalCategoriesCount();
    const earnedPct = Math.min(100, Math.round((state.cashback.monthlyEarned / state.cashback.monthlyCap) * 100));

    return `
      <div class="screen-content">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
          <span class="pill pill-lime">Семейный режим активен</span>
          <span class="pill pill-purple tabular">${totalCats} категорий · до 5%</span>
        </div>

        <!-- 3 строки участников (или 4 после MGM-приглашения) -->
        ${state.cashback.groups.map(group => `
          <section class="pool-group-card">
            <div class="pool-owner-row">
              <span class="pool-owner-name">
                <span>${escapeHtml(group.owner)}</span>
                ${group.editable ? '<span class="pill pill-purple" style="font-size:11px;padding:3px 8px">Можно заменить</span>' : ''}
              </span>
              <span style="font-size:12px;color:var(--text-muted)">${group.categories.length} категории</span>
            </div>
            <div class="cat-grid">
              ${group.categories.map((cat, idx) => `
                <button
                  type="button"
                  class="cat-tile ${group.editable ? 'editable' : ''}"
                  data-action="${group.editable ? 'open-swap-cat' : 'cat-info'}"
                  data-cat-index="${idx}"
                  data-cat-name="${escapeHtml(cat.name)}"
                >
                  <div class="cat-tile-top">
                    <span>${cat.icon}</span>
                    <span class="cat-rate tabular">${cat.rate}%</span>
                  </div>
                  <div class="cat-name">${escapeHtml(cat.name)}${cat.partner ? ' ★' : ''}</div>
                </button>
              `).join('')}
            </div>
          </section>
        `).join('')}

        <div class="pool-funnel-arrow">
          <span>↓</span>
          <span>Объединяются без общего счета</span>
          <span>↓</span>
        </div>

        <!-- Единый блок результата -->
        <section class="card card-dark">
          <div class="card-header-row">
            <span class="pill pill-lime">На вашей личной карте</span>
            ${state.cashback.mgmBonus > 0 ? '<span class="pill pill-purple-solid">MGM +1 000 ₽ ✓</span>' : ''}
          </div>
          <h2 class="card-title tabular" style="font-size:20px;color:#fff">
            Все ${totalCats} категорий действуют на вашей личной карте
          </h2>
          <p class="card-sub">
            Каждый член семьи платит со своего счета, но получает повышенный кэшбэк по всему общему пулу.
          </p>
          <div style="margin-top:14px">
            <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px">
              <span style="color:rgba(255,255,255,0.75)">Начислено за месяц</span>
              <span class="tabular" style="font-weight:700;color:var(--lime)">+${fmtMoney(state.cashback.monthlyEarned)} / ${fmtMoney(state.cashback.monthlyCap)}</span>
            </div>
            <div class="progress-track" style="background:rgba(255,255,255,0.14)">
              <div class="progress-fill lime" style="width:${earnedPct}%"></div>
            </div>
          </div>
        </section>

        <!-- Интерактив: заменить категорию и MGM-приглашение -->
        <div class="btn-row">
          <button type="button" class="btn btn-secondary btn-sm" data-action="open-swap-cat" data-cat-index="0">
            ⇄ Заменить категорию
          </button>
        </div>

        <button
          type="button"
          class="btn ${state.cashback.mgmInvited ? 'btn-done' : 'btn-lime'}"
          data-action="simulate-mgm"
        >
          ${state.cashback.mgmInvited
            ? '✓ 4-й участник добавлен · Бонус +1 000 ₽ по MGM'
            : '+ Пригласить еще близкого (+1 000 ₽ и +3 категории)'}
        </button>

        <!-- Guardrails для стейкхолдеров -->
        <div class="guardrails-box">
          <div style="font-weight:700;color:var(--text-main);margin-bottom:4px">
            Текущие траты семьи: ${fmtMoney(state.cashback.familySpend)}/мес. — обслуживание бесплатно ✓
          </div>
          Бесплатно от 30 000 ₽ трат семьи/мес. · Потолок 5 000 ₽/мес. · Партнерские категории отмечены иконкой ★
        </div>
      </div>
    `;
  }

  function renderS03Collections() {
    const col = state.collection;
    const pct = Math.min(100, Math.round((col.collected / col.target) * 100));
    const canSimulateMore = col.collected < col.target;

    const filtered = col.participants.filter(p => {
      if (col.filter === 'paid') return p.paid;
      if (col.filter === 'unpaid') return !p.paid;
      return true;
    });

    return `
      <div class="screen-content">
        <!-- Шапка-карточка сбора с зеленым бейджем 115-ФЗ -->
        <section class="card">
          <div class="card-header-row" style="flex-wrap:wrap">
            <span class="pill pill-green">🛡️ Целевой сбор · Защита от 115-ФЗ</span>
            ${col.receiptAttached ? '<span class="pill pill-lime">Отчет отправлен в чат ✓</span>' : ''}
          </div>
          <h2 class="card-title" style="font-size:21px;margin-top:4px">${escapeHtml(col.title)}</h2>
          <p class="card-sub">
            Спецконтур для школьных и семейных сборов: переводы от других банков маркируются как целевые и не блокируют карту.
          </p>

          <div style="margin-top:16px">
            <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px">
              <span class="tabular" style="font-size:24px;font-weight:800">${fmtMoney(col.collected)}</span>
              <span class="tabular" style="font-size:14px;color:var(--text-secondary)">из ${fmtMoney(col.target)}</span>
            </div>
            <div class="progress-track" style="height:12px">
              <div class="progress-fill ${pct >= 100 ? 'lime' : ''}" style="width:${pct}%"></div>
            </div>
            <div style="display:flex;justify-content:space-between;margin-top:8px;font-size:13px;color:var(--text-secondary)">
              <span class="tabular">Сдали: <strong style="color:var(--text-main)">${col.paidCount} из ${col.totalCount} человек</strong></span>
              <span class="tabular">По ${fmtMoney(col.perPerson)}</span>
            </div>
          </div>

          <div style="display:flex;flex-direction:column;gap:8px;margin-top:16px">
            <button
              type="button"
              class="btn btn-lime"
              data-action="simulate-sbp"
              ${!canSimulateMore ? 'disabled style="opacity:0.65"' : ''}
            >
              ${canSimulateMore
                ? '⚡ Симулировать входящий перевод (+800 ₽)'
                : '🎉 Вся сумма сбора собрана!'}
            </button>

            <div class="btn-row">
              <button type="button" class="btn btn-secondary btn-sm" data-action="share-collection">
                ↗ Ссылка в чат
              </button>
              <button
                type="button"
                class="btn btn-sm ${col.receiptAttached ? 'btn-done' : 'btn-dark'}"
                data-action="attach-receipt"
              >
                ${col.receiptAttached ? '✓ Чек прикреплен' : '🧾 Прикрепить чек'}
              </button>
            </div>
          </div>
        </section>

        ${col.receiptAttached ? `
          <section class="receipt-card">
            <div>
              <div style="font-size:14px;font-weight:700;color:#15803D">Отчет отправлен в чат «3Б Родители»</div>
              <div style="font-size:12.5px;color:#166534;margin-top:2px">Чек №4829 · Флора и Книжный мир · ${fmtMoney(col.collected)}</div>
            </div>
            <button type="button" class="remind-btn" data-action="view-receipt">Чек</button>
          </section>
        ` : ''}

        <!-- Список участников -->
        <section class="card">
          <div class="card-header-row">
            <h3 class="card-title" style="font-size:16px">Участники сбора</h3>
            <span style="font-size:12px;color:var(--text-secondary)">По СБП без комиссии</span>
          </div>

          <div class="chip-row" style="margin-bottom:10px">
            <button type="button" class="chip ${col.filter === 'all' ? 'active' : ''}" data-action="col-filter" data-filter="all" style="min-height:38px;padding:6px 12px;font-size:13px">Все</button>
            <button type="button" class="chip ${col.filter === 'paid' ? 'active' : ''}" data-action="col-filter" data-filter="paid" style="min-height:38px;padding:6px 12px;font-size:13px">Сдали (${col.paidCount})</button>
            <button type="button" class="chip ${col.filter === 'unpaid' ? 'active' : ''}" data-action="col-filter" data-filter="unpaid" style="min-height:38px;padding:6px 12px;font-size:13px">Не сдали (${Math.max(0, col.totalCount - col.paidCount)})</button>
          </div>

          <div>
            ${filtered.map(p => `
              <div class="participant-row ${p.id === lastAddedParticipantId ? 'newly-added' : ''}">
                <div class="participant-left">
                  <div class="p-avatar ${p.paid ? 'paid' : ''}">${p.paid ? '✓' : escapeHtml(p.name[0])}</div>
                  <div>
                    <div class="p-name">${escapeHtml(p.name)}</div>
                    <div class="p-meta">
                      ${p.paid ? `${escapeHtml(p.bank)} · ${escapeHtml(p.via)} · ${escapeHtml(p.time)}` : 'Ожидается перевод'}
                    </div>
                  </div>
                </div>
                <div class="p-right">
                  ${p.paid
                    ? `<div class="p-amount tabular">+${fmtMoney(p.amount)}</div>`
                    : `<button type="button" class="remind-btn" data-action="remind-participant" data-name="${escapeHtml(p.name)}">Напомнить</button>`
                  }
                </div>
              </div>
            `).join('')}
          </div>
        </section>
      </div>
    `;
  }

  function renderS04FamilyShield() {
    const sh = state.shield;
    return `
      <div class="screen-content">
        <!-- Статус защиты мамы -->
        <section class="card card-dark">
          <div class="card-header-row">
            <span class="pill ${sh.active ? 'pill-lime' : 'pill-orange'}">
              ${sh.active ? '🛡️ Вторая рука 2.0 активна' : 'Защита на паузе'}
            </span>
            <span style="font-size:12px;color:rgba(255,255,255,0.65)">41-ФЗ</span>
          </div>
          <h2 class="card-title" style="color:#fff;font-size:20px">Мама, 68 лет</h2>
          <p class="card-sub">
            ${sh.attackState === 'blocked'
              ? 'Последнее событие: перехвачен и заблокирован подозрительный перевод 50 000 ₽ ✓'
              : 'Рисковые операции автоматически встают на паузу до вашего подтверждения.'}
          </p>
          <div class="btn-row" style="margin-top:14px">
            <button type="button" class="btn btn-orange btn-sm" data-action="trigger-attack">
              ⚡ Тест перехвата
            </button>
            <button type="button" class="btn btn-outline-light btn-sm" data-action="preview-mom-mode">
              👁️ Экран 65+
            </button>
          </div>
        </section>

        <!-- Блок принципа приватности -->
        <div class="privacy-banner">
          <span style="font-size:20px;line-height:1">🔒</span>
          <div>
            <strong>Принцип приватности:</strong> Вы видите только рисковые операции и согласованные задачи. Обычные покупки мамы скрыты.
          </div>
        </div>

        <!-- Ползунок порога проверки -->
        <section class="card">
          <div class="card-header-row" style="margin-bottom:4px">
            <h3 class="card-title" style="font-size:16px">Порог проверки операций</h3>
            <span class="pill pill-purple tabular" id="shield-threshold-readout">От ${fmtMoney(sh.threshold)}</span>
          </div>
          <p class="card-sub" style="margin-bottom:8px">
            Операции выше этой суммы потребуют подтверждения Хранителя
          </p>
          <div class="slider-wrap">
            <input
              type="range"
              class="otp-slider"
              id="shield-threshold-slider"
              min="5000"
              max="50000"
              step="1000"
              value="${sh.threshold}"
              aria-label="Порог проверки операций"
            >
            <div class="slider-scale tabular">
              <span>5 000 ₽</span>
              <span>25 000 ₽</span>
              <span>50 000 ₽</span>
            </div>
          </div>
        </section>

        <!-- Тумблеры защиты (41-ФЗ) -->
        <section class="card">
          <h3 class="card-title" style="font-size:16px;margin-bottom:6px">Сценарии защиты (41-ФЗ)</h3>

          <div class="toggle-row">
            <div class="toggle-info">
              <div class="toggle-title">Переводы новым получателям</div>
              <div class="toggle-desc">Пауза при переводе незнакомцу выше порога</div>
            </div>
            <button
              type="button"
              class="switch ${sh.controls.newRecipients ? 'on' : ''}"
              role="switch"
              aria-checked="${sh.controls.newRecipients}"
              data-action="toggle-shield-ctrl"
              data-key="newRecipients"
            >
              <span class="switch-track"><span class="switch-thumb"></span></span>
            </button>
          </div>

          <div class="toggle-row">
            <div class="toggle-info">
              <div class="toggle-title">Досрочное закрытие вклада</div>
              <div class="toggle-desc">Защита накоплений от социальной инженерии</div>
            </div>
            <button
              type="button"
              class="switch ${sh.controls.earlyDepositClose ? 'on' : ''}"
              role="switch"
              aria-checked="${sh.controls.earlyDepositClose}"
              data-action="toggle-shield-ctrl"
              data-key="earlyDepositClose"
            >
              <span class="switch-track"><span class="switch-thumb"></span></span>
            </button>
          </div>

          <div class="toggle-row">
            <div class="toggle-info">
              <div class="toggle-title">Заявки на кредит</div>
              <div class="toggle-desc">Блокировка оформления кредита без вашего согласия</div>
            </div>
            <button
              type="button"
              class="switch ${sh.controls.loanApplications ? 'on' : ''}"
              role="switch"
              aria-checked="${sh.controls.loanApplications}"
              data-action="toggle-shield-ctrl"
              data-key="loanApplications"
            >
              <span class="switch-track"><span class="switch-thumb"></span></span>
            </button>
          </div>
        </section>
      </div>
    `;
  }

  function renderS05SeniorMode() {
    const sh = state.shield;
    return `
      <div class="senior-screen">
        <!-- Статус сверху -->
        <section class="senior-shield-card">
          <div class="senior-shield-status">
            <span style="font-size:26px">🛡️</span>
            <span>${sh.active ? 'Защита активна · Хранитель: Анна' : 'Защита временно отключена'}</span>
          </div>
          <div class="senior-privacy-note">
            Дочь не видит ваши обычные покупки
          </div>
        </section>

        <!-- Крупный баланс -->
        <section class="senior-balance-card">
          <div class="senior-balance-label">На вашей карте ОТП</div>
          <div class="senior-balance-value tabular">${fmtMoney(sh.momBalance)}</div>
        </section>

        <!-- 3 главные крупные кнопки -->
        <button type="button" class="senior-big-btn primary" data-action="mom-pay-jkh">
          <span class="senior-big-btn-left">
            <span class="senior-btn-icon">🏠</span>
            <span>${sh.momUtilityPaid ? 'ЖКХ оплачено ✓' : 'Оплатить ЖКХ'}</span>
          </span>
          <span style="font-size:24px">→</span>
        </button>

        <button type="button" class="senior-big-btn" data-action="mom-call-daughter">
          <span class="senior-big-btn-left">
            <span class="senior-btn-icon">📞</span>
            <span>Позвонить дочери</span>
          </span>
          <span style="font-size:24px">→</span>
        </button>

        <button type="button" class="senior-big-btn help" data-action="mom-request-help">
          <span class="senior-big-btn-left">
            <span class="senior-btn-icon">🤝</span>
            <span>${sh.momHelpRequested ? 'Сигнал отправлен Анне ✓' : 'Запросить помощь'}</span>
          </span>
          <span style="font-size:24px">→</span>
        </button>

        <!-- Добровольность и прозрачность прав -->
        <button type="button" class="senior-privacy-btn" data-action="mom-privacy-settings">
          Настроить, что видит дочь
        </button>

        <div class="disclaimer-footer" style="font-size:14px">
          Упрощенный экран 65+ · без рекламы и лишних кнопок
        </div>
      </div>
    `;
  }

  function renderS06ChildContour() {
    const ch = state.child;
    const metrics = calcSmartRateMetrics();
    const goalPct = Math.min(100, Math.round((ch.goalSaved / ch.goalTarget) * 100));
    const circumference = 2 * Math.PI * 44; // r=44
    const rateFraction = Math.min(1, metrics.totalRate / 50); // scale up to 50% visual arc
    const dashOffset = circumference * (1 - rateFraction);

    // Если включена роль Ребенок (сын, 12 лет) — показываем детский интерфейс!
    if (state.role === 'child') {
      return `
        <div class="screen-content">
          <section class="card card-dark">
            <div class="card-header-row">
              <span class="pill pill-lime">Моя карта ОТП</span>
              <span style="font-size:12px;color:rgba(255,255,255,0.65)">Сын, 12 лет</span>
            </div>
            <div style="font-size:13px;color:rgba(255,255,255,0.7);margin-top:6px">Доступно на траты</div>
            <div class="tabular" style="font-size:34px;font-weight:800;letter-spacing:-0.03em;margin-top:2px">${fmtMoney(ch.balance)}</div>
            <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
              <span class="pill pill-dark">🎮 Игры: до ${fmtMoney(ch.limits.games)}</span>
              <span class="pill pill-dark">🛍️ Онлайн: до ${fmtMoney(ch.limits.online)}</span>
            </div>
          </section>

          <section class="card">
            <div class="card-header-row">
              <span class="pill pill-purple">🚲 Моя цель</span>
              <span class="pill pill-lime tabular">Ставка ${metrics.totalRate}%</span>
            </div>
            <h2 class="card-title" style="font-size:20px">${escapeHtml(ch.goalName)}</h2>
            <p class="card-sub tabular" style="margin-bottom:10px">
              Накоплено <strong style="color:var(--text-main)">${fmtMoney(ch.goalSaved)}</strong> из ${fmtMoney(ch.goalTarget)} (${goalPct}%)
            </p>
            <div class="progress-track" style="height:12px">
              <div class="progress-fill" style="width:${goalPct}%"></div>
            </div>

            <div class="smart-rate-hero">
              <div class="gauge-box">
                <svg class="gauge-svg" viewBox="0 0 100 100">
                  <circle class="gauge-bg" cx="50" cy="50" r="44"/>
                  <circle class="gauge-arc" cx="50" cy="50" r="44"
                    stroke-dasharray="${circumference.toFixed(1)}"
                    stroke-dashoffset="${dashOffset.toFixed(1)}"/>
                </svg>
                <div class="gauge-center">
                  <span class="gauge-rate tabular">${metrics.totalRate}%</span>
                  <span class="gauge-label">Умная ставка</span>
                </div>
              </div>
              <div class="smart-rate-stats">
                <div class="rate-breakdown">10% от банка + <strong>${ch.parentBonus}% от родителя</strong></div>
                <div class="rate-profit tabular">+${fmtMoney(metrics.projectedIncome)} бонусом</div>
                <div class="rate-eta">Пополняй по ${fmtMoney(ch.weeklyPlan)}/нед. — до цели ~${metrics.weeks} нед.</div>
              </div>
            </div>

            <button
              type="button"
              class="btn btn-lime"
              data-action="child-topup-goal"
              ${ch.balance < 500 || ch.goalSaved >= ch.goalTarget ? 'disabled style="opacity:0.6"' : ''}
            >
              ${ch.goalSaved >= ch.goalTarget
                ? '🎉 Цель достигнута!'
                : '⚡ Пополнить цель (+500 ₽ с карты)'}
            </button>
          </section>

          <section class="card">
            <div class="card-header-row">
              <h3 class="card-title" style="font-size:16px">Мои задания</h3>
              <span class="pill pill-purple">+${fmtMoney(ch.task.reward)}</span>
            </div>
            <div class="task-card">
              <div>
                <div style="font-size:15px;font-weight:700">${escapeHtml(ch.task.title)}</div>
                <div style="font-size:12.5px;color:var(--text-secondary);margin-top:2px">
                  ${ch.task.status === 'paid'
                    ? 'Оплачено родителем ✓'
                    : ch.task.status === 'submitted'
                      ? 'Отправлено на проверку родителю'
                      : `Награда: ${fmtMoney(ch.task.reward)}`}
                </div>
              </div>
              <button
                type="button"
                class="btn btn-sm ${ch.task.status === 'pending' ? 'btn-purple' : 'btn-done'}"
                style="width:auto;min-width:122px"
                data-action="child-submit-task"
              >
                ${ch.task.status === 'paid'
                  ? 'Получено ✓'
                  : ch.task.status === 'submitted'
                    ? 'На проверке'
                    : 'Я сделал!'}
              </button>
            </div>
          </section>
        </div>
      `;
    }

    // Вид Хранителя (родителя) для S-06
    return `
      <div class="screen-content">
        <!-- Блок «Умная ставка» -->
        <section class="card">
          <div class="card-header-row">
            <span class="pill pill-purple">✨ Умная ставка</span>
            <span class="tabular" style="font-size:13px;font-weight:700;color:var(--purple)">${goalPct}% к цели</span>
          </div>

          <h2 class="card-title" style="font-size:20px">🚲 ${escapeHtml(ch.goalName)}</h2>
          <p class="card-sub tabular" style="margin-bottom:10px">
            Накоплено <strong style="color:var(--text-main)">${fmtMoney(ch.goalSaved)}</strong> из ${fmtMoney(ch.goalTarget)}
          </p>
          <div class="progress-track" style="height:10px">
            <div class="progress-fill" style="width:${goalPct}%"></div>
          </div>

          <!-- Круговой индикатор и живой пересчет -->
          <div class="smart-rate-hero">
            <div class="gauge-box">
              <svg class="gauge-svg" viewBox="0 0 100 100">
                <circle class="gauge-bg" cx="50" cy="50" r="44"/>
                <circle class="gauge-arc" cx="50" cy="50" r="44"
                  stroke-dasharray="${circumference.toFixed(1)}"
                  stroke-dashoffset="${dashOffset.toFixed(1)}"/>
              </svg>
              <div class="gauge-center">
                <span class="gauge-rate tabular">${metrics.totalRate}%</span>
                <span class="gauge-label">итого</span>
              </div>
            </div>
            <div class="smart-rate-stats">
              <div class="rate-breakdown tabular">
                Банк <strong>${ch.baseRate}%</strong> + Вы <strong style="color:var(--purple)">+${ch.parentBonus}%</strong>
              </div>
              <div class="rate-profit tabular">Прогноз: +${fmtMoney(metrics.projectedIncome)}</div>
              <div class="rate-eta tabular">
                Банк: +${fmtMoney(metrics.bankPart)} · Вы: +${fmtMoney(metrics.parentPart)} · ~${metrics.weeks} нед.
              </div>
            </div>
          </div>

          <!-- Условие для ребенка -->
          <div style="margin-top:8px">
            <div style="font-size:13px;font-weight:700;margin-bottom:8px">Условие для ребенка (пополнение/нед.):</div>
            <div class="chip-row">
              ${[300, 500, 1000].map(val => `
                <button
                  type="button"
                  class="chip ${ch.weeklyPlan === val ? 'active' : ''}"
                  style="flex:1"
                  data-action="set-weekly-plan"
                  data-val="${val}"
                >+${fmtMoney(val)}</button>
              `).join('')}
            </div>
          </div>

          <!-- Надбавка родителя -->
          <div style="margin-top:12px">
            <div style="font-size:13px;font-weight:700;margin-bottom:8px">Надбавка родителя к базовым 10%:</div>
            <div class="chip-row">
              ${[10, 20, 30].map(bonus => `
                <button
                  type="button"
                  class="chip ${ch.parentBonus === bonus ? 'active-purple' : ''}"
                  style="flex:1"
                  data-action="set-parent-bonus"
                  data-val="${bonus}"
                >+${bonus}%</button>
              `).join('')}
            </div>
          </div>

          <div class="smart-caption">
            Дополнительный процент автоматически списывается с вашего счета при выполнении плана ребенком.
          </div>

          <button
            type="button"
            class="btn btn-sm ${ch.grandmaConnected ? 'btn-done' : 'btn-secondary'}"
            style="margin-top:12px"
            data-action="open-grandma-sheet"
          >
            ${ch.grandmaConnected
              ? '✓ Бабушка подключена к цели (подарочная ссылка)'
              : '🎁 Подключить бабушку к цели'}
          </button>
        </section>

        <!-- Блок лимитов по категориям -->
        <section class="card">
          <h3 class="card-title" style="font-size:16px;margin-bottom:10px">Лимиты по категориям (в день)</h3>

          <div style="margin-bottom:10px">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span style="font-size:14.5px;font-weight:600">🎮 Игры и развлечения</span>
              <span class="pill pill-neutral tabular" id="limit-games-readout">${fmtMoney(ch.limits.games)}</span>
            </div>
            <div class="slider-wrap">
              <input
                type="range"
                class="otp-slider"
                id="limit-games-slider"
                min="0"
                max="2000"
                step="100"
                value="${ch.limits.games}"
                aria-label="Лимит на игры и развлечения"
              >
              <div class="slider-scale tabular"><span>0 ₽</span><span>1 000 ₽</span><span>2 000 ₽</span></div>
            </div>
          </div>

          <div>
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span style="font-size:14.5px;font-weight:600">🛍️ Онлайн-покупки</span>
              <span class="pill pill-neutral tabular" id="limit-online-readout">${fmtMoney(ch.limits.online)}</span>
            </div>
            <div class="slider-wrap">
              <input
                type="range"
                class="otp-slider"
                id="limit-online-slider"
                min="0"
                max="3000"
                step="100"
                value="${ch.limits.online}"
                aria-label="Лимит на онлайн-покупки"
              >
              <div class="slider-scale tabular"><span>0 ₽</span><span>1 500 ₽</span><span>3 000 ₽</span></div>
            </div>
          </div>
        </section>

        <!-- Блок заданий -->
        <section class="card">
          <div class="card-header-row">
            <h3 class="card-title" style="font-size:16px">Задания для сына</h3>
            <span class="pill ${ch.task.status === 'paid' ? 'pill-green' : 'pill-lime'} tabular">
              ${ch.task.status === 'paid' ? 'Выполнено ✓' : fmtMoney(ch.task.reward)}
            </span>
          </div>
          <div class="task-card" style="flex-direction:column;align-items:stretch;gap:10px">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <div>
                <div style="font-size:15.5px;font-weight:700">${escapeHtml(ch.task.title)}</div>
                <div style="font-size:12.5px;color:var(--text-secondary);margin-top:2px">
                  ${ch.task.status === 'paid'
                    ? `Переведено ${fmtMoney(ch.task.reward)} на карту сына`
                    : ch.task.status === 'submitted'
                      ? 'Сын отметил задание выполненным!'
                      : `Вознаграждение: ${fmtMoney(ch.task.reward)}`}
                </div>
              </div>
              <span style="font-size:22px">${ch.task.status === 'paid' ? '✅' : '🧹'}</span>
            </div>

            <button
              type="button"
              class="btn btn-sm ${ch.task.status === 'paid' ? 'btn-done' : 'btn-lime'}"
              data-action="approve-task"
            >
              ${ch.task.status === 'paid'
                ? '✓ Подтверждено и переведено'
                : 'Подтвердить и перевести 300 ₽'}
            </button>
          </div>
        </section>
      </div>
    `;
  }

  function renderS07Radar() {
    const r = state.radar;
    const reservedSum = getReservedAmount();
    const allReserved = areAllBillsReserved();
    const currentCardAvailable = r.cardBalance - reservedSum;
    const freePct = Math.round((r.safeToSpend / r.cardBalance) * 100);

    return `
      <div class="screen-content">
        <!-- Главный блок Safe-to-Spend -->
        <section class="card card-dark">
          <div class="card-header-row">
            <span class="pill ${allReserved ? 'pill-lime' : 'pill-purple-solid'}">
              ${allReserved ? '✓ Все обязательства защищены' : `До зарплаты: ${r.daysToSalary} дней`}
            </span>
            <span style="font-size:12px;color:rgba(255,255,255,0.65)">Safe-to-Spend</span>
          </div>

          <div style="font-size:13.5px;color:rgba(255,255,255,0.75);margin-top:6px">
            Свободно до зарплаты (${r.daysToSalary} дней)
          </div>
          <div class="radar-hero-amount tabular" style="color:var(--lime)">${fmtMoney(r.safeToSpend)}</div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px;padding-top:12px;border-top:1px solid rgba(255,255,255,0.12)">
            <div>
              <div style="font-size:11.5px;color:rgba(255,255,255,0.65)">На основной карте</div>
              <div class="tabular" style="font-size:16px;font-weight:700;margin-top:2px">${fmtMoney(currentCardAvailable)}</div>
            </div>
            <div>
              <div style="font-size:11.5px;color:rgba(255,255,255,0.65)">На защищенном счете</div>
              <div class="tabular" style="font-size:16px;font-weight:700;color:var(--lime);margin-top:2px">${fmtMoney(reservedSum)}</div>
            </div>
          </div>

          <div class="safe-mini-bar" style="margin-top:12px;background:rgba(255,255,255,0.14)">
            <div class="safe-mini-free" style="flex:${freePct}"></div>
            <div class="safe-mini-reserved" style="flex:${100 - freePct}"></div>
          </div>
        </section>

        <!-- Автосбор обязательств -->
        <section class="card">
          <div class="card-header-row">
            <div>
              <h2 class="card-title" style="font-size:16.5px">Автосбор обязательств</h2>
              <p class="card-sub" style="font-size:12.5px">Данные БКИ + регулярные платежи семьи</p>
            </div>
            <span class="pill pill-purple tabular">${fmtMoney(r.totalBills)}</span>
          </div>

          <div style="margin-top:6px">
            ${r.bills.map(b => `
              <div class="bill-row" data-action="toggle-bill" data-bill-id="${b.id}" role="button" tabindex="0">
                <div class="bill-left">
                  <div class="bill-icon">${b.icon}</div>
                  <div>
                    <div class="bill-name">${escapeHtml(b.name)}</div>
                    <div class="bill-source">${escapeHtml(b.source)}</div>
                  </div>
                </div>
                <div class="bill-right">
                  <div class="bill-amount tabular">${fmtMoney(b.amount)}</div>
                  <div class="bill-status ${b.reserved ? 'reserved' : ''}">
                    ${b.reserved ? 'Зарезервировано ✓' : 'Ожидает резерва'}
                  </div>
                </div>
              </div>
            `).join('')}
          </div>

          <div style="display:flex;justify-content:space-between;padding-top:12px;margin-top:6px;border-top:1.5px solid var(--border);font-weight:700">
            <span>Итого обязательных платежей</span>
            <span class="tabular">${fmtMoney(r.totalBills)}</span>
          </div>
        </section>

        <!-- Кнопка резерва в 1 клик -->
        <button
          type="button"
          class="btn ${allReserved ? 'btn-done' : 'btn-lime'}"
          data-action="reserve-all-bills"
        >
          ${allReserved
            ? '✓ Всё зарезервировано на защищенном счете'
            : `Зарезервировать всё на защищенный счет (${fmtMoney(r.totalBills - reservedSum)})`}
        </button>

        ${allReserved ? `
          <button type="button" class="btn-ghost-link" data-action="unreserve-all-bills">
            Вернуть резерв на основную карту
          </button>
        ` : ''}
      </div>
    `;
  }

  function renderS08Autopilot2031() {
    const ap = state.autopilot;
    const doneSavings =
      (ap.actions.sweep ? 1750 : 0) +
      (ap.actions.subs ? 4800 : 0) +
      (ap.actions.tax ? 48560 : 0);

    const privacyItems = [
      { key: 'jkh', label: 'ЖКХ' },
      { key: 'groceries', label: 'Продукты' },
      { key: 'kids', label: 'Дети' },
      { key: 'personal', label: 'Личные траты' }
    ];

    return `
      <div class="screen-content">
        <!-- Блок 1: Подключенные банки семьи (Open API ЦБ РФ) -->
        <section class="card card-ai-glow" style="margin-top:2px">
          <div class="card-header-row">
            <span class="pill pill-dark">🔗 Open API ЦБ РФ</span>
            <span class="pill pill-lime tabular">
              ${doneSavings > 0 ? `Запущено +${fmtMoney(doneSavings)}` : 'Потенциал +55 110 ₽'}
            </span>
          </div>
          <h2 class="card-title" style="color:#fff;font-size:19px">Подключенные банки семьи</h2>
          <p class="card-sub" style="margin-bottom:12px">
            Кросс-банковская аналитика и управление ликвидностью в едином окне
          </p>

          <div class="bank-grid">
            ${ap.banks.map(bank => {
              let balText = bank.balance;
              if (bank.id === 'sber' && ap.actions.sweep) balText = '32 400 ₽';
              if (bank.id === 'otp' && ap.actions.sweep) balText = '220 900 ₽ (НС 14%)';
              return `
                <div class="bank-tile">
                  <div class="bank-tile-head">
                    <span class="bank-dot" style="background:${bank.accent}"></span>
                    <span class="bank-name">${escapeHtml(bank.name)}</span>
                  </div>
                  <div class="bank-role">${escapeHtml(bank.role)}</div>
                  <div class="bank-bal tabular">${escapeHtml(balText)}</div>
                </div>
              `;
            }).join('')}
          </div>
        </section>

        <!-- Интерактивный фильтр приватности -->
        <section class="card">
          <div class="card-header-row" style="margin-bottom:4px">
            <h3 class="card-title" style="font-size:16px">Фильтр приватности</h3>
            <span class="pill ${ap.privacy.personal ? 'pill-orange' : 'pill-purple'}">
              ${ap.privacy.personal ? 'Личное открыто' : 'Приватно 🔒'}
            </span>
          </div>
          <div style="font-size:13px;color:var(--text-secondary)">Показывать в общей аналитике только:</div>

          <div class="privacy-check-grid">
            ${privacyItems.map(item => {
              const checked = ap.privacy[item.key];
              const cls = item.key === 'personal' && checked
                ? 'personal-on'
                : (checked ? 'checked' : '');
              return `
                <button
                  type="button"
                  class="privacy-check-btn ${cls}"
                  data-action="toggle-privacy-filter"
                  data-key="${item.key}"
                  aria-pressed="${checked}"
                >
                  <span>${checked ? '✓' : '○'}</span>
                  <span>${item.label}</span>
                </button>
              `;
            }).join('')}
          </div>

          <div class="smart-caption" style="margin-top:12px">
            ${ap.privacy.personal
              ? '👁️ Личные покупки включены в общую семейную аналитику. Вы можете снова скрыть их в 1 клик.'
              : '🔒 Личные покупки скрыты от семьи, но участвуют в поиске налоговых вычетов.'}
          </div>
        </section>

        <!-- Блок 2: 3 проактивные карточки AI-Казначея -->
        <div style="display:flex;align-items:center;justify-content:space-between;padding:2px 4px">
          <h3 class="card-title" style="font-size:16px">AI-Казначей · Действия в 1 клик</h3>
          <span class="pill pill-purple">3 идеи</span>
        </div>

        <!-- Карточка 1: Liquidity Sweep -->
        <article class="ai-action-card ${ap.actions.sweep ? 'done' : ''}">
          <div class="card-header-row" style="margin-bottom:0">
            <span class="pill pill-purple">💸 Liquidity Sweep · Автодоход</span>
            <span class="tabular" style="font-size:13px;font-weight:800;color:#15803D">+1 750 ₽/мес</span>
          </div>
          <p class="ai-action-text">
            На карте супруги в другом банке лежит <strong>150 000 ₽ под 0%</strong>. Перевести на НС ОТП под 14% до даты ипотеки (+1 750 ₽ за месяц)?
          </p>
          <button
            type="button"
            class="btn btn-sm ${ap.actions.sweep ? 'btn-done' : 'btn-lime'}"
            data-action="ai-run"
            data-ai="sweep"
          >
            ${ap.actions.sweep ? '✓ Выполнено · Доход запущен' : 'Перевести в 1 клик'}
          </button>
        </article>

        <!-- Карточка 2: Subs Hunter -->
        <article class="ai-action-card ${ap.actions.subs ? 'done' : ''}">
          <div class="card-header-row" style="margin-bottom:0">
            <span class="pill pill-purple">🎬 Subs Hunter · Чистка дублей</span>
            <span class="tabular" style="font-size:13px;font-weight:800;color:#15803D">+4 800 ₽/год</span>
          </div>
          <p class="ai-action-text">
            Найдены <strong>2 одинаковые подписки</strong> на онлайн-кинотеатр с разных банков. Объединить в семейную и сэкономить 4 800 ₽/год?
          </p>
          <button
            type="button"
            class="btn btn-sm ${ap.actions.subs ? 'btn-done' : 'btn-dark'}"
            data-action="ai-run"
            data-ai="subs"
          >
            ${ap.actions.subs ? '✓ Объединено · Экономия 4 800 ₽/год' : 'Объединить'}
          </button>
        </article>

        <!-- Карточка 3: Tax Hunter -->
        <article class="ai-action-card ${ap.actions.tax ? 'done' : ''}">
          <div class="card-header-row" style="margin-bottom:0">
            <span class="pill pill-purple">🏛️ Tax Hunter · Налоги и 179-ФЗ</span>
            <span class="tabular" style="font-size:13px;font-weight:800;color:#15803D">+48 560 ₽</span>
          </div>
          <p class="ai-action-text">
            Найдены траты на лечение и секции (<strong>112 000 ₽</strong>) + право на семейную выплату <strong>179-ФЗ</strong>. Расчетный возврат: +48 560 ₽.
          </p>
          <button
            type="button"
            class="btn btn-sm ${ap.actions.tax ? 'btn-done' : 'btn-purple'}"
            data-action="ai-run"
            data-ai="tax"
          >
            ${ap.actions.tax ? '✓ Предзаполнено для ФНС' : 'Отправить в ФНС'}
          </button>
        </article>

        <div class="disclaimer-footer">
          Визионерский концепт 2031 · поверх Открытых API ЦБ РФ
        </div>
      </div>
    `;
  }

  // =========================================================
  // MODALS & BOTTOM SHEETS RENDERER
  // =========================================================

  function renderModal() {
    updateThemeColor();
    if (!activeModal) {
      modalHost.innerHTML = '';
      return;
    }

    // 1. Интерактивный перехват атаки на маму (S-04 / Demo Trigger)
    if (activeModal.type === 'shield-attack') {
      const step = activeModal.step;

      if (step === 'blocked') {
        modalHost.innerHTML = `
          <div class="modal-overlay fullscreen-alert">
            <div class="shield-alert-screen safe-result">
              <div>
                <div class="shield-safe-icon">🛡️</div>
                <span class="pill pill-lime">Семейный щит сработал</span>
                <h2 style="font-size:26px;font-weight:800;line-height:1.2;margin:14px 0 8px">
                  Угроза предотвращена, деньги мамы в безопасности
                </h2>
                <p style="font-size:15px;color:rgba(255,255,255,0.78);line-height:1.45">
                  Перевод 50 000 ₽ неизвестному получателю Олег К. окончательно отменен. Карта мамы остается активной для обычных покупок в магазинах и аптеках.
                </p>
                <div class="alert-detail-card">
                  <div style="font-size:13px;color:rgba(255,255,255,0.65)">Сохранено на счете мамы</div>
                  <div class="alert-amount tabular" style="color:var(--lime)">50 000 ₽</div>
                  <div style="font-size:13px;color:rgba(255,255,255,0.8)">Маме отправлено спокойное сообщение, что перевод отменен для защиты.</div>
                </div>
              </div>
              <div style="display:flex;flex-direction:column;gap:10px">
                <button type="button" class="btn btn-lime" data-action="close-shield-to-s04">
                  Перейти в Семейный щит
                </button>
                <button type="button" class="btn btn-outline-light" data-action="close-modal">
                  Закрыть
                </button>
              </div>
            </div>
          </div>
        `;
        return;
      }

      if (step === 'call') {
        modalHost.innerHTML = `
          <div class="modal-overlay fullscreen-alert">
            <div class="shield-alert-screen" style="text-align:center">
              <div style="margin-top:24px">
                <span class="pill pill-orange">Защищенный звонок</span>
                <div class="call-avatar-pulse">М</div>
                <h2 style="font-size:24px;margin:0">Мама (68 лет)</h2>
                <p style="font-size:15px;color:rgba(255,255,255,0.72);margin:6px 0 20px">Соединение... 00:08</p>
                <div class="alert-tip-box" style="text-align:left">
                  <strong>Подсказка для разговора:</strong><br>
                  Спросите маму: «Тебе сейчас кто-то звонил из "службы безопасности" или просил срочно перевести 50 000 ₽ Олегу К.?»
                </div>
              </div>
              <div style="display:flex;flex-direction:column;gap:10px">
                <button type="button" class="btn btn-danger" data-action="shield-block">
                  Завершить и заблокировать перевод
                </button>
                <button type="button" class="btn btn-outline-light" data-action="shield-back-alert">
                  Вернуться к деталям операции
                </button>
              </div>
            </div>
          </div>
        `;
        return;
      }

      if (step === 'faceid') {
        modalHost.innerHTML = `
          <div class="modal-overlay fullscreen-alert">
            <div class="shield-alert-screen safe-result" style="text-align:center;justify-content:center">
              <div class="faceid-spinner">🙂</div>
              <h2 style="font-size:22px;margin:0">Face ID подтвержден</h2>
              <p style="font-size:14.5px;color:rgba(255,255,255,0.75);margin:10px auto 24px;max-width:290px">
                Перевод 50 000 ₽ Олегу К. разрешен вами по биометрии. В живом демо вы можете сбросить сценарий кнопкой «Сбросить демо».
              </p>
              <button type="button" class="btn btn-lime" data-action="close-modal">Готово</button>
            </div>
          </div>
        `;
        return;
      }

      // Default step === 'alert'
      modalHost.innerHTML = `
        <div class="modal-overlay fullscreen-alert">
          <div class="shield-alert-screen">
            <div>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
                <span class="pill pill-orange">Семейный щит · 41-ФЗ</span>
                <button type="button" class="icon-btn" style="background:rgba(255,255,255,0.12);color:#fff" data-action="close-modal" aria-label="Свернуть">✕</button>
              </div>

              <div class="shield-pulse-icon">⚠️</div>
              <h2 style="font-size:26px;font-weight:800;line-height:1.15;margin:0">
                ⚠️ Операция мамы на паузе
              </h2>

              <div class="alert-detail-card">
                <div style="font-size:13px;color:rgba(255,255,255,0.68)">Подозрительный перевод</div>
                <div class="alert-amount tabular">50 000 ₽</div>
                <div style="font-size:14.5px;font-weight:600">Новый получатель: Олег К. (сторонний банк)</div>
                <div style="font-size:12.5px;color:var(--orange);margin-top:8px">
                  Превышен порог ${fmtMoney(state.shield.threshold)} · операция заморожена
                </div>
              </div>

              <div class="alert-tip-box">
                Рекомендуем позвонить маме и убедиться, что она не под давлением мошенников.
              </div>
            </div>

            <div style="display:flex;flex-direction:column;gap:10px;margin-top:16px">
              <button type="button" class="btn btn-danger" style="min-height:54px;font-size:16px" data-action="shield-block">
                🛡️ Заблокировать перевод
              </button>
              <button type="button" class="btn btn-outline-light" data-action="shield-call">
                📞 Позвонить маме
              </button>
              <button type="button" class="btn-ghost-link" style="color:rgba(255,255,255,0.68)" data-action="shield-faceid">
                Подтвердить по Face ID
              </button>
            </div>
          </div>
        </div>
      `;
      return;
    }

    // 2. Bottom-sheet: Пригласить близкого (+ Добавить)
    if (activeModal.type === 'invite') {
      const m = activeModal;
      const query = (m.query || '').toLowerCase();
      const contacts = PHONEBOOK_CONTACTS.filter(c =>
        c.name.toLowerCase().includes(query) ||
        c.relation.toLowerCase().includes(query) ||
        c.phone.includes(query)
      );
      const selectedRole = m.role || 'partner';
      const selectedContact = PHONEBOOK_CONTACTS.find(c => c.id === m.selectedContactId) || contacts[0] || PHONEBOOK_CONTACTS[0];

      const rolePerms = {
        partner: ['Общий пул кэшбэка (+3 категории)', 'Личные траты остаются приватными'],
        child: ['Детская карта с лимитами категорий', 'Доступна цель с «Умной ставкой»'],
        senior: ['Семейный щит (41-ФЗ) от мошенников', 'Упрощенный экран 65+ без лишних кнопок']
      };

      modalHost.innerHTML = `
        <div class="modal-overlay" data-action="backdrop-close">
          <div class="bottom-sheet" role="dialog" aria-modal="true">
            <div class="sheet-handle sheet-handle-light"></div>
            <div class="sheet-header">
              <h2 class="sheet-title">Пригласить близкого</h2>
              <button type="button" class="sheet-close-btn" data-action="close-modal" aria-label="Закрыть">✕</button>
            </div>

            <input
              type="text"
              class="search-input"
              id="invite-search-input"
              placeholder="Поиск из телефонной книги или номер..."
              value="${escapeHtml(m.query || '')}"
            >

            <div>
              <div style="font-size:13px;font-weight:700;margin-bottom:8px">Роль в семье:</div>
              <div class="chip-row">
                <button type="button" class="chip ${selectedRole === 'partner' ? 'active' : ''}" style="flex:1;font-size:13px" data-action="invite-role" data-role="partner">Супруг/Партнер</button>
                <button type="button" class="chip ${selectedRole === 'child' ? 'active' : ''}" style="flex:1;font-size:13px" data-action="invite-role" data-role="child">Ребенок 6–14</button>
                <button type="button" class="chip ${selectedRole === 'senior' ? 'active' : ''}" style="flex:1;font-size:13px" data-action="invite-role" data-role="senior">Родитель 65+</button>
              </div>
            </div>

            <div style="display:flex;flex-direction:column;gap:8px">
              ${contacts.map(c => `
                <div class="contact-row ${selectedContact && selectedContact.id === c.id ? 'selected' : ''}" data-action="invite-pick-contact" data-contact-id="${c.id}">
                  <div style="display:flex;align-items:center;gap:10px">
                    <div class="p-avatar" style="background:${c.color};color:#fff">${escapeHtml(c.avatar)}</div>
                    <div>
                      <div style="font-size:14.5px;font-weight:700">${escapeHtml(c.name)} <span style="font-weight:500;color:var(--text-secondary)">· ${escapeHtml(c.relation)}</span></div>
                      <div style="font-size:12px;color:var(--text-secondary)">${escapeHtml(c.phone)} ${c.isClient ? '· Клиент ОТП' : '· Выпуск карты по номеру'}</div>
                    </div>
                  </div>
                  <span style="font-weight:700">${selectedContact && selectedContact.id === c.id ? '✓' : ''}</span>
                </div>
              `).join('')}
            </div>

            <div class="smart-caption" style="margin-top:0">
              <strong>Базовые права до выпуска карты:</strong><br>
              • ${rolePerms[selectedRole][0]}<br>
              • ${rolePerms[selectedRole][1]}
            </div>

            <button type="button" class="btn btn-lime" data-action="confirm-invite" data-contact-id="${selectedContact ? selectedContact.id : ''}">
              Пригласить ${selectedContact ? escapeHtml(selectedContact.name) : 'близкого'}
            </button>
          </div>
        </div>
      `;
      const inputEl = document.getElementById('invite-search-input');
      if (inputEl) {
        inputEl.addEventListener('input', (e) => {
          activeModal.query = e.target.value;
          const pos = e.target.selectionStart;
          renderModal();
          const newInput = document.getElementById('invite-search-input');
          if (newInput) {
            newInput.focus();
            newInput.setSelectionRange(pos, pos);
          }
        });
      }
      return;
    }

    // 3. Bottom-sheet: Заменить свою категорию кэшбэка (S-02)
    if (activeModal.type === 'swap-cat') {
      const idx = activeModal.index || 0;
      const myCats = state.cashback.groups[0].categories;
      const currentIds = new Set(myCats.map(c => c.id));
      const targetCat = myCats[idx];

      modalHost.innerHTML = `
        <div class="modal-overlay" data-action="backdrop-close">
          <div class="bottom-sheet" role="dialog" aria-modal="true">
            <div class="sheet-handle sheet-handle-light"></div>
            <div class="sheet-header">
              <h2 class="sheet-title">Заменить «${escapeHtml(targetCat.name)}»</h2>
              <button type="button" class="sheet-close-btn" data-action="close-modal" aria-label="Закрыть">✕</button>
            </div>
            <p class="card-sub" style="margin-top:-6px">Новая категория сразу заработает у всех участников семьи.</p>
            <div class="cat-grid">
              ${CATEGORY_CATALOG.map(cat => {
                const isSelected = currentIds.has(cat.id);
                return `
                  <button
                    type="button"
                    class="cat-tile ${isSelected ? 'editable' : ''}"
                    data-action="apply-swap-cat"
                    data-cat-id="${cat.id}"
                    data-cat-index="${idx}"
                    style="${isSelected ? 'border-color:var(--bg-dark);background:var(--lime-soft)' : ''}"
                  >
                    <div class="cat-tile-top">
                      <span>${cat.icon}</span>
                      <span class="cat-rate tabular">${cat.rate}%</span>
                    </div>
                    <div class="cat-name">${escapeHtml(cat.name)}${cat.partner ? ' ★' : ''}</div>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      `;
      return;
    }

    // 4. Bottom-sheet: Подключить бабушку к цели (S-06)
    if (activeModal.type === 'grandma') {
      modalHost.innerHTML = `
        <div class="modal-overlay" data-action="backdrop-close">
          <div class="bottom-sheet" role="dialog" aria-modal="true">
            <div class="sheet-handle sheet-handle-light"></div>
            <div class="sheet-header">
              <h2 class="sheet-title">🎁 Подключить бабушку</h2>
              <button type="button" class="sheet-close-btn" data-action="close-modal" aria-label="Закрыть">✕</button>
            </div>
            <p class="card-sub" style="margin-top:-4px">
              Отправьте бабушке подарочную ссылку на цель «${escapeHtml(state.child.goalName)}». Она сможет пополнять копилку внука в 1 клик без комиссии.
            </p>
            <div class="card" style="background:var(--bg-surface)">
              <div style="font-size:12px;color:var(--text-secondary)">Персональная ссылка для подарка</div>
              <div style="font-size:14px;font-weight:700;margin-top:4px;word-break:break-all">otpbank.ru/family/gift/velosiped-3b</div>
            </div>
            <button type="button" class="btn btn-lime" data-action="confirm-grandma-link">
              Отправить ссылку бабушке
            </button>
            <button type="button" class="btn btn-secondary" data-action="simulate-grandma-gift">
              ✨ Симулировать подарок от бабушки (+1 000 ₽)
            </button>
          </div>
        </div>
      `;
      return;
    }

    // 5. Bottom-sheet: Настройки и действия Мамы 65+ (S-05)
    if (activeModal.type === 'mom-jkh') {
      modalHost.innerHTML = `
        <div class="modal-overlay" data-action="backdrop-close">
          <div class="bottom-sheet" role="dialog" aria-modal="true">
            <div class="sheet-handle sheet-handle-light"></div>
            <div class="sheet-header">
              <h2 class="sheet-title" style="font-size:22px">🏠 Оплата ЖКХ</h2>
              <button type="button" class="sheet-close-btn" data-action="close-modal" aria-label="Закрыть">✕</button>
            </div>
            <div style="font-size:18px;line-height:1.45">
              Начисление за декабрь по вашему адресу:<br>
              <strong style="font-size:26px" class="tabular">4 850 ₽</strong><br>
              <span style="color:var(--text-secondary);font-size:16px">ЕПД + Мосэнергосбыт · без комиссии</span>
            </div>
            <button type="button" class="btn btn-lime" style="min-height:60px;font-size:19px" data-action="confirm-mom-jkh">
              Оплатить 4 850 ₽
            </button>
          </div>
        </div>
      `;
      return;
    }

    if (activeModal.type === 'mom-call') {
      modalHost.innerHTML = `
        <div class="modal-overlay fullscreen-alert">
          <div class="shield-alert-screen safe-result" style="text-align:center">
            <div style="margin-top:36px">
              <div class="call-avatar-pulse" style="background:var(--lime);color:var(--bg-dark)">А</div>
              <h2 style="font-size:28px;margin:0">Звоним Анне...</h2>
              <p style="font-size:19px;color:rgba(255,255,255,0.78);margin-top:10px">Дочь · Хранитель семьи</p>
            </div>
            <button type="button" class="btn btn-danger" style="min-height:64px;font-size:20px" data-action="close-modal">
              Завершить звонок
            </button>
          </div>
        </div>
      `;
      return;
    }

    if (activeModal.type === 'mom-privacy') {
      modalHost.innerHTML = `
        <div class="modal-overlay" data-action="backdrop-close">
          <div class="bottom-sheet" role="dialog" aria-modal="true">
            <div class="sheet-handle sheet-handle-light"></div>
            <div class="sheet-header">
              <h2 class="sheet-title" style="font-size:21px">Что видит дочь (Анна)</h2>
              <button type="button" class="sheet-close-btn" data-action="close-modal" aria-label="Закрыть">✕</button>
            </div>
            <div style="font-size:18px;line-height:1.45;display:flex;flex-direction:column;gap:10px">
              <div style="padding:12px;border-radius:16px;background:var(--green-bg);color:#14532D">
                <strong>СКРЫТО от дочери:</strong><br>
                Ваши обычные покупки в магазинах, аптеках и кафе.
              </div>
              <div style="padding:12px;border-radius:16px;background:var(--bg-surface)">
                <strong>Анна помогает проверять:</strong><br>
                Переводы незнакомым людям от ${fmtMoney(state.shield.threshold)} и заявки на кредит.
              </div>
            </div>
            <button
              type="button"
              class="btn ${state.shield.active ? 'btn-secondary' : 'btn-lime'}"
              style="min-height:58px;font-size:18px"
              data-action="mom-toggle-consent"
            >
              ${state.shield.active ? 'Отозвать согласие в 1 клик' : 'Включить защиту обратно'}
            </button>
          </div>
        </div>
      `;
      return;
    }
  }

  // =========================================================
  // MASTER RENDER
  // =========================================================

  function render() {
    updateThemeColor();
    renderHeader();
    renderTabbar();

    screenScroll.classList.toggle('bg-white-mode', state.role === 'senior');
    screenScroll.classList.toggle('bg-dark-top', state.role === 'guardian' && state.screen === 'S-08');

    let html = '';
    if (state.role === 'senior') {
      html = renderS05SeniorMode();
    } else if (state.role === 'child') {
      html = renderS06ChildContour();
    } else {
      switch (state.screen) {
        case 'S-01': html = renderS01Hub(); break;
        case 'S-02': html = renderS02CashbackPool(); break;
        case 'S-03': html = renderS03Collections(); break;
        case 'S-04': html = renderS04FamilyShield(); break;
        case 'S-06': html = renderS06ChildContour(); break;
        case 'S-07': html = renderS07Radar(); break;
        case 'S-08': html = renderS08Autopilot2031(); break;
        default: html = renderS01Hub();
      }
    }

    screenScroll.innerHTML = html;
    bindLiveSliders();
    renderModal();
    renderDemoControls();
  }

  // =========================================================
  // LIVE SLIDERS (Без перерисовки DOM во время движения пальца!)
  // =========================================================

  function bindLiveSliders() {
    const shieldSlider = document.getElementById('shield-threshold-slider');
    if (shieldSlider) {
      shieldSlider.addEventListener('input', (e) => {
        const val = Number(e.target.value);
        state.shield.threshold = val;
        const readout = document.getElementById('shield-threshold-readout');
        if (readout) readout.textContent = `От ${fmtMoney(val)}`;
      });
    }

    const gamesSlider = document.getElementById('limit-games-slider');
    if (gamesSlider) {
      gamesSlider.addEventListener('input', (e) => {
        const val = Number(e.target.value);
        state.child.limits.games = val;
        const readout = document.getElementById('limit-games-readout');
        if (readout) readout.textContent = fmtMoney(val);
      });
    }

    const onlineSlider = document.getElementById('limit-online-slider');
    if (onlineSlider) {
      onlineSlider.addEventListener('input', (e) => {
        const val = Number(e.target.value);
        state.child.limits.online = val;
        const readout = document.getElementById('limit-online-readout');
        if (readout) readout.textContent = fmtMoney(val);
      });
    }
  }

  // =========================================================
  // LONG-PRESS ON OTP LOGO (Mobile Demo Trigger)
  // =========================================================

  function bindLogoLongPress() {
    const logoBtn = document.getElementById('otp-logo-btn');
    if (!logoBtn || isCleanMode) return;

    let timer = null;
    const start = () => {
      timer = setTimeout(() => {
        openDemoSheet();
      }, 550);
    };
    const cancel = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };
    logoBtn.addEventListener('touchstart', start, { passive: true });
    logoBtn.addEventListener('touchend', cancel);
    logoBtn.addEventListener('touchmove', cancel);
    logoBtn.addEventListener('mousedown', start);
    logoBtn.addEventListener('mouseup', cancel);
    logoBtn.addEventListener('mouseleave', cancel);
  }

  // =========================================================
  // GLOBAL CLICK DELEGATION (Ни одной «мертвой» кнопки!)
  // =========================================================

  function handleAction(action, target) {
    switch (action) {
      // Demo controls
      case 'set-role':
        switchRole(target.dataset.role);
        break;
      case 'trigger-attack':
        triggerMomAttack();
        break;
      case 'toggle-horizon':
        toggleHorizon();
        break;
      case 'reset-demo':
        resetDemo();
        break;
      case 'quick-screen': {
        const scr = target.dataset.screen;
        closeDemoSheet();
        if (scr === 'S-05') {
          switchRole('senior');
        } else {
          state.role = 'guardian';
          if (scr === 'S-08') state.horizon = '2031';
          navigateTo(scr);
        }
        break;
      }
      case 'close-demo-sheet':
        closeDemoSheet();
        break;

      // Navigation & Header
      case 'open-screen':
        navigateTo(target.dataset.screen);
        break;
      case 'go-home':
        navigateTo('S-01');
        break;
      case 'tab-click': {
        const tab = target.dataset.tab;
        if (tab === 'family') {
          navigateTo('S-01');
        } else {
          const tabMsg = {
            home: 'В целевом продукте здесь открывается экран «Главная» с вашими личными счетами',
            payments: 'В целевом продукте здесь открывается раздел «Платежи и переводы»',
            history: 'В целевом продукте здесь открывается история личных операций',
            more: 'В целевом продукте здесь открываются сервисы и настройки приложения'
          };
          showToast(tabMsg[tab] || 'Раздел доступен в целевом приложении');
        }
        break;
      }
      case 'header-bell':
        showToast(
          state.shield.attackState === 'blocked'
            ? 'Уведомлений нет · угроза по карте мамы предотвращена ✓'
            : 'У вас 1 напоминание: сбор «Подарок учителю 3Б» открыт'
        );
        break;
      case 'header-profile':
        showToast('Профиль Хранителя: Анна · личные счета отделены от семейных');
        break;
      case 'screen-help':
        showToast('Продуктовый концепт «ОТП Семья» · все действия кликабельны');
        break;

      // S-01 Invite Sheet
      case 'open-invite':
        activeModal = { type: 'invite', role: 'partner', query: '', selectedContactId: PHONEBOOK_CONTACTS[0].id };
        renderModal();
        break;
      case 'invite-role':
        if (activeModal && activeModal.type === 'invite') {
          activeModal.role = target.dataset.role;
          renderModal();
        }
        break;
      case 'invite-pick-contact':
        if (activeModal && activeModal.type === 'invite') {
          activeModal.selectedContactId = target.dataset.contactId;
          renderModal();
        }
        break;
      case 'confirm-invite': {
        const cid = target.dataset.contactId;
        const contact = PHONEBOOK_CONTACTS.find(c => c.id === cid) || PHONEBOOK_CONTACTS[0];
        const role = (activeModal && activeModal.role) || 'partner';
        const already = state.members.some(m => m.id === `invited-${contact.id}`);
        if (!already) {
          const roleSub = {
            partner: 'Приглашен · +3 категории',
            child: 'Карта выпускается',
            senior: 'Щит 41-ФЗ готов'
          };
          state.members.push({
            id: `invited-${contact.id}`,
            name: contact.relation,
            subtitle: roleSub[role],
            avatar: contact.avatar,
            avatarBg: contact.color,
            avatarColor: '#FFFFFF',
            targetScreen: role === 'child' ? 'S-06' : role === 'senior' ? 'S-04' : 'S-02',
            badge: role === 'partner' ? '+3' : '✓'
          });
        }
        activeModal = null;
        render();
        showToast(`Приглашение отправлено (${contact.name}) · выпуск карты по номеру телефона`, 'lime');
        break;
      }

      // S-02 Cashback Pool
      case 'open-swap-cat':
        activeModal = { type: 'swap-cat', index: Number(target.dataset.catIndex || 0) };
        renderModal();
        break;
      case 'apply-swap-cat': {
        const idx = Number(target.dataset.catIndex || 0);
        const catId = target.dataset.catId;
        const picked = CATEGORY_CATALOG.find(c => c.id === catId);
        if (picked) {
          const myCats = state.cashback.groups[0].categories;
          const dupIdx = myCats.findIndex(c => c.id === picked.id);
          if (dupIdx !== -1 && dupIdx !== idx) {
            showToast(`Категория «${picked.name}» уже выбрана в вашем слоте`);
          } else {
            myCats[idx] = { ...picked };
            activeModal = null;
            render();
            showToast(`Категория обновлена на «${picked.name} ${picked.rate}%»`, 'lime');
          }
        }
        break;
      }
      case 'cat-info':
        showToast(`Категория «${target.dataset.catName}» подключена от близкого и действует на вашей карте`);
        break;
      case 'simulate-mgm':
        if (state.cashback.mgmInvited) {
          showToast('4-й участник уже в пуле · бонус +1 000 ₽ по MGM начислен');
        } else {
          state.cashback.mgmInvited = true;
          state.cashback.mgmBonus = 1000;
          state.cashback.groups.push({
            ownerId: 'brother',
            owner: 'Брат (Дмитрий)',
            editable: false,
            categories: [
              { id: 'elec', name: 'Электроника', rate: 5, partner: true, icon: '🎧' },
              { id: 'sport2', name: 'Спорттовары', rate: 5, partner: false, icon: '🏃' },
              { id: 'cafe', name: 'Кафе', rate: 5, partner: false, icon: '☕' }
            ]
          });
          if (!state.members.some(m => m.id === 'brother-mgm')) {
            state.members.push({
              id: 'brother-mgm',
              name: 'Брат',
              subtitle: 'Пул кэшбэка (+3)',
              avatar: 'Д',
              avatarBg: '#0D0E10',
              avatarColor: '#C1FF05',
              targetScreen: 'S-02',
              badge: '+3'
            });
          }
          render();
          showToast('Бонус +1 000 ₽ по MGM начислен · теперь 12 общих категорий!', 'lime');
        }
        break;

      // S-03 Collections
      case 'simulate-sbp': {
        const col = state.collection;
        if (col.collected >= col.target) return;
        const incoming = INCOMING_SBP_POOL[col.sbpCursor % INCOMING_SBP_POOL.length];
        col.sbpCursor += 1;
        col.collected = Math.min(col.target, col.collected + incoming.amount);
        col.paidCount = Math.min(col.totalCount, col.paidCount + 1);

        // Обновляем существующего не сдавшего или добавляем сверху
        const unpaidIdx = col.participants.findIndex(p => !p.paid);
        const newId = `sbp-${Date.now()}`;
        if (unpaidIdx !== -1) {
          const person = col.participants.splice(unpaidIdx, 1)[0];
          col.participants.unshift({
            id: newId,
            name: person.name,
            paid: true,
            amount: incoming.amount,
            bank: incoming.bank,
            via: 'СБП',
            time: 'Только что'
          });
        } else {
          col.participants.unshift({
            id: newId,
            name: incoming.name,
            paid: true,
            amount: incoming.amount,
            bank: incoming.bank,
            via: 'СБП',
            time: 'Только что'
          });
        }
        lastAddedParticipantId = newId;
        render();
        showToast(`Входящий перевод +${fmtMoney(incoming.amount)} (${incoming.bank} · СБП) зачислен`, 'lime');
        break;
      }
      case 'share-collection':
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText('https://otpbank.ru/family/sbor/3b-teacher').catch(() => {});
        }
        showToast('Ссылка на сбор скопирована для отправки в чат «3Б Родители»');
        break;
      case 'attach-receipt':
        state.collection.receiptAttached = true;
        render();
        showToast('Чек прикреплен · статус изменен на «Отчет отправлен в чат»', 'lime');
        break;
      case 'view-receipt':
        showToast('Чек №4829 проверен ФНС · доступен всем участникам сбора');
        break;
      case 'col-filter':
        state.collection.filter = target.dataset.filter;
        render();
        break;
      case 'remind-participant':
        showToast(`Мягкое напоминание со ссылкой СБП отправлено (${target.dataset.name})`);
        break;

      // S-04 Family Shield & Intercept
      case 'toggle-shield-ctrl': {
        const key = target.dataset.key;
        state.shield.controls[key] = !state.shield.controls[key];
        render();
        showToast(state.shield.controls[key] ? 'Правило защиты 41-ФЗ включено' : 'Правило защиты временно отключено');
        break;
      }
      case 'preview-mom-mode':
        switchRole('senior');
        break;
      case 'shield-block':
        state.shield.attackState = 'blocked';
        activeModal = { type: 'shield-attack', step: 'blocked' };
        render();
        break;
      case 'shield-call':
        activeModal = { type: 'shield-attack', step: 'call' };
        renderModal();
        break;
      case 'shield-back-alert':
        activeModal = { type: 'shield-attack', step: 'alert' };
        renderModal();
        break;
      case 'shield-faceid':
        state.shield.attackState = 'confirmed';
        activeModal = { type: 'shield-attack', step: 'faceid' };
        renderModal();
        break;
      case 'close-shield-to-s04':
        activeModal = null;
        navigateTo('S-04');
        showToast('Перевод 50 000 ₽ заблокирован · деньги мамы в безопасности', 'lime');
        break;

      // S-05 Senior Mode (Mom 65+)
      case 'mom-pay-jkh':
        if (state.shield.momUtilityPaid) {
          showToast('Счет за ЖКХ за декабрь уже оплачен ✓');
        } else {
          activeModal = { type: 'mom-jkh' };
          renderModal();
        }
        break;
      case 'confirm-mom-jkh':
        state.shield.momUtilityPaid = true;
        state.shield.momBalance = Math.max(0, state.shield.momBalance - 4850);
        activeModal = null;
        render();
        showToast('ЖКХ успешно оплачено (4 850 ₽) ✓', 'lime');
        break;
      case 'mom-call-daughter':
        activeModal = { type: 'mom-call' };
        renderModal();
        break;
      case 'mom-request-help':
        state.shield.momHelpRequested = true;
        render();
        showToast('Сигнал отправлен Анне — она скоро свяжется с вами', 'lime');
        break;
      case 'mom-privacy-settings':
        activeModal = { type: 'mom-privacy' };
        renderModal();
        break;
      case 'mom-toggle-consent':
        state.shield.active = !state.shield.active;
        activeModal = null;
        render();
        showToast(state.shield.active ? 'Семейный щит снова активен ✓' : 'Вы отозвали доступ Хранителя в 1 клик');
        break;

      // S-06 Child Contour & Smart Rate
      case 'set-weekly-plan':
        state.child.weeklyPlan = Number(target.dataset.val);
        render();
        break;
      case 'set-parent-bonus':
        state.child.parentBonus = Number(target.dataset.val);
        render();
        break;
      case 'open-grandma-sheet':
        activeModal = { type: 'grandma' };
        renderModal();
        break;
      case 'confirm-grandma-link':
        state.child.grandmaConnected = true;
        activeModal = null;
        render();
        showToast('Подарочная ссылка отправлена бабушке ✓', 'lime');
        break;
      case 'simulate-grandma-gift':
        state.child.grandmaConnected = true;
        state.child.goalSaved = Math.min(state.child.goalTarget, state.child.goalSaved + 1000);
        activeModal = null;
        render();
        showToast('Бабушка пополнила цель «Велосипед мечты» на +1 000 ₽!', 'lime');
        break;
      case 'approve-task':
        if (state.child.task.status === 'paid') {
          showToast('Награда 300 ₽ уже переведена на карту сына');
        } else {
          state.child.task.status = 'paid';
          state.child.balance += state.child.task.reward;
          render();
          showToast(`Задание подтверждено · +${fmtMoney(state.child.task.reward)} переведены сыну`, 'lime');
        }
        break;
      case 'child-topup-goal':
        if (state.child.balance >= 500 && state.child.goalSaved < state.child.goalTarget) {
          state.child.balance -= 500;
          state.child.goalSaved = Math.min(state.child.goalTarget, state.child.goalSaved + 500);
          render();
          showToast('Круто! +500 ₽ добавлены в цель «Велосипед мечты»', 'lime');
        }
        break;
      case 'child-submit-task':
        if (state.child.task.status === 'pending') {
          state.child.task.status = 'submitted';
          render();
          showToast('Отправлено родителю на проверку! Ждем +300 ₽', 'lime');
        } else if (state.child.task.status === 'submitted') {
          showToast('Родитель скоро проверит и переведет 300 ₽');
        } else {
          showToast('Задание уже выполнено и оплачено ✓');
        }
        break;

      // S-07 Safe-to-Spend Radar
      case 'toggle-bill': {
        const bid = target.dataset.billId;
        const bill = state.radar.bills.find(b => b.id === bid);
        if (bill) {
          bill.reserved = !bill.reserved;
          render();
          showToast(bill.reserved
            ? `«${bill.name}» (${fmtMoney(bill.amount)}) зарезервировано ✓`
            : `Резерв для «${bill.name}» снят`);
        }
        break;
      }
      case 'reserve-all-bills':
        state.radar.bills.forEach(b => { b.reserved = true; });
        render();
        showToast('Все 4 платежа (42 500 ₽) перенесены на защищенный счет ✓', 'lime');
        break;
      case 'unreserve-all-bills':
        state.radar.bills.forEach(b => { b.reserved = false; });
        render();
        showToast('Резерв возвращен на основную карту');
        break;

      // S-08 Autopilot 2031
      case 'toggle-privacy-filter': {
        const key = target.dataset.key;
        state.autopilot.privacy[key] = !state.autopilot.privacy[key];
        render();
        break;
      }
      case 'ai-run': {
        const aiKey = target.dataset.ai;
        if (state.autopilot.actions[aiKey]) {
          showToast('Действие AI-Казначея уже выполнено ✓');
        } else {
          state.autopilot.actions[aiKey] = true;
          render();
          const msgs = {
            sweep: '150 000 ₽ переведены на НС ОТП под 14% · доход запущен ✓',
            subs: 'Дубль подписки отключен · экономия 4 800 ₽/год ✓',
            tax: 'Декларация на вычет +48 560 ₽ (вкл. 179-ФЗ) предзаполнена для ФНС ✓'
          };
          showToast(msgs[aiKey], 'lime');
        }
        break;
      }

      // Modal close
      case 'close-modal':
        activeModal = null;
        render();
        break;
      case 'backdrop-close':
        if (target === eventCurrentTarget) {
          activeModal = null;
          render();
        }
        break;
    }
  }

  let eventCurrentTarget = null;

  document.addEventListener('click', (e) => {
    const actionEl = e.target.closest('[data-action]');
    if (!actionEl) return;

    const action = actionEl.dataset.action;
    if (action === 'backdrop-close' && e.target !== actionEl) {
      return;
    }
    eventCurrentTarget = actionEl;
    handleAction(action, actionEl);
  });

  // Mobile Demo FAB & Sheet Backdrop
  if (mobileDemoFab && !isCleanMode) {
    mobileDemoFab.addEventListener('click', openDemoSheet);
  }
  if (demoSheetBackdrop) {
    demoSheetBackdrop.addEventListener('click', (e) => {
      if (e.target === demoSheetBackdrop) closeDemoSheet();
    });
  }

  // Initial Render
  render();
})();
