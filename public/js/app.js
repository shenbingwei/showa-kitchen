import { api } from './api.js';
import {
  esc,
  renderEnamelPotSvg,
  scaleAmountLabel,
  formatTimerClock,
  playTimerChime,
  renderDishVisual,
  renderRecipeCard,
} from './components.js';
import { generateShowaShoppingCardBlob } from './shopping-card.js';

const MOOD_PRESETS = [
  { key: '下班快手', emoji: '⚡', desc: '20～25 分鐘輕鬆開飯' },
  { key: '清爽無負擔', emoji: '🥗', desc: '清淡少油、解膩舒爽' },
  { key: '開胃下飯', emoji: '🍚', desc: '香濃鹹香白飯小偷' },
  { key: '暖胃湯品', emoji: '🍲', desc: '熱湯鍋物溫暖身心' },
  { key: '微辣過癮', emoji: '🌶️', desc: '酸辣微麻提振食慾' },
  { key: '懷舊古早味', emoji: '🏮', desc: '經典台日昭和媽媽味' },
  { key: '一個人吃', emoji: '🥢', desc: '份量剛好不浪費' },
  { key: '聚餐宴客', emoji: '🎉', desc: '親友團圓上桌有面子' },
];

const WEEK_DAYS = [
  { key: 'mon', label: '星期一' },
  { key: 'tue', label: '星期二' },
  { key: 'wed', label: '星期三' },
  { key: 'thu', label: '星期四' },
  { key: 'fri', label: '星期五' },
  { key: 'sat', label: '星期六' },
  { key: 'sun', label: '星期日' },
];

const PANTRY_CATEGORIES = ['全部', '肉類', '海鮮', '蔬菜菇類', '蛋豆乳品', '主食乾貨', '常備調味料'];

const state = {
  tab: 'recipes', // recipes | pantry | mood | ai | menu
  recipes: [],
  catalog: [],
  pantry: [],
  pantryRecommendations: [],
  holidayData: null,
  selectedHolidayId: '',
  menuItems: [],
  shopping: { totalItems: 0, needToBuyCount: 0, stockedCount: 0, toBuy: [], stocked: [] },

  // Filters
  searchQuery: '',
  filterCuisine: '全部',
  filterSpiciness: '全部',
  filterRichness: '全部',
  filterMaxTime: 0,
  filterHoliday: '',
  favoriteOnly: false,

  // Pantry view
  pantryCat: '全部',
  pantrySearch: '',

  // Mood view
  moodSelected: [],
  moodCuisine: '全部',
  moodSpiciness: '全部',
  moodRichness: '全部',
  moodMaxTime: 0,

  // AI view
  aiMessages: [
    {
      role: 'assistant',
      content:
        '歡迎來到昭和の台所！今天想煮點什麼呢？\n可以直接打字告訴我您現在的心情、想吃的菜系、辣度或冰箱剩餘食材，或是點下方快捷選項開始對話喔！',
      recommendations: [],
      quickReplies: [
        '今天下班很累，想吃 20 分鐘不辣快手菜',
        '想吃泰式但不辣、清淡一點的料理',
        '天冷想喝暖胃熱湯或日式鍋物',
        '優先推薦能用我冰箱現有食材煮的菜',
      ],
    },
  ],
  aiLoading: false,
  aiSettingsOpen: false,
  aiSettings: { provider: 'builtin', model: '', hasApiKey: false },

  // Menu & Shopping view
  menuSubTab: 'list', // list | weekly
  editingPartialKey: null,

  // Recipe Detail Modal
  activeRecipe: null,
  detailServings: 2,
  detailDoneSteps: new Set(),
  detailTimers: {}, // stepIdx -> { remaining, running, total }
  detailPlanDay: 'unassigned',
  detailPlanSlot: 'dinner',

  // Custom Recipe Modal
  customModalOpen: false,
  customForm: null,

  // PWA
  deferredInstallPrompt: null,
  pwaDismissed: false,
  isIosSafari: false,
  isStandalone: false,

  toast: '',
};

let timerInterval = null;
let toastTimeout = null;

function showToast(msg) {
  state.toast = msg;
  const existing = document.getElementById('toast-box');
  if (existing) existing.remove();
  const el = document.createElement('div');
  el.id = 'toast-box';
  el.className = 'toast-msg';
  el.textContent = msg;
  document.body.appendChild(el);
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    el.remove();
    state.toast = '';
  }, 2600);
}

