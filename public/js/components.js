export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// 精細向量 SVG：依參考圖精繪 3/4 柔和弧線白色昭和陶鍋＋木頭弧形雙耳與木頭鍋蓋頭
export function renderEnamelPotSvg(size = 44) {
  const width = Math.round(size * 1.24);
  return `
    <svg width="${width}" height="${size}" viewBox="0 0 80 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <!-- Warm wooden curved loop ear handles (left & right) -->
      <path d="M16 30.5C8.5 29 4.5 32.5 5.8 36.8C7 40.8 11.8 42.2 17 42" stroke="#8C6742" stroke-width="5.4" stroke-linecap="round" fill="none" />
      <path d="M16 30.5C8.5 29 4.5 32.5 5.8 36.8C7 40.8 11.8 42.2 17 42" stroke="#C69D72" stroke-width="3.2" stroke-linecap="round" fill="none" />
      <path d="M64 30.5C71.5 29 75.5 32.5 74.2 36.8C73 40.8 68.2 42.2 63 42" stroke="#8C6742" stroke-width="5.4" stroke-linecap="round" fill="none" />
      <path d="M64 30.5C71.5 29 75.5 32.5 74.2 36.8C73 40.8 68.2 42.2 63 42" stroke="#C69D72" stroke-width="3.2" stroke-linecap="round" fill="none" />

      <!-- Soft cream-white ceramic pot body with gentle curved bottom -->
      <path d="M15 26.5C15 26.5 15.2 44 18.2 49.5C21.6 55.5 29.8 57.5 40 57.5C50.2 57.5 58.4 55.5 61.8 49.5C64.8 44 65 26.5 65 26.5H15Z" fill="#FAF6EE" />
      <!-- Subtle warm lower curve shading -->
      <path d="M19.5 49.2C23.5 54.4 31 56.2 40 56.2C49 56.2 56.5 54.4 60.5 49.2C56.2 52.8 48.8 54.2 40 54.2C31.2 54.2 23.8 52.8 19.5 49.2Z" fill="#E8DFCE" />

      <!-- Smooth 3/4 domed lid (wide elliptical dome) -->
      <path d="M14.5 26.2C14.5 18.2 25.5 14 40 14C54.5 14 65.5 18.2 65.5 26.2C65.5 30.8 54.2 33.8 40 33.8C25.8 33.8 14.5 30.8 14.5 26.2Z" fill="#FFFDF8" />
      <!-- Crisp single curved deep-indigo seam line between lid & pot body -->
      <path d="M14.8 27C17.5 31.8 27.6 34.4 40 34.4C52.4 34.4 62.5 31.8 65.2 27" stroke="#243E59" stroke-width="2.2" stroke-linecap="round" fill="none" />
      <path d="M14.8 26.2C17.5 30.4 27.6 32.8 40 32.8C52.4 32.8 62.5 30.4 65.2 26.2" stroke="#E5DEC9" stroke-width="1" fill="none" />

      <!-- Dark collar shadow under wooden knob -->
      <ellipse cx="40" cy="18.2" rx="6.8" ry="2.2" fill="#59422C" />
      <!-- Tapered rounded warm wooden lid knob -->
      <path d="M33.2 12.2C33.2 9.8 36.2 8.6 40 8.6C43.8 8.6 46.8 9.8 46.8 12.2L45.3 17.5C44.9 18.4 42.8 19 40 19C37.2 19 35.1 18.4 34.7 17.5L33.2 12.2Z" fill="#C49A6C" stroke="#7E5B37" stroke-width="1.2" />
      <ellipse cx="40" cy="11.2" rx="5.5" ry="1.8" fill="#D8B388" opacity="0.85" />
    </svg>
  `;
}

export function scaleAmountLabel(amount, unit, servings, baseServings) {
  const ratio = (servings || baseServings || 2) / (baseServings || 2);
  const raw = (Number(amount) || 0) * ratio;
  const rounded = raw >= 10 ? Math.round(raw * 2) / 2 : Math.round(raw * 4) / 4;
  const str = Number.isInteger(rounded) ? String(rounded) : String(rounded).replace(/\.0+$/, '');
  return `${str} ${unit}`;
}

export function formatTimerClock(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function playTimerChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + i * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + i * 0.22 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.22 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.22);
      osc.stop(ctx.currentTime + i * 0.22 + 0.48);
    });
  } catch {
    // Ignore audio context restrictions
  }
}

