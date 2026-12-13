export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// 精細向量 SVG：白色復古昭和琺瑯鍋＋溫潤木頭雙側手柄與木頭鍋蓋頭
export function renderEnamelPotSvg(size = 44) {
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <!-- Wooden lid knob -->
      <rect x="29" y="13" width="6" height="6" rx="2" fill="#8C5F32" />
      <rect x="24" y="9" width="16" height="7" rx="3.5" fill="#C48F59" stroke="#7A4F25" stroke-width="1.6" />
      <rect x="27" y="10.8" width="10" height="2" rx="1" fill="#DFB484" opacity="0.85" />
      <!-- Warm wooden left & right loop handles -->
      <rect x="4.5" y="27.5" width="11" height="7.5" rx="3.75" fill="#C48F59" stroke="#7A4F25" stroke-width="1.6" />
      <rect x="7.5" y="29.8" width="5" height="3" rx="1.4" fill="#243E59" />
      <rect x="48.5" y="27.5" width="11" height="7.5" rx="3.75" fill="#C48F59" stroke="#7A4F25" stroke-width="1.6" />
      <rect x="51.5" y="29.8" width="5" height="3" rx="1.4" fill="#243E59" />
      <!-- White enamel pot body -->
      <path d="M14 27H50V44C50 50.0751 45.0751 55 39 55H25C18.9249 55 14 50.0751 14 44V27Z" fill="#FAF8F3" stroke="#1B3046" stroke-width="2" />
      <path d="M16 45C17 50 21 53 26 53H38C43 53 47 50 48 45H16Z" fill="#E6E0D3" opacity="0.6" />
      <!-- Gloss highlight on enamel -->
      <rect x="19" y="32" width="3" height="13" rx="1.5" fill="#FFFFFF" />
      <!-- Domed white enamel lid -->
      <path d="M13 26C13 20.4772 19.5 17 32 17C44.5 17 51 20.4772 51 26H13Z" fill="#FFFFFF" stroke="#1B3046" stroke-width="2" />
      <rect x="11.5" y="24.5" width="41" height="4" rx="2" fill="#FFFFFF" stroke="#1B3046" stroke-width="1.8" />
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
          <img src="${esc(recipe.imageUrl)}" alt="${esc(recipe.title)}" loading="lazy" />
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