function getFilteredRecipes() {
  const q = state.searchQuery.trim().toLowerCase();
  return state.recipes.filter((r) => {
    if (state.favoriteOnly && !r.isFavorite) return false;
    if (state.filterCuisine !== '全部' && r.cuisine !== state.filterCuisine) return false;
    if (state.filterSpiciness !== '全部' && r.spiciness !== state.filterSpiciness) return false;
    if (state.filterRichness !== '全部' && r.richness !== state.filterRichness) return false;
    if (state.filterMaxTime > 0 && r.cookTime > state.filterMaxTime) return false;
    if (state.filterHoliday && !r.holidayTags.includes(state.filterHoliday)) return false;
    if (q) {
      const hay = [
        r.title,
        r.description,
        r.cuisine,
        r.category,
        ...r.moodTags,
        ...r.ingredients.map((i) => i.name),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function getMoodFilteredRecipes() {
  return state.recipes.filter((r) => {
    if (state.moodCuisine !== '全部' && r.cuisine !== state.moodCuisine) return false;
    if (state.moodSpiciness !== '全部' && r.spiciness !== state.moodSpiciness) return false;
    if (state.moodRichness !== '全部' && r.richness !== state.moodRichness) return false;
    if (state.moodMaxTime > 0 && r.cookTime > state.moodMaxTime) return false;
    if (state.moodSelected.length > 0) {
      const hasAll = state.moodSelected.every((m) => r.moodTags.includes(m));
      if (!hasAll) return false;
    }
    return true;
  });
}

function createEmptyCustomForm() {
  return {
    title: '',
    cuisine: '台式',
    category: '家常主菜',
    description: '',
    cookTime: 25,
    difficulty: '簡單',
    baseServings: 2,
    spiciness: '不辣',
    richness: '適中',
    moodTags: ['懷舊古早味'],
    imageUrl: '',
    uploading: false,
    ingredients: [
      { name: '雞蛋', emoji: '🥚', amount: 2, unit: '顆' },
      { name: '青蔥', emoji: '🌿', amount: 1, unit: '支' },
    ],
    seasonings: [{ name: '醬油', emoji: '🥢', amount: 1, unit: '大匙' }],
    steps: [
      { text: '食材洗淨切好備用。', timerMinutes: '' },
      { text: '熱鍋下油翻炒均勻至熟透起鍋。', timerMinutes: 5 },
    ],
  };
}

// ==========================================================================
// Rendering Sections
// ==========================================================================

function renderHeader() {
  const navItems = [
    { id: 'recipes', label: '100道食譜' },
    { id: 'pantry', label: '冰箱配菜' },
    { id: 'mood', label: '心情選菜' },
    { id: 'ai', label: 'AI問答' },
    { id: 'menu', label: '菜單與採買', badge: state.menuItems.length },
  ];

  return `
    <header class="showa-header indigo-tile-surface">
      <div class="header-inner">
        <button type="button" class="brand-btn" data-nav="recipes" aria-label="回到首頁">
          ${renderEnamelPotSvg(44)}
          <span class="brand-title-wrap">
            <span class="brand-jp">昭和の台所</span>
            <span class="brand-sub">昭和廚房食譜</span>
          </span>
        </button>

        <nav class="desktop-nav" aria-label="主要導覽">
          ${navItems
            .map(
              (n) => `
            <button type="button" class="nav-link ${state.tab === n.id ? 'active' : ''}" data-nav="${n.id}">
              ${n.label}
              ${n.badge ? `<span class="nav-badge">${n.badge}</span>` : ''}
            </button>
          `
            )
            .join('')}
        </nav>

        <div class="header-tools">
          <div class="header-search">
            <input
              id="global-search-input"
              type="search"
              placeholder="搜尋家常食譜或食材..."
              value="${esc(state.searchQuery)}"
              aria-label="搜尋食譜"
            />
            <span class="header-search-icon" aria-hidden="true">🔍</span>
          </div>
          <button
            type="button"
            class="header-outline-btn ${state.favoriteOnly && state.tab === 'recipes' ? 'active' : ''}"
            data-action="toggle-fav-filter"
            title="查看我的收藏"
          >
            ${state.favoriteOnly ? '♥' : '♡'} 收藏
          </button>
          <button
            type="button"
            class="header-outline-btn"
            data-action="open-custom-modal"
            title="新增自家私房食譜"
          >
            ＋ 私房菜
          </button>
        </div>
      </div>
    </header>
  `;
}

function renderPwaBanner() {
  if (state.isStandalone || state.pwaDismissed) return '';
  if (!state.deferredInstallPrompt && !state.isIosSafari) return '';

  return `
    <div class="pwa-banner no-print">
      <div>
        <strong>📱 加入手機主畫面</strong>：
        ${
          state.deferredInstallPrompt
            ? '一鍵將「昭和の台所」安裝成手機桌面 App，進廚房單手查食譜更順手！'
            : '使用 iPhone Safari 點選底部「分享 ↑」→「加入主畫面」，就能像原生 App 一樣隨時開啟！'
        }
      </div>
      <div style="display:flex; gap:8px; flex-shrink:0;">
        ${
          state.deferredInstallPrompt
            ? `<button type="button" class="btn btn-primary btn-sm" data-action="install-pwa">立即加入</button>`
            : ''
        }
        <button type="button" class="btn btn-secondary btn-sm" data-action="dismiss-pwa">知道了</button>
      </div>
    </div>
  `;
}

function renderHolidayBanner() {
  if (!state.holidayData) return '';
  const { activeHoliday, holidays, recipes } = state.holidayData;
  let countdownText = '節慶主題預覽';
  if (activeHoliday.daysUntil !== null && activeHoliday.daysUntil !== undefined) {
    if (activeHoliday.daysUntil <= 0) countdownText = `正值 ${activeHoliday.shortName} 時節`;
    else countdownText = `距離 ${activeHoliday.shortName}（${activeHoliday.upcomingDate}）還有 ${activeHoliday.daysUntil} 天`;
  }

  return `
    <section class="holiday-banner" aria-label="近期年節推薦">
      <div class="indigo-tile-trim" aria-hidden="true"></div>
      <div class="holiday-banner-inner">
        <div>
          <div class="holiday-badge-row">
            <span class="badge-terracotta">${activeHoliday.emoji} 近期年節推薦</span>
            <span class="holiday-countdown">${esc(countdownText)}</span>
          </div>
          <h1 class="holiday-title">${esc(activeHoliday.headline)}</h1>
          <p class="holiday-sub">${esc(activeHoliday.subtitle)}</p>
          <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
            <button type="button" class="btn btn-primary btn-sm" data-filter-holiday="${esc(activeHoliday.id)}">
              查看 ${esc(activeHoliday.shortName)} 精選（${recipes.length} 道）→
            </button>
            ${
              state.filterHoliday
                ? `<button type="button" class="btn btn-secondary btn-sm" data-filter-holiday="">返回全部 100 道食譜</button>`
                : ''
            }
          </div>
        </div>
        <div class="holiday-photo-wrap">
          <img src="${esc(activeHoliday.bannerImage)}" alt="${esc(activeHoliday.name)}" />
        </div>
      </div>
      <div class="holiday-switcher">
        <span class="holiday-switcher-label">切換其他節日預覽：</span>
        ${holidays
          .map(
            (h) => `
          <button
            type="button"
            class="holiday-chip ${h.id === activeHoliday.id ? 'active' : ''}"
            data-switch-holiday="${esc(h.id)}"
          >
            ${h.emoji} ${esc(h.shortName)}${h.isAutoDetected ? '（近期）' : ''}
          </button>
        `
          )
          .join('')}
      </div>
    </section>
  `;
}

function renderRecipesView() {
  const filtered = getFilteredRecipes();
  const cuisines = ['全部', '台式', '日式', '韓式', '泰式'];
  const isAllClean =
    state.filterCuisine === '全部' &&
    state.filterSpiciness === '全部' &&
    state.filterRichness === '全部' &&
    state.filterMaxTime === 0 &&
    !state.filterHoliday &&
    !state.favoriteOnly &&
    !state.searchQuery.trim();

  return `
    ${renderHolidayBanner()}

    <section aria-label="食譜快速篩選">
      <div class="toolbar-row">
        <div class="pill-bar">
          <button type="button" class="pill ${isAllClean ? 'active' : ''}" data-action="reset-home-filters">
            全部食譜（${state.recipes.length}）
          </button>
          ${cuisines
            .filter((c) => c !== '全部')
            .map(
              (c) => `
            <button type="button" class="pill ${state.filterCuisine === c ? 'active' : ''}" data-home-cuisine="${c}">
              ${c}
            </button>
          `
            )
            .join('')}
          <button type="button" class="pill ${state.filterSpiciness === '不辣' ? 'active' : ''}" data-home-spicy="不辣">
            不辣
          </button>
          <button type="button" class="pill ${state.filterRichness === '清淡' ? 'active' : ''}" data-home-rich="清淡">
            清淡
          </button>
          <button type="button" class="pill ${state.filterMaxTime === 25 ? 'active' : ''}" data-home-time="25">
            25分鐘快手
          </button>
        </div>

        <div class="results-summary">
          <span>顯示 <strong>${filtered.length}</strong> 道食譜</span>
          ${
            !isAllClean
              ? `<button type="button" class="btn btn-secondary btn-sm" data-action="reset-home-filters">清除篩選</button>`
              : ''
          }
        </div>
      </div>

      ${
        filtered.length === 0
          ? `
        <div class="showa-panel">
          <div class="panel-content" style="text-align:center; padding:40px 20px;">
            <p style="font-size:1.1rem; margin:0 0 12px;">找不到完全符合的食譜，要不要放寬條件或問問 AI 廚房幫手？</p>
            <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
              <button type="button" class="btn btn-primary" data-action="reset-home-filters">顯示全部食譜</button>
              <button type="button" class="btn btn-secondary" data-nav="ai">開啟 AI 問答引導</button>
            </div>
          </div>
        </div>
      `
          : `
        <div class="recipe-grid">
          ${filtered.map((r) => renderRecipeCard(r)).join('')}
        </div>
      `
      }
    </section>
  `;
}

function renderPantryView() {
  const checkedCount = state.pantry.filter((p) => p.hasItem && !p.isSeasoning).length;
  const visiblePantry = state.pantry.filter((p) => {
    if (state.pantryCat !== '全部' && p.category !== state.pantryCat) return false;
    if (state.pantrySearch.trim() && !p.name.includes(state.pantrySearch.trim())) return false;
    return true;
  });

  const topRecs = state.pantryRecommendations.slice(0, 24);

  return `
    <div class="two-col-layout">
      <section class="showa-panel" aria-label="勾選冰箱現有食材">
        <div class="indigo-tile-trim" aria-hidden="true"></div>
        <div class="panel-content">
          <h1 class="section-heading">🧊 冰箱現有食材</h1>
          <p class="section-sub">點選家裡手邊有的食材（已勾選 <strong>${checkedCount}</strong> 項主食材），右側立刻為您排序最推薦的料理！</p>

          <div style="display:flex; gap:8px; margin-bottom:10px;">
            <input
              id="pantry-search-input"
              type="search"
              placeholder="篩選食材名稱（如：雞蛋、豆腐）"
              value="${esc(state.pantrySearch)}"
              style="flex:1; padding:8px 11px; border:1.5px solid var(--indigo-800); border-radius:6px; background:var(--ivory-bg);"
            />
            <button type="button" class="btn btn-secondary btn-sm" data-action="clear-pantry-main" title="清空主食材勾選">
              清空
            </button>
          </div>

          <div class="pantry-cat-tabs">
            ${PANTRY_CATEGORIES.map(
              (cat) => `
              <button type="button" class="holiday-chip ${state.pantryCat === cat ? 'active' : ''}" data-pantry-cat="${cat}">
                ${cat}
              </button>
            `
            ).join('')}
          </div>

          <div class="pantry-emoji-grid">
            ${visiblePantry
              .map(
                (item) => `
              <button
                type="button"
                class="pantry-chip ${item.hasItem ? 'checked' : ''}"
                data-toggle-pantry="${esc(item.key)}"
              >
                <span class="pantry-check-box">${item.hasItem ? '✓' : ''}</span>
                <span class="pantry-emoji" aria-hidden="true">${item.emoji}</span>
                <span class="pantry-name">${esc(item.name)}</span>
              </button>
            `
              )
              .join('')}
          </div>
        </div>
      </section>

      <section aria-label="現有食材推薦食譜">
        <div class="showa-panel">
          <div class="indigo-tile-trim" aria-hidden="true"></div>
          <div class="panel-content" style="padding-bottom:14px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
              <div>
                <h2 class="section-heading" style="margin-bottom:2px;">🍳 依現有食材為您推薦</h2>
                <p class="section-sub" style="margin:0;">依手邊主食材符合度由高到低排序，點卡片可調人數與看步驟。</p>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" data-nav="menu">前往菜單與採買 →</button>
            </div>
          </div>
        </div>

        <div class="recipe-grid" style="grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));">
          ${topRecs.map((entry) => renderRecipeCard(entry.recipe, { matchInfo: entry })).join('')}
        </div>
      </section>
    </div>
  `;
}

function renderMoodView() {
  const matched = getMoodFilteredRecipes();
  const cuisines = ['全部', '台式', '日式', '韓式', '泰式'];
  const spicinessList = ['全部', '不辣', '微辣', '中辣'];
  const richnessList = ['全部', '清淡', '適中', '濃郁下飯'];

  return `
    <section class="showa-panel" aria-label="依當下心情挑選食譜">
      <div class="indigo-tile-trim" aria-hidden="true"></div>
      <div class="panel-content">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap;">
          <div>
            <h1 class="section-heading">✨ 今天想吃點什麼？心情選菜</h1>
            <p class="section-sub">自由組合當下心情與口味偏好（例如：泰式 ＋ 不辣 ＋ 清淡），即時從 100 道食譜挑出最合胃口的菜色。</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-action="reset-mood-filters">重設全部條件</button>
        </div>

        <div class="mood-grid">
          ${MOOD_PRESETS.map((m) => {
            const active = state.moodSelected.includes(m.key);
            return `
              <button type="button" class="mood-card ${active ? 'active' : ''}" data-toggle-mood="${m.key}">
                <span class="mood-card-title">${m.emoji} ${m.key}</span>
                <span class="mood-card-desc">${m.desc}</span>
              </button>
            `;
          }).join('')}
        </div>

        <div style="display:flex; flex-direction:column; gap:10px; border-top:1px solid var(--border-soft); padding-top:14px;">
          <div class="pill-bar">
            <strong style="font-size:0.86rem; color:var(--indigo-900); min-width:52px;">菜系：</strong>
            ${cuisines
              .map(
                (c) => `
              <button type="button" class="holiday-chip ${state.moodCuisine === c ? 'active' : ''}" data-mood-cuisine="${c}">${c}</button>
            `
              )
              .join('')}
          </div>
          <div class="pill-bar">
            <strong style="font-size:0.86rem; color:var(--indigo-900); min-width:52px;">辣度：</strong>
            ${spicinessList
              .map(
                (s) => `
              <button type="button" class="holiday-chip ${state.moodSpiciness === s ? 'active' : ''}" data-mood-spicy="${s}">${s}</button>
            `
              )
              .join('')}
            <strong style="font-size:0.86rem; color:var(--indigo-900); margin-left:10px;">濃淡：</strong>
            ${richnessList
              .map(
                (r) => `
              <button type="button" class="holiday-chip ${state.moodRichness === r ? 'active' : ''}" data-mood-rich="${r}">${r}</button>
            `
              )
              .join('')}
            <strong style="font-size:0.86rem; color:var(--indigo-900); margin-left:10px;">時間：</strong>
            <button type="button" class="holiday-chip ${state.moodMaxTime === 0 ? 'active' : ''}" data-mood-time="0">不限</button>
            <button type="button" class="holiday-chip ${state.moodMaxTime === 20 ? 'active' : ''}" data-mood-time="20">20分鐘內</button>
            <button type="button" class="holiday-chip ${state.moodMaxTime === 30 ? 'active' : ''}" data-mood-time="30">30分鐘內</button>
          </div>
        </div>
      </div>
    </section>

    <div class="toolbar-row">
      <div class="results-summary">符合當下心情的料理共有 <strong>${matched.length}</strong> 道</div>
    </div>

    ${
      matched.length === 0
        ? `
      <div class="showa-panel"><div class="panel-content" style="text-align:center; padding:32px;">
        <p style="margin:0 0 12px;">這個組合條件比較嚴格，目前沒有完全重疊的食譜～試試看減少一個條件或請 AI 廚房幫您推薦！</p>
        <button type="button" class="btn btn-primary btn-sm" data-action="reset-mood-filters">放寬條件</button>
      </div></div>
    `
        : `<div class="recipe-grid">${matched.map((r) => renderRecipeCard(r)).join('')}</div>`
    }
  `;
}

function formatChatMarkdown(text) {
  return esc(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br />');
}

function renderAiView() {
  const lastMsg = state.aiMessages[state.aiMessages.length - 1];
  const quickReplies = (lastMsg && lastMsg.role === 'assistant' && lastMsg.quickReplies) || [];

  return `
    <section class="showa-panel" aria-label="昭和廚房 AI 問答引導">
      <div class="indigo-tile-trim" aria-hidden="true"></div>
      <div class="panel-content">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap; margin-bottom:12px;">
          <div>
            <h1 class="section-heading">💬 AI 昭和廚房問答引導</h1>
            <p class="section-sub" style="margin-bottom:0;">
              免 API Key 即可自然對話！說出心情、菜系、不辣／清淡或手邊食材，逐步幫您收斂選出今天最想煮的料理。
            </p>
          </div>
          <div style="display:flex; gap:8px;">
            <button type="button" class="btn btn-secondary btn-sm" data-action="reset-ai-chat">新對話</button>
            <button type="button" class="btn btn-secondary btn-sm" data-action="toggle-ai-settings">
              ⚙ AI 引擎設定（${state.aiSettings.provider === 'builtin' ? '內建智慧引導' : state.aiSettings.provider.toUpperCase()}）
            </button>
          </div>
        </div>

        ${
          state.aiSettingsOpen
            ? `
          <div style="background:var(--ivory-bg); border:1.5px solid var(--indigo-500); border-radius:8px; padding:14px 16px; margin-bottom:14px;">
            <div style="font-weight:700; color:var(--indigo-900); margin-bottom:8px;">選填升級：串接外部 Gemini / OpenAI API（不填也完全免費可用內建引擎）</div>
            <div class="form-grid" style="margin-bottom:10px;">
              <div class="form-field">
                <label for="ai-provider-select">對話引擎</label>
                <select id="ai-provider-select">
                  <option value="builtin" ${state.aiSettings.provider === 'builtin' ? 'selected' : ''}>內建多輪智慧引導引擎（免 API Key）</option>
                  <option value="gemini" ${state.aiSettings.provider === 'gemini' ? 'selected' : ''}>Google Gemini API</option>
                  <option value="openai" ${state.aiSettings.provider === 'openai' ? 'selected' : ''}>OpenAI API</option>
                </select>
              </div>
              <div class="form-field">
                <label for="ai-key-input">API Key（${state.aiSettings.hasApiKey ? '已安全儲存於本機 SQLite，留空維持原值' : '選填'}）</label>
                <input id="ai-key-input" type="password" placeholder="貼上 API Key（選填）" />
              </div>
            </div>
            <div style="display:flex; gap:8px;">
              <button type="button" class="btn btn-primary btn-sm" data-action="save-ai-settings">儲存設定</button>
              ${
                state.aiSettings.hasApiKey
                  ? `<button type="button" class="btn btn-secondary btn-sm" data-action="clear-ai-key">清除已存金鑰</button>`
                  : ''
              }
            </div>
          </div>
        `
            : ''
        }

        <div id="ai-chat-window" class="ai-chat-window">
          ${state.aiMessages
            .map(
              (m) => `
            <div class="chat-bubble ${m.role}">
              <div>${formatChatMarkdown(m.content)}</div>
              ${
                m.recommendations && m.recommendations.length > 0
                  ? `
                <div class="chat-rec-grid">
                  ${m.recommendations
                    .map(
                      (rec) => `
                    <div class="chat-rec-card">
                      ${renderDishVisual(rec, { compact: true })}
                      <div style="flex:1; min-width:0;">
                        <div style="font-weight:700; font-size:0.9rem; color:var(--ink-primary);">${esc(rec.title)}</div>
                        <div style="font-size:0.76rem; color:var(--ink-secondary); margin:2px 0 6px;">${esc(rec.reason)}</div>
                        <div style="display:flex; gap:6px; flex-wrap:wrap;">
                          <button type="button" class="btn btn-secondary btn-sm" style="min-height:28px; padding:2px 9px; font-size:0.76rem;" data-open-recipe="${esc(rec.id)}">看食譜</button>
                          <button type="button" class="btn btn-primary btn-sm" style="min-height:28px; padding:2px 9px; font-size:0.76rem;" data-add-menu="${esc(rec.id)}">＋加菜單</button>
                        </div>
                      </div>
                    </div>
                  `
                    )
                    .join('')}
                </div>
              `
                  : ''
              }
            </div>
          `
            )
            .join('')}
          ${
            state.aiLoading
              ? `<div class="chat-bubble assistant">昭和廚房小幫手正在翻閱 100 道食譜手帳⋯</div>`
              : ''
          }
        </div>

        ${
          quickReplies.length > 0
            ? `
          <div class="pill-bar" style="margin-bottom:10px;">
            ${quickReplies
              .map(
                (qr) => `
              <button type="button" class="holiday-chip" data-ai-quick="${esc(qr)}">💡 ${esc(qr)}</button>
            `
              )
              .join('')}
          </div>
        `
            : ''
        }

        <form id="ai-chat-form" class="chat-input-row">
          <input
            id="ai-chat-input"
            type="text"
            placeholder="例如：今天想吃泰式但不辣、有雞蛋跟豆腐，20 分鐘內完成..."
            autocomplete="off"
          />
          <button type="submit" class="btn btn-primary" ${state.aiLoading ? 'disabled' : ''}>送出</button>
        </form>
      </div>
    </section>
  `;
}

function renderMenuShoppingView() {
  const { toBuy, stocked } = state.shopping;
  const unassignedMenu = state.menuItems.filter((m) => m.dayOfWeek === 'unassigned');

  return `
    <div class="two-col-balanced">
      <!-- Left: Selected Menu & Weekly Meal Planner -->
      <section class="showa-panel" aria-label="菜單與一週規劃">
        <div class="indigo-tile-trim" aria-hidden="true"></div>
        <div class="panel-content">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px;">
            <div>
              <h1 class="section-heading" style="margin-bottom:2px;">🍱 我的菜單與一週規劃</h1>
              <p class="section-sub" style="margin:0;">調整各道菜人數或排入星期一～日，右側採買清單會即時換算缺多少！</p>
            </div>
            <div style="display:flex; gap:6px;">
              <button type="button" class="holiday-chip ${state.menuSubTab === 'list' ? 'active' : ''}" data-menu-sub="list">菜單清單（${state.menuItems.length}）</button>
              <button type="button" class="holiday-chip ${state.menuSubTab === 'weekly' ? 'active' : ''}" data-menu-sub="weekly">📅 一週規劃表</button>
            </div>
          </div>

          ${
            state.menuItems.length === 0
              ? `
            <div style="text-align:center; padding:32px 14px; background:var(--ivory-bg); border:1px dashed var(--border-soft); border-radius:8px;">
              <p style="margin:0 0 12px; color:var(--ink-secondary);">目前菜單還是空的，去挑選幾道想煮的料理吧！</p>
              <button type="button" class="btn btn-primary btn-sm" data-nav="recipes">瀏覽 100 道食譜</button>
            </div>
          `
              : state.menuSubTab === 'list'
              ? `
            <div>
              ${state.menuItems
                .map(
                  (m) => `
                <div class="menu-item-row">
                  <div style="min-width:0; flex:1;">
                    <div style="font-weight:700; cursor:pointer;" data-open-recipe="${esc(m.recipeId)}">${esc(m.recipe.title)}</div>
                    <div style="display:flex; gap:6px; margin-top:4px; flex-wrap:wrap; align-items:center;">
                      <select class="menu-day-select" data-menu-day-id="${m.id}" style="font-size:0.78rem; padding:2px 6px; border:1px solid var(--border-soft); border-radius:4px; background:var(--ivory-card);">
                        <option value="unassigned" ${m.dayOfWeek === 'unassigned' ? 'selected' : ''}>今日／待煮</option>
                        ${WEEK_DAYS.map((d) => `<option value="${d.key}" ${m.dayOfWeek === d.key ? 'selected' : ''}>${d.label}</option>`).join('')}
                      </select>
                      <select class="menu-slot-select" data-menu-slot-id="${m.id}" style="font-size:0.78rem; padding:2px 6px; border:1px solid var(--border-soft); border-radius:4px; background:var(--ivory-card);">
                        <option value="any" ${m.mealSlot === 'any' ? 'selected' : ''}>不限餐次</option>
                        <option value="lunch" ${m.mealSlot === 'lunch' ? 'selected' : ''}>午餐</option>
                        <option value="dinner" ${m.mealSlot === 'dinner' ? 'selected' : ''}>晚餐</option>
                      </select>
                    </div>
                  </div>
                  <div style="display:flex; align-items:center; gap:8px;">
                    <div class="stepper">
                      <button type="button" data-menu-step="${m.id}" data-delta="-1" aria-label="減少人數">−</button>
                      <span>${m.servings} 人份</span>
                      <button type="button" data-menu-step="${m.id}" data-delta="1" aria-label="增加人數">＋</button>
                    </div>
                    <button type="button" class="btn btn-secondary btn-sm" style="padding:4px 9px;" data-remove-menu="${m.id}" title="移除">✕</button>
                  </div>
                </div>
              `
                )
                .join('')}
              <div style="margin-top:12px; display:flex; justify-content:space-between; align-items:center;">
                <button type="button" class="btn btn-secondary btn-sm" data-nav="recipes">＋ 繼續挑選食譜</button>
                <button type="button" class="btn btn-secondary btn-sm" data-action="clear-menu">清空全部菜單</button>
              </div>
            </div>
          `
              : `
            <div>
              <div class="weekly-grid">
                ${WEEK_DAYS.map((day) => {
                  const dayItems = state.menuItems.filter((m) => m.dayOfWeek === day.key);
                  return `
                    <div class="week-day-col">
                      <div class="week-day-title">${day.label}</div>
                      ${
                        dayItems.length === 0
                          ? `<div style="font-size:0.75rem; color:var(--ink-muted); text-align:center; padding-top:16px;">未排菜</div>`
                          : dayItems
                              .map(
                                (m) => `
                            <div class="week-mini-card">
                              <div style="font-weight:700; cursor:pointer;" data-open-recipe="${esc(m.recipeId)}">${esc(m.recipe.title)}</div>
                              <div style="color:var(--ink-secondary); margin-top:2px;">${m.mealSlot === 'lunch' ? '☀ 午餐' : m.mealSlot === 'dinner' ? '🌙 晚餐' : '🍽 待煮'}・${m.servings}人</div>
                            </div>
                          `
                              )
                              .join('')
                      }
                    </div>
                  `;
                }).join('')}
              </div>
              ${
                unassignedMenu.length > 0
                  ? `<p style="font-size:0.82rem; color:var(--ink-secondary); margin-top:10px;">另有 ${unassignedMenu.length} 道料理尚未指定星期（可切回「菜單清單」下拉指定星期與午／晚餐）。</p>`
                  : ''
              }
            </div>
          `
          }
        </div>
      </section>

      <!-- Right: Auto-Calculated Shopping List + Showa PNG Card Export -->
      <section class="showa-panel" aria-label="自動計算採買清單">
        <div class="indigo-tile-trim" aria-hidden="true"></div>
        <div class="panel-content">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:8px; margin-bottom:12px;">
            <div>
              <h2 class="section-heading" style="margin-bottom:2px;">🛒 自動計算採買清單</h2>
              <p class="section-sub" style="margin:0;">冰箱已有食材會自動打勾；未備齊或不足的會清楚寫出<strong>還缺多少</strong>。</p>
            </div>
          </div>

          <div class="pill-bar no-print" style="margin-bottom:14px;">
            <button type="button" class="btn btn-primary btn-sm" data-action="download-shopping-png" ${state.menuItems.length === 0 ? 'disabled' : ''}>
              🖼️ 下載昭和風採買圖片（存相簿／列印）
            </button>
            <button type="button" class="btn btn-secondary btn-sm" data-action="copy-shopping-text" ${state.menuItems.length === 0 ? 'disabled' : ''}>
              📋 複製純文字（貼 LINE）
            </button>
            <button type="button" class="btn btn-secondary btn-sm" data-action="print-shopping" ${state.menuItems.length === 0 ? 'disabled' : ''}>
              🖨️ 紙本列印
            </button>
          </div>

          ${
            state.menuItems.length === 0
              ? `<p style="color:var(--ink-muted); font-size:0.9rem;">加入食譜到菜單後，系統會自動彙整並比對您的冰箱食材庫存。</p>`
              : `
            <div style="margin-bottom:16px;">
              <h3 style="font-size:0.95rem; color:var(--terracotta); margin:0 0 8px;">尚需採買（${toBuy.length} 項）</h3>
              ${
                toBuy.length === 0
                  ? `<div style="padding:12px; background:var(--sage-soft); color:var(--sage); border-radius:6px; font-weight:600;">✓ 所需食材皆已在冰箱備齊，可以直接進廚房開火！</div>`
                  : toBuy
                      .map(
                        (item) => `
                    <div class="shopping-row ${item.isChecked ? 'checked' : ''}">
                      <div style="display:flex; align-items:flex-start; gap:10px; flex:1; min-width:0;">
                        <input
                          type="checkbox"
                          ${item.isChecked ? 'checked' : ''}
                          data-shop-check="${esc(item.key)}"
                          style="width:18px; height:18px; margin-top:3px; accent-color:var(--indigo-800);"
                        />
                        <div style="min-width:0;">
                          <div class="shopping-name" style="font-weight:700;">${item.emoji} ${esc(item.name)}</div>
                          <div style="font-size:0.8rem; color:var(--ink-secondary);">
                            總需求 ${esc(item.requiredLabel)}
                            ${item.status === 'partial' ? ` ｜ 冰箱已有 ${esc(item.ownedLabel)}` : ''}
                            <button type="button" class="no-print" data-open-partial="${esc(item.key)}" style="margin-left:6px; background:none; border:none; color:var(--indigo-700); text-decoration:underline; font-size:0.76rem; padding:0;">
                              ${item.status === 'partial' ? '改現有量' : '家裡有一部分？'}
                            </button>
                          </div>
                          ${
                            state.editingPartialKey === item.key
                              ? `
                            <div style="display:flex; gap:6px; align-items:center; margin-top:6px;" class="no-print">
                              <span style="font-size:0.78rem;">家中現有：</span>
                              <input id="partial-amount-input" type="number" min="0" step="any" value="${item.ownedAmount || ''}" placeholder="數量" style="width:78px; padding:3px 6px; border:1px solid var(--indigo-800); border-radius:4px;" />
                              <span style="font-size:0.78rem;">${esc(item.unit)}</span>
                              <button type="button" class="btn btn-primary btn-sm" style="min-height:28px; padding:2px 8px;" data-save-partial="${esc(item.key)}">套用</button>
                              <button type="button" class="btn btn-secondary btn-sm" style="min-height:28px; padding:2px 8px;" data-cancel-partial="1">取消</button>
                            </div>
                          `
                              : ''
                          }
                        </div>
                      </div>
                      <span class="deficit-badge ${item.status}">${esc(item.statusText)}</span>
                    </div>
                  `
                      )
                      .join('')
              }
            </div>

            ${
              stocked.length > 0
                ? `
              <div>
                <h3 style="font-size:0.95rem; color:var(--sage); margin:0 0 8px;">冰箱已有・自動打勾（${stocked.length} 項）</h3>
                ${stocked
                  .map(
                    (item) => `
                  <div class="shopping-row checked">
                    <div style="display:flex; align-items:center; gap:10px;">
                      <input type="checkbox" checked disabled style="width:18px; height:18px; accent-color:var(--sage);" />
                      <div>
                        <span class="shopping-name" style="font-weight:600;">${item.emoji} ${esc(item.name)}</span>
                        <span style="font-size:0.8rem; color:var(--ink-muted); margin-left:6px;">（需 ${esc(item.requiredLabel)}）</span>
                      </div>
                    </div>
                    <span class="deficit-badge stocked">${esc(item.statusText)}</span>
                  </div>
                `
                  )
                  .join('')}
              </div>
            `
                : ''
            }
          `
          }
        </div>
      </section>
    </div>
  `;
}

function renderRecipeDetailModal() {
  const r = state.activeRecipe;
  if (!r) return '';
  const pantrySet = new Set(state.pantry.filter((p) => p.hasItem).map((p) => p.key));

  return `
    <div class="modal-backdrop" data-close-modal="detail">
      <div class="modal-dialog" role="dialog" aria-modal="true" aria-label="${esc(r.title)}">
        <div class="indigo-tile-trim" aria-hidden="true"></div>
        <button type="button" class="modal-close-btn" data-action="close-detail" aria-label="關閉">✕</button>
        <div class="modal-body">
          <div class="detail-hero">
            <div>
              <div class="detail-photo">
                ${renderDishVisual(r)}
              </div>
              <div class="detail-photo-upload-bar">
                <label class="upload-photo-label" for="detail-photo-input">
                  📷 ${r.imageUrl ? '更換實拍照片' : '上傳這道菜的實拍照片'}
                </label>
                <input id="detail-photo-input" type="file" accept="image/png,image/jpeg,image/webp" style="display:none;" />
                ${
                  r.imageUrl && r.imageUrl.startsWith('/uploads/')
                    ? `<button type="button" data-action="reset-detail-photo" style="background:none; border:none; color:var(--ink-secondary); text-decoration:underline; font-size:0.78rem;">還原預設</button>`
                    : ''
                }
              </div>
            </div>
            <div>
              <div class="tag-row" style="margin-bottom:8px;">
                <span class="tag tag-cuisine">${esc(r.cuisine)}</span>
                <span class="tag tag-cuisine">${esc(r.category)}</span>
                <span class="tag ${r.spiciness === '不辣' ? 'tag-mild' : 'tag-spicy'}">${esc(r.spiciness)}</span>
                <span class="tag tag-time">⏱ ${r.cookTime} 分鐘・${esc(r.difficulty)}</span>
              </div>
              <h2 style="font-family:var(--font-serif); font-size:1.55rem; margin:0 0 8px;">${esc(r.title)}</h2>
              <p style="margin:0 0 14px; color:var(--ink-secondary); font-size:0.94rem;">${esc(r.description)}</p>

              <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap; margin-bottom:14px;">
                <span style="font-weight:700; font-size:0.9rem;">調整人數份量：</span>
                <div class="stepper">
                  <button type="button" data-detail-servings="-1" aria-label="減少人數">−</button>
                  <span>${state.detailServings} 人份</span>
                  <button type="button" data-detail-servings="1" aria-label="增加人數">＋</button>
                </div>
                <button type="button" class="btn btn-secondary btn-sm" data-toggle-fav="${esc(r.id)}">
                  ${r.isFavorite ? '♥ 已收藏' : '♡ 收藏'}
                </button>
                ${
                  r.isCustom
                    ? `<button type="button" class="btn btn-secondary btn-sm" style="color:var(--terracotta); border-color:var(--terracotta);" data-delete-custom="${esc(r.id)}">刪除私房菜</button>`
                    : ''
                }
              </div>

              <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                <select id="detail-day-select" style="height:38px; padding:0 10px; border:1.5px solid var(--indigo-800); border-radius:6px; background:var(--ivory-bg);">
                  <option value="unassigned" ${state.detailPlanDay === 'unassigned' ? 'selected' : ''}>加入今日菜單</option>
                  ${WEEK_DAYS.map((d) => `<option value="${d.key}" ${state.detailPlanDay === d.key ? 'selected' : ''}>排入 ${d.label}</option>`).join('')}
                </select>
                <button type="button" class="btn btn-primary" data-action="detail-add-menu">
                  ＋ 加入菜單與採買清單（${state.detailServings}人份）
                </button>
              </div>
            </div>
          </div>

          <div class="ing-two-col">
            <div class="ing-box">
              <h3 style="margin:0 0 10px; font-family:var(--font-serif); font-size:1.05rem; color:var(--indigo-900);">
                🥬 所需主食材（${state.detailServings} 人份）
              </h3>
              ${r.ingredients
                .map((i) => {
                  const owned = pantrySet.has(i.key);
                  return `
                    <div class="ing-list-row">
                      <span>${i.emoji} ${esc(i.name)} ${owned ? '<span style="color:var(--sage); font-size:0.78rem; font-weight:700;">（冰箱已有✓）</span>' : ''}</span>
                      <strong>${esc(scaleAmountLabel(i.amount, i.unit, state.detailServings, r.baseServings))}</strong>
                    </div>
                  `;
                })
                .join('')}
            </div>

            <div class="ing-box">
              <h3 style="margin:0 0 10px; font-family:var(--font-serif); font-size:1.05rem; color:var(--indigo-900);">
                🧂 調味料（${state.detailServings} 人份）
              </h3>
              ${
                r.seasonings.length === 0
                  ? `<p style="color:var(--ink-muted); font-size:0.88rem; margin:0;">本道料理無額外調味料</p>`
                  : r.seasonings
                      .map((s) => {
                        const owned = pantrySet.has(s.key);
                        return `
                          <div class="ing-list-row">
                            <span>${s.emoji} ${esc(s.name)} ${owned ? '<span style="color:var(--sage); font-size:0.78rem; font-weight:700;">（已有✓）</span>' : ''}</span>
                            <strong>${esc(scaleAmountLabel(s.amount, s.unit, state.detailServings, r.baseServings))}</strong>
                          </div>
                        `;
                      })
                      .join('')
              }
            </div>
          </div>

          <div style="margin-bottom:22px;">
            <h3 style="margin:0 0 12px; font-family:var(--font-serif); font-size:1.15rem; color:var(--indigo-900);">
              🔥 調理步驟（可點選打勾與啟動倒數計時器）
            </h3>
            ${r.steps
              .map((st, idx) => {
                const done = state.detailDoneSteps.has(idx);
                const t = state.detailTimers[idx];
                const timerBtn = st.timerMinutes
                  ? `
                    <div>
                      <button type="button" class="timer-pill ${t && t.running ? 'running' : ''}" data-step-timer="${idx}" data-minutes="${st.timerMinutes}">
                        ⏱ ${
                          t
                            ? t.running
                              ? `倒數中 ${formatTimerClock(t.remaining)}（點此暫停）`
                              : t.remaining === 0
                              ? '🔔 時間到！點此重設'
                              : `繼續計時 ${formatTimerClock(t.remaining)}`
                            : `啟動計時 ${st.timerMinutes} 分鐘`
                        }
                      </button>
                      ${
                        t
                          ? `<button type="button" data-reset-timer="${idx}" style="margin-left:8px; background:none; border:none; color:var(--ink-secondary); text-decoration:underline; font-size:0.8rem;">重設</button>`
                          : ''
                      }
                    </div>
                  `
                  : '';
                return `
                  <div class="step-card ${done ? 'done' : ''}">
                    <button type="button" class="step-num" data-toggle-step="${idx}" title="標記步驟完成">
                      ${done ? '✓' : idx + 1}
                    </button>
                    <div style="flex:1;">
                      <div style="${done ? 'text-decoration:line-through;' : ''}">${esc(st.text)}</div>
                      ${timerBtn}
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>

          <div class="ing-box">
            <h3 style="margin:0 0 8px; font-family:var(--font-serif); font-size:1.05rem; color:var(--indigo-900);">
              📝 我的自家料理筆記（自動存入資料庫）
            </h3>
            <textarea
              id="detail-note-input"
              class="note-textarea"
              placeholder="例如：家人喜歡清淡一點，下次醬油減半大匙、多放兩顆馬鈴薯⋯"
            >${esc(r.note || '')}</textarea>
            <div style="margin-top:8px; display:flex; justify-content:flex-end;">
              <button type="button" class="btn btn-primary btn-sm" data-action="save-recipe-note">儲存料理筆記</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderCustomRecipeModal() {
  if (!state.customModalOpen || !state.customForm) return '';
  const f = state.customForm;

  return `
    <div class="modal-backdrop" data-close-modal="custom">
      <div class="modal-dialog" role="dialog" aria-modal="true" aria-label="新增私房食譜">
        <div class="indigo-tile-trim" aria-hidden="true"></div>
        <button type="button" class="modal-close-btn" data-action="close-custom" aria-label="關閉">✕</button>
        <div class="modal-body">
          <h2 class="section-heading">📖 新增自家私房食譜</h2>
          <p class="section-sub">把家傳拿手好菜收錄進昭和の台所 SQLite 資料庫，也能上傳成品照片喔！</p>

          <form id="custom-recipe-form">
            <div class="form-grid">
              <div class="form-field">
                <label>料理名稱 *</label>
                <input name="title" required value="${esc(f.title)}" placeholder="例如：阿嬤的古早味滷排骨" />
              </div>
              <div class="form-field">
                <label>菜系</label>
                <select name="cuisine">
                  ${['台式', '日式', '韓式', '泰式'].map((c) => `<option value="${c}" ${f.cuisine === c ? 'selected' : ''}>${c}</option>`).join('')}
                </select>
              </div>
              <div class="form-field">
                <label>料理分類</label>
                <select name="category">
                  ${['家常主菜', '飯麵主食', '暖胃湯品', '配菜涼拌', '鍋物圍爐', '年節點心'].map((c) => `<option value="${c}" ${f.category === c ? 'selected' : ''}>${c}</option>`).join('')}
                </select>
              </div>
              <div class="form-field">
                <label>辣度與濃淡</label>
                <div style="display:flex; gap:6px;">
                  <select name="spiciness" style="flex:1;">
                    ${['不辣', '微辣', '中辣'].map((s) => `<option value="${s}" ${f.spiciness === s ? 'selected' : ''}>${s}</option>`).join('')}
                  </select>
                  <select name="richness" style="flex:1;">
                    ${['清淡', '適中', '濃郁下飯'].map((s) => `<option value="${s}" ${f.richness === s ? 'selected' : ''}>${s}</option>`).join('')}
                  </select>
                </div>
              </div>
              <div class="form-field">
                <label>烹調時間（分鐘）與基準人數</label>
                <div style="display:flex; gap:6px;">
                  <input name="cookTime" type="number" min="1" value="${f.cookTime}" style="flex:1;" />
                  <input name="baseServings" type="number" min="1" value="${f.baseServings}" style="flex:1;" />
                </div>
              </div>
              <div class="form-field">
                <label>上傳料理照片（選填，未上傳將自動生成專屬昭和手帳卡）</label>
                <div style="display:flex; align-items:center; gap:10px;">
                  ${
                    f.imageUrl
                      ? `<img src="${esc(f.imageUrl)}" alt="預覽圖" style="width:72px; height:56px; object-fit:cover; border-radius:4px; border:1px solid var(--border-soft);" />`
                      : renderDishVisual(f, { compact: true })
                  }
                  <input id="custom-photo-input" type="file" accept="image/png,image/jpeg,image/webp" style="flex:1; font-size:0.82rem;" />
                </div>
              </div>
            </div>

            <div class="form-field" style="margin-bottom:14px;">
              <label>簡短介紹</label>
              <input name="description" value="${esc(f.description)}" placeholder="一句話形容這道菜的風味或回憶" />
            </div>

            <div class="ing-box" style="margin-bottom:14px;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                <strong>🥬 主要食材</strong>
                <button type="button" class="btn btn-secondary btn-sm" data-custom-add="ingredients">＋ 加一項食材</button>
              </div>
              ${f.ingredients
                .map(
                  (item, idx) => `
                <div style="display:grid; grid-template-columns:56px 1fr 78px 72px 34px; gap:6px; margin-bottom:6px;">
                  <input data-cf-list="ingredients" data-cf-idx="${idx}" data-cf-field="emoji" value="${esc(item.emoji)}" style="text-align:center; padding:6px; border:1px solid var(--border-soft); border-radius:4px;" />
                  <input data-cf-list="ingredients" data-cf-idx="${idx}" data-cf-field="name" value="${esc(item.name)}" placeholder="食材名稱" style="padding:6px; border:1px solid var(--border-soft); border-radius:4px;" />
                  <input data-cf-list="ingredients" data-cf-idx="${idx}" data-cf-field="amount" type="number" step="any" value="${item.amount}" placeholder="數量" style="padding:6px; border:1px solid var(--border-soft); border-radius:4px;" />
                  <input data-cf-list="ingredients" data-cf-idx="${idx}" data-cf-field="unit" value="${esc(item.unit)}" placeholder="單位" style="padding:6px; border:1px solid var(--border-soft); border-radius:4px;" />
                  <button type="button" data-custom-del="ingredients" data-cf-idx="${idx}" style="border:1px solid var(--border-soft); background:#fff; border-radius:4px;">✕</button>
                </div>
              `
                )
                .join('')}
            </div>

            <div class="ing-box" style="margin-bottom:14px;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                <strong>🧂 調味料</strong>
                <button type="button" class="btn btn-secondary btn-sm" data-custom-add="seasonings">＋ 加一項調味</button>
              </div>
              ${f.seasonings
                .map(
                  (item, idx) => `
                <div style="display:grid; grid-template-columns:56px 1fr 78px 72px 34px; gap:6px; margin-bottom:6px;">
                  <input data-cf-list="seasonings" data-cf-idx="${idx}" data-cf-field="emoji" value="${esc(item.emoji)}" style="text-align:center; padding:6px; border:1px solid var(--border-soft); border-radius:4px;" />
                  <input data-cf-list="seasonings" data-cf-idx="${idx}" data-cf-field="name" value="${esc(item.name)}" placeholder="調味料名稱" style="padding:6px; border:1px solid var(--border-soft); border-radius:4px;" />
                  <input data-cf-list="seasonings" data-cf-idx="${idx}" data-cf-field="amount" type="number" step="any" value="${item.amount}" placeholder="數量" style="padding:6px; border:1px solid var(--border-soft); border-radius:4px;" />
                  <input data-cf-list="seasonings" data-cf-idx="${idx}" data-cf-field="unit" value="${esc(item.unit)}" placeholder="單位" style="padding:6px; border:1px solid var(--border-soft); border-radius:4px;" />
                  <button type="button" data-custom-del="seasonings" data-cf-idx="${idx}" style="border:1px solid var(--border-soft); background:#fff; border-radius:4px;">✕</button>
                </div>
              `
                )
                .join('')}
            </div>

            <div class="ing-box" style="margin-bottom:16px;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                <strong>🔥 調理步驟（可選填計時分鐘數）</strong>
                <button type="button" class="btn btn-secondary btn-sm" data-custom-add="steps">＋ 加一個步驟</button>
              </div>
              ${f.steps
                .map(
                  (st, idx) => `
                <div style="display:grid; grid-template-columns:1fr 90px 34px; gap:6px; margin-bottom:6px;">
                  <input data-cf-list="steps" data-cf-idx="${idx}" data-cf-field="text" value="${esc(st.text)}" placeholder="步驟 ${idx + 1} 說明" style="padding:6px; border:1px solid var(--border-soft); border-radius:4px;" />
                  <input data-cf-list="steps" data-cf-idx="${idx}" data-cf-field="timerMinutes" type="number" min="0" value="${st.timerMinutes}" placeholder="計時(分)" style="padding:6px; border:1px solid var(--border-soft); border-radius:4px;" />
                  <button type="button" data-custom-del="steps" data-cf-idx="${idx}" style="border:1px solid var(--border-soft); background:#fff; border-radius:4px;">✕</button>
                </div>
              `
                )
                .join('')}
            </div>

            <div style="display:flex; justify-content:flex-end; gap:10px;">
              <button type="button" class="btn btn-secondary" data-action="close-custom">取消</button>
              <button type="submit" class="btn btn-primary" ${f.uploading ? 'disabled' : ''}>儲存私房食譜</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `;
}

function renderMobileBottomNav() {
  const tabs = [
    { id: 'recipes', icon: '📖', label: '食譜' },
    { id: 'pantry', icon: '🧊', label: '冰箱' },
    { id: 'mood', icon: '✨', label: '心情' },
    { id: 'ai', icon: '💬', label: 'AI問答' },
    { id: 'menu', icon: '🛒', label: '採買', badge: state.menuItems.length },
  ];
  return `
    <nav class="mobile-bottom-nav indigo-tile-surface" aria-label="手機底部導覽">
      ${tabs
        .map(
          (t) => `
        <button type="button" class="mobile-tab-btn ${state.tab === t.id ? 'active' : ''}" data-nav="${t.id}">
          <span class="mobile-tab-icon" aria-hidden="true">${t.icon}</span>
          <span>${t.label}</span>
          ${t.badge ? `<span class="mobile-tab-badge">${t.badge}</span>` : ''}
        </button>
      `
        )
        .join('')}
    </nav>
  `;
}

function render() {
  const root = document.getElementById('app');
  const activeId = document.activeElement?.id || '';
  const selStart = document.activeElement?.selectionStart;

  let mainContent = '';
  if (state.tab === 'recipes') mainContent = renderRecipesView();
  else if (state.tab === 'pantry') mainContent = renderPantryView();
  else if (state.tab === 'mood') mainContent = renderMoodView();
  else if (state.tab === 'ai') mainContent = renderAiView();
  else if (state.tab === 'menu') mainContent = renderMenuShoppingView();

  root.innerHTML = `
    <div class="tile-border-left" aria-hidden="true"></div>
    <div class="tile-border-right" aria-hidden="true"></div>
    ${renderHeader()}
    <main class="showa-main">
      ${renderPwaBanner()}
      ${mainContent}
    </main>
    <footer class="showa-footer indigo-tile-surface">
      昭和の台所｜日式昭和廚房 100 道台日韓泰家常食譜・溫暖簡單每一餐（支援手機加到主畫面 PWA）
    </footer>
    ${renderMobileBottomNav()}
    ${renderRecipeDetailModal()}
    ${renderCustomRecipeModal()}
  `;

  // Preserve search input focus smoothly
  if (activeId === 'global-search-input' || activeId === 'pantry-search-input' || activeId === 'ai-chat-input') {
    const el = document.getElementById(activeId);
    if (el) {
      el.focus();
      if (typeof selStart === 'number') {
        try {
          el.setSelectionRange(selStart, selStart);
        } catch {}
      }
    }
  }

  // Auto-scroll AI chat to bottom
  const chatWin = document.getElementById('ai-chat-window');
  if (chatWin) chatWin.scrollTop = chatWin.scrollHeight;
}

// ==========================================================================
// Data Refresh & Timers
// ==========================================================================

async function refreshMenuAndShopping() {
  const [menuRes, shopRes] = await Promise.all([api.getMenu(), api.getShoppingList()]);
  state.menuItems = menuRes.items || [];
  state.shopping = shopRes;
}

async function refreshPantryAndRecs() {
  const [pRes, recRes] = await Promise.all([api.getPantry(), api.getPantryRecommendations()]);
  state.pantry = pRes.items || [];
  state.pantryRecommendations = recRes.recommendations || [];
}

async function loadInitialData() {
  const [catRes, recRes, holRes, aiSetRes] = await Promise.all([
    api.getCatalog(),
    api.getRecipes(),
    api.getHolidays(),
    api.getAiSettings(),
    refreshPantryAndRecs(),
    refreshMenuAndShopping(),
  ]);
  state.catalog = catRes.items || [];
  state.recipes = recRes.recipes || [];
  state.holidayData = holRes;
  state.selectedHolidayId = holRes.activeHoliday?.id || '';
  state.aiSettings = aiSetRes;
  render();
}

function ensureTimerLoop() {
  if (timerInterval) return;
  timerInterval = setInterval(() => {
    let anyRunning = false;
    let changed = false;
    Object.entries(state.detailTimers).forEach(([idx, t]) => {
      if (t.running && t.remaining > 0) {
        t.remaining -= 1;
        changed = true;
        if (t.remaining === 0) {
          t.running = false;
          playTimerChime();
          showToast(`🔔 步驟 ${Number(idx) + 1} 料理計時完成！`);
        } else {
          anyRunning = true;
        }
      }
    });
    if (changed && state.activeRecipe) render();
    if (!anyRunning) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }, 1000);
}

async function openRecipeDetail(recipeId) {
  const local = state.recipes.find((r) => r.id === recipeId);
  if (!local) return;
  state.activeRecipe = local;
  state.detailServings = local.baseServings || 2;
  state.detailDoneSteps = new Set();
  state.detailTimers = {};
  state.detailPlanDay = 'unassigned';
  render();
}

async function sendAiUserMessage(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed || state.aiLoading) return;
  state.aiMessages.push({ role: 'user', content: trimmed });
  state.aiLoading = true;
  render();

  try {
    const historyPayload = state.aiMessages.map((m) => ({ role: m.role, content: m.content }));
    const res = await api.aiChat(historyPayload);
    state.aiMessages.push({
      role: 'assistant',
      content: res.reply,
      recommendations: res.recommendations || [],
      quickReplies: res.quickReplies || [],
    });
  } catch (err) {
    state.aiMessages.push({
      role: 'assistant',
      content: `抱歉，剛才廚房訊號稍微中斷（${err.message}），請再試一次！`,
      recommendations: [],
      quickReplies: ['重新推薦不辣家常菜'],
    });
  } finally {
    state.aiLoading = false;
    render();
  }
}

async function handleExportShoppingPng() {
  try {
    showToast('正在繪製昭和風高解析採買圖卡⋯');
    const blob = await generateShowaShoppingCardBlob(state.menuItems, state.shopping);
    if (!blob) throw new Error('無法生成圖片');
    const filename = `昭和の台所_採買清單_${new Date().toISOString().slice(0, 10)}.png`;
    const file = new File([blob], filename, { type: 'image/png' });

    // On mobile phones that support Web Share API with files, offer native save-to-album / share!
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          title: '昭和の台所・採買清單',
          text: '今日昭和廚房採買清單',
          files: [file],
        });
        showToast('已開啟分享／存入手機相簿選單！');
        return;
      } catch (shareErr) {
        if (shareErr.name === 'AbortError') return;
      }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    showToast('✓ 已下載昭和風採買清單圖片（PNG）！');
  } catch (err) {
    showToast(`匯出圖片失敗：${err.message}`);
  }
}

async function handleCopyShoppingText() {
  const { toBuy, stocked } = state.shopping;
  const lines = ['【昭和の台所・採買清單】'];
  lines.push(`菜單：${state.menuItems.map((m) => `${m.recipe.title}(${m.servings}人份)`).join('、')}`);
  lines.push('');
  lines.push(`🛒 尚需採買（${toBuy.length}項）：`);
  if (toBuy.length === 0) {
    lines.push('✓ 全部食材皆已在冰箱備齊！');
  } else {
    toBuy.forEach((i) => {
      lines.push(`${i.isChecked ? '☑' : '☐'} ${i.emoji} ${i.name} — ${i.statusText}（總需 ${i.requiredLabel}）`);
    });
  }
  if (stocked.length > 0) {
    lines.push('');
    lines.push(`✓ 冰箱已有（${stocked.length}項）：`);
    stocked.forEach((i) => lines.push(`☑ ${i.emoji} ${i.name}`));
  }

  try {
    await navigator.clipboard.writeText(lines.join('\n'));
    showToast('✓ 已複製採買清單文字，可直接貼到 LINE！');
  } catch {
    showToast('請手動選取或使用圖片下載／列印功能');
  }
}

// ==========================================================================
// Event Delegation
// ==========================================================================

document.addEventListener('click', async (e) => {
  const target = e.target.closest('button, [data-open-recipe], .modal-backdrop');
  if (!target) return;

  // Close modal when clicking backdrop directly
  if (target.classList.contains('modal-backdrop') && e.target === target) {
    if (target.dataset.closeModal === 'detail') state.activeRecipe = null;
    if (target.dataset.closeModal === 'custom') state.customModalOpen = false;
    render();
    return;
  }

  // Navigation
  if (target.dataset.nav) {
    state.tab = target.dataset.nav;
    if (state.tab === 'recipes') state.favoriteOnly = false;
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  // Open recipe detail
  if (target.dataset.openRecipe) {
    await openRecipeDetail(target.dataset.openRecipe);
    return;
  }

  // Toggle favorite
  if (target.dataset.toggleFav) {
    const id = target.dataset.toggleFav;
    const r = state.recipes.find((x) => x.id === id);
    if (!r) return;
    const nextFav = !r.isFavorite;
    await api.updateFavoriteNote(id, { isFavorite: nextFav });
    r.isFavorite = nextFav;
    if (state.activeRecipe?.id === id) state.activeRecipe.isFavorite = nextFav;
    showToast(nextFav ? `♥ 已收藏「${r.title}」` : `已取消收藏「${r.title}」`);
    render();
    return;
  }

  // Quick Add to Menu from card / AI rec
  if (target.dataset.addMenu) {
    const id = target.dataset.addMenu;
    const r = state.recipes.find((x) => x.id === id);
    await api.addToMenu({ recipeId: id, servings: r?.baseServings || 2 });
    await refreshMenuAndShopping();
    showToast(`✓ 已加入「${r?.title || '料理'}」至菜單與採買清單`);
    render();
    return;
  }

  // Holiday manual switcher
  if (target.dataset.switchHoliday) {
    const hid = target.dataset.switchHoliday;
    state.holidayData = await api.getHolidays(hid);
    state.selectedHolidayId = hid;
    if (state.filterHoliday) state.filterHoliday = hid;
    render();
    return;
  }

  if (target.dataset.filterHoliday !== undefined) {
    state.filterHoliday = target.dataset.filterHoliday;
    state.filterCuisine = '全部';
    state.filterSpiciness = '全部';
    state.filterRichness = '全部';
    state.filterMaxTime = 0;
    state.favoriteOnly = false;
    render();
    return;
  }

  // Home quick filter pills
  if (target.dataset.homeCuisine) {
    state.filterCuisine = state.filterCuisine === target.dataset.homeCuisine ? '全部' : target.dataset.homeCuisine;
    render();
    return;
  }
  if (target.dataset.homeSpicy) {
    state.filterSpiciness = state.filterSpiciness === target.dataset.homeSpicy ? '全部' : target.dataset.homeSpicy;
    render();
    return;
  }
  if (target.dataset.homeRich) {
    state.filterRichness = state.filterRichness === target.dataset.homeRich ? '全部' : target.dataset.homeRich;
    render();
    return;
  }
  if (target.dataset.homeTime) {
    const t = Number(target.dataset.homeTime);
    state.filterMaxTime = state.filterMaxTime === t ? 0 : t;
    render();
    return;
  }

  // Pantry controls
  if (target.dataset.pantryCat) {
    state.pantryCat = target.dataset.pantryCat;
    render();
    return;
  }
  if (target.dataset.togglePantry) {
    const key = target.dataset.togglePantry;
    const item = state.pantry.find((p) => p.key === key);
    if (!item) return;
    await api.updatePantryItem(key, { hasItem: !item.hasItem, partialAmount: null });
    await Promise.all([refreshPantryAndRecs(), refreshMenuAndShopping()]);
    render();
    return;
  }

  // Mood filters
  if (target.dataset.toggleMood) {
    const m = target.dataset.toggleMood;
    if (state.moodSelected.includes(m)) state.moodSelected = state.moodSelected.filter((x) => x !== m);
    else state.moodSelected = [...state.moodSelected, m];
    render();
    return;
  }
  if (target.dataset.moodCuisine) {
    state.moodCuisine = target.dataset.moodCuisine;
    render();
    return;
  }
  if (target.dataset.moodSpicy) {
    state.moodSpiciness = target.dataset.moodSpicy;
    render();
    return;
  }
  if (target.dataset.moodRich) {
    state.moodRichness = target.dataset.moodRich;
    render();
    return;
  }
  if (target.dataset.moodTime !== undefined) {
    state.moodMaxTime = Number(target.dataset.moodTime);
    render();
    return;
  }

  // AI quick reply
  if (target.dataset.aiQuick) {
    await sendAiUserMessage(target.dataset.aiQuick);
    return;
  }

  // Menu & Shopping interactions
  if (target.dataset.menuSub) {
    state.menuSubTab = target.dataset.menuSub;
    render();
    return;
  }
  if (target.dataset.menuStep) {
    const id = Number(target.dataset.menuStep);
    const delta = Number(target.dataset.delta);
    const m = state.menuItems.find((x) => x.id === id);
    if (!m) return;
    const next = Math.max(1, Math.min(20, m.servings + delta));
    await api.updateMenuItem(id, { servings: next });
    await refreshMenuAndShopping();
    render();
    return;
  }
  if (target.dataset.removeMenu) {
    await api.removeMenuItem(Number(target.dataset.removeMenu));
    await refreshMenuAndShopping();
    render();
    return;
  }
  if (target.dataset.openPartial) {
    state.editingPartialKey = target.dataset.openPartial;
    render();
    return;
  }
  if (target.dataset.cancelPartial) {
    state.editingPartialKey = null;
    render();
    return;
  }
  if (target.dataset.savePartial) {
    const key = target.dataset.savePartial;
    const inp = document.getElementById('partial-amount-input');
    const val = inp ? Number(inp.value) : 0;
    await api.updatePantryItem(key, { hasItem: val > 0, partialAmount: val > 0 ? val : null });
    state.editingPartialKey = null;
    await Promise.all([refreshPantryAndRecs(), refreshMenuAndShopping()]);
    showToast('✓ 已更新家中現有量並重算缺額！');
    render();
    return;
  }

  // Recipe detail modal interactions
  if (target.dataset.detailServings) {
    const delta = Number(target.dataset.detailServings);
    state.detailServings = Math.max(1, Math.min(12, state.detailServings + delta));
    render();
    return;
  }
  if (target.dataset.toggleStep !== undefined) {
    const idx = Number(target.dataset.toggleStep);
    if (state.detailDoneSteps.has(idx)) state.detailDoneSteps.delete(idx);
    else state.detailDoneSteps.add(idx);
    render();
    return;
  }
  if (target.dataset.stepTimer !== undefined) {
    const idx = Number(target.dataset.stepTimer);
    const mins = Number(target.dataset.minutes);
    const cur = state.detailTimers[idx];
    if (!cur || cur.remaining === 0) {
      state.detailTimers[idx] = { remaining: mins * 60, total: mins * 60, running: true };
    } else {
      cur.running = !cur.running;
    }
    ensureTimerLoop();
    render();
    return;
  }
  if (target.dataset.resetTimer !== undefined) {
    delete state.detailTimers[Number(target.dataset.resetTimer)];
    render();
    return;
  }
  if (target.dataset.deleteCustom) {
    const id = target.dataset.deleteCustom;
    await api.deleteRecipe(id);
    state.recipes = state.recipes.filter((r) => r.id !== id);
    state.activeRecipe = null;
    await Promise.all([refreshPantryAndRecs(), refreshMenuAndShopping()]);
    showToast('已刪除該道私房食譜');
    render();
    return;
  }

  // Custom recipe form dynamic list rows
  if (target.dataset.customAdd) {
    const listName = target.dataset.customAdd;
    if (listName === 'ingredients') state.customForm.ingredients.push({ name: '', emoji: '🥬', amount: 100, unit: 'g' });
    else if (listName === 'seasonings') state.customForm.seasonings.push({ name: '', emoji: '🧂', amount: 1, unit: '大匙' });
    else if (listName === 'steps') state.customForm.steps.push({ text: '', timerMinutes: '' });
    render();
    return;
  }
  if (target.dataset.customDel) {
    const listName = target.dataset.customDel;
    const idx = Number(target.dataset.cfIdx);
    if (state.customForm[listName].length > 1) {
      state.customForm[listName].splice(idx, 1);
      render();
    }
    return;
  }

  // Named Actions
  switch (target.dataset.action) {
    case 'toggle-fav-filter':
      state.tab = 'recipes';
      state.favoriteOnly = !state.favoriteOnly;
      render();
      break;
    case 'reset-home-filters':
      state.searchQuery = '';
      state.filterCuisine = '全部';
      state.filterSpiciness = '全部';
      state.filterRichness = '全部';
      state.filterMaxTime = 0;
      state.filterHoliday = '';
      state.favoriteOnly = false;
      render();
      break;
    case 'clear-pantry-main':
      await api.bulkPantry({ clearAll: true });
      await Promise.all([refreshPantryAndRecs(), refreshMenuAndShopping()]);
      showToast('已清空主食材勾選');
      render();
      break;
    case 'reset-mood-filters':
      state.moodSelected = [];
      state.moodCuisine = '全部';
      state.moodSpiciness = '全部';
      state.moodRichness = '全部';
      state.moodMaxTime = 0;
      render();
      break;
    case 'reset-ai-chat':
      state.aiMessages = [state.aiMessages[0]];
      render();
      break;
    case 'toggle-ai-settings':
      state.aiSettingsOpen = !state.aiSettingsOpen;
      render();
      break;
    case 'save-ai-settings': {
      const provider = document.getElementById('ai-provider-select')?.value || 'builtin';
      const apiKey = document.getElementById('ai-key-input')?.value || '';
      state.aiSettings = await api.saveAiSettings({ provider, apiKey });
      state.aiSettingsOpen = false;
      showToast('✓ AI 引擎設定已儲存');
      render();
      break;
    }
    case 'clear-ai-key':
      state.aiSettings = await api.saveAiSettings({ provider: 'builtin', clearKey: true });
      showToast('已清除外部 API 金鑰並切回內建引導引擎');
      render();
      break;
    case 'clear-menu':
      await api.clearMenu();
      await refreshMenuAndShopping();
      showToast('已清空菜單與採買清單');
      render();
      break;
    case 'download-shopping-png':
      await handleExportShoppingPng();
      break;
    case 'copy-shopping-text':
      await handleCopyShoppingText();
      break;
    case 'print-shopping':
      window.print();
      break;
    case 'close-detail':
      state.activeRecipe = null;
      render();
      break;
    case 'detail-add-menu': {
      const r = state.activeRecipe;
      const daySel = document.getElementById('detail-day-select')?.value || 'unassigned';
      await api.addToMenu({
        recipeId: r.id,
        servings: state.detailServings,
        dayOfWeek: daySel,
        mealSlot: daySel === 'unassigned' ? 'any' : 'dinner',
      });
      await refreshMenuAndShopping();
      showToast(`✓ 已加入「${r.title}（${state.detailServings}人份）」至菜單與採買清單`);
      render();
      break;
    }
    case 'save-recipe-note': {
      const r = state.activeRecipe;
      const note = document.getElementById('detail-note-input')?.value || '';
      await api.updateFavoriteNote(r.id, { note });
      r.note = note;
      showToast('✓ 已儲存您的自家料理筆記');
      break;
    }
    case 'reset-detail-photo': {
      const r = state.activeRecipe;
      if (!r) break;
      const res = await api.updateRecipeImage(r.id, '');
      r.imageUrl = res.recipe.imageUrl;
      const idx = state.recipes.findIndex((x) => x.id === r.id);
      if (idx !== -1) state.recipes[idx].imageUrl = res.recipe.imageUrl;
      showToast('✓ 已還原為昭和料理手帳卡');
      render();
      break;
    }
    case 'open-custom-modal':
      state.customForm = createEmptyCustomForm();
      state.customModalOpen = true;
      render();
      break;
    case 'close-custom':
      state.customModalOpen = false;
      render();
      break;
    case 'install-pwa':
      if (state.deferredInstallPrompt) {
        state.deferredInstallPrompt.prompt();
        await state.deferredInstallPrompt.userChoice;
        state.deferredInstallPrompt = null;
        render();
      }
      break;
    case 'dismiss-pwa':
      state.pwaDismissed = true;
      render();
      break;
  }
});

// Input & Change Handlers
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'global-search-input') {
    state.searchQuery = t.value;
    if (state.tab !== 'recipes') state.tab = 'recipes';
    render();
  } else if (t.id === 'pantry-search-input') {
    state.pantrySearch = t.value;
    render();
  } else if (state.customModalOpen && state.customForm) {
    if (t.dataset.cfList) {
      const list = state.customForm[t.dataset.cfList];
      const idx = Number(t.dataset.cfIdx);
      const field = t.dataset.cfField;
      list[idx][field] = t.value;
      // Auto-suggest Emoji from catalog when typing ingredient name!
      if (field === 'name') {
        const hit = state.catalog.find((c) => c.name.includes(t.value.trim()) && t.value.trim().length >= 1);
        if (hit) list[idx].emoji = hit.emoji;
      }
    } else if (t.name && t.name in state.customForm) {
      state.customForm[t.name] = t.value;
    }
  }
});

document.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.dataset.shopCheck) {
    await api.toggleShoppingCheck(t.dataset.shopCheck, t.checked);
    await refreshMenuAndShopping();
    render();
  } else if (t.dataset.menuDayId) {
    await api.updateMenuItem(Number(t.dataset.menuDayId), { dayOfWeek: t.value });
    await refreshMenuAndShopping();
    render();
  } else if (t.dataset.menuSlotId) {
    await api.updateMenuItem(Number(t.dataset.menuSlotId), { mealSlot: t.value });
    await refreshMenuAndShopping();
    render();
  } else if (t.id === 'detail-photo-input' && t.files?.[0] && state.activeRecipe) {
    const file = t.files[0];
    const recipeId = state.activeRecipe.id;
    const reader = new FileReader();
    showToast('正在上傳實拍照片⋯');
    reader.onload = async () => {
      try {
        const up = await api.uploadImage(reader.result, file.name);
        const updated = await api.updateRecipeImage(recipeId, up.url);
        if (state.activeRecipe?.id === recipeId) state.activeRecipe.imageUrl = updated.recipe.imageUrl;
        const idx = state.recipes.findIndex((x) => x.id === recipeId);
        if (idx !== -1) state.recipes[idx].imageUrl = updated.recipe.imageUrl;
        showToast('✓ 已更新這道食譜的專屬實拍照片！');
        render();
      } catch (err) {
        showToast(`照片上傳失敗：${err.message}`);
      }
    };
    reader.readAsDataURL(file);
  } else if (t.id === 'custom-photo-input' && t.files?.[0]) {
    const file = t.files[0];
    const reader = new FileReader();
    state.customForm.uploading = true;
    render();
    reader.onload = async () => {
      try {
        const res = await api.uploadImage(reader.result, file.name);
        state.customForm.imageUrl = res.url;
        showToast('✓ 照片上傳成功！');
      } catch (err) {
        showToast(`照片上傳失敗：${err.message}`);
      } finally {
        state.customForm.uploading = false;
        render();
      }
    };
    reader.readAsDataURL(file);
  }
});