function renderTablewareSvg(category, accentColor) {
  switch (category) {
    case '暖胃湯品':
      // Classic ceramic soup bowl with gentle steam wisps
      return `
        <svg viewBox="0 0 120 52" class="notebook-plate-svg" aria-hidden="true">
          <path d="M44 8 C42 4, 46 2, 44 0 M60 7 C58 3, 62 1, 60 -1 M76 8 C74 4, 78 2, 76 0" stroke="${accentColor}" stroke-width="1.6" stroke-linecap="round" fill="none" opacity="0.45"/>
          <path d="M22 18 H98 C96 36, 82 44, 60 44 C38 44, 24 36, 22 18 Z" fill="#FFFDF9" stroke="${accentColor}" stroke-width="2"/>
          <ellipse cx="60" cy="18" rx="38" ry="6.5" fill="#F3ECE0" stroke="${accentColor}" stroke-width="1.8"/>
          <path d="M44 44 L47 49 H73 L76 44" fill="#FFFDF9" stroke="${accentColor}" stroke-width="1.8"/>
        </svg>
      `;
    case '鍋物圍爐':
      // Traditional Japanese donabe earthenware pot silhouette
      return `
        <svg viewBox="0 0 120 52" class="notebook-plate-svg" aria-hidden="true">
          <path d="M18 22 C11 22, 11 31, 19 31 M102 22 C109 22, 109 31, 101 31" stroke="${accentColor}" stroke-width="2.4" stroke-linecap="round" fill="none"/>
          <path d="M20 20 H100 C99 39, 84 46, 60 46 C36 46, 21 39, 20 20 Z" fill="#FFFDF9" stroke="${accentColor}" stroke-width="2"/>
          <ellipse cx="60" cy="20" rx="40" ry="7" fill="#F3ECE0" stroke="${accentColor}" stroke-width="1.8"/>
          <path d="M30 28 H90" stroke="${accentColor}" stroke-width="1.2" stroke-dasharray="3 3" opacity="0.45"/>
        </svg>
      `;
    case '飯麵主食':
      // Vintage blue-trimmed rice/noodle donburi bowl + wooden chopsticks
      return `
        <svg viewBox="0 0 120 52" class="notebook-plate-svg" aria-hidden="true">
          <path d="M24 19 H96 C93 36, 80 43, 60 43 C40 43, 27 36, 24 19 Z" fill="#FFFDF9" stroke="${accentColor}" stroke-width="2"/>
          <ellipse cx="60" cy="19" rx="36" ry="6.5" fill="#F3ECE0" stroke="${accentColor}" stroke-width="1.8"/>
          <path d="M34 29 Q60 35 86 29" stroke="${accentColor}" stroke-width="1.4" fill="none" opacity="0.5"/>
          <path d="M46 43 L48 48 H72 L74 43" fill="#FFFDF9" stroke="${accentColor}" stroke-width="1.8"/>
          <line x1="84" y1="8" x2="112" y2="14" stroke="#9C7144" stroke-width="2" stroke-linecap="round"/>
          <line x1="83" y1="12" x2="111" y2="19" stroke="#B5814C" stroke-width="2" stroke-linecap="round"/>
        </svg>
      `;
    case '配菜涼拌':
      // Delicate oval Showa kobachi ceramic side dish
      return `
        <svg viewBox="0 0 120 52" class="notebook-plate-svg" aria-hidden="true">
          <ellipse cx="60" cy="30" rx="44" ry="15" fill="#FFFDF9" stroke="${accentColor}" stroke-width="2"/>
          <ellipse cx="60" cy="29" rx="33" ry="9.5" fill="#F3ECE0" stroke="${accentColor}" stroke-width="1.2" opacity="0.75"/>
        </svg>
      `;
    case '年節點心':
      // Showa pedestal dessert plate
      return `
        <svg viewBox="0 0 120 52" class="notebook-plate-svg" aria-hidden="true">
          <ellipse cx="60" cy="24" rx="42" ry="11" fill="#FFFDF9" stroke="${accentColor}" stroke-width="2"/>
          <ellipse cx="60" cy="24" rx="31" ry="6.5" fill="#F3ECE0" stroke="${accentColor}" stroke-width="1.2" opacity="0.7"/>
          <path d="M52 35 L46 46 H74 L68 35" fill="#FFFDF9" stroke="${accentColor}" stroke-width="1.8"/>
        </svg>
      `;
    default:
      // Classic navy-rimmed Showa ceramic main dinner plate
      return `
        <svg viewBox="0 0 120 52" class="notebook-plate-svg" aria-hidden="true">
          <ellipse cx="60" cy="29" rx="48" ry="16" fill="#FFFDF9" stroke="${accentColor}" stroke-width="2"/>
          <ellipse cx="60" cy="29" rx="39" ry="11.5" fill="none" stroke="${accentColor}" stroke-width="1.1" opacity="0.5"/>
          <ellipse cx="60" cy="29" rx="33" ry="9" fill="#F5EFE3"/>
        </svg>
      `;
  }
}

