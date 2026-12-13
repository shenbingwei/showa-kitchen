// 冰箱食材推薦排序引擎 ＋ 菜單採買清單（自動打勾已有食材＋缺量計算）

export function roundAmount(num) {
  if (!Number.isFinite(num)) return 0;
  if (num >= 10) return Math.round(num * 2) / 2; // 0.5 step
  return Math.round(num * 4) / 4; // 0.25 step
}

export function formatAmount(amount, unit) {
  const rounded = roundAmount(amount);
  const str = Number.isInteger(rounded) ? String(rounded) : String(rounded).replace(/\.0+$/, '');
  return `${str} ${unit}`;
}

export function recommendRecipesByPantry(allRecipes, pantryRows) {
  const availableKeys = new Set(
    pantryRows.filter((p) => p.has_item === 1).map((p) => p.ingredient_key)
  );

  const scored = allRecipes.map((recipe) => {
    const mainIngs = recipe.ingredients || [];
    const matched = [];
    const missing = [];

    for (const item of mainIngs) {
      if (availableKeys.has(item.key)) {
        matched.push(item);
      } else {
        missing.push(item);
      }
    }

    const total = mainIngs.length || 1;
    const matchRatio = matched.length / total;
    const matchPercent = Math.round(matchRatio * 100);

    // Also count seasoning coverage as gentle tie-breaker
    const seasonings = recipe.seasonings || [];
    const seasoningMatched = seasonings.filter((s) => availableKeys.has(s.key)).length;
    const seasoningRatio = seasonings.length ? seasoningMatched / seasonings.length : 1;

    return {
      recipe,
      matchedCount: matched.length,
      totalMainCount: mainIngs.length,
      missingCount: missing.length,
      matchPercent,
      matchedIngredients: matched,
      missingIngredients: missing,
      _score: matchRatio * 100 + seasoningRatio * 8 - missing.length * 2,
    };
  });

  scored.sort((a, b) => {
    if (b.matchPercent !== a.matchPercent) return b.matchPercent - a.matchPercent;
    if (a.missingCount !== b.missingCount) return a.missingCount - b.missingCount;
    return b._score - a._score;
  });

  return scored.map(({ _score, ...rest }) => rest);
}

export function buildShoppingList(menuItems, recipeMap, pantryRows, checkRows) {
  const pantryMap = new Map(pantryRows.map((p) => [p.ingredient_key, p]));
  const checkMap = new Map(checkRows.map((c) => [c.ingredient_key, Boolean(c.checked)]));

  // Aggregate by (ingredient_key + unit) so quantities sum accurately across multiple menu dishes
  const agg = new Map();

  for (const m of menuItems) {
    const recipe = recipeMap.get(m.recipe_id);
    if (!recipe) continue;
    const scale = (m.servings || recipe.baseServings || 2) / (recipe.baseServings || 2);

    const allParts = [
      ...(recipe.ingredients || []).map((x) => ({ ...x, isSeasoning: false })),
      ...(recipe.seasonings || []).map((x) => ({ ...x, isSeasoning: true })),
    ];

    for (const item of allParts) {
      const scaledAmount = (Number(item.amount) || 0) * scale;
      const bucketId = `${item.key}::${item.unit}`;
      const existing = agg.get(bucketId);
      if (existing) {
        existing.requiredAmount += scaledAmount;
        if (!existing.fromRecipes.includes(recipe.title)) {
          existing.fromRecipes.push(recipe.title);
        }
      } else {
        const pantry = pantryMap.get(item.key);
        agg.set(bucketId, {
          bucketId,
          key: item.key,
          name: item.name,
          emoji: item.emoji || pantry?.emoji || '🥬',
          category: item.isSeasoning ? '常備調味料' : (item.category || pantry?.category || '其他食材'),
          isSeasoning: item.isSeasoning,
          unit: item.unit,
          requiredAmount: scaledAmount,
          fromRecipes: [recipe.title],
        });
      }
    }
  }

  const toBuy = [];
  const stocked = [];

  for (const entry of agg.values()) {
    const pantry = pantryMap.get(entry.key);
    const required = roundAmount(entry.requiredAmount);
    const hasInPantry = Boolean(pantry && pantry.has_item === 1);
    const hasPartialNumber =
      hasInPantry && pantry.partial_amount !== null && pantry.partial_amount !== undefined && pantry.partial_amount !== '';
    const partialAmount = hasPartialNumber ? Number(pantry.partial_amount) : null;

    let status = 'missing'; // 'stocked' | 'partial' | 'missing'
    let ownedAmount = 0;
    let missingAmount = required;
    let autoChecked = false;
    let statusText = `缺 ${formatAmount(required, entry.unit)}`;

    if (hasInPantry && !hasPartialNumber) {
      // User checked "have this ingredient" (simplified mode) -> auto-check as stocked!
      status = 'stocked';
      ownedAmount = required;
      missingAmount = 0;
      autoChecked = true;
      statusText = '冰箱已有 ✓';
    } else if (hasInPantry && hasPartialNumber) {
      ownedAmount = roundAmount(partialAmount);
      if (ownedAmount >= required) {
        status = 'stocked';
        missingAmount = 0;
        autoChecked = true;
        statusText = `已有 ${formatAmount(ownedAmount, entry.unit)}（足夠 ✓）`;
      } else {
        status = 'partial';
        missingAmount = roundAmount(required - ownedAmount);
        autoChecked = false;
        statusText = `還缺 ${formatAmount(missingAmount, entry.unit)}`;
      }
    }

    const manualChecked = checkMap.has(entry.key) ? checkMap.get(entry.key) : false;
    const isChecked = autoChecked || manualChecked;

    const itemResult = {
      key: entry.key,
      bucketId: entry.bucketId,
      name: entry.name,
      emoji: entry.emoji,
      category: entry.category,
      isSeasoning: entry.isSeasoning,
      unit: entry.unit,
      requiredAmount: required,
      requiredLabel: formatAmount(required, entry.unit),
      ownedAmount,
      ownedLabel: hasPartialNumber ? formatAmount(ownedAmount, entry.unit) : (hasInPantry ? '充足' : '0'),
      missingAmount,
      missingLabel: missingAmount > 0 ? formatAmount(missingAmount, entry.unit) : '0',
      status,
      statusText,
      autoChecked,
      manualChecked,
      isChecked,
      fromRecipes: entry.fromRecipes,
    };

    if (status === 'stocked') {
      stocked.push(itemResult);
    } else {
      toBuy.push(itemResult);
    }
  }

  const catOrder = ['肉類', '海鮮', '蔬菜菇類', '蛋豆乳品', '主食乾貨', '常備調味料', '其他食材'];
  const sortFn = (a, b) => {
    const ca = catOrder.indexOf(a.category);
    const cb = catOrder.indexOf(b.category);
    if (ca !== cb) return (ca === -1 ? 99 : ca) - (cb === -1 ? 99 : cb);
    return a.name.localeCompare(b.name, 'zh-Hant');
  };

  toBuy.sort(sortFn);
  stocked.sort(sortFn);

  return {
    totalItems: toBuy.length + stocked.length,
    needToBuyCount: toBuy.filter((x) => !x.isChecked).length,
    stockedCount: stocked.length,
    toBuy,
    stocked,
  };
}