document.addEventListener('submit', async (e) => {
  if (e.target.id === 'ai-chat-form') {
    e.preventDefault();
    const inp = document.getElementById('ai-chat-input');
    const text = inp?.value || '';
    if (inp) inp.value = '';
    await sendAiUserMessage(text);
  } else if (e.target.id === 'custom-recipe-form') {
    e.preventDefault();
    try {
      const f = state.customForm;
      const res = await api.createRecipe({
        title: f.title,
        cuisine: f.cuisine,
        category: f.category,
        description: f.description,
        cookTime: Number(f.cookTime) || 20,
        difficulty: f.difficulty,
        baseServings: Number(f.baseServings) || 2,
        spiciness: f.spiciness,
        richness: f.richness,
        moodTags: f.moodTags,
        imageUrl: f.imageUrl,
        ingredients: f.ingredients,
        seasonings: f.seasonings,
        steps: f.steps,
      });
      state.recipes.unshift(res.recipe);
      state.customModalOpen = false;
      state.tab = 'recipes';
      await refreshPantryAndRecs();
      showToast(`✓ 已新增私房食譜「${res.recipe.title}」並存入資料庫！`);
      render();
    } catch (err) {
      showToast(`新增失敗：${err.message}`);
    }
  }
});

// ==========================================================================
// PWA Registration & Home Screen Prompt Setup
// ==========================================================================

function setupPwa() {
  state.isStandalone =
    window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  state.isIosSafari =
    /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);

  window.addEventListener('beforeinstallprompt', (ev) => {
    ev.preventDefault();
    state.deferredInstallPrompt = ev;
    render();
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  }
}

setupPwa();
loadInitialData().catch((err) => {
  document.getElementById('app').innerHTML = `
    <div class="loading-splash">
      <p>載入昭和廚房資料時發生問題：${esc(err.message)}</p>
    </div>
  `;
});