export function renderDishVisual(recipe, options = {}) {
  const { compact = false } = options;
  if (recipe.imageUrl) {
    return `<img src="${esc(recipe.imageUrl)}" alt="${esc(recipe.title)}" loading="lazy" />`;
  }

  const themeMap = {
    台式: { cls: 'theme-tw', stamp: '台味', accent: '#243E59' },
    日式: { cls: 'theme-jp', stamp: '和食', accent: '#243E59' },
    韓式: { cls: 'theme-kr', stamp: '韓風', accent: '#A64633' },
    泰式: { cls: 'theme-th', stamp: '南洋', accent: '#3B665D' },
  };
  const theme = themeMap[recipe.cuisine] || themeMap['台式'];
  const ings = Array.isArray(recipe.ingredients) ? recipe.ingredients : [];
  const top3 = ings.slice(0, 3);
  const emojisHtml = top3
    .map((i, idx) => `<span class="notebook-emoji-item pos-${idx}" title="${esc(i.name)}">${i.emoji || '🥘'}</span>`)
    .join('');

  if (compact) {
    return `
      <div class="showa-notebook-dish compact ${theme.cls}" aria-label="${esc(recipe.title)} 料理手帳插畫">
        <div class="notebook-emojis">${emojisHtml || '<span>🥘</span>'}</div>
        <span class="notebook-mini-stamp">${theme.stamp}</span>
      </div>
    `;
  }

  const ingLabels = top3
    .map((i) => i.name.split('／')[0])
    .filter(Boolean)
    .join(' ・ ');

  return `
    <div class="showa-notebook-dish ${theme.cls}" aria-label="${esc(recipe.title)} 昭和料理手帳卡">
      <div class="notebook-dish-top">
        <span class="notebook-cat-label">${esc(recipe.category || '家常料理')}</span>
        <span class="notebook-stamp">${theme.stamp}</span>
      </div>
      <div class="notebook-dish-stage">
        <div class="notebook-emojis">${emojisHtml || '<span>🥘</span>'}</div>
        ${renderTablewareSvg(recipe.category, theme.accent)}
      </div>
      <div class="notebook-ing-strip">${esc(ingLabels || recipe.title)}</div>
    </div>
  `;
}

export function renderRecipeCard(recipe, extra = {}) {
  const { matchInfo = null } = extra;
  const spicyClass = recipe.spiciness === '不辣' ? 'tag-mild' : 'tag-spicy';
  const matchBadge = matchInfo
    ? `<span class="match-ribbon ${matchInfo.matchPercent >= 70 ? 'high' : ''}">冰箱符合 ${matchInfo.matchPercent}%</span>`
    : '';
  const missingLine =
    matchInfo && matchInfo.missingIngredients.length > 0
      ? `<p class="missing-summary-line">還差：${matchInfo.missingIngredients
          .slice(0, 3)
          .map((i) => `${i.emoji}${esc(i.name)}`)
          .join('、')}${matchInfo.missingIngredients.length > 3 ? '…' : ''}</p>`
      : matchInfo
      ? `<p class="missing-summary-line" style="color: var(--sage); font-weight: 600;">✓ 冰箱現有主食材已全部備齊！</p>`
      : '';

  return `
    <article class="recipe-card" data-recipe-id="${esc(recipe.id)}">
      <div class="indigo-tile-trim" aria-hidden="true"></div>
      <div class="recipe-card-body">
        <div class="recipe-card-top">
          <h3 class="recipe-card-title" data-open-recipe="${esc(recipe.id)}">${esc(recipe.title)}</h3>
          <button
            type="button"
            class="fav-icon-btn ${recipe.isFavorite ? 'active' : ''}"
            data-toggle-fav="${esc(recipe.id)}"
            title="${recipe.isFavorite ? '取消收藏' : '收藏食譜'}"
            aria-label="收藏食譜"
          >${recipe.isFavorite ? '♥' : '♡'}</button>
        </div>
        <div class="recipe-card-photo" data-open-recipe="${esc(recipe.id)}">
          ${renderDishVisual(recipe)}
          ${matchBadge}
        </div>
        <div class="tag-row">
          <span class="tag tag-cuisine">${esc(recipe.cuisine)}</span>
          <span class="tag ${spicyClass}">${esc(recipe.spiciness)}</span>
          <span class="tag tag-time">⏱ ${recipe.cookTime}分鐘</span>
        </div>
        ${missingLine}
        <div class="recipe-card-footer">
          <button type="button" class="btn btn-primary btn-sm btn-block" data-add-menu="${esc(recipe.id)}">
            + 加入菜單
          </button>
        </div>
      </div>
    </article>
  `;
}
